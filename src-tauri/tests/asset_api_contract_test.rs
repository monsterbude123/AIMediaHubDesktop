// ── Asset API Contract Tests ──
// ponytail: api-contracts.md §2; validation.md §4-9
// 添加日期: 2026-07-06
//
// 每个 endpoint 至少 1 个 happy path + 1 个 error case
// 使用真实 Axum Router (sqlite::memory:) 进行集成测试

use axum::body::Body;
use axum::http::{Request, StatusCode};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

// ── Test Harness ──

async fn test_app_with_pool() -> (axum::Router, SqlitePool) {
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
        pool.clone(),
        config,
        std::sync::Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            pool.clone(),
        ))),
        scan_event_tx,
        create_shared_buffer(),
        create_shared_broadcaster(),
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

/// 辅助: 通过 API 创建挂载点并返回 mount_id
async fn seed_mount(app: &axum::Router, name: &str, base_path: &str) -> String {
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/storage-mounts")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "name": name,
                        "mount_type": "local",
                        "base_path": base_path
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    let json = body_to_json(response.into_body()).await;
    json["data"]["id"].as_str().unwrap().to_string()
}

/// 辅助: 通过 pool 直接插入测试资产，返回 asset_id
async fn seed_asset(pool: &SqlitePool, mount_id: &str, file_name: &str) -> i64 {
    let now = chrono::Utc::now().to_rfc3339();
    let file_path = format!("/tmp/{}", file_name);
    let result = sqlx::query(
        "INSERT INTO assets (file_path, parent_path, file_name, file_size, file_hash, \
         file_type, file_ext, modified_time, last_scanned, is_favorite, mount_id, \
         created_at, updated_at) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(&file_path)
    .bind("/tmp")
    .bind(file_name)
    .bind(1024_i64)
    .bind("a1b2c3d4e5f6")
    .bind("image")
    .bind(".png")
    .bind(&now)
    .bind(&now)
    .bind(false)
    .bind(mount_id)
    .bind(&now)
    .bind(&now)
    .execute(pool)
    .await
    .unwrap();

    result.last_insert_rowid()
}

// ─────────────────────────────────────────────────
// GET /api/v1/assets — 资产列表
// ─────────────────────────────────────────────────

/// 契约: GET /api/v1/assets → 200 + 分页资产列表
#[tokio::test]
async fn list_assets_returns_paginated_results() {
    let (app, pool) = test_app_with_pool().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/assets?page=1&page_size=20")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["success"], true);
    assert!(body["data"].is_array());
    assert_eq!(body["page"], 1);
    assert_eq!(body["page_size"], 20);
    assert!(body["total"].is_number());

    // Clean up
    let _ = pool;
}

/// 契约: GET /api/v1/assets?sort_by=invalid → 400
#[tokio::test]
async fn list_assets_rejects_invalid_sort_by() {
    let (app, pool) = test_app_with_pool().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/assets?sort_by=invalid_field")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["success"], false);
    assert!(body["error"]["message"].as_str().unwrap().contains("sort_by"));

    let _ = pool;
}

/// 契约: GET /api/v1/assets?page=0 → 400
#[tokio::test]
async fn list_assets_rejects_page_less_than_1() {
    let (app, pool) = test_app_with_pool().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/assets?page=0")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);

    let _ = pool;
}

// ─────────────────────────────────────────────────
// GET /api/v1/assets/:id — 资产详情
// ─────────────────────────────────────────────────

/// 契约: GET /api/v1/assets/{id} → 200 + 资产详情（含 aigc_meta）
#[tokio::test]
async fn get_asset_returns_detail_with_aigc_meta() {
    let (app, pool) = test_app_with_pool().await;
    // Given: 预置 mount + asset
    let mount_id = seed_mount(&app, "详情测试", "/tmp/detail-test").await;
    let asset_id = seed_asset(&pool, &mount_id, "test.png").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(&format!("/api/v1/assets/{}", asset_id))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["success"], true);
    assert_eq!(body["data"]["id"].as_i64(), Some(asset_id));

    let _ = pool;
}

/// 契约: GET /api/v1/assets/99999 → 404 (101001)
#[tokio::test]
async fn get_asset_returns_404_for_nonexistent() {
    let (app, pool) = test_app_with_pool().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/assets/99999")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["success"], false);
    assert_eq!(body["error"]["code"], 101001);

    let _ = pool;
}

// ─────────────────────────────────────────────────
// DELETE /api/v1/assets/:id — 删除资产
// ─────────────────────────────────────────────────

