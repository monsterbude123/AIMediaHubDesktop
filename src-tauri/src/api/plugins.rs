use crate::models::common::{ApiResponse, Pagination};
use crate::services::plugin_registry::{
    PluginDetail, PluginDimensionResponse, PluginInfo, RescanResult, ToggleRequest,
};
use crate::AppState;
use axum::extract::{Path, Query, State};
use axum::Json;

/// GET /api/v1/plugins — 列出所有插件
///
/// Query params: page, page_size, status, search
pub async fn list_plugins(
    State(state): State<AppState>,
    Query(pagination): Query<Pagination>,
    Query(params): Query<ListPluginsParams>,
) -> Result<ApiResponse<Vec<PluginInfo>>, crate::utils::error::AppError> {
    let registry = state.plugin_registry.read().await;
    let (data, total) = registry.list(
        pagination.page,
        pagination.page_size,
        params.status.as_deref(),
        params.search.as_deref(),
    );

    Ok(ApiResponse::ok_paginated(
        data,
        pagination.page,
        pagination.page_size,
        total,
    ))
}

#[derive(serde::Deserialize, Default)]
pub struct ListPluginsParams {
    pub status: Option<String>,
    pub search: Option<String>,
}

/// GET /api/v1/plugins/:id — 获取单个插件详情
pub async fn get_plugin(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<ApiResponse<PluginDetail>, crate::utils::error::AppError> {
    let registry = state.plugin_registry.read().await;
    let detail = registry.get_detail(&id).await?;
    Ok(ApiResponse::ok(detail))
}

/// POST /api/v1/plugins/:id/toggle — 启用/禁用插件
pub async fn toggle_plugin(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<ToggleRequest>,
) -> Result<ApiResponse<PluginInfo>, crate::utils::error::AppError> {
    let mut registry = state.plugin_registry.write().await;

    if body.enabled {
        let info = registry.enable(&id).await?;
        Ok(ApiResponse::ok(info))
    } else {
        let info = registry.disable(&id).await?;
        Ok(ApiResponse::ok(info))
    }
}

/// GET /api/v1/plugins/:id/dimensions — 获取插件标签维度
pub async fn get_plugin_dimensions(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<ApiResponse<Vec<PluginDimensionResponse>>, crate::utils::error::AppError> {
    let registry = state.plugin_registry.read().await;
    let dimensions = registry.get_dimensions(&id).await?;
    Ok(ApiResponse::ok(dimensions))
}

/// POST /api/v1/plugins/rescan — 重新扫描插件目录
pub async fn rescan_plugins(
    State(state): State<AppState>,
) -> Result<ApiResponse<RescanResult>, crate::utils::error::AppError> {
    let mut registry = state.plugin_registry.write().await;
    let plugin_dir = std::path::PathBuf::from(&state.config.plugins.dir);
    let result = registry.rescan(&plugin_dir).await?;
    Ok(ApiResponse::ok(result))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::build_router;
    use crate::config::AppConfig;
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use axum::Router;
    use sqlx::SqlitePool;
    use tower::ServiceExt;

    async fn test_app() -> Router {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations")
            .run(&pool)
            .await
            .unwrap();

        // 插入测试插件
        sqlx::query(
            "INSERT INTO plugin_registry (id, name, version, enabled, manifest_json) VALUES (?, ?, ?, ?, ?)",
        )
        .bind("test-plugin")
        .bind("Test Plugin")
        .bind("1.0.0")
        .bind(0)
        .bind(r#"{"id":"test-plugin","name":"Test Plugin","version":"1.0.0","permissions":["assets:read"],"tag_dimensions":[{"key":"test_type","name":"Test Type","parent":null,"preset_values":["A","B"]}],"ui_contributions":{"sidebar_menu":{"label":"Test","icon":"box","order":10}}}"#)
        .execute(&pool)
        .await
        .unwrap();

        let config = AppConfig::default();
        let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
        let (task_service, scheduler, sse_broadcaster) =
            crate::make_task_queue_components(pool.clone());
        let state = AppState::new(
            pool.clone(),
            config,
            std::sync::Arc::new(tokio::sync::RwLock::new(
                crate::services::plugin_registry::PluginRegistry::new(pool),
            )),
            scan_event_tx,
            crate::services::logs::create_shared_buffer(),
            crate::services::logs::create_shared_broadcaster(),
            task_service,
            scheduler,
            sse_broadcaster,
        );

        // 重新扫描缓存
        {
            let _registry = state.plugin_registry.write().await;
        }

        build_router(state)
    }

    async fn body_to_json(body: Body) -> serde_json::Value {
        let bytes = axum::body::to_bytes(body, 1024 * 1024).await.unwrap();
        serde_json::from_slice(&bytes).unwrap()
    }

    /// 契约: GET /api/v1/plugins 返回插件列表
    #[tokio::test]
    async fn test_list_plugins_returns_array() {
        let app = test_app().await;

        let response = app
            .oneshot(
                Request::builder()
                    .uri("/api/v1/plugins")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK);
        let json = body_to_json(response.into_body()).await;
        assert_eq!(json["success"], true);
        // 分页字段存在
        assert!(json["page"].is_number());
        assert!(json["total"].is_number());
    }

    /// 契约: GET /api/v1/plugins/:id 不存在 → 404
    #[tokio::test]
    async fn test_get_plugin_not_found_returns_404() {
        let app = test_app().await;

        let response = app
            .oneshot(
                Request::builder()
                    .uri("/api/v1/plugins/nonexistent")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }

    /// 契约: POST /api/v1/plugins/:id/toggle 重复操作 → 409
    #[tokio::test]
    async fn test_toggle_plugin_duplicate_returns_409() {
        let app = test_app().await;

        // 尝试禁用一个已禁用的插件
        let response = app
            .oneshot(
                Request::builder()
                    .uri("/api/v1/plugins/test-plugin/toggle")
                    .method("POST")
                    .header("Content-Type", "application/json")
                    .body(Body::from(r#"{"enabled":false}"#))
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::CONFLICT);
    }
}
