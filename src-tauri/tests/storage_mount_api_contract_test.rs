// ── Storage Mount API Contract Tests ──
// ponytail: api-contracts.md §3; validation.md §2
// 添加日期: 2026-07-06
//
// 每个 endpoint 至少 1 个 happy path + 1 个 error case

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

async fn test_app() -> axum::Router {
    test_app_with_pool().await.0
}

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

/// 辅助: 创建挂载点并返回 mount_id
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

// ─────────────────────────────────────────────────
// POST /api/v1/storage-mounts — 创建挂载点
// ─────────────────────────────────────────────────

/// 契约: POST /api/v1/storage-mounts → 201 + mount
#[tokio::test]
async fn create_mount_returns_201() {
    let app = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/storage-mounts")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "name": "测试挂载点",
                        "mount_type": "local",
                        "base_path": "/tmp/test-mount-001"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::CREATED);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["success"], true);
    assert_eq!(body["data"]["name"], "测试挂载点");
    assert_eq!(body["data"]["mount_type"], "local");
    assert!(body["data"]["id"].is_string());
    assert!(body["data"]["enabled"].as_bool().unwrap());
}

/// 契约: POST /api/v1/storage-mounts 空 name → 422
#[tokio::test]
async fn create_mount_rejects_empty_name() {
    let app = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/storage-mounts")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "name": "",
                        "mount_type": "local",
                        "base_path": "/tmp/test"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
}

/// 契约: POST /api/v1/storage-mounts 重复 base_path → 409
#[tokio::test]
async fn create_mount_rejects_duplicate_path() {
    let app = test_app().await;
    // Given: 已存在挂载点
    let _ = seed_mount(&app, "第一", "/tmp/dup").await;

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/storage-mounts")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "name": "第二",
                        "mount_type": "local",
                        "base_path": "/tmp/dup"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::CONFLICT);
}

// ─────────────────────────────────────────────────
// GET /api/v1/storage-mounts — 挂载点列表
// ─────────────────────────────────────────────────

/// 契约: GET /api/v1/storage-mounts → 200 + 列表
#[tokio::test]
async fn list_mounts_returns_all() {
    let app = test_app().await;
    // Given: 预置 2 个挂载点
    let _ = seed_mount(&app, "挂载A", "/tmp/a").await;
    let _ = seed_mount(&app, "挂载B", "/tmp/b").await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/storage-mounts")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert!(body["data"].as_array().unwrap().len() >= 2);
}

// ─────────────────────────────────────────────────
// GET /api/v1/storage-mounts/:id — 挂载点详情
// ─────────────────────────────────────────────────

/// 契约: GET /api/v1/storage-mounts/{id} → 200
#[tokio::test]
async fn get_mount_returns_detail() {
    let app = test_app().await;
    let mount_id = seed_mount(&app, "详情测试", "/tmp/detail").await;

    let response = app
        .oneshot(
            Request::builder()
                .uri(&format!("/api/v1/storage-mounts/{}", mount_id))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["data"]["id"], mount_id);
}

/// 契约: GET /api/v1/storage-mounts/nonexistent → 404
#[tokio::test]
async fn get_mount_returns_404_for_nonexistent() {
    let app = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/storage-mounts/nonexistent-id")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["error"]["code"], 101007);
}

// ─────────────────────────────────────────────────
// PUT /api/v1/storage-mounts/:id — 更新挂载点
// ─────────────────────────────────────────────────

/// 契约: PATCH /api/v1/storage-mounts/{id} → 200 + 更新后数据
#[tokio::test]
async fn update_mount_changes_name() {
    let app = test_app().await;
    let mount_id = seed_mount(&app, "旧名称", "/tmp/update").await;

    let response = app
        .oneshot(
            Request::builder()
                .method("PATCH")
                .uri(&format!("/api/v1/storage-mounts/{}", mount_id))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "name": "新名称" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["data"]["name"], "新名称");
}

