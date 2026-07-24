// ── 09-model-management SSE 真实订阅测试 (V4-A) ──
// 验证 events_sse.rs 真正订阅 state.scan_event_tx 并把 ScanEvent 翻译成 model.* SSE 事件
//
// RED (修复前): events_sse.rs 是 mock heartbeat,推 ScanEvent::Progress 后 SSE 流不出 model.progress 事件
// GREEN (修复后): 推 ScanEvent::Progress(0, 2) → SSE 流包含 "event: model.progress" + "data: {\"task_id\":..,\"scanned\":0,\"total\":2,...}"
//
// Authority: docs/specs/changes/09-model-management/buglist.md V4-A 缺陷 A
// 添加日期: 2026-07-15

use axum::body::Body;
use axum::http::{Request, StatusCode};
use sqlx::SqlitePool;
use tokio::sync::broadcast;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::models::scanner::{
    ScanCompletedSummary, ScanErrorSummary, ScanEvent, ScanStatus, ScannerProgress,
};
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

// ── Test Harness ──

async fn test_app_with_tx() -> (axum::Router, broadcast::Sender<ScanEvent>, SqlitePool) {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();

    // Seed tag_categories for compatibility
    sqlx::query("INSERT OR IGNORE INTO tag_categories (key, name, scope, sort_order) VALUES ('model_tag', '模型标签', 'system', 100)")
        .execute(&pool)
        .await
        .unwrap();

    let config = AppConfig::default();
    let (scan_event_tx, _) = broadcast::channel::<ScanEvent>(256);
    let tx_for_test = scan_event_tx.clone();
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
    (api::build_router(state), tx_for_test, pool)
}

/// 收集 SSE 响应体:用 tokio::time::timeout + 读 frame 直至拿到 1 个 event 行或超时
async fn collect_sse_body(body: Body, max_wait_ms: u64) -> String {
    use axum::body::to_bytes;
    use futures::StreamExt;
    use std::time::Duration;
    // 1) 把 body 转 stream, 持续 poll 到拿到非空字节或超时
    let mut stream = body.into_data_stream();
    let mut buf: Vec<u8> = Vec::new();
    let deadline = std::time::Instant::now() + Duration::from_millis(max_wait_ms);
    while std::time::Instant::now() < deadline {
        let remaining = deadline.saturating_duration_since(std::time::Instant::now());
        match tokio::time::timeout(remaining, stream.next()).await {
            Ok(Some(Ok(chunk))) => {
                buf.extend_from_slice(&chunk);
                // 已看到 "event: model." 即可提前返回,避免超时
                let s = String::from_utf8_lossy(&buf);
                if s.contains("event: model.") {
                    return s.to_string();
                }
            }
            Ok(Some(Err(e))) => panic!("body stream error: {e}"),
            Ok(None) => break, // stream 结束
            Err(_) => break,   // 超时
        }
    }
    // 兜底:把 to_bytes 用来 force 拿全部
    let body2 = Body::from(buf.clone());
    let _ = to_bytes(body2, 8192).await;
    String::from_utf8_lossy(&buf).to_string()
}

