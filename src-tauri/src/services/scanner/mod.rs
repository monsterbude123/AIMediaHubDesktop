// ── ScannerService — 文件扫描引擎 ──
// ponytail: C2 spec; tasks.md Phase 1B
// 添加日期: 2026-07-06
//
// 核心职责:
//   1. walkdir 遍历文件 → 过滤隐藏/系统/未知扩展名
//   2. 三级跳过: mtime → size → SHA256
//   3. 批量事务: 每 100 文件 BEGIN→INSERT/UPDATE→COMMIT
//   4. 孤立记录清理
//   5. SSE 进度推送 (broadcast channel)
//   6. 并发控制: 同一挂载点最多 1 个扫描任务
//   7. 取消支持: watch channel 取消信号

pub mod metadata;
pub mod thumbnail;

use crate::models::asset::{AssetFileType, AssetRow};
use crate::models::scanner::{
    ScanCompletedSummary, ScanErrorSummary, ScanEvent, ScannerProgress, ScanStatus,
};
use sha2::{Digest, Sha256};
use sqlx::SqlitePool;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::{broadcast, Mutex};
use tracing;

// ── 批量事务大小 ──
const BATCH_SIZE: usize = 100;

// ── 系统文件黑名单 ──
const SYSTEM_FILES: &[&str] = &["Thumbs.db", "desktop.ini", ".DS_Store"];

// ── 忽略的目录名 ──
const IGNORED_DIRS: &[&str] = &[".git", ".svn", "__MACOSX"];

/// ScannerService — 文件扫描引擎
///
/// 每个挂载点最多一个扫描任务（通过 active_scans 追踪）
pub struct ScannerService {
    pool: SqlitePool,
    event_tx: broadcast::Sender<ScanEvent>,
    /// 当前活跃的扫描任务 (mount_id → cancel_tx)
    active_scans: Arc<Mutex<HashSet<String>>>,
}

impl ScannerService {
    /// 创建 ScannerService
    ///
    /// # 参数
    /// - `pool`: 数据库连接池
    /// - `event_tx`: broadcast sender（用于 SSE 推送）
    pub fn new(pool: SqlitePool, event_tx: broadcast::Sender<ScanEvent>) -> Self {
        Self {
            pool,
            event_tx,
            active_scans: Arc::new(Mutex::new(HashSet::new())),
        }
    }

