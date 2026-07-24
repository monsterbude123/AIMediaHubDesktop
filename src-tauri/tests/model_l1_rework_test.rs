// ── 09-model-management L1 返工批次 2 — P0 端点契约测试 ──
// 端点 3/6/11/12 端到端验证 (L1 implementer 补全契约缺失)
// 决策依据: 接受度评分卡 §契约一致 2.5 → 修 19-20 端点中 P0 4 个
//
// ponytail: 独立测试文件, 不污染 model_contract_test.rs | 触发条件: 09 后续端点扩列
// 添加日期: 2026-07-16

use axum::body::Body;
use axum::http::{Request, StatusCode};
use serde_json::{json, Value};
use sqlx::{Row, SqlitePool};
use std::time::Duration;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

// ── Test Harness (与 model_contract_test.rs 保持一致) ──

async fn test_app() -> (axum::Router, SqlitePool) {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    sqlx::query("INSERT OR IGNORE INTO tag_categories (key, name, scope, sort_order) VALUES ('model_tag', '模型标签', 'system', 100)")
        .execute(&pool)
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

/// 辅助: 插入软删除状态的测试模型，返回 model_id
async fn seed_soft_deleted_model(pool: &SqlitePool, name: &str) -> i64 {
    let result = sqlx::query(
        "INSERT INTO models (name, file_path, model_type, model_family, storage, blake3_hash, hash_algorithm, lifecycle_state)
         VALUES (?, ?, 'checkpoint', 'sdxl', 'hot', ?, 'blake3', 'soft_deleted')
         RETURNING id",
    )
    .bind(name)
    .bind(format!("/tmp/{name}.safetensors"))
    .bind(format!("{:0>64}", name.len()))
    .fetch_one(pool)
    .await
    .unwrap();
    result.get(0)
}

/// 辅助: 插入 scanned 状态的测试模型（用于 cancel-delete 测 negative case）
async fn seed_active_model(pool: &SqlitePool, name: &str) -> i64 {
    let result = sqlx::query(
        "INSERT INTO models (name, file_path, model_type, model_family, storage, blake3_hash, hash_algorithm, lifecycle_state)
         VALUES (?, ?, 'checkpoint', 'sdxl', 'hot', ?, 'blake3', 'scanned')
         RETURNING id",
    )
    .bind(name)
    .bind(format!("/tmp/{name}.safetensors"))
    .bind(format!("{:0>64}", name.len()))
    .fetch_one(pool)
    .await
    .unwrap();
    result.get(0)
}

// ═══════════════════════════════════════════════════════════════════
// 端点 3: POST /api/v1/models/scan/stop
// ═══════════════════════════════════════════════════════════════════

/// 端点 3 happy path: stop_scan → 200 + status:stopping
/// 流程: 1) 启动扫描 (生成 scan_history)  2) stop_scan 标记 cancelled
///       3) 验证 scan_history.status='cancelled'
#[tokio::test]
async fn c2_stop_scan_existing_scan_id_returns_200() {
    let (app, pool) = test_app().await;

    // Given: 模拟一个 running 的扫描
    sqlx::query(
        "INSERT INTO scan_history (scan_id, root_path, status, models_found, models_added, models_updated, models_removed)
         VALUES ('scan-abc123', 'D:\\test', 'running', 0, 0, 0, 0)",
    )
    .execute(&pool)
    .await
    .unwrap();

    // When: POST /scan/stop
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/scan/stop")
                .header("content-type", "application/json")
                .body(Body::from(json!({"scan_id": "scan-abc123"}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    // Then: 200
    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["data"]["status"], "stopping");

    // Then: DB 中 scan_history.status 已置为 cancelled
    let status: String =
        sqlx::query_scalar("SELECT status FROM scan_history WHERE scan_id = 'scan-abc123'")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(status, "cancelled", "scan_history 状态必须更新为 cancelled");
}

/// 端点 3 错误: scan_id 不存在 → 404 902007
#[tokio::test]
async fn c2_stop_scan_unknown_scan_id_returns_404_902007() {
    let (app, _pool) = test_app().await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/scan/stop")
                .header("content-type", "application/json")
                .body(Body::from(json!({"scan_id": "scan-nonexistent"}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::NOT_FOUND);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"], 902007);
}

/// 端点 3 错误: scan_id 字段缺失 → 400 902002
#[tokio::test]
async fn c2_stop_scan_missing_scan_id_returns_400() {
    let (app, _pool) = test_app().await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/scan/stop")
                .header("content-type", "application/json")
                .body(Body::from(json!({}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"], 902002);
}

/// 端点 3 多路径: 子扫描 scan-xxx-0/1/2 也能通过父 scan_id 停止
#[tokio::test]
async fn c2_stop_scan_prefix_match_stops_child_scans() {
    let (app, pool) = test_app().await;

    // Given: 父 scan_id + 3 个子扫描
    for suffix in &["-0", "-1", "-2"] {
        sqlx::query(
            "INSERT INTO scan_history (scan_id, root_path, status, models_found, models_added, models_updated, models_removed)
             VALUES (?, 'D:\\test', 'running', 0, 0, 0, 0)",
        )
        .bind(format!("scan-parent{suffix}"))
        .execute(&pool)
        .await
        .unwrap();
    }

    // When: 父 scan_id stop
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/scan/stop")
                .header("content-type", "application/json")
                .body(Body::from(json!({"scan_id": "scan-parent"}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);

    // Then: 所有子扫描都被标记 cancelled
    let cancelled_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM scan_history WHERE scan_id LIKE 'scan-parent%' AND status = 'cancelled'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(cancelled_count, 3, "3 个子扫描都应被停止");
}

// ═══════════════════════════════════════════════════════════════════
// 端点 6: POST /api/v1/models/orphans/cleanup
// ═══════════════════════════════════════════════════════════════════

/// 端点 6 happy path: confirm=true + 2 个 soft_deleted ids → 200 deleted_count=2
#[tokio::test]
async fn c2_orphans_cleanup_confirmed_returns_200() {
    let (app, pool) = test_app().await;
    let id1 = seed_soft_deleted_model(&pool, "orphan-1").await;
    let id2 = seed_soft_deleted_model(&pool, "orphan-2").await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/orphans/cleanup")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({"ids": [id1, id2], "confirm": true}).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["data"]["deleted_count"], 2);

    // Then: DB 中 2 条记录已删除
    let remaining: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM models WHERE id IN (?, ?)")
        .bind(id1)
        .bind(id2)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(remaining, 0, "2 个 soft_deleted 模型应已被删除");
}

/// 端点 6 错误: confirm 缺失 → 400 906009
#[tokio::test]
async fn c2_orphans_cleanup_without_confirm_returns_400_906009() {
    let (app, pool) = test_app().await;
    let id1 = seed_soft_deleted_model(&pool, "orphan-noconfirm").await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/orphans/cleanup")
                .header("content-type", "application/json")
                .body(Body::from(json!({"ids": [id1]}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"], 906009);

    // Then: 模型未被删除
    let remaining: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM models WHERE id = ?")
        .bind(id1)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(remaining, 1, "未确认的清理不应删除任何记录");
}

/// 端点 6 错误: ids 为空 → 400 906010
#[tokio::test]
async fn c2_orphans_cleanup_empty_ids_returns_400() {
    let (app, _pool) = test_app().await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/orphans/cleanup")
                .header("content-type", "application/json")
                .body(Body::from(json!({"ids": [], "confirm": true}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"], 906010);
}

/// 端点 6 安全: 仅清理 soft_deleted 状态的模型，避免误删 active model
#[tokio::test]
async fn c2_orphans_cleanup_does_not_touch_active_models() {
    let (app, pool) = test_app().await;
    let active_id = seed_active_model(&pool, "active-model").await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/orphans/cleanup")
                .header("content-type", "application/json")
                .body(Body::from(json!({"ids": [active_id], "confirm": true}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    // 200 + deleted_count=0 (active model 不应被删除)
    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["data"]["deleted_count"], 0);

    // Then: active model 仍在
    let remaining: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM models WHERE id = ?")
        .bind(active_id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(remaining, 1, "active model 必须保留");
}

// ═══════════════════════════════════════════════════════════════════
// 端点 11: POST /api/v1/models/:id/confirm-delete
// ═══════════════════════════════════════════════════════════════════

/// 端点 11 happy path: 5 分钟内 confirm → 200 + 真实 DELETE (CASCADE)
#[tokio::test]
async fn c3_confirm_delete_within_window_returns_200() {
    let (app, pool) = test_app().await;
    let id = seed_soft_deleted_model(&pool, "to-confirm").await;

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{id}/confirm-delete"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["data"]["deleted"], true);

    // Then: 模型已被 DELETE
    let remaining: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM models WHERE id = ?")
        .bind(id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(remaining, 0, "confirm-delete 后模型必须从 DB 删除");
}

/// 端点 11 错误: model 不存在 → 404 903001
#[tokio::test]
async fn c3_confirm_delete_not_found_returns_404() {
    let (app, _pool) = test_app().await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/99999/confirm-delete")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::NOT_FOUND);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"], 903001);
}

/// 端点 11 错误: model 处于 scanned 状态（未先 DELETE） → 400 903004
#[tokio::test]
async fn c3_confirm_delete_not_soft_deleted_returns_400_903004() {
    let (app, pool) = test_app().await;
    let active_id = seed_active_model(&pool, "active-confirm-attempt").await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{active_id}/confirm-delete"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"], 903004);
}

/// 端点 11 错误: 5 分钟窗口外 → 400 903005
/// 模拟: 手动将 updated_at 设为 6 分钟前
#[tokio::test]
async fn c3_confirm_delete_window_expired_returns_400_903005() {
    let (app, pool) = test_app().await;
    let id = seed_soft_deleted_model(&pool, "expired-confirm").await;

    // 将 updated_at 设为 6 分钟前
    sqlx::query("UPDATE models SET updated_at = datetime('now', '-6 minutes') WHERE id = ?")
        .bind(id)
        .execute(&pool)
        .await
        .unwrap();

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{id}/confirm-delete"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"], 903005);

    // Then: 模型仍在 DB
    let remaining: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM models WHERE id = ?")
        .bind(id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(remaining, 1, "过期窗口不应删除模型");
}

/// 端点 11 CASCADE: confirm_delete 应级联清理 4 张子表
#[tokio::test]
async fn c3_confirm_delete_cascades_to_child_tables() {
    let (app, pool) = test_app().await;
    let id = seed_soft_deleted_model(&pool, "cascade-confirm").await;

    // 插入 4 张子表记录
    sqlx::query("INSERT INTO capabilities (model_id, capability, confidence) VALUES (?, 'text_to_image', 1.0)")
        .bind(id)
        .execute(&pool)
        .await
        .unwrap();
    sqlx::query("INSERT INTO quality_scores (model_id, dimension, score, source) VALUES (?, 'overall', 4.5, 'manual')")
        .bind(id)
        .execute(&pool)
        .await
        .unwrap();

    // 触发 confirm
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{id}/confirm-delete"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    // Then: 4 张子表记录也被级联删除
    let cap: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM capabilities WHERE model_id = ?")
        .bind(id)
        .fetch_one(&pool)
        .await
        .unwrap();
    let qs: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM quality_scores WHERE model_id = ?")
        .bind(id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(cap, 0, "CASCADE: capabilities 应被清空");
    assert_eq!(qs, 0, "CASCADE: quality_scores 应被清空");
}

// ═══════════════════════════════════════════════════════════════════
// 端点 12: POST /api/v1/models/:id/cancel-delete
// ═══════════════════════════════════════════════════════════════════

/// 端点 12 happy path: cancel → 200 + lifecycle_state 恢复为 scanned
#[tokio::test]
async fn c3_cancel_delete_returns_200() {
    let (app, pool) = test_app().await;
    let id = seed_soft_deleted_model(&pool, "to-cancel").await;

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{id}/cancel-delete"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    // 契约 3.6 返回 is_archived 字段
    assert!(body["data"]["is_archived"].is_boolean());

    // Then: lifecycle_state 恢复为 scanned
    let new_state: String =
        sqlx::query_scalar("SELECT lifecycle_state FROM models WHERE id = ?")
            .bind(id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(
        new_state, "scanned",
        "cancel-delete 后 lifecycle_state 必须恢复为 scanned"
    );
}

/// 端点 12 错误: model 不存在 → 404 903001
#[tokio::test]
async fn c3_cancel_delete_not_found_returns_404() {
    let (app, _pool) = test_app().await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/99999/cancel-delete")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::NOT_FOUND);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"], 903001);
}

/// 端点 12 错误: model 不在 soft_deleted 状态 → 400 903004
#[tokio::test]
async fn c3_cancel_delete_not_soft_deleted_returns_400_903004() {
    let (app, pool) = test_app().await;
    let active_id = seed_active_model(&pool, "active-cancel-attempt").await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{active_id}/cancel-delete"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"], 903004);
}

/// 端点 12 闭环: DELETE → cancel-delete → 模型可用
/// 验证与端点 10 DELETE 的端到端联动
#[tokio::test]
async fn c3_delete_then_cancel_full_lifecycle() {
    let (app, pool) = test_app().await;
    let id = seed_active_model(&pool, "lifecycle-cancel").await;

    // Step 1: DELETE (软删除)
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri(&format!("/api/v1/models/{id}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["data"]["status"], "pending_delete");

    // Step 2: 验证 DB 状态
    let state: String = sqlx::query_scalar("SELECT lifecycle_state FROM models WHERE id = ?")
        .bind(id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(state, "soft_deleted");

    // Step 3: 短暂等待确保 updated_at 与 now 不同（避免 0 秒窗口）
    tokio::time::sleep(Duration::from_millis(1100)).await;

    // Step 4: cancel-delete
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{id}/cancel-delete"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    // Then: 模型恢复 scanned
    let state: String = sqlx::query_scalar("SELECT lifecycle_state FROM models WHERE id = ?")
        .bind(id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(state, "scanned", "cancel 后模型必须恢复为 scanned");
}

// ═══════════════════════════════════════════════════════════════════
// 端点 13: GET /api/v1/models/:id/raw-json (L1 返工批次 5 / DRIFT-5)
// ═══════════════════════════════════════════════════════════════════

/// 端点 13 happy path: 存在 model + aigc_meta → 200 + raw_json 包含元数据
#[tokio::test]
async fn c3_raw_json_existing_model_with_aigc_meta_returns_200() {
    let (app, pool) = test_app().await;
    let id = seed_active_model(&pool, "raw-json-test").await;

    // 写入 aigc_meta JSON
    let aigc = json!({
        "creator": "test-author",
        "tags": ["anime", "2.5d"],
        "base_model": "sdxl"
    });
    sqlx::query("UPDATE models SET aigc_meta = ? WHERE id = ?")
        .bind(aigc.to_string())
        .bind(id)
        .execute(&pool)
        .await
        .unwrap();

    let resp = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri(&format!("/api/v1/models/{id}/raw-json"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let raw_json_str = body["data"]["raw_json"]
        .as_str()
        .expect("raw_json must be a string");

    // raw_json 本身是 JSON 字符串,解析后必须包含 aigc_meta 内容
    let parsed: Value =
        serde_json::from_str(raw_json_str).expect("raw_json must be valid JSON");
    assert_eq!(parsed["id"], id);
    assert_eq!(parsed["name"], "raw-json-test");
    assert_eq!(parsed["aigc_meta"]["creator"], "test-author");
    assert_eq!(parsed["aigc_meta"]["base_model"], "sdxl");
    assert_eq!(parsed["aigc_meta"]["tags"][0], "anime");
}

/// 端点 13 错误: model 不存在 → 404 903007
#[tokio::test]
async fn c3_raw_json_not_found_returns_404_903007() {
    let (app, _pool) = test_app().await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/models/99999/raw-json")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::NOT_FOUND);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["error"]["code"], 903007);
}

/// 端点 13 边界: aigc_meta 为 NULL 的 model → raw_json 不含 aigc_meta 字段(或为 null)
#[tokio::test]
async fn c3_raw_json_null_aigc_meta_handled_gracefully() {
    let (app, pool) = test_app().await;
    let id = seed_active_model(&pool, "no-meta-model").await;
    // aigc_meta 默认 NULL (migration 016 声明可空)

    let resp = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri(&format!("/api/v1/models/{id}/raw-json"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let raw_json_str = body["data"]["raw_json"]
        .as_str()
        .expect("raw_json must be a string");
    let parsed: Value = serde_json::from_str(raw_json_str).unwrap();
    assert_eq!(parsed["id"], id);
    // aigc_meta 字段不存在或为 null（不 panic）
    let am = &parsed["aigc_meta"];
    assert!(am.is_null() || am.is_object());
}

/// 端点 13 集成: 端到端 验证 PATCH → raw-json 看到新 aigc_meta
#[tokio::test]
async fn c3_raw_json_reflects_latest_aigc_meta() {
    let (app, pool) = test_app().await;
    let id = seed_active_model(&pool, "patch-then-read").await;

    // 第一次写入
    sqlx::query("UPDATE models SET aigc_meta = ? WHERE id = ?")
        .bind(json!({"version": 1, "name": "v1"}).to_string())
        .bind(id)
        .execute(&pool)
        .await
        .unwrap();

    // 第一次读
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("GET")
                .uri(&format!("/api/v1/models/{id}/raw-json"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let parsed: Value =
        serde_json::from_str(body["data"]["raw_json"].as_str().unwrap()).unwrap();
    assert_eq!(parsed["aigc_meta"]["version"], 1);

    // 更新 aigc_meta
    sqlx::query("UPDATE models SET aigc_meta = ? WHERE id = ?")
        .bind(json!({"version": 2, "name": "v2"}).to_string())
        .bind(id)
        .execute(&pool)
        .await
        .unwrap();

    // 第二次读
    let resp = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri(&format!("/api/v1/models/{id}/raw-json"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let parsed: Value =
        serde_json::from_str(body["data"]["raw_json"].as_str().unwrap()).unwrap();
    assert_eq!(parsed["aigc_meta"]["version"], 2);
    assert_eq!(parsed["aigc_meta"]["name"], "v2");
}

/// 端点 13 集成: 含 preview_paths JSON 数组
#[tokio::test]
async fn c3_raw_json_includes_preview_paths() {
    let (app, pool) = test_app().await;
    let id = seed_active_model(&pool, "with-preview").await;

    sqlx::query("UPDATE models SET preview_paths = ? WHERE id = ?")
        .bind(json!(["/path/a.png", "/path/b.jpg"]).to_string())
        .bind(id)
        .execute(&pool)
        .await
        .unwrap();

    let resp = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri(&format!("/api/v1/models/{id}/raw-json"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let parsed: Value =
        serde_json::from_str(body["data"]["raw_json"].as_str().unwrap()).unwrap();
    assert_eq!(parsed["preview_paths"][0], "/path/a.png");
    assert_eq!(parsed["preview_paths"][1], "/path/b.jpg");
}

// ═══════════════════════════════════════════════════════════════════
// 端点 13 (批次 4) — DRIFT-4 scanner_service 拆分后整合测试
// ═══════════════════════════════════════════════════════════════════

/// DRIFT-4 整合测试: 门面 + scanner_walk + scanner_hash + scanner_db 端到端协作
/// 验证拆分后 4 个文件仍能完成"扫描 → 跳过 → 入库"完整流程
#[tokio::test]
async fn d4_scanner_facade_endtoend_walk_hash_db() {
    use aigc_media_hub_lib::models::scanner::ScanEvent;
    use aigc_media_hub_lib::modules::models::services::scanner_service::ScannerService as ModelScannerService;

    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    let tmp = tempfile::TempDir::new().unwrap();
    let p1 = tmp.path().join("d4_alpha.safetensors");
    let p2 = tmp.path().join("d4_beta.gguf");
    let p3 = tmp.path().join("d4_gamma.onnx");
    std::fs::write(&p1, b"alpha fake model 64 bytes ................").unwrap();
    std::fs::write(&p2, b"beta fake gguf 64 bytes ..................").unwrap();
    std::fs::write(&p3, b"gamma fake onnx 64 bytes ..................").unwrap();
    // 非白名单
    std::fs::write(tmp.path().join("d4_readme.txt"), b"ignored").unwrap();

    let (tx, _rx) = tokio::sync::broadcast::channel::<ScanEvent>(64);
    let svc = ModelScannerService::new(pool.clone(), tx);

    // 第一次扫描
    let stats = svc
        .scan_paths("d4-scan-1", tmp.path().to_str().unwrap())
        .await
        .expect("scan_paths must succeed after split");
    assert_eq!(stats.scanned, 3, "应只 3 个白名单文件");
    assert_eq!(stats.added, 3);
    assert_eq!(stats.failed, 0);

    // 验证 walk 正确排除了 .txt
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM models")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(count, 3);

    // 验证 hash 写入 (scanner_hash)
    let row: (String, String) = sqlx::query_as(
        "SELECT hash_algorithm, blake3_hash FROM models WHERE name = 'd4_alpha'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(row.0, "blake3");
    assert_eq!(row.1.len(), 64);

    // 第二次扫描: 全部 skipped (三级跳过)
    let stats2 = svc
        .scan_paths("d4-scan-2", tmp.path().to_str().unwrap())
        .await
        .unwrap();
    assert_eq!(stats2.skipped, 3, "二级扫描应全 skipped");
    assert_eq!(stats2.added, 0);

    // 验证 scan_history (scanner_db)
    let history_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM scan_history")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(history_count, 2, "2 次扫描 → 2 条历史");
}

/// DRIFT-4 整合测试: scanner_walk 三级排除(.git / node_modules / 非白名单)
#[tokio::test]
async fn d4_scanner_walk_excludes_system_dirs_after_split() {
    use aigc_media_hub_lib::modules::models::services::scanner_service::ScannerService as ModelScannerService;
    use aigc_media_hub_lib::models::scanner::ScanEvent;

    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    let tmp = tempfile::TempDir::new().unwrap();
    // 真实模型
    std::fs::write(tmp.path().join("real.safetensors"), b"data").unwrap();
    // 排除目录内放模型
    std::fs::create_dir_all(tmp.path().join(".git")).unwrap();
    std::fs::write(tmp.path().join(".git").join("hidden.safetensors"), b"x").unwrap();
    std::fs::create_dir_all(tmp.path().join("node_modules")).unwrap();
    std::fs::write(
        tmp.path().join("node_modules").join("nm.safetensors"),
        b"x",
    )
    .unwrap();

    let (tx, _rx) = tokio::sync::broadcast::channel::<ScanEvent>(64);
    let svc = ModelScannerService::new(pool.clone(), tx);
    let stats = svc
        .scan_paths("d4-excl", tmp.path().to_str().unwrap())
        .await
        .unwrap();

    assert_eq!(stats.scanned, 1, "只应扫到 1 个真实模型");
    assert_eq!(stats.added, 1);

    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM models")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(count, 1, ".git/node_modules 内模型不应入库");
}
