// ── 21 SSE model.* events endpoint (V4-A 真实订阅) ──
//
// V4-A 修复 (2026-07-15): 之前是 mock heartbeat, 现在真正订阅 state.scan_event_tx
//   并把 ScanEvent (scan:*) 翻译成 model.* 事件名 (对齐 useModelScanSse.ts:148-158 EVENTS 表)
//
// 事件映射:
//   ScanEvent::Started  → SSE event: model.created   (data: { taskId, status:'pending', progress:0, name })
//   ScanEvent::Progress → SSE event: model.progress  (data: { taskId, scanned, total, current_file, status })
//   ScanEvent::Completed→ SSE event: model.completed (data: { taskId, status:'completed', payload:{scanned,skipped,errors} })
//   ScanEvent::Error    → SSE event: model.failed    (data: { taskId, status:'failed', errorMessage, errorCode })
//   ScanEvent::Stopped  → SSE event: model.cancelled (data: { taskId, status:'cancelled' })
//
// 模式复用 src/api/events.rs plugin_events (BroadcastStream + filter_map)
//
// 添加日期: 2026-07-15

use crate::models::scanner::ScanEvent;
use crate::AppState;
use axum::extract::State;
use axum::response::sse::{Event, KeepAlive, Sse};
use futures::stream::Stream;
use std::convert::Infallible;
use std::time::Duration;
use tokio_stream::wrappers::BroadcastStream;
use tokio_stream::StreamExt;

/// GET /api/v1/events/archive — 归档进度 SSE
pub async fn archive_events(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let rx = state.scan_event_tx.subscribe();

    let stream = BroadcastStream::new(rx).filter_map(|result| match result {
        Ok(event) => {
            let sse_event = match event {
                ScanEvent::Progress(p) => {
                    if !p.scan_id.starts_with("archive-") {
                        return None;
                    }
                    Event::default()
                        .event("archive.progress")
                        .data(
                            serde_json::json!({
                                "taskId": p.scan_id,
                                "scanned": p.scanned,
                                "total": p.total,
                                "currentFile": p.current_file,
                                "status": "archiving",
                            })
                            .to_string(),
                        )
                }
                ScanEvent::Completed(s) => {
                    if !s.scan_id.starts_with("archive-") {
                        return None;
                    }
                    Event::default()
                        .event("archive.completed")
                        .data(
                            serde_json::json!({
                                "taskId": s.scan_id,
                                "status": "completed",
                                "payload": {
                                    "archived": s.scanned,
                                    "skipped": s.skipped,
                                    "errors": 0_u32,
                                },
                                "completedAt": chrono::Utc::now().to_rfc3339(),
                            })
                            .to_string(),
                        )
                }
                ScanEvent::Error(e) => {
                    if !e.scan_id.starts_with("archive-") {
                        return None;
                    }
                    Event::default()
                        .event("archive.failed")
                        .data(
                            serde_json::json!({
                                "taskId": e.scan_id,
                                "status": "failed",
                                "errorMessage": e.error,
                                "errorCode": e.error_code,
                            })
                            .to_string(),
                        )
                }
                _ => return None,
            };
            Some(Ok(sse_event))
        }
        Err(_) => None,
    });

    Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(30))
            .text("heartbeat"),
    )
}

/// GET /api/v1/events/model — 09 模块 SSE 命名空间 (订阅 scan_event_tx)
pub async fn model_events(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let rx = state.scan_event_tx.subscribe();

    let stream = BroadcastStream::new(rx).filter_map(|result| match result {
        Ok(event) => {
            let sse_event = match event {
                ScanEvent::Started {
                    scan_id,
                    mount_name,
                    timestamp,
                    ..
                } => Event::default()
                    .event("model.created")
                    .data(
                        serde_json::json!({
                            "taskId": scan_id,
                            "moduleKind": "model",
                            "status": "pending",
                            "progress": 0.0,
                            "name": format!("扫描 {mount_name}"),
                            "createdAt": timestamp,
                        })
                        .to_string(),
                    ),
                ScanEvent::Progress(p) => Event::default()
                    .event("model.progress")
                    .data(
                        serde_json::json!({
                            "taskId": p.scan_id,
                            "scanned": p.scanned,
                            "total": p.total,
                            "current_file": p.current_file,
                            "status": "scanning",
                        })
                        .to_string(),
                    ),
                ScanEvent::Completed(s) => Event::default()
                    .event("model.completed")
                    .data(
                        serde_json::json!({
                            "taskId": s.scan_id,
                            "status": "completed",
                            "payload": {
                                "scanned": s.scanned,
                                "skipped": s.skipped,
                                "errors": 0_u32,
                            },
                            "completedAt": chrono::Utc::now().to_rfc3339(),
                        })
                        .to_string(),
                    ),
                ScanEvent::Error(e) => Event::default()
                    .event("model.failed")
                    .data(
                        serde_json::json!({
                            "taskId": e.scan_id,
                            "status": "failed",
                            "errorMessage": e.error,
                            "errorCode": e.error_code,
                        })
                        .to_string(),
                    ),
                ScanEvent::Stopped { scan_id, status, .. } => Event::default()
                    .event("model.cancelled")
                    .data(
                        serde_json::json!({
                            "taskId": scan_id,
                            "status": status,
                        })
                        .to_string(),
                    ),
            };
            Some(Ok(sse_event))
        }
        // BroadcastStream 在 Lagged 错误时返回 Err(RecvError); 跳过即可
        Err(_) => None,
    });

    Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(30))
            .text("heartbeat"),
    )
}