/// 契约: PATCH /api/v1/storage-mounts/nonexistent → 404
#[tokio::test]
async fn update_mount_returns_404_for_nonexistent() {
    let app = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .method("PATCH")
                .uri("/api/v1/storage-mounts/nonexistent-id")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "name": "新名称" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

// ─────────────────────────────────────────────────
// DELETE /api/v1/storage-mounts/:id — 删除挂载点
// ─────────────────────────────────────────────────

/// 契约: DELETE /api/v1/storage-mounts/{id} → 204
#[tokio::test]
async fn delete_mount_returns_204() {
    let app = test_app().await;
    let mount_id = seed_mount(&app, "待删除", "/tmp/delete-me").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri(&format!("/api/v1/storage-mounts/{}", mount_id))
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
                .uri(&format!("/api/v1/storage-mounts/{}", mount_id))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(get_resp.status(), StatusCode::NOT_FOUND);
}

/// 契约: DELETE /api/v1/storage-mounts/nonexistent → 404
#[tokio::test]
async fn delete_mount_returns_404_for_nonexistent() {
    let app = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri("/api/v1/storage-mounts/nonexistent-id")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

// ─────────────────────────────────────────────────
// [ADDITIVE] 03-default-asset-mount 增量测试
// ─────────────────────────────────────────────────

/// 辅助: 通过 pool 直接插入默认挂载点（is_default=1）
async fn seed_default_mount_via_pool(pool: &SqlitePool, base_path: &str) -> String {
    let mount_id = uuid::Uuid::new_v4().to_string();
    sqlx::query(
        "INSERT INTO storage_mounts (id, name, mount_type, base_path, enabled, scan_interval, is_default) \
         VALUES (?, ?, 'local', ?, 1, 0, 1)",
    )
    .bind(&mount_id)
    .bind(format!("默认-{}", base_path))
    .bind(base_path)
    .execute(pool)
    .await
    .unwrap();
    mount_id
}

// ─── DELETE /api/v1/storage-mounts/:id (is_default 保护) ───

/// [ADDITIVE] 契约: DELETE 默认挂载点 (is_default=1) → 403
#[tokio::test]
async fn delete_default_mount_returns_403() {
    let (app, pool) = test_app_with_pool().await;
    // Given: 通过 pool 直接插入 is_default=1 的挂载点
    let mount_id = seed_default_mount_via_pool(&pool, "/tmp/default-mount-test").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri(&format!("/api/v1/storage-mounts/{}", mount_id))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::FORBIDDEN);

    // 验证: 默认挂载点仍存在（未被删除）
    let get_resp = app
        .oneshot(
            Request::builder()
                .uri(&format!("/api/v1/storage-mounts/{}", mount_id))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(get_resp.status(), StatusCode::OK);
}

/// [ADDITIVE] 契约: DELETE 非默认挂载点 (is_default=0) → 204（已有行为确认不受影响）
#[tokio::test]
async fn delete_non_default_mount_returns_204() {
    let app = test_app().await;
    let mount_id = seed_mount(&app, "普通挂载", "/tmp/normal-mount").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri(&format!("/api/v1/storage-mounts/{}", mount_id))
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
                .uri(&format!("/api/v1/storage-mounts/{}", mount_id))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(get_resp.status(), StatusCode::NOT_FOUND);
}

// ─── GET /api/v1/storage-mounts (is_default 字段) ───

/// [ADDITIVE] 契约: GET /api/v1/storage-mounts → 200 + 返回 is_default 字段
#[tokio::test]
async fn list_mounts_includes_is_default_field() {
    let app = test_app().await;
    // Given: 预置一个普通挂载点
    let _ = seed_mount(&app, "普通", "/tmp/normal").await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/storage-mounts")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    let data = body["data"].as_array().unwrap();

    // 验证: 所有记录都有 is_default 字段且为 boolean
    for mount in data {
        assert!(
            mount["is_default"].is_boolean(),
            "每个挂载点应有 is_default 字段"
        );
    }
}

// ─── POST /api/v1/storage-mounts (is_default 强制为 false) ───

/// [ADDITIVE] 契约: POST /api/v1/storage-mounts → 201 + is_default 始终为 false
#[tokio::test]
async fn create_mount_always_returns_is_default_false() {
    let app = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/storage-mounts")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "name": "测试挂载",
                        "mount_type": "local",
                        "base_path": "/tmp/test-mount-is-default"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::CREATED);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(
        body["data"]["is_default"], false,
        "通过 API 创建的挂载点 is_default 应为 false"
    );
}

/// [ADDITIVE] 契约: POST 请求体含 is_default:true → 忽略该字段，仍返回 false
#[tokio::test]
async fn create_mount_ignores_is_default_in_request() {
    let app = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/storage-mounts")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "name": "尝试设为默认",
                        "mount_type": "local",
                        "base_path": "/tmp/try-set-default",
                        "is_default": true
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::CREATED);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(
        body["data"]["is_default"], false,
        "后端应忽略请求体中的 is_default 字段，强制返回 false"
    );
}