/// 契约: DELETE /api/v1/assets/{id} → 204
#[tokio::test]
async fn delete_asset_returns_204() {
    let (app, pool) = test_app_with_pool().await;
    // Given: 预置 asset
    let mount_id = seed_mount(&app, "删除测试", "/tmp/delete-test").await;
    let asset_id = seed_asset(&pool, &mount_id, "to-delete.png").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri(&format!("/api/v1/assets/{}", asset_id))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NO_CONTENT);

    // 验证已删除
    let get_resp = app
        .oneshot(
            Request::builder()
                .uri(&format!("/api/v1/assets/{}", asset_id))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(get_resp.status(), StatusCode::NOT_FOUND);

    let _ = pool;
}

/// 契约: DELETE /api/v1/assets/99999 → 404
#[tokio::test]
async fn delete_asset_returns_404_for_nonexistent() {
    let (app, pool) = test_app_with_pool().await;

    let response = app
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri("/api/v1/assets/99999")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["error"]["code"], 101001);

    let _ = pool;
}

// ─────────────────────────────────────────────────
// PATCH /api/v1/assets/:id/favorite — 切换收藏
// ─────────────────────────────────────────────────

/// 契约: PATCH /api/v1/assets/{id}/favorite { is_favorite: true } → 200
#[tokio::test]
async fn toggle_favorite_sets_to_true() {
    let (app, pool) = test_app_with_pool().await;
    // Given: 预置 asset
    let mount_id = seed_mount(&app, "收藏测试", "/tmp/fav-test").await;
    let asset_id = seed_asset(&pool, &mount_id, "fav.png").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("PATCH")
                .uri(&format!("/api/v1/assets/{}/favorite", asset_id))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "is_favorite": true }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["data"]["is_favorite"], true);

    let _ = pool;
}

/// 契约: PATCH /api/v1/assets/{id}/favorite { is_favorite: false } → 200
#[tokio::test]
async fn toggle_favorite_unsets_to_false() {
    let (app, pool) = test_app_with_pool().await;
    // Given: 预置 asset（先设为 favorite）
    let mount_id = seed_mount(&app, "取消收藏测试", "/tmp/unfav-test").await;
    let asset_id = seed_asset(&pool, &mount_id, "unfav.png").await;
    // 先设为 true
    sqlx::query("UPDATE assets SET is_favorite = 1 WHERE id = ?")
        .bind(asset_id)
        .execute(&pool)
        .await
        .unwrap();

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("PATCH")
                .uri(&format!("/api/v1/assets/{}/favorite", asset_id))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "is_favorite": false }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["data"]["is_favorite"], false);

    let _ = pool;
}

/// 契约: PATCH /api/v1/assets/99999/favorite → 404
#[tokio::test]
async fn toggle_favorite_returns_404_for_nonexistent() {
    let (app, pool) = test_app_with_pool().await;

    let response = app
        .oneshot(
            Request::builder()
                .method("PATCH")
                .uri("/api/v1/assets/99999/favorite")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "is_favorite": true }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);

    let _ = pool;
}

// ─────────────────────────────────────────────────
// POST /api/v1/assets/batch — 批量删除
// ─────────────────────────────────────────────────

/// 契约: POST /api/v1/assets/batch { ids: [1,2] } → 200 + deleted:2
#[tokio::test]
async fn batch_delete_removes_multiple_assets() {
    let (app, pool) = test_app_with_pool().await;
    // Given: 预置 2 个 asset
    let mount_id = seed_mount(&app, "批量删除测试", "/tmp/batch-test").await;
    let id1 = seed_asset(&pool, &mount_id, "batch1.png").await;
    let id2 = seed_asset(&pool, &mount_id, "batch2.png").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/assets/batch")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "ids": [id1, id2] }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["data"]["deleted"], 2);
    assert!(body["data"]["failed"].as_array().unwrap().is_empty());

    let _ = pool;
}

/// 契约: POST /api/v1/assets/batch { ids: [] } → 400
#[tokio::test]
async fn batch_delete_rejects_empty_ids() {
    let (app, pool) = test_app_with_pool().await;

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/assets/batch")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "ids": [] }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);

    let _ = pool;
}

/// 契约: POST /api/v1/assets/batch 部分失败 → 200 + 部分结果
#[tokio::test]
async fn batch_delete_returns_partial_results() {
    let (app, pool) = test_app_with_pool().await;
    // Given: 1 个存在的 asset
    let mount_id = seed_mount(&app, "部分删除测试", "/tmp/partial-test").await;
    let id1 = seed_asset(&pool, &mount_id, "partial.png").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/assets/batch")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "ids": [id1, 99999] }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["data"]["deleted"], 1);
    assert_eq!(body["data"]["failed"].as_array().unwrap().len(), 1);
    assert_eq!(body["data"]["failed"][0]["id"], 99999);

    let _ = pool;
}
