// ── Assets API handlers ──
// ponytail: api-contracts.md §2; tasks.md Phase 1B §2.2/2.3 + Phase 2 §1.3
// 添加日期: 2026-07-06
//
// 实现:
//   - GET /api/v1/assets/stream — SSE 扫描进度 (Phase 1B)
//   - GET /api/v1/assets — 资产列表 (Phase 2)
//   - GET /api/v1/assets/:id — 资产详情 (Phase 2)
//   - DELETE /api/v1/assets/:id — 删除资产 (Phase 2)
//   - PATCH /api/v1/assets/:id/favorite — 切换收藏 (Phase 2)
//   - POST /api/v1/assets/batch — 批量删除 (Phase 2)
//   - GET /api/v1/assets/:id/thumbnail — 缩略图文件服务 (WebView fix)
//   - GET /api/v1/assets/:id/file — 原始文件服务 (WebView fix)
//   - GET /api/v1/assets/duplicates — 重复组查询 (25-asset-deduplication T5)
//   - POST /api/v1/assets/dedupe — 去重执行/预览 (25-asset-deduplication T5)

use crate::models::asset::{
    AigcMetaSummary, AssetDetail, AssetListQuery, AssetRow, AssetSummary, BatchDeleteFailure,
    BatchDeleteRequest, BatchDeleteResponse, FavoriteRequest,
};
use crate::models::dedup::{DedupeRequest, DedupeResponse, DuplicateGroupList};
use crate::models::scanner::ScanEvent;
use crate::services::dedup::{dedupe_execute, dedupe_preview, list_duplicate_groups};
use crate::utils::error::AppError;
use crate::AppState;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::http::header;
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::Response;
use axum::body::Body;
use axum::Json;
use futures::stream::Stream;
use serde_json::json;
use std::convert::Infallible;
use std::time::Duration;
use tokio_stream::wrappers::BroadcastStream;
use tokio_stream::StreamExt;

/// GET /api/v1/assets/stream — SSE 扫描进度
///
/// 复用 events.rs SSE 模式（broadcast → BroadcastStream → Sse）
/// 每 30 秒发送 heartbeat 保活
pub async fn scan_stream(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let rx = state.scan_event_tx.subscribe();

    let stream = BroadcastStream::new(rx).filter_map(|result| match result {
        Ok(event) => {
            let (event_name, data) = match &event {
                ScanEvent::Started { .. } => ("scan:started", serde_json::to_string(&event)),
                ScanEvent::Progress(_) => ("progress", serde_json::to_string(&event)),
                ScanEvent::Completed(_) => ("complete", serde_json::to_string(&event)),
                ScanEvent::Error(_) => ("error", serde_json::to_string(&event)),
                ScanEvent::Stopped { .. } => ("stopped", serde_json::to_string(&event)),
            };

            match data {
                Ok(json) => Some(Ok(Event::default().event(event_name).data(json))),
                Err(e) => {
                    tracing::warn!("Failed to serialize scan event: {}", e);
                    None
                }
            }
        }
        Err(e) => {
            tracing::warn!("SSE broadcast stream error: {:?}", e);
            None
        }
    });

    Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(30))
            .text("heartbeat"),
    )
}

// ── Asset CRUD Handlers (Phase 2) ──

/// 排序字段白名单 → SQL ORDER BY 列
const SORT_WHITELIST: &[(&str, &str)] = &[
    ("name", "file_name"),
    ("date", "modified_time"),
    ("size", "file_size"),
    ("type", "file_type"),
];