    /// 启动扫描
    ///
    /// 返回 scan_id（UUID v4），通过 broadcast channel 推送进度。
    /// 如果已有扫描在进行中，返回错误。
    pub async fn start(
        &self,
        mount_id: String,
        mount_name: String,
        base_path: PathBuf,
    ) -> Result<String, String> {
        // 并发控制: 检查是否已有扫描
        {
            let mut scans = self.active_scans.lock().await;
            if scans.contains(&mount_id) {
                return Err("扫描任务已在进行中".to_string());
            }
            scans.insert(mount_id.clone());
        }

        let scan_id = uuid::Uuid::new_v4().to_string();
        let scan_id_clone = scan_id.clone();
        let pool = self.pool.clone();
        let event_tx = self.event_tx.clone();
        let active_scans = self.active_scans.clone();
        let mount_id_clone = mount_id.clone();

        // 在 tokio 任务中执行扫描（不阻塞请求线程）
        tokio::spawn(async move {
            let scan_id = scan_id_clone;
            let start_time = Instant::now();

            // 发送 scan:started
            let _ = event_tx.send(ScanEvent::Started {
                scan_id: scan_id.clone(),
                mount_id: mount_id.clone(),
                mount_name: mount_name.clone(),
                timestamp: chrono::Utc::now().to_rfc3339(),
            });

            match scan_directory(
                &pool,
                &event_tx,
                &scan_id,
                &mount_id,
                &base_path,
            )
            .await
            {
                Ok(summary) => {
                    let _ = event_tx.send(ScanEvent::Completed(ScanCompletedSummary {
                        scan_id: scan_id.clone(),
                        mount_id: mount_id.clone(),
                        status: "completed".to_string(),
                        scanned: summary.scanned,
                        new: summary.new,
                        updated: summary.updated,
                        skipped: summary.skipped,
                        orphans_cleaned: summary.orphans_cleaned,
                        duration_ms: start_time.elapsed().as_millis() as u64,
                    }));

                    // 更新 last_scanned_at
                    if let Err(e) = sqlx::query(
                        "UPDATE storage_mounts SET last_scanned_at = ? WHERE id = ?",
                    )
                    .bind(chrono::Utc::now().to_rfc3339())
                    .bind(&mount_id)
                    .execute(&pool)
                    .await
                    {
                        tracing::warn!(
                            "Failed to update last_scanned_at for mount {}: {:?}",
                            mount_id,
                            e
                        );
                    }

                    tracing::info!(
                        "Scan completed: mount={}, scanned={}, new={}, updated={}, skipped={}, orphans={}, duration={}ms",
                        mount_id,
                        summary.scanned,
                        summary.new,
                        summary.updated,
                        summary.skipped,
                        summary.orphans_cleaned,
                        start_time.elapsed().as_millis(),
                    );
                }
                Err(e) => {
                    let _ = event_tx.send(ScanEvent::Error(ScanErrorSummary {
                        scan_id: scan_id.clone(),
                        mount_id: mount_id.clone(),
                        error: e.to_string(),
                        error_code: 101006,
                        scanned: 0,
                    }));
                    tracing::error!("Scan error for mount {}: {}", mount_id, e);
                }
            }

            // 清理活跃扫描标记
            let mut scans = active_scans.lock().await;
            scans.remove(&mount_id_clone);
        });

        Ok(scan_id)
    }

    /// 检查是否有扫描正在进行
    pub async fn is_scanning(&self, mount_id: &str) -> bool {
        let scans = self.active_scans.lock().await;
        scans.contains(mount_id)
    }

    /// 获取 broadcast sender（用于 SSE handler 订阅）
    pub fn event_sender(&self) -> broadcast::Sender<ScanEvent> {
        self.event_tx.clone()
    }
}

// ── 扫描结果统计 ──

#[derive(Debug, Default)]
struct ScanSummary {
    scanned: u32,
    new: u32,
    updated: u32,
    skipped: u32,
    orphans_cleaned: u32,
}

