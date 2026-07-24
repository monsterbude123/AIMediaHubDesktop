// ── Tags API ──
// POST /api/v1/models/:id/tags — 关联标签到模型 (复用 04 tags 主表 + 限定 category_key='model_tag')
// GET  /api/v1/models/:id/tags — 获取模型标签列表
// DELETE /api/v1/models/:id/tags/:tagId — 删除模型标签关联
// POST /api/v1/models/batch-tag — 批量打标
// 201 / 200 / 400(校验失败) / 404(模型不存在)

use crate::AppState;
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;
use sqlx::Row;

#[derive(Debug, Deserialize)]
pub struct AddTagBody {
    pub name: String,
    pub scope: Option<String>,
    pub color: Option<String>,
}

pub async fn add_tag(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Json(body): Json<AddTagBody>,
) -> Result<Response, Response> {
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

    if body.name.is_empty() {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904012,
            "tag name must not be empty (904012)",
        ));
    }

    let scope = body.scope.unwrap_or_else(|| "user".to_string());
    let color = body.color.unwrap_or_else(|| "#FF6B6B".to_string());

    // upsert tag (category_key='model_tag', UNIQUE(category_key, name, scope))
    let tag_id: i64 = sqlx::query(
        "INSERT INTO tags (category_key, name, scope, color, created_at)
         VALUES ('model_tag', ?, ?, ?, datetime('now'))
         ON CONFLICT(category_key, name, scope) DO UPDATE SET color = excluded.color
         RETURNING id",
    )
    .bind(&body.name)
    .bind(&scope)
    .bind(&color)
    .fetch_one(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?
    .get(0);

    // 关联 model_tags
    let _ = sqlx::query(
        "INSERT OR IGNORE INTO model_tags (model_id, tag_id, source, created_at)
         VALUES (?, ?, 'user', datetime('now'))",
    )
    .bind(id)
    .bind(tag_id)
    .execute(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "data": {
                "model_id": id,
                "tag": {
                    "id": tag_id,
                    "category_key": "model_tag",
                    "name": body.name,
                    "scope": scope,
                    "color": color
                },
                "status": "created"
            }
        })),
    )
        .into_response())
}

pub async fn get_model_tags(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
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

    let rows: Vec<(i64, String, String, String, Option<String>)> = sqlx::query_as(
        "SELECT t.id, t.name, t.scope, t.color, t.category_key
         FROM model_tags mt JOIN tags t ON t.id = mt.tag_id
         WHERE mt.model_id = ? ORDER BY t.id",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    let tags: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|(tid, name, scope, color, cat_key)| {
            json!({
                "id": tid,
                "name": name,
                "scope": scope,
                "color": color,
                "category_key": cat_key.unwrap_or_else(|| "model_tag".to_string())
            })
        })
        .collect();

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": tags,
            "total": tags.len(),
            "status": "ok"
        })),
    )
        .into_response())
}

pub async fn delete_tag(
    State(state): State<AppState>,
    Path((id, tag_id)): Path<(i64, i64)>,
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

    let result = sqlx::query("DELETE FROM model_tags WHERE model_id = ? AND tag_id = ?")
        .bind(id)
        .bind(tag_id)
        .execute(&state.pool)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    if result.rows_affected() == 0 {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("tag association not found: model_id={id}, tag_id={tag_id}"),
        ));
    }

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "deleted": true,
                "model_id": id,
                "tag_id": tag_id
            },
            "status": "ok"
        })),
    )
        .into_response())
}

#[derive(Debug, Deserialize)]
pub struct BatchTagBody {
    pub model_ids: Vec<i64>,
    pub name: String,
    pub scope: Option<String>,
    pub color: Option<String>,
}

pub async fn batch_tag(
    State(state): State<AppState>,
    Json(body): Json<BatchTagBody>,
) -> Result<Response, Response> {
    if body.model_ids.is_empty() {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904012,
            "model_ids must not be empty (904012)",
        ));
    }

    if body.name.is_empty() {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904012,
            "tag name must not be empty (904012)",
        ));
    }

    let scope = body.scope.unwrap_or_else(|| "user".to_string());
    let color = body.color.unwrap_or_else(|| "#FF6B6B".to_string());

    // upsert tag
    let tag_id: i64 = sqlx::query(
        "INSERT INTO tags (category_key, name, scope, color, created_at)
         VALUES ('model_tag', ?, ?, ?, datetime('now'))
         ON CONFLICT(category_key, name, scope) DO UPDATE SET color = excluded.color
         RETURNING id",
    )
    .bind(&body.name)
    .bind(&scope)
    .bind(&color)
    .fetch_one(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?
    .get(0);

    let mut tagged_count = 0i64;
    let mut not_found_ids: Vec<i64> = Vec::new();

    for &model_id in &body.model_ids {
        // verify model exists
        let exists: Option<i64> =
            sqlx::query_scalar("SELECT id FROM models WHERE id = ?")
                .bind(model_id)
                .fetch_optional(&state.pool)
                .await
                .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;
        if exists.is_none() {
            not_found_ids.push(model_id);
            continue;
        }

        let _ = sqlx::query(
            "INSERT OR IGNORE INTO model_tags (model_id, tag_id, source, created_at)
             VALUES (?, ?, 'user', datetime('now'))",
        )
        .bind(model_id)
        .bind(tag_id)
        .execute(&state.pool)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

        tagged_count += 1;
    }

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "tag": {
                    "id": tag_id,
                    "name": body.name,
                    "scope": scope,
                    "color": color
                },
                "tagged_count": tagged_count,
                "total_models": body.model_ids.len(),
                "not_found": not_found_ids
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
