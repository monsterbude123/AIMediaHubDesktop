// ── ScanHistory API ──
// GET /api/v1/scan-history — 扫描历史列表
// 200: { data: { items: [...], total } }

use crate::AppState;
use axum::{
    extract::State,
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;

pub async fn list_scan_history(State(state): State<AppState>) -> Result<Response, Response> {
    let rows: Vec<(
        i64,
        String,
        String,
        i64,
        i64,
        i64,
        i64,
        f64,
        String,
        Option<String>,
        String,
        Option<String>,
    )> = sqlx::query_as(
        "SELECT id, scan_id, root_path, models_found, models_added, models_updated, models_removed,
                duration_sec, status, error_message, started_at, completed_at
         FROM scan_history ORDER BY started_at DESC LIMIT 100",
    )
    .fetch_all(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    let items: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|(id, sid, root, found, added, updated, removed, dur, status, err, started, completed)| {
            json!({
                "id": id,
                "scan_id": sid,
                "root_path": root,
                "models_found": found,
                "models_added": added,
                "models_updated": updated,
                "models_removed": removed,
                "duration_sec": dur,
                "status": status,
                "error_message": err,
                "started_at": started,
                "completed_at": completed
            })
        })
        .collect();

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "items": items,
                "total": items.len()
            },
            "status": "ok"
        })),
    )
        .into_response())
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