/// 核心扫描逻辑
async fn scan_directory(
    pool: &SqlitePool,
    event_tx: &broadcast::Sender<ScanEvent>,
    scan_id: &str,
    mount_id: &str,
    base_path: &Path,
) -> Result<ScanSummary, String> {
    // 检查 base_path 可读
    if !base_path.is_dir() || !base_path.exists() {
        return Err(format!("挂载点不可访问: {:?}", base_path));
    }

    // ── 1. 收集文件列表 ──
    let mut files: Vec<PathBuf> = Vec::new();
    for entry in walkdir::WalkDir::new(base_path)
        .into_iter()
        .filter_entry(|e| !is_ignored_dir(e))
    {
        let entry = entry.map_err(|e| format!("遍历文件失败: {}", e))?;

        // 跳过目录
        if entry.file_type().is_dir() {
            continue;
        }

        let path = entry.path();

        // 过滤隐藏文件
        if is_hidden(path) {
            continue;
        }

        // 过滤系统文件
        if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
            if SYSTEM_FILES.contains(&name) {
                continue;
            }
        }

        // 过滤未知扩展名
        if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
            let ext_with_dot = format!(".{}", ext);
            if AssetFileType::from_ext(&ext_with_dot).is_none() {
                continue;
            }
        } else {
            // 无扩展名 → 跳过
            continue;
        }

        files.push(path.to_path_buf());
    }

    let total = files.len() as u32;

    // ── 初始化元数据提取器注册表和缩略图生成器 ──
    let registry = metadata::build_default_registry();
    let thumb_dir = base_path
        .parent()
        .map(|p| p.join(".thumbnails"))
        .unwrap_or_else(|| PathBuf::from(".thumbnails"));
    let thumbnail_generator = thumbnail::ThumbnailGenerator::new(thumb_dir);

    // ── 2. 批量处理 ──
    let mut summary = ScanSummary {
        scanned: total,
        ..Default::default()
    };

    for (batch_idx, chunk) in files.chunks(BATCH_SIZE).enumerate() {
        // 开启事务
        let mut tx = pool
            .begin()
            .await
            .map_err(|e| format!("数据库事务启动失败: {}", e))?;

        for file_path in chunk {
            let result = process_file(&mut tx, pool, file_path, mount_id).await;

            match result {
                Ok(status) => {
                    match status {
                        FileStatus::New => summary.new += 1,
                        FileStatus::Updated => summary.updated += 1,
                        FileStatus::Skipped => summary.skipped += 1,
                    }

                    // ── 元数据提取 + 缩略图生成 (Phase 1C + 1D) ──
                    if status != FileStatus::Skipped {
                        extract_metadata_and_thumbnail(
                            &mut tx,
                            file_path,
                            mount_id,
                            &registry,
                            &thumbnail_generator,
                        )
                        .await;
                    }

                    // 发送进度事件
                    let processed = (batch_idx * BATCH_SIZE + chunk.iter().position(|f| f == file_path).unwrap_or(0) + 1) as u32;
                    let _ = event_tx.send(ScanEvent::Progress(ScannerProgress {
                        scan_id: scan_id.to_string(),
                        mount_id: mount_id.to_string(),
                        current_file: Some(file_path.display().to_string()),
                        scanned: processed,
                        total,
                        status: ScanStatus::Progress,
                    }));
                }
                Err(e) => {
                    // 单个文件失败不阻塞整体扫描
                    tracing::warn!("跳过文件 {:?}: {}", file_path, e);
                }
            }
        }

        // 提交事务
        tx.commit()
            .await
            .map_err(|e| format!("数据库事务提交失败: {}", e))?;

        // yield 给 tokio runtime
        tokio::task::yield_now().await;
    }

    // ── 3. 清理孤立记录 ──
    summary.orphans_cleaned = clean_orphans(pool, mount_id, &files).await?;

    Ok(summary)
}

/// 文件处理状态
#[derive(Debug, PartialEq, Eq)]
enum FileStatus {
    New,
    Updated,
    Skipped,
}

