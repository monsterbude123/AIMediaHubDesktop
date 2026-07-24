// ── Capability API ──
// POST /api/v1/models/:id/capabilities — 添加能力 (D-F 14 枚举)
// GET  /api/v1/models/:id/capabilities — 获取能力列表
// DELETE /api/v1/models/:id/capabilities/:capId — 删除能力
// 201 / 200 / 409(重复) / 400(非法能力) / 404(模型不存在)

use crate::AppState;
use crate::modules::models::domain::enums::validate_capability;
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

#[derive(Debug, Deserialize)]
pub struct AddCapabilityBody {
    pub capability: String,
    pub confidence: Option<f64>,
}

pub async fn add_capability(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Json(body): Json<AddCapabilityBody>,
) -> Result<Response, Response> {
    // D-F 14 枚举校验
    if let Err(e) = validate_capability(&body.capability) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904008,
            &format!("invalid capability: {} (904008)", e),
        ));
    }

    let confidence = body.confidence.unwrap_or(1.0).clamp(0.0, 1.0);

    // 404: 模型不存在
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

    // 409: UNIQUE(model_id, capability) 冲突
    let result = sqlx::query(
        "INSERT INTO capabilities (model_id, capability, confidence, source, created_at)
         VALUES (?, ?, ?, 'manual', datetime('now'))",
    )
    .bind(id)
    .bind(&body.capability)
    .bind(confidence)
    .execute(&state.pool)
    .await;

    match result {
        Ok(_) => Ok((
            StatusCode::CREATED,
            Json(json!({
                "data": {
                    "model_id": id,
                    "capability": body.capability,
                    "confidence": confidence,
                    "source": "manual"
                },
                "status": "created"
            })),
        )
            .into_response()),
        Err(sqlx::Error::Database(db_err)) if db_err.code().as_deref() == Some("2067")
            || db_err.message().contains("UNIQUE") =>
        {
            Ok(error_response(
                StatusCode::CONFLICT,
                904009,
                &format!(
                    "capability '{}' already exists for model {id} (904009)",
                    body.capability
                ),
            ))
        }
        Err(e) => Ok(error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            500,
            &e.to_string(),
        )),
    }
}

pub async fn list_capabilities(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    // 404: 模型不存在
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

    let rows: Vec<(i64, String, f64, String, String)> = sqlx::query_as(
        "SELECT id, capability, confidence, source, created_at FROM capabilities WHERE model_id = ? ORDER BY id",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    let items: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|(cid, cap, conf, src, ctime)| {
            json!({
                "id": cid,
                "model_id": id,
                "capability": cap,
                "confidence": conf,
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

pub async fn delete_capability(
    State(state): State<AppState>,
    Path((id, cap_id)): Path<(i64, i64)>,
) -> Result<Response, Response> {
    // 404: 模型不存在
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

    let result = sqlx::query("DELETE FROM capabilities WHERE id = ? AND model_id = ?")
        .bind(cap_id)
        .bind(id)
        .execute(&state.pool)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    if result.rows_affected() == 0 {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("capability not found: id={cap_id} for model {id}"),
        ));
    }

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "deleted": true,
                "id": cap_id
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
