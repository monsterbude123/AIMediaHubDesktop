// ── T22-C: ModelDownloadHandler — 集成测试 (RED) ──
//
// 范围: 真实下载 + 路径规则 <root>/<model_type>/<base_model>/<filename>
//       + 流式 hash 校验 (blake3 + sha256)
//       + 原子 rename (.tmp → target_path)
//       + INSERT models + SSE 进度 + 并发 Semaphore + retry 失败路径
//
// 错误码 (T22-C 新增 / 复用):
//   907003 - blake3 mismatch (复用)
//   907010 - sha256 mismatch (新)
//   907011 - invalid model_type (新)
//   907012 - file write failed (新)
//   907013 - file rename failed (新)
//
// ponytail: 真实下载 (无 mock-first) | 触发条件: 不允许替换为 mock

use axum::{
    body::Body,
    http::{Request, StatusCode},
    routing::get,
    Router,
};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use std::sync::Arc;
use std::time::Duration;
use tempfile::TempDir;
use tokio::net::TcpListener;
use tower::ServiceExt;

use aigc_media_hub_lib::config::{AppConfig, ModelsConfig};
use aigc_media_hub_lib::modules::models::workers::model_download_handler::ModelDownloadHandler;
use aigc_media_hub_lib::modules::models::workers::path;
use aigc_media_hub_lib::modules::task_queue::domain::capability::Capability;
use aigc_media_hub_lib::modules::task_queue::services::retry::RetryConfig;
use aigc_media_hub_lib::modules::task_queue::services::scheduler::Scheduler;
use aigc_media_hub_lib::modules::task_queue::services::sse_broadcaster::SseBroadcaster;
use aigc_media_hub_lib::modules::task_queue::services::task_service::TaskService;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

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
    app: axum::Router,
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
    // 注册 ModelDownloadHandler
    let handler = Arc::new(ModelDownloadHandler::new(
        state.pool.clone(),
        Arc::new(state.config.models.clone()),
        state.sse_broadcaster.clone(),
    ));
    scheduler.register_handler(handler).await;
    let app = aigc_media_hub_lib::api::build_router(state.clone());
    TestContext {
        pool,
        state,
        app,
        root,
    }
}

async fn body_to_json(body: Body) -> Value {
    let bytes = axum::body::to_bytes(body, 4 * 1024 * 1024).await.unwrap();
    serde_json::from_slice(&bytes).unwrap_or(Value::Null)
}

fn make_test_bytes(size: usize) -> Vec<u8> {
    let mut bytes = vec![0u8; size];
    for (i, b) in bytes.iter_mut().enumerate() {
        *b = (i % 251) as u8;
    }
    bytes
}

