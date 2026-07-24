// ── T23-A: 03-task-queue 全平台 SSE 端点测试 ──
//
// 目标: 验证 GET /api/v1/aigc/stream (无 :id) 订阅所有 aigc_tasks 状态变化
//
// 覆盖:
//   1. POST /api/v1/aigc/tasks → 全平台 subscriber 收到 task.change (kind=created)
//   2. 多 subscriber 都能收到
//   3. claim_task → status=processing 事件
//   4. update_status(Completed) → 事件
//   5. update_status(Failed, error) → 事件含 error_message
//   6. retry_failed_task → retry_count+1 事件
//   7. per-task /api/v1/aigc/stream/:id 仍工作 (回归)
//   8. subscriber 后才发生的事件能收到 (不丢)
//
// 数据库隔离: 每个测试 `SqlitePool::connect("sqlite::memory:")` + 跑 migration
// SSE 收集: `collect_sse_until` 持续 poll body 字节直至 predicate 命中或超时

use axum::body::Body;
use axum::http::{Request, StatusCode};
use serde_json::json;
use sqlx::SqlitePool;
use std::sync::Arc;
use std::time::Duration;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::modules::task_queue::domain::capability::Capability;
use aigc_media_hub_lib::modules::task_queue::domain::task::TaskStatus;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

// ── Test Harness ──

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

/// 关键差异 vs task_queue_framework_test:
/// - 使用 `make_task_queue_components` 让 TaskService 持有 SseBroadcaster
///   (这样 update_status / claim_task / cancel_task / retry_failed_task 内部
///    调用的 publish_global 才会经由 sse_broadcaster 共享 channel)
async fn make_app() -> (axum::Router, AppState) {
    let pool = make_pool().await;
    let config = AppConfig::default();
    let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
    let (task_service, scheduler, sse) =
        aigc_media_hub_lib::make_task_queue_components(pool.clone());
    let state = AppState::new(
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
    );
    let app = api::build_router(state.clone());
    (app, state)
}

/// 持续 poll SSE body 字节, 直至 predicate 命中或超时
async fn collect_sse_until<F: Fn(&str) -> bool>(
    body: Body,
    max_wait_ms: u64,
    predicate: F,
) -> String {
    use futures::StreamExt;
    let mut stream = body.into_data_stream();
    let mut buf: Vec<u8> = Vec::new();
    let deadline = std::time::Instant::now() + Duration::from_millis(max_wait_ms);
    while std::time::Instant::now() < deadline {
        let remaining = deadline.saturating_duration_since(std::time::Instant::now());
        match tokio::time::timeout(remaining, stream.next()).await {
            Ok(Some(Ok(chunk))) => {
                buf.extend_from_slice(&chunk);
                let s = String::from_utf8_lossy(&buf);
                if predicate(&s) {
                    return s.to_string();
                }
            }
            Ok(Some(Err(_))) | Ok(None) => break,
            Err(_) => break,
        }
    }
    String::from_utf8_lossy(&buf).to_string()
}

/// 启动 SSE subscriber (后台 task), 等待 handler 订阅, 返回 (status, body)
async fn spawn_subscriber(app: axum::Router, uri: &str, warmup_ms: u64) -> (StatusCode, Body) {
    let req = Request::builder()
        .method("GET")
        .uri(uri)
        .header("accept", "text/event-stream")
        .body(Body::empty())
        .unwrap();
    let app_clone = app.clone();
    tokio::spawn(async move {
        let resp = app_clone.oneshot(req).await.unwrap();
        let status = resp.status();
        let body = resp.into_body();
        tokio::time::sleep(Duration::from_millis(warmup_ms)).await;
        (status, body)
    })
    .await
    .expect("subscriber join")
}

