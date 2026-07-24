// ── ScannerService Facade (DRIFT-4 重构: 从 1011 行 → < 300 行) ──
// Phase B Step 1: 真实扫描入库 — D-1/2/3/5/6/7/8/11 决策全注入
//
// 职责(本门面):
//   1. 公开 API 编排: scan_paths / cancel_scan / get_status / find_orphans / emit_error
//   2. 三级跳过决策: mtime/size → hash 比对
//   3. SSE 事件推送: ScanEvent::Progress / Completed / Stopped
//   4. enrich 后台触发: B4-2 MetadataEnrichService 异步 enrich
//
// 拆出职责(由子模块承担):
//   - scanner_walk.rs  walkdir 收集候选文件 + 11 系统文件夹排除 + 12 扩展名白名单
//   - scanner_hash.rs  4 路并发 BLAKE3 + SHA256 降级
//   - scanner_db.rs    models 表读写 + 附属文件 3 字段 + scan_history 状态
//
// ponytail: 门面保留 start_scan 兼容 + scan_paths 真实实现 | 触发条件: 09 整体迁移
// 添加日期: 2026-07-16

use std::path::Path;
use std::time::Instant;

use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use tokio::sync::broadcast;

use crate::models::scanner::{
    ScanCompletedSummary, ScanErrorSummary, ScanEvent, ScannerProgress, ScanStatus,
};

use super::scanner_db::{
    fetch_existing_model, finalize_scan_history, init_scan_history, insert_model,
    is_cancelled, link_auxiliary_files, mark_cancelled, stat_file, touch_last_scanned,
    update_hash, update_size_algo,
};
use super::scanner_hash::HashCoordinator;
use super::scanner_walk::collect_candidate_files;

