// ── Dependencies API ──
// POST /api/v1/models/:id/dependencies — 添加依赖 (D-G 3 枚举 + 自循环保护)
// GET  /api/v1/models/:id/dependencies — 正向依赖列表
// DELETE /api/v1/models/:id/dependencies/:depId — 删除依赖
// GET  /api/v1/models/:id/reverse-dependencies — 反向依赖 (被哪些模型依赖)
// 201 / 200 / 400(自循环/非法) / 404

use crate::AppState;
use crate::modules::models::domain::enums::validate_relation_type;
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

#[derive(Debug, Deserialize)]
pub struct AddDependencyBody {
    pub depends_on_id: i64,
    pub relation_type: String,
    pub is_required: Option<bool>,
    pub version_spec: Option<String>,
    pub notes: Option<String>,
}

pub async fn add_dependency(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Json(body): Json<AddDependencyBody>,
) -> Result<Response, Response> {
    // D-G 3 枚举校验
    if let Err(e) = validate_relation_type(&body.relation_type) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904013,
            &format!("invalid relation_type: {e}"),
        ));
    }

    // 自循环保护
    if id == body.depends_on_id {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904014,
            "self-loop dependency not allowed (D-G, 904014)",
        ));
    }

    // 404: source or target model not found
    let src_exists: Option<i64> =
        sqlx::query_scalar("SELECT id FROM models WHERE id = ?")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;
    if src_exists.is_none() {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("source model not found: id={id}"),
        ));
    }

    let dst_exists: Option<i64> = sqlx::query_scalar("SELECT id FROM models WHERE id = ?")
        .bind(body.depends_on_id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;
    if dst_exists.is_none() {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!(
                "depends_on model not found: id={}",
                body.depends_on_id
            ),
        ));
    }

    let is_required = body.is_required.unwrap_or(true);
    let result = sqlx::query(
        "INSERT INTO dependencies (model_id, depends_on_id, relation_type, is_required, version_spec, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'))",
    )
    .bind(id)
    .bind(body.depends_on_id)
    .bind(&body.relation_type)
    .bind(is_required as i64)
    .bind(&body.version_spec)
    .bind(&body.notes)
    .execute(&state.pool)
    .await;

    match result {
        Ok(_) => Ok((
            StatusCode::CREATED,
            Json(json!({
                "data": {
                    "model_id": id,
                    "depends_on_id": body.depends_on_id,
                    "relation_type": body.relation_type,
                    "is_required": is_required,
                    "status": "created"
                }
            })),
        )
            .into_response()),
        Err(sqlx::Error::Database(db_err))
            if db_err.message().contains("UNIQUE")
                || db_err.message().contains("CHECK") =>
        {
            let msg = if db_err.message().contains("CHECK") {
                "self-loop dependency not allowed (D-G CHECK constraint, 904014)"
            } else {
                "dependency already exists (UNIQUE constraint, 904015)"
            };
            let code = if db_err.message().contains("CHECK") { 904014 } else { 904015 };
            Ok(error_response(
                StatusCode::BAD_REQUEST,
                code,
                msg,
            ))
        }
        Err(e) => Ok(error_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            500,
            &e.to_string(),
        )),
    }
}

pub async fn list_dependencies(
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

    let rows: Vec<(i64, i64, String, Option<String>, Option<String>, String)> = sqlx::query_as(
        "SELECT id, depends_on_id, relation_type, version_spec, notes, created_at FROM dependencies WHERE model_id = ? ORDER BY id",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    let items: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|(did, dep_id, rel, ver, notes, ctime)| {
            json!({
                "id": did,
                "model_id": id,
                "depends_on_id": dep_id,
                "relation_type": rel,
                "version_spec": ver,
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

pub async fn delete_dependency(
    State(state): State<AppState>,
    Path((id, dep_id)): Path<(i64, i64)>,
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

    let result = sqlx::query("DELETE FROM dependencies WHERE id = ? AND model_id = ?")
        .bind(dep_id)
        .bind(id)
        .execute(&state.pool)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    if result.rows_affected() == 0 {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("dependency not found: id={dep_id} for model {id}"),
        ));
    }

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "deleted": true,
                "id": dep_id
            },
            "status": "ok"
        })),
    )
        .into_response())
}

pub async fn list_reverse_dependencies(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    let rows: Vec<(i64, i64, i64, String)> = sqlx::query_as(
        "SELECT d.id, d.model_id, d.depends_on_id, d.relation_type
         FROM dependencies d WHERE d.depends_on_id = ? ORDER BY d.id",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    let items: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|(did, mid, dep_id, rel)| {
            json!({
                "id": did,
                "model_id": mid,
                "depends_on_id": dep_id,
                "relation_type": rel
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
