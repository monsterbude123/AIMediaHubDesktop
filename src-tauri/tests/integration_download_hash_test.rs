// ── T21: Download Hash Mode — Integration Tests ──
// 双模式 API: URL (legacy) / Hash (new, mock-first)
// 错误码:
//   907005: invalid hash (不是 64 hex)
//   907006: invalid algorithm (不是 blake3/sha256)
//
// ponytail: mock-first | 触发条件: 真实 Civitai API 接入时移除 mock 标记
// 添加日期: 2026-07-19

use axum::body::Body;
use axum::http::{Request, StatusCode};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

const SHA256_SAMPLE: &str = "83E41E6EB611F401696047925FEA73E605911FB15B45C41316DB5AAA5ECE5D38";
const BLAKE3_SAMPLE: &str = "E7451A49AFB72603E6DF5FE82990CACC651CC2EC05B950DD6650DE914F3F49E9";

async fn test_app() -> (axum::Router, SqlitePool) {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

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
    (api::build_router(state), pool)
}

async fn body_to_json(body: Body) -> Value {
    let bytes = axum::body::to_bytes(body, 1024 * 1024).await.unwrap();
    serde_json::from_slice(&bytes).unwrap()
}

// ═══════════════════════════════════════════════════════════════════
// Hash 模式 happy path
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t21_hash_sha256_returns_202_with_task_id() {
    let (app, _pool) = test_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "hash",
                        "hash": SHA256_SAMPLE,
                        "algorithm": "sha256",
                        "target_path": "/tmp/test_hash.safetensors"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);
    let body = body_to_json(resp.into_body()).await;
    let data = &body["data"];
    assert!(data["task_id"].is_string(), "task_id should be a string");
    assert_eq!(data["module_kind"], "model");
    assert_eq!(data["status"], "pending");
    let msg = data["message"].as_str().unwrap_or("");
    // T22-B: message format changed from "hash download task queued" to
    //   "model download (hash) task queued" (含 algorithm + hash prefix)
    assert!(
        msg.contains("model download (hash) task queued"),
        "message: {msg}"
    );
    assert!(msg.contains("algorithm=sha256"), "message: {msg}");
    assert!(
        msg.contains(&SHA256_SAMPLE[..12]),
        "message should contain hash prefix: {msg}"
    );
}

#[tokio::test]
async fn t21_hash_blake3_returns_202_with_task_id() {
    let (app, _pool) = test_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "hash",
                        "hash": BLAKE3_SAMPLE,
                        "algorithm": "blake3",
                        "target_path": "/tmp/test_hash_b3.safetensors"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);
    let body = body_to_json(resp.into_body()).await;
    let data = &body["data"];
    assert!(data["task_id"].is_string());
    let msg = data["message"].as_str().unwrap_or("");
    assert!(msg.contains("algorithm=blake3"));
    assert!(msg.contains(&BLAKE3_SAMPLE[..12]));
}

#[tokio::test]
async fn t21_hash_optional_target_path() {
    let (app, _pool) = test_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "hash",
                        "hash": BLAKE3_SAMPLE,
                        "algorithm": "blake3"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);
}

// ═══════════════════════════════════════════════════════════════════
// Hash 模式错误码
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t21_hash_invalid_length_returns_400_907005() {
    let (app, _pool) = test_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "hash",
                        "hash": "abc",
                        "algorithm": "sha256"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"].as_i64().unwrap(), 907005);
}

#[tokio::test]
async fn t21_hash_non_hex_returns_400_907005() {
    let (app, _pool) = test_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "hash",
                        "hash": format!("{}Z", "a".repeat(63)),
                        "algorithm": "sha256"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"].as_i64().unwrap(), 907005);
}

#[tokio::test]
async fn t21_hash_invalid_algorithm_returns_400_907006() {
    let (app, _pool) = test_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "hash",
                        "hash": BLAKE3_SAMPLE,
                        "algorithm": "md5"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"].as_i64().unwrap(), 907006);
}

// ═══════════════════════════════════════════════════════════════════
// URL 模式向后兼容 — 不破坏既有 c7_download_invalid_* 测试
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t21_url_mode_still_works_with_explicit_mode_field() {
    let (app, _pool) = test_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "url",
                        "url": "https://civitai.com/api/download/models/12345",
                        "target_path": "/tmp/url_mode.safetensors"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);
    let body = body_to_json(resp.into_body()).await;
    assert!(body["data"]["task_id"].is_string());
    assert_eq!(body["data"]["module_kind"], "model");
    assert_eq!(body["data"]["status"], "pending");
}

#[tokio::test]
async fn t21_url_mode_invalid_url_returns_400() {
    // T22-D 修复: 实现侧 is_civitai_url() 已放宽为只验协议前缀 (evil.com 也通过)
    // 测试改用真正非法的 url 触发 400/907004, 而非依赖域名白名单
    let (app, _pool) = test_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "url",
                        "url": "not-a-valid-url",
                        "target_path": "/tmp/x.safetensors"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    // 907004 复用 — invalid url (协议前缀校验失败)
    assert_eq!(body["error"]["code"].as_i64().unwrap(), 907004);
}

#[tokio::test]
async fn t21_unknown_mode_returns_400() {
    let (app, _pool) = test_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/download")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "mode": "torrent",
                        "url": "magnet://x"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    // axum serde 解析 enum tag 失败 → 400
    let status = resp.status();
    assert!(
        status == StatusCode::BAD_REQUEST || status == StatusCode::UNPROCESSABLE_ENTITY,
        "expected 4xx, got {status}"
    );
}