/// GET /api/v1/assets — 资产列表（分页/筛选/排序/搜索）
///
/// 支持: file_type 筛选、search 关键词、favorite_only、sort_by/sort_order、mount_id 筛选。
pub async fn list_assets(
    State(state): State<AppState>,
    Query(query): Query<AssetListQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    // ── 参数校验 ──

    // page ≥ 1
    if query.page < 1 {
        return Err(AppError::Error {
            code: 0,
            message: "page 必须 ≥ 1".to_string(),
            status: StatusCode::BAD_REQUEST,
        });
    }

    // page_size ∈ [1, 100]
    if query.page_size < 1 || query.page_size > 100 {
        return Err(AppError::Error {
            code: 0,
            message: "page_size 必须在 1-100 之间".to_string(),
            status: StatusCode::BAD_REQUEST,
        });
    }

    // sort_by 白名单
    let sort_column = if let Some(ref sort_by) = query.sort_by {
        SORT_WHITELIST
            .iter()
            .find(|(k, _)| *k == sort_by)
            .map(|(_, col)| *col)
            .ok_or_else(|| AppError::Error {
                code: 0,
                message: "sort_by 必须是 name/date/size/type 之一".to_string(),
                status: StatusCode::BAD_REQUEST,
            })?
    } else {
        "modified_time" // 默认按日期
    };

    // sort_order 校验
    let sort_order = match query.sort_order.as_str() {
        "asc" | "ASC" => "ASC",
        "desc" | "DESC" => "DESC",
        _ => {
            return Err(AppError::Error {
                code: 0,
                message: "sort_order 必须是 asc 或 desc".to_string(),
                status: StatusCode::BAD_REQUEST,
            });
        }
    };

    // search 长度限制
    if let Some(ref search) = query.search {
        if search.len() > 200 {
            return Err(AppError::Error {
                code: 0,
                message: "搜索关键词不能超过 200 字符".to_string(),
                status: StatusCode::BAD_REQUEST,
            });
        }
    }

    // ── 构建动态 SQL ──
    // 使用参数化查询，防 SQL 注入

    let mut conditions: Vec<String> = Vec::new();
    let mut params: Vec<String> = Vec::new();

    // file_type 筛选（逗号分隔）
    if let Some(ref ft) = query.file_type {
        let types: Vec<&str> = ft.split(',').map(|s| s.trim()).filter(|s| !s.is_empty()).collect();
        if !types.is_empty() {
            let placeholders: Vec<String> = types.iter().enumerate().map(|_| "?".to_string()).collect();
            conditions.push(format!("a.file_type IN ({})", placeholders.join(",")));
            for t in types {
                params.push(t.to_string());
            }
        }
    }

    // search 关键词（匹配 file_name + aigc_meta.prompt）
    if let Some(ref search) = query.search {
        if !search.is_empty() {
            let like_pattern = format!("%{}%", search);
            conditions.push(
                "(a.file_name LIKE ? OR EXISTS (SELECT 1 FROM aigc_meta am WHERE am.asset_id = a.id AND am.prompt LIKE ?))"
                    .to_string(),
            );
            params.push(like_pattern.clone());
            params.push(like_pattern);
        }
    }

    // favorite_only
    if query.favorite_only.unwrap_or(false) {
        conditions.push("a.is_favorite = 1".to_string());
    }

    // mount_id
    if let Some(ref mount_id) = query.mount_id {
        if !mount_id.is_empty() {
            conditions.push("a.mount_id = ?".to_string());
            params.push(mount_id.clone());
        }
    }

    // duplicates_only (25-asset-deduplication: api-contracts §2.4)
    if query.duplicates_only.unwrap_or(false) {
        conditions.push(
            "a.file_hash IN (\
             SELECT file_hash FROM assets \
             WHERE file_hash IS NOT NULL \
             GROUP BY file_hash HAVING COUNT(*) > 1\
             )"
            .to_string(),
        );
    }

    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };

    // ── COUNT 查询 ──
    let count_sql = format!(
        "SELECT COUNT(*) as total FROM assets a {}",
        where_clause
    );

    let total: (i64,) = {
        let mut q = sqlx::query_as(&count_sql);
        for p in &params {
            q = q.bind(p);
        }
        q.fetch_one(&state.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("数据库查询失败: {}", e),
                source: anyhow::anyhow!(e),
            })?
    };

    // ── 数据查询（带 ORDER BY + LIMIT + OFFSET）──
    let offset = ((query.page - 1) * query.page_size) as i64;
    let limit = query.page_size as i64;

    // 动态 ORDER BY（sort_column 来自白名单，安全）
    let data_sql = format!(
        "SELECT a.id, a.file_path, a.parent_path, a.file_name, a.file_size, a.file_hash, \
         a.mime_type, a.file_type, a.file_ext, a.created_time, a.modified_time, \
         a.last_scanned, a.thumbnail_path, a.is_favorite, a.technical_meta, \
         a.mount_id, a.created_at, a.updated_at \
         FROM assets a {} \
         ORDER BY a.{} {} \
         LIMIT ? OFFSET ?",
        where_clause, sort_column, sort_order
    );

    let rows: Vec<AssetRow> = {
        let mut q = sqlx::query_as(&data_sql);
        for p in &params {
            q = q.bind(p);
        }
        q.bind(limit)
            .bind(offset)
            .fetch_all(&state.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("数据库查询失败: {}", e),
                source: anyhow::anyhow!(e),
            })?
    };

    let data: Vec<AssetSummary> = rows.into_iter().map(AssetSummary::from).collect();

    Ok(Json(json!({
        "success": true,
        "data": data,
        "page": query.page,
        "page_size": query.page_size,
        "total": total.0,
        "request_id": uuid::Uuid::new_v4().to_string(),
    })))
}