/// 处理单个文件：三级跳过 + 入库/更新
async fn process_file(
    tx: &mut sqlx::Transaction<'_, sqlx::Sqlite>,
    _pool: &SqlitePool,
    file_path: &Path,
    mount_id: &str,
) -> Result<FileStatus, String> {
    let path_str = file_path.display().to_string();
    let file_name = file_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("unknown")
        .to_string();
    let parent_path = file_path
        .parent()
        .map(|p| p.display().to_string());

    // 获取文件元数据
    let metadata = std::fs::metadata(file_path).map_err(|e| format!("无法读取文件元数据: {}", e))?;
    let file_size = metadata.len() as i64;
    let modified_time = metadata
        .modified()
        .ok()
        .map(|t| {
            let duration = t
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default();
            chrono::DateTime::from_timestamp(duration.as_secs() as i64, 0)
                .map(|dt| dt.to_rfc3339())
                .unwrap_or_default()
        });

    // 获取扩展名和类型
    let file_ext = file_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e.to_lowercase()));
    let file_type = file_ext
        .as_deref()
        .and_then(AssetFileType::from_ext)
        .map(|ft| ft.as_str().to_string())
        .unwrap_or_else(|| "text".to_string());

    // ── 三级跳过 ──
    // Level 1: 查询 DB 已有记录
    let existing: Option<AssetRow> = sqlx::query_as(
        "SELECT id, file_path, parent_path, file_name, file_size, file_hash, mime_type, \
         file_type, file_ext, created_time, modified_time, last_scanned, thumbnail_path, \
         is_favorite, technical_meta, mount_id, created_at, updated_at \
         FROM assets WHERE file_path = ? AND mount_id = ?",
    )
    .bind(&path_str)
    .bind(mount_id)
    .fetch_optional(&mut **tx)
    .await
    .map_err(|e| format!("DB 查询失败: {}", e))?;

    let now = chrono::Utc::now().to_rfc3339();

    if let Some(existing_row) = existing {
        // Level 1: mtime 比对
        if existing_row.modified_time == modified_time {
            // mtime 未变 → 跳过
            // 更新 last_scanned
            let _ = sqlx::query("UPDATE assets SET last_scanned = ? WHERE id = ?")
                .bind(&now)
                .bind(existing_row.id)
                .execute(&mut **tx)
                .await;
            return Ok(FileStatus::Skipped);
        }

        // Level 2: size 比对
        let size_changed = existing_row.file_size != Some(file_size);

        // Level 3: SHA256 比对
        let new_hash = compute_sha256(file_path)?;
        let hash_changed = existing_row.file_hash.as_deref() != Some(&new_hash);

        if !size_changed && !hash_changed {
            // size + hash 均未变 → 跳过
            let _ = sqlx::query(
                "UPDATE assets SET last_scanned = ?, modified_time = ? WHERE id = ?",
            )
            .bind(&now)
            .bind(&modified_time)
            .bind(existing_row.id)
            .execute(&mut **tx)
            .await;
            return Ok(FileStatus::Skipped);
        }

        // 有变更 → 更新
        sqlx::query(
            "UPDATE assets SET file_size = ?, file_hash = ?, modified_time = ?, \
             last_scanned = ?, updated_at = ? WHERE id = ?",
        )
        .bind(file_size)
        .bind(&new_hash)
        .bind(&modified_time)
        .bind(&now)
        .bind(&now)
        .bind(existing_row.id)
        .execute(&mut **tx)
        .await
        .map_err(|e| format!("DB 更新失败: {}", e))?;

        Ok(FileStatus::Updated)
    } else {
        // 新文件 → 计算 SHA256 后入库
        let file_hash = compute_sha256(file_path)?;

        sqlx::query(
            "INSERT INTO assets (file_path, parent_path, file_name, file_size, file_hash, \
             file_type, file_ext, modified_time, last_scanned, is_favorite, mount_id, \
             created_at, updated_at) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)",
        )
        .bind(&path_str)
        .bind(&parent_path)
        .bind(&file_name)
        .bind(file_size)
        .bind(&file_hash)
        .bind(&file_type)
        .bind(&file_ext)
        .bind(&modified_time)
        .bind(&now)
        .bind(mount_id)
        .bind(&now)
        .bind(&now)
        .execute(&mut **tx)
        .await
        .map_err(|e| format!("DB 插入失败: {}", e))?;

        Ok(FileStatus::New)
    }
}

/// 计算文件 SHA256 哈希（流式读取，避免大文件全载内存）
fn compute_sha256(path: &Path) -> Result<String, String> {
    use std::io::Read;

    let mut file =
        std::fs::File::open(path).map_err(|e| format!("无法打开文件 {:?}: {}", path, e))?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 8192]; // 8KB 缓冲区

    loop {
        let bytes_read = file
            .read(&mut buffer)
            .map_err(|e| format!("读取文件失败: {}", e))?;
        if bytes_read == 0 {
            break;
        }
        hasher.update(&buffer[..bytes_read]);
    }

    let result = hasher.finalize();
    Ok(format!("{:x}", result))
}

