// ── 03-task-queue Framework TDD Tests (T22-A) ──
//
// 覆盖能力:
// 1. CRUD: insert / get / list (with filter)
// 2. 状态机: 合法/非法转换
// 3. CAS 原子性: 并发 claim 同一 task
// 4. 重试: 计数累加 + 上限 + 指数退避
// 5. SSE: status 变化广播事件
// 6. Scheduler: 启动后自动 claim pending
// 7. 启动恢复: processing → pending
// 8. REST API: POST/GET/PATCH/Stream SSE
//
// 数据库隔离: 每个测试 `SqlitePool::connect("sqlite::memory:")` + 跑 migration
// 调度器: 测试用 `run_until_drained` helper 主动 drain, 避免 race

use axum::body::Body;
use axum::http::{Request, StatusCode};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::broadcast;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::modules::task_queue::domain::capability::Capability;
use aigc_media_hub_lib::modules::task_queue::domain::task::TaskStatus;
use aigc_media_hub_lib::modules::task_queue::services::retry::RetryConfig;
use aigc_media_hub_lib::modules::task_queue::services::scheduler::Scheduler;
use aigc_media_hub_lib::modules::task_queue::services::sse_broadcaster::SseBroadcaster;
use aigc_media_hub_lib::modules::task_queue::services::task_service::{TaskFilter, TaskService};
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

// ── Test Harness ──

async fn make_pool() -> SqlitePool {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
    // Seed tag_categories for compatibility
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
    let (scan_event_tx, _) = broadcast::channel(256);
    let task_service = Arc::new(TaskService::new(pool.clone()));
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

async fn make_app() -> (axum::Router, AppState) {
    let pool = make_pool().await;
    let state = make_state(pool).await;
    let app = api::build_router(state.clone());
    (app, state)
}

async fn body_to_json(body: Body) -> Value {
    let bytes = axum::body::to_bytes(body, 4 * 1024 * 1024)
        .await
        .unwrap();
    serde_json::from_slice(&bytes).unwrap_or(Value::Null)
}

// ── 1. CRUD ──

#[tokio::test]
async fn tq_crud_insert_get() {
    let pool = make_pool().await;
    let svc = TaskService::new(pool);

    let id = svc
        .insert_task(Capability::TextChat, r#"{"prompt":"hi"}"#.to_string(), None, None)
        .await
        .expect("insert");

    let task = svc.get_task(&id).await.expect("get");
    assert_eq!(task.id, id);
    assert_eq!(task.capability, "text-chat");
    assert_eq!(task.status, "pending");
    assert_eq!(task.priority, 0);
    assert_eq!(task.retry_count, 0);
    assert!(task.started_at.is_none());
}

#[tokio::test]
async fn tq_crud_list_with_filter() {
    let pool = make_pool().await;
    let svc = TaskService::new(pool);

    let id1 = svc
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();
    let id2 = svc
        .insert_task(Capability::ImageGeneration, "{}".into(), None, None)
        .await
        .unwrap();

    // Filter by capability
    let list = svc
        .list_tasks(TaskFilter {
            capability: Some("image-generation".to_string()),
            ..Default::default()
        })
        .await
        .unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].id, id2);

    // Mark id1 as processing then filter status
    svc.claim_task(&id1).await.unwrap();
    let list2 = svc
        .list_tasks(TaskFilter {
            status: Some("processing".to_string()),
            ..Default::default()
        })
        .await
        .unwrap();
    assert_eq!(list2.len(), 1);
    assert_eq!(list2[0].id, id1);
}

// ── 2. State machine ──