#[tokio::test]
async fn v4a_sse_progress_event_pushed_with_scanned_total() {
    let (app, tx, _pool) = test_app_with_tx().await;

    // 启动 SSE 订阅 (oneshot 内部 poll body)
    let req = Request::builder()
        .method("GET")
        .uri("/api/v1/events/model")
        .header("accept", "text/event-stream")
        .body(Body::empty())
        .unwrap();

    let app_clone = app.clone();
    let response_fut = tokio::spawn(async move {
        // 用 try_collect 一段字节然后 cancel
        let resp = app_clone.oneshot(req).await.unwrap();
        let status = resp.status();
        let body = resp.into_body();
        // 给订阅留出 200ms 让 handler 进入 loop, 然后推 1 个事件
        tokio::time::sleep(std::time::Duration::from_millis(200)).await;
        let _ = tx.send(ScanEvent::Progress(ScannerProgress {
            scan_id: "scan-v4a-001".to_string(),
            mount_id: String::new(),
            current_file: Some("a.safetensors".to_string()),
            scanned: 0,
            total: 2,
            status: ScanStatus::Progress,
        }));
        // 等事件流出来
        let s = collect_sse_body(body, 3000).await;
        (status, s)
    });

    let (status, body_str) = response_fut.await.expect("join error");
    assert_eq!(status, StatusCode::OK);
    // V4-A GREEN 证据: SSE 流必须含 model.progress event + 真实 scanned/total
    assert!(
        body_str.contains("event: model.progress"),
        "SSE must contain 'event: model.progress', got body: {body_str}"
    );
    assert!(
        body_str.contains("\"taskId\":\"scan-v4a-001\""),
        "SSE data must include taskId, got body: {body_str}"
    );
    assert!(
        body_str.contains("\"scanned\":0") && body_str.contains("\"total\":2"),
        "SSE data must include scanned=0,total=2, got body: {body_str}"
    );
    assert!(
        body_str.contains("\"current_file\":\"a.safetensors\""),
        "SSE data must include current_file, got body: {body_str}"
    );
}

#[tokio::test]
async fn v4a_sse_completed_event_pushed_with_summary_stats() {
    let (app, tx, _pool) = test_app_with_tx().await;

    let req = Request::builder()
        .method("GET")
        .uri("/api/v1/events/model")
        .header("accept", "text/event-stream")
        .body(Body::empty())
        .unwrap();

    let app_clone = app.clone();
    let response_fut = tokio::spawn(async move {
        let resp = app_clone.oneshot(req).await.unwrap();
        let status = resp.status();
        let body = resp.into_body();
        tokio::time::sleep(std::time::Duration::from_millis(200)).await;
        let _ = tx.send(ScanEvent::Completed(ScanCompletedSummary {
            scan_id: "scan-v4a-002".to_string(),
            mount_id: String::new(),
            status: "completed".to_string(),
            scanned: 26,
            new: 26,
            updated: 0,
            skipped: 0,
            orphans_cleaned: 0,
            duration_ms: 1234,
        }));
        let s = collect_sse_body(body, 3000).await;
        (status, s)
    });

    let (status, body_str) = response_fut.await.expect("join error");
    assert_eq!(status, StatusCode::OK);
    assert!(
        body_str.contains("event: model.completed"),
        "SSE must contain 'event: model.completed', got body: {body_str}"
    );
    assert!(
        body_str.contains("\"scanned\":26"),
        "SSE data must include scanned=26, got body: {body_str}"
    );
    assert!(
        body_str.contains("\"skipped\":0") && body_str.contains("\"errors\":0"),
        "SSE data must include skipped/errors defaults, got body: {body_str}"
    );
}

#[tokio::test]
async fn v4a_sse_error_event_pushed_as_model_failed() {
    let (app, tx, _pool) = test_app_with_tx().await;

    let req = Request::builder()
        .method("GET")
        .uri("/api/v1/events/model")
        .header("accept", "text/event-stream")
        .body(Body::empty())
        .unwrap();

    let app_clone = app.clone();
    let response_fut = tokio::spawn(async move {
        let resp = app_clone.oneshot(req).await.unwrap();
        let status = resp.status();
        let body = resp.into_body();
        tokio::time::sleep(std::time::Duration::from_millis(200)).await;
        let _ = tx.send(ScanEvent::Error(ScanErrorSummary {
            scan_id: "scan-v4a-003".to_string(),
            mount_id: String::new(),
            error: "BLAKE3 IO error: disk full".to_string(),
            error_code: 101006,
            scanned: 0,
        }));
        let s = collect_sse_body(body, 3000).await;
        (status, s)
    });

    let (status, body_str) = response_fut.await.expect("join error");
    assert_eq!(status, StatusCode::OK);
    assert!(
        body_str.contains("event: model.failed"),
        "SSE must contain 'event: model.failed', got body: {body_str}"
    );
    assert!(
        body_str.contains("\"errorCode\":101006") || body_str.contains("\"error_code\":101006"),
        "SSE data must include errorCode=101006, got body: {body_str}"
    );
}
