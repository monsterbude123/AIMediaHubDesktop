// ── 09-model-management API Layer Root ──
// Phase A: 49 端点 → 9 mock 端点（6 闭环核心 + 21 接入入口）
// Phase B: 完整 49 端点实现
// L6: 加 search / preview / api-keys / sync 4 端点

pub mod capabilities;
pub mod dependencies;
pub mod disk_usage;
pub mod download;
pub mod models;
pub mod orphans;
pub mod quality_scores;
pub mod recommend;
pub mod recommendations;
pub mod scan;
pub mod archive;
pub mod module_impl;
pub mod scan_history;
pub mod tags;
pub mod events_sse;
pub mod search;          // L6: 真搜索 (FTS5)
pub mod preview;         // L6: 预览图渲染
pub mod api_keys;        // L6: API Key 配置
pub mod sync;            // L6: 联网同步

use crate::AppState;
use axum::{routing::get, Router};

/// 09-model-management API 路由
pub fn build_routes() -> Router<AppState> {
    Router::new()
        // c2 Scanner (闭环 A)
        .route("/api/v1/models/scan", axum::routing::post(scan::start_scan))
        .route("/api/v1/models/scan/stream", get(scan::scan_stream))
        // 端点 3: 停止扫描（L1 返工批次 2 补全）
        .route("/api/v1/models/scan/stop", axum::routing::post(scan::stop_scan))
        .route("/api/v1/scan-history", get(scan_history::list_scan_history))
        .route("/api/v1/models/orphans", get(orphans::list_orphans))
        // 端点 6: 清理孤立记录（L1 返工批次 2 补全）
        .route(
            "/api/v1/models/orphans/cleanup",
            axum::routing::post(orphans::cleanup_orphans),
        )
        // c3 Detail View (闭环 B)
        .route("/api/v1/models", get(models::list_models))
        // T17 D-3: 重复检测端点 — 必须放在 /api/v1/models/{id} 之前,否则 {id}=duplicates 会被当作 id=0
        .route("/api/v1/models/duplicates", get(models::list_duplicates))
        .route(
            "/api/v1/models/{id}",
            get(models::get_model)
                .patch(models::patch_model)
                .delete(models::delete_model),
        )
        // 端点 11: 确认软删除（L1 返工批次 2 补全）
        .route(
            "/api/v1/models/{id}/confirm-delete",
            axum::routing::post(models::confirm_delete),
        )
        // 端点 12: 取消软删除（L1 返工批次 2 补全）
        .route(
            "/api/v1/models/{id}/cancel-delete",
            axum::routing::post(models::cancel_delete),
        )
        .route(
            "/api/v1/models/{id}/auxiliary-files",
            axum::routing::patch(models::patch_auxiliary_files),
        )
        // 端点 13: raw-json（L1 返工批次 5 补全 / DRIFT-5）— L6 改为 DTO 过滤版
        .route(
            "/api/v1/models/{id}/raw-json",
            get(models::get_raw_json),
        )
        // L6: 预览图渲染
        .route(
            "/api/v1/models/{id}/preview",
            get(preview::get_preview),
        )
        // L6: 真搜索 (FTS5)
        .route("/api/v1/models/search", get(search::search_models))
        // L6: API Key 配置（Civitai/HF/ModelScope）
        .route(
            "/api/v1/models/api-keys",
            get(api_keys::list_api_keys).post(api_keys::upsert_api_key),
        )
        .route(
            "/api/v1/models/api-keys/{provider}",
            axum::routing::delete(api_keys::delete_api_key),
        )
        // L6: 联网同步元数据
        .route(
            "/api/v1/models/{id}/sync",
            axum::routing::post(sync::sync_model),
        )
        // c4 Organization (闭环 C)
        .route(
            "/api/v1/models/{id}/capabilities",
            axum::routing::post(capabilities::add_capability)
                .get(capabilities::list_capabilities),
        )
        .route(
            "/api/v1/models/{id}/capabilities/{capId}",
            axum::routing::delete(capabilities::delete_capability),
        )
        .route(
            "/api/v1/models/{id}/quality-scores",
            axum::routing::post(quality_scores::add_quality_score)
                .get(quality_scores::list_quality_scores),
        )
        .route(
            "/api/v1/models/{id}/quality-scores/{scoreId}",
            axum::routing::delete(quality_scores::delete_quality_score),
        )
        .route(
            "/api/v1/models/{id}/recommendations",
            axum::routing::get(recommendations::list_recommendations)
                .post(recommendations::add_recommendation),
        )
        .route(
            "/api/v1/models/{id}/recommendations/{recId}",
            axum::routing::delete(recommendations::delete_recommendation),
        )
        .route(
            "/api/v1/models/{id}/tags",
            axum::routing::post(tags::add_tag).get(tags::get_model_tags),
        )
        .route(
            "/api/v1/models/{id}/tags/{tagId}",
            axum::routing::delete(tags::delete_tag),
        )
        .route(
            "/api/v1/models/batch-tag",
            axum::routing::post(tags::batch_tag),
        )
        .route(
            "/api/v1/models/{id}/dependencies",
            axum::routing::post(dependencies::add_dependency)
                .get(dependencies::list_dependencies),
        )
        .route(
            "/api/v1/models/{id}/dependencies/{depId}",
            axum::routing::delete(dependencies::delete_dependency),
        )
        .route(
            "/api/v1/models/{id}/reverse-dependencies",
            get(dependencies::list_reverse_dependencies),
        )
        // c5 Recommend (闭环 D)
        // L8 治本: GET 向后兼容 + POST 接收 JSON body (brief 要求)
        .route(
            "/api/v1/models/recommend",
            get(recommend::get_recommend).post(recommend::post_recommend),
        )
        .route(
            "/api/v1/models/recommend/cache-stats",
            get(recommend::get_cache_stats),
        )
        .route(
            "/api/v1/models/recommend/cache",
            axum::routing::delete(recommend::delete_cache),
        )
        // c6 Cold Storage (闭环 E)
        .route(
            "/api/v1/models/{id}/archive",
            axum::routing::post(archive::archive_model),
        )
        .route(
            "/api/v1/models/{id}/restore",
            axum::routing::post(archive::restore_model),
        )
        .route(
            "/api/v1/models/archive",
            axum::routing::post(archive::batch_archive),
        )
        .route("/api/v1/disk-usage", get(disk_usage::get_disk_usage))
        // c7 Ecosystem (闭环 F)
        .route(
            "/api/v1/models/civitai/download",
            axum::routing::post(download::submit_download),
        )
        // T21: 双模式 endpoint — URL / Hash (sha256|blake3)
        .route(
            "/api/v1/models/download",
            axum::routing::post(download::submit_download_v2),
        )
        .route(
            "/api/v1/models/civitai/by-hash/{hash}",
            get(download::civitai_by_hash_placeholder),
        )
        .route(
            "/api/v1/models/by-hash/{hash}",
            get(download::by_hash),
        )
        // 21 SSE 端点
        .route("/api/v1/events/model", get(events_sse::model_events))
        .route("/api/v1/events/archive", get(events_sse::archive_events))
}
