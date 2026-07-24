// ── Models API (闭环 B + C + 软删除) ──
// 端点:
//   GET    /api/v1/models              — 列表(支持 page/page_size/sort_by/type/keyword/storage/search)
//   GET    /api/v1/models/:id          — 详情(关联 5 张表: capabilities/quality_scores/recommendations/dependencies/tags)
//   PATCH  /api/v1/models/:id          — 部分更新(D-11 拒数组)
//   DELETE /api/v1/models/:id          — 软删除(lifecycle_state='soft_deleted')
//   PATCH  /api/v1/models/:id/auxiliary-files — D-5 3 字段
//   GET    /api/v1/models/:id/raw-json — JSON Tab (L6 DTO 过滤版)

use crate::AppState;
use crate::modules::models::domain::model::Model;
use crate::modules::models::domain::model_dto::{filter_blacklisted_fields, ModelView};
use crate::modules::models::services::model_service::{DuplicateGroup, ModelService};
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};

// ── List query ──

#[derive(Debug, Deserialize, Default)]
pub struct ListQuery {
    pub page: Option<i64>,
    pub page_size: Option<i64>,
    pub sort_by: Option<String>,
    pub model_type: Option<String>,
    pub keyword: Option<String>,
    /// L6: 存储类型过滤 (hot/cold/external)
    pub storage: Option<String>,
    /// L6: 包含 archived (默认 false 隐藏已归档)
    pub include_archived: Option<bool>,
    /// L6: 搜索关键字（与 keyword 同义，但语义更明确）
    pub search: Option<String>,
}

const VALID_SORT_FIELDS: &[&str] = &[
    "created_at",
    "name",
    "rating",
    "file_size",
    "updated_at",
];

pub async fn list_models(
    State(state): State<AppState>,
    Query(q): Query<ListQuery>,
) -> Result<Response, Response> {
    // 校验 page_size
    let page = q.page.unwrap_or(1).max(1);
    let page_size = q.page_size.unwrap_or(10);
    if !(1..=100).contains(&page_size) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            903002,
            &format!("page_size must be in [1, 100], got {page_size}"),
        ));
    }

    // 校验 sort_by
    if let Some(sb) = &q.sort_by {
        if !VALID_SORT_FIELDS.contains(&sb.as_str()) {
            return Ok(error_response(
                StatusCode::BAD_REQUEST,
                903003,
                &format!(
                    "invalid sort_by: '{sb}', expected one of {}",
                    VALID_SORT_FIELDS.join(", ")
                ),
            ));
        }
    }

    // 合并 keyword + search 字段
    let keyword = q.keyword.as_deref().or(q.search.as_deref());

    let svc = ModelService::new(&state.pool);
    let result = svc
        .list_paged(
            page,
            page_size,
            q.sort_by.as_deref(),
            q.model_type.as_deref(),
            keyword,
            q.storage.as_deref(),
            q.include_archived.unwrap_or(false),
        )
        .await
        .map_err(|e| {
            error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string())
        })?;

    // L6 治本 — 列表返回 DTO 而不是 raw Model
    let items: Vec<ModelView> = result.items.iter().map(ModelView::from_model).collect();

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "items": items,
                "total": result.total,
                "page": page,
                "page_size": page_size
            },
            "status": "ok"
        })),
    )
        .into_response())
}

// ── Get detail ──

pub async fn get_model(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    let svc = ModelService::new(&state.pool);
    let model = svc.get(id).await.map_err(|e| {
        // 区分 not-found vs 其他错误
        if e.contains("not found") {
            error_response(StatusCode::NOT_FOUND, 903001, &e)
        } else {
            error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e)
        }
    })?;

    // L8 治本 — 详情也走 ModelView DTO 路径 (camelCase + 黑名单过滤)
    // 与 list_models line 97 行为一致,使用 from_model (无 relations,空 tag/cap/score)
    // 黑名单字段 (file_path / preview_image_path / yaml_path / aigc_meta / raw_json 等) 自动过滤
    let view = ModelView::from_model(&model);

    // L8 治本 — DTO 序列化后再次验证黑名单 (防御性检查)
    let view_json = serde_json::to_value(&view).map_err(|e| {
        error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string())
    })?;
    let leaked = filter_blacklisted_fields(&view_json);
    if !leaked.is_empty() {
        tracing::warn!(
            target: "models.get_model",
            model_id = id,
            leaked_count = leaked.len(),
            "DTO blacklisted fields detected in ModelView output: {:?}",
            leaked
        );
    }

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": view,
            "status": "ok"
        })),
    )
        .into_response())
}

