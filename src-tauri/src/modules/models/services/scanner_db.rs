// ── Scanner DB (DRIFT-4 拆分: DB 写入 + scan_history 状态管理) ──
// 职责边界:
//   - models 表 INSERT/UPDATE (hash_algorithm 互斥双列 + I1) — 接受 caller 已算好的 hash
//   - 附属文件 3 字段 (D-5)
//   - scan_history 状态读写 (I4 + 端点 3 取消检查)
// 不依赖: walk / hash (hash 由 scanner_service 门面层算好后传入)
//
// 设计动机: 保持 scanner_db 纯 SQL 写入, 无 hash/broadcast 副作用。
// 三级跳过决策(mtime/size → hash 比对)由 scanner_service 门面层驱动,
// 这里只负责按决策结果执行 SQL。
//
// ponytail: 纯 SQL + 文件 IO,无 broadcast/semaphore 副作用 | 触发条件: 09 整体迁移
// 添加日期: 2026-07-16

use std::path::Path;

use sqlx::SqlitePool;

use super::scanner_walk::{AUX_CM_INFO, AUX_PREVIEW_EXTS, AUX_YAML};

// ═══════════════════════════════════════════════════════════════════
// models 表写入 (D-1 + I1 互斥双列)
// ═══════════════════════════════════════════════════════════════════

/// 文件元数据(供 upsert_model_skip / upsert_model_update 使用)
pub(crate) struct FileMeta {
    pub(crate) file_size: i64,
    pub(crate) path_str: String,
    pub(crate) file_name: String,
}

/// 取文件元数据(辅助函数)
pub(crate) fn stat_file(file_path: &Path) -> Result<FileMeta, String> {
    let metadata = std::fs::metadata(file_path).map_err(|e| format!("stat failed: {e}"))?;
    let file_size = metadata.len() as i64;
    let path_str = file_path.to_string_lossy().to_string();
    let file_name = file_path
        .file_stem()
        .and_then(|n| n.to_str())
        .unwrap_or("unknown")
        .to_string();
    Ok(FileMeta {
        file_size,
        path_str,
        file_name,
    })
}

/// 三级跳过 Level-1: 查询 DB 已有记录
/// 返回: (id, file_size, blake3_hash)
pub(crate) async fn fetch_existing_model(
    pool: &SqlitePool,
    path_str: &str,
) -> Result<Option<(i64, Option<i64>, Option<String>)>, String> {
    sqlx::query_as("SELECT id, file_size, blake3_hash FROM models WHERE file_path = ?")
        .bind(path_str)
        .fetch_optional(pool)
        .await
        .map_err(|e| format!("db select failed: {e}"))
}

/// 三级跳过 Level-1: size 匹配 → 标记 last_scanned_at (快速跳过)
pub(crate) async fn touch_last_scanned(pool: &SqlitePool, id: i64) -> Result<(), String> {
    sqlx::query(
        "UPDATE models SET last_scanned_at=datetime('now'), hash_computed_at=COALESCE(hash_computed_at, datetime('now')) WHERE id=?",
    )
    .bind(id)
    .execute(pool)
    .await
    .map_err(|e| format!("db touch failed: {e}"))?;
    Ok(())
}

/// 三级跳过 Level-3: hash 匹配 → 跳过但更新 file_size/algo
pub(crate) async fn update_size_algo(
    pool: &SqlitePool,
    id: i64,
    file_size: i64,
    algo: &str,
) -> Result<(), String> {
    sqlx::query(
        "UPDATE models SET last_scanned_at=datetime('now'), file_size=?, hash_algorithm=?, hash_computed_at=datetime('now') WHERE id=?",
    )
    .bind(file_size)
    .bind(algo)
    .bind(id)
    .execute(pool)
    .await
    .map_err(|e| format!("db update skip failed: {e}"))?;
    Ok(())
}

/// 三级跳过失败: 文件变更 → UPDATE (hash_algorithm 互斥双列 + I1)
pub(crate) async fn update_hash(
    pool: &SqlitePool,
    id: i64,
    file_size: i64,
    new_hash: &str,
    algo: &str,
) -> Result<(), String> {
    if algo == "blake3" {
        sqlx::query(
            "UPDATE models SET file_size=?, blake3_hash=?, sha256_hash=NULL, hash_algorithm='blake3', hash_computed_at=datetime('now'), last_scanned_at=datetime('now') WHERE id=?",
        )
        .bind(file_size)
        .bind(new_hash)
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| format!("db update blake3 failed: {e}"))?;
    } else {
        sqlx::query(
            "UPDATE models SET file_size=?, sha256_hash=?, blake3_hash=NULL, hash_algorithm='sha256', hash_computed_at=datetime('now'), last_scanned_at=datetime('now') WHERE id=?",
        )
        .bind(file_size)
        .bind(new_hash)
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| format!("db update sha256 failed: {e}"))?;
    }
    Ok(())
}

