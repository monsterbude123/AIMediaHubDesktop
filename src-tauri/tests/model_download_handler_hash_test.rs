// ── T23-E: handle_hash 真实 Civitai 反查 + 委托 handle_url ──
//
// 用户痛点: blake3 hash 提交下载, handler 是桩, 永远返回
//           "hash lookup not supported in phase 2", 任务必失败.
//
// 修复:
//   handle_hash 替换桩为:
//     1) 本地命中 (DB 已有此 hash) → 直接 completed (保持原行为)
//     2) 本地未命中 → GET {civitai_base_url}/api/v1/model-versions/by-hash/{hash}
//        - 200 → 解析 JSON 取 files[0].url → 委托 handle_url 下载
//        - 404 → hash 不存在
//        - 网络错误 / 非 JSON → 失败
//   civitai_base_url 从 params 读 (默认 https://civitai.com),
//   测试时可传 mock URL (生产可指向镜像).
//   api_key 从 params 读 (可选), 拼到 download URL ?token=xxx.
//
// ponytail: 复用 handle_url 下载流程, 不重写 stream_download | 触发条件: 永远

use aigc_media_hub_lib::config::{AppConfig, ModelsConfig};
use aigc_media_hub_lib::modules::models::workers::model_download_handler::ModelDownloadHandler;
use aigc_media_hub_lib::modules::task_queue::domain::capability::Capability;
use aigc_media_hub_lib::modules::task_queue::services::retry::RetryConfig;
use aigc_media_hub_lib::modules::task_queue::services::scheduler::Scheduler;
use aigc_media_hub_lib::modules::task_queue::services::sse_broadcaster::SseBroadcaster;
use aigc_media_hub_lib::modules::task_queue::services::task_service::TaskService;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

use axum::{
    body::Body,
    http::{Request, StatusCode},
    response::IntoResponse,
    routing::get,
    Router,
};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tempfile::TempDir;
use tokio::net::TcpListener;

// ═══════════════════════════════════════════════════════════════════
// Test utilities
// ═══════════════════════════════════════════════════════════════════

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

struct TestContext {
    pool: SqlitePool,
    state: AppState,
    /// TempDir 必须保留在 TestContext 中以保证测试期间不被删除 (字段本身不读)
    #[allow(dead_code)]
    root: TempDir,
}

async fn make_test_context() -> TestContext {
    let pool = make_pool().await;
    let root = tempfile::tempdir().expect("tempdir");
    let mut config = AppConfig::default();
    config.models = ModelsConfig {
        root_path: root.path().to_path_buf(),
        max_concurrent_downloads: 2,
    };
    let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
    let sse_broadcaster = Arc::new(SseBroadcaster::new(1024));
    let task_service = Arc::new(
        TaskService::new(pool.clone()).with_sse_broadcaster(sse_broadcaster.clone()),
    );
    let scheduler = Arc::new(Scheduler::new(
        pool.clone(),
        task_service.clone(),
        sse_broadcaster.clone(),
        Duration::from_millis(50),
        RetryConfig::default(),
    ));
    let state = AppState::new(
        pool.clone(),
        config,
        Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            SqlitePool::connect("sqlite::memory:").await.unwrap(),
        ))),
        scan_event_tx,
        create_shared_buffer(),
        create_shared_broadcaster(),
        task_service.clone(),
        scheduler.clone(),
        sse_broadcaster.clone(),
    );
    let handler = Arc::new(ModelDownloadHandler::new(
        state.pool.clone(),
        Arc::new(state.config.models.clone()),
        state.sse_broadcaster.clone(),
    ));
    scheduler.register_handler(handler).await;
    TestContext {
        pool,
        state,
        root,
    }
}

fn make_test_bytes(size: usize) -> Vec<u8> {
    let mut bytes = vec![0u8; size];
    for (i, b) in bytes.iter_mut().enumerate() {
        *b = (i % 251) as u8;
    }
    bytes
}