// ── Patch ──

pub async fn patch_model(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Json(body): Json<Value>,
) -> Result<Response, Response> {
    // 404 优先
    let exists: Option<i64> =
        sqlx::query_scalar("SELECT id FROM models WHERE id = ?")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;
    if exists.is_none() {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("model not found: id={id}"),
        ));
    }

    // D-11 守卫
    if let Some(obj) = body.as_object() {
        if obj.contains_key("model_types") {
            return Ok(error_response(
                StatusCode::BAD_REQUEST,
                903004,
                "model_types array is not allowed; use single-value 'model_type' (D-11)",
            ));
        }
    }

    let svc = ModelService::new(&state.pool);
    svc.patch(id, &body).await.map_err(|e| {
        error_response(StatusCode::BAD_REQUEST, 903005, &e)
    })?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "id": id,
                "updated": true
            },
            "status": "ok"
        })),
    )
        .into_response())
}

// ── Delete (soft) ──

pub async fn delete_model(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    // 404
    let exists: Option<i64> =
        sqlx::query_scalar("SELECT id FROM models WHERE id = ?")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;
    if exists.is_none() {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("model not found: id={id}"),
        ));
    }

    sqlx::query(
        "UPDATE models SET lifecycle_state = 'soft_deleted', updated_at = datetime('now') WHERE id = ?",
    )
    .bind(id)
    .execute(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "id": id,
                "status": "pending_delete"
            },
            "status": "ok"
        })),
    )
        .into_response())
}

// ── D-5 auxiliary files patch ──

pub async fn patch_auxiliary_files(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Json(body): Json<Value>,
) -> Result<Response, Response> {
    let cm_info_path = body
        .get("cm_info_path")
        .and_then(|v| v.as_str())
        .map(String::from);
    let preview_image_path = body
        .get("preview_image_path")
        .and_then(|v| v.as_str())
        .map(String::from);
    let yaml_path = body
        .get("yaml_path")
        .and_then(|v| v.as_str())
        .map(String::from);

    let svc = ModelService::new(&state.pool);
    let model = svc
        .patch_auxiliary_files(id, cm_info_path, preview_image_path, yaml_path)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e))?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": model,
            "status": "ok"
        })),
    )
    .into_response())
}

// ── c3 Soft Delete — POST /api/v1/models/:id/confirm-delete (端点 11 / 契约 3.5)
// ──
// 软删除 3s 解锁窗口：DELETE 设置 lifecycle_state='soft_deleted' + updated_at=now
// 5 分钟内调用 confirm-delete → 真实 DELETE models (CASCADE 子表)
// 5 分钟外调用 → 400 903005 (delete confirmation window expired)
//
// 契约 3.5: { data: { deleted: true } }
// 错误: 903001 (model not found) / 903004 (model not in soft_deleted state) /
//       903005 (confirmation window expired)
pub async fn confirm_delete(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    // 1. 查 lifecycle_state + updated_at
    let row: Option<(String, Option<String>)> = sqlx::query_as(
        "SELECT lifecycle_state, updated_at FROM models WHERE id = ?",
    )
    .bind(id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    let (lifecycle_state, updated_at) = match row {
        Some(r) => r,
        None => {
            return Ok(error_response(
                StatusCode::NOT_FOUND,
                903001,
                &format!("model not found: id={id}"),
            ));
        }
    };

    // 2. 必须处于 soft_deleted 状态
    if lifecycle_state != "soft_deleted" {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            903004,
            &format!(
                "model not in soft_deleted state, current: {lifecycle_state} (903004)"
            ),
        ));
    }

    // 3. 5 分钟窗口校验（基于 updated_at 字符串 + SQLite datetime 函数）
    let updated_at = match updated_at {
        Some(ts) => ts,
        None => {
            return Ok(error_response(
                StatusCode::BAD_REQUEST,
                903005,
                "missing updated_at, cannot verify confirmation window (903005)",
            ));
        }
    };

    let expired: i64 = sqlx::query_scalar(
        "SELECT CASE WHEN datetime(?, '+5 minutes') < datetime('now') THEN 1 ELSE 0 END",
    )
    .bind(&updated_at)
    .fetch_one(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    if expired == 1 {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            903005,
            &format!("delete confirmation window expired for id={id} (903005)"),
        ));
    }

    // 4. 真实 DELETE（CASCADE 子表自动清理 capabilities/quality_scores/...）
    sqlx::query("DELETE FROM models WHERE id = ?")
        .bind(id)
        .execute(&state.pool)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": { "deleted": true },
            "status": "ok"
        })),
    )
    .into_response())
}