/// 新文件 → BLAKE3 入库（D-3 强制）
///
/// L9 P0-2 修复 (2026-07-20):
///   - INSERT model 后追加 capability enrichment
///   - 根据 file_path 推断 model_type (复用 metadata_enrich_service::infer_model_type_from_path)
///   - 按 model_type → capability 默认映射批量 INSERT OR IGNORE
///   - 修复根因: 原实现仅 INSERT models 表,capabilities 表 0 行 → recommend JOIN 0 items
pub(crate) async fn insert_model(
    pool: &SqlitePool,
    meta: &FileMeta,
    new_hash: &str,
    algo: &str,
) -> Result<(), String> {
    // 推断 model_type (供 capability enrichment 使用)
    let path = Path::new(&meta.path_str);
    let model_type = super::metadata_enrich_service::infer_model_type_from_path(path);

    // INSERT model + RETURNING id (SQLite 3.35+)
    let hash_col = if algo == "blake3" {
        "blake3_hash"
    } else {
        "sha256_hash"
    };
    let sql = format!(
        "INSERT INTO models (name, file_path, file_size, model_type, {hash_col}, hash_algorithm, hash_computed_at, source, storage, lifecycle_state, last_scanned_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, '{algo}', datetime('now'), 'local_scan', 'hot', 'scanned', datetime('now'), datetime('now'), datetime('now'))
         RETURNING id"
    );

    let row: (i64,) = sqlx::query_as(&sql)
        .bind(&meta.file_name)
        .bind(&meta.path_str)
        .bind(meta.file_size)
        .bind(&model_type)
        .bind(new_hash)
        .fetch_one(pool)
        .await
        .map_err(|e| format!("db insert {algo} failed: {e}"))?;
    let model_id = row.0;

    // L9 P0-2: capability enrichment — 按 model_type 默认映射批量 INSERT
    let caps = infer_default_capabilities(&model_type);
    for cap in caps {
        let _ = sqlx::query(
            "INSERT OR IGNORE INTO capabilities (model_id, capability, source) VALUES (?, ?, 'auto')",
        )
        .bind(model_id)
        .bind(cap)
        .execute(pool)
        .await;
    }

    Ok(())
}

/// L9 P0-2: model_type → capability 默认映射
///
/// 规则来源: 业务语义推导 (spec 未明确映射规则)
///   - checkpoint: 基础大模型,支持文生图/图生图/局部重绘/扩图
///   - lora: LoRA 适配器,继承基础模型能力 (文生图/图生图)
///   - vae: 编码器/解码器,无直接 capability (留空)
///   - tts: 文本转语音
///   - llm: 文本生成 (14 枚举中无对应,留空待 c4 用户/known-models 补)
///   - embedding: 语义检索 (14 枚举中无对应,留空)
///   - upscaler: 图像放大
///   - controlnet: 控制网络
///   - ipadapter: IP 适配 (图生图)
///
/// ponytail: 不在 spec 范围内的类型留空,等 c4 用户/known-models 补 | 触发条件: capability 枚举扩列
/// 添加日期: 2026-07-20
fn infer_default_capabilities(model_type: &str) -> Vec<&'static str> {
    match model_type {
        "checkpoint" => vec!["text_to_image", "image_to_image", "inpainting", "outpainting"],
        "lora" => vec!["text_to_image", "image_to_image"],
        "tts" => vec!["text_to_speech"],
        "upscaler" => vec!["upscaling"],
        "controlnet" => vec!["controlnet"],
        "ipadapter" => vec!["image_to_image"],
        // vae / llm / embedding / 未知类型: 无默认 capability,等 c4 enrichment
        _ => vec![],
    }
}

// ═══════════════════════════════════════════════════════════════════
// 附属文件关联 (D-5)
// ═══════════════════════════════════════════════════════════════════

