pub mod events;
pub mod health;
pub mod logs;
pub mod plugins;
pub mod assets;
pub mod storage_mounts;
pub mod diagnostic;
pub mod config;

use crate::AppState;
use axum::Router;
use axum::routing::get;

/// 构建 Axum Router
///
/// 注册所有 API 端点 + Tower 中间件层。
pub fn build_router(state: AppState) -> Router {
    Router::new()
        // Health
        .route("/api/v1/health", get(health::health_check))
        // Plugins
        .route("/api/v1/plugins", get(plugins::list_plugins))
        .route("/api/v1/plugins/rescan", axum::routing::post(plugins::rescan_plugins))
        .route("/api/v1/plugins/{id}", get(plugins::get_plugin))
        .route("/api/v1/plugins/{id}/toggle", axum::routing::post(plugins::toggle_plugin))
        .route(
            "/api/v1/plugins/{id}/dimensions",
            get(plugins::get_plugin_dimensions),
        )
        // Events (SSE)
        .route("/api/v1/events/plugin", get(events::plugin_events))
        // Assets
        .route("/api/v1/assets/stream", get(assets::scan_stream))
        .route("/api/v1/assets", get(assets::list_assets))
        .route("/api/v1/assets/batch", axum::routing::post(assets::batch_delete))
        .route(
            "/api/v1/assets/duplicates",
            get(assets::list_duplicates),
        )
        .route(
            "/api/v1/assets/dedupe",
            axum::routing::post(assets::dedupe),
        )
        .route("/api/v1/assets/{id}", get(assets::get_asset).delete(assets::delete_asset))
        .route("/api/v1/assets/{id}/favorite", axum::routing::patch(assets::toggle_favorite))
        // Asset file serving (WebView fix: replaces file:/// references)
        .route("/api/v1/assets/{id}/thumbnail", get(assets::serve_thumbnail))
        .route("/api/v1/assets/{id}/file", get(assets::serve_file))
        // Storage Mounts
        .merge(storage_mounts::build_routes())
        // 12-bottom-panel-logs: 日志查看器（4 端点 + SSE）
        .merge(logs::router())
        // 18-diagnostic-issues-api: 诊断问题持久化（4 端点 + ZIP 导出）
        .merge(diagnostic::build_routes())
        // Config API: GET/PUT models config (05-model-management-rootpath)
        .route("/api/v1/config/models", get(config::get_models_config).put(config::put_models_config))
        // 09-model-management: Phase A mock-first 6 闭环端到端
        .merge(crate::modules::models::api::build_routes())
        // 03-task-queue (T22-A): 任务队列 REST + SSE
        .merge(crate::modules::task_queue::api::build_routes())
        // 00-04-system-settings: KV 配置端点 (GET/PUT/DELETE /api/v1/config/{key} + POST /api/v1/config/bulk)
        .merge(crate::modules::settings::routes::build_routes())
        // Tower layers
        .layer(tower_http::cors::CorsLayer::permissive())
        .layer(tower_http::trace::TraceLayer::new_for_http())
        .layer(tower_http::timeout::TimeoutLayer::with_status_code(
            axum::http::StatusCode::GATEWAY_TIMEOUT,
            std::time::Duration::from_secs(30),
        ))
        .with_state(state)
}
