// ── Connectivity API Contract Tests — 19-source-health-monitor ──
//
// 依据: docs/specs/changes/19-source-health-monitor/contracts/api-contracts.md
// 责任: implementer (19) 在 src-tauri/src/api/diagnostic.rs 中实现 connectivity() handler
//       + 在 src-tauri/src/models/connectivity.rs 中定义 ConnectivityReport / SourceReadiness
//       + 在 build_routes() 中追加 /api/diagnostics/connectivity
//       + 18 既有 4 端点路径 /api/diagnostic/* → /api/diagnostics/* 迁移
//       + 旧路径 301 重定向注册（1 release 兼容期）
//
// 阶段: Code (Phase 6) — 严格断言阶段
//       - C1~C3: connectivity 主路径（严格 200 + 10 source 完整 + checked_at + status 二态）
//       - C4: healthy 状态必须带 ready_ms
//       - C5: unhealthy 状态必须带 error
//       - C6: checked_at 是 ISO 8601 UTC
//       - C7: 联通 API 响应 < 200ms
//       - R1~R3: 旧路径 301 + Location 头
//       - D1: 新路径直接 200
// 合计: 11 个 contract test

use axum::body::Body;
use axum::http::{Request, StatusCode};
use serde_json::Value;
use sqlx::SqlitePool;
use std::time::Instant;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

/// 10 source 字面量（与 spec §5.1 一致）
const ALL_SOURCES: &[&str] = &[
    "axum", "scanner", "db", "asset", "plugin",
    "aigc", "http", "diagnostic", "sse", "workbench",
];

// ── Test Harness ──

async fn test_app() -> axum::Router {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();

    let config = AppConfig::default();
    let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
    let (task_service, scheduler, sse_broadcaster) =
        aigc_media_hub_lib::make_task_queue_components(pool.clone());
    let state = AppState::new(
        pool.clone(),
        config,
        std::sync::Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            pool.clone(),
        ))),
        scan_event_tx,
        create_shared_buffer(),
        create_shared_broadcaster(),
        task_service,
        scheduler,
        sse_broadcaster,
    );

    api::build_router(state)
}

#[allow(dead_code)]
async fn body_to_json(body: Body) -> Value {
    let bytes = axum::body::to_bytes(body, 8 * 1024 * 1024).await.unwrap();
    serde_json::from_slice(&bytes).unwrap_or(Value::Null)
}

// ─────────────────────────────────────────────────
// C1~C7: GET /api/diagnostics/connectivity 主路径（严格断言）
// ─────────────────────────────────────────────────

/// C1: 联通 API 主路径（happy path）— 200 + 10 source 完整 + checked_at + status 二态
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_connectivity_happy_path() {
    let app = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/diagnostics/connectivity")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(
        response.status(),
        StatusCode::OK,
        "联通端点应 200，实际: {}",
        response.status()
    );

    let body = body_to_json(response.into_body()).await;

    // 1. checked_at 必填且是字符串
    assert!(
        body["checked_at"].is_string(),
        "checked_at 必填且为字符串: {body:?}"
    );

    // 2. sources 必填且是 object
    assert!(
        body["sources"].is_object(),
        "sources 必填且为 object: {body:?}"
    );

    // 3. 10 source 全部返回
    for source in ALL_SOURCES {
        assert!(
            body["sources"][source].is_object(),
            "source {source} 必填: {body:?}"
        );
        let status = body["sources"][source]["status"]
            .as_str()
            .unwrap_or_else(|| panic!("source {source} status 必填: {body:?}"));
        assert!(
            status == "healthy" || status == "unhealthy",
            "source {source} status 必为 healthy/unhealthy, 实际: {status}"
        );
    }
}

/// C4: healthy 状态必带 ready_ms
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_connectivity_healthy_has_ready_ms() {
    let app = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/diagnostics/connectivity")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;

    for source in ALL_SOURCES {
        let status = body["sources"][source]["status"].as_str().unwrap();
        if status == "healthy" {
            let ready_ms = body["sources"][source]["ready_ms"]
                .as_u64()
                .unwrap_or_else(|| panic!("healthy source {source} 必须有 ready_ms: {body:?}"));
            // 真实 ready_ms >= 0（u64 已保证）；只验证字段存在
            assert!(
                body["sources"][source].get("ready_ms").is_some(),
                "healthy source {source} 必须有 ready_ms 字段"
            );
            let _ = ready_ms; // 类型已通过 unwrap 保证
        }
    }
}

/// C6: checked_at 是 ISO 8601 UTC（RFC 3339）
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_connectivity_checked_at_is_iso8601() {
    let app = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/diagnostics/connectivity")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body = body_to_json(response.into_body()).await;

    let checked_at = body["checked_at"].as_str().unwrap();
    // chrono::DateTime::parse_from_rfc3339 严格验证 ISO 8601 / RFC 3339
    assert!(
        chrono::DateTime::parse_from_rfc3339(checked_at).is_ok(),
        "checked_at 必须是 ISO 8601 / RFC 3339, 实际: {checked_at}"
    );
}

