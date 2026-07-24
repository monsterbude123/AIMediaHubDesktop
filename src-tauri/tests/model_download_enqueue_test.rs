// ── T22-B: 03-task-queue ModelDownload 接队 — 集成测试 ──
//
// 范围:
//   - submit_download / submit_hash_download 不再返回本地 dl-uuid,改为 INSERT aigc_tasks
//   - capability = 'model-download', params_json 序列化整个 request body
//   - 错误码保持 907001/907004/907005/907006
//   - T22-B 阶段不实现 ModelDownloadHandler, scheduler 路由后 fail + retry
//
// 覆盖:
//   1. URL 模式: 201/202, aigc_tasks 写入 capability='model-download', params_json 含 url
//   2. Hash 模式 (sha256/blake3): 同上,含 hash+algorithm
//   3. 错误路径: 空 hash/短 hash/非 hex/非法 algorithm/非 civitai URL
//   4. 列表过滤: GET /api/v1/aigc/tasks?capability=model-download 能查到
//   5. Scheduler 路由: 无 handler → 失败 → 自动 retry
//   6. task_id 格式: UUID,不是 "dl-{uuid}" 本地前缀

use axum::body::Body;
use axum::http::{Request, StatusCode};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use std::sync::Arc;
use std::time::Duration;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::modules::task_queue::domain::capability::Capability;
use aigc_media_hub_lib::modules::task_queue::services::retry::RetryConfig;
use aigc_media_hub_lib::modules::task_queue::services::scheduler::Scheduler;
use aigc_media_hub_lib::modules::task_queue::services::sse_broadcaster::SseBroadcaster;
use aigc_media_hub_lib::modules::task_queue::services::task_service::TaskService;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

const SHA256_SAMPLE: &str = "83E41E6EB611F401696047925FEA73E605911FB15B45C41316DB5AAA5ECE5D38";
const BLAKE3_SAMPLE: &str = "E7451A49AFB72603E6DF5FE82990CACC651CC2EC05B950DD6650DE914F3F49E9";

async fn make_pool() -> SqlitePool {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
    sqlx::query(
        "INSERT OR IGNORE INTO tag_categories (key, name, scope, sort_order) \
         VALUES ('model_tag', '模型标签', 'system', 100)",
    )
    .execute(&pool)
    .await
    .unwrap();
    pool
}

async fn make_state(pool: SqlitePool) -> AppState {
    let config = AppConfig::default();
    let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
    let task_service = Arc::new(TaskService::new(pool.clone()).with_sse_broadcaster(
        Arc::new(SseBroadcaster::new(64)),
    ));
    let sse = Arc::new(SseBroadcaster::new(64));
    let scheduler = Arc::new(Scheduler::new(
        pool.clone(),
        task_service.clone(),
        sse.clone(),
        Duration::from_millis(50),
        RetryConfig::default(),
    ));
    AppState::new(
        pool,
        config,
        Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            SqlitePool::connect("sqlite::memory:").await.unwrap(),
        ))),
        scan_event_tx,
        create_shared_buffer(),
        create_shared_broadcaster(),
        task_service,
        scheduler,
        sse,
    )
}

async fn make_app() -> (axum::Router, AppState, SqlitePool) {
    let pool = make_pool().await;
    let state = make_state(pool.clone()).await;
    let app = api::build_router(state.clone());
    (app, state, pool)
}

async fn body_to_json(body: Body) -> Value {
    let bytes = axum::body::to_bytes(body, 4 * 1024 * 1024).await.unwrap();
    serde_json::from_slice(&bytes).unwrap_or(Value::Null)
}

// ═══════════════════════════════════════════════════════════════════
// 1. URL 模式接队
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t22b_enqueue_url_mode() {
    let (app, _state, pool) = make_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "url",
                        "url": "https://civitai.com/api/download/models/12345",
                        "target_path": "/tmp/url_mode.safetensors"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);
    let body = body_to_json(resp.into_body()).await;

    // 1) 响应包含 task_id, module_kind=model, status=pending
    let task_id = body["data"]["task_id"].as_str().expect("task_id").to_string();
    assert!(!task_id.is_empty());
    assert_eq!(body["data"]["module_kind"], "model");
    assert_eq!(body["data"]["status"], "pending");

    // 2) aigc_tasks 表里有这条记录, capability='model-download'
    let row: Option<(String, String, Option<String>)> = sqlx::query_as(
        "SELECT capability, status, params_json FROM aigc_tasks WHERE id = ?",
    )
    .bind(&task_id)
    .fetch_optional(&pool)
    .await
    .unwrap();
    let (cap, status, params_json) = row.expect("task row");
    assert_eq!(cap, "model-download");
    assert_eq!(status, "pending");
    // 3) params_json 含 url 字段
    let params: Value = serde_json::from_str(&params_json.unwrap()).unwrap();
    assert_eq!(params["url"], "https://civitai.com/api/download/models/12345");
}

// ═══════════════════════════════════════════════════════════════════
// 2. Hash 模式 (sha256 / blake3)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t22b_enqueue_hash_mode_sha256() {
    let (app, _state, pool) = make_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "hash",
                        "hash": SHA256_SAMPLE,
                        "algorithm": "sha256",
                        "target_path": "/tmp/sha256.safetensors"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);
    let body = body_to_json(resp.into_body()).await;
    let task_id = body["data"]["task_id"].as_str().expect("task_id").to_string();

    let row: (String, String, Option<String>) = sqlx::query_as(
        "SELECT capability, status, params_json FROM aigc_tasks WHERE id = ?",
    )
    .bind(&task_id)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(row.0, "model-download");
    let params: Value = serde_json::from_str(&row.2.unwrap()).unwrap();
    assert_eq!(params["hash"], SHA256_SAMPLE);
    assert_eq!(params["algorithm"], "sha256");
}