async fn enqueue_hash_task(
    svc: &Arc<TaskService>,
    hash: String,
    algorithm: String,
    civitai_base_url: String,
    api_key: Option<String>,
    target_path: Option<String>,
) -> String {
    let mut params = json!({
        "mode": "hash",
        "hash": hash,
        "algorithm": algorithm,
        "civitai_base_url": civitai_base_url,
        "target_path": target_path,
    });
    if let Some(k) = api_key {
        params["civitai_api_key"] = json!(k);
    }
    svc.insert_task(Capability::ModelDownload, params.to_string(), None, None)
        .await
        .expect("insert")
}

async fn wait_for_terminal(pool: &SqlitePool, task_id: &str, timeout_ms: u64) -> Value {
    let deadline = std::time::Instant::now() + Duration::from_millis(timeout_ms);
    loop {
        let row: Option<(String, Option<String>, Option<String>, i64)> = sqlx::query_as(
            "SELECT status, error, result_json, retry_count FROM aigc_tasks WHERE id = ?",
        )
        .bind(task_id)
        .fetch_optional(pool)
        .await
        .unwrap();
        if let Some((status, error, result_json, retry_count)) = row {
            if status == "completed" || status == "failed" {
                let result = result_json
                    .as_deref()
                    .and_then(|s| serde_json::from_str::<Value>(s).ok());
                return json!({
                    "status": status,
                    "error": error,
                    "result": result,
                    "retry_count": retry_count
                });
            }
        }
        if std::time::Instant::now() >= deadline {
            // dump final state for debugging
            let row: Option<(String, Option<String>, Option<String>, i64, Option<String>)> =
                sqlx::query_as(
                    "SELECT status, error, result_json, retry_count, next_retry_at \
                     FROM aigc_tasks WHERE id = ?",
                )
                .bind(task_id)
                .fetch_optional(pool)
                .await
                .unwrap();
            panic!(
                "task {task_id} did not reach terminal in {timeout_ms}ms, final state: {row:?}"
            );
        }
        tokio::time::sleep(Duration::from_millis(30)).await;
    }
}

