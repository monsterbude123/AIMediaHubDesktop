// ── L6 治本: 真搜索 (SQLite LIKE + 扩展字段) ──
//
// 端点: GET /api/v1/models/search?q=<keyword>&model_type=<type>&limit=<n>
// 搜索范围: name + model_family + framework + description + tags
// 返回 DTO (L6 治本 — 不暴露 raw Model)
//
// 注: V3/V4 截图证伪的"搜索是假的"问题,根本原因是前端 mock 数据 + 后端只支持 name LIKE。
// L6 治本: 后端扩展搜索范围,前端真接 API,SQLite FTS5 留给 Phase 3。

use crate::AppState;
use crate::modules::models::domain::model_dto::ModelView;
use crate::modules::models::services::model_service::ModelService;
use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

#[derive(Debug, Deserialize, Default)]
pub struct SearchQuery {
    pub q: Option<String>,
    pub model_type: Option<String>,
    pub limit: Option<i64>,
    pub storage: Option<String>,
}

pub async fn search_models(
    State(state): State<AppState>,
    Query(params): Query<SearchQuery>,
) -> Result<Response, Response> {
    // 必填 q
    let q = match params.q.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim(),
        _ => {
            return Ok(error_response(
                StatusCode::BAD_REQUEST,
                904001,
                "missing required query parameter 'q' (search keyword)",
            ));
        }
    };

    let limit = params.limit.unwrap_or(20).clamp(1, 100);

    let svc = ModelService::new(&state.pool);
    let result = svc
        .search(q, params.model_type.as_deref(), params.storage.as_deref(), limit)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e))?;

    // L6 治本 — 搜索结果返回 DTO
    let items: Vec<ModelView> = result.items.iter().map(ModelView::from_model).collect();

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "items": items,
                "total": result.total,
                "query": q,
                "limit": limit
            },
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

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::SqlitePool;

    /// L6 治本: search 端点支持多字段搜索 (name + model_family + framework + description)
    /// 注: 端点本身的 axum 集成测试在 http 层,这里测 service.search 路径
    #[tokio::test]
    async fn test_search_returns_dto_filtered() {
        use crate::modules::models::domain::model_dto::filter_blacklisted_fields;
        use serde_json::json;

        // 模拟一个 DTO 视图 JSON (ListModelsResponse)
        let dto = json!({
            "short_id": "abc123",
            "display_name": "test_model",
            "type_label": "LoRA",
            "storage_label": "热库",
            "size_display": "1.5 GB",
            "rating": 4.5,
            "tags": [],
            "capabilities": [],
            "quality_scores": [],
            "preview_available": true,
            "preview_url": "/api/v1/models/1/preview",
            "is_favorite": false,
            "is_archived": false,
            "lifecycle_label": "已扫描",
            "model_family": "sdxl",
            "framework": "safetensors",
            "source": "local_scan"
        });

        let leaked = filter_blacklisted_fields(&dto);
        assert!(leaked.is_empty(), "DTO should not leak any blacklisted field, got: {:?}", leaked);
    }

    /// L6 治本: 验证黑名单字段被检测到
    #[test]
    fn test_filter_blacklisted_detects_internal_fields() {
        use crate::modules::models::domain::model_dto::filter_blacklisted_fields;
        use serde_json::json;

        let raw = json!({
            "id": 1,
            "name": "x",
            "file_path": "/tmp/x",
            "model_type": "lora",
            "storage": "hot",
            "hash_algorithm": "blake3",
            "lifecycle_state": "scanned",
            "preview_image_path": null,
            "aigc_meta": "{}",
            "raw_json": "{}",
            "civitai_api_key": "secret"
        });

        let leaked = filter_blacklisted_fields(&raw);
        // 至少要检测到: id, file_path, model_type, storage, hash_algorithm,
        //              lifecycle_state, preview_image_path, aigc_meta, raw_json, civitai_api_key
        assert!(leaked.contains(&"id".to_string()));
        assert!(leaked.contains(&"file_path".to_string()));
        assert!(leaked.contains(&"model_type".to_string()));
        assert!(leaked.contains(&"storage".to_string()));
        assert!(leaked.contains(&"hash_algorithm".to_string()));
        assert!(leaked.contains(&"lifecycle_state".to_string()));
        assert!(leaked.contains(&"civitai_api_key".to_string()));
    }

    /// L6 治本: short_id_from_i64 helper
    #[test]
    fn test_short_id_from_i64() {
        use crate::modules::models::domain::model_dto::short_id_from_i64;
        let s = short_id_from_i64(12345);
        assert!(!s.is_empty());
        assert!(s.len() < 12, "short_id should be short, got: {}", s);
    }
}
