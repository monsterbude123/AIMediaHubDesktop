// ── T23-F: hash 下载的模型命名策略 (见名知意) ──
//
// 用户痛点: hash 下载完成后,
//   file_name=E7451A49.safetensors        ← 用 hash 当文件名
//   model_type=checkpoint                  ← 默认 (Civitai 实际返回 LORA)
//   base_model=unknown                     ← 默认 (Civitai 实际返回 Anima)
//
// 期望:
//   file_name=sagging-anima-v4.1.safetensors
//   model_type=lora
//   base_model=anima
//   file_path=data/models/lora/anima/sagging-anima-v4.1.safetensors
//
// 根因 (3 个命名问题):
//   1. handle_hash 没提取 Civitai files[0].name, 用 URL 末尾当文件名
//      (Civitai downloadUrl 是 /api/download/models/{id}, 末尾是数字 ID,
//       旧代码 fallback 后又用 hash 当 filename — 错误根)
//   2. handle_hash 没提取 Civitai model.type, handle_url 默认 "checkpoint"
//   3. handle_hash 没提取 Civitai baseModel, handle_url 默认 "unknown"
//
// 修复:
//   handle_hash 提取 Civitai response 中的 files[0].name / model.type / baseModel,
//   作为新参数 (civitai_file_name / civitai_model_type / civitai_base_model) 传给 handle_url.
//   handle_url 优先用 civitai metadata, fallback 到原逻辑 (infer_model_type + "unknown").
//
// 优先级:
//   final_filename: target_path > civitai_file_name > URL 末尾
//   model_type:     civitai_model_type (lowercase + 在 VALID_MODEL_TYPES 内) > infer_model_type(filename)
//                   (Civitai 返回的不在支持列表 → fallback "checkpoint" + warn)
//   base_model:     civitai_base_model (lowercase + whitespace→_) > "unknown"
//
// ponytail: 复用 handle_url 下载流程, 仅扩展 metadata 透传 | 触发条件: 永远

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
// Test utilities (与 model_download_handler_hash_test.rs 同构, 测试文件独立 crate)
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

async fn enqueue_url_task(
    svc: &Arc<TaskService>,
    url: String,
    target_path: Option<String>,
) -> String {
    let params = json!({
        "mode": "url",
        "url": url,
        "target_path": target_path,
        "expected_blake3": "",
        "expected_sha256": ""
    })
    .to_string();
    svc.insert_task(Capability::ModelDownload, params, None, None)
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
            panic!("task {task_id} did not reach terminal in {timeout_ms}ms");
        }
        tokio::time::sleep(Duration::from_millis(30)).await;
    }
}

/// 启动 mock civitai API server (只处理 /api/v1/model-versions/by-hash/{hash})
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