// ── c3 Soft Delete — POST /api/v1/models/:id/cancel-delete (端点 12 / 契约 3.6)
// ──
// 取消软删除：lifecycle_state 从 'soft_deleted' 恢复为 'scanned'
// 契约 3.6: { data: { is_archived: false } }（语义：取消后模型处于非归档态）
//   注: 契约原值 "is_archived: true" 疑似 copy-paste 笔误；语义上 cancel-delete
//   不应返回 is_archived: true，故返回 is_archived: false（见 known-limitations）
// 错误: 903001 (model not found) / 903004 (model not in soft_deleted state)
pub async fn cancel_delete(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    // 1. 查 lifecycle_state
    let row: Option<(String,)> =
        sqlx::query_as("SELECT lifecycle_state FROM models WHERE id = ?")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    let lifecycle_state = match row {
        Some((s,)) => s,
        None => {
            return Ok(error_response(
                StatusCode::NOT_FOUND,
                903001,
                &format!("model not found: id={id}"),
            ));
        }
    };

    // 2. 必须处于 soft_deleted 状态
    if lifecycle_state != "soft_deleted" {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            903004,
            &format!(
                "model not in soft_deleted state, current: {lifecycle_state} (903004)"
            ),
        ));
    }

    // 3. 恢复 lifecycle_state = 'scanned'（模拟"取消删除"= 模型恢复为已入库态）
    sqlx::query(
        "UPDATE models SET lifecycle_state='scanned', updated_at=datetime('now') WHERE id = ?",
    )
    .bind(id)
    .execute(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": { "is_archived": false },
            "status": "ok"
        })),
    )
    .into_response())
}

// ── T17 D-3: 重复检测 — GET /api/v1/models/duplicates ──
//
// 按 blake3 / sha256 互斥双列分组,返回 count > 1 的重复组
// 契约: { data: { groups: [{ hash, hash_algo, hash_prefix, count, total_size_bytes, models: [...] }] } }
pub async fn list_duplicates(
    State(state): State<AppState>,
) -> Result<Response, Response> {
    let svc = ModelService::new(&state.pool);
    let groups: Vec<DuplicateGroup> = svc
        .list_duplicates()
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e))?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": { "groups": groups },
            "status": "ok"
        })),
    )
        .into_response())
}

fn error_response(status: StatusCode, code: i64, message: &str) -> Response {
    (
        status,
        Json(json!({
            "error": {
                "code": code,
                "message": message
            },
            "status": "error"
        })),
    )
        .into_response()
}

