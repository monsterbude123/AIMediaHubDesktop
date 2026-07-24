// ── Asset Deduplication Service (25-asset-deduplication) ──
//
// ponytail: 契约源 [docs/contracts/changes/25-asset-deduplication/api-contracts.md §1.5]
//   + [docs/contracts/changes/25-asset-deduplication/validation-rules.md §1]
//
// 设计要点 (T2/T3/T4):
// - list_duplicate_groups: 纯查询 — 无事务 / 无锁
// - preview: 纯查询,跨盘保护 + strategy 计算,无 DB 写入
// - execute: 跨盘保护 + strategy + 单事务全量 DELETE + 事务外缩略图清理
// - 走 idx_assets_file_hash 索引 (BR-1, schema.sql:25)
// - ORDER BY count DESC, total_size DESC (groups 主排序,域最大值优先)
// - items 子查询 ORDER BY modified_time ASC, id ASC (BR-3 stable order)
// - file_type 默认 "image,video" (BR-2,Phase 1 默认值)
// - page_size ∈ [1, 100],page ≥ 1 (BR-4)
//
// 添加日期: 2026-07-19

use crate::models::dedup::{
    DedupeRequest, DedupeResponse, DedupeSkipped, DedupeStrategy, DuplicateGroup,
    DuplicateGroupItem, DuplicateGroupList,
};
use crate::utils::error::AppError;
use axum::http::StatusCode;
use chrono::{DateTime, Utc};
use sqlx::{Row, SqlitePool};
use std::collections::HashSet;

/// 默认 file_type 范围 (Phase 1, 与 Intake A6 一致)
pub const DEFAULT_FILE_TYPES: &str = "image,video";

/// page_size 上限 (api-contracts §1.1)
pub const MAX_PAGE_SIZE: u32 = 100;
/// page_size 下限
pub const MIN_PAGE_SIZE: u32 = 1;
/// page 下限
pub const MIN_PAGE: u32 = 1;

/// 列出重复组 (GET /api/v1/assets/duplicates 主查询)
///
/// ## 参数
/// - `pool`: 数据库连接池
/// - `file_type_csv`: CSV 字符串,如 "image,video";None 或空 → 使用默认 `image,video`
/// - `page`: 页码 (>= 1)
/// - `page_size`: 每页数 ([1, 100])
///
/// ## 返回
/// - `DuplicateGroupList` 包含 groups + total_groups + total_duplicates
///
/// ## 错误
/// - `page < 1` 或 `page_size ∉ [1, 100]` → AppError::Error (code 103001)
/// - DB 错误 → AppError::Critical (code 100001)
///
/// ## 性能
/// - 主查询走 idx_assets_file_hash
/// - items 子查询按 group 循环 (N+1),Phase 1 接受;Phase 2 可改 CTE
pub async fn list_duplicate_groups(
    pool: &SqlitePool,
    file_type_csv: Option<&str>,
    page: u32,
    page_size: u32,
) -> Result<DuplicateGroupList, AppError> {
    // ── 参数校验 ──
    if page < MIN_PAGE {
        return Err(AppError::Error {
            code: 103001,
            message: format!("page 必须 >= {MIN_PAGE}"),
            status: StatusCode::BAD_REQUEST,
        });
    }
    if !(MIN_PAGE_SIZE..=MAX_PAGE_SIZE).contains(&page_size) {
        return Err(AppError::Error {
            code: 103001,
            message: format!("page_size 必须在 {MIN_PAGE_SIZE}-{MAX_PAGE_SIZE} 之间"),
            status: StatusCode::BAD_REQUEST,
        });
    }

    // ── 解析 file_type (BR-2) ──
    let file_types_owned: String;
    let resolved_csv: &str = match file_type_csv {
        Some(s) if !s.trim().is_empty() => {
            file_types_owned = s.to_string();
            &file_types_owned
        }
        _ => DEFAULT_FILE_TYPES,
    };
    let file_types: Vec<String> = resolved_csv
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    if file_types.is_empty() {
        return Err(AppError::Error {
            code: 103001,
            message: "file_type 至少需要一个有效 token".to_string(),
            status: StatusCode::BAD_REQUEST,
        });
    }

    // ── 构建 IN 子句 ──
    let placeholders: Vec<String> = file_types.iter().map(|_| "?".to_string()).collect();
    let in_clause = placeholders.join(",");

    // ── groups 主查询 ──
    // SQL: 走 idx_assets_file_hash
    let sql = format!(
        "SELECT file_hash, \
                COUNT(*) AS cnt, \
                COALESCE(SUM(file_size), 0) AS total_size, \
                MIN(modified_time) AS earliest_modified, \
                MAX(modified_time) AS latest_modified, \
                json_group_array(DISTINCT mount_id) AS mount_ids_json \
         FROM assets \
         WHERE file_hash IS NOT NULL \
           AND file_type IN ({in_clause}) \
         GROUP BY file_hash \
         HAVING COUNT(*) > 1 \
         ORDER BY cnt DESC, total_size DESC \
         LIMIT ? OFFSET ?"
    );

    let offset = ((page - 1) * page_size) as i64;
    let limit = page_size as i64;

    let mut q = sqlx::query(&sql);
    for t in &file_types {
        q = q.bind(t);
    }
    q = q.bind(limit).bind(offset);

    let rows = q.fetch_all(pool).await.map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {e}"),
        source: anyhow::anyhow!(e),
    })?;

    // ── 解析每行 → DuplicateGroup ──
    let mut groups: Vec<DuplicateGroup> = Vec::with_capacity(rows.len());
    for row in rows {
        let file_hash: String = row.try_get("file_hash").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 file_hash 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let count: i64 = row.try_get("cnt").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 cnt 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let total_size: i64 = row.try_get("total_size").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 total_size 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let earliest_str: String = row.try_get("earliest_modified").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 earliest_modified 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let latest_str: String = row.try_get("latest_modified").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 latest_modified 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let mount_ids_json: Option<String> =
            row.try_get("mount_ids_json").map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("解析 mount_ids_json 失败: {e}"),
                source: anyhow::anyhow!(e),
            })?;

        let earliest_modified = parse_rfc3339(&earliest_str)?;
        let latest_modified = parse_rfc3339(&latest_str)?;
        let mount_ids = parse_mount_ids_json(mount_ids_json.as_deref())?;

        // ── items 子查询 (按 group 循环) ──
        let items = fetch_group_items(pool, &file_hash).await?;

        groups.push(DuplicateGroup {
            file_hash,
            count,
            total_size,
            earliest_modified,
            latest_modified,
            mount_ids,
            items,
        });
    }

    // ── 计算 total_groups / total_duplicates ──
    Ok(DuplicateGroupList::compute_totals(groups))
}

