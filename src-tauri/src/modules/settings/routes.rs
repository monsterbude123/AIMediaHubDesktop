// ── 00-04-system-settings: HTTP 路由处理器 ──
// Authority: docs/specs/changes/00-04-system-settings/contracts/api-contracts.md
// Authority: docs/specs/changes/00-04-system-settings/spec.md REQ-1
// ponytail: Config 端点不走 ApiResponse<T> 信封（见 api-contracts.md §5.1）
// | 添加日期: 2026-07-24

use crate::modules::settings::services;
use crate::modules::settings::types::*;
use crate::AppState;
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde_json::json;

/// 构建 settings 路由（base = /api/v1/config）
pub fn build_routes() -> Router<AppState> {
    Router::new()
        .route("/api/v1/config", get(list_configs))
        .route("/api/v1/config/bulk", post(bulk_set))
        .route(
            "/api/v1/config/{key}",
            get(get_config)
                .put(put_config)
                .delete(delete_config),
        )
}

// ── 错误响应辅助 ──

fn error_response(status: StatusCode, error: &str, detail: Option<&str>) -> Response {
    let mut body = json!({ "error": error });
    if let Some(d) = detail {
        body["detail"] = json!(d);
    }
    (status, Json(body)).into_response()
}

fn internal_error_response(msg: &str) -> Response {
    error_response(StatusCode::INTERNAL_SERVER_ERROR, "internal", Some(msg))
}

// ── GET /api/v1/config ──
// ponytail: 新增 list 端点，让前端 Settings 页一次性拉所有持久化的 key，
// 避免 PERSISTED_KEYS 之外的 contributions（如 diagnostic.*）被遗漏。
// | 添加日期: 2026-07-29

/// 列出所有持久化的配置项
pub async fn list_configs(State(state): State<AppState>) -> Response {
    match services::list_configs(&state.pool).await {
        Ok(items) => (StatusCode::OK, Json(items)).into_response(),
        Err(e) => {
            tracing::error!("list_configs: sqlx error: {:?}", e);
            internal_error_response(&e.to_string())
        }
    }
}

// ── GET /api/v1/config/{key} ──

/// 获取单条配置。key 不存在返回 404 `{"error":"not_found"}`
pub async fn get_config(
    State(state): State<AppState>,
    Path(key): Path<String>,
) -> Response {
    if let Err(detail) = services::validate_config_key(&key) {
        return error_response(StatusCode::BAD_REQUEST, "invalid_key", Some(&detail));
    }

    match services::get_config(&state.pool, &key).await {
        Ok(Some(item)) => (StatusCode::OK, Json(item)).into_response(),
        Ok(None) => error_response(StatusCode::NOT_FOUND, "not_found", None),
        Err(e) => {
            tracing::error!("get_config({}): sqlx error: {:?}", key, e);
            internal_error_response(&e.to_string())
        }
    }
}

// ── PUT /api/v1/config/{key} ──

/// 写入/更新单条配置（upsert）。
/// body `{"value":"..."}` — value 必须是合法 JSON 字符串。
pub async fn put_config(
    State(state): State<AppState>,
    Path(key): Path<String>,
    Json(body): Json<SetConfigRequest>,
) -> Response {
    // Step 1: 校验 key
    if let Err(detail) = services::validate_config_key(&key) {
        return error_response(StatusCode::BAD_REQUEST, "invalid_key", Some(&detail));
    }

    // Step 2: 校验 value 是合法 JSON
    if let Err(detail) = services::validate_config_value(&body.value) {
        return error_response(StatusCode::BAD_REQUEST, "invalid_json", Some(&detail));
    }

    // Step 3: upsert
    match services::put_config(&state.pool, &key, &body.value).await {
        Ok(item) => (StatusCode::OK, Json(item)).into_response(),
        Err(e) => {
            tracing::error!("put_config({}): sqlx error: {:?}", key, e);
            internal_error_response(&e.to_string())
        }
    }
}

