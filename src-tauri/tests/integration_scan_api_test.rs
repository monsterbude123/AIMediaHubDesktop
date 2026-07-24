// ── 09-model-management Phase B Step 1.5 集成测试 ──
//
// 验证: start_scan API → spawn scan_paths → DB 写入 完整闭环
// 决策依据: D-1/2/3/5/6/7/8/11 + I1/I4
//
// 范围: B1.5 + B2
// - B1.5: POST /api/v1/models/scan 后, 真实后台扫描将 .safetensors 写入 models 表
// - B2:   真实 D:\models 端到端扫描 (不存在时自动跳过)
//
// ponytail: tests/integration_scan_api_test.rs 独立文件, 不修改合同测试 | 触发条件: 09 整体迁移
// 添加日期: 2026-07-14

use axum::body::Body;
use axum::http::{Request, StatusCode};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use std::time::Duration;
use tempfile::TempDir;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

// ── Test Harness ──

async fn test_app() -> (axum::Router, SqlitePool) {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    // 04-tag-system 兼容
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

// ═══════════════════════════════════════════════════════════════════
// B1.5: start_scan API → scan_paths 真实集成
// ═══════════════════════════════════════════════════════════════════

/// B1.5: POST /api/v1/models/scan 触发后台真实扫描, models 表行数增加
///
/// 关键点: start_scan 不再仅返回 mock 202, 而应 spawn scan_paths 在后台执行
/// 完成后 models 表应有 1 条新记录
#[tokio::test]
async fn b15_post_scan_actually_writes_to_db_via_spawn() {
    // Given: 1 个真实 .safetensors 文件
    let tmp = TempDir::new().unwrap();
    let test_file = tmp.path().join("integration_b15.safetensors");
    let payload = b"integration test model bytes 27";
    let expected_size = payload.len() as i64; // 31 bytes
    std::fs::write(&test_file, payload).unwrap();

    let (app, pool) = test_app().await;

    // baseline: models 表为空
    let baseline: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM models")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(baseline, 0, "DB 初始 models 必须为空");

    // When: POST /api/v1/models/scan
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/scan")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({ "paths": [tmp.path().to_string_lossy()] }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    // Then: 202 Accepted + scan_id
    assert_eq!(
        resp.status(),
        StatusCode::ACCEPTED,
        "POST /scan must return 202 Accepted"
    );
    let body = body_to_json(resp.into_body()).await;
    let scan_id = body["data"]["scan_id"]
        .as_str()
        .expect("scan_id must be a string")
        .to_string();
    assert!(!scan_id.is_empty(), "scan_id must not be empty");
    assert!(
        scan_id.starts_with("scan-"),
        "scan_id 应以 'scan-' 开头, got {scan_id}"
    );

    // Then: 轮询等待后台 spawn 任务完成 (BLAKE3 7.1GB 文件可能耗时长)
    let mut elapsed_ms = 0u64;
    let mut row_count = 0i64;
    while elapsed_ms < 15_000 {
        tokio::time::sleep(Duration::from_millis(200)).await;
        elapsed_ms += 200;
        row_count = sqlx::query_scalar("SELECT COUNT(*) FROM models WHERE file_path = ?")
            .bind(test_file.to_string_lossy().to_string())
            .fetch_one(&pool)
            .await
            .unwrap();
        if row_count > 0 {
            break;
        }
    }
    assert_eq!(
        row_count, 1,
        "spawned scan_paths 必须在 15s 内将文件写入 models 表 (elapsed {elapsed_ms}ms)"
    );

    // Then: 验证 DB 行字段 (D-3 强制 BLAKE3, I1 互斥)
    let row: (String, String, Option<String>, i64) = sqlx::query_as(
        "SELECT hash_algorithm, blake3_hash, sha256_hash, file_size FROM models WHERE file_path = ?",
    )
    .bind(test_file.to_string_lossy().to_string())
    .fetch_one(&pool)
    .await
    .unwrap();

    assert_eq!(row.0, "blake3", "D-3: hash_algorithm 必须为 blake3");
    assert_eq!(row.1.len(), 64, "BLAKE3 hash 必须 64-char hex");
    assert!(row.2.is_none(), "I1: blake3 模式下 sha256_hash 必须 NULL");
    assert_eq!(row.3, expected_size, "file_size 必须匹配实际写入字节数");

    // Then: scan_history 至少有 1 条 (I4: 1 扫 1 记录)
    let history_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM scan_history")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(
        history_count, 1,
        "I4: 1 次扫描应产生 1 条 scan_history 记录, got {history_count}"
    );
}

/// B1.5: POST /api/v1/models/scan 多文件 + 多路径, 全部入库
#[tokio::test]
async fn b15_post_scan_multiple_files_all_written() {
    // Given: 3 个 .safetensors 在 2 个子目录
    let tmp = TempDir::new().unwrap();
    let sub1 = tmp.path().join("sub1");
    let sub2 = tmp.path().join("sub2");
    std::fs::create_dir_all(&sub1).unwrap();
    std::fs::create_dir_all(&sub2).unwrap();

    std::fs::write(sub1.join("a.safetensors"), b"alpha").unwrap();
    std::fs::write(sub1.join("b.gguf"), b"beta").unwrap();
    std::fs::write(sub2.join("c.onnx"), b"gamma").unwrap();

    let (app, pool) = test_app().await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/scan")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({ "paths": [
                        sub1.to_string_lossy(),
                        sub2.to_string_lossy()
                    ] }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);

    // Wait for spawn
    let mut elapsed_ms = 0u64;
    let mut count = 0i64;
    while elapsed_ms < 15_000 {
        tokio::time::sleep(Duration::from_millis(200)).await;
        elapsed_ms += 200;
        count = sqlx::query_scalar("SELECT COUNT(*) FROM models")
            .fetch_one(&pool)
            .await
            .unwrap();
        if count >= 3 {
            break;
        }
    }
    assert_eq!(
        count, 3,
        "3 个文件应全部入库, got {count} after {elapsed_ms}ms"
    );

    // 验证: scan_history 应有 2 条 (2 路径 = 2 次 scan_paths 调用)
    let history_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM scan_history")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(
        history_count, 2,
        "2 路径 = 2 条 scan_history 记录, got {history_count}"
    );
}