/// GET /api/v1/assets/:id — 资产详情（含 AIGC 元数据）
pub async fn get_asset(
    State(state): State<AppState>,
    Path(asset_id): Path<i64>,
) -> Result<Json<serde_json::Value>, AppError> {
    // 查询资产
    let row: Option<AssetRow> = sqlx::query_as(
        "SELECT id, file_path, parent_path, file_name, file_size, file_hash, \
         mime_type, file_type, file_ext, created_time, modified_time, \
         last_scanned, thumbnail_path, is_favorite, technical_meta, \
         mount_id, created_at, updated_at \
         FROM assets WHERE id = ?",
    )
    .bind(asset_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    let row = row.ok_or_else(|| AppError::Error {
        code: 101001,
        message: format!("Asset not found: {}", asset_id),
        status: StatusCode::NOT_FOUND,
    })?;

    // 查询 AIGC 元数据
    let aigc_meta: Option<AigcMetaSummary> = sqlx::query_as(
        "SELECT source_tool, model_name, model_hash, prompt, negative_prompt, \
         steps, sampler, cfg_scale, seed, width, height, \
         workflow_json, raw_parameters, extracted_at \
         FROM aigc_meta WHERE asset_id = ?",
    )
    .bind(asset_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    let summary: AssetSummary = row.clone().into();
    let detail = AssetDetail {
        asset: summary,
        aigc_meta,
        parent_path: row.parent_path,
        created_time: row.created_time,
        modified_time: row.modified_time,
        last_scanned: row.last_scanned,
        created_at: row.created_at,
        updated_at: row.updated_at,
    };

    Ok(Json(json!({
        "success": true,
        "data": detail,
        "request_id": uuid::Uuid::new_v4().to_string(),
    })))
}

/// DELETE /api/v1/assets/:id — 删除资产
///
/// CASCADE 删除关联 aigc_meta，清理缩略图文件（best-effort），不删除源文件。
/// 返回 204 No Content。
pub async fn delete_asset(
    State(state): State<AppState>,
    Path(asset_id): Path<i64>,
) -> Result<(StatusCode, Json<serde_json::Value>), AppError> {
    // 查询资产（获取 thumbnail_path）
    let existing: Option<(i64, Option<String>)> =
        sqlx::query_as("SELECT id, thumbnail_path FROM assets WHERE id = ?")
            .bind(asset_id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("数据库查询失败: {}", e),
                source: anyhow::anyhow!(e),
            })?;

    let (_id, thumbnail_path) = existing.ok_or_else(|| AppError::Error {
        code: 101001,
        message: format!("Asset not found: {}", asset_id),
        status: StatusCode::NOT_FOUND,
    })?;

    // 删除资产（CASCADE 自动删除 aigc_meta）
    sqlx::query("DELETE FROM assets WHERE id = ?")
        .bind(asset_id)
        .execute(&state.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("删除资产失败: {}", e),
            source: anyhow::anyhow!(e),
        })?;

    // 清理缩略图文件（best-effort，失败不阻塞）
    if let Some(thumb_path) = thumbnail_path {
        if let Err(e) = std::fs::remove_file(&thumb_path) {
            tracing::warn!(
                "缩略图清理失败 (asset_id={}, path={}): {}",
                asset_id,
                thumb_path,
                e
            );
        }
    }

    Ok((
        StatusCode::NO_CONTENT,
        Json(json!({
            "success": true,
            "data": null,
            "request_id": uuid::Uuid::new_v4().to_string(),
        })),
    ))
}