// ── D-7: 批量大小（每批取消检查 1 次）──
const SCAN_BATCH_SIZE: usize = 50;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanRequest {
    pub paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanResponse {
    pub scan_id: String,
    pub status: String, // "accepted"
    pub message: String,
}

/// 扫描结果汇总（与 ScanCompletedSummary 解耦,9 模块自己用）
#[derive(Debug, Default, Clone)]
pub struct ScanStats {
    pub scanned: u32,
    pub added: u32,
    pub updated: u32,
    pub skipped: u32,
    pub failed: u32,
    pub aux_files_linked: u32,
}

/// 09 ScannerService — 本地 AI 模型扫描门面
#[derive(Clone)]
pub struct ScannerService {
    pool: SqlitePool,
    event_tx: broadcast::Sender<ScanEvent>,
    hash_coord: HashCoordinator,
}

impl ScannerService {
    /// 构造:接收 pool + broadcast sender(与 02 asset scanner 一致签名)
    pub fn new(pool: SqlitePool, event_tx: broadcast::Sender<ScanEvent>) -> Self {
        Self {
            pool,
            event_tx,
            hash_coord: HashCoordinator::new(),
        }
    }

    /// mock-first 兼容:接收空 pool 时仅做 accepted 响应
    /// (Phase A 路径,B1-2 仍保留,便于逐步迁移)
    pub async fn start_scan(&self, req: ScanRequest) -> Result<ScanResponse, String> {
        if req.paths.is_empty() {
            return Err("paths must not be empty (902002)".into());
        }

        let scan_id = format!(
            "scan-{}",
            uuid::Uuid::new_v4()
                .to_string()
                .split('-')
                .next()
                .unwrap_or("00000000")
        );

        // 入参: paths 中的目录必须存在（902003 错误码触发）
        for path in &req.paths {
            let p = Path::new(path);
            if !p.exists() || !p.is_dir() {
                return Err(format!(
                    "scan path not found or not a directory (902003): {path}"
                ));
            }
        }

        Ok(ScanResponse {
            scan_id: scan_id.clone(),
            status: "accepted".to_string(),
            message: format!("scanning {} path(s)", req.paths.len()),
        })
    }

    /// 真实扫描入口:B1-2 升级(门面编排)
    pub async fn scan_paths(
        &self,
        scan_id: &str,
        root_path: &str,
    ) -> Result<ScanStats, String> {
        let start_time = Instant::now();
        let root = Path::new(root_path);
        if !root.is_dir() {
            return Err(format!("scan path not found: {root_path}"));
        }

        // ── 1. walkdir 收集候选文件(委托 scanner_walk)──
        let candidates = collect_candidate_files(root);
        let total = candidates.len() as u32;
        tracing::info!(
            "scan: collected {} candidate files from {}",
            total,
            root_path
        );

        // ── 初始化 scan_history(I4) ──
        init_scan_history(&self.pool, scan_id, root_path).await?;

        // ── 2-4. 三级跳过 + BLAKE3 并发 + 增量去重(门面编排,DB/Hash 委托子模块)──
        let mut stats = ScanStats {
            scanned: total,
            ..Default::default()
        };

        for chunk in candidates.chunks(SCAN_BATCH_SIZE) {
            // ── 取消检查(端点 3) ──
            if is_cancelled(&self.pool, scan_id).await {
                tracing::info!("scan: cancelled by user, scan_id={scan_id}");
                mark_cancelled(&self.pool, scan_id).await;
                let _ = self.event_tx.send(ScanEvent::Stopped {
                    scan_id: scan_id.to_string(),
                    mount_id: String::new(),
                    status: "cancelled".to_string(),
                    scanned: stats.added + stats.updated + stats.skipped + stats.failed,
                    timestamp: chrono::Utc::now().to_rfc3339(),
                });
                return Ok(stats);
            }

            for file_path in chunk {
                let file_status =
                    self.process_single_file(scan_id, file_path).await;
                match file_status {
                    Ok(FileStatus::New) => stats.added += 1,
                    Ok(FileStatus::Updated) => stats.updated += 1,
                    Ok(FileStatus::Skipped) => stats.skipped += 1,
                    Ok(FileStatus::NewWithAux) => {
                        stats.added += 1;
                        stats.aux_files_linked += 1;
                    }
                    Err(e) => {
                        stats.failed += 1;
                        tracing::warn!(
                            "scan: skip file (failed): {file_path:?} → {e}"
                        );
                    }
                }

                // ── 6. 推送进度事件(每文件 1 次,失败也推)──
                let processed = stats.added + stats.updated + stats.skipped + stats.failed;
                let _ = self.event_tx.send(ScanEvent::Progress(ScannerProgress {
                    scan_id: scan_id.to_string(),
                    mount_id: String::new(),
                    current_file: Some(file_path.display().to_string()),
                    scanned: processed,
                    total,
                    status: ScanStatus::Progress,
                }));
            }

            // 批量结束 → 让出 runtime
            tokio::task::yield_now().await;
        }

        // ── 6. 写 scan_history 终结(I4) ──
        let duration = start_time.elapsed().as_secs_f64();
        finalize_scan_history(
            &self.pool,
            scan_id,
            total,
            stats.added,
            stats.updated,
            duration,
        )
        .await?;

        // ── 7. 推送完成事件 ──
        let _ = self.event_tx.send(ScanEvent::Completed(ScanCompletedSummary {
            scan_id: scan_id.to_string(),
            mount_id: String::new(),
            status: "completed".to_string(),
            scanned: stats.scanned,
            new: stats.added,
            updated: stats.updated,
            skipped: stats.skipped,
            orphans_cleaned: 0,
            duration_ms: (duration * 1000.0) as u64,
        }));

        // ── B4-2: 异步 enrich ──
        let enrich_pool = self.pool.clone();
        let enrich_scan_id = scan_id.to_string();
        tokio::spawn(async move {
            trigger_enrich_after_scan(&enrich_pool, &enrich_scan_id).await;
        });

        Ok(stats)
    }

    /// 处理单个文件:三级跳过 + 入库/更新 + 关联附属文件(门面编排)
    async fn process_single_file(
        &self,
        _scan_id: &str,
        file_path: &Path,
    ) -> Result<FileStatus, String> {
        let meta = stat_file(file_path)?;

        // Level-1: 查询 DB 已有记录
        if let Some((id, db_size, db_hash)) = fetch_existing_model(&self.pool, &meta.path_str).await? {
            // Level 1: size 匹配 → 快速跳过
            if db_size == Some(meta.file_size) {
                touch_last_scanned(&self.pool, id).await?;
                return Ok(FileStatus::Skipped);
            }

            // Level 2: 重新算 hash (size 变化触发)
            let (new_hash, algo) = self
                .hash_coord
                .compute_with_semaphore(file_path)
                .await?;

            // Level 3: hash 匹配 → 跳过
            if db_hash.as_deref() == Some(&new_hash) {
                update_size_algo(&self.pool, id, meta.file_size, algo).await?;
                return Ok(FileStatus::Skipped);
            }

            // 变更 → UPDATE
            update_hash(&self.pool, id, meta.file_size, &new_hash, algo).await?;
            return Ok(FileStatus::Updated);
        }

        // 新文件 → BLAKE3 入库(D-3 强制)
        let (new_hash, algo) = self
            .hash_coord
            .compute_with_semaphore(file_path)
            .await?;
        insert_model(&self.pool, &meta, &new_hash, algo).await?;

        // 关联附属文件
        let aux_linked = link_auxiliary_files(&self.pool, file_path).await?;
        if aux_linked > 0 {
            return Ok(FileStatus::NewWithAux);
        }

        Ok(FileStatus::New)
    }

    /// 查询孤儿记录:file_path 不存在
    pub async fn find_orphans(&self, root_path: &str) -> Result<Vec<(i64, String)>, String> {
        let prefix = root_path.trim_end_matches('/').trim_end_matches('\\');
        let like_pattern = format!("{prefix}%");

        let rows: Vec<(i64, String)> = sqlx::query_as(
            "SELECT id, file_path FROM models WHERE file_path LIKE ? AND storage='hot'",
        )
        .bind(&like_pattern)
        .fetch_all(&self.pool)
        .await
        .map_err(|e| format!("db query failed: {e}"))?;

        let mut orphans = Vec::new();
        for (id, path) in rows {
            if !Path::new(&path).exists() {
                orphans.push((id, path));
            }
        }
        Ok(orphans)
    }

    /// 推送错误事件(供 API 层 catch 错误时调用)
    pub fn emit_error(&self, scan_id: &str, root_path: &str, error: &str) {
        let _ = self.event_tx.send(ScanEvent::Error(ScanErrorSummary {
            scan_id: scan_id.to_string(),
            mount_id: String::new(),
            error: error.to_string(),
            error_code: 101006,
            scanned: 0,
        }));
        tracing::error!("scan error: scan_id={scan_id}, root={root_path}: {error}");
    }

    /// 检查扫描是否被用户取消(端点 3 stop_scan 触发) — 转委托 scanner_db
    pub async fn is_cancelled(&self, scan_id: &str) -> bool {
        is_cancelled(&self.pool, scan_id).await
    }

    /// 取消扫描(端点 3 调用,门面公开 API)
    pub async fn cancel_scan(&self, scan_id: &str) {
        mark_cancelled(&self.pool, scan_id).await;
    }

    /// 获取扫描状态(供 API 层查询进度)
    pub async fn get_status(&self, scan_id: &str) -> Result<Option<String>, String> {
        let row: Option<(String,)> = sqlx::query_as(
            "SELECT status FROM scan_history WHERE scan_id = ?",
        )
        .bind(scan_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| format!("db query failed: {e}"))?;
        Ok(row.map(|(s,)| s))
    }
}

// ── 单文件处理结果 ──
#[derive(Debug, PartialEq, Eq)]
enum FileStatus {
    New,
    Updated,
    Skipped,
    NewWithAux,
}

/// B4-2: ScanEvent::Completed 触发后,异步 enrich 本次扫描的所有 model
async fn trigger_enrich_after_scan(pool: &SqlitePool, scan_id: &str) {
    use crate::modules::models::events::emit::{emit_model_enriched, ModelEnrichedPayload};
    use crate::modules::models::services::metadata_enrich_service::MetadataEnrichService;

    // 1. 查 scan_history 拿到 root_path + 启动时间
    let scan_info: Option<(String, String)> = match sqlx::query_as(
        "SELECT root_path, started_at FROM scan_history WHERE scan_id = ?",
    )
    .bind(scan_id)
    .fetch_optional(pool)
    .await
    {
        Ok(r) => r,
        Err(e) => {
            tracing::warn!("enrich: scan_history lookup failed: {e}");
            return;
        }
    };

    let (root_path, _started_at) = match scan_info {
        Some(s) => s,
        None => {
            tracing::warn!("enrich: scan_id {scan_id} not found in scan_history");
            return;
        }
    };

    // 2. 查该 root_path 下所有 model
    let prefix = root_path.trim_end_matches('/').trim_end_matches('\\');
    let like_pattern = format!("{prefix}%");

    let candidates: Vec<(i64, String)> = match sqlx::query_as(
        "SELECT id, file_path FROM models
         WHERE file_path LIKE ? AND last_scanned_at >= datetime('now', '-5 minutes')
         ORDER BY id",
    )
    .bind(&like_pattern)
    .fetch_all(pool)
    .await
    {
        Ok(c) => c,
        Err(e) => {
            tracing::warn!("enrich: candidates query failed: {e}");
            return;
        }
    };

    if candidates.is_empty() {
        tracing::info!("enrich: no candidates found for scan_id={scan_id}");
        return;
    }

    tracing::info!(
        "enrich: starting for scan_id={scan_id} root={root_path} count={}",
        candidates.len()
    );

    // 3. 并发 enrich
    let svc = MetadataEnrichService::new(pool.clone());
    let scan_id_owned = scan_id.to_string();
    let mut handles = Vec::with_capacity(candidates.len());
    for (id, path) in candidates {
        let svc_clone = svc.clone();
        let scan_id_clone = scan_id_owned.clone();
        let path_clone = path.clone();
        handles.push(tokio::spawn(async move {
            match svc_clone.enrich_one(id, &path_clone).await {
                Ok(result) => {
                    emit_model_enriched(ModelEnrichedPayload {
                        scan_id: scan_id_clone,
                        model_id: id,
                        file_path: path_clone,
                        model_type: result.model_type,
                        framework: result.framework,
                        model_family: result.model_family,
                        base_model: result.base_model,
                        timestamp: chrono::Utc::now().to_rfc3339(),
                    });
                }
                Err(e) => {
                    tracing::warn!("enrich: id={id} path={path_clone} failed: {e}");
                }
            }
        }));
    }
    for h in handles {
        let _ = h.await;
    }

    tracing::info!("enrich: completed for scan_id={scan_id}");
}

// ═══════════════════════════════════════════════════════════════════
// 单元测试 — 端到端集成测试(因拆分后子模块测试已就近放置)
// 保留必要的端到端 cases 以验证门面协调逻辑
// ═══════════════════════════════════════════════════════════════════

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::SqlitePool;
    use tempfile::TempDir;

    /// 真实入库:B1-2 真实扫描流程(端到端门面)
    #[tokio::test]
    async fn test_real_scan_inserts_to_models() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations")
            .run(&pool)
            .await
            .unwrap();

        let tmp = TempDir::new().unwrap();
        let p1 = tmp.path().join("alpha.safetensors");
        let p2 = tmp.path().join("beta.gguf");
        std::fs::write(&p1, b"alpha model bytes 1024").unwrap();
        std::fs::write(&p2, b"beta gguf bytes 1024").unwrap();
        std::fs::write(tmp.path().join("readme.txt"), b"ignored").unwrap();

        let (tx, _rx) = broadcast::channel::<ScanEvent>(64);
        let svc = ScannerService::new(pool.clone(), tx);

        let stats = svc
            .scan_paths("test-scan-1", tmp.path().to_str().unwrap())
            .await
            .expect("scan_paths should succeed");

        assert_eq!(stats.scanned, 2);
        assert_eq!(stats.added, 2);

        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM models")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(count, 2);

        let (algo, hash, file_path): (String, String, String) = sqlx::query_as(
            "SELECT hash_algorithm, blake3_hash, file_path FROM models WHERE file_path=?",
        )
        .bind(p1.to_string_lossy().to_string())
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(algo, "blake3");
        assert_eq!(hash.len(), 64);
        assert!(file_path.ends_with("alpha.safetensors"));
    }

    /// 三级跳过:第二次扫描 mtime+size 未变 → skipped
    #[tokio::test]
    async fn test_three_level_skip_mtime_unchanged() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations")
            .run(&pool)
            .await
            .unwrap();

        let tmp = TempDir::new().unwrap();
        let p1 = tmp.path().join("keep.safetensors");
        std::fs::write(&p1, b"some model data 512").unwrap();

        let (tx, _rx) = broadcast::channel::<ScanEvent>(64);
        let svc = ScannerService::new(pool.clone(), tx);

        let s1 = svc
            .scan_paths("scan-A", tmp.path().to_str().unwrap())
            .await
            .unwrap();
        assert_eq!(s1.added, 1);

        let s2 = svc
            .scan_paths("scan-B", tmp.path().to_str().unwrap())
            .await
            .unwrap();
        assert_eq!(s2.skipped, 1, "mtime+size 未变应跳过");
    }

    /// D-5: 附属文件 3 字段自动关联
    #[tokio::test]
    async fn test_d5_auxiliary_files_3_fields() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations")
            .run(&pool)
            .await
            .unwrap();

        let tmp = TempDir::new().unwrap();
        let p1 = tmp.path().join("my_model.safetensors");
        std::fs::write(&p1, b"main model").unwrap();
        std::fs::write(tmp.path().join("my_model.cm-info.json"), b"{}").unwrap();
        std::fs::write(tmp.path().join("my_model.preview.png"), b"PNGDATA").unwrap();
        std::fs::write(tmp.path().join("my_model.yaml"), b"key: value").unwrap();

        let (tx, _rx) = broadcast::channel::<ScanEvent>(64);
        let svc = ScannerService::new(pool.clone(), tx);
        let stats = svc
            .scan_paths("scan-aux", tmp.path().to_str().unwrap())
            .await
            .unwrap();

        assert_eq!(stats.added, 1);
        assert_eq!(stats.aux_files_linked, 1);

        let row: (Option<String>, Option<String>, Option<String>) = sqlx::query_as(
            "SELECT cm_info_path, preview_image_path, yaml_path FROM models WHERE file_path=?",
        )
        .bind(p1.to_string_lossy().to_string())
        .fetch_one(&pool)
        .await
        .unwrap();
        assert!(row.0.unwrap().contains("cm-info.json"));
        assert!(row.1.unwrap().contains("preview.png"));
        assert!(row.2.unwrap().contains("yaml"));
    }

    /// I4: scan_history 每次扫描 1 条记录
    #[tokio::test]
    async fn test_scan_history_i4_one_record_per_scan() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations")
            .run(&pool)
            .await
            .unwrap();

        let tmp = TempDir::new().unwrap();
        std::fs::write(tmp.path().join("h.safetensors"), b"data").unwrap();

        let (tx, _rx) = broadcast::channel::<ScanEvent>(64);
        let svc = ScannerService::new(pool.clone(), tx);

        svc.scan_paths("scan-X1", tmp.path().to_str().unwrap())
            .await
            .unwrap();
        svc.scan_paths("scan-X2", tmp.path().to_str().unwrap())
            .await
            .unwrap();

        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM scan_history")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(count, 2);

        let (found, added, status, completed): (i64, i64, String, Option<String>) =
            sqlx::query_as(
                "SELECT models_found, models_added, status, completed_at FROM scan_history WHERE scan_id=?",
            )
            .bind("scan-X1")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(found, 1);
        assert_eq!(added, 1);
        assert_eq!(status, "completed");
        assert!(completed.is_some());
    }

    /// 推送 ScanEvent::Progress 与 Completed
    #[tokio::test]
    async fn test_sse_progress_events_emitted() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations")
            .run(&pool)
            .await
            .unwrap();

        let tmp = TempDir::new().unwrap();
        for i in 0..3 {
            std::fs::write(
                tmp.path().join(format!("m{i}.safetensors")),
                b"data",
            )
            .unwrap();
        }

        let (tx, mut rx) = broadcast::channel::<ScanEvent>(64);
        let svc = ScannerService::new(pool, tx);

        let collector = tokio::spawn(async move {
            let mut progress_count = 0_u32;
            let mut completed = false;
            while let Ok(ev) = rx.recv().await {
                match ev {
                    ScanEvent::Progress(_) => progress_count += 1,
                    ScanEvent::Completed(_) => completed = true,
                    _ => {}
                }
                if completed {
                    break;
                }
            }
            (progress_count, completed)
        });

        svc.scan_paths("scan-sse", tmp.path().to_str().unwrap())
            .await
            .unwrap();

        let (progress_count, completed) = collector.await.unwrap();
        assert!(completed);
        assert!(progress_count >= 3);
    }
}
