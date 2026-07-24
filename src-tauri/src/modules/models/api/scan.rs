// ── Scan API (闭环 A) ──
//
// Phase B Step 1.5: start_scan 现在真实 spawn scan_paths 在后台执行
// - 返回 202 Accepted + scan_id (前端可订阅 SSE 接收进度)
// - 后台任务逐 path 调用 scan_paths → walkdir + BLAKE3 + 入库 + 推 SSE 事件
// - 任何 spawn 内的错误走 svc.emit_error() → SSE Error 事件, 不影响 202 响应
//
// ponytail: 复用 ScannerService 既有的 scan_paths 真实实现 | 触发条件: B4 引入 MetadataEnrichService
// 添加日期: 2026-07-14

use crate::AppState;
use crate::modules::models::events::emit;
use crate::modules::models::services::scanner_service::{ScanRequest, ScannerService};
use axum::{
    extract::State,
    http::StatusCode,
    response::sse::Sse,
    response::{IntoResponse, Response},
    Json,
};
use futures::stream::{self, Stream, StreamExt};
use serde_json::json;
use std::convert::Infallible;
use std::time::Duration;

/// POST /api/v1/models/scan
///
/// 200/202: 成功
/// 400: 路径为空(902002)/路径不存在(902003)
pub async fn start_scan(
    State(state): State<AppState>,
    Json(body): Json<serde_json::Value>,
) -> Response {
    let paths: Vec<String> = body
        .get("paths")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|p| p.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();

    if paths.is_empty() {
        return error_response(
            StatusCode::BAD_REQUEST,
            902002,
            "paths must not be empty (902002)",
        );
    }

    let svc = ScannerService::new(state.pool.clone(), state.scan_event_tx.clone());

    // 902003: 路径不存在或不是目录
    for path in &paths {
        let p = std::path::Path::new(path);
        if !p.exists() || !p.is_dir() {
            return error_response(
                StatusCode::BAD_REQUEST,
                902003,
                &format!("scan path not found or not a directory (902003): {path}"),
            );
        }
    }

    let resp = match svc.start_scan(ScanRequest { paths: paths.clone() }).await {
        Ok(r) => r,
        Err(e) => {
            // start_scan 内部 err 都转 400
            return error_response(StatusCode::BAD_REQUEST, 902002, &e);
        }
    };

    // ── B1.5: 异步触发真实 scan_paths ──
    let svc_bg = svc.clone();
    let session_id = resp.scan_id.clone();
    let paths_bg = paths.clone();
    tokio::spawn(async move {
        for (idx, path) in paths_bg.iter().enumerate() {
            let path_scan_id = if paths_bg.len() == 1 {
                session_id.clone()
            } else {
                format!("{session_id}-{idx}")
            };
            if let Err(e) = svc_bg.scan_paths(&path_scan_id, path).await {
                svc_bg.emit_error(&path_scan_id, path, &e);
            }
        }
    });

    emit::emit_model_created(emit::ModelEventPayload {
        task_id: resp.scan_id.clone(),
        module_kind: "model".to_string(),
        status: Some("pending".to_string()),
        progress: Some(0.0),
        name: Some(format!(
            "扫描 {} 个路径",
            body.get("paths")
                .and_then(|p| p.as_array().map(|a| a.len()))
                .unwrap_or(0)
        )),
        priority: Some("normal".to_string()),
        created_at: Some(chrono::Utc::now().to_rfc3339()),
        error_message: None,
    });

    (
        StatusCode::ACCEPTED,
        Json(json!({
            "data": {
                "scan_id": resp.scan_id,
                "status": resp.status,
                "message": resp.message
            },
            "status": "accepted"
        })),
    )
        .into_response()
}

/// GET /api/v1/models/scan/stream (SSE heartbeat)
pub async fn scan_stream() -> Sse<impl Stream<Item = Result<axum::response::sse::Event, Infallible>>>
{
    let stream = stream::repeat_with(|| {
        Ok::<_, Infallible>(axum::response::sse::Event::default().data(": heartbeat\n\n"))
    })
    .take(3);

    Sse::new(stream).keep_alive(
        axum::response::sse::KeepAlive::new()
            .interval(Duration::from_secs(30)),
    )
}

/// POST /api/v1/models/scan/stop — 停止扫描（端点 3 / 契约 2.3）
///
/// 200: { "data": { "status": "stopping" } }
/// 404: 902007 scan_id 不存在
///
/// 策略：将 scan_history.status 置为 'cancelled'，后台 scan_paths 循环每批开始
/// 前轮询该字段，检测到 'cancelled' 即退出循环并发送 ScanEvent::Stopped
pub async fn stop_scan(
    State(state): State<AppState>,
    Json(body): Json<serde_json::Value>,
) -> Response {
    let scan_id = body
        .get("scan_id")
        .and_then(|v| v.as_str())
        .map(String::from);

    let scan_id = match scan_id {
        Some(s) if !s.is_empty() => s,
        _ => {
            return error_response(
                StatusCode::BAD_REQUEST,
                902002,
                "scan_id must not be empty (902002)",
            );
        }
    };

    // 检查 scan_id 是否存在（精确 + 前缀匹配，多路径场景下 scan_id 可能为 scan-xxx-0/1/2）
    let exists: Option<(String,)> = sqlx::query_as(
        "SELECT status FROM scan_history WHERE scan_id = ? OR scan_id LIKE ? LIMIT 1",
    )
    .bind(&scan_id)
    .bind(format!("{scan_id}%"))
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))
    .unwrap_or(None);

    if exists.is_none() {
        return error_response(
            StatusCode::NOT_FOUND,
            902007,
            &format!("scan_id not found: {scan_id} (902007)"),
        );
    }

    // 标记所有匹配 scan_id（包含 scan-xxx-N 子扫描）为 cancelled
    let result = sqlx::query(
        "UPDATE scan_history SET status='cancelled', completed_at=COALESCE(completed_at, datetime('now')) \
         WHERE (scan_id = ? OR scan_id LIKE ?) AND status NOT IN ('completed', 'cancelled')",
    )
    .bind(&scan_id)
    .bind(format!("{scan_id}%"))
    .execute(&state.pool)
    .await;

    match result {
        Ok(_) => (
            StatusCode::OK,
            Json(json!({
                "data": { "status": "stopping" },
                "status": "ok"
            })),
        )
            .into_response(),
        Err(e) => error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            500,
            &format!("scan_history update failed: {e}"),
        ),
    }
}

fn error_response(status: StatusCode, code: i64, message: &str) -> Response {
    (
        status,
        Json(json!({
            "error": {
                "code": code,
                "message": message
            },
            "status": "error"
        })),
    )
        .into_response()
}
