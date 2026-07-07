use crate::services::plugin_registry::PluginEvent;
use crate::AppState;
use axum::extract::State;
use axum::response::sse::{Event, KeepAlive, Sse};
use futures::stream::Stream;
use std::convert::Infallible;
use std::time::Duration;
use tokio_stream::wrappers::BroadcastStream;
use tokio_stream::StreamExt;

/// GET /api/v1/events/plugin — 插件事件流（SSE）
///
/// - 每 30 秒发送 heartbeat
/// - 桥接 broadcast channel 的 plugin:enabled / plugin:disabled 事件
pub async fn plugin_events(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let registry = state.plugin_registry.read().await;
    let rx = registry.broadcast_sender().subscribe();
    drop(registry);

    let stream = BroadcastStream::new(rx).filter_map(|result| {
        match result {
            Ok(event) => {
                let sse_event = match event {
                    PluginEvent::Enabled { plugin_id } => Event::default()
                        .event("plugin:enabled")
                        .data(serde_json::json!({ "plugin_id": plugin_id }).to_string()),
                    PluginEvent::Disabled { plugin_id } => Event::default()
                        .event("plugin:disabled")
                        .data(serde_json::json!({ "plugin_id": plugin_id }).to_string()),
                };
                Some(Ok(sse_event))
            }
            Err(_) => None,
        }
    });

    Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(30))
            .text("heartbeat"),
    )
}