/// PATCH /api/v1/assets/:id/favorite — 切换收藏状态
pub async fn toggle_favorite(
    State(state): State<AppState>,
    Path(asset_id): Path<i64>,
    Json(req): Json<FavoriteRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    // 确认资产存在
    let existing: Option<(i64,)> = sqlx::query_as("SELECT id FROM assets WHERE id = ?")
        .bind(asset_id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("数据库查询失败: {}", e),
            source: anyhow::anyhow!(e),
        })?;

    if existing.is_none() {
        return Err(AppError::Error {
            code: 101001,
            message: format!("Asset not found: {}", asset_id),
            status: StatusCode::NOT_FOUND,
        });
    }

    // 更新 is_favorite
    sqlx::query("UPDATE assets SET is_favorite = ?, updated_at = ? WHERE id = ?")
        .bind(req.is_favorite)
        .bind(chrono::Utc::now().to_rfc3339())
        .bind(asset_id)
        .execute(&state.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("更新收藏状态失败: {}", e),
            source: anyhow::anyhow!(e),
        })?;

    // 返回更新后的资产摘要
    let row: AssetRow = sqlx::query_as(
        "SELECT id, file_path, parent_path, file_name, file_size, file_hash, \
         mime_type, file_type, file_ext, created_time, modified_time, \
         last_scanned, thumbnail_path, is_favorite, technical_meta, \
         mount_id, created_at, updated_at \
         FROM assets WHERE id = ?",
    )
    .bind(asset_id)
    .fetch_one(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    let summary: AssetSummary = row.into();

    Ok(Json(json!({
        "success": true,
        "data": summary,
        "request_id": uuid::Uuid::new_v4().to_string(),
    })))
}

// ── 文件服务端点 (WebView fix: file:/// 无法加载) ──
// 添加日期: 2026-07-06