/// 组内 items 子查询 (按 modified_time ASC, id ASC 排序)
async fn fetch_group_items(
    pool: &SqlitePool,
    file_hash: &str,
) -> Result<Vec<DuplicateGroupItem>, AppError> {
    let rows = sqlx::query(
        "SELECT a.id, a.file_path, a.file_size, a.modified_time, \
                (SELECT COUNT(*) FROM asset_tags WHERE asset_id = a.id) AS tag_count, \
                a.mount_id, a.thumbnail_path \
         FROM assets a \
         WHERE a.file_hash = ? \
         ORDER BY a.modified_time ASC, a.id ASC",
    )
    .bind(file_hash)
    .fetch_all(pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败 (items): {e}"),
        source: anyhow::anyhow!(e),
    })?;

    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        let id: i64 = row.try_get("id").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 item.id 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let file_path: String = row.try_get("file_path").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 item.file_path 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let file_size: i64 = row.try_get("file_size").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 item.file_size 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let modified_str: String = row.try_get("modified_time").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 item.modified_time 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let tag_count: i64 = row.try_get("tag_count").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 item.tag_count 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let mount_id: String = row.try_get("mount_id").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 item.mount_id 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let thumbnail_path: Option<String> = row.try_get("thumbnail_path").map_err(|e| {
            AppError::Critical {
                code: 100001,
                message: format!("解析 item.thumbnail_path 失败: {e}"),
                source: anyhow::anyhow!(e),
            }
        })?;

        let modified_time = parse_rfc3339(&modified_str)?;

        items.push(DuplicateGroupItem {
            id,
            file_path,
            file_size,
            modified_time,
            tag_count,
            mount_id,
            thumbnail_path,
        });
    }
    Ok(items)
}

/// 解析 RFC3339 时间戳
fn parse_rfc3339(s: &str) -> Result<DateTime<Utc>, AppError> {
    DateTime::parse_from_rfc3339(s)
        .map(|d| d.with_timezone(&Utc))
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("时间戳解析失败: {s} -> {e}"),
            source: anyhow::anyhow!(e),
        })
}

/// 解析 json_group_array(DISTINCT mount_id) 的结果
///
/// SQLite 返回 JSON 字符串如 `["m1","m2"]` 或 `[null]` (mount_id 全为 NULL 时)
/// 或 `["m1",null,"m2"]` (混合)
fn parse_mount_ids_json(s: Option<&str>) -> Result<Vec<String>, AppError> {
    match s {
        None => Ok(Vec::new()),
        Some("[]") => Ok(Vec::new()),
        Some("[null]") => Ok(Vec::new()),
        Some(json) => {
            // 解析 JSON 数组,过滤 null
            let arr: Vec<Option<String>> =
                serde_json::from_str(json).map_err(|e| AppError::Critical {
                    code: 100001,
                    message: format!("mount_ids JSON 解析失败: {json} -> {e}"),
                    source: anyhow::anyhow!(e),
                })?;
            Ok(arr.into_iter().flatten().collect())
        }
    }
}

// ── T3: dedupe preview ──

