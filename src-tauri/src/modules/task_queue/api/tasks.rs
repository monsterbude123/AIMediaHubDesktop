// ── 03-task-queue REST API ──
//
// GET    /api/v1/aigc/tasks            — 列表(按 status/capability/pool_key 过滤)
// POST   /api/v1/aigc/tasks            — 创建
// GET    /api/v1/aigc/tasks/{id}       — 详情
// PATCH  /api/v1/aigc/tasks/{id}       — 局部更新(priority/error_message/result_json/status)
// POST   /api/v1/aigc/tasks/{id}/cancel — 取消
// POST   /api/v1/aigc/tasks/{id}/retry  — 重试

use crate::modules::task_queue::domain::capability::Capability;
use crate::modules::task_queue::domain::task::TaskStatus;
use crate::modules::task_queue::services::task_service::{TaskFilter, TaskServiceError};
use crate::AppState;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::str::FromStr;

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub status: Option<String>,
    pub capability: Option<String>,
    pub pool_key: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct CreateBody {
    pub capability: String,
    pub params_json: Option<String>,
    pub pool_key: Option<String>,
    pub priority: Option<i64>,
    pub service_id: Option<String>,
    pub model_id: Option<String>,
    pub prompt: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct PatchBody {
    pub status: Option<String>,
    pub priority: Option<i64>,
    pub error_message: Option<String>,
    pub result_json: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct TaskView {
    pub id: String,
    pub capability: String,
    pub service_id: Option<String>,
    pub model_id: Option<String>,
    pub prompt: Option<String>,
    pub params_json: Option<String>,
    pub status: String,
    pub progress: f64,
    pub result_json: Option<String>,
    pub error: Option<String>,
    pub pool_key: String,
    pub source: String,
    pub retry_count: i64,
    pub max_retries: i64,
    pub priority: i64,
    pub created_at: String,
    pub started_at: Option<String>,
    pub completed_at: Option<String>,
    pub next_retry_at: Option<String>,
}

impl From<crate::modules::task_queue::domain::task::AigcTask> for TaskView {
    fn from(t: crate::modules::task_queue::domain::task::AigcTask) -> Self {
        Self {
            id: t.id,
            capability: t.capability,
            service_id: t.service_id,
            model_id: t.model_id,
            prompt: t.prompt,
            params_json: t.params_json,
            status: t.status,
            progress: t.progress,
            result_json: t.result_json,
            error: t.error,
            pool_key: t.pool_key,
            source: t.source,
            retry_count: t.retry_count,
            max_retries: t.max_retries,
            priority: t.priority,
            created_at: t.created_at,
            started_at: t.started_at,
            completed_at: t.completed_at,
            next_retry_at: None, // 暂未在 AigcTask 模型中暴露,可后续扩展
        }
    }
}

fn error_response(code: u32, status: StatusCode, message: &str) -> Response {
    let body = json!({
        "success": false,
        "error": {
            "code": code,
            "severity": "error",
            "message": message,
        },
        "request_id": uuid::Uuid::new_v4().to_string(),
    });
    (status, Json(body)).into_response()
}

fn ok_response<T: Serialize>(data: T) -> Response {
    let body = json!({
        "success": true,
        "data": data,
        "request_id": uuid::Uuid::new_v4().to_string(),
    });
    (StatusCode::OK, Json(body)).into_response()
}

fn ok_with_status<T: Serialize>(status: StatusCode, data: T) -> Response {
    let body = json!({
        "success": true,
        "data": data,
        "request_id": uuid::Uuid::new_v4().to_string(),
    });
    (status, Json(body)).into_response()
}

fn map_service_error(e: TaskServiceError) -> Response {
    let code = match &e {
        TaskServiceError::InvalidCapability(_) => 301005,
        TaskServiceError::NotFound(_) => 301001,
        TaskServiceError::InvalidTransition(_, _) => 301002,
        TaskServiceError::RetryExhausted(_) => 301002,
        TaskServiceError::Db(_) => 301000,
    };
    let status = StatusCode::from_u16(e.http_status())
        .unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    error_response(code, status, &e.to_string())
}

// ── Handlers ──

pub async fn list(
    State(state): State<AppState>,
    Query(q): Query<ListQuery>,
) -> Response {
    let filter = TaskFilter {
        status: q.status,
        capability: q.capability,
        pool_key: q.pool_key,
        limit: q.limit,
        offset: q.offset,
    };
    match state.task_service.list_tasks(filter).await {
        Ok(items) => {
            let views: Vec<TaskView> = items.into_iter().map(Into::into).collect();
            ok_response(json!({
                "items": views,
                "total": views.len(),
            }))
        }
        Err(e) => map_service_error(e),
    }
}

pub async fn create(
    State(state): State<AppState>,
    Json(body): Json<CreateBody>,
) -> Response {
    let cap = match Capability::validate(&body.capability) {
        Ok(c) => c,
        Err(e) => return error_response(301005, StatusCode::BAD_REQUEST, &e),
    };
    let params = body.params_json.unwrap_or_else(|| "{}".to_string());
    match state
        .task_service
        .insert_task(cap, params, body.pool_key, body.priority)
        .await
    {
        Ok(id) => {
            // 读取完整 task 视图返回
            match state.task_service.get_task(&id).await {
                Ok(task) => {
                    let view: TaskView = task.into();
                    ok_with_status(StatusCode::CREATED, view)
                }
                Err(e) => map_service_error(e),
            }
        }
        Err(e) => map_service_error(e),
    }
}

pub async fn detail(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Response {
    match state.task_service.get_task(&id).await {
        Ok(t) => ok_response(TaskView::from(t)),
        Err(e) => map_service_error(e),
    }
}

pub async fn patch(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<PatchBody>,
) -> Response {
    let status = match body.status.as_deref() {
        Some(s) => match TaskStatus::from_str(s) {
            Ok(ts) => Some(ts),
            Err(e) => return error_response(301005, StatusCode::BAD_REQUEST, &e),
        },
        None => None,
    };
    match state
        .task_service
        .patch_task(&id, body.priority, body.error_message, body.result_json, status)
        .await
    {
        Ok(_) => match state.task_service.get_task(&id).await {
            Ok(t) => ok_response(TaskView::from(t)),
            Err(e) => map_service_error(e),
        },
        Err(e) => map_service_error(e),
    }
}

pub async fn cancel(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Response {
    match state.task_service.cancel_task(&id).await {
        Ok(true) => match state.task_service.get_task(&id).await {
            Ok(t) => ok_response(TaskView::from(t)),
            Err(e) => map_service_error(e),
        },
        Ok(false) => error_response(
            301004,
            StatusCode::CONFLICT,
            "task is in terminal state, cannot cancel",
        ),
        Err(e) => map_service_error(e),
    }
}

pub async fn retry(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Response {
    match state.task_service.retry_failed_task(&id).await {
        Ok(true) => match state.task_service.get_task(&id).await {
            Ok(t) => ok_response(TaskView::from(t)),
            Err(e) => map_service_error(e),
        },
        Ok(false) => error_response(
            301002,
            StatusCode::CONFLICT,
            "task is not in 'failed' state",
        ),
        Err(e) => map_service_error(e),
    }
}