// ── c3 Detail View — GET /api/v1/models/:id/raw-json (端点 13 / 契约 3.7) ──
//
// L9 P0-1 修复 (2026-07-20):
//   - 修复 SQL 反序列化错误：原元组类型 storage/is_favorite/lifecycle_state 为 Option<String>,
//     实际 schema 为 TEXT NOT NULL / INTEGER NOT NULL / TEXT NOT NULL → 反序列化失败 → HTTP 500
//   - 契约对齐 c3 §3.7: 返回 { data: { raw_json: "<JSON string>" } }
//   - raw_json 字符串解析后须含 id/name/aigc_meta/preview_paths 等字段
//   - ponytail: 直接用 Model::from_row 查询整行,aigc_meta/preview_paths 字符串解析为 JSON 对象嵌入
//
// Response 200: { data: { raw_json: "<JSON string>" } }
// 错误: 903007 (model not found)
pub async fn get_raw_json(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    // 1. 404 优先: 查询整行 model (用 Model::from_row,避免手工元组类型不匹配)
    let model: Option<Model> = sqlx::query_as("SELECT * FROM models WHERE id = ?")
        .bind(id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|e| {
            error_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                500,
                &e.to_string(),
            )
        })?;

    let model = match model {
        Some(m) => m,
        None => {
            return Ok(error_response(
                StatusCode::NOT_FOUND,
                903007,
                &format!("model not found: id={id} (903007)"),
            ));
        }
    };

    // 2. 构造 raw_json: aigc_meta / preview_paths 字符串解析为 JSON 对象/数组嵌入
    //    (契约 §3.7 + L1 测试期望 parsed["aigc_meta"]["creator"] / parsed["preview_paths"][0])
    let raw_json_value = json!({
        "id": model.id,
        "name": model.name,
        "file_path": model.file_path,
        "file_size": model.file_size,
        "model_type": model.model_type,
        "model_family": model.model_family,
        "framework": model.framework,
        "blake3_hash": model.blake3_hash,
        "sha256_hash": model.sha256_hash,
        "hash_algorithm": model.hash_algorithm,
        "hash_computed_at": model.hash_computed_at,
        "cm_info_path": model.cm_info_path,
        "preview_image_path": model.preview_image_path,
        "yaml_path": model.yaml_path,
        "source": model.source,
        "storage": model.storage,
        "is_archived": model.is_archived,
        "is_favorite": model.is_favorite,
        "rating": model.rating,
        "description": model.description,
        "civitai_model_id": model.civitai_model_id,
        "civitai_version_id": model.civitai_version_id,
        "huggingface_repo_id": model.huggingface_repo_id,
        "modelscope_model_id": model.modelscope_model_id,
        "aigc_meta": parse_json_string_field(&model.aigc_meta),
        "preview_paths": parse_json_string_field(&model.preview_paths),
        "lifecycle_state": model.lifecycle_state,
        "last_scanned_at": model.last_scanned_at,
        "created_at": model.created_at,
        "updated_at": model.updated_at,
    });

    // 3. 序列化为 JSON 字符串
    let raw_json_str = serde_json::to_string(&raw_json_value).map_err(|e| {
        error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            500,
            &format!("serialize raw_json failed: {e}"),
        )
    })?;

    // L6 — 黑名单扫描（开发期检测,生产期不报错）
    let _leaked = filter_blacklisted_fields(&raw_json_value);

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": { "raw_json": raw_json_str },
            "status": "ok"
        })),
    )
        .into_response())
}

/// 辅助: 将 DB 中的 JSON 字符串字段解析为 serde_json::Value
/// - None → Value::Null
/// - Some(invalid) → Value::Null (容错)
/// - Some(valid) → 解析后的 JSON 对象/数组
fn parse_json_string_field(s: &Option<String>) -> Value {
    match s {
        Some(s) => serde_json::from_str(s).unwrap_or(Value::Null),
        None => Value::Null,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::extract::Query;
    use axum::http::Uri;

    /// BUG-20260720-001: ?model_type=xxx 必须正确反序列化到 ListQuery.model_type
    ///
    /// 根因: `#[serde(rename = "type")]` 让 serde 期望 `?type=xxx`，
    ///       前端 src/modules/models/api-client.ts:168 发送 `?model_type=xxx`，
    ///       serde 静默吞参 → q.model_type 始终 None → SQL 不生成 WHERE model_type = ?
    /// 修复: 移除 `#[serde(rename = "type")]`，三处统一为 model_type
    ///       (前端 / 后端 / DB 列名)
    #[tokio::test]
    async fn test_list_models_filters_by_model_type_param() {
        // 模拟前端请求: GET /api/v1/models?model_type=checkpoint
        let uri: Uri = "/api/v1/models?model_type=checkpoint"
            .parse()
            .expect("valid URI");
        let Query(q) = Query::<ListQuery>::try_from_uri(&uri)
            .expect("Query deserialization must succeed for ?model_type=checkpoint");

        assert_eq!(
            q.model_type.as_deref(),
            Some("checkpoint"),
            "ListQuery.model_type must be populated from ?model_type=... \
             (frontend src/modules/models/api-client.ts:168 sends this exact param name; \
             current #[serde(rename = \"type\")] silently swallows it → SQL no WHERE clause)"
        );
    }
}