/// MIME type 映射表 — 根据 file_type 返回 Content-Type
fn mime_for_file_type(file_type: &str, file_ext: Option<&str>) -> &'static str {
    match file_type {
        "image" => match file_ext {
            Some(".png") => "image/png",
            Some(".jpg") | Some(".jpeg") => "image/jpeg",
            Some(".gif") => "image/gif",
            Some(".webp") => "image/webp",
            Some(".bmp") => "image/bmp",
            Some(".avif") => "image/avif",
            _ => "image/png", // fallback
        },
        "video" => match file_ext {
            Some(".mp4") => "video/mp4",
            Some(".webm") => "video/webm",
            Some(".mov") => "video/quicktime",
            Some(".avi") => "video/x-msvideo",
            Some(".mkv") => "video/x-matroska",
            _ => "video/mp4",
        },
        "audio" => match file_ext {
            Some(".mp3") => "audio/mpeg",
            Some(".wav") => "audio/wav",
            Some(".flac") => "audio/flac",
            Some(".aac") => "audio/aac",
            Some(".ogg") => "audio/ogg",
            _ => "audio/mpeg",
        },
        "text" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

/// GET /api/v1/assets/:id/thumbnail — 缩略图文件服务
///
/// 从数据库查询 thumbnail_path，读取文件并以 image/webp 返回。
/// thumbnail_path 为 NULL 时返回 404。
pub async fn serve_thumbnail(
    State(state): State<AppState>,
    Path(asset_id): Path<i64>,
) -> Result<Response, AppError> {
    let row: Option<(Option<String>,)> =
        sqlx::query_as("SELECT thumbnail_path FROM assets WHERE id = ?")
            .bind(asset_id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("数据库查询失败: {}", e),
                source: anyhow::anyhow!(e),
            })?;

    let (thumbnail_path,) = row.ok_or_else(|| AppError::Error {
        code: 101001,
        message: format!("Asset not found: {}", asset_id),
        status: StatusCode::NOT_FOUND,
    })?;

    let path = thumbnail_path.ok_or_else(|| AppError::Error {
        code: 101002,
        message: format!("Asset {} has no thumbnail", asset_id),
        status: StatusCode::NOT_FOUND,
    })?;

    let data = tokio::fs::read(&path).await.map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            AppError::Error {
                code: 101003,
                message: format!("缩略图文件不存在: {}", path),
                status: StatusCode::NOT_FOUND,
            }
        } else {
            AppError::Critical {
                code: 100002,
                message: format!("读取缩略图失败: {}", e),
                source: anyhow::anyhow!(e),
            }
        }
    })?;

    Ok(Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "image/webp")
        .header(header::CACHE_CONTROL, "public, max-age=3600")
        .body(Body::from(data))
        .unwrap())
}

/// GET /api/v1/assets/:id/file — 原始文件服务
///
/// 从数据库查询 file_path，根据 file_type + file_ext 设置 Content-Type。
pub async fn serve_file(
    State(state): State<AppState>,
    Path(asset_id): Path<i64>,
) -> Result<Response, AppError> {
    let row: Option<(String, String, Option<String>)> =
        sqlx::query_as("SELECT file_path, file_type, file_ext FROM assets WHERE id = ?")
            .bind(asset_id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("数据库查询失败: {}", e),
                source: anyhow::anyhow!(e),
            })?;

    let (file_path, file_type, file_ext) = row.ok_or_else(|| AppError::Error {
        code: 101001,
        message: format!("Asset not found: {}", asset_id),
        status: StatusCode::NOT_FOUND,
    })?;

    let data = tokio::fs::read(&file_path).await.map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            AppError::Error {
                code: 101003,
                message: format!("文件不存在: {}", file_path),
                status: StatusCode::NOT_FOUND,
            }
        } else {
            AppError::Critical {
                code: 100002,
                message: format!("读取文件失败: {}", e),
                source: anyhow::anyhow!(e),
            }
        }
    })?;

    let content_type = mime_for_file_type(&file_type, file_ext.as_deref());
    let cache_control = if file_type == "text" {
        "public, max-age=300"
    } else {
        "public, max-age=86400"
    };

    Ok(Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, cache_control)
        .body(Body::from(data))
        .unwrap())
}