/// 等待 task 终态且 retry 用尽 (status='failed' 且 retry_count >= max_retries)
async fn wait_for_terminal_exhausted(pool: &SqlitePool, task_id: &str, timeout_ms: u64) -> Value {
    let deadline = std::time::Instant::now() + Duration::from_millis(timeout_ms);
    loop {
        let row: Option<(String, Option<String>, Option<String>, i64, i64)> = sqlx::query_as(
            "SELECT status, error, result_json, retry_count, max_retries \
             FROM aigc_tasks WHERE id = ?",
        )
        .bind(task_id)
        .fetch_optional(pool)
        .await
        .unwrap();
        if let Some((status, error, result_json, retry_count, max_retries)) = row {
            if status == "failed" && retry_count >= max_retries {
                let result = result_json
                    .as_deref()
                    .and_then(|s| serde_json::from_str::<Value>(s).ok());
                return json!({
                    "status": status,
                    "error": error,
                    "result": result,
                    "retry_count": retry_count,
                    "max_retries": max_retries
                });
            }
            if status == "completed" {
                let result = result_json
                    .as_deref()
                    .and_then(|s| serde_json::from_str::<Value>(s).ok());
                return json!({
                    "status": status,
                    "error": error,
                    "result": result,
                    "retry_count": retry_count
                });
            }
        }
        if std::time::Instant::now() >= deadline {
            let row: Option<(String, i64, i64, Option<String>)> = sqlx::query_as(
                "SELECT status, retry_count, max_retries, next_retry_at \
                 FROM aigc_tasks WHERE id = ?",
            )
            .bind(task_id)
            .fetch_optional(pool)
            .await
            .unwrap();
            panic!(
                "task {task_id} did not exhaust in {timeout_ms}ms, last: {row:?}"
            );
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
}

/// 启动一个独立的 mock civitai API server (只处理 /api/v1/model-versions/by-hash/{hash}).
/// 返回 (base_url, shutdown_tx).
async fn spawn_civitai_api(
    hash_to_respond: String,
    status_code: StatusCode,
    body_json: Option<Value>,
) -> (String, tokio::sync::oneshot::Sender<()>) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{addr}");
    let (tx, rx) = tokio::sync::oneshot::channel::<()>();

    let hash_clone = hash_to_respond.clone();
    let body_clone = body_json.clone();

    let app = Router::new().route(
        "/api/v1/model-versions/by-hash/{hash}",
        get(move |path: axum::extract::Path<String>| {
            let hash_target = hash_clone.clone();
            let body = body_clone.clone();
            async move {
                let h = path.0;
                if h != hash_target {
                    return (StatusCode::NOT_FOUND, "hash mismatch in mock").into_response();
                }
                if status_code == StatusCode::NOT_FOUND {
                    return (StatusCode::NOT_FOUND, "not found").into_response();
                }
                if let Some(v) = body {
                    return (
                        StatusCode::OK,
                        [(axum::http::header::CONTENT_TYPE, "application/json")],
                        v.to_string(),
                    )
                        .into_response();
                }
                // 非 JSON 响应
                (
                    StatusCode::OK,
                    [(axum::http::header::CONTENT_TYPE, "text/plain")],
                    "not-json-body".to_string(),
                )
                    .into_response()
            }
        }),
    );
    let server = axum::serve(listener, app);
    tokio::spawn(async move {
        let _ = server
            .with_graceful_shutdown(async move {
                let _ = rx.await;
            })
            .await;
    });

    (base, tx)
}

/// 启动一个独立的 mock file server (只处理 /file/{name}).
/// 返回 (base_url, file_query_log, shutdown_tx).
async fn spawn_file_server(
    file_bytes: Vec<u8>,
) -> (String, Arc<Mutex<Vec<String>>>, tokio::sync::oneshot::Sender<()>) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{addr}");
    let file_log = Arc::new(Mutex::new(Vec::<String>::new()));
    let (tx, rx) = tokio::sync::oneshot::channel::<()>();

    let file_bytes = Arc::new(file_bytes);
    let file_log_clone = file_log.clone();

    let app = Router::new().route(
        "/file/{name}",
        get(move |req: Request<Body>| {
            let b = file_bytes.clone();
            let log = file_log_clone.clone();
            async move {
                let q = req.uri().query().unwrap_or("").to_string();
                log.lock().unwrap().push(q);
                (StatusCode::OK, b.to_vec()).into_response()
            }
        }),
    );
    let server = axum::serve(listener, app);
    tokio::spawn(async move {
        let _ = server
            .with_graceful_shutdown(async move {
                let _ = rx.await;
            })
            .await;
    });

    (base, file_log, tx)
}