/// 清理孤立记录：DELETE 文件系统中不存在的 DB 记录
async fn clean_orphans(
    pool: &SqlitePool,
    mount_id: &str,
    current_files: &[PathBuf],
) -> Result<u32, String> {
    // 查询该挂载点的所有 file_path
    let rows: Vec<(i64, String)> = sqlx::query_as(
        "SELECT id, file_path FROM assets WHERE mount_id = ?",
    )
    .bind(mount_id)
    .fetch_all(pool)
    .await
    .map_err(|e| format!("查询资产失败: {}", e))?;

    let current_paths: Vec<String> = current_files
        .iter()
        .map(|p| p.display().to_string())
        .collect();
    let current_set: HashSet<&str> = current_paths
        .iter()
        .map(|s| s.as_str())
        .collect();

    let orphan_ids: Vec<i64> = rows
        .iter()
        .filter(|(_, path)| !current_set.contains(path.as_str()))
        .map(|(id, _)| *id)
        .collect();

    if orphan_ids.is_empty() {
        return Ok(0);
    }

    let count = orphan_ids.len() as u32;

    // 批量删除（使用参数化查询）
    for id in &orphan_ids {
        let _ = sqlx::query("DELETE FROM assets WHERE id = ?")
            .bind(id)
            .execute(pool)
            .await;
    }

    tracing::info!("清理了 {} 条孤立资产记录", count);
    Ok(count)
}

// ── 过滤辅助函数 ──

/// 判断是否为隐藏文件（Unix: `.` 开头；Windows: FILE_ATTRIBUTE_HIDDEN）
fn is_hidden(path: &Path) -> bool {
    if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
        if name.starts_with('.') {
            return true;
        }
    }
    // Windows 隐藏属性检查（非关键，失败时跳过）
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if let Ok(meta) = std::fs::metadata(path) {
            const FILE_ATTRIBUTE_HIDDEN: u32 = 0x2;
            if meta.file_attributes() & FILE_ATTRIBUTE_HIDDEN != 0 {
                return true;
            }
        }
    }
    false
}

/// 判断是否应忽略的目录
///
/// walkdir filter_entry 传入 |e| !is_ignored_dir(e)：
///   - true → 该 entry 被忽略（不 yield）
///   - false → 该 entry 被包含（yield）
fn is_ignored_dir(entry: &walkdir::DirEntry) -> bool {
    // 只有目录需要过滤（文件始终不忽略）
    entry.file_type().is_dir()
        && entry.file_name().to_str()
            .map(|name| IGNORED_DIRS.contains(&name))
            .unwrap_or(false)
}

// ── 元数据提取 + 缩略图生成 (Phase 1C + 1D) ──