/// C7: 联通 API 响应时间 < 200ms
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_connectivity_response_time_under_200ms() {
    let app = test_app().await;
    let start = Instant::now();
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/diagnostics/connectivity")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let elapsed = start.elapsed();
    assert_eq!(response.status(), StatusCode::OK);
    assert!(
        elapsed.as_millis() < 200,
        "联通 API 响应 < 200ms, 实际: {}ms",
        elapsed.as_millis()
    );
}

/// C8: 联通 API 幂等（无副作用，可重复调用）
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_connectivity_idempotent() {
    let app = test_app().await;

    // 第一次调用
    let r1 = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/diagnostics/connectivity")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(r1.status(), StatusCode::OK);

    // 第二次调用（同一 app）
    let r2 = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/diagnostics/connectivity")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(r2.status(), StatusCode::OK);

    let b1 = body_to_json(r1.into_body()).await;
    let b2 = body_to_json(r2.into_body()).await;

    // 两次响应 sources 数量一致
    assert_eq!(
        b1["sources"].as_object().unwrap().len(),
        b2["sources"].as_object().unwrap().len(),
        "两次调用 sources 数量应一致"
    );
}

// ─────────────────────────────────────────────────
// R1~R3: 旧路径 301 重定向（严格断言）
// ─────────────────────────────────────────────────

/// R1: 旧路径 GET /api/diagnostic/issues → 301 + Location: /api/diagnostics/issues
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_legacy_path_issues_301_redirect() {
    let app = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/diagnostic/issues")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(
        response.status(),
        StatusCode::MOVED_PERMANENTLY,
        "旧路径应 301, 实际: {}",
        response.status()
    );
    assert_eq!(
        response.headers().get("Location").unwrap(),
        "/api/diagnostics/issues",
        "Location 头应指向新路径"
    );
}

/// R2: 旧路径 DELETE /api/diagnostic/issues/{id} → 301 + Location 透传 {id}
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_legacy_path_issues_id_301_with_path_param() {
    let app = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri("/api/diagnostic/issues/abc-123-uuid")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(
        response.status(),
        StatusCode::MOVED_PERMANENTLY,
        "旧路径 DELETE 应 301, 实际: {}",
        response.status()
    );
    assert_eq!(
        response.headers().get("Location").unwrap(),
        "/api/diagnostics/issues/abc-123-uuid",
        "Location 头应透传原 id"
    );
}

/// R3: 旧路径 GET /api/diagnostic/export → 301 + Location: /api/diagnostics/export
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_legacy_path_export_301_redirect() {
    let app = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/diagnostic/export")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(
        response.status(),
        StatusCode::MOVED_PERMANENTLY,
        "旧路径 export 应 301, 实际: {}",
        response.status()
    );
    assert_eq!(
        response.headers().get("Location").unwrap(),
        "/api/diagnostics/export",
        "Location 头应指向新路径"
    );
}

// ─────────────────────────────────────────────────
// D1: 新路径直接返回 200（验证双路由并存）
// ─────────────────────────────────────────────────

/// D1: 新路径 GET /api/diagnostics/issues 直接返回 200（非 301）
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_new_path_issues_directly_returns_200() {
    let app = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/diagnostics/issues")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(
        response.status(),
        StatusCode::OK,
        "新路径应 200, 实际: {}",
        response.status()
    );
}

/// D2: 新路径 DELETE /api/diagnostics/issues/{id} 直接返回 200
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_new_path_issues_id_directly_returns_200() {
    let app = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri("/api/diagnostics/issues/abc-123-uuid")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(
        response.status(),
        StatusCode::OK,
        "新路径 DELETE /api/diagnostics/issues/{{id}} 应 200, 实际: {}",
        response.status()
    );
}

/// D3: 新路径 GET /api/diagnostics/export 直接返回 200
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_new_path_export_directly_returns_200() {
    let app = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/diagnostics/export")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(
        response.status(),
        StatusCode::OK,
        "新路径 export 应 200, 实际: {}",
        response.status()
    );
}

// ─────────────────────────────────────────────────
// A5: OnceCell 缓存验证
// ─────────────────────────────────────────────────

/// A5-C1: connectivity 使用 OnceCell 缓存 — 两次调用返回相同 checked_at
/// 证明首次请求构建报告 + 后续请求命中缓存（不再重新生成时间戳）
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn test_connectivity_once_cell_cache_same_checked_at() {
    let app = test_app().await;

    // 第一次调用（触发 OnceCell 初始化）
    let r1 = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/diagnostics/connectivity")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(r1.status(), StatusCode::OK);
    let b1 = body_to_json(r1.into_body()).await;
    let checked_at_1 = b1["checked_at"].as_str().unwrap().to_string();

    // 第二次调用（应命中 OnceCell 缓存）
    let r2 = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/diagnostics/connectivity")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(r2.status(), StatusCode::OK);
    let b2 = body_to_json(r2.into_body()).await;
    let checked_at_2 = b2["checked_at"].as_str().unwrap().to_string();

    // OnceCell 缓存: checked_at 相同（证明未重新构建报告）
    assert_eq!(
        checked_at_1, checked_at_2,
        "OnceCell 缓存: 两次调用的 checked_at 应相同，实际: {} vs {}",
        checked_at_1, checked_at_2
    );
}