/// D-5 附属文件关联:同名 .cm-info.json / .preview.{png,jpg,webp} / .yaml
///
/// 返回: 关联到的字段数(0~3)
pub(crate) async fn link_auxiliary_files(
    pool: &SqlitePool,
    file_path: &Path,
) -> Result<u32, String> {
    let parent = match file_path.parent() {
        Some(p) => p,
        None => return Ok(0),
    };
    let stem = match file_path.file_stem().and_then(|n| n.to_str()) {
        Some(s) => s,
        None => return Ok(0),
    };

    let mut linked = 0_u32;

    // 1. .cm-info.json
    let cm_info = parent.join(format!("{stem}.{AUX_CM_INFO}"));
    if cm_info.is_file() {
        if let Err(e) = update_aux_field(pool, file_path, "cm_info_path", &cm_info).await {
            tracing::warn!("link cm_info failed: {e}");
        } else {
            linked += 1;
        }
    }

    // 2. .preview.{png,jpg,jpeg,webp}
    for ext in AUX_PREVIEW_EXTS {
        let preview = parent.join(format!("{stem}.preview.{ext}"));
        if preview.is_file() {
            if let Err(e) = update_aux_field(pool, file_path, "preview_image_path", &preview).await
            {
                tracing::warn!("link preview failed: {e}");
            } else {
                linked += 1;
                break; // 只取第一个匹配的扩展名
            }
        }
    }

    // 3. .yaml
    let yaml_path = parent.join(format!("{stem}.{AUX_YAML}"));
    if yaml_path.is_file() {
        if let Err(e) = update_aux_field(pool, file_path, "yaml_path", &yaml_path).await {
            tracing::warn!("link yaml failed: {e}");
        } else {
            linked += 1;
        }
    }

    Ok(linked)
}

async fn update_aux_field(
    pool: &SqlitePool,
    file_path: &Path,
    field: &str,
    aux_path: &Path,
) -> Result<(), String> {
    let path_str = file_path.to_string_lossy().to_string();
    let aux_str = aux_path.to_string_lossy().to_string();

    // SQL 字段名固定枚举,避免注入
    let sql = match field {
        "cm_info_path" => {
            "UPDATE models SET cm_info_path=?, updated_at=datetime('now') WHERE file_path=?"
        }
        "preview_image_path" => {
            "UPDATE models SET preview_image_path=?, updated_at=datetime('now') WHERE file_path=?"
        }
        "yaml_path" => {
            "UPDATE models SET yaml_path=?, updated_at=datetime('now') WHERE file_path=?"
        }
        _ => return Err(format!("unknown aux field: {field}")),
    };

    sqlx::query(sql)
        .bind(&aux_str)
        .bind(&path_str)
        .execute(pool)
        .await
        .map_err(|e| format!("aux update failed: {e}"))?;
    Ok(())
}

// ═══════════════════════════════════════════════════════════════════
// scan_history 状态管理 (I4 + 端点 3 取消检查)
// ═══════════════════════════════════════════════════════════════════

/// 初始化 scan_history 行 (I4: 1 次扫描 1 条记录)
pub(crate) async fn init_scan_history(
    pool: &SqlitePool,
    scan_id: &str,
    root_path: &str,
) -> Result<(), String> {
    sqlx::query(
        "INSERT INTO scan_history (scan_id, root_path, status, models_found, models_added, models_updated, models_removed)
         VALUES (?, ?, 'running', 0, 0, 0, 0)",
    )
    .bind(scan_id)
    .bind(root_path)
    .execute(pool)
    .await
    .map_err(|e| format!("scan_history init failed: {e}"))?;
    Ok(())
}

/// 检查扫描是否被用户取消（端点 3 stop_scan 触发）
///
/// 策略:查询 scan_history 表 status 列
/// - 'cancelled' → true(停止扫描)
/// - 'running'/'completed' → false
/// - 不存在或查询失败 → false(默认继续,不阻断)
pub(crate) async fn is_cancelled(pool: &SqlitePool, scan_id: &str) -> bool {
    let row: Result<Option<(String,)>, _> =
        sqlx::query_as("SELECT status FROM scan_history WHERE scan_id = ?")
            .bind(scan_id)
            .fetch_optional(pool)
            .await;
    matches!(row, Ok(Some((ref status,))) if status == "cancelled")
}

/// 标记 scan_history 为 cancelled (停止扫描时)
pub(crate) async fn mark_cancelled(pool: &SqlitePool, scan_id: &str) {
    let _ = sqlx::query(
        "UPDATE scan_history SET status='cancelled', completed_at=datetime('now') WHERE scan_id=?",
    )
    .bind(scan_id)
    .execute(pool)
    .await;
}

/// 终结 scan_history (I4: 完成扫描)
pub(crate) async fn finalize_scan_history(
    pool: &SqlitePool,
    scan_id: &str,
    models_found: u32,
    models_added: u32,
    models_updated: u32,
    duration_sec: f64,
) -> Result<(), String> {
    sqlx::query(
        "UPDATE scan_history SET models_found=?, models_added=?, models_updated=?, models_removed=?, duration_sec=?, status='completed', completed_at=datetime('now') WHERE scan_id=?",
    )
    .bind(models_found as i64)
    .bind(models_added as i64)
    .bind(models_updated as i64)
    .bind(0_i64)
    .bind(duration_sec)
    .bind(scan_id)
    .execute(pool)
    .await
    .map_err(|e| format!("scan_history finalize failed: {e}"))?;
    Ok(())
}
