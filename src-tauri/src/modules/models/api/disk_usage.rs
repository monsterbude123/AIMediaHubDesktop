// ── DiskUsage API ──
// GET /api/v1/disk-usage — 磁盘使用统计
// 200: { data: { total_bytes, by_storage: {hot: N, cold: N, ...}, by_type: {checkpoint: N, ...} } }

use crate::AppState;
use axum::{
    extract::State,
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use std::collections::HashMap;

pub async fn get_disk_usage(State(state): State<AppState>) -> Result<Response, Response> {
    // 聚合 file_size
    let rows: Vec<(Option<String>, Option<i64>)> = sqlx::query_as(
        "SELECT storage, file_size FROM models",
    )
    .fetch_all(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    let mut total_bytes: i64 = 0;
    let mut by_storage: HashMap<String, i64> = HashMap::new();
    let mut by_type: HashMap<String, i64> = HashMap::new();

    for (storage, size) in &rows {
        let sz = size.unwrap_or(0);
        total_bytes += sz;
        let s = storage.clone().unwrap_or_else(|| "hot".to_string());
        *by_storage.entry(s).or_insert(0) += sz;
    }

    // 按 model_type 聚合
    let type_rows: Vec<(Option<String>, Option<i64>)> = sqlx::query_as(
        "SELECT model_type, file_size FROM models",
    )
    .fetch_all(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;
    for (mt, size) in &type_rows {
        let sz = size.unwrap_or(0);
        let key = mt.clone().unwrap_or_else(|| "unknown".to_string());
        *by_type.entry(key).or_insert(0) += sz;
    }

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "total_bytes": total_bytes as u64,
                "by_storage": by_storage,
                "by_type": by_type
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