/// POST /api/v1/assets/batch — 批量删除
///
/// 「尽力而为」策略：逐个删除，收集失败项。
/// 全部 ID 不存在 → 200 + deleted: 0, failed: [...]
pub async fn batch_delete(
    State(state): State<AppState>,
    Json(req): Json<BatchDeleteRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    // 校验 ids 非空
    if req.ids.is_empty() {
        return Err(AppError::Error {
            code: 0,
            message: "ids 不能为空".to_string(),
            status: StatusCode::BAD_REQUEST,
        });
    }

    // 校验 ids 元素为正整数
    for id in &req.ids {
        if *id <= 0 {
            return Err(AppError::Error {
                code: 0,
                message: "ids 包含无效的 ID".to_string(),
                status: StatusCode::BAD_REQUEST,
            });
        }
    }

    let mut deleted: u32 = 0;
    let mut failed: Vec<BatchDeleteFailure> = Vec::new();

    for asset_id in &req.ids {
        // 查询 thumbnail_path
        let existing: Option<(i64, Option<String>)> =
            sqlx::query_as("SELECT id, thumbnail_path FROM assets WHERE id = ?")
                .bind(asset_id)
                .fetch_optional(&state.pool)
                .await
                .map_err(|e| AppError::Critical {
                    code: 100001,
                    message: format!("数据库查询失败: {}", e),
                    source: anyhow::anyhow!(e),
                })?;

        match existing {
            Some((_id, thumbnail_path)) => {
                // 删除资产
                if let Err(e) = sqlx::query("DELETE FROM assets WHERE id = ?")
                    .bind(asset_id)
                    .execute(&state.pool)
                    .await
                {
                    failed.push(BatchDeleteFailure {
                        id: *asset_id,
                        reason: format!("删除失败: {}", e),
                    });
                    continue;
                }

                // 清理缩略图
                if let Some(thumb_path) = thumbnail_path {
                    if let Err(e) = std::fs::remove_file(&thumb_path) {
                        tracing::warn!(
                            "批量删除: 缩略图清理失败 (asset_id={}): {}",
                            asset_id,
                            e
                        );
                    }
                }

                deleted += 1;
            }
            None => {
                failed.push(BatchDeleteFailure {
                    id: *asset_id,
                    reason: "资产不存在".to_string(),
                });
            }
        }
    }

    let response = BatchDeleteResponse { deleted, failed };

    Ok(Json(json!({
        "success": true,
        "data": response,
        "request_id": uuid::Uuid::new_v4().to_string(),
    })))
}

// ── 25-asset-deduplication T5: 重复组查询 + 去重执行/预览 ──

/// 重复组查询参数 (GET /api/v1/assets/duplicates)
#[derive(Debug, serde::Deserialize)]
pub struct ListDuplicatesQuery {
    pub file_type: Option<String>,
    #[serde(default = "default_dup_page")]
    pub page: u32,
    #[serde(default = "default_dup_page_size")]
    pub page_size: u32,
}

fn default_dup_page() -> u32 {
    1
}
fn default_dup_page_size() -> u32 {
    50
}

/// GET /api/v1/assets/duplicates — 重复组查询
///
/// 返回按 `count DESC, total_size DESC` 排序的重复组列表。
pub async fn list_duplicates(
    State(state): State<AppState>,
    Query(query): Query<ListDuplicatesQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    let list: DuplicateGroupList = list_duplicate_groups(
        &state.pool,
        query.file_type.as_deref(),
        query.page,
        query.page_size,
    )
    .await?;

    Ok(Json(json!({
        "success": true,
        "data": list,
        "request_id": uuid::Uuid::new_v4().to_string(),
    })))
}

/// POST /api/v1/assets/dedupe — 去重执行/预览
///
/// - `preview=true` → 纯查询,不修改 DB,不持锁
/// - `preview=false` (默认) → 持 dedupe_lock,事务内全量 DELETE,事务外缩略图清理
/// - `strategy=keep_all` → 走 preview no-op 路径
pub async fn dedupe(
    State(state): State<AppState>,
    Json(req): Json<DedupeRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    let response: DedupeResponse = if req.is_preview() || req.strategy == crate::models::dedup::DedupeStrategy::KeepAll {
        // preview 模式 + keep_all 都走 preview 路径
        dedupe_preview(&state.pool, &req).await?
    } else {
        // execute 模式
        dedupe_execute(&state.pool, &state.dedupe_lock, &req).await?
    };

    Ok(Json(json!({
        "success": true,
        "data": response,
        "request_id": uuid::Uuid::new_v4().to_string(),
    })))
}
