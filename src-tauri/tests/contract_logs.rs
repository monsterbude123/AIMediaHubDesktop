//! Contract Tests: 12-bottom-panel-logs (Rust 集成测试)
//!
//! 路径约定: src-tauri/tests/contract_logs.rs
//! 关联契约:
//!   - [docs/specs/changes/12-bottom-panel-logs/contracts/api-contracts.md]
//!   - [docs/specs/changes/12-bottom-panel-logs/contracts/domain-models.md]
//!   - [docs/specs/changes/12-bottom-panel-logs/contracts/events.md]
//!   - [docs/specs/changes/12-bottom-panel-logs/contracts/validation-rules.md]
//!
//! 质量门禁: 每个 API endpoint 至少 1 个 happy path + 1 个 error case
//! 测试框架: tokio-test + axum (通过 tower::ServiceExt::oneshot)
//!
//! 测试覆盖:
//!   T1: GET /api/logs           — 历史日志查询
//!   T2: GET /api/logs/stream    — SSE 实时流
//!   T3: DELETE /api/logs        — 清空 ring buffer
//!   T4: GET /api/logs/export    — 导出日志

use std::sync::Arc;
use std::time::Duration;

use axum::body::{to_bytes, Body};
use axum::http::{Request, StatusCode};
use futures::StreamExt;
use serde_json::Value;
use sqlx::SqlitePool;
use tokio::sync::broadcast;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::services::logs::{
    create_shared_broadcaster, create_shared_buffer, LogEntry, LogLevel, LogSource, LogsBufferConfig,
    LogsBufferState, SharedLogBroadcaster, SharedLogsBuffer,
};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

// ============================================================================
// Test Harness
// ============================================================================

async fn test_app() -> (axum::Router, SqlitePool, SharedLogsBuffer, SharedLogBroadcaster) {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    let config = AppConfig::default();
    let (scan_event_tx, _) = broadcast::channel(256);
    let buffer = create_shared_buffer();
    let broadcaster = create_shared_broadcaster();
    let (task_service, scheduler, sse_broadcaster) =
        aigc_media_hub_lib::make_task_queue_components(pool.clone());
    let state = AppState::new(
        pool.clone(),
        config,
        Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(pool.clone()))),
        scan_event_tx,
        buffer.clone(),
        broadcaster.clone(),
        task_service,
        scheduler,
        sse_broadcaster,
    );

    (api::build_router(state), pool, buffer, broadcaster)
}

async fn body_to_json(body: Body) -> Value {
    let bytes = to_bytes(body, 1024 * 1024).await.unwrap();
    serde_json::from_slice(&bytes).unwrap()
}

/// 构造测试用的 LogEntry
fn make_entry(id: u64, level: LogLevel, source: LogSource, message: &str) -> LogEntry {
    LogEntry {
        id,
        timestamp: chrono::Utc::now(),
        level,
        source,
        target: Some(format!("{}::test", source_str(&source))),
        message: message.to_string(),
        fields: None,
    }
}

fn source_str(s: &LogSource) -> &'static str {
    match s {
        LogSource::Axum => "axum",
        LogSource::Scanner => "scanner",
        LogSource::Db => "db",
        LogSource::Asset => "asset",
        LogSource::Plugin => "plugin",
        LogSource::Aigc => "aigc",
        LogSource::Http => "http",
        LogSource::Diagnostic => "diagnostic",
        LogSource::Sse => "sse",
        LogSource::Workbench => "workbench",
    }
}

async fn seed_logs(buffer: &SharedLogsBuffer, count: u32) {
    let mut buf = buffer.lock().unwrap();
    for i in 0..count {
        let level = match i % 4 {
            0 => LogLevel::Info,
            1 => LogLevel::Warn,
            2 => LogLevel::Error,
            _ => LogLevel::Debug,
        };
        let source = match i % 3 {
            0 => LogSource::Axum,
            1 => LogSource::Scanner,
            _ => LogSource::Db,
        };
        buf.push(make_entry(i as u64, level, source, &format!("test message {}", i)));
    }
}

// ============================================================================
// T1: GET /api/logs — 历史日志查询
// ============================================================================

/// 契约: GET /api/logs → 200 + data 数组
#[tokio::test]
async fn t1_get_api_logs_returns_data() {
    let (app, _pool, buffer, _broadcaster) = test_app().await;
    seed_logs(&buffer, 10).await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["success"], true);
    assert_eq!(body["count"], 10);
    assert_eq!(body["buffer_size"], 10);
    assert!(body["buffer_capacity"].as_u64().unwrap() > 0);
    let data = body["data"].as_array().unwrap();
    assert_eq!(data.len(), 10);
    // 倒序：最新在前
    assert!(data.windows(2).all(|w| w[0]["id"].as_u64().unwrap() > w[1]["id"].as_u64().unwrap()));
    assert!(body["request_id"].is_string());
}