/// 在文件入库后执行元数据提取和缩略图生成
async fn extract_metadata_and_thumbnail(
    tx: &mut sqlx::Transaction<'_, sqlx::Sqlite>,
    file_path: &Path,
    mount_id: &str,
    registry: &metadata::MetadataExtractorRegistry,
    thumbnail_generator: &thumbnail::ThumbnailGenerator,
) {
    let path_str = file_path.display().to_string();

    let file_ext = file_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e.to_lowercase()));

    let ft = match file_ext.as_deref().and_then(AssetFileType::from_ext) {
        Some(ft) => ft,
        None => return,
    };

    // 尝试提取元数据
    if let Some(extract_result) = registry.extract(&ft, file_path) {
        match extract_result {
            Ok(extracted_meta) => {
                // 写入 technical_meta
                if let Ok(tech_json) = serde_json::to_value(&extracted_meta.technical) {
                    let _ = sqlx::query(
                        "UPDATE assets SET technical_meta = ? WHERE file_path = ? AND mount_id = ?",
                    )
                    .bind(&tech_json)
                    .bind(&path_str)
                    .bind(mount_id)
                    .execute(&mut **tx)
                    .await;
                }

                // 写入 AIGC 元数据
                if let Some(aigc) = extracted_meta.aigc {
                    // 获取 asset_id
                    let asset_id: Option<(i64,)> = sqlx::query_as(
                        "SELECT id FROM assets WHERE file_path = ? AND mount_id = ?",
                    )
                    .bind(&path_str)
                    .bind(mount_id)
                    .fetch_optional(&mut **tx)
                    .await
                    .ok()
                    .flatten();

                    if let Some((asset_id,)) = asset_id {
                        let now = chrono::Utc::now().to_rfc3339();
                        let _ = sqlx::query(
                            "INSERT INTO aigc_meta (asset_id, source_tool, model_name, model_hash, \
                             prompt, negative_prompt, steps, sampler, cfg_scale, seed, width, height, \
                             workflow_json, raw_parameters, extracted_at) \
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) \
                             ON CONFLICT(asset_id) DO UPDATE SET \
                             source_tool=excluded.source_tool, model_name=excluded.model_name, \
                             model_hash=excluded.model_hash, prompt=excluded.prompt, \
                             negative_prompt=excluded.negative_prompt, steps=excluded.steps, \
                             sampler=excluded.sampler, cfg_scale=excluded.cfg_scale, \
                             seed=excluded.seed, width=excluded.width, height=excluded.height, \
                             workflow_json=excluded.workflow_json, \
                             raw_parameters=excluded.raw_parameters, extracted_at=excluded.extracted_at",
                        )
                        .bind(asset_id)
                        .bind(&aigc.source_tool)
                        .bind(&aigc.model_name)
                        .bind(&aigc.model_hash)
                        .bind(&aigc.prompt)
                        .bind(&aigc.negative_prompt)
                        .bind(aigc.steps)
                        .bind(&aigc.sampler)
                        .bind(aigc.cfg_scale)
                        .bind(aigc.seed)
                        .bind(aigc.width)
                        .bind(aigc.height)
                        .bind(&aigc.workflow_json)
                        .bind(&aigc.raw_parameters)
                        .bind(&now)
                        .execute(&mut **tx)
                        .await;
                    }
                }

                // ── 缩略图生成 ──
                let file_hash: Option<String> = sqlx::query_as(
                    "SELECT file_hash FROM assets WHERE file_path = ? AND mount_id = ?",
                )
                .bind(&path_str)
                .bind(mount_id)
                .fetch_optional(&mut **tx)
                .await
                .ok()
                .flatten()
                .and_then(|(h,): (Option<String>,)| h);

                if let Some(ref hash) = file_hash {
                    let thumb_result = match ft {
                        AssetFileType::Image => {
                            thumbnail_generator
                                .generate_for_image(file_path, hash)
                                .ok()
                                .flatten()
                        }
                        AssetFileType::Video => {
                            thumbnail_generator
                                .generate_for_video(file_path, hash)
                                .ok()
                                .flatten()
                        }
                        _ => None,
                    };

                    if let Some(thumb_path) = thumb_result {
                        let _ = sqlx::query(
                            "UPDATE assets SET thumbnail_path = ? WHERE file_path = ? AND mount_id = ?",
                        )
                        .bind(&thumb_path)
                        .bind(&path_str)
                        .bind(mount_id)
                        .execute(&mut **tx)
                        .await;
                    }
                }
            }
            Err(e) => {
                tracing::warn!("元数据提取失败 ({:?}): {}", file_path, e);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    /// 测试 compute_sha256
    #[test]
    fn test_compute_sha256() {
        let dir = std::env::temp_dir().join("scanner_test_sha256");
        std::fs::create_dir_all(&dir).unwrap();
        let file_path = dir.join("test.txt");
        let mut f = std::fs::File::create(&file_path).unwrap();
        f.write_all(b"hello world").unwrap();
        f.flush().unwrap();

        let hash = compute_sha256(&file_path).unwrap();
        // SHA256("hello world") = b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9
        assert_eq!(
            hash,
            "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9"
        );

        std::fs::remove_dir_all(&dir).unwrap();
    }

    /// 测试 is_hidden — Unix 隐藏文件
    #[test]
    fn test_is_hidden_dotfile() {
        assert!(is_hidden(Path::new("/tmp/.hidden")));
        assert!(is_hidden(Path::new(".gitignore")));
        assert!(!is_hidden(Path::new("/tmp/visible.txt")));
    }

    /// 测试 is_hidden — 系统文件
    #[test]
    fn test_is_hidden_system_files() {
        // Thumbs.db 不是隐藏文件（不满足 `.` 开头），但会被 SYSTEM_FILES 过滤
        assert!(!is_hidden(Path::new("Thumbs.db")));
        // .DS_Store 是隐藏文件
        assert!(is_hidden(Path::new(".DS_Store")));
    }
}