// ═══════════════════════════════════════════════════════════════════
// T23-E-1: hash 404 → 返回 "hash not found on Civitai"
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23e_hash_lookup_404_returns_error() {
    let ctx = make_test_context().await;
    let fake_hash = "e".repeat(64);

    // mock civitai 对所有 hash 都返回 404
    let (civitai_base, srv_tx) =
        spawn_civitai_api(fake_hash.clone(), StatusCode::NOT_FOUND, None).await;

    let task_id = enqueue_hash_task(
        &ctx.state.task_service,
        fake_hash.clone(),
        "blake3".to_string(),
        civitai_base,
        None,
        None,
    )
    .await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal_exhausted(&ctx.pool, &task_id, 30000).await;
    let _ = srv_tx.send(());
    assert_eq!(
        res["status"], "failed",
        "404 lookup should fail task: {res}"
    );
    let err = res["error"].as_str().unwrap_or_default();
    assert!(
        err.contains("hash not found on Civitai") && err.contains("404"),
        "error should mention 'hash not found on Civitai (404)', got: {err}"
    );
    // 关键: 错误消息不再是 "hash lookup not supported in phase 2"
    assert!(
        !err.contains("hash lookup not supported in phase 2"),
        "error should NOT contain old stub message, got: {err}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T23-E-2: hash lookup 成功 → 委托 handle_url 下载完成
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23e_hash_lookup_success_delegates_to_url() {
    let bytes = make_test_bytes(64 * 1024); // 64KB
    let expected_blake3 = blake3::hash(&bytes).to_hex().to_string();
    let fake_hash = expected_blake3.clone();

    // 独立的 file server, 知道 base 后即可拼 downloadUrl
    let (file_base, file_log, file_tx) = spawn_file_server(bytes.clone()).await;

    let version_json = json!({
        "id": 123456,
        "modelId": 789,
        "name": "TestModel v1.0",
        "files": [{
            "name": "test_model.safetensors",
            "url": format!("{file_base}/file/test_model.safetensors"),
            "sizeKB": 64.0
        }]
    });
    let (civitai_base, civitai_tx) =
        spawn_civitai_api(fake_hash.clone(), StatusCode::OK, Some(version_json)).await;

    let ctx = make_test_context().await;
    let task_id = enqueue_hash_task(
        &ctx.state.task_service,
        fake_hash.clone(),
        "blake3".to_string(),
        civitai_base,
        None,
        None,
    )
    .await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal(&ctx.pool, &task_id, 15000).await;
    let _ = civitai_tx.send(());
    let _ = file_tx.send(());

    assert_eq!(
        res["status"], "completed",
        "hash lookup success should delegate to URL download and complete: {res}"
    );

    let result = &res["result"];
    let model_id = result["model_id"].as_i64().expect("model_id");
    let file_path = result["file_path"].as_str().expect("file_path");
    let got_blake3 = result["blake3_hash"].as_str().expect("blake3");

    assert!(model_id > 0, "model_id should be > 0");
    assert!(
        std::path::Path::new(file_path).exists(),
        "file should exist: {file_path}"
    );
    assert_eq!(
        got_blake3, expected_blake3,
        "downloaded file blake3 should match hash used for lookup"
    );

    // 验证 file endpoint 被调用过 (至少一次)
    let log_snap = file_log.lock().unwrap().clone();
    assert!(
        !log_snap.is_empty(),
        "file server should have been called by handle_url"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T23-E-3: hash lookup 网络错误 → "Civitai hash lookup HTTP failed"
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23e_hash_lookup_network_error() {
    let ctx = make_test_context().await;
    let fake_hash = "f".repeat(64);

    // 用一个无 listener 的端口 (bind 后立刻关闭) → 连接被拒绝
    // 端口 1 是保留端口,连接必失败
    let civitai_base = "http://127.0.0.1:1".to_string();

    let task_id = enqueue_hash_task(
        &ctx.state.task_service,
        fake_hash.clone(),
        "blake3".to_string(),
        civitai_base,
        None,
        None,
    )
    .await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal_exhausted(&ctx.pool, &task_id, 30000).await;

    assert_eq!(
        res["status"], "failed",
        "network error should fail task: {res}"
    );
    let err = res["error"].as_str().unwrap_or_default();
    assert!(
        err.contains("Civitai hash lookup HTTP failed"),
        "error should mention 'Civitai hash lookup HTTP failed', got: {err}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T23-E-4: hash lookup 返回非 JSON → "parse Civitai version JSON failed"
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23e_hash_lookup_invalid_json() {
    let ctx = make_test_context().await;
    let fake_hash = "a".repeat(64);

    // mock civitai 返回 200 + 非 JSON body (body_json=None 触发该路径)
    let (civitai_base, srv_tx) =
        spawn_civitai_api(fake_hash.clone(), StatusCode::OK, None).await;

    let task_id = enqueue_hash_task(
        &ctx.state.task_service,
        fake_hash.clone(),
        "blake3".to_string(),
        civitai_base,
        None,
        None,
    )
    .await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal_exhausted(&ctx.pool, &task_id, 30000).await;
    let _ = srv_tx.send(());

    assert_eq!(
        res["status"], "failed",
        "invalid JSON should fail task: {res}"
    );
    let err = res["error"].as_str().unwrap_or_default();
    assert!(
        err.contains("parse Civitai version JSON failed"),
        "error should mention 'parse Civitai version JSON failed', got: {err}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T23-E-5: 带 civitai_api_key → download URL 应拼 ?token=xxx
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23e_hash_lookup_with_token() {
    let bytes = make_test_bytes(32 * 1024); // 32KB
    let expected_blake3 = blake3::hash(&bytes).to_hex().to_string();
    let fake_hash = expected_blake3.clone();

    let (file_base, file_log, file_tx) = spawn_file_server(bytes.clone()).await;

    let version_json = json!({
        "id": 999,
        "modelId": 1,
        "name": "TokenTest v1.0",
        "files": [{
            "name": "token_test.safetensors",
            "url": format!("{file_base}/file/token_test.safetensors"),
            "sizeKB": 32.0
        }]
    });
    let (civitai_base, civitai_tx) =
        spawn_civitai_api(fake_hash.clone(), StatusCode::OK, Some(version_json)).await;

    let ctx = make_test_context().await;
    let task_id = enqueue_hash_task(
        &ctx.state.task_service,
        fake_hash.clone(),
        "blake3".to_string(),
        civitai_base,
        Some("test-token-xyz-123".to_string()),
        None,
    )
    .await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal(&ctx.pool, &task_id, 15000).await;
    let _ = civitai_tx.send(());
    let _ = file_tx.send(());

    assert_eq!(
        res["status"], "completed",
        "task with token should complete: {res}"
    );

    // 验证 file server 收到 ?token=test-token-xyz-123 query
    let log_snap = file_log.lock().unwrap().clone();
    assert!(
        !log_snap.is_empty(),
        "file server should have been called"
    );
    let any_with_token = log_snap
        .iter()
        .any(|q| q.contains("token=test-token-xyz-123"));
    assert!(
        any_with_token,
        "download URL should include ?token=test-token-xyz-123, queries: {log_snap:?}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T23-E-6: hash 大小写不敏感 (Civitai 返回大写, blake3::Hasher 输出小写)
//   真实场景: 用户从 Civitai 网页复制大写 blake3 hash 提交下载,
//   handler 下载完成后, expected(大写) != got(小写), 旧实现会误报 907003.
//   修复: 用 eq_ignore_ascii_case 比较.
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23e_hash_case_insensitive_blake3_match() {
    let bytes = make_test_bytes(32 * 1024); // 32KB
    let lowercase_blake3 = blake3::hash(&bytes).to_hex().to_string();
    // 模拟 Civitai 网页返回的大写 hash (用户复制粘贴的)
    let uppercase_hash = lowercase_blake3.to_uppercase();

    let (file_base, _file_log, file_tx) = spawn_file_server(bytes.clone()).await;
    let version_json = json!({
        "id": 999888,
        "modelId": 777,
        "name": "CaseInsensitiveTest v2.0",
        "files": [{
            "name": "case_test.safetensors",
            "url": format!("{file_base}/file/case_test.safetensors"),
            "sizeKB": 32.0
        }]
    });
    let (civitai_base, civitai_tx) =
        spawn_civitai_api(uppercase_hash.clone(), StatusCode::OK, Some(version_json)).await;

    let ctx = make_test_context().await;
    // 用户提交大写 hash
    let task_id = enqueue_hash_task(
        &ctx.state.task_service,
        uppercase_hash.clone(),
        "blake3".to_string(),
        civitai_base,
        None,
        None,
    )
    .await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal(&ctx.pool, &task_id, 15000).await;
    let _ = civitai_tx.send(());
    let _ = file_tx.send(());

    assert_eq!(
        res["status"], "completed",
        "uppercase blake3 hash should match lowercase computed hash (case-insensitive): {res}"
    );

    // 验证 result 里的 blake3 是小写 (来自 hasher), 但 expected 是大写 — 都应通过
    let result = &res["result"];
    let got_blake3 = result["blake3_hash"].as_str().expect("blake3");
    assert_eq!(
        got_blake3, lowercase_blake3,
        "result blake3 should be lowercase (from hasher)"
    );
}