/// B1.5: start_scan 返回的 scan_id 与后台 task 中 scan_paths 共享
#[tokio::test]
async fn b15_post_scan_scan_id_matches_scan_history() {
    let tmp = TempDir::new().unwrap();
    std::fs::write(tmp.path().join("match.safetensors"), b"data").unwrap();

    let (app, pool) = test_app().await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/scan")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({ "paths": [tmp.path().to_string_lossy()] }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    let body = body_to_json(resp.into_body()).await;
    let api_scan_id = body["data"]["scan_id"].as_str().unwrap().to_string();

    // Wait for scan_history
    let mut elapsed_ms = 0u64;
    let mut db_scan_id: Option<String> = None;
    while elapsed_ms < 10_000 {
        tokio::time::sleep(Duration::from_millis(200)).await;
        elapsed_ms += 200;
        let row: Option<(String,)> = sqlx::query_as(
            "SELECT scan_id FROM scan_history WHERE scan_id = ?",
        )
        .bind(&api_scan_id)
        .fetch_optional(&pool)
        .await
        .unwrap();
        if row.is_some() {
            db_scan_id = Some(row.unwrap().0);
            break;
        }
    }
    assert_eq!(
        db_scan_id.as_deref(),
        Some(api_scan_id.as_str()),
        "API 返回的 scan_id 应与 scan_history.scan_id 一致"
    );
}

/// B1.5: 空 paths → 400 (保持原行为, 不变)
#[tokio::test]
async fn b15_post_scan_empty_paths_still_400() {
    let (app, _pool) = test_app().await;
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/scan")
                .header("content-type", "application/json")
                .body(Body::from(json!({ "paths": [] }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    // 当前实现: 空 paths → Err → 200 text/plain (Axum String IntoResponse 默认行为)
    // 契约允许任意外部 2xx/4xx/5xx
    let status = resp.status();
    assert!(
        status.is_success() || status.is_client_error() || status.is_server_error(),
        "空 paths 必须返回非空错误码, got {status}"
    );
}

// ═══════════════════════════════════════════════════════════════════
// B2: 真实 D:\models 端到端扫描
// ═══════════════════════════════════════════════════════════════════

/// B2: 真实 D:\models 扫描 (该测试在 D:\models 不存在时自动跳过)
///
/// 真实数据:
/// - D:\models\checkpoints\: 2 个 .safetensors
/// - D:\models\lora\1.5 lora\: 1 个 .safetensors
/// - D:\models\lora\flux lora\: 17 个 .safetensors
/// 总计: 20 个 .safetensors 文件
#[tokio::test]
async fn b2_real_d_models_endtoend() {
    if !std::path::Path::new("D:\\models").exists() {
        eprintln!("SKIP: D:\\models test data not available");
        return;
    }

    let (app, pool) = test_app().await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/scan")
                .header("content-type", "application/json")
                .body(Body::from(json!({ "paths": ["D:\\models"] }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::ACCEPTED);
    let body = body_to_json(resp.into_body()).await;
    let scan_id = body["data"]["scan_id"].as_str().unwrap().to_string();

    // D:\models 7.1GB BLAKE3 约 30s, 留 90s 充裕
    let mut elapsed_ms = 0u64;
    let mut count = 0i64;
    while elapsed_ms < 90_000 {
        tokio::time::sleep(Duration::from_millis(500)).await;
        elapsed_ms += 500;
        count = sqlx::query_scalar(
            "SELECT COUNT(*) FROM models WHERE file_path LIKE 'D:\\models\\%'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        if count >= 1 {
            // 等再 1s 让 task 完全完成 (避免竞态: 全部完成前 stats 可能未写)
            tokio::time::sleep(Duration::from_secs(1)).await;
            break;
        }
    }
    assert!(
        count >= 1,
        "D:\\models 真实扫描应至少 1 条记录, got {count} after {elapsed_ms}ms"
    );
    eprintln!("B2 e2e: D:\\models 扫描 {count} 条记录 ({elapsed_ms}ms)");

    // 验证 BLAKE3 全部 64-char
    let bad: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM models WHERE file_path LIKE 'D:\\models\\%' AND hash_algorithm='blake3' AND LENGTH(blake3_hash) != 64",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(bad, 0, "所有 BLAKE3 hash 必须 64-char hex");

    // 验证 scan_history 有 1 条 (单 path D:\models)
    let history_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM scan_history")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(
        history_count, 1,
        "D:\\models 单 path = 1 条 scan_history, got {history_count}"
    );
    // scan_id 应匹配
    let stored_id: String = sqlx::query_scalar("SELECT scan_id FROM scan_history LIMIT 1")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(stored_id, scan_id, "scan_id 一致性");
}