/// 启动 mock file server (只处理 /file/{name})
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
// T23-F-1: hash 模式优先用 Civitai files[0].name 当文件名
//   场景: URL 末尾是 "different.safetensors", Civitai 返回 files[0].name="my-model-v1.safetensors"
//   期望: file_path 以 "my-model-v1.safetensors" 结尾 (不是 "different.safetensors", 不是 hash)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23f_hash_uses_civitai_filename() {
    let bytes = make_test_bytes(32 * 1024); // 32KB
    let expected_blake3 = blake3::hash(&bytes).to_hex().to_string();
    let fake_hash = expected_blake3.clone();

    // file server 路径用 "different.safetensors" (URL 末尾), 但 Civitai 返回 name="my-model-v1.safetensors"
    let (file_base, _file_log, file_tx) = spawn_file_server(bytes.clone()).await;

    let version_json = json!({
        "id": 111111,
        "modelId": 222222,
        "name": "TestVersion v1.0",
        "files": [{
            "name": "my-model-v1.safetensors",
            "url": format!("{file_base}/file/different.safetensors"),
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
        None,
        None, // 不传 target_path
    )
    .await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal(&ctx.pool, &task_id, 15000).await;
    let _ = civitai_tx.send(());
    let _ = file_tx.send(());

    assert_eq!(
        res["status"], "completed",
        "hash download should complete: {res}"
    );

    let file_path = res["result"]["file_path"].as_str().expect("file_path");
    let file_name = std::path::Path::new(file_path)
        .file_name()
        .map(|f| f.to_string_lossy().to_string())
        .expect("file_name");

    assert_eq!(
        file_name, "my-model-v1.safetensors",
        "file_name should be Civitai files[0].name, not URL tail / hash. got: {file_name}"
    );
    assert!(
        !file_name.starts_with(&fake_hash[..8]),
        "file_name should NOT start with hash prefix, got: {file_name}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T23-F-2: hash 模式优先用 Civitai model.type 当 model_type
//   场景: filename 不含 "lora" 关键字 (infer_model_type 会返回 "checkpoint"),
//         但 Civitai 返回 model.type="LORA"
//   期望: file_path 含 "/lora/" 目录 (不是 "/checkpoint/")
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23f_hash_uses_civitai_model_type() {
    let bytes = make_test_bytes(32 * 1024);
    let expected_blake3 = blake3::hash(&bytes).to_hex().to_string();
    let fake_hash = expected_blake3.clone();

    let (file_base, _file_log, file_tx) = spawn_file_server(bytes.clone()).await;

    // 故意让 filename 不含 "lora" 关键字 → infer_model_type 会返回 "checkpoint"
    // 但 Civitai 返回 model.type="LORA" → 应优先用 civitai 的
    let version_json = json!({
        "id": 333333,
        "modelId": 444444,
        "name": "NoKeywordInName v1.0",
        "baseModel": "SD 1.5",
        "model": {
            "name": "Some Model",
            "type": "LORA"
        },
        "files": [{
            "name": "no-keyword.safetensors",
            "url": format!("{file_base}/file/no-keyword.safetensors"),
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
        "hash download should complete: {res}"
    );

    let file_path = res["result"]["file_path"].as_str().expect("file_path");
    let model_type = res["result"]["model_type"].as_str().expect("model_type");

    assert_eq!(
        model_type, "lora",
        "model_type should be 'lora' (from Civitai, lowercase), got: {model_type}"
    );
    assert!(
        file_path.replace('\\', "/").contains("/lora/"),
        "file_path should contain '/lora/' directory, got: {file_path}"
    );
    assert!(
        !file_path.replace('\\', "/").contains("/checkpoint/"),
        "file_path should NOT contain '/checkpoint/' directory, got: {file_path}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T23-F-3: hash 模式优先用 Civitai baseModel 当 base_model
//   场景: Civitai 返回 baseModel="Anima"
//   期望: file_path 含 "/anima/" 目录 (不是 "/unknown/")
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23f_hash_uses_civitai_base_model() {
    let bytes = make_test_bytes(32 * 1024);
    let expected_blake3 = blake3::hash(&bytes).to_hex().to_string();
    let fake_hash = expected_blake3.clone();

    let (file_base, _file_log, file_tx) = spawn_file_server(bytes.clone()).await;

    let version_json = json!({
        "id": 555555,
        "modelId": 666666,
        "name": "AnimaModel v4.1",
        "baseModel": "Anima",
        "model": {
            "name": "Some Model",
            "type": "LORA"
        },
        "files": [{
            "name": "sagging-anima-v4.1.safetensors",
            "url": format!("{file_base}/file/sagging-anima-v4.1.safetensors"),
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
        "hash download should complete: {res}"
    );

    let file_path = res["result"]["file_path"].as_str().expect("file_path");
    let model_family = res["result"]["model_family"].as_str().expect("model_family");

    assert_eq!(
        model_family, "anima",
        "model_family (base_model) should be 'anima' (from Civitai baseModel, lowercase), got: {model_family}"
    );
    let normalized = file_path.replace('\\', "/");
    assert!(
        normalized.contains("/anima/"),
        "file_path should contain '/anima/' directory, got: {file_path}"
    );
    assert!(
        !normalized.contains("/unknown/"),
        "file_path should NOT contain '/unknown/' directory, got: {file_path}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T23-F-4: URL 模式 (无 Civitai metadata) 保持原行为 (fallback)
//   场景: 直接 URL 下载, 不传 civitai_* 字段
//   期望: model_type = infer_model_type(filename), base_model = "unknown"
//         file_path = <root>/<infer_model_type>/unknown/<filename>
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23f_url_mode_without_civitai_metadata_fallback() {
    let bytes = make_test_bytes(16 * 1024);

    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{addr}");
    let bytes_arc = Arc::new(bytes.clone());
    let (srv_tx, srv_rx) = tokio::sync::oneshot::channel::<()>();
    let app = Router::new().route(
        "/file/{filename}",
        get({
            let b = bytes_arc.clone();
            move |_path: axum::extract::Path<String>| {
                let b = b.clone();
                async move { (StatusCode::OK, b.to_vec()) }
            }
        }),
    );
    let server = axum::serve(listener, app);
    let _runner = tokio::spawn(async move {
        let _ = server
            .with_graceful_shutdown(async move {
                let _ = srv_rx.await;
            })
            .await;
    });

    let ctx = make_test_context().await;
    // filename 不含 lora/vae 等关键字 → infer_model_type 返回 "checkpoint"
    let url = format!("{base}/file/plain-model.safetensors");
    let task_id = enqueue_url_task(&ctx.state.task_service, url, None).await;

    let sch = ctx.state.scheduler.clone();
    let _runner2 = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal(&ctx.pool, &task_id, 15000).await;
    let _ = srv_tx.send(());

    assert_eq!(
        res["status"], "completed",
        "URL download should complete: {res}"
    );

    let file_path = res["result"]["file_path"].as_str().expect("file_path");
    let model_type = res["result"]["model_type"].as_str().expect("model_type");
    let model_family = res["result"]["model_family"].as_str().expect("model_family");

    assert_eq!(
        model_type, "checkpoint",
        "URL mode without civitai metadata should fallback to infer_model_type='checkpoint', got: {model_type}"
    );
    assert_eq!(
        model_family, "unknown",
        "URL mode without civitai metadata should fallback to base_model='unknown', got: {model_family}"
    );
    let normalized = file_path.replace('\\', "/");
    assert!(
        normalized.contains("/checkpoint/unknown/plain-model.safetensors"),
        "file_path should be <root>/checkpoint/unknown/plain-model.safetensors, got: {file_path}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T23-F-5: 用户显式 target_path 优先级最高 (覆盖 Civitai file.name)
//   场景: Civitai 返回 files[0].name="civitai-name.safetensors",
//         用户显式传 target_path="/whatever/user-chosen.safetensors"
//   期望: file_path 以 "user-chosen.safetensors" 结尾 (用户优先级最高)
//         model_type / base_model 仍用 Civitai metadata (target_path 只覆盖 filename)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23f_user_target_path_overrides_civitai() {
    let bytes = make_test_bytes(32 * 1024);
    let expected_blake3 = blake3::hash(&bytes).to_hex().to_string();
    let fake_hash = expected_blake3.clone();

    let (file_base, _file_log, file_tx) = spawn_file_server(bytes.clone()).await;

    let version_json = json!({
        "id": 777777,
        "modelId": 888888,
        "name": "UserOverride v1.0",
        "baseModel": "Anima",
        "model": {
            "name": "Some Model",
            "type": "LORA"
        },
        "files": [{
            "name": "civitai-name.safetensors",
            "url": format!("{file_base}/file/civitai-name.safetensors"),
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
        None,
        Some("/whatever/user-chosen.safetensors".to_string()),
    )
    .await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal(&ctx.pool, &task_id, 15000).await;
    let _ = civitai_tx.send(());
    let _ = file_tx.send(());

    assert_eq!(
        res["status"], "completed",
        "hash download with user target_path should complete: {res}"
    );

    let file_path = res["result"]["file_path"].as_str().expect("file_path");
    let file_name = std::path::Path::new(file_path)
        .file_name()
        .map(|f| f.to_string_lossy().to_string())
        .expect("file_name");

    assert_eq!(
        file_name, "user-chosen.safetensors",
        "user target_path filename should override Civitai name, got: {file_name}"
    );
    assert_ne!(
        file_name, "civitai-name.safetensors",
        "Civitai name should NOT be used when user target_path provided"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T23-F-6: base_model sanitize (空格/点号/大小写)
//   场景: Civitai 返回 baseModel="SDXL 1.0"
//   期望: file_path 含 sanitized 形式 (无空格、无大写、点号→下划线)
//         e.g. "/sdxl_1_0/" 或类似 sanitized 形式
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t23f_base_model_sanitize() {
    let bytes = make_test_bytes(32 * 1024);
    let expected_blake3 = blake3::hash(&bytes).to_hex().to_string();
    let fake_hash = expected_blake3.clone();

    let (file_base, _file_log, file_tx) = spawn_file_server(bytes.clone()).await;

    // baseModel 含空格 + 点号 + 大写
    let version_json = json!({
        "id": 999999,
        "modelId": 101010,
        "name": "SanitizeTest v1.0",
        "baseModel": "SDXL 1.0",
        "model": {
            "name": "Some Model",
            "type": "Checkpoint"
        },
        "files": [{
            "name": "sdxl-test.safetensors",
            "url": format!("{file_base}/file/sdxl-test.safetensors"),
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
        "hash download should complete: {res}"
    );

    let file_path = res["result"]["file_path"].as_str().expect("file_path");
    let model_family = res["result"]["model_family"].as_str().expect("model_family");

    // model_family 应为 sanitized 形式: 无空格、无大写
    assert!(
        !model_family.contains(' '),
        "model_family should not contain spaces, got: {model_family}"
    );
    assert!(
        !model_family.chars().any(|c| c.is_uppercase()),
        "model_family should not contain uppercase, got: {model_family}"
    );
    assert!(
        model_family.starts_with("sdxl"),
        "model_family should start with 'sdxl', got: {model_family}"
    );

    // file_path 应含 sanitized base_model 目录
    let normalized = file_path.replace('\\', "/");
    assert!(
        !normalized.contains("SDXL 1.0"),
        "file_path should not contain raw 'SDXL 1.0', got: {file_path}"
    );
    assert!(
        normalized.contains("/sdxl"),
        "file_path should contain '/sdxl' (sanitized), got: {file_path}"
    );
}
