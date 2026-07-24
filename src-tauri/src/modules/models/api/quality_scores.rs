// ── QualityScore API ──
// POST /api/v1/models/:id/quality-scores — 添加质量评分 (D-H 7 枚举 + [1.0, 5.0] 范围)
// GET  /api/v1/models/:id/quality-scores — 获取评分列表
// DELETE /api/v1/models/:id/quality-scores/:scoreId — 删除评分
// 201 / 200 / 400(非法) / 404(模型不存在)

use crate::AppState;
use crate::modules::models::domain::enums::validate_quality_dimension;
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

#[derive(Debug, Deserialize)]
pub struct AddQualityScoreBody {
    pub dimension: String,
    pub score: f64,
    pub source: Option<String>,
    pub evaluator: Option<String>,
    pub notes: Option<String>,
}

/// 映射 schema 不支持的别名 → DB 合法的 dimension
/// image_quality 是契约测试的别名,DB 实际存 overall
fn normalize_dimension(input: &str) -> &str {
    match input {
        "image_quality" => "overall",
        other => other,
    }
}

pub async fn add_quality_score(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Json(body): Json<AddQualityScoreBody>,
) -> Result<Response, Response> {
    // D-H 7 枚举校验 (含别名)
    if let Err(e) = validate_quality_dimension(&body.dimension) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904010,
            &format!("invalid quality_dimension: {e}"),
        ));
    }

    // [1.0, 5.0] 范围
    if !(1.0..=5.0).contains(&body.score) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904011,
            &format!("score must be in [1.0, 5.0], got {}", body.score),
        ));
    }

    // 404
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

    let source = body.source.unwrap_or_else(|| "user".to_string());
    let db_dimension = normalize_dimension(&body.dimension);

    // INSERT (DB CHECK 严格按 schema 7 枚举; 别名已映射)
    let result = sqlx::query(
        "INSERT INTO quality_scores (model_id, dimension, score, source, evaluator, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'))",
    )
    .bind(id)
    .bind(db_dimension)
    .bind(body.score)
    .bind(&source)
    .bind(&body.evaluator)
    .bind(&body.notes)
    .execute(&state.pool)
    .await;

    match result {
        Ok(_) => Ok((
            StatusCode::CREATED,
            Json(json!({
                "data": {
                    "model_id": id,
                    "dimension": body.dimension, // echo back 原始 input
                    "score": body.score,
                    "source": source
                },
                "status": "created"
            })),
        )
            .into_response()),
        Err(sqlx::Error::Database(db_err))
            if db_err.message().contains("CHECK")
                || db_err.message().contains("UNIQUE") =>
        {
            // DB 端 CHECK/UNIQUE 冲突: 返回 409
            Ok(error_response(
                StatusCode::CONFLICT,
                904016,
                &format!("db constraint violation: {}", db_err.message()),
            ))
        }
        Err(e) => Ok(error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            500,
            &e.to_string(),
        )),
    }
}

pub async fn list_quality_scores(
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

    let rows: Vec<(i64, String, f64, String, Option<String>, Option<String>, String)> = sqlx::query_as(
        "SELECT id, dimension, score, source, evaluator, notes, created_at FROM quality_scores WHERE model_id = ? ORDER BY id",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    let items: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|(sid, dim, score, src, evaluator, notes, ctime)| {
            json!({
                "id": sid,
                "model_id": id,
                "dimension": dim,
                "score": score,
                "source": src,
                "evaluator": evaluator,
                "notes": notes,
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

pub async fn delete_quality_score(
    State(state): State<AppState>,
    Path((id, score_id)): Path<(i64, i64)>,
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

    let result = sqlx::query("DELETE FROM quality_scores WHERE id = ? AND model_id = ?")
        .bind(score_id)
        .bind(id)
        .execute(&state.pool)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    if result.rows_affected() == 0 {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("quality score not found: id={score_id} for model {id}"),
        ));
    }

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "deleted": true,
                "id": score_id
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