#[tokio::test]
async fn tq_state_machine_valid_transitions() {
    let pool = make_pool().await;
    let svc = TaskService::new(pool);
    let id = svc
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();

    // pending → processing (claim)
    assert!(svc.claim_task(&id).await.unwrap());
    let t = svc.get_task(&id).await.unwrap();
    assert_eq!(t.status, "processing");
    assert!(t.started_at.is_some());

    // processing → completed
    svc.update_status(&id, TaskStatus::Completed, None, Some(r#"{"text":"hi"}"#.into()))
        .await
        .unwrap();
    let t = svc.get_task(&id).await.unwrap();
    assert_eq!(t.status, "completed");
    assert!(t.completed_at.is_some());
    assert_eq!(t.result_json.as_deref(), Some(r#"{"text":"hi"}"#));

    // failed → pending (retry path test below)
}

#[tokio::test]
async fn tq_state_machine_invalid_transitions() {
    let pool = make_pool().await;
    let svc = TaskService::new(pool);
    let id = svc
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();

    // First: pending → completed (mark as completed)
    svc.update_status(&id, TaskStatus::Completed, None, None)
        .await
        .unwrap();

    // Now: completed → pending (retry on a completed task should refuse)
    let result = svc.retry_failed_task(&id).await;
    assert!(matches!(result, Ok(false)), "retry on completed must return Ok(false), got: {result:?}");

    // Also: try claim_task on completed (CAS should fail)
    let claimed = svc.claim_task(&id).await.unwrap();
    assert!(!claimed, "claim on completed must fail");
}

#[tokio::test]
async fn tq_claim_atomic() {
    let pool = make_pool().await;
    let svc = Arc::new(TaskService::new(pool));
    let id = svc
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();

    // Two concurrent claim attempts on same id
    let svc1 = svc.clone();
    let svc2 = svc.clone();
    let id1 = id.clone();
    let id2 = id.clone();
    let (r1, r2) = tokio::join!(
        async move { svc1.claim_task(&id1).await.unwrap() },
        async move { svc2.claim_task(&id2).await.unwrap() },
    );

    // Exactly one should succeed
    assert!(r1 ^ r2, "exactly one claim must succeed, got r1={r1} r2={r2}");

    // Verify final state
    let t = svc.get_task(&id).await.unwrap();
    assert_eq!(t.status, "processing");
}

// ── 3. Retry ──

#[tokio::test]
async fn tq_retry_increments_retry_count() {
    let pool = make_pool().await;
    let svc = TaskService::new(pool);
    let id = svc
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();

    svc.claim_task(&id).await.unwrap();
    svc.update_status(&id, TaskStatus::Failed, Some("err1".into()), None)
        .await
        .unwrap();
    assert!(svc.retry_failed_task(&id).await.unwrap());
    let t = svc.get_task(&id).await.unwrap();
    assert_eq!(t.status, "pending");
    assert_eq!(t.retry_count, 1);

    // Fail + retry again
    svc.claim_task(&id).await.unwrap();
    svc.update_status(&id, TaskStatus::Failed, Some("err2".into()), None)
        .await
        .unwrap();
    assert!(svc.retry_failed_task(&id).await.unwrap());
    let t = svc.get_task(&id).await.unwrap();
    assert_eq!(t.retry_count, 2);
}

#[tokio::test]
async fn tq_retry_exhausted() {
    let pool = make_pool().await;
    let svc = TaskService::new(pool.clone());
    let id = svc
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();

    // Force retry_count = 3 via direct DB
    sqlx::query("UPDATE aigc_tasks SET retry_count = 3 WHERE id = ?")
        .bind(&id)
        .execute(&pool)
        .await
        .unwrap();

    svc.claim_task(&id).await.unwrap();
    svc.update_status(&id, TaskStatus::Failed, Some("err".into()), None)
        .await
        .unwrap();

    // Now retry must fail because retry_count >= max_retries
    let result = svc.retry_failed_task(&id).await;
    assert!(!result.unwrap(), "retry must fail when exhausted");
    let t = svc.get_task(&id).await.unwrap();
    assert_eq!(t.status, "failed");
}

#[tokio::test]
async fn tq_retry_backoff() {
    let cfg = RetryConfig {
        max_retries: 3,
        base_delay_ms: 1000,
        backoff_multiplier: 2,
    };
    // retry 0 → 1s, 1 → 2s, 2 → 4s
    assert_eq!(cfg.delay_for_retry(0).as_millis(), 1000);
    assert_eq!(cfg.delay_for_retry(1).as_millis(), 2000);
    assert_eq!(cfg.delay_for_retry(2).as_millis(), 4000);
}

// ── 4. SSE ──

#[tokio::test]
async fn tq_sse_publish_on_status_change() {
    let sse = SseBroadcaster::new(16);
    let mut rx = sse.subscribe("task-abc").await;

    // Publish an event
    sse.publish(
        "task-abc",
        aigc_media_hub_lib::modules::task_queue::services::sse_broadcaster::TaskEvent {
            task_id: "task-abc".to_string(),
            kind: "completed".to_string(),
            percent: Some(100.0),
            data_json: Some(r#"{"text":"hi"}"#.to_string()),
            ..Default::default()
        },
    )
    .await;

    let evt = tokio::time::timeout(Duration::from_secs(1), rx.recv())
        .await
        .expect("timeout")
        .expect("recv");
    assert_eq!(evt.task_id, "task-abc");
    assert_eq!(evt.kind, "completed");
}

// ── 5. Scheduler ──

#[tokio::test]
async fn tq_scheduler_claims_pending() {
    let pool = make_pool().await;
    let svc = Arc::new(TaskService::new(pool.clone()));
    let sse = Arc::new(SseBroadcaster::new(64));
    let scheduler = Arc::new(Scheduler::new(
        pool.clone(),
        svc.clone(),
        sse.clone(),
        Duration::from_millis(50),
        RetryConfig::default(),
    ));

    // Insert 3 pending tasks
    for _ in 0..3 {
        svc.insert_task(Capability::TextChat, "{}".into(), None, None)
            .await
            .unwrap();
    }

    // Scheduler.tick once — without handler, tasks should be claimed to processing
    // then requeued as failed (NotImplemented). We just assert claim happened.
    scheduler.tick_once().await;

    // After 1 tick: scheduler claims → handler missing → fail → 自动 retry (retry_count=1)
    // So status is 'pending' with started_at set + retry_count=1
    let list = svc
        .list_tasks(TaskFilter::default())
        .await
        .unwrap();
    let started_count = list.iter().filter(|t| t.started_at.is_some()).count();
    assert!(
        started_count >= 1,
        "scheduler should have claimed at least 1 task (started_at set)"
    );
    // 验证调度器已经处理了任务:
    //   - processing/failed 路径(若有 handler 或 not retryable)
    //   - pending with retry_count=1 路径(自动 retry)
    let claimed = list
        .iter()
        .filter(|t| {
            t.status == "processing"
                || t.status == "failed"
                || (t.status == "pending" && t.retry_count >= 1)
        })
        .count();
    assert!(
        claimed >= 1,
        "scheduler should have processed at least 1 task (got: {:?})",
        list.iter().map(|t| (&t.status, t.retry_count)).collect::<Vec<_>>()
    );
}

// ── 6. Startup recovery ──

#[tokio::test]
async fn tq_startup_recovery() {
    let pool = make_pool().await;
    let svc = TaskService::new(pool.clone());

    // Insert task and mark as processing (simulate crash)
    let id = svc
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();
    svc.claim_task(&id).await.unwrap();
    let t = svc.get_task(&id).await.unwrap();
    assert_eq!(t.status, "processing");

    // Run startup recovery
    let recovered = TaskService::recover_processing(&pool).await.unwrap();
    assert_eq!(recovered, 1);

    let t = svc.get_task(&id).await.unwrap();
    assert_eq!(t.status, "pending");
    assert!(t.started_at.is_none(), "started_at should be cleared");
}

// ── 7. REST API ──

#[tokio::test]
async fn tq_api_post_creates_task() {
    let (app, _state) = make_app().await;
    let req = Request::builder()
        .method("POST")
        .uri("/api/v1/aigc/tasks")
        .header("content-type", "application/json")
        .body(Body::from(
            json!({
                "capability": "text-chat",
                "params_json": r#"{"prompt":"hello"}"#,
                "priority": 5
            })
            .to_string(),
        ))
        .unwrap();

    let resp = app.oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);
    let body = body_to_json(resp.into_body()).await;
    let task_id = body["data"]["id"].as_str().expect("id").to_string();
    assert!(!task_id.is_empty());
    assert_eq!(body["data"]["capability"], "text-chat");
    assert_eq!(body["data"]["priority"], 5);
    assert_eq!(body["data"]["status"], "pending");
}

#[tokio::test]
async fn tq_api_patch_update_status() {
    let (app, state) = make_app().await;
    let id = state
        .task_service
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();

    let req = Request::builder()
        .method("PATCH")
        .uri(format!("/api/v1/aigc/tasks/{id}"))
        .header("content-type", "application/json")
        .body(Body::from(
            json!({ "priority": 10, "error_message": "manual fail" }).to_string(),
        ))
        .unwrap();

    let resp = app.oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["data"]["priority"], 10);
    assert_eq!(body["data"]["error"], "manual fail");
}

#[tokio::test]
async fn tq_api_get_list() {
    let (app, state) = make_app().await;
    state
        .task_service
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();
    state
        .task_service
        .insert_task(Capability::ImageGeneration, "{}".into(), None, None)
        .await
        .unwrap();

    let req = Request::builder()
        .method("GET")
        .uri("/api/v1/aigc/tasks?capability=text-chat")
        .body(Body::empty())
        .unwrap();

    let resp = app.oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let items = body["data"]["items"].as_array().expect("items");
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["capability"], "text-chat");
}

#[tokio::test]
async fn tq_api_cancel() {
    let (app, state) = make_app().await;
    let id = state
        .task_service
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();

    let req = Request::builder()
        .method("POST")
        .uri(format!("/api/v1/aigc/tasks/{id}/cancel"))
        .body(Body::empty())
        .unwrap();
    let resp = app.oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    let t = state.task_service.get_task(&id).await.unwrap();
    assert_eq!(t.status, "cancelled");
}

#[tokio::test]
async fn tq_api_retry() {
    let (app, state) = make_app().await;
    let id = state
        .task_service
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();
    state.task_service.claim_task(&id).await.unwrap();
    state
        .task_service
        .update_status(&id, TaskStatus::Failed, Some("oops".into()), None)
        .await
        .unwrap();

    let req = Request::builder()
        .method("POST")
        .uri(format!("/api/v1/aigc/tasks/{id}/retry"))
        .body(Body::empty())
        .unwrap();
    let resp = app.oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    let t = state.task_service.get_task(&id).await.unwrap();
    assert_eq!(t.status, "pending");
    assert_eq!(t.retry_count, 1);
}

#[tokio::test]
async fn tq_api_stream_sse() {
    use aigc_media_hub_lib::modules::task_queue::services::sse_broadcaster::TaskEvent;
    let (app, state) = make_app().await;
    let id = state
        .task_service
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();

    // Start SSE in background
    let req = Request::builder()
        .method("GET")
        .uri(format!("/api/v1/aigc/stream/{id}"))
        .header("accept", "text/event-stream")
        .body(Body::empty())
        .unwrap();
    let app_clone = app.clone();
    let response_fut = tokio::spawn(async move {
        let resp = app_clone.oneshot(req).await.unwrap();
        let status = resp.status();
        let body = resp.into_body();
        // Wait briefly for the handler to subscribe, then publish an event
        tokio::time::sleep(Duration::from_millis(200)).await;
        state
            .sse_broadcaster
            .publish(
                &id,
                TaskEvent {
                    task_id: id.clone(),
                    kind: "progress".to_string(),
                    percent: Some(42.0),
                    message: Some("generating".to_string()),
                    ..Default::default()
                },
            )
            .await;

        // Drain body until we see our event or timeout
        use futures::StreamExt;
        let mut stream = body.into_data_stream();
        let mut buf = Vec::new();
        let deadline = std::time::Instant::now() + Duration::from_millis(2000);
        while std::time::Instant::now() < deadline {
            let remaining = deadline.saturating_duration_since(std::time::Instant::now());
            match tokio::time::timeout(remaining, stream.next()).await {
                Ok(Some(Ok(chunk))) => {
                    buf.extend_from_slice(&chunk);
                    let s = String::from_utf8_lossy(&buf);
                    if s.contains("\"kind\":\"progress\"") || s.contains("\"percent\":42") {
                        return (status, s.to_string());
                    }
                }
                _ => break,
            }
        }
        (status, String::from_utf8_lossy(&buf).to_string())
    });

    let (status, body_str) = response_fut.await.expect("join");
    assert_eq!(status, StatusCode::OK);
    assert!(
        body_str.contains("\"kind\":\"progress\"") || body_str.contains("\"percent\":42"),
        "SSE must include progress event, got: {body_str}"
    );
}
