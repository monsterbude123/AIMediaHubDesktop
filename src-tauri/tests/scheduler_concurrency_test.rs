// ── T22-D: Scheduler 真并发派发 (RED → GREEN) ──
//
// 修复前 bug: scheduler.rs tick_once_inner 是 for-loop 串行 await,
// ModelDownloadHandler 内部的 Semaphore 永远只被 1 个 task 占用,
// max_concurrent_downloads 配置形同虚设。
//
// 修复后: tick_once_inner 一次性 claim N 个 task, join_all 并发派发,
// Semaphore 由 handler 内部控制, scheduler 只负责派发。
//
// 本文件验证真并发:
//   1. tq_concurrency_2_tasks_actual_concurrent_2     — peak==2
//   2. tq_concurrency_4_tasks_with_max_2_actual_concurrent_2 — peak==2
//   3. tq_concurrency_3_tasks_with_max_3_actual_concurrent_3 — peak==3
//
// 全部用真 HTTP server (raw TcpListener, 流式 chunks) + 真 ModelDownloadHandler
//
// ponytail: 真实下载 + 真并发验证 | 触发条件: 永远

use serde_json::json;
use sqlx::SqlitePool;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tempfile::TempDir;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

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
    #[allow(dead_code)]
    root: TempDir,
}