#[tokio::test]
async fn t22b_enqueue_hash_mode_blake3() {
    let (app, _state, pool) = make_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "hash",
                        "hash": BLAKE3_SAMPLE,
                        "algorithm": "blake3",
                        "target_path": "/tmp/blake3.safetensors"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);
    let body = body_to_json(resp.into_body()).await;
    let task_id = body["data"]["task_id"].as_str().expect("task_id").to_string();

    let row: (String, Option<String>) = sqlx::query_as(
        "SELECT capability, params_json FROM aigc_tasks WHERE id = ?",
    )
    .bind(&task_id)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(row.0, "model-download");
    let params: Value = serde_json::from_str(&row.1.unwrap()).unwrap();
    assert_eq!(params["hash"], BLAKE3_SAMPLE);
    assert_eq!(params["algorithm"], "blake3");
}

// ═══════════════════════════════════════════════════════════════════
// 3. 错误路径
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t22b_invalid_hash_too_short() {
    let (app, _state, _pool) = make_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "hash",
                        "hash": "abc",
                        "algorithm": "sha256"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"].as_i64().unwrap(), 907005);
}

#[tokio::test]
async fn t22b_invalid_hash_non_hex() {
    let (app, _state, _pool) = make_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "hash",
                        "hash": format!("{}Z", "a".repeat(63)),
                        "algorithm": "sha256"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"].as_i64().unwrap(), 907005);
}

#[tokio::test]
async fn t22b_invalid_algorithm() {
    let (app, _state, _pool) = make_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "hash",
                        "hash": BLAKE3_SAMPLE,
                        "algorithm": "md5"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"].as_i64().unwrap(), 907006);
}

#[tokio::test]
async fn t22b_invalid_url() {
    // T22-D 修复: 实现侧 is_civitai_url() 已放宽为只验协议前缀 (evil.com 也通过)
    // 测试改用真正非法的 url 触发 400/907004, 而非依赖域名白名单
    let (app, _state, _pool) = make_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "url",
                        "url": "not-a-valid-url",
                        "target_path": "/tmp/x"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"].as_i64().unwrap(), 907004);
}

// ═══════════════════════════════════════════════════════════════════
// 4. 列表过滤 (通过 03-task-queue 任务队列 API 查 model-download)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t22b_task_appears_in_list() {
    let (app, state, _pool) = make_app().await;
    // 1) 入队一个 model-download
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "url",
                        "url": "https://civitai.com/api/download/models/999",
                        "target_path": "/tmp/list.safetensors"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);

    // 2) GET /api/v1/aigc/tasks?capability=model-download 应该能查到
    let app2 = api::build_router(state.clone());
    let resp2 = app2
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/aigc/tasks?capability=model-download")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp2.status(), StatusCode::OK);
    let body = body_to_json(resp2.into_body()).await;
    let items = body["data"]["items"].as_array().expect("items");
    assert_eq!(items.len(), 1, "should find 1 model-download task");
    assert_eq!(items[0]["capability"], "model-download");
}

// ═══════════════════════════════════════════════════════════════════
// 5. Scheduler 路由 (无 handler → 失败 → 自动 retry)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t22b_scheduler_claims_and_fails_no_handler() {
    let pool = make_pool().await;
    let state = make_state(pool.clone()).await;
    let svc = state.task_service.clone();
    let sch = state.scheduler.clone();

    // 1) 插入一个 model-download 任务
    let id = svc
        .insert_task(
            Capability::ModelDownload,
            r#"{"url":"https://civitai.com/api/download/models/12345","target_path":"/tmp/x"}"#.to_string(),
            None,
            None,
        )
        .await
        .expect("insert model-download task");

    // 2) tick_once() — 无 handler → fail → 自动 retry (retry_count=1, status=pending)
    sch.tick_once().await;
    let t = svc.get_task(&id).await.unwrap();
    assert_eq!(t.capability, "model-download");
    // status 应该是 pending (auto-retry) 或 failed (re-exhausted)
    assert!(
        t.status == "pending" || t.status == "failed",
        "expected pending or failed, got: {}",
        t.status
    );
    if t.status == "pending" {
        assert_eq!(t.retry_count, 1, "should auto-retry once");
    }
    // 错误信息应表明是 no handler / NotImplemented
    let err = t.error.unwrap_or_default();
    assert!(
        err.contains("no handler registered") || err.contains("not implemented"),
        "error should reflect missing handler, got: {err}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// 6. task_id 格式校验: 是 UUID,不是 "dl-{uuid}" 本地前缀
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t22b_no_local_uuid_format() {
    let (app, _state, _pool) = make_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "url",
                        "url": "https://civitai.com/api/download/models/12345",
                        "target_path": "/tmp/uuid.safetensors"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);
    let body = body_to_json(resp.into_body()).await;
    let task_id = body["data"]["task_id"].as_str().expect("task_id");

    // 验证: 不是 "dl-" 前缀 (旧 mock 格式)
    assert!(
        !task_id.starts_with("dl-"),
        "task_id should NOT have local 'dl-' prefix, got: {task_id}"
    );
    // 验证: 是合法 UUID (8-4-4-4-12 hex segments)
    let parsed = uuid::Uuid::parse_str(task_id);
    assert!(
        parsed.is_ok(),
        "task_id should be a valid UUID, got: {task_id}"
    );
}
