//! 契约测试: Plugin API 集成测试
//!
//! 对应 spec §3 场景 3 + api-contracts.md §2.2-§2.6

use axum::body::Body;
use axum::http::{Request, StatusCode};
use sqlx::SqlitePool;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

async fn test_app_with_plugin() -> axum::Router {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    // 插入测试插件
    let manifest = serde_json::json!({
        "id": "test-plugin",
        "name": "Test Plugin",
        "version": "1.0.0",
        "platform_version": ">=3.0.0",
        "permissions": ["assets:read", "tasks:create"],
        "tag_dimensions": [
            {"key": "test_type", "name": "Test Type", "parent": null, "preset_values": ["A", "B"]}
        ],
        "ui_contributions": {
            "sidebar_menu": {"label": "Test", "icon": "box", "order": 10},
            "routes": ["/plugins/test-plugin/*"]
        },
        "description": "A test plugin for integration testing"
    });

    sqlx::query(
        "INSERT INTO plugin_registry (id, name, version, enabled, manifest_json) VALUES (?, ?, ?, 0, ?)",
    )
    .bind("test-plugin")
    .bind("Test Plugin")
    .bind("1.0.0")
    .bind(manifest.to_string())
    .execute(&pool)
    .await
    .unwrap();

    let config = AppConfig::default();
    let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
    let (task_service, scheduler, sse_broadcaster) =
        aigc_media_hub_lib::make_task_queue_components(pool.clone());
    let state = AppState::new(
        pool.clone(),
        config,
        std::sync::Arc::new(tokio::sync::RwLock::new({
            let mut registry = PluginRegistry::new(pool);
            // 从 DB 刷新缓存
            let plugin_dir = std::path::PathBuf::from("src/plugins");
            let _ = registry.scan(&plugin_dir).await; // ignore error if dir not exist
            registry
        })),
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

/// 契约: GET /api/v1/plugins 返回插件列表
#[tokio::test]
async fn test_list_plugins_returns_array() {
    let app = test_app_with_plugin().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/plugins")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["success"], true);
    assert!(json["page"].is_number());
    assert!(json["total"].is_number());
    assert!(json["data"].is_array());
}

/// 契约: GET /api/v1/plugins/:id 返回插件详情，manifest_json 不可为 null
#[tokio::test]
async fn test_get_plugin_manifest_json_not_null() {
    let app = test_app_with_plugin().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/plugins/test-plugin")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["success"], true);

    let data = &json["data"];
    assert_eq!(data["id"], "test-plugin");
    assert_eq!(data["name"], "Test Plugin");

    // Invariant 3: manifest_json 不可为 null
    let manifest = &data["manifest_json"];
    assert!(manifest.is_object(), "manifest_json must be a JSON object, got: {}", manifest);
    assert!(!manifest.is_null(), "manifest_json must NOT be null");
    assert!(manifest["id"].is_string());
}

/// 契约: GET /api/v1/plugins/:id 不存在 → 404
#[tokio::test]
async fn test_get_plugin_not_found_returns_404() {
    let app = test_app_with_plugin().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/plugins/nonexistent")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

/// 契约: POST /api/v1/plugins/:id/toggle 重复操作 → 409
#[tokio::test]
async fn test_toggle_plugin_duplicate_returns_409() {
    let app = test_app_with_plugin().await;

    // 尝试禁用一个已禁用的插件
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/plugins/test-plugin/toggle")
                .method("POST")
                .header("Content-Type", "application/json")
                .body(Body::from(r#"{"enabled":false}"#))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::CONFLICT);
}

/// 契约: POST /api/v1/plugins/rescan 返回扫描结果
#[tokio::test]
async fn test_rescan_plugins_returns_result() {
    let app = test_app_with_plugin().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/plugins/rescan")
                .method("POST")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["success"], true);
    assert!(json["data"]["scanned"].is_number());
    assert!(json["data"]["new"].is_number());
    assert!(json["data"]["updated"].is_number());
    assert!(json["data"]["unchanged"].is_number());
    assert!(json["data"]["failed"].is_number());
}

/// 契约: GET /api/v1/plugins/:id/dimensions 返回维度数据
#[tokio::test]
async fn test_get_plugin_dimensions_returns_data() {
    let app = test_app_with_plugin().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/plugins/test-plugin/dimensions")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    // 插件未启用时维度可能为空，但端点应正常响应
    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["success"], true);
    assert!(json["data"].is_array());
}