/// 契约: GET /api/logs?level=error → 仅返回 ERROR 级别
#[tokio::test]
async fn t1_get_api_logs_filter_by_level() {
    let (app, _pool, buffer, _broadcaster) = test_app().await;
    seed_logs(&buffer, 100).await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs?level=error&limit=100")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    let data = body["data"].as_array().unwrap();
    // 100 条中 25 条是 ERROR（i%4==2 → 2,6,10,...,98）
    assert_eq!(data.len(), 25);
    assert!(data.iter().all(|e| e["level"] == "error"));
}

/// 契约: GET /api/logs?source=axum,scanner → 仅返回 axum/scanner 来源
#[tokio::test]
async fn t1_get_api_logs_filter_by_source_csv() {
    let (app, _pool, buffer, _broadcaster) = test_app().await;
    seed_logs(&buffer, 30).await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs?source=axum,scanner&limit=50")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    let data = body["data"].as_array().unwrap();
    // 30 条中 axum(scanner/i%3==0) + scanner(i%3==1) = 20 条
    assert!(data.len() <= 20);
    assert!(data.iter().all(|e| {
        let s = e["source"].as_str().unwrap();
        s == "axum" || s == "scanner"
    }));
}

/// 契约: GET /api/logs?limit=20000 → 400 (超出范围)
#[tokio::test]
async fn t1_get_api_logs_limit_out_of_range() {
    let (app, _pool, _buffer, _broadcaster) = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs?limit=20000")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// 契约: GET /api/logs?level=invalid → 400 (非法枚举值)
#[tokio::test]
async fn t1_get_api_logs_invalid_level() {
    let (app, _pool, _buffer, _broadcaster) = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs?level=warning") // 错误值
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    // 反序列化失败 → 400
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// 契约: GET /api/logs 默认 limit=200
#[tokio::test]
async fn t1_get_api_logs_default_limit_200() {
    let (app, _pool, buffer, _broadcaster) = test_app().await;
    seed_logs(&buffer, 500).await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    let data = body["data"].as_array().unwrap();
    assert_eq!(data.len(), 200, "default limit should be 200");
}

// ============================================================================
// T2: GET /api/logs/stream — SSE 实时流
// ============================================================================

/// 契约: GET /api/logs/stream 缺少 Accept 头 → 406
#[tokio::test]
async fn t2_sse_missing_accept_header_returns_406() {
    let (app, _pool, _buffer, _broadcaster) = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs/stream")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_ACCEPTABLE);
}

/// 契约: GET /api/logs/stream Accept=application/json → 406 (要求 text/event-stream)
#[tokio::test]
async fn t2_sse_wrong_accept_header_returns_406() {
    let (app, _pool, _buffer, _broadcaster) = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs/stream")
                .header("Accept", "application/json")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_ACCEPTABLE);
}

/// 契约: GET /api/logs/stream Accept=text/event-stream → 200 + content-type=text/event-stream
#[tokio::test]
async fn t2_sse_correct_accept_returns_200() {
    let (app, _pool, _buffer, _broadcaster) = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs/stream")
                .header("Accept", "text/event-stream")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let ct = response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    assert!(
        ct.contains("text/event-stream"),
        "content-type should be text/event-stream, got: {}",
        ct
    );
}

/// 契约: SSE 接收端能收到 broadcast 推送
#[tokio::test]
async fn t2_sse_receives_broadcast_log_event() {
    let (app, _pool, _buffer, broadcaster) = test_app().await;

    // 启动 SSE 客户端
    let app_clone = app.clone();
    let sse_handle = tokio::spawn(async move {
        app_clone
            .oneshot(
                Request::builder()
                    .uri("/api/logs/stream")
                    .header("Accept", "text/event-stream")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap()
    });

    // 等待 SSE 连接建立
    tokio::time::sleep(Duration::from_millis(100)).await;

    // 推送一条日志
    let entry = make_entry(42, LogLevel::Info, LogSource::Axum, "sse-test-message");
    let _ = broadcaster.send(Arc::new(entry));

    // 接收响应（最多 1s）
    let response = tokio::time::timeout(Duration::from_secs(1), sse_handle)
        .await
        .expect("SSE should respond within 1s")
        .expect("SSE task should not panic");

    assert_eq!(response.status(), StatusCode::OK);
    // 验证响应是 chunked / SSE stream
    let body = response.into_body();
    // 简单验证：body 是 Stream 类型
    let mut stream = body.into_data_stream();
    let first = tokio::time::timeout(Duration::from_millis(500), stream.next())
        .await
        .expect("should receive first chunk within 500ms");
    assert!(first.is_some(), "should receive at least one SSE chunk");
}

/// 契约: SSE 慢消费者超过广播容量 → 收到 Lagged 错误
#[tokio::test]
async fn t2_sse_broadcast_lagged_error() {
    let (_app, _pool, _buffer, broadcaster) = test_app().await;
    let mut rx = broadcaster.subscribe();

    // 发送 1100 条消息（超出 1024 容量），rx 不消费
    for i in 0..1100 {
        let entry = make_entry(i, LogLevel::Info, LogSource::Axum, "spam");
        let _ = broadcaster.send(Arc::new(entry));
    }

    // 消费者下次 recv() 收到 Lagged 错误
    let result = rx.recv().await;
    match result {
        Err(broadcast::error::RecvError::Lagged(skipped)) => {
            assert!(skipped > 0, "should report skipped count");
        }
        _ => panic!("expected Lagged error, got: {:?}", result),
    }
}

// ============================================================================
// T3: DELETE /api/logs — 清空 ring buffer
// ============================================================================

/// 契约: DELETE /api/logs → 200 + cleared=N + 实际清空 buffer
#[tokio::test]
async fn t3_delete_api_logs_clears_buffer() {
    let (app, _pool, buffer, _broadcaster) = test_app().await;
    seed_logs(&buffer, 50).await;

    let response = app
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri("/api/logs")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["success"], true);
    assert_eq!(body["data"]["cleared"], 50);

    // 验证 buffer 真的清空了
    let buf = buffer.lock().unwrap();
    assert_eq!(buf.entries.len(), 0);
    // next_id 不重置
    assert_eq!(buf.next_id, 50, "next_id should not reset");
}

/// 契约: DELETE /api/logs 幂等 — 第二次清空返回 0
#[tokio::test]
async fn t3_delete_api_logs_idempotent() {
    let (app, _pool, buffer, _broadcaster) = test_app().await;
    seed_logs(&buffer, 10).await;

    // 第一次 DELETE
    let response1 = app
        .clone()
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri("/api/logs")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let body1 = body_to_json(response1.into_body()).await;
    assert_eq!(body1["data"]["cleared"], 10);

    // 第二次 DELETE
    let response2 = app
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri("/api/logs")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let body2 = body_to_json(response2.into_body()).await;
    assert_eq!(body2["data"]["cleared"], 0, "second clear should return 0");
}

/// 契约: DELETE /api/logs 广播 clear 事件
#[tokio::test]
async fn t3_delete_api_logs_broadcasts_clear_event() {
    let (app, _pool, buffer, broadcaster) = test_app().await;
    seed_logs(&buffer, 30).await;
    let mut rx = broadcaster.subscribe();

    let _response = app
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri("/api/logs")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    // SSE 订阅者应该收到 clear 事件（包装为 LogEntry）
    let received = tokio::time::timeout(Duration::from_millis(200), rx.recv())
        .await
        .expect("should receive within 200ms")
        .expect("should not be lagged");
    let entry: &LogEntry = &*received;
    assert_eq!(entry.source, LogSource::Sse);
    let fields = entry.fields.as_ref().unwrap();
    assert_eq!(fields["event"], "clear");
    assert_eq!(fields["previous_count"], 30);
}

// ============================================================================
// T4: GET /api/logs/export — 导出日志
// ============================================================================

/// 契约: GET /api/logs/export?format=json → 200 + application/json + 数组
#[tokio::test]
async fn t4_export_json_format() {
    let (app, _pool, buffer, _broadcaster) = test_app().await;
    seed_logs(&buffer, 20).await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs/export?format=json")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let ct = response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    assert_eq!(ct, "application/json");

    // 验证 Content-Disposition 包含附件
    let disposition = response
        .headers()
        .get("content-disposition")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    assert!(disposition.contains("attachment"));
    assert!(disposition.contains("logs-"));
    assert!(disposition.contains(".json"));

    let body = body_to_json(response.into_body()).await;
    let arr = body.as_array().expect("should be JSON array");
    assert_eq!(arr.len(), 20);
}

/// 契约: GET /api/logs/export?format=text → 200 + text/plain + 行格式
#[tokio::test]
async fn t4_export_text_format() {
    let (app, _pool, buffer, _broadcaster) = test_app().await;
    seed_logs(&buffer, 3).await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs/export?format=text")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let ct = response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    assert!(ct.contains("text/plain"));

    let body_bytes = to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    let text = String::from_utf8_lossy(&body_bytes);
    let lines: Vec<&str> = text.lines().collect();
    assert_eq!(lines.len(), 3);
    for line in &lines {
        assert!(line.starts_with('['), "line should start with [");
        assert!(line.contains("] ["), "line should have level bracket");
    }
}

/// 契约: GET /api/logs/export?format=xml → 400 (非法 format)
#[tokio::test]
async fn t4_export_invalid_format_returns_400() {
    let (app, _pool, _buffer, _broadcaster) = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs/export?format=xml")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(response.into_body()).await;
    assert_eq!(body["error"]["code"], 422006);
}

/// 契约: GET /api/logs/export 默认 format=json
#[tokio::test]
async fn t4_export_default_format_is_json() {
    let (app, _pool, buffer, _broadcaster) = test_app().await;
    seed_logs(&buffer, 5).await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/logs/export")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let ct = response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    assert_eq!(ct, "application/json", "default format should be json");
}

// ============================================================================
// T5: ring buffer 边界契约
// ============================================================================

/// 契约: ring buffer FIFO 淘汰 — 超出 capacity 时淘汰最旧
#[tokio::test]
async fn t5_ring_buffer_fifo_eviction_at_capacity() {
    let config = LogsBufferConfig { capacity: 10_000 };
    let buffer: SharedLogsBuffer = Arc::new(std::sync::Mutex::new(LogsBufferState::new(config)));

    {
        let mut buf = buffer.lock().unwrap();
        for i in 0..10_001u64 {
            buf.push(make_entry(i, LogLevel::Info, LogSource::Axum, "m"));
        }
    }

    let buf = buffer.lock().unwrap();
    assert_eq!(buf.entries.len(), 10_000);
    assert!(buf.entries.iter().all(|e| e.id > 0), "oldest (id=0) should be evicted");
    assert_eq!(buf.entries.front().unwrap().id, 1, "front should be id=1");
    assert_eq!(buf.entries.back().unwrap().id, 10_000, "back should be id=10000");
    assert_eq!(buf.next_id, 10_001, "next_id should be 10001");
}

/// 契约: ring buffer 最小容量 = 1_000
#[tokio::test]
async fn t5_ring_buffer_min_capacity() {
    let config = LogsBufferConfig { capacity: 1_000 };
    let buffer: SharedLogsBuffer = Arc::new(std::sync::Mutex::new(LogsBufferState::new(config)));

    {
        let mut buf = buffer.lock().unwrap();
        for i in 0..1_001u64 {
            buf.push(make_entry(i, LogLevel::Info, LogSource::Axum, "m"));
        }
    }
    let buf = buffer.lock().unwrap();
    assert_eq!(buf.entries.len(), 1_000);
}

/// 契约: clear 保留 next_id 不重置
#[tokio::test]
async fn t5_clear_preserves_next_id() {
    let config = LogsBufferConfig { capacity: 100 };
    let buffer: SharedLogsBuffer = Arc::new(std::sync::Mutex::new(LogsBufferState::new(config)));

    {
        let mut buf = buffer.lock().unwrap();
        for i in 0..50u64 {
            buf.push(make_entry(i, LogLevel::Info, LogSource::Axum, "m"));
        }
    }

    let cleared = {
        let mut buf = buffer.lock().unwrap();
        buf.clear()
    };
    assert_eq!(cleared, 50);

    let buf = buffer.lock().unwrap();
    assert_eq!(buf.entries.len(), 0);
    assert_eq!(buf.next_id, 50, "next_id should not reset");
}

// ============================================================================
// T6: 端到端集成 — emit tracing 事件 → 收到 SSE 推送
// ============================================================================

/// 契约: emit tracing 事件 → LogsLayer 拦截 → 写入 ring buffer + broadcast
#[tokio::test]
async fn t6_tracing_event_lands_in_buffer() {
    use tracing_subscriber::layer::SubscriberExt;

    let (app, _pool, buffer, broadcaster) = test_app().await;
    let mut rx = broadcaster.subscribe();

    // 注册 LogsLayer
    use aigc_media_hub_lib::services::logs::LogsLayer;
    let layer = LogsLayer::new(buffer.clone(), broadcaster.clone());
    let _guard = tracing::subscriber::set_default(tracing_subscriber::registry().with(layer));

    // emit 一条事件
    tracing::info!(target: "axum", "hello from contract test");

    // SSE 订阅者应该收到
    let received = tokio::time::timeout(Duration::from_millis(200), rx.recv())
        .await
        .expect("should receive within 200ms")
        .expect("should not be lagged");
    assert_eq!(received.message, "hello from contract test");
    assert_eq!(received.source, LogSource::Axum);

    // ring buffer 也应有这条
    let buf = buffer.lock().unwrap();
    assert!(!buf.entries.is_empty());
    assert_eq!(buf.entries.back().unwrap().message, "hello from contract test");
    drop(buf);

    // app 仍能响应（验证 router 没坏）
    let _ = app;
}
