// ── Archive API (闭环 E) ──
// POST /api/v1/models/:id/archive  — 归档(标记 storage='cold', is_archived=1)
// POST /api/v1/models/:id/restore  — 恢复(标记 storage='hot', is_archived=0)
// 200 / 404(模型不存在)

use crate::AppState;
use crate::modules::models::events::emit;
use crate::modules::models::services::archive_service::{
    ArchiveRequest, ArchiveResponse, ArchiveService,
};
use axum::{
    body::Bytes,
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

#[derive(Debug, Deserialize, Default)]
pub struct ArchiveBody {
    pub target_storage: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct BatchArchiveBody {
    pub model_ids: Vec<i64>,
    pub target_storage: Option<String>,
}

/// 404 守卫
async fn model_exists(state: &AppState, id: i64) -> Result<bool, Response> {
    let exists: Option<i64> = sqlx::query_scalar("SELECT id FROM models WHERE id = ?")
        .bind(id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;
    Ok(exists.is_some())
}

/// 解析 body (允许空 body,Content-Type 缺失也能通过)
fn parse_body(raw: &Bytes) -> ArchiveBody {
    if raw.is_empty() {
        return ArchiveBody::default();
    }
    serde_json::from_slice(raw).unwrap_or_default()
}

pub async fn archive_model(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    body: Bytes,
) -> Result<Response, Response> {
    if !model_exists(&state, id).await? {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("model not found: id={id}"),
        ));
    }

    let parsed = parse_body(&body);
    let target = parsed.target_storage.unwrap_or_else(|| "cold".to_string());

    let svc = ArchiveService::new(&state.pool);
    let resp: ArchiveResponse = svc
        .archive(ArchiveRequest {
            id,
            target_storage: target,
        })
        .await
        .map_err(|e| error_response(StatusCode::BAD_REQUEST, 906001, &e))?;

    // mock emit
    emit::emit_model_completed(emit::ModelEventPayload {
        task_id: format!("archive-{id}"),
        module_kind: "model".to_string(),
        status: Some("completed".to_string()),
        progress: Some(100.0),
        name: Some(format!("归档 model {id}")),
        priority: Some("normal".to_string()),
        created_at: Some(chrono::Utc::now().to_rfc3339()),
        error_message: None,
    });

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": resp,
            "status": "ok"
        })),
    )
        .into_response())
}

pub async fn restore_model(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    if !model_exists(&state, id).await? {
        return Ok(error_response(
            StatusCode::NOT_FOUND,
            903001,
            &format!("model not found: id={id}"),
        ));
    }

    let svc = ArchiveService::new(&state.pool);
    let resp: ArchiveResponse = svc
        .restore(id)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e))?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": resp,
            "status": "ok"
        })),
    )
        .into_response())
}

pub async fn batch_archive(
    State(state): State<AppState>,
    Json(body): Json<BatchArchiveBody>,
) -> Result<Response, Response> {
    if body.model_ids.is_empty() {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            906001,
            "model_ids must not be empty (906001)",
        ));
    }

    let target = body.target_storage.unwrap_or_else(|| "cold".to_string());
    if target != "cold" {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            906001,
            "target_storage must be 'cold' for archive (906001)",
        ));
    }

    let svc = ArchiveService::new(&state.pool);
    let mut archived_count = 0i64;
    let mut not_found_ids: Vec<i64> = Vec::new();
    let mut failed_ids: Vec<i64> = Vec::new();

    for &model_id in &body.model_ids {
        match svc.archive(ArchiveRequest {
            id: model_id,
            target_storage: target.clone(),
        })
        .await
        {
            Ok(_) => {
                archived_count += 1;
                emit::emit_model_completed(emit::ModelEventPayload {
                    task_id: format!("archive-{model_id}"),
                    module_kind: "model".to_string(),
                    status: Some("completed".to_string()),
                    progress: Some(100.0),
                    name: Some(format!("归档 model {model_id}")),
                    priority: Some("normal".to_string()),
                    created_at: Some(chrono::Utc::now().to_rfc3339()),
                    error_message: None,
                });
            }
            Err(e) => {
                if e.contains("906001") || e.contains("not found") {
                    not_found_ids.push(model_id);
                } else {
                    failed_ids.push(model_id);
                }
            }
        }
    }

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "archived_count": archived_count,
                "total_models": body.model_ids.len(),
                "not_found": not_found_ids,
                "failed": failed_ids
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

// 保持向后兼容: 让未使用的导入不警告
#[allow(dead_code)]
fn _unused_json_compat(_: Json<()>) {}
