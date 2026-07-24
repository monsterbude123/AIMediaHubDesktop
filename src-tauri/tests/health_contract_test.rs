//! 契约测试: GET /api/v1/health
//!
//! 对应 spec §3 场景 1 + api-contracts.md §2.1

use axum::body::Body;
use axum::http::{Request, StatusCode};
use sqlx::SqlitePool;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

async fn test_app() -> axum::Router {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    let config = AppConfig::default();
    let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
    let (task_service, scheduler, sse_broadcaster) =
        aigc_media_hub_lib::make_task_queue_components(pool.clone());
    let state = AppState::new(
        pool,
        config,
        std::sync::Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            SqlitePool::connect("sqlite::memory:").await.unwrap(),
        ))),
        scan_event_tx,
        create_shared_buffer(),
        create_shared_broadcaster(),
        task_service,
        scheduler,
        sse_broadcaster,
    );

    api::build_router(state)
}

async fn body_to_json(body: Body) -> serde_json::Value {
    let bytes = axum::body::to_bytes(body, 1024 * 1024).await.unwrap();
    serde_json::from_slice(&bytes).unwrap()
}

/// 契约: GET /api/v1/health 返回 200 + status="ok" + db_connected=true
#[tokio::test]
async fn test_health_check_ok() {
    let app = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);

    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["success"], true);
    assert_eq!(json["data"]["status"], "ok");
    assert_eq!(json["data"]["db_connected"], true);
    assert!(json["data"]["version"].is_string());
    assert!(json["request_id"].is_string());
}

/// 契约: Health check response 包含 version 字段
#[tokio::test]
async fn test_health_check_has_version() {
    let app = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);

    let json = body_to_json(response.into_body()).await;
    let version = json["data"]["version"].as_str().unwrap();
    assert!(!version.is_empty());
    // 版本格式应包含数字
    assert!(version.contains('.') || version.chars().any(|c| c.is_ascii_digit()));
}
