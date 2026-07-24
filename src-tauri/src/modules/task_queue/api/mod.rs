// ── 03-task-queue API Layer ──

pub mod stream;
pub mod tasks;

use crate::AppState;
use axum::{routing, Router};

/// 03-task-queue 路由
pub fn build_routes() -> Router<AppState> {
    Router::new()
        // 任务 CRUD
        .route("/api/v1/aigc/tasks", routing::get(tasks::list).post(tasks::create))
        .route(
            "/api/v1/aigc/tasks/{id}",
            routing::get(tasks::detail).patch(tasks::patch),
        )
        .route(
            "/api/v1/aigc/tasks/{id}/cancel",
            routing::post(tasks::cancel),
        )
        .route(
            "/api/v1/aigc/tasks/{id}/retry",
            routing::post(tasks::retry),
        )
        // SSE 流
        // T23-A: 全平台流必须在 per-task 路由之前注册
        //   (axum 路由匹配按声明顺序,避免 `/stream` 被 `/{id}` 吞掉)
        .route("/api/v1/aigc/stream", routing::get(stream::stream_all))
        .route(
            "/api/v1/aigc/stream/{id}",
            routing::get(stream::stream_task),
        )
}
