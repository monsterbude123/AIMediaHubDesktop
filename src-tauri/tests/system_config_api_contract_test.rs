// ── 00-04-system-settings: Config API Contract Tests (Rust) ──
// Authority: docs/specs/changes/00-04-system-settings/contracts/api-contracts.md
// Coverage: GET/PUT/DELETE /api/v1/config/{key} + POST /api/v1/config/bulk
// Test type: Integration (real Axum Router + sqlite::memory:)
// ponytail: 复用 asset_api_contract_test.rs 的 test harness 模式
// | 添加日期: 2026-07-24

use axum::body::Body;
use axum::http::{Request, StatusCode};
use serde_json::{json, Value};
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::services::logs;
use aigc_media_hub_lib::AppState;

// ============================================================================
// Test Harness
// ============================================================================

async fn test_app() -> (axum::Router, sqlx::SqlitePool) {
    let pool = sqlx::SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    let config = aigc_media_hub_lib::config::AppConfig::default();
    let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
    let (task_service, scheduler, sse_broadcaster) =
        aigc_media_hub_lib::make_task_queue_components(pool.clone());
    let state = AppState::new(
        pool.clone(),
        config,
        std::sync::Arc::new(tokio::sync::RwLock::new(
            PluginRegistry::new(pool.clone()),
        )),
        scan_event_tx,
        logs::create_shared_buffer(),
        logs::create_shared_broadcaster(),
        task_service,
        scheduler,
        sse_broadcaster,
    );

    (api::build_router(state), pool)
}

async fn body_to_json(body: Body) -> Value {
    let bytes = axum::body::to_bytes(body, 1024 * 1024).await.unwrap();
    serde_json::from_slice(&bytes).unwrap()
}

// ============================================================================
// §1 GET /api/v1/config/{key}
// ============================================================================

#[tokio::test]
async fn get_config_returns_item() {
    let (app, _pool) = test_app().await;

    // Arrange: 预写入一条配置
    let put = app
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
    assert_eq!(put.status(), StatusCode::OK);

    // Act: GET
    let response = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/config/ui.theme")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    // Assert
    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["key"], "ui.theme");
    assert_eq!(json["value"], "\"dark\"");
    assert!(json["updated_at"].is_string());
}

#[tokio::test]
async fn get_config_not_found_returns_404() {
    let (app, _pool) = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/config/no.such.key")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["error"], "not_found");
}

// ============================================================================
// §2 PUT /api/v1/config/{key}
// ============================================================================

#[tokio::test]
async fn put_config_upsert_returns_200() {
    let (app, _pool) = test_app().await;

    let response = app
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

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["key"], "ui.theme");
    assert_eq!(json["value"], "\"dark\"");
}

#[tokio::test]
async fn put_config_invalid_json_returns_400() {
    let (app, _pool) = test_app().await;

    let response = app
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

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["error"], "invalid_json");
}

#[tokio::test]
async fn put_config_invalid_key_returns_400() {
    let (app, _pool) = test_app().await;

    let response = app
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

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["error"], "invalid_key");
}

// ============================================================================
// §3 DELETE /api/v1/config/{key}
// ============================================================================

#[tokio::test]
async fn delete_config_returns_deleted_true() {
    let (app, _pool) = test_app().await;

    // Arrange: 预写入
    let _ = app
        .clone()
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri("/api/v1/config/to.delete")
                .header("Content-Type", "application/json")
                .body(Body::from(json!({"value": "\"x\""}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    // Act
    let response = app
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri("/api/v1/config/to.delete")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    // Assert
    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["deleted"], true);
}

#[tokio::test]
async fn delete_config_nonexistent_idempotent() {
    let (app, _pool) = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri("/api/v1/config/no.such.key")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["deleted"], true);
}

// ============================================================================
// §4 POST /api/v1/config/bulk
// ============================================================================

#[tokio::test]
async fn bulk_write_all_success() {
    let (app, _pool) = test_app().await;

    let response = app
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

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["written"], 3);

    // 验证 3 条全部可 GET
    for key in &["a", "b", "c"] {
        let get = app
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
        assert_eq!(get.status(), StatusCode::OK);
    }
}

#[tokio::test]
async fn bulk_write_atomic_rollback_on_invalid() {
    let (app, _pool) = test_app().await;

    // Arrange: 预写入合法配置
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

    // Act: bulk 含非法 value
    let response = app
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

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["error"], "bulk_atomic_fail");
    assert_eq!(json["item_index"], 1);

    // 验证原有配置不受影响
    let get = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/config/pre.existing")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(get.status(), StatusCode::OK);
}

#[tokio::test]
async fn bulk_write_empty_array_returns_written_0() {
    let (app, _pool) = test_app().await;

    let response = app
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

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["written"], 0);
}