/// Dedupe 预览 (不修改数据库) — 计算将删除/保留/跳过的明细
///
/// ## 行为 (BR-9 / validation-rules §1.9)
/// - 仍执行: 重复组查询 → cross_mount_filter → strategy 计算
/// - **不**执行: DELETE、缩略图清理
/// - **不**持 dedupe_lock(避免阻塞扫描)
/// - `keep_all` 走 no-op 路径
///
/// ## 返回
/// - `DedupeResponse`, `note` 字段:
///   - keep_all → "strategy=keep_all is no-op"
///   - preview → "preview mode — no DB changes"
///   - 其他 → `None`
///
/// ## 错误
/// - file_type 全空 → AppError::Error (code 103001)
/// - DB 错误 → AppError::Critical (code 100001)
pub async fn dedupe_preview(
    pool: &SqlitePool,
    req: &DedupeRequest,
) -> Result<DedupeResponse, AppError> {
    // keep_all 直接返回 no-op (BR-8)
    if req.strategy == DedupeStrategy::KeepAll {
        return Ok(DedupeResponse::keep_all_noop());
    }

    // 解析 file_type
    let file_types = resolve_file_types(req.file_type.as_deref())?;

    // 1. 查询重复组(走 list_duplicate_groups 复用逻辑)
    let groups = query_duplicate_groups_for_dedupe(pool, &file_types).await?;

    // 2. 跨盘保护 + strategy 计算
    let (deletable, skipped) = partition_groups(groups, req.strategy);

    // 3. 计算 deleted/kept/freed
    let mut deleted_ids: Vec<i64> = Vec::new();
    let mut kept_ids: Vec<i64> = Vec::new();
    let mut freed_bytes: i64 = 0;
    for (g, deleted_item_ids) in &deletable {
        kept_ids.push(g.items.first().map(|i| i.id).unwrap_or(0));
        for item in &g.items {
            if deleted_item_ids.contains(&item.id) {
                deleted_ids.push(item.id);
                freed_bytes += item.file_size;
            }
        }
    }

    Ok(DedupeResponse {
        deleted_ids,
        kept_ids,
        skipped,
        failed: Vec::new(),
        freed_bytes,
        thumbnail_cleanup_warnings: 0,
        note: Some("preview mode — no DB changes".to_string()),
    })
}

// ── T4: dedupe execute ──

