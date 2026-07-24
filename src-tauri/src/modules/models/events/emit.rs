// ── 09-model-management SSE 事件 emit 函数 (V4-A 标记为已迁移) ──
//
// V4-A 修复 (2026-07-15): 之前 emit_model_* 是 Phase A mock-only (tracing 日志,不实际推送)。
//   现在 ScanEvent 由 scanner_service.rs 通过 self.event_tx.send 真实推 broadcast channel,
//   SSE 订阅者 (events_sse::model_events) 通过 state.scan_event_tx.subscribe() 接收。
//
//   本文件保留为兼容层:函数签名 + tracing 日志保留, 不再直接推送 (由 scanner_service 接管)。
//   防止 21 接入层 (start_scan) import 这些函数时编译失败。
//
// ponytail: 真实事件源在 scanner_service.rs:217/247/434 | 触发条件: 09 模块整体迁出 21 接入
// 添加日期: 2026-07-15

use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelEventPayload {
    pub task_id: String,
    pub module_kind: String, // "model"
    pub status: Option<String>,
    pub progress: Option<f64>,
    pub name: Option<String>,
    pub priority: Option<String>,
    pub created_at: Option<String>,
    pub error_message: Option<String>,
}

/// B4-2: model.enriched 事件 payload (后台 enrich 完成后推送)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelEnrichedPayload {
    pub scan_id: String,
    pub model_id: i64,
    pub file_path: String,
    pub model_type: String,
    pub framework: String,
    pub model_family: Option<String>,
    pub base_model: Option<String>,
    pub timestamp: String,
}

// V4-A: 8 SSE 事件函数已由 scanner_service.rs 接管真实推送
// (调用方: emit::emit_model_created 仍可 import,但仅做 tracing 日志,真正事件由 broadcast channel 推)

/// V4-A: 仅 logging,事件已由 scanner_service.rs 推
pub fn emit_model_created(payload: ModelEventPayload) {
    tracing::info!(target: "model_events", "model.created: {:?}", payload);
}

/// V4-A: 仅 logging,事件已由 scanner_service.rs 推 ScanEvent::Progress
pub fn emit_model_progress(payload: ModelEventPayload) {
    tracing::debug!(target: "model_events", "model.progress: {:?}", payload);
}

/// V4-A: 仅 logging
pub fn emit_model_status(payload: ModelEventPayload) {
    tracing::debug!(target: "model_events", "model.status: {:?}", payload);
}

/// V4-A: 仅 logging,事件已由 scanner_service.rs 推 ScanEvent::Completed
pub fn emit_model_completed(payload: ModelEventPayload) {
    tracing::info!(target: "model_events", "model.completed: {:?}", payload);
}

/// V4-A: 仅 logging,事件已由 scanner_service.rs 推 ScanEvent::Error
pub fn emit_model_failed(payload: ModelEventPayload) {
    tracing::warn!(target: "model_events", "model.failed: {:?}", payload);
}

/// V4-A: 仅 logging
pub fn emit_model_cancelled(payload: ModelEventPayload) {
    tracing::info!(target: "model_events", "model.cancelled: {:?}", payload);
}

/// V4-A: 仅 logging
pub fn emit_model_paused(payload: ModelEventPayload) {
    tracing::info!(target: "model_events", "model.paused: {:?}", payload);
}

/// V4-A: 仅 logging
pub fn emit_model_batch_update(payloads: Vec<ModelEventPayload>) {
    tracing::info!(target: "model_events", "model.batch-update: {} tasks", payloads.len());
}

/// B4-2: emit model.enriched 事件 (21 接入)
pub fn emit_model_enriched(payload: ModelEnrichedPayload) {
    tracing::info!(
        target: "model_events",
        "model.enriched: scan_id={} model_id={} type={}",
        payload.scan_id, payload.model_id, payload.model_type
    );
}

/// 创建 mock task_id（Phase A 用于测试）
pub fn new_task_id() -> String {
    format!("mock-{}", Uuid::new_v4().simple())
}
