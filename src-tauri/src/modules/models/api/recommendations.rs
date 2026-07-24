// ── Recommendations API ──
// GET    /api/v1/models/:id/recommendations — 获取推荐用途列表
// POST   /api/v1/models/:id/recommendations — 添加推荐用途
// DELETE /api/v1/models/:id/recommendations/:recId — 删除推荐用途
// 200 / 201 / 400(校验失败) / 404(模型不存在)

use crate::AppState;
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

#[derive(Debug, Deserialize)]
pub struct AddRecommendationBody {
    pub use_case: String,
    pub priority: Option<i64>,
    pub rationale: Option<String>,
    pub source: Option<String>,
}

pub async fn list_recommendations(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    let exists: Option<i64> =
        sqlx::query_scalar("SELECT id FROM models WHERE id = ?")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;
    if exists.is_none() {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("model not found: id={id}"),
        ));
    }

    let rows: Vec<(i64, String, i64, Option<String>, String, String)> = sqlx::query_as(
        "SELECT id, use_case, priority, rationale, source, created_at FROM recommendations WHERE model_id = ? ORDER BY priority DESC, id",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    let items: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|(rid, uc, pri, rationale, src, ctime)| {
            json!({
                "id": rid,
                "model_id": id,
                "use_case": uc,
                "priority": pri,
                "rationale": rationale,
                "source": src,
                "created_at": ctime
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

pub async fn add_recommendation(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Json(body): Json<AddRecommendationBody>,
) -> Result<Response, Response> {
    let exists: Option<i64> =
        sqlx::query_scalar("SELECT id FROM models WHERE id = ?")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;
    if exists.is_none() {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("model not found: id={id}"),
        ));
    }

    if body.use_case.is_empty() {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904012,
            "use_case must not be empty (904012)",
        ));
    }

    let priority = body.priority.unwrap_or(0).clamp(0, 10);
    let source = body.source.unwrap_or_else(|| "user".to_string());

    sqlx::query(
        "INSERT INTO recommendations (model_id, use_case, priority, rationale, source, created_at)
         VALUES (?, ?, ?, ?, ?, datetime('now'))",
    )
    .bind(id)
    .bind(&body.use_case)
    .bind(priority)
    .bind(&body.rationale)
    .bind(&source)
    .execute(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "data": {
                "model_id": id,
                "use_case": body.use_case,
                "priority": priority,
                "source": source,
                "status": "created"
            }
        })),
    )
        .into_response())
}

pub async fn delete_recommendation(
    State(state): State<AppState>,
    Path((id, rec_id)): Path<(i64, i64)>,
) -> Result<Response, Response> {
    let exists: Option<i64> =
        sqlx::query_scalar("SELECT id FROM models WHERE id = ?")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;
    if exists.is_none() {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("model not found: id={id}"),
        ));
    }

    let result = sqlx::query("DELETE FROM recommendations WHERE id = ? AND model_id = ?")
        .bind(rec_id)
        .bind(id)
        .execute(&state.pool)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    if result.rows_affected() == 0 {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("recommendation not found: id={rec_id} for model {id}"),
        ));
    }

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "deleted": true,
                "id": rec_id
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
