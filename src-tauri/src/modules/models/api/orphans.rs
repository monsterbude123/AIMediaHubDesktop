// ── Orphans API ──
// GET  /api/v1/models/orphans           — 孤立模型列表 (file_path 不存在或 lifecycle_state='soft_deleted')
// POST /api/v1/models/orphans/cleanup   — 清理孤立记录（端点 6 / 契约 2.6）
//   200: { data: { deleted_count } }
//   400: 906009 未确认 / 906010 ids 为空

use crate::AppState;
use axum::{
    extract::State,
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;

pub async fn list_orphans(State(state): State<AppState>) -> Result<Response, Response> {
    // 简化: 查询 lifecycle_state='soft_deleted' 的模型 (B1 阶段孤儿判定降级)
    let rows: Vec<(i64, String, Option<String>, String, Option<String>)> = sqlx::query_as(
        "SELECT id, name, file_path, lifecycle_state, storage
         FROM models
         WHERE lifecycle_state = 'soft_deleted'
         ORDER BY updated_at DESC LIMIT 100",
    )
    .fetch_all(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    let items: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|(id, name, fp, lc, storage)| {
            json!({
                "id": id,
                "name": name,
                "file_path": fp,
                "lifecycle_state": lc,
                "storage": storage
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

/// POST /api/v1/models/orphans/cleanup — 清理孤立记录（端点 6 / 契约 2.6）
///
/// 200: { data: { deleted_count } }
/// 400: 906009 orphan cleanup requires confirmation (confirm != true)
/// 400: 906010 ids must not be empty
///
/// 行为：批量 DELETE models WHERE id IN (...) AND lifecycle_state='soft_deleted'
/// CASCADE 自动清理 4 张子表（capabilities/quality_scores/...）
pub async fn cleanup_orphans(
    State(state): State<AppState>,
    Json(body): Json<serde_json::Value>,
) -> Response {
    // 906009: 未确认
    let confirm = body
        .get("confirm")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    if !confirm {
        return error_response(
            StatusCode::BAD_REQUEST,
            906009,
            "orphan cleanup requires confirmation (pass confirm=true) (906009)",
        );
    }

    // 解析 ids 数组
    let ids: Vec<i64> = body
        .get("ids")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_i64())
                .filter(|&n| n > 0)
                .collect()
        })
        .unwrap_or_default();

    if ids.is_empty() {
        return error_response(
            StatusCode::BAD_REQUEST,
            906010,
            "ids must not be empty (906010)",
        );
    }

    // 批量删除（CASCADE 子表自动清理）
    // 仅删除 lifecycle_state='soft_deleted' 的孤儿记录，避免误删活跃 model
    let placeholders = std::iter::repeat("?")
        .take(ids.len())
        .collect::<Vec<_>>()
        .join(",");

    let sql = format!(
        "DELETE FROM models WHERE id IN ({placeholders}) AND lifecycle_state='soft_deleted'"
    );

    let mut query = sqlx::query(&sql);
    for id in &ids {
        query = query.bind(id);
    }

    match query.execute(&state.pool).await {
        Ok(result) => {
            let deleted = result.rows_affected() as i64;
            (
                StatusCode::OK,
                Json(json!({
                    "data": { "deleted_count": deleted },
                    "status": "ok"
                })),
            )
                .into_response()
        }
        Err(e) => error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            500,
            &format!("orphan cleanup failed: {e}"),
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