// ── DELETE /api/v1/config/{key} ──

/// 删除单条配置（幂等）。
pub async fn delete_config(
    State(state): State<AppState>,
    Path(key): Path<String>,
) -> Response {
    if let Err(detail) = services::validate_config_key(&key) {
        return error_response(StatusCode::BAD_REQUEST, "invalid_key", Some(&detail));
    }

    match services::delete_config(&state.pool, &key).await {
        Ok(resp) => (StatusCode::OK, Json(resp)).into_response(),
        Err(e) => {
            tracing::error!("delete_config({}): sqlx error: {:?}", key, e);
            internal_error_response(&e.to_string())
        }
    }
}

// ── POST /api/v1/config/bulk ──

/// 批量写入配置（事务）。
/// body `{"items": [{"key":"...","value":"..."}]}`
pub async fn bulk_set(
    State(state): State<AppState>,
    Json(body): Json<BulkConfigRequest>,
) -> Response {
    let items: Vec<(String, String)> = body
        .items
        .into_iter()
        .map(|item| (item.key, item.value))
        .collect();

    match services::bulk_upsert_config(&state.pool, &items).await {
        Ok((written, updated_at)) => {
            (StatusCode::OK, Json(BulkResponse { written, updated_at })).into_response()
        }
        Err(detail) => {
            // 解析 item_index
            let item_index = detail
                .split("item[")
                .nth(1)
                .and_then(|s| s.split(']').next())
                .and_then(|s| s.parse::<usize>().ok());

            let mut body = json!({
                "error": "bulk_atomic_fail",
                "detail": detail,
            });
            if let Some(idx) = item_index {
                body["item_index"] = json!(idx);
            }
            (StatusCode::BAD_REQUEST, Json(body)).into_response()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api;
    use crate::config::AppConfig;
    use axum::body::Body;
    use axum::http::Request;
    use sqlx::SqlitePool;
    use tower::ServiceExt;

    async fn test_app() -> (axum::Router, SqlitePool) {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();

        let config = AppConfig::default();
        let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
        let (task_service, scheduler, sse_broadcaster) =
            crate::make_task_queue_components(pool.clone());
        let state = AppState::new(
            pool.clone(),
            config,
            std::sync::Arc::new(tokio::sync::RwLock::new(
                crate::services::plugin_registry::PluginRegistry::new(pool.clone()),
            )),
            scan_event_tx,
            crate::services::logs::create_shared_buffer(),
            crate::services::logs::create_shared_broadcaster(),
            task_service,
            scheduler,
            sse_broadcaster,
        );

        (api::build_router(state), pool)
    }

    async fn body_to_json(body: Body) -> serde_json::Value {
        let bytes = axum::body::to_bytes(body, 1024 * 1024).await.unwrap();
        serde_json::from_slice(&bytes).unwrap()
    }

    /// 契约: PUT + GET 回读一致
    #[tokio::test]
    async fn test_put_and_get_roundtrip() {
        let (app, _pool) = test_app().await;

        let put_resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("PUT")
                    .uri("/api/v1/config/ui.theme")
                    .header("Content-Type", "application/json")
                    .body(Body::from(json!({"value": "\"dark\""}).to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(put_resp.status(), StatusCode::OK);
        let put_json = body_to_json(put_resp.into_body()).await;
        assert_eq!(put_json["key"], "ui.theme");
        assert_eq!(put_json["value"], "\"dark\"");

        let get_resp = app
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri("/api/v1/config/ui.theme")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(get_resp.status(), StatusCode::OK);
        let get_json = body_to_json(get_resp.into_body()).await;
        assert_eq!(get_json["key"], "ui.theme");
        assert_eq!(get_json["value"], "\"dark\"");
    }

    /// 契约: GET 不存在 key 返回 404
    #[tokio::test]
    async fn test_get_not_found() {
        let (app, _pool) = test_app().await;

        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri("/api/v1/config/no.such.key")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::NOT_FOUND);
        let json = body_to_json(resp.into_body()).await;
        assert_eq!(json["error"], "not_found");
    }

    /// 契约: PUT 非法 JSON value 返回 400
    #[tokio::test]
    async fn test_put_invalid_json() {
        let (app, _pool) = test_app().await;

        let resp = app
            .oneshot(
                Request::builder()
                    .method("PUT")
                    .uri("/api/v1/config/bad.key")
                    .header("Content-Type", "application/json")
                    .body(Body::from(json!({"value": "{invalid json}"}).to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
        let json = body_to_json(resp.into_body()).await;
        assert_eq!(json["error"], "invalid_json");
    }

    /// 契约: PUT 非法 key 返回 400
    #[tokio::test]
    async fn test_put_invalid_key() {
        let (app, _pool) = test_app().await;

        let resp = app
            .oneshot(
                Request::builder()
                    .method("PUT")
                    .uri("/api/v1/config/UI.Theme")
                    .header("Content-Type", "application/json")
                    .body(Body::from(json!({"value": "\"dark\""}).to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
        let json = body_to_json(resp.into_body()).await;
        assert_eq!(json["error"], "invalid_key");
    }

    /// 契约: DELETE 幂等
    #[tokio::test]
    async fn test_delete_idempotent() {
        let (app, _pool) = test_app().await;

        let resp = app
            .oneshot(
                Request::builder()
                    .method("DELETE")
                    .uri("/api/v1/config/no.such.key")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let json = body_to_json(resp.into_body()).await;
        assert_eq!(json["deleted"], true);
    }

    /// 契约: bulk 写入原子性（事务）
    #[tokio::test]
    async fn test_bulk_write_atomic() {
        let (app, _pool) = test_app().await;

        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/config/bulk")
                    .header("Content-Type", "application/json")
                    .body(Body::from(
                        json!({
                            "items": [
                                {"key": "a", "value": "\"1\""},
                                {"key": "b", "value": "\"2\""},
                                {"key": "c", "value": "\"3\""}
                            ]
                        })
                        .to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let json = body_to_json(resp.into_body()).await;
        assert_eq!(json["written"], 3);

        // 验证可 GET
        for key in &["a", "b", "c"] {
            let get_resp = app
                .clone()
                .oneshot(
                    Request::builder()
                        .method("GET")
                        .uri(format!("/api/v1/config/{}", key))
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(get_resp.status(), StatusCode::OK);
        }
    }

    /// 契约: bulk 含非法 value → 事务回滚 + 原有数据不受影响
    #[tokio::test]
    async fn test_bulk_atomic_rollback() {
        let (app, _pool) = test_app().await;

        // 预写入合法配置
        let _ = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("PUT")
                    .uri("/api/v1/config/pre.existing")
                    .header("Content-Type", "application/json")
                    .body(Body::from(json!({"value": "\"existing\""}).to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();

        // bulk 含非法 value
        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/config/bulk")
                    .header("Content-Type", "application/json")
                    .body(Body::from(
                        json!({
                            "items": [
                                {"key": "a", "value": "\"1\""},
                                {"key": "b", "value": "{invalid}"},
                                {"key": "c", "value": "\"3\""}
                            ]
                        })
                        .to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
        let json = body_to_json(resp.into_body()).await;
        assert_eq!(json["error"], "bulk_atomic_fail");
        assert_eq!(json["item_index"], 1);

        // 原有配置不受影响
        let get_resp = app
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri("/api/v1/config/pre.existing")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(get_resp.status(), StatusCode::OK);
    }

    /// 契约: bulk 空数组返回 written:0
    #[tokio::test]
    async fn test_bulk_empty_array() {
        let (app, _pool) = test_app().await;

        let resp = app
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/config/bulk")
                    .header("Content-Type", "application/json")
                    .body(Body::from(json!({"items": []}).to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let json = body_to_json(resp.into_body()).await;
        assert_eq!(json["written"], 0);
    }
}