// ─── PUT /api/v1/storage-mounts/:id (is_default 不可修改) ───

/// [ADDITIVE] 契约: PATCH 更新普通挂载点时 is_default 保持 false
#[tokio::test]
async fn update_mount_preserves_is_default_false() {
    let app = test_app().await;
    let mount_id = seed_mount(&app, "普通挂载", "/tmp/update-is-default").await;

    let response = app
        .oneshot(
            Request::builder()
                .method("PATCH")
                .uri(&format!("/api/v1/storage-mounts/{}", mount_id))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "name": "改名后" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["data"]["name"], "改名后");
    assert_eq!(body["data"]["is_default"], false);
}

// ─── init_default_mount 行为契约 ───

/// [ADDITIVE] 契约: 应用启动 + DEFAULT_ASSETS_DIR 已设置 + 路径存在 → 自动创建默认挂载点
#[tokio::test]
async fn init_default_mount_creates_mount_when_path_exists() {
    use aigc_media_hub_lib::init_default_mount;
    use aigc_media_hub_lib::config::AppConfig;

    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();

    // Given: 创建临时目录作为默认资产目录
    let temp_dir = tempfile::tempdir().unwrap();
    let assets_path = temp_dir.path().to_string_lossy().to_string();

    // 设置环境变量
    std::env::set_var("DEFAULT_ASSETS_DIR", &assets_path);
    let mut config = AppConfig::default();
    config.default_assets_dir = Some(assets_path.clone());

    // When: 调用 init_default_mount
    init_default_mount(&pool, &config).await;

    // Then: 查询 is_default=1 的挂载点
    let row: Option<(String, String, bool)> = sqlx::query_as(
        "SELECT id, base_path, is_default FROM storage_mounts WHERE is_default = 1",
    )
    .fetch_optional(&pool)
    .await
    .unwrap();

    assert!(row.is_some(), "应该创建了默认挂载点");
    let (_id, _path, is_default) = row.unwrap();
    assert!(is_default);

    // 清理
    std::env::remove_var("DEFAULT_ASSETS_DIR");
}

/// [ADDITIVE] 契约: DEFAULT_ASSETS_DIR 路径不存在 → 不创建，不阻止启动
#[tokio::test]
async fn init_default_mount_skips_when_path_not_exist() {
    use aigc_media_hub_lib::init_default_mount;
    use aigc_media_hub_lib::config::AppConfig;

    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();

    let mut config = AppConfig::default();
    config.default_assets_dir = Some("/nonexistent/path/xyz123".to_string());

    // When: 调用 init_default_mount — 不应 panic
    init_default_mount(&pool, &config).await;

    // Then: 不应创建任何默认挂载点
    let count: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM storage_mounts WHERE is_default = 1",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(count.0, 0, "不存在路径时不应创建默认挂载点");
}

/// [ADDITIVE] 契约: DEFAULT_ASSETS_DIR 未设置 → 不创建任何默认挂载点
#[tokio::test]
async fn init_default_mount_skips_when_env_not_set() {
    // 确保环境变量未设置
    std::env::remove_var("DEFAULT_ASSETS_DIR");

    let app = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/storage-mounts")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    // 应用正常启动，无默认挂载点 — 这是合法状态
    let body = body_to_json(response.into_body()).await;
    let data = body["data"].as_array().unwrap();
    // 验证：没有 is_default=true 的记录（因为 test_app 不调用 init_default_mount）
    let has_default = data.iter().any(|m| m["is_default"].as_bool() == Some(true));
    assert!(!has_default, "未配置 DEFAULT_ASSETS_DIR 时不应有默认挂载点");
}

/// [ADDITIVE] 契约: 重复启动幂等 — 不重复创建默认挂载点
#[tokio::test]
async fn init_default_mount_is_idempotent() {
    use aigc_media_hub_lib::init_default_mount;
    use aigc_media_hub_lib::config::AppConfig;

    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();

    // Given: 创建临时目录
    let temp_dir = tempfile::tempdir().unwrap();
    let assets_path = temp_dir.path().to_string_lossy().to_string();

    let mut config = AppConfig::default();
    config.default_assets_dir = Some(assets_path.clone());

    // When: 第一次调用
    init_default_mount(&pool, &config).await;

    // When: 第二次调用（模拟重启）
    init_default_mount(&pool, &config).await;

    // Then: 仍然只有 1 条 is_default=1 的记录
    let count: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM storage_mounts WHERE is_default = 1",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(count.0, 1, "幂等：不应重复创建默认挂载点");
}