async fn make_test_context_with_max(max_concurrent: u32) -> TestContext {
    let pool = make_pool().await;
    let root = tempfile::tempdir().expect("tempdir");
    let mut config = AppConfig::default();
    config.models = ModelsConfig {
        root_path: root.path().to_path_buf(),
        max_concurrent_downloads: max_concurrent,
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

/// 启动一个并发观察器 (raw TcpListener):
/// 收到 connection → 立刻 add → sleep 800ms 模拟"网络/服务器慢" → write 800 bytes → remove
/// 关键: sleep 在 read request 之后, write response 之前, 这样 client 端真的等满 sleep
/// 用 Mutex<HashSet> 严格保证 peak 测量不受 race 影响
struct ObserverHandle {
    base: String,
    stop: Arc<tokio::sync::Notify>,
    peak: Arc<AtomicUsize>,
    server: Option<tokio::task::JoinHandle<()>>,
}

impl Drop for ObserverHandle {
    fn drop(&mut self) {
        self.stop.notify_one();
        if let Some(h) = self.server.take() {
            h.abort();
        }
    }
}

async fn spawn_concurrency_observer() -> ObserverHandle {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let base = format!("http://{addr}");
    let stop = Arc::new(tokio::sync::Notify::new());
    let peak = Arc::new(AtomicUsize::new(0));
    let active: Arc<tokio::sync::Mutex<std::collections::HashSet<u64>>> =
        Arc::new(tokio::sync::Mutex::new(std::collections::HashSet::new()));
    let conn_id = Arc::new(AtomicUsize::new(0));

    let stop_clone = stop.clone();
    let peak_clone = peak.clone();
    let active_clone = active.clone();
    let conn_id_clone = conn_id.clone();
    let server = tokio::spawn(async move {
        loop {
            tokio::select! {
                _ = stop_clone.notified() => break,
                accept = listener.accept() => {
                    if let Ok((mut socket, _)) = accept {
                        let peak = peak_clone.clone();
                        let active = active_clone.clone();
                        let conn_id = conn_id_clone.clone();
                        tokio::spawn(async move {
                            let mut buf = [0u8; 4096];
                            let _ = socket.read(&mut buf).await;
                            let total_bytes = 800usize;
                            let resp = format!(
                                "HTTP/1.1 200 OK\r\nContent-Length: {total_bytes}\r\nContent-Type: application/octet-stream\r\nConnection: close\r\n\r\n"
                            );
                            // === 关键: 立即 add, 模拟"服务器正在处理"持续 800ms ===
                            // write_all 立即 (headers 进 OS buffer) — client 看到 headers 后开始 read body
                            // read body 期间 sleep 800ms, client 真的等
                            let _ = socket.write_all(resp.as_bytes()).await;
                            let cid = conn_id.fetch_add(1, Ordering::SeqCst) as u64;
                            {
                                let mut set = active.lock().await;
                                set.insert(cid);
                                let cur = set.len();
                                let _ = peak.fetch_max(cur, Ordering::SeqCst);
                            }
                            // slow body write: 1 chunk + sleep + 1 chunk, 模拟慢速下载
                            let half = total_bytes / 2;
                            let body1: Vec<u8> = (0..half).map(|j| (j % 251) as u8).collect();
                            let body2: Vec<u8> = (half..total_bytes).map(|j| (j % 251) as u8).collect();
                            let _ = socket.write_all(&body1).await;
                            tokio::time::sleep(Duration::from_millis(800)).await;
                            let _ = socket.write_all(&body2).await;
                            {
                                let mut set = active.lock().await;
                                set.remove(&cid);
                            }
                            drop(socket);
                        });
                    }
                }
            }
        }
    });
    ObserverHandle {
        base,
        stop,
        peak,
        server: Some(server),
    }
}

async fn enqueue_url_task(svc: &Arc<TaskService>, url: String) -> String {
    let params = json!({
        "mode": "url",
        "url": url,
        "target_path": null,
        "expected_blake3": "",
        "expected_sha256": ""
    })
    .to_string();
    svc.insert_task(Capability::ModelDownload, params, None, None)
        .await
        .expect("insert")
}

async fn wait_all_terminal(pool: &SqlitePool, task_ids: &[String], timeout_ms: u64) {
    let deadline = std::time::Instant::now() + Duration::from_millis(timeout_ms);
    loop {
        let placeholders = vec!["?"; task_ids.len()].join(",");
        let sql = format!(
            "SELECT status FROM aigc_tasks WHERE id IN ({placeholders}) AND status NOT IN ('completed','failed')"
        );
        let mut query = sqlx::query_as::<_, (String,)>(&sql);
        for id in task_ids {
            query = query.bind(id);
        }
        let pending = query.fetch_all(pool).await.unwrap();
        if pending.is_empty() {
            return;
        }
        if std::time::Instant::now() >= deadline {
            panic!(
                "{} of {} tasks did not reach terminal in {}ms, pending: {:?}",
                pending.len(),
                task_ids.len(),
                timeout_ms,
                pending
            );
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
}

// ═══════════════════════════════════════════════════════════════════
// T22-D-01: 2 任务, max=2 → peak=2
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn tq_concurrency_2_tasks_actual_concurrent_2() {
    let srv = spawn_concurrency_observer().await;
    let ctx = make_test_context_with_max(2).await;

    let mut task_ids = Vec::new();
    for i in 0..2 {
        let url = format!("{}/file/conc_{i}.bin", srv.base);
        let id = enqueue_url_task(&ctx.state.task_service, url).await;
        task_ids.push(id);
    }

    let start = std::time::Instant::now();
    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    wait_all_terminal(&ctx.pool, &task_ids, 20000).await;
    eprintln!("[T22-D-01] total elapsed = {:?}", start.elapsed());

    let p = srv.peak.load(Ordering::SeqCst);
    assert_eq!(p, 2, "2 tasks with max=2 should reach peak=2, got: {p}");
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
// T22-D-02: 4 任务, max=2 → peak=2 (串行修复前 peak=1)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn tq_concurrency_4_tasks_with_max_2_actual_concurrent_2() {
    let srv = spawn_concurrency_observer().await;
    let ctx = make_test_context_with_max(2).await;

    let mut task_ids = Vec::new();
    for i in 0..4 {
        let url = format!("{}/file/conc_{i}.bin", srv.base);
        let id = enqueue_url_task(&ctx.state.task_service, url).await;
        task_ids.push(id);
    }

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    wait_all_terminal(&ctx.pool, &task_ids, 30000).await;

    let p = srv.peak.load(Ordering::SeqCst);
    assert_eq!(p, 2, "4 tasks with max=2 should peak=2, got: {p}");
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
// T22-D-03: 3 任务, max=3 → peak=3
// ═══════════════════════════════════════════════════════════════════

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn tq_concurrency_3_tasks_with_max_3_actual_concurrent_3() {
    let srv = spawn_concurrency_observer().await;
    let ctx = make_test_context_with_max(3).await;

    let mut task_ids = Vec::new();
    for i in 0..3 {
        let url = format!("{}/file/conc_{i}.bin", srv.base);
        let id = enqueue_url_task(&ctx.state.task_service, url).await;
        task_ids.push(id);
    }

    let sch = ctx.state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    wait_all_terminal(&ctx.pool, &task_ids, 20000).await;

    let p = srv.peak.load(Ordering::SeqCst);
    assert_eq!(p, 3, "3 tasks with max=3 should peak=3, got: {p}");
    for id in &task_ids {
        let row: (String,) = sqlx::query_as("SELECT status FROM aigc_tasks WHERE id = ?")
            .bind(id)
            .fetch_one(&ctx.pool)
            .await
            .unwrap();
        assert_eq!(row.0, "completed", "task {id} should complete");
    }
}