async fn enqueue_url_task(
    _pool: &SqlitePool,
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

async fn enqueue_hash_task(
    _pool: &SqlitePool,
    svc: &Arc<TaskService>,
    hash: String,
    algorithm: String,
) -> String {
    let params = json!({
        "mode": "hash",
        "hash": hash,
        "algorithm": algorithm,
        "target_path": null,
        // T23-E: 默认指向不可达端口,避免测试依赖真实网络 (Civitai 反查会失败)
        "civitai_base_url": "http://127.0.0.1:1"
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

async fn wait_for_terminal_exhausted(
    pool: &SqlitePool,
    task_id: &str,
    timeout_ms: u64,
) -> Value {
    let deadline = std::time::Instant::now() + Duration::from_millis(timeout_ms);
    loop {
        let row: Option<(String, Option<String>, Option<String>, i64, i64, Option<String>)> =
            sqlx::query_as(
                "SELECT status, error, result_json, retry_count, max_retries, next_retry_at \
                 FROM aigc_tasks WHERE id = ?",
            )
            .bind(task_id)
            .fetch_optional(pool)
            .await
            .unwrap();
        if let Some((status, error, result_json, retry_count, max_retries, next_retry_at)) = row {
            if status == "failed" {
                let exhausted = retry_count >= max_retries;
                let now_now = chrono::Utc::now();
                let next_in_past = next_retry_at
                    .as_deref()
                    .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
                    .map(|t| t < now_now)
                    .unwrap_or(false);
                if exhausted || next_in_past {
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
            }
        }
        if std::time::Instant::now() >= deadline {
            let row: Option<(String, i64)> = sqlx::query_as(
                "SELECT status, retry_count FROM aigc_tasks WHERE id = ?",
            )
            .bind(task_id)
            .fetch_optional(pool)
            .await
            .unwrap();
            panic!("task {task_id} did not exhaust in {timeout_ms}ms, last: {row:?}");
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
}

// ═══════════════════════════════════════════════════════════════════
// T22-C-01: 路径生成 (pure unit tests for path::generate_target_path)
// ═══════════════════════════════════════════════════════════════════

#[test]
fn t22c_01_generate_target_path_basic() {
    let root = std::path::Path::new("D:/AIGC/models");
    let p = path::generate_target_path(root, "lora", "sdxl", "foo.safetensors").unwrap();
    assert_eq!(
        p,
        std::path::PathBuf::from("D:/AIGC/models/lora/sdxl/foo.safetensors")
    );
}

#[test]
fn t22c_01_generate_target_path_sanitize_illegal_chars() {
    let root = std::path::Path::new("/data/models");
    let p = path::generate_target_path(root, "lora", "sdxl", "foo/bar:baz.safetensors").unwrap();
    assert_eq!(
        p,
        std::path::PathBuf::from("/data/models/lora/sdxl/foo_bar_baz.safetensors")
    );
}

#[test]
fn t22c_01_generate_target_path_lowercase_base_model() {
    let root = std::path::Path::new("/data/models");
    let p = path::generate_target_path(root, "checkpoint", "SDXL", "model.ckpt").unwrap();
    assert_eq!(
        p,
        std::path::PathBuf::from("/data/models/checkpoint/sdxl/model.ckpt")
    );
}

#[test]
fn t22c_01_generate_target_path_base_model_dots_to_underscore() {
    let root = std::path::Path::new("/data/models");
    let p = path::generate_target_path(root, "lora", "Flux.1.Dev", "lora.safetensors").unwrap();
    assert_eq!(
        p,
        std::path::PathBuf::from("/data/models/lora/flux_1_dev/lora.safetensors")
    );
}

#[test]
fn t22c_01_generate_target_path_invalid_model_type() {
    let root = std::path::Path::new("/data/models");
    let err = path::generate_target_path(root, "not_a_type", "sdxl", "x.safetensors").unwrap_err();
    assert!(err.contains("907011"), "expected 907011, got: {err}");
}

#[test]
fn t22c_01_generate_target_path_all_model_types() {
    let root = std::path::Path::new("/data/models");
    for mt in &[
        "checkpoint",
        "lora",
        "vae",
        "tts",
        "llm",
        "embedding",
        "upscaler",
        "controlnet",
        "ipadapter",
    ] {
        let p = path::generate_target_path(root, mt, "sdxl", "x.safetensors").expect(mt);
        assert_eq!(
            p,
            std::path::PathBuf::from(format!("/data/models/{mt}/sdxl/x.safetensors"))
        );
    }
}

// ═══════════════════════════════════════════════════════════════════
// T22-C-02: 真实下载 + 路径规则 + hash 校验 (happy path)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t22c_02_real_download_url_happy_path() {
    let bytes = make_test_bytes(1024 * 1024); // 1MB
    let expected_blake3 = blake3::hash(&bytes).to_hex().to_string();
    let expected_sha256 = {
        use sha2::{Digest, Sha256};
        let mut h = Sha256::new();
        h.update(&bytes);
        format!("{:x}", h.finalize())
    };

    // 启动 test server: 路由 /file/{filename} → 返回 bytes
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{}", addr);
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
    let runner = tokio::spawn(async move {
        let _ = server
            .with_graceful_shutdown(async move {
                let _ = srv_rx.await;
            })
            .await;
    });

    let ctx = make_test_context().await;
    let url = format!("{base}/file/test.safetensors");
    let task_id = enqueue_url_task(&ctx.pool, &ctx.state.task_service, url, None).await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal(&ctx.pool, &task_id, 15000).await;
    let _ = srv_tx.send(());
    let _ = runner.await;

    assert_eq!(res["status"], "completed", "task should complete: {res}");
    let result = &res["result"];
    let model_id = result["model_id"].as_i64().expect("model_id");
    let file_path = result["file_path"].as_str().expect("file_path");
    let got_blake3 = result["blake3_hash"].as_str().expect("blake3");
    let got_sha256 = result["sha256_hash"].as_str().expect("sha256");

    // 1) 文件存在 + 内容匹配
    assert!(
        std::path::Path::new(file_path).exists(),
        "file should exist: {file_path}"
    );
    let got_bytes = std::fs::read(file_path).expect("read");
    assert_eq!(got_bytes, bytes, "downloaded bytes mismatch");

    // 2) hash 正确
    assert_eq!(got_blake3, expected_blake3, "blake3 mismatch");
    assert_eq!(got_sha256, expected_sha256, "sha256 mismatch");

    // 3) 路径规则: <root>/<model_type>/<base_model>/<filename>
    //    filename 应保持为 test.safetensors (sanitize 不会改合法字符)
    let file_name = std::path::Path::new(file_path)
        .file_name()
        .unwrap()
        .to_string_lossy()
        .to_string();
    assert_eq!(file_name, "test.safetensors");

    // 4) models 表里有这条
    let row: Option<(i64, String, String, String, String, String, String)> = sqlx::query_as(
        "SELECT id, file_path, blake3_hash, sha256_hash, source, lifecycle_state, hash_algorithm FROM models WHERE id = ?",
    )
    .bind(model_id)
    .fetch_optional(&ctx.pool)
    .await
    .unwrap();
    let (id, db_path, db_blake3, db_sha256, db_source, db_lifecycle, db_algo) =
        row.expect("model row");
    assert_eq!(id, model_id);
    assert_eq!(db_path, file_path);
    assert_eq!(db_blake3, expected_blake3);
    assert_eq!(db_sha256, expected_sha256);
    assert_eq!(
        db_source, "civitai_download",
        "source should be civitai_download"
    );
    assert_eq!(db_lifecycle, "scanned", "lifecycle_state should be scanned");
    assert_eq!(db_algo, "blake3", "hash_algorithm should be blake3");
}

// ═══════════════════════════════════════════════════════════════════
// T22-C-03: 失败 hash 校验 (故意写错 expected_blake3)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t22c_03_hash_mismatch_fails() {
    let bytes = make_test_bytes(64 * 1024);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{}", addr);
    let bytes_arc = Arc::new(bytes);
    let (srv_tx, srv_rx) = tokio::sync::oneshot::channel::<()>();
    let app = Router::new().route(
        "/file/{filename}",
        get({
            let b = bytes_arc.clone();
            move |_p: axum::extract::Path<String>| {
                let b = b.clone();
                async move { (StatusCode::OK, b.to_vec()) }
            }
        }),
    );
    let server = axum::serve(listener, app);
    let runner = tokio::spawn(async move {
        let _ = server
            .with_graceful_shutdown(async move {
                let _ = srv_rx.await;
            })
            .await;
    });

    let ctx = make_test_context().await;
    let url = format!("{base}/file/bad.safetensors");
    let bad_blake3 = "0".repeat(64);
    let params = json!({
        "mode": "url",
        "url": url,
        "target_path": null,
        "expected_blake3": bad_blake3,
        "expected_sha256": ""
    })
    .to_string();
    let task_id = ctx
        .state
        .task_service
        .insert_task(Capability::ModelDownload, params, None, None)
        .await
        .expect("insert");

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal_exhausted(&ctx.pool, &task_id, 20000).await;
    let _ = srv_tx.send(());
    let _ = runner.await;

    assert_eq!(
        res["status"], "failed",
        "expected failed after retries: {res}"
    );
    let err = res["error"].as_str().unwrap_or_default();
    assert!(
        err.contains("907003") || err.contains("blake3"),
        "error should reflect blake3 mismatch, got: {err}"
    );

    let retry_count = res["retry_count"].as_i64().unwrap_or(0);
    assert!(
        retry_count >= 1,
        "should have retried at least once, got: {retry_count}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T22-C-04: 原子写入 — 模拟中途失败, target_path 不应存在
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t22c_04_atomic_rename_keeps_tmp_on_failure() {
    // 启动一个 raw TCP server, 只发 1KB 然后 close
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let url = format!("http://{addr}/partial.safetensors");
    let stop = Arc::new(tokio::sync::Notify::new());
    let stop_clone = stop.clone();
    let server = tokio::spawn(async move {
        loop {
            tokio::select! {
                _ = stop_clone.notified() => break,
                accept = listener.accept() => {
                    if let Ok((mut socket, _)) = accept {
                        use tokio::io::{AsyncReadExt, AsyncWriteExt};
                        let mut buf = [0u8; 4096];
                        let _ = socket.read(&mut buf).await;
                        let chunk: Vec<u8> = (0..1024u32).map(|i| (i % 251) as u8).collect();
                        let resp = "HTTP/1.1 200 OK\r\nContent-Length: 1048576\r\nContent-Type: application/octet-stream\r\n\r\n";
                        let _ = socket.write_all(resp.as_bytes()).await;
                        let _ = socket.write_all(&chunk).await;
                        drop(socket);
                    }
                }
            }
        }
    });

    let ctx = make_test_context().await;
    let params = json!({
        "mode": "url",
        "url": url,
        "target_path": null,
        "expected_blake3": "",
        "expected_sha256": ""
    })
    .to_string();
    let task_id = ctx
        .state
        .task_service
        .insert_task(Capability::ModelDownload, params, None, None)
        .await
        .unwrap();

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal_exhausted(&ctx.pool, &task_id, 15000).await;
    stop.notify_one();
    let _ = server.await;

    // target_path 应不存在 (rename 未执行)
    let target_path = ctx
        .root
        .path()
        .join("checkpoint")
        .join("unknown")
        .join("partial.safetensors");
    assert!(
        !target_path.exists(),
        "target_path should NOT exist on failed download: {target_path:?}"
    );

    let err = res["error"].as_str().unwrap_or_default();
    let status = res["status"].as_str().unwrap_or_default();
    assert!(status == "failed" || status == "pending", "got: {status}");
    if status == "failed" {
        assert!(!err.is_empty(), "error should not be empty");
    }
}

// ═══════════════════════════════════════════════════════════════════
// T22-C-05: Hash 模式 - 本地命中 (DB 已有此 hash)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t22c_05_hash_mode_local_hit() {
    let ctx = make_test_context().await;

    // 预先 INSERT 一条 blake3=abc...
    let known_hash = "a".repeat(64);
    sqlx::query(
        "INSERT INTO models (name, file_path, file_size, blake3_hash, hash_algorithm, source, storage, lifecycle_state, hash_computed_at, created_at, updated_at) \
         VALUES (?, ?, ?, ?, 'blake3', 'local_scan', 'hot', 'scanned', datetime('now'), datetime('now'), datetime('now'))",
    )
    .bind("pre-existing.safetensors")
    .bind("/data/pre-existing.safetensors")
    .bind(1024_i64)
    .bind(&known_hash)
    .execute(&ctx.pool)
    .await
    .unwrap();

    let task_id = enqueue_hash_task(
        &ctx.pool,
        &ctx.state.task_service,
        known_hash.clone(),
        "blake3".to_string(),
    )
    .await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal(&ctx.pool, &task_id, 5000).await;
    assert_eq!(
        res["status"], "completed",
        "local hit should complete: {res}"
    );
    let result = &res["result"];
    assert!(
        result["model_id"].as_i64().unwrap() > 0,
        "should return model_id"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T22-C-06: Hash 模式 - 本地未命中 → Civitai 反查失败 → status=failed
// (T23-E: 桩已替换为真实 Civitai 反查,失败路径从 "not supported" 变为 "HTTP failed")
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t22c_06_hash_mode_local_miss_fails() {
    let ctx = make_test_context().await;
    let hash = "b".repeat(64);
    let task_id = enqueue_hash_task(
        &ctx.pool,
        &ctx.state.task_service,
        hash,
        "blake3".to_string(),
    )
    .await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal_exhausted(&ctx.pool, &task_id, 30000).await;
    assert_eq!(
        res["status"], "failed",
        "local miss should fail: {res}"
    );
    let err = res["error"].as_str().unwrap_or_default();
    assert!(
        err.contains("Civitai hash lookup HTTP failed"),
        "error should mention 'Civitai hash lookup HTTP failed', got: {err}"
    );
    let retry_count = res["retry_count"].as_i64().unwrap_or(0);
    assert_eq!(
        retry_count, 3,
        "should exhaust retries (got: {retry_count})"
    );
}

// ═══════════════════════════════════════════════════════════════════
// T22-C-07: SSE 进度推送
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t22c_07_sse_progress_events() {
    let bytes = make_test_bytes(256 * 1024);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{}", addr);
    let bytes_arc = Arc::new(bytes);
    let (srv_tx, srv_rx) = tokio::sync::oneshot::channel::<()>();
    let app = Router::new().route(
        "/file/{filename}",
        get({
            let b = bytes_arc.clone();
            move |_p: axum::extract::Path<String>| {
                let b = b.clone();
                async move { (StatusCode::OK, b.to_vec()) }
            }
        }),
    );
    let server = axum::serve(listener, app);
    let runner = tokio::spawn(async move {
        let _ = server
            .with_graceful_shutdown(async move {
                let _ = srv_rx.await;
            })
            .await;
    });

    let ctx = make_test_context().await;
    let url = format!("{base}/file/sse.safetensors");
    let task_id = enqueue_url_task(&ctx.pool, &ctx.state.task_service, url, None).await;

    // 订阅 SSE
    let mut rx = ctx.state.sse_broadcaster.subscribe(&task_id).await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let mut got_progress = false;
    let mut got_completed = false;
    let deadline = std::time::Instant::now() + Duration::from_millis(10000);
    while std::time::Instant::now() < deadline {
        match tokio::time::timeout(Duration::from_millis(300), rx.recv()).await {
            Ok(Ok(evt)) => match evt.kind.as_str() {
                "progress" => {
                    got_progress = true;
                }
                "completed" => {
                    got_completed = true;
                    break;
                }
                _ => {}
            },
            _ => continue,
        }
    }
    let _ = srv_tx.send(());
    let _ = runner.await;

    assert!(got_progress, "should receive at least one progress event");
    assert!(got_completed, "should receive completed event");
}

// ═══════════════════════════════════════════════════════════════════
// T22-C-08: INSERT models 字段完整性
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t22c_08_insert_models_fields_complete() {
    let bytes = make_test_bytes(128 * 1024);
    let expected_blake3 = blake3::hash(&bytes).to_hex().to_string();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{}", addr);
    let bytes_arc = Arc::new(bytes.clone());
    let (srv_tx, srv_rx) = tokio::sync::oneshot::channel::<()>();
    let app = Router::new().route(
        "/file/{filename}",
        get({
            let b = bytes_arc.clone();
            move |_p: axum::extract::Path<String>| {
                let b = b.clone();
                async move { (StatusCode::OK, b.to_vec()) }
            }
        }),
    );
    let server = axum::serve(listener, app);
    let runner = tokio::spawn(async move {
        let _ = server
            .with_graceful_shutdown(async move {
                let _ = srv_rx.await;
            })
            .await;
    });

    let ctx = make_test_context().await;
    let url = format!("{base}/file/full.safetensors");
    let task_id = enqueue_url_task(&ctx.pool, &ctx.state.task_service, url, None).await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal(&ctx.pool, &task_id, 10000).await;
    let _ = srv_tx.send(());
    let _ = runner.await;
    assert_eq!(res["status"], "completed", "task should complete: {res}");

    let result = &res["result"];
    let model_id = result["model_id"].as_i64().expect("model_id");

    // 验证 models 表字段
    let row: (
        String,
        String,
        i64,
        String,
        String,
        String,
        String,
        String,
        String,
        String,
        String,
        String,
    ) = sqlx::query_as(
        "SELECT name, file_path, file_size, blake3_hash, sha256_hash, hash_algorithm, model_type, model_family, framework, source, storage, lifecycle_state FROM models WHERE id = ?",
    )
    .bind(model_id)
    .fetch_one(&ctx.pool)
    .await
    .unwrap();

    let (name, file_path, file_size, blake3, sha256, hash_algo, model_type, model_family, framework, source, storage, lifecycle) = row;

    assert!(!name.is_empty(), "name should not be empty");
    assert!(
        file_path.contains("full.safetensors"),
        "file_path should contain filename"
    );
    assert_eq!(file_size, 128 * 1024, "file_size should be 128KB");
    assert_eq!(blake3, expected_blake3, "blake3 should match");
    assert_eq!(sha256.len(), 64, "sha256 should be 64 hex chars");
    assert_eq!(hash_algo, "blake3", "hash_algorithm should be 'blake3'");
    assert!(
        [
            "checkpoint",
            "lora",
            "vae",
            "tts",
            "llm",
            "embedding",
            "upscaler",
            "controlnet",
            "ipadapter"
        ]
        .contains(&model_type.as_str()),
        "model_type should be valid: {model_type}"
    );
    assert!(!model_family.is_empty(), "model_family should not be empty");
    assert!(
        [
            "safetensors", "ckpt", "pickletensor", "pt", "gguf", "bin", "onnx", "other"
        ]
        .contains(&framework.as_str()),
        "framework should be valid: {framework}"
    );
    assert_eq!(
        source, "civitai_download",
        "source should be civitai_download"
    );
    assert_eq!(storage, "hot", "storage should be hot");
    assert_eq!(lifecycle, "scanned", "lifecycle_state should be scanned");
}

// ═══════════════════════════════════════════════════════════════════
// T22-C-09: 并发限制
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn t22c_09_concurrency_limit() {
    use std::sync::atomic::{AtomicUsize, Ordering};
    static COUNTER: AtomicUsize = AtomicUsize::new(0);
    let peak = Arc::new(AtomicUsize::new(0));

    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{}", addr);
    let stop = Arc::new(tokio::sync::Notify::new());
    let stop_clone = stop.clone();
    let peak_clone = peak.clone();
    let server = tokio::spawn(async move {
        loop {
            tokio::select! {
                _ = stop_clone.notified() => break,
                accept = listener.accept() => {
                    if let Ok((mut socket, _)) = accept {
                        use tokio::io::{AsyncReadExt, AsyncWriteExt};
                        let peak = peak_clone.clone();
                        tokio::spawn(async move {
                            let mut buf = [0u8; 4096];
                            let _ = socket.read(&mut buf).await;
                            // 10240 bytes 内容, 100 chunks × 100 bytes + 1 tail 240 bytes
                            // ponytail: 10240 / 100 = 102.4 不能整除, 用 tail 补齐
                            let resp = "HTTP/1.1 200 OK\r\nContent-Length: 10240\r\nContent-Type: application/octet-stream\r\n\r\n";
                            let _ = socket.write_all(resp.as_bytes()).await;
                            let cur = COUNTER.fetch_add(1, Ordering::SeqCst) + 1;
                            let prev = peak.fetch_max(cur, Ordering::SeqCst);
                            let _ = prev;
                            for i in 0..100u32 {
                                let chunk = vec![(i % 251) as u8; 100];
                                let _ = socket.write_all(&chunk).await;
                                tokio::time::sleep(Duration::from_millis(2)).await;
                            }
                            // tail: 10240 - 100*100 = 240 bytes (无 sleep,不计入并发时间)
                            let tail = vec![(100u32 % 251) as u8; 240];
                            let _ = socket.write_all(&tail).await;
                            COUNTER.fetch_sub(1, Ordering::SeqCst);
                        });
                    }
                }
            }
        }
    });

    let ctx = make_test_context().await;
    // 提交 5 个并发任务
    let mut task_ids = Vec::new();
    for i in 0..5 {
        let url = format!("{base}/file/conc_{i}.bin");
        let params = json!({
            "mode": "url",
            "url": url,
            "target_path": null,
            "expected_blake3": "",
            "expected_sha256": ""
        })
        .to_string();
        let id = ctx
            .state
            .task_service
            .insert_task(Capability::ModelDownload, params, None, None)
            .await
            .unwrap();
        task_ids.push(id);
    }

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    // 等所有任务完成
    let deadline = std::time::Instant::now() + Duration::from_millis(10000);
    loop {
        let placeholders = vec!["?"; 5].join(",");
        let sql = format!(
            "SELECT status FROM aigc_tasks WHERE id IN ({placeholders}) AND status NOT IN ('completed','failed')"
        );
        let mut query = sqlx::query_as::<_, (String,)>(&sql);
        for id in &task_ids {
            query = query.bind(id);
        }
        let done = query.fetch_all(&ctx.pool).await.unwrap();
        if done.is_empty() {
            break;
        }
        if std::time::Instant::now() >= deadline {
            panic!("5 tasks did not complete in 10s, pending: {done:?}");
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    stop.notify_one();
    let _ = server.await;

    let p = peak.load(Ordering::SeqCst);
    // T22-D 修复后, scheduler tick_once_inner 改为 join_all 并发派发,
    // Semaphore (max=2) 真正生效, peak 应稳定 = 2
    assert!(p >= 1, "should have at least 1 concurrent: {p}");
    assert!(
        p == 2,
        "修复后 peak 应 == max=2, got: {p} (如为 1, 说明 scheduler 仍是串行)"
    );
    for id in &task_ids {
        let row: (String,) = sqlx::query_as("SELECT status FROM aigc_tasks WHERE id = ?")
            .bind(id)
            .fetch_one(&ctx.pool)
            .await
            .unwrap();
        assert_eq!(row.0, "completed", "task {id} should complete");
    }
}

// ═══════════════════════════════════════════════════════════════════
// T22-C-10: 失败重试 (404 → 重试 3 次后 status=failed)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t22c_10_retry_on_404() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{addr}/404");
    let (srv_tx, srv_rx) = tokio::sync::oneshot::channel::<()>();
    let app = Router::new().route(
        "/404",
        get(|| async { (StatusCode::NOT_FOUND, "nope") }),
    );
    let server = axum::serve(listener, app);
    let runner = tokio::spawn(async move {
        let _ = server
            .with_graceful_shutdown(async move {
                let _ = srv_rx.await;
            })
            .await;
    });

    let ctx = make_test_context().await;
    let task_id = enqueue_url_task(&ctx.pool, &ctx.state.task_service, base, None).await;

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal_exhausted(&ctx.pool, &task_id, 15000).await;
    drop(srv_tx);
    let _ = runner.await;

    let retry_count = res["retry_count"].as_i64().unwrap_or(0);
    assert!(retry_count >= 1, "should retry at least once: {res}");
    assert_eq!(
        res["status"], "failed",
        "should fail after retries: {res}"
    );
    let err = res["error"].as_str().unwrap_or_default();
    assert!(!err.is_empty(), "error should not be empty");
}

// ═══════════════════════════════════════════════════════════════════
// Extra: 通过 API 提交任务 → scheduler 处理 → 真实下载 (T22-C 端到端)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn t22c_e2e_api_submit_then_download() {
    let bytes = make_test_bytes(64 * 1024);
    let expected_blake3 = blake3::hash(&bytes).to_hex().to_string();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{}", addr);
    let bytes_arc = Arc::new(bytes);
    let (srv_tx, srv_rx) = tokio::sync::oneshot::channel::<()>();
    let app = Router::new().route(
        "/file/{filename}",
        get({
            let b = bytes_arc.clone();
            move |_p: axum::extract::Path<String>| {
                let b = b.clone();
                async move { (StatusCode::OK, b.to_vec()) }
            }
        }),
    );
    let server = axum::serve(listener, app);
    let runner = tokio::spawn(async move {
        let _ = server
            .with_graceful_shutdown(async move {
                let _ = srv_rx.await;
            })
            .await;
    });

    let ctx = make_test_context().await;

    // 通过 HTTP API 入队
    let url = format!("{base}/file/e2e.safetensors");
    let resp = ctx
        .app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "url",
                        "url": url,
                        "target_path": null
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

    // 启动 scheduler 后台
    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let res = wait_for_terminal(&ctx.pool, &task_id, 10000).await;
    let _ = srv_tx.send(());
    let _ = runner.await;
    assert_eq!(res["status"], "completed", "e2e should complete: {res}");
    let result = &res["result"];
    let got_blake3 = result["blake3_hash"].as_str().expect("blake3");
    assert_eq!(got_blake3, &expected_blake3);
}