// ═══════════════════════════════════════════════════════════════════
// 1. POST /api/v1/aigc/tasks → 全平台 subscriber 收到 task.change
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t23a_global_stream_publishes_to_subscribers() {
    let (app, _state) = make_app().await;

    // 启动 SSE subscriber (后台) — 等 handler 完成订阅
    let (status, body) = spawn_subscriber(app.clone(), "/api/v1/aigc/stream", 250).await;
    assert_eq!(status, StatusCode::OK);

    // 启动 SSE body 收集 (后台) — 在另一个 task 中 poll
    let collector = tokio::spawn(async move {
        collect_sse_until(body, 3000, |s| s.contains("event: task.change")).await
    });

    // 短暂等待 subscriber 进入订阅状态
    tokio::time::sleep(Duration::from_millis(50)).await;

    // POST 新任务 (capability=model-download, 对应原 user pain point)
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/aigc/tasks")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({"capability": "model-download"}).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);

    // 等待 SSE 收到 task.change
    let body_str = collector.await.expect("collector join");
    assert!(
        body_str.contains("event: task.change"),
        "global stream must publish 'task.change' on POST, got: {body_str}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// 2. 多 subscriber 都能收到
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t23a_global_stream_multiple_subscribers() {
    let (app, _state) = make_app().await;

    let (_s1, body1) = spawn_subscriber(app.clone(), "/api/v1/aigc/stream", 200).await;
    let (_s2, body2) = spawn_subscriber(app.clone(), "/api/v1/aigc/stream", 200).await;

    let c1 = tokio::spawn(async move {
        collect_sse_until(body1, 3000, |s| s.contains("event: task.change")).await
    });
    let c2 = tokio::spawn(async move {
        collect_sse_until(body2, 3000, |s| s.contains("event: task.change")).await
    });

    tokio::time::sleep(Duration::from_millis(100)).await;

    // POST 一个任务
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/aigc/tasks")
                .header("content-type", "application/json")
                .body(Body::from(json!({"capability": "text-chat"}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);

    let body1 = c1.await.expect("c1 join");
    let body2 = c2.await.expect("c2 join");
    assert!(
        body1.contains("event: task.change"),
        "subscriber 1 must receive event, got: {body1}"
    );
    assert!(
        body2.contains("event: task.change"),
        "subscriber 2 must receive event, got: {body2}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// 3. claim_task → status=processing
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t23a_global_stream_status_change_publishes() {
    let (app, state) = make_app().await;
    let id = state
        .task_service
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();

    let (_status, body) = spawn_subscriber(app.clone(), "/api/v1/aigc/stream", 200).await;
    let collector = tokio::spawn(async move {
        collect_sse_until(body, 3000, |s| {
            s.contains("event: task.change") && s.contains("\"kind\":\"started\"")
        })
        .await
    });

    tokio::time::sleep(Duration::from_millis(50)).await;

    // claim_task: pending → processing (会发 started 事件)
    let claimed = state.task_service.claim_task(&id).await.unwrap();
    assert!(claimed);

    let body_str = collector.await.expect("collector join");
    assert!(
        body_str.contains("event: task.change"),
        "global stream must publish on claim, got: {body_str}"
    );
    assert!(
        body_str.contains("\"kind\":\"started\""),
        "event data must have kind=started, got: {body_str}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// 4. update_status(Completed) → 事件
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t23a_global_stream_completion_publishes() {
    let (app, state) = make_app().await;
    let id = state
        .task_service
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();
    state.task_service.claim_task(&id).await.unwrap();

    let (_status, body) = spawn_subscriber(app.clone(), "/api/v1/aigc/stream", 200).await;
    let collector = tokio::spawn(async move {
        collect_sse_until(body, 3000, |s| s.contains("\"kind\":\"completed\"")).await
    });

    tokio::time::sleep(Duration::from_millis(50)).await;

    state
        .task_service
        .update_status(&id, TaskStatus::Completed, None, Some(r#"{"ok":true}"#.into()))
        .await
        .unwrap();

    let body_str = collector.await.expect("collector join");
    assert!(
        body_str.contains("event: task.change"),
        "global stream must publish on complete, got: {body_str}"
    );
    assert!(
        body_str.contains("\"kind\":\"completed\""),
        "event data must have kind=completed, got: {body_str}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// 5. update_status(Failed, error) → 事件含 error_message
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t23a_global_stream_failure_publishes() {
    let (app, state) = make_app().await;
    let id = state
        .task_service
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();
    state.task_service.claim_task(&id).await.unwrap();

    let (_status, body) = spawn_subscriber(app.clone(), "/api/v1/aigc/stream", 200).await;
    let collector = tokio::spawn(async move {
        collect_sse_until(body, 3000, |s| s.contains("\"kind\":\"failed\"")).await
    });

    tokio::time::sleep(Duration::from_millis(50)).await;

    state
        .task_service
        .update_status(&id, TaskStatus::Failed, Some("something went wrong".into()), None)
        .await
        .unwrap();

    let body_str = collector.await.expect("collector join");
    assert!(
        body_str.contains("event: task.change"),
        "global stream must publish on failure, got: {body_str}"
    );
    assert!(
        body_str.contains("\"kind\":\"failed\""),
        "event data must have kind=failed, got: {body_str}"
    );
    assert!(
        body_str.contains("something went wrong"),
        "event data must include error message, got: {body_str}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// 6. retry_failed_task → retry_count+1
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t23a_global_stream_retry_publishes() {
    let (app, state) = make_app().await;
    let id = state
        .task_service
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();
    state.task_service.claim_task(&id).await.unwrap();
    state
        .task_service
        .update_status(&id, TaskStatus::Failed, Some("e".into()), None)
        .await
        .unwrap();

    let (_status, body) = spawn_subscriber(app.clone(), "/api/v1/aigc/stream", 200).await;
    let collector = tokio::spawn(async move {
        collect_sse_until(body, 3000, |s| s.contains("\"kind\":\"retried\"")).await
    });

    tokio::time::sleep(Duration::from_millis(50)).await;

    let ok = state.task_service.retry_failed_task(&id).await.unwrap();
    assert!(ok);

    let body_str = collector.await.expect("collector join");
    assert!(
        body_str.contains("event: task.change"),
        "global stream must publish on retry, got: {body_str}"
    );
    assert!(
        body_str.contains("\"kind\":\"retried\""),
        "event data must have kind=retried, got: {body_str}"
    );
    assert!(
        body_str.contains("\"retry_count\":1") || body_str.contains("\"retryCount\":1"),
        "event data must include retry_count=1, got: {body_str}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// 7. per-task /api/v1/aigc/stream/:id 仍工作 (回归)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t23a_per_task_stream_still_works() {
    let (app, state) = make_app().await;
    let id = state
        .task_service
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();

    // 启动 per-task SSE subscriber
    let (_status, body) = spawn_subscriber(
        app.clone(),
        &format!("/api/v1/aigc/stream/{id}"),
        200,
    )
    .await;
    let collector = tokio::spawn(async move {
        collect_sse_until(body, 3000, |s| s.contains("\"kind\":\"completed\"")).await
    });

    tokio::time::sleep(Duration::from_millis(50)).await;

    // 触发完成事件 (per-task 路径)
    state.task_service.claim_task(&id).await.unwrap();
    state
        .task_service
        .update_status(&id, TaskStatus::Completed, None, None)
        .await
        .unwrap();

    let body_str = collector.await.expect("collector join");
    assert!(
        body_str.contains("event: task_event"),
        "per-task stream must keep 'task_event' event name (T22-A 兼容性), got: {body_str}"
    );
    assert!(
        body_str.contains("\"kind\":\"completed\""),
        "per-task stream must publish completed, got: {body_str}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// 8. subscriber 后才发生的事件能收到 (不丢历史)
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t23a_global_stream_subscription_only_futures() {
    let (app, state) = make_app().await;

    // subscriber 先连上, 等 250ms 确保 subscribe 已建立
    let (_status, body) = spawn_subscriber(app.clone(), "/api/v1/aigc/stream", 250).await;
    let collector = tokio::spawn(async move {
        collect_sse_until(body, 3000, |s| s.contains("\"kind\":\"completed\"")).await
    });

    // 短暂 sleep 确保 broadcast::Receiver 在 TaskService.publish_global 之前建好
    tokio::time::sleep(Duration::from_millis(100)).await;

    // 创建 + claim + complete (这些都在 subscriber 之后发生)
    let id = state
        .task_service
        .insert_task(Capability::TextChat, "{}".into(), None, None)
        .await
        .unwrap();
    state.task_service.claim_task(&id).await.unwrap();
    state
        .task_service
        .update_status(&id, TaskStatus::Completed, None, None)
        .await
        .unwrap();

    // subscriber 必须能收到 completed (不能因为 timing 错过)
    let body_str = collector.await.expect("collector join");
    assert!(
        body_str.contains("event: task.change"),
        "future events must reach subscriber, got: {body_str}"
    );
    assert!(
        body_str.contains("\"kind\":\"completed\""),
        "completed event must arrive, got: {body_str}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// 9. (T23-C) 全平台事件 data payload 必含 capability/status/created_at/params_json
//    — 前端 useAigcTaskStream.parseTask 期望这些字段才能成功解析
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t23a_global_stream_payload_has_capability() {
    let (app, _state) = make_app().await;

    // 启动 SSE subscriber (后台)
    let (_status, body) = spawn_subscriber(app.clone(), "/api/v1/aigc/stream", 200).await;
    let collector = tokio::spawn(async move {
        collect_sse_until(body, 3000, |s| {
            // 收齐才返回: 同时含 capability+status+created_at+params_json
            s.contains("\"kind\":\"created\"")
                && s.contains("\"capability\":\"model-download\"")
                && s.contains("\"status\":\"pending\"")
                && s.contains("\"created_at\"")
                && s.contains("\"params_json\"")
        })
        .await
    });

    // 短暂 sleep 让 subscriber 进入订阅状态
    tokio::time::sleep(Duration::from_millis(100)).await;

    // POST model-download 任务,params_json 必须带 model_id 让前端可解析
    // 注: CreateBody.params_json 是 String, 所以传 JSON 字符串
    let params_str = json!({
        "model_id": "civitai-12345",
        "target_path": "/models/sd_xl.safetensors",
        "size": 6523456_i64,
        "downloaded": 0,
        "speed": 0,
        "eta": 0,
        "checksum": null,
    })
    .to_string();
    let body = json!({
        "capability": "model-download",
        "params_json": params_str,
    });
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/aigc/tasks")
                .header("content-type", "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);

    // 等到全字段齐了再断言
    let body_str = collector.await.expect("collector join");

    // 1) capability 字段
    assert!(
        body_str.contains("\"capability\":\"model-download\""),
        "event data must have capability=model-download, got: {body_str}"
    );

    // 2) status 字段 (= pending 因为是 created 事件)
    assert!(
        body_str.contains("\"status\":\"pending\""),
        "event data must have status=pending, got: {body_str}"
    );

    // 3) error_message 字段在 created 事件中应为 null 或不存在 (skip_serializing_if)
    //    注意: skip_serializing_if=Option::is_none 会让 None 字段不出现在 JSON 中
    //    所以这里只断言"非字符串错误消息"即可
    assert!(
        !body_str.contains("\"error_message\":\""),
        "created event must not carry error_message string, got: {body_str}"
    );

    // 4) created_at 必含, 且格式像 ISO 8601 (yyyy-MM-ddTHH:MM:SS)
    assert!(
        body_str.contains("\"created_at\":\""),
        "event data must have created_at string field, got: {body_str}"
    );
    // 提取 created_at 后的值, 验证是 ISO 格式
    let created_at_match = body_str
        .split_once("\"created_at\":\"")
        .and_then(|(_, rest)| rest.split_once('"').map(|(val, _)| val));
    if let Some(created_at) = created_at_match {
        // SQLite 默认 datetime('now') 格式: "2026-07-20 12:34:56" (空格分隔,非 T)
        // AigcTask.created_at_dt 接受 RFC3339; 我们的 created_at 字段直接来自 DB 字符串
        // 这里只断言"看起来像时间戳"(长度 > 10 且含数字和分隔符)
        assert!(
            created_at.len() >= 10 && created_at.chars().any(|c| c.is_ascii_digit()),
            "created_at must be ISO-like string, got: {created_at}"
        );
    } else {
        panic!("could not extract created_at from SSE body: {body_str}");
    }

    // 5) params_json 必含, 且为对象(非字符串) — 注意 escaped JSON: \"{
    assert!(
        body_str.contains("\"params_json\":{"),
        "event data must have params_json as OBJECT (not string), got: {body_str}"
    );
    // 验证对象内含 model_id 和 target_path
    assert!(
        body_str.contains("\"model_id\":\"civitai-12345\""),
        "params_json object must contain model_id, got: {body_str}"
    );
    assert!(
        body_str.contains("\"target_path\":\"/models/sd_xl.safetensors\""),
        "params_json object must contain target_path, got: {body_str}"
    );
}