/// Dedupe 执行(单事务全量 DELETE + 事务外缩略图清理)
///
/// ## 行为 (api-contracts §3.6)
/// 1. 持 dedupe_lock(409 + 102001 若扫描占用)
/// 2. 跨盘保护 → skipped
/// 3. strategy 计算 → deleted_ids + kept_ids
/// 4. BEGIN TRANSACTION → 逐个 DELETE → 任一失败 → ROLLBACK + 100002
/// 5. COMMIT
/// 6. 事务外:best-effort 缩略图清理,失败累加 `thumbnail_cleanup_warnings`
/// 7. 返回 `DedupeResponse`
///
/// ## 错误
/// - dedupe_lock 占用 → AppError::Error (code 102001, HTTP 409)
/// - 事务内 DELETE 失败 → AppError::Critical (code 100002, HTTP 500)
/// - DB 错误 → AppError::Critical (code 100001, HTTP 500)
pub async fn dedupe_execute(
    pool: &SqlitePool,
    dedupe_lock: &tokio::sync::Mutex<()>,
    req: &DedupeRequest,
) -> Result<DedupeResponse, AppError> {
    // 1. 持锁(BR-3 决策: try_lock 避免挂死)
    let _guard = dedupe_lock.try_lock().map_err(|_| AppError::Error {
        code: 102001,
        message: "去重操作与扫描任务互斥,请等待扫描完成".to_string(),
        status: StatusCode::CONFLICT,
    })?;

    // keep_all → 立即返回 no-op (BR-8, **不**持锁生效? 但 _guard 已持 — 与 §3.5 一致只持一次)
    // 实际上 validation-rules §6.3 明确 keep_all **不**持锁;故放在锁外
    // 修正: keep_all 应走 dedupe_preview 的逻辑,execute 不应处理 keep_all
    // 由 API handler 层分流:keep_all → preview,其他 → execute
    // 此处不再拦截

    // 2. 解析 file_type
    let file_types = resolve_file_types(req.file_type.as_deref())?;

    // 3. 查询重复组
    let groups = query_duplicate_groups_for_dedupe(pool, &file_types).await?;

    // 4. 跨盘保护 + strategy
    let (deletable, skipped) = partition_groups(groups, req.strategy);

    // 5. 计算 deleted_ids + kept_ids + freed_bytes + 快照 deleted thumbnails
    let mut deleted_ids: Vec<i64> = Vec::new();
    let mut kept_ids: Vec<i64> = Vec::new();
    let mut freed_bytes: i64 = 0;
    let mut deleted_thumbnails: Vec<Option<String>> = Vec::new();

    for (g, deleted_item_ids) in &deletable {
        for item in &g.items {
            if deleted_item_ids.contains(&item.id) {
                deleted_ids.push(item.id);
                freed_bytes += item.file_size;
                deleted_thumbnails.push(item.thumbnail_path.clone());
            } else {
                kept_ids.push(item.id);
            }
        }
    }

    // 6. 事务内 DELETE(单事务整批,任一失败 → ROLLBACK + 100002)
    if !deleted_ids.is_empty() {
        let mut tx = pool.begin().await.map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("开启事务失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;

        for id in &deleted_ids {
            let result = sqlx::query("DELETE FROM assets WHERE id = ?")
                .bind(id)
                .execute(&mut *tx)
                .await;
            if let Err(e) = result {
                // tx drop 时自动 ROLLBACK
                return Err(AppError::Critical {
                    code: 100002,
                    message: format!("去重执行失败,事务已回滚: delete_failed_for_id_{id}"),
                    source: anyhow::anyhow!(e),
                });
            }
        }

        tx.commit().await.map_err(|e| AppError::Critical {
            code: 100002,
            message: format!("事务提交失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
    }

    // 7. 事务外:best-effort 缩略图清理 (BR-7 / INV-3)
    let mut thumbnail_cleanup_warnings: i64 = 0;
    for thumbnail_path in &deleted_thumbnails {
        if let Some(path) = thumbnail_path {
            if let Err(e) = std::fs::remove_file(path) {
                // NotFound 视为成功(幂等)
                if e.kind() != std::io::ErrorKind::NotFound {
                    tracing::warn!("缩略图清理失败 (path={}): {}", path, e);
                    thumbnail_cleanup_warnings += 1;
                }
            }
        }
    }

    Ok(DedupeResponse {
        deleted_ids,
        kept_ids,
        skipped,
        failed: Vec::new(),
        freed_bytes,
        thumbnail_cleanup_warnings,
        note: None,
    })
}

// ── 内部辅助函数(T3/T4 共享) ──

/// 解析 file_type CSV → Vec<String>
/// 缺省 → DEFAULT_FILE_TYPES;空 → Err(103001)
fn resolve_file_types(file_type_csv: Option<&str>) -> Result<Vec<String>, AppError> {
    let resolved_csv: &str = match file_type_csv {
        Some(s) if !s.trim().is_empty() => s,
        _ => DEFAULT_FILE_TYPES,
    };
    let file_types: Vec<String> = resolved_csv
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    if file_types.is_empty() {
        return Err(AppError::Error {
            code: 103001,
            message: "file_type 至少需要一个有效 token".to_string(),
            status: StatusCode::BAD_REQUEST,
        });
    }
    Ok(file_types)
}

/// dedupe 用的 groups 查询(不需分页,获取所有匹配 file_type 的重复组)
///
/// 与 list_duplicate_groups 的差异:
/// - 不分页(P0):dedupe 操作需要全量
/// - 复用 list_duplicate_groups 的 SQL 逻辑
async fn query_duplicate_groups_for_dedupe(
    pool: &SqlitePool,
    file_types: &[String],
) -> Result<Vec<DuplicateGroup>, AppError> {
    // 构建 IN 子句
    let placeholders: Vec<String> = file_types.iter().map(|_| "?".to_string()).collect();
    let in_clause = placeholders.join(",");

    let sql = format!(
        "SELECT file_hash, \
                COUNT(*) AS cnt, \
                COALESCE(SUM(file_size), 0) AS total_size, \
                MIN(modified_time) AS earliest_modified, \
                MAX(modified_time) AS latest_modified, \
                json_group_array(DISTINCT mount_id) AS mount_ids_json \
         FROM assets \
         WHERE file_hash IS NOT NULL \
           AND file_type IN ({in_clause}) \
         GROUP BY file_hash \
         HAVING COUNT(*) > 1 \
         ORDER BY cnt DESC, total_size DESC"
    );

    let mut q = sqlx::query(&sql);
    for t in file_types {
        q = q.bind(t);
    }
    let rows = q.fetch_all(pool).await.map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {e}"),
        source: anyhow::anyhow!(e),
    })?;

    let mut groups: Vec<DuplicateGroup> = Vec::with_capacity(rows.len());
    for row in rows {
        let file_hash: String = row.try_get("file_hash").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 file_hash 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let count: i64 = row.try_get("cnt").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 cnt 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let total_size: i64 = row.try_get("total_size").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 total_size 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let earliest_str: String = row.try_get("earliest_modified").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 earliest_modified 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let latest_str: String = row.try_get("latest_modified").map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("解析 latest_modified 失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
        let mount_ids_json: Option<String> =
            row.try_get("mount_ids_json").map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("解析 mount_ids_json 失败: {e}"),
                source: anyhow::anyhow!(e),
            })?;

        let earliest_modified = parse_rfc3339(&earliest_str)?;
        let latest_modified = parse_rfc3339(&latest_str)?;
        let mount_ids = parse_mount_ids_json(mount_ids_json.as_deref())?;
        let items = fetch_group_items(pool, &file_hash).await?;

        groups.push(DuplicateGroup {
            file_hash,
            count,
            total_size,
            earliest_modified,
            latest_modified,
            mount_ids,
            items,
        });
    }
    Ok(groups)
}

/// 跨盘保护 + strategy 过滤
///
/// 返回:
/// - `deletable`: Vec<(DuplicateGroup, HashSet<deleted_item_ids>)> — 可删组 + 每组应删的 item id
/// - `skipped`: Vec<DedupeSkipped> — 跨盘组
///
/// ## 处理顺序(validation-rules §7.1)
/// 1. 跨盘保护(BR-6)→ mount_ids.len() > 1 → skipped
/// 2. strategy 应用(keep_newest → 留 modified_time 最新的;keep_oldest → 留最早)
/// 3. items 排序已由 fetch_group_items 保证(ASC)
fn partition_groups(
    groups: Vec<DuplicateGroup>,
    strategy: DedupeStrategy,
) -> (Vec<(DuplicateGroup, HashSet<i64>)>, Vec<DedupeSkipped>) {
    let mut deletable = Vec::new();
    let mut skipped = Vec::new();

    for group in groups {
        // 跨盘保护(BR-6)
        if group.mount_ids.len() > 1 {
            skipped.push(DedupeSkipped {
                file_hash: group.file_hash.clone(),
                reason: "cross_mount_duplicates".to_string(),
                item_ids: group.items.iter().map(|i| i.id).collect(),
            });
            continue;
        }

        // strategy 应用
        // items 已按 modified_time ASC 排序(首条最早,末条最新)
        // keep_newest → 删 [0..n-1]、留 [n-1]
        // keep_oldest → 删 [1..n]、留 [0]
        let keep_idx: usize = match strategy {
            DedupeStrategy::KeepNewest => group.items.len().saturating_sub(1),
            DedupeStrategy::KeepOldest => 0,
            DedupeStrategy::KeepAll => 0, // 不应出现(已由 preview 拦截)
        };

        let mut deleted_ids: HashSet<i64> = HashSet::new();
        for (idx, item) in group.items.iter().enumerate() {
            if idx != keep_idx {
                deleted_ids.insert(item.id);
            }
        }

        deletable.push((group, deleted_ids));
    }

    (deletable, skipped)
}

/// Best-effort 缩略图清理(供 execute 阶段使用,失败不阻塞)
#[allow(dead_code)]
fn cleanup_thumbnail_best_effort(path: &str) -> bool {
    match std::fs::remove_file(path) {
        Ok(()) => true,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => true, // 幂等
        Err(e) => {
            tracing::warn!("缩略图清理失败 (path={}): {}", path, e);
            false
        }
    }
}

// ── 单元测试 (T2) ──

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::SqlitePool;

    /// Test harness: 内存 DB + 跑 migration + 预插入 mount(避免 FK 约束失败)
    async fn setup_pool_with_mount() -> (SqlitePool, String) {
        let pool = setup_pool().await;
        let mount_id = "test-mount-1".to_string();
        sqlx::query(
            "INSERT INTO storage_mounts (id, name, mount_type, base_path, enabled, scan_interval) \
             VALUES (?, ?, 'local', '/tmp/test', 1, 0)",
        )
        .bind(&mount_id)
        .bind("Test Mount")
        .execute(&pool)
        .await
        .unwrap();
        (pool, mount_id)
    }

    /// 基础 pool(仅跑 migration, 无 mount)
    async fn setup_pool() -> SqlitePool {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
        pool
    }

    async fn seed_asset(
        pool: &SqlitePool,
        mount_id: &str,
        file_name: &str,
        file_hash: &str,
        file_type: &str,
        modified_time: &str,
        file_size: i64,
    ) {
        let now = chrono::Utc::now().to_rfc3339();
        let file_path = format!("/tmp/{file_name}");
        sqlx::query(
            "INSERT INTO assets (file_path, parent_path, file_name, file_size, file_hash, \
             file_type, file_ext, modified_time, last_scanned, is_favorite, mount_id, \
             created_at, updated_at) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&file_path)
        .bind("/tmp")
        .bind(file_name)
        .bind(file_size)
        .bind(file_hash)
        .bind(file_type)
        .bind(".png")
        .bind(modified_time)
        .bind(&now)
        .bind(false)
        .bind(mount_id)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await
        .unwrap();
    }

    /// 1. happy path: 3 条同 hash + 1 unique + 1 audio → 返回 1 个 group
    #[tokio::test]
    async fn test_list_duplicate_groups_happy_path() {
        let (pool, m) = setup_pool_with_mount().await;

        // 3 个 image 同 hash h1
        seed_asset(&pool, &m, "a1.png", "h1", "image", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "a2.png", "h1", "image", "2024-01-05T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "a3.png", "h1", "image", "2024-01-10T00:00:00Z", 1024).await;
        // unique
        seed_asset(&pool, &m, "b1.png", "h2", "image", "2024-02-01T00:00:00Z", 2048).await;
        // audio — 应被 file_type 过滤
        seed_asset(&pool, &m, "c1.mp3", "h3", "audio", "2024-03-01T00:00:00Z", 4096).await;

        let list = list_duplicate_groups(&pool, Some("image,video"), 1, 50)
            .await
            .expect("list ok");

        assert_eq!(list.groups.len(), 1, "仅 h1 是重复组");
        assert_eq!(list.total_groups, 1);
        assert_eq!(list.total_duplicates, 2); // 3-1
        let g = &list.groups[0];
        assert_eq!(g.file_hash, "h1");
        assert_eq!(g.count, 3);
        assert_eq!(g.items.len(), 3);
        assert_eq!(g.total_size, 3072);
        assert_eq!(g.mount_ids, vec!["test-mount-1".to_string()]);

        // items 按 modified_time ASC
        assert!(g.items[0].modified_time <= g.items[1].modified_time);
        assert!(g.items[1].modified_time <= g.items[2].modified_time);
    }

    /// 2. file_type 过滤: ?file_type=image 仅 image,排除 video
    #[tokio::test]
    async fn test_list_duplicate_groups_file_type_filter() {
        let (pool, m) = setup_pool_with_mount().await;
        seed_asset(&pool, &m, "i1.png", "hi", "image", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "i2.png", "hi", "image", "2024-01-02T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "v1.mp4", "hv", "video", "2024-01-01T00:00:00Z", 4096).await;
        seed_asset(&pool, &m, "v2.mp4", "hv", "video", "2024-01-02T00:00:00Z", 4096).await;

        let list = list_duplicate_groups(&pool, Some("image"), 1, 50)
            .await
            .expect("list ok");

        assert_eq!(list.groups.len(), 1);
        assert_eq!(list.groups[0].file_hash, "hi");
    }

    /// 3. 0 重复组 → 空响应 (BR-10)
    #[tokio::test]
    async fn test_list_duplicate_groups_empty_when_no_dupes() {
        let (pool, m) = setup_pool_with_mount().await;
        seed_asset(&pool, &m, "u1.png", "u1", "image", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "u2.png", "u2", "image", "2024-01-02T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "u3.png", "u3", "image", "2024-01-03T00:00:00Z", 1024).await;

        let list = list_duplicate_groups(&pool, Some("image,video"), 1, 50)
            .await
            .expect("list ok");

        assert_eq!(list.groups.len(), 0);
        assert_eq!(list.total_groups, 0);
        assert_eq!(list.total_duplicates, 0);
    }

    /// 4. 分页: page_size=2 限制为 2 组
    #[tokio::test]
    async fn test_list_duplicate_groups_pagination() {
        let (pool, m) = setup_pool_with_mount().await;
        for (i, h) in ["h_p1", "h_p2", "h_p3"].iter().enumerate() {
            seed_asset(
                &pool,
                &m,
                &format!("p{i}_a.png"),
                h,
                "image",
                &format!("2024-01-0{}T00:00:00Z", i + 1),
                1024,
            )
            .await;
            seed_asset(
                &pool,
                &m,
                &format!("p{i}_b.png"),
                h,
                "image",
                &format!("2024-02-0{}T00:00:00Z", i + 1),
                1024,
            )
            .await;
        }

        let list = list_duplicate_groups(&pool, Some("image,video"), 1, 2)
            .await
            .expect("list ok");

        assert_eq!(list.groups.len(), 2, "page_size=2 限制为 2 组");
    }

    /// 5. 排序: count DESC 优先 — 3 个组,counts=[5, 3, 2] → 顺序 [5, 3, 2]
    #[tokio::test]
    async fn test_list_duplicate_groups_ordering() {
        let (pool, m) = setup_pool_with_mount().await;
        for (h, n) in [("ha", 2i64), ("hb", 5i64), ("hc", 3i64)] {
            for i in 0..n {
                seed_asset(
                    &pool,
                    &m,
                    &format!("{h}_{i}.png"),
                    h,
                    "image",
                    &format!("2024-01-{:02}T00:00:00Z", i + 1),
                    1024,
                )
                .await;
            }
        }

        let list = list_duplicate_groups(&pool, Some("image"), 1, 50)
            .await
            .expect("list ok");

        assert_eq!(list.groups.len(), 3);
        assert_eq!(list.groups[0].count, 5);
        assert_eq!(list.groups[1].count, 3);
        assert_eq!(list.groups[2].count, 2);
    }

    /// 6. 参数校验: page=0 → 错误
    #[tokio::test]
    async fn test_list_duplicate_groups_invalid_page() {
        let pool = setup_pool().await;
        let r = list_duplicate_groups(&pool, Some("image"), 0, 50).await;
        assert!(r.is_err());
        match r.unwrap_err() {
            AppError::Error { code, status, .. } => {
                assert_eq!(code, 103001);
                assert_eq!(status, StatusCode::BAD_REQUEST);
            }
            _ => panic!("应返回 AppError::Error"),
        }
    }

    /// 7. 参数校验: page_size > 100 → 错误
    #[tokio::test]
    async fn test_list_duplicate_groups_invalid_page_size() {
        let pool = setup_pool().await;
        let r = list_duplicate_groups(&pool, Some("image"), 1, 101).await;
        assert!(r.is_err());
    }

    /// 8. file_type 全部 token 解析为空 → 错误
    #[tokio::test]
    async fn test_list_duplicate_groups_empty_file_type() {
        let pool = setup_pool().await;
        let r = list_duplicate_groups(&pool, Some(" , , "), 1, 50).await;
        assert!(r.is_err());
    }

    /// 9. file_type None → 使用默认 image,video
    #[tokio::test]
    async fn test_list_duplicate_groups_default_file_type() {
        let (pool, m) = setup_pool_with_mount().await;
        // image dup
        seed_asset(&pool, &m, "i1.png", "hi", "image", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "i2.png", "hi", "image", "2024-01-02T00:00:00Z", 1024).await;
        // video dup
        seed_asset(&pool, &m, "v1.mp4", "hv", "video", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "v2.mp4", "hv", "video", "2024-01-02T00:00:00Z", 1024).await;
        // audio dup (应被默认过滤)
        seed_asset(&pool, &m, "a1.mp3", "ha", "audio", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "a2.mp3", "ha", "audio", "2024-01-02T00:00:00Z", 1024).await;

        let list = list_duplicate_groups(&pool, None, 1, 50)
            .await
            .expect("list ok");

        // 默认 image,video → 应返回 2 组,不含 audio
        assert_eq!(list.groups.len(), 2);
        let hashes: Vec<&str> = list.groups.iter().map(|g| g.file_hash.as_str()).collect();
        assert!(hashes.contains(&"hi"));
        assert!(hashes.contains(&"hv"));
        assert!(!hashes.contains(&"ha"));
    }

    // ── T3 单元测试: dedupe_preview ──

    /// 10. preview keep_newest: 3 条同 hash → deleted=2(旧的), kept=1(新的)
    #[tokio::test]
    async fn test_dedupe_preview_keep_newest() {
        let (pool, m) = setup_pool_with_mount().await;
        seed_asset(&pool, &m, "a1.png", "h1", "image", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "a2.png", "h1", "image", "2024-01-05T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "a3.png", "h1", "image", "2024-01-10T00:00:00Z", 1024).await;

        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepNewest,
            file_type: Some("image".to_string()),
            preview: Some(true),
        };
        let resp = dedupe_preview(&pool, &req).await.expect("preview ok");

        // 应返回 1 个 kept(最新的 a3,id=3),2 个 deleted(a1, a2)
        assert_eq!(resp.kept_ids.len(), 1);
        assert_eq!(resp.deleted_ids.len(), 2);
        assert_eq!(resp.freed_bytes, 1024 * 2);
        assert!(resp.note.as_deref().unwrap().contains("preview"));

        // DB 不变
        let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM assets")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(count.0, 3, "preview 不应修改 DB");
    }

    /// 11. preview keep_oldest: 保留最早 → 删 2 条最新
    #[tokio::test]
    async fn test_dedupe_preview_keep_oldest() {
        let (pool, m) = setup_pool_with_mount().await;
        seed_asset(&pool, &m, "b1.png", "h1", "image", "2024-01-01T00:00:00Z", 512).await;
        seed_asset(&pool, &m, "b2.png", "h1", "image", "2024-01-05T00:00:00Z", 512).await;
        seed_asset(&pool, &m, "b3.png", "h1", "image", "2024-01-10T00:00:00Z", 512).await;

        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepOldest,
            file_type: Some("image".to_string()),
            preview: Some(true),
        };
        let resp = dedupe_preview(&pool, &req).await.expect("preview ok");

        assert_eq!(resp.kept_ids.len(), 1);
        assert_eq!(resp.deleted_ids.len(), 2);
        assert!(resp.note.as_deref().unwrap().contains("preview"));
    }

    /// 12. preview keep_all → 直接 no-op,不查 DB
    #[tokio::test]
    async fn test_dedupe_preview_keep_all_noop() {
        let (pool, _m) = setup_pool_with_mount().await;
        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepAll,
            file_type: Some("image".to_string()),
            preview: Some(true),
        };
        let resp = dedupe_preview(&pool, &req).await.expect("preview ok");

        assert!(resp.deleted_ids.is_empty());
        assert!(resp.kept_ids.is_empty());
        assert_eq!(resp.note.as_deref(), Some("strategy=keep_all is no-op"));
    }

    /// 13. preview 跨盘保护: 同 hash 跨 mount → 进入 skipped, 不进 deleted
    #[tokio::test]
    async fn test_dedupe_preview_cross_mount_skipped() {
        let (pool, m1) = setup_pool_with_mount().await;
        // 加第二个 mount
        let m2 = "test-mount-2".to_string();
        sqlx::query(
            "INSERT INTO storage_mounts (id, name, mount_type, base_path, enabled, scan_interval) \
             VALUES (?, 'Mount 2', 'local', '/tmp/m2', 1, 0)",
        )
        .bind(&m2)
        .execute(&pool)
        .await
        .unwrap();

        // 同 hash h_cross, 跨两个 mount
        seed_asset(&pool, &m1, "c1.png", "h_cross", "image", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m2, "c2.png", "h_cross", "image", "2024-01-02T00:00:00Z", 1024).await;

        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepNewest,
            file_type: Some("image".to_string()),
            preview: Some(true),
        };
        let resp = dedupe_preview(&pool, &req).await.expect("preview ok");

        // 跨盘 → 全部进 skipped,无 deleted
        assert_eq!(resp.skipped.len(), 1);
        assert_eq!(resp.skipped[0].file_hash, "h_cross");
        assert_eq!(resp.skipped[0].reason, "cross_mount_duplicates");
        assert_eq!(resp.skipped[0].item_ids.len(), 2);
        assert_eq!(resp.deleted_ids.len(), 0);
    }

    // ── T4 单元测试: dedupe_execute ──

    /// 14. execute keep_newest: 3 条 → 删 2 条, 留 1 条, DB 实际变更
    #[tokio::test]
    async fn test_dedupe_execute_keep_newest() {
        let (pool, m) = setup_pool_with_mount().await;
        seed_asset(&pool, &m, "a1.png", "h1", "image", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "a2.png", "h1", "image", "2024-01-05T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "a3.png", "h1", "image", "2024-01-10T00:00:00Z", 1024).await;

        let lock = tokio::sync::Mutex::new(());
        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepNewest,
            file_type: Some("image".to_string()),
            preview: Some(false),
        };
        let resp = dedupe_execute(&pool, &lock, &req).await.expect("execute ok");

        assert_eq!(resp.deleted_ids.len(), 2);
        assert_eq!(resp.kept_ids.len(), 1);
        assert_eq!(resp.freed_bytes, 2048);

        // DB 实际变更
        let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM assets")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(count.0, 1, "execute 后只剩 1 条");
    }

    /// 15. execute keep_oldest: 保留最早
    #[tokio::test]
    async fn test_dedupe_execute_keep_oldest() {
        let (pool, m) = setup_pool_with_mount().await;
        seed_asset(&pool, &m, "a1.png", "h1", "image", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "a2.png", "h1", "image", "2024-01-05T00:00:00Z", 1024).await;

        let lock = tokio::sync::Mutex::new(());
        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepOldest,
            file_type: Some("image".to_string()),
            preview: Some(false),
        };
        let resp = dedupe_execute(&pool, &lock, &req).await.expect("execute ok");

        // 保留 a1(id=1,最早),删 a2(id=2)
        assert_eq!(resp.kept_ids, vec![1]);
        assert_eq!(resp.deleted_ids, vec![2]);
    }

    /// 16. execute 锁冲突: 持锁 → 409 + 102001
    #[tokio::test]
    async fn test_dedupe_execute_lock_conflict() {
        let (pool, m) = setup_pool_with_mount().await;
        seed_asset(&pool, &m, "a1.png", "h1", "image", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m, "a2.png", "h1", "image", "2024-01-02T00:00:00Z", 1024).await;

        let lock = std::sync::Arc::new(tokio::sync::Mutex::new(()));
        // 持锁
        let _guard = lock.try_lock().unwrap();

        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepNewest,
            file_type: Some("image".to_string()),
            preview: Some(false),
        };
        let r = dedupe_execute(&pool, &lock, &req).await;
        assert!(r.is_err());
        match r.unwrap_err() {
            AppError::Error { code, status, .. } => {
                assert_eq!(code, 102001);
                assert_eq!(status, StatusCode::CONFLICT);
            }
            _ => panic!("应返回 409 AppError::Error"),
        }
    }

    /// 17. execute 跨盘保护: 跨盘组进 skipped, DB 不变
    #[tokio::test]
    async fn test_dedupe_execute_cross_mount_protected() {
        let (pool, m1) = setup_pool_with_mount().await;
        let m2 = "test-mount-2".to_string();
        sqlx::query(
            "INSERT INTO storage_mounts (id, name, mount_type, base_path, enabled, scan_interval) \
             VALUES (?, 'Mount 2', 'local', '/tmp/m2', 1, 0)",
        )
        .bind(&m2)
        .execute(&pool)
        .await
        .unwrap();

        // 跨盘同 hash + 单盘同 hash
        seed_asset(&pool, &m1, "c1.png", "h_cross", "image", "2024-01-01T00:00:00Z", 1024).await;
        seed_asset(&pool, &m2, "c2.png", "h_cross", "image", "2024-01-02T00:00:00Z", 1024).await;
        seed_asset(&pool, &m1, "s1.png", "h_safe", "image", "2024-01-05T00:00:00Z", 512).await;
        seed_asset(&pool, &m1, "s2.png", "h_safe", "image", "2024-01-10T00:00:00Z", 512).await;

        let lock = tokio::sync::Mutex::new(());
        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepNewest,
            file_type: Some("image".to_string()),
            preview: Some(false),
        };
        let resp = dedupe_execute(&pool, &lock, &req).await.expect("execute ok");

        // 跨盘组进 skipped
        assert_eq!(resp.skipped.len(), 1);
        assert_eq!(resp.skipped[0].file_hash, "h_cross");

        // 单盘组正常删除
        assert_eq!(resp.deleted_ids.len(), 1);
        assert_eq!(resp.kept_ids.len(), 1);

        // DB: 跨盘 2 条保留 + 单盘 1 条保留
        let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM assets")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(count.0, 3, "跨盘 2 条 + 单盘保留 1 条 = 3");
    }

    /// 18. resolve_file_types: 默认/CSV/空 token 解析
    #[test]
    fn test_resolve_file_types() {
        // None → 默认 image,video
        let v = resolve_file_types(None).unwrap();
        assert_eq!(v, vec!["image", "video"]);

        // CSV 正常
        let v = resolve_file_types(Some("image,video,audio")).unwrap();
        assert_eq!(v, vec!["image", "video", "audio"]);

        // 空白 + 空 token 过滤
        let v = resolve_file_types(Some(" image , , video ")).unwrap();
        assert_eq!(v, vec!["image", "video"]);

        // 全空 → 错误
        let r = resolve_file_types(Some(" , , "));
        assert!(r.is_err());
        match r.unwrap_err() {
            AppError::Error { code, status, .. } => {
                assert_eq!(code, 103001);
                assert_eq!(status, StatusCode::BAD_REQUEST);
            }
            _ => panic!("应返回 AppError::Error"),
        }

        // 空字符串 → 默认
        let v = resolve_file_types(Some("")).unwrap();
        assert_eq!(v, vec!["image", "video"]);
    }
}
