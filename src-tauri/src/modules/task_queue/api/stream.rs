// ── SSE 单任务进度流 + T23-A 全平台进度流 ──
//
// GET /api/v1/aigc/stream/{id} — 单 task 订阅
// GET /api/v1/aigc/stream       — 全平台订阅 (T23-A 新增,无 :id)
//
// 两者并行:per-task 端点保留 T22-A 兼容性,global 端点供前端订阅全平台任务状态

use crate::AppState;
use axum::extract::{Path, State};
use axum::response::sse::{Event, KeepAlive, Sse};
use futures::stream::Stream;
use std::convert::Infallible;
use std::time::Duration;
use tokio_stream::wrappers::BroadcastStream;
use tokio_stream::StreamExt;

/// GET /api/v1/aigc/stream/{id} — 单任务 SSE 流 (T22-A 既有)
pub async fn stream_task(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let rx = state.sse_broadcaster.subscribe(&id).await;

    let stream = BroadcastStream::new(rx).filter_map(|result| match result {
        Ok(event) => {
            let json = serde_json::to_string(&event).unwrap_or_else(|_| "{}".to_string());
            Some(Ok(Event::default()
                .event("task_event")
                .id(event.task_id.clone())
                .data(json)))
        }
        Err(_) => None,
    });

    Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(30))
            .text("heartbeat"),
    )
}

/// GET /api/v1/aigc/stream — 全平台 SSE 流 (T23-A 新增,无 :id)
///
/// 订阅所有 aigc_tasks 状态变化,供前端 useTaskPlatformSse 等使用
/// SSE 格式: `event: task.change\ndata: {TaskEvent JSON}\n\n`
pub async fn stream_all(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let rx = state.sse_broadcaster.subscribe_global();

    let stream = BroadcastStream::new(rx).filter_map(|result| match result {
        Ok(event) => {
            let json = serde_json::to_string(&event).unwrap_or_else(|_| "{}".to_string());
            Some(Ok(Event::default()
                .event("task.change")
                .id(event.task_id.clone())
                .data(json)))
        }
        Err(_) => None,
    });

    Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(15))
            .text("heartbeat"),
    )
}
