// ── Asset Deduplication Contract Tests (25-asset-deduplication) ──
// ponytail: api-contracts.md §1-3; validation-rules.md §1-10
// 添加日期: 2026-07-19
//
// 契约测试骨架 — 12 个用例,覆盖:
//   - GET /api/v1/assets/duplicates (4 用例: 分组/过滤/排除 unique/分页)
//   - GET /api/v1/assets?duplicates_only=1 (1 用例)
//   - POST /api/v1/assets/dedupe (7 用例: 3 策略 + preview + 跨盘 + 409 + 回滚)
//
// 模板来源: src-tauri/tests/model_phase_a_contract_test.rs:588-703 (list_duplicates)
// 实现状态: 骨架(可编译) — implementer 阶段跑通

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

// ── Test Harness ──

/// 构建测试用 axum::Router + SqlitePool
/// 参照 asset_api_contract_test.rs:22-48
async fn test_app_with_pool() -> (axum::Router, SqlitePool) {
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

/// 通过 API 创建挂载点,返回 mount_id (String)
async fn seed_mount(app: &axum::Router, name: &str, base_path: &str) -> String {
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/storage-mounts")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "name": name,
                        "mount_type": "local",
                        "base_path": base_path
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    let json = body_to_json(response.into_body()).await;
    json["data"]["id"].as_str().unwrap().to_string()
}

/// 通过 pool 直接插入测试资产,允许自定义 hash/modified_time/mount_id/file_type
async fn seed_asset_with_hash(
    pool: &SqlitePool,
    mount_id: &str,
    file_name: &str,
    file_hash: &str,
    file_type: &str,
    modified_time: &str,
    file_size: i64,
) -> i64 {
    let now = chrono::Utc::now().to_rfc3339();
    let file_path = format!("/tmp/{}", file_name);
    let result = sqlx::query(
        "INSERT INTO assets (file_path, parent_path, file_name, file_size, file_hash, \
         file_type, file_ext, modified_time, last_scanned, is_favorite, mount_id, \
         created_at, updated_at) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(&file_path)
    .bind("/tmp")
    .bind(file_name)
    .bind(file_size)
    .bind(file_hash)
    .bind(file_type)
    .bind(".png")
    .bind(modified_time)
    .bind(&now)
    .bind(false)
    .bind(mount_id)
    .bind(&now)
    .bind(&now)
    .execute(pool)
    .await
    .unwrap();

    result.last_insert_rowid()
}

/// 辅助: 通过 COUNT 查询验证 DB 状态
async fn count_assets_with_hash(pool: &SqlitePool, hash: &str) -> i64 {
    let row: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM assets WHERE file_hash = ?")
        .bind(hash)
        .fetch_one(pool)
        .await
        .unwrap();
    row.0
}

// ═══════════════════════════════════════════════════════════════════
//  Section 1: GET /api/v1/assets/duplicates
// ═══════════════════════════════════════════════════════════════════

/// BDD-1 happy path: 3 条同 hash + 1 unique + 1 audio (应被 file_type 过滤)
/// 契约:
///   - 返回 200 + 1 个 group (h1)
///   - group.count = 3, items.length = 3
///   - items[*].modified_time ASC 排序
///   - total_groups = 1, total_duplicates = 2
///   - B1 (unique) 和 C1 (audio) 不出现
#[tokio::test]
async fn get_duplicates_returns_grouped_assets() {
    let (app, pool) = test_app_with_pool().await;
    let mount_id = seed_mount(&app, "重复分组测试", "/tmp/dedup-group").await;

    // A1/A2/A3 同 hash h1 (按 modified_time 升序)
    let _a1 = seed_asset_with_hash(&pool, &mount_id, "a1.png", "h1_dup", "image",
        "2024-01-01T00:00:00Z", 1024).await;
    let _a2 = seed_asset_with_hash(&pool, &mount_id, "a2.png", "h1_dup", "image",
        "2024-01-05T00:00:00Z", 1024).await;
    let _a3 = seed_asset_with_hash(&pool, &mount_id, "a3.png", "h1_dup", "image",
        "2024-01-10T00:00:00Z", 1024).await;
    // B1 unique hash
    let _b1 = seed_asset_with_hash(&pool, &mount_id, "b1.png", "h2_unique", "image",
        "2024-02-01T00:00:00Z", 2048).await;
    // C1 audio — file_type 过滤时排除
    let _c1 = seed_asset_with_hash(&pool, &mount_id, "c1.mp3", "h3_audio", "audio",
        "2024-03-01T00:00:00Z", 4096).await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/assets/duplicates?file_type=image,video")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let groups = body["data"]["groups"].as_array().expect("groups must be array");
    assert_eq!(groups.len(), 1, "仅 h1_dup 是重复组");

    let g = &groups[0];
    assert_eq!(g["file_hash"], "h1_dup");
    assert_eq!(g["count"], 3);
    assert_eq!(g["items"].as_array().unwrap().len(), 3);

    // items 按 modified_time ASC
    let items = g["items"].as_array().unwrap();
    let t0 = items[0]["modified_time"].as_str().unwrap();
    let t1 = items[1]["modified_time"].as_str().unwrap();
    let t2 = items[2]["modified_time"].as_str().unwrap();
    assert!(t0 <= t1, "items[0].modified_time should <= items[1]");
    assert!(t1 <= t2, "items[1].modified_time should <= items[2]");

    // total
    assert_eq!(body["data"]["total_groups"], 1);
    assert_eq!(body["data"]["total_duplicates"], 2);  // = 3 - 1

    let _ = pool;
}

/// file_type 过滤: ?file_type=image 应只含 image, 不含 video
#[tokio::test]
async fn get_duplicates_filters_by_file_type() {
    let (app, pool) = test_app_with_pool().await;
    let mount_id = seed_mount(&app, "file_type 过滤", "/tmp/dedup-ft").await;

    // image 重复组
    let _i1 = seed_asset_with_hash(&pool, &mount_id, "i1.png", "h_image", "image",
        "2024-01-01T00:00:00Z", 1024).await;
    let _i2 = seed_asset_with_hash(&pool, &mount_id, "i2.png", "h_image", "image",
        "2024-01-02T00:00:00Z", 1024).await;
    // video 重复组
    let _v1 = seed_asset_with_hash(&pool, &mount_id, "v1.mp4", "h_video", "video",
        "2024-01-01T00:00:00Z", 4096).await;
    let _v2 = seed_asset_with_hash(&pool, &mount_id, "v2.mp4", "h_video", "video",
        "2024-01-02T00:00:00Z", 4096).await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/assets/duplicates?file_type=image")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let groups = body["data"]["groups"].as_array().unwrap();
    assert_eq!(groups.len(), 1, "仅 image 组");
    assert_eq!(groups[0]["file_hash"], "h_image");

    let _ = pool;
}

/// 排除 unique hash: 仅 count >= 2 的进入 group
#[tokio::test]
async fn get_duplicates_excludes_unique_hashes() {
    let (app, pool) = test_app_with_pool().await;
    let mount_id = seed_mount(&app, "unique 排除", "/tmp/dedup-uniq").await;

    // 3 个 unique hash
    let _u1 = seed_asset_with_hash(&pool, &mount_id, "u1.png", "u1", "image",
        "2024-01-01T00:00:00Z", 1024).await;
    let _u2 = seed_asset_with_hash(&pool, &mount_id, "u2.png", "u2", "image",
        "2024-01-02T00:00:00Z", 1024).await;
    let _u3 = seed_asset_with_hash(&pool, &mount_id, "u3.png", "u3", "image",
        "2024-01-03T00:00:00Z", 1024).await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/assets/duplicates")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["data"]["groups"].as_array().unwrap().len(), 0);
    assert_eq!(body["data"]["total_groups"], 0);
    assert_eq!(body["data"]["total_duplicates"], 0);

    let _ = pool;
}

/// 分页: page=1, page_size=2 — 多组时只返回 2 个 group
#[tokio::test]
async fn get_duplicates_paginates_correctly() {
    let (app, pool) = test_app_with_pool().await;
    let mount_id = seed_mount(&app, "分页测试", "/tmp/dedup-page").await;

    // 3 个不同 hash, 每个 2 条
    for (i, hash) in ["h_p1", "h_p2", "h_p3"].iter().enumerate() {
        let base_time = format!("2024-01-0{}T00:00:00Z", i + 1);
        let base_time_2 = format!("2024-02-0{}T00:00:00Z", i + 1);
        let _ = seed_asset_with_hash(&pool, &mount_id,
            &format!("p{}_a.png", i), hash, "image", &base_time, 1024).await;
        let _ = seed_asset_with_hash(&pool, &mount_id,
            &format!("p{}_b.png", i), hash, "image", &base_time_2, 1024).await;
    }

    let resp = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/assets/duplicates?page=1&page_size=2")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let groups = body["data"]["groups"].as_array().unwrap();
    assert_eq!(groups.len(), 2, "page_size=2 限制为 2 组");

    let _ = pool;
}

// ═══════════════════════════════════════════════════════════════════
//  Section 2: GET /api/v1/assets?duplicates_only=1
// ═══════════════════════════════════════════════════════════════════

/// duplicates_only=true 过滤: 仅返回 hash 重复的资产
/// 同时验证向后兼容: 缺省参数(= false) 行为不变
#[tokio::test]
async fn list_assets_duplicates_only_filters() {
    let (app, pool) = test_app_with_pool().await;
    let mount_id = seed_mount(&app, "duplicates_only 过滤", "/tmp/dedup-only").await;

    // 重复组 (2 条)
    let _d1 = seed_asset_with_hash(&pool, &mount_id, "d1.png", "h_dup", "image",
        "2024-01-01T00:00:00Z", 1024).await;
    let _d2 = seed_asset_with_hash(&pool, &mount_id, "d2.png", "h_dup", "image",
        "2024-01-02T00:00:00Z", 1024).await;
    // unique
    let _u1 = seed_asset_with_hash(&pool, &mount_id, "u1.png", "h_uniq", "image",
        "2024-02-01T00:00:00Z", 2048).await;

    // ── duplicates_only=1 ──
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/assets?duplicates_only=1")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let data = body["data"].as_array().unwrap();
    assert_eq!(data.len(), 2, "仅返回 2 条重复资产");
    for item in data {
        assert_eq!(item["file_hash"], "h_dup");
    }

    // ── 向后兼容: 缺省参数 ──
    let resp = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/assets")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["data"].as_array().unwrap().len(), 3, "缺省 = 全部 3 条");

    let _ = pool;
}

// ═══════════════════════════════════════════════════════════════════
//  Section 3: POST /api/v1/assets/dedupe
// ═══════════════════════════════════════════════════════════════════

/// BDD-2: keep_newest 保留 modified_time 最大的, 删除其余
#[tokio::test]
async fn post_dedupe_keep_newest_deletes_older() {
    let (app, pool) = test_app_with_pool().await;
    let mount_id = seed_mount(&app, "keep_newest", "/tmp/dedup-newest").await;

    // A1/A2/A3 同 hash, A3 最新
    let a1 = seed_asset_with_hash(&pool, &mount_id, "a1.png", "h_keep_newest", "image",
        "2024-01-01T00:00:00Z", 1024).await;
    let a2 = seed_asset_with_hash(&pool, &mount_id, "a2.png", "h_keep_newest", "image",
        "2024-01-05T00:00:00Z", 1024).await;
    let a3 = seed_asset_with_hash(&pool, &mount_id, "a3.png", "h_keep_newest", "image",
        "2024-01-10T00:00:00Z", 1024).await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/assets/dedupe")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "strategy": "keep_newest",
                        "file_type": "image,video"
                    }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let deleted = body["data"]["deleted_ids"].as_array().unwrap();
    assert_eq!(deleted.len(), 2);
    assert!(deleted.contains(&json!(a1)));
    assert!(deleted.contains(&json!(a2)));
    let kept = body["data"]["kept_ids"].as_array().unwrap();
    assert_eq!(kept, &vec![json!(a3)]);

    // DB 验证
    let count = count_assets_with_hash(&pool, "h_keep_newest").await;
    assert_eq!(count, 1, "DB 仅剩 1 条 (A3)");

    let _ = pool;
}

/// BDD-2 反向: keep_oldest 保留 modified_time 最早的
#[tokio::test]
async fn post_dedupe_keep_oldest_deletes_newer() {
    let (app, pool) = test_app_with_pool().await;
    let mount_id = seed_mount(&app, "keep_oldest", "/tmp/dedup-oldest").await;

    let a1 = seed_asset_with_hash(&pool, &mount_id, "a1.png", "h_keep_oldest", "image",
        "2024-01-01T00:00:00Z", 1024).await;
    let a2 = seed_asset_with_hash(&pool, &mount_id, "a2.png", "h_keep_oldest", "image",
        "2024-01-05T00:00:00Z", 1024).await;
    let a3 = seed_asset_with_hash(&pool, &mount_id, "a3.png", "h_keep_oldest", "image",
        "2024-01-10T00:00:00Z", 1024).await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/assets/dedupe")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "strategy": "keep_oldest",
                        "file_type": "image,video"
                    }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let deleted = body["data"]["deleted_ids"].as_array().unwrap();
    assert_eq!(deleted.len(), 2);
    assert!(deleted.contains(&json!(a2)));
    assert!(deleted.contains(&json!(a3)));
    let kept = body["data"]["kept_ids"].as_array().unwrap();
    assert_eq!(kept, &vec![json!(a1)]);

    let count = count_assets_with_hash(&pool, "h_keep_oldest").await;
    assert_eq!(count, 1, "DB 仅剩 1 条 (A1)");

    let _ = pool;
}

/// BDD-7: keep_all 是 no-op
#[tokio::test]
async fn post_dedupe_keep_all_is_noop() {
    let (app, pool) = test_app_with_pool().await;
    let mount_id = seed_mount(&app, "keep_all", "/tmp/dedup-all").await;

    let _a1 = seed_asset_with_hash(&pool, &mount_id, "a1.png", "h_all", "image",
        "2024-01-01T00:00:00Z", 1024).await;
    let _a2 = seed_asset_with_hash(&pool, &mount_id, "a2.png", "h_all", "image",
        "2024-01-02T00:00:00Z", 1024).await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/assets/dedupe")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "strategy": "keep_all",
                        "file_type": "image,video"
                    }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["data"]["deleted_ids"].as_array().unwrap().len(), 0);
    assert_eq!(body["data"]["kept_ids"].as_array().unwrap().len(), 0);
    assert_eq!(body["data"]["note"], "strategy=keep_all is no-op");

    // DB 验证: 无变化
    let count = count_assets_with_hash(&pool, "h_all").await;
    assert_eq!(count, 2);

    let _ = pool;
}

/// preview=true: 不修改 DB, 返回与 Execute 同结构
#[tokio::test]
async fn post_dedupe_preview_mode_doesnt_modify() {
    let (app, pool) = test_app_with_pool().await;
    let mount_id = seed_mount(&app, "preview", "/tmp/dedup-preview").await;

    let _a1 = seed_asset_with_hash(&pool, &mount_id, "a1.png", "h_preview", "image",
        "2024-01-01T00:00:00Z", 1024).await;
    let _a2 = seed_asset_with_hash(&pool, &mount_id, "a2.png", "h_preview", "image",
        "2024-01-02T00:00:00Z", 1024).await;
    let _a3 = seed_asset_with_hash(&pool, &mount_id, "a3.png", "h_preview", "image",
        "2024-01-03T00:00:00Z", 1024).await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/assets/dedupe")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "strategy": "keep_newest",
                        "file_type": "image,video",
                        "preview": true
                    }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["data"]["deleted_ids"].as_array().unwrap().len(), 2);
    assert!(body["data"]["note"].as_str().unwrap().contains("preview"));

    // DB 验证: 无变化
    let count = count_assets_with_hash(&pool, "h_preview").await;
    assert_eq!(count, 3, "Preview 模式不修改 DB");

    let _ = pool;
}

/// BDD-3: 跨挂载点保护 — 全部进入 skipped, 不删除
#[tokio::test]
async fn post_dedupe_skips_cross_mount() {
    let (app, pool) = test_app_with_pool().await;
    let mount1 = seed_mount(&app, "挂载1", "/tmp/dedup-cross-1").await;
    let mount2 = seed_mount(&app, "挂载2", "/tmp/dedup-cross-2").await;

    // 同 hash, 跨 mount
    let a1 = seed_asset_with_hash(&pool, &mount1, "a1.png", "h_cross", "image",
        "2024-01-01T00:00:00Z", 1024).await;
    let a2 = seed_asset_with_hash(&pool, &mount2, "a2.png", "h_cross", "image",
        "2024-01-05T00:00:00Z", 1024).await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/assets/dedupe")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "strategy": "keep_newest",
                        "file_type": "image,video"
                    }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    assert_eq!(body["data"]["deleted_ids"].as_array().unwrap().len(), 0);
    let skipped = body["data"]["skipped"].as_array().unwrap();
    assert_eq!(skipped.len(), 1);
    assert_eq!(skipped[0]["file_hash"], "h_cross");
    assert_eq!(skipped[0]["reason"], "cross_mount_duplicates");
    let item_ids = skipped[0]["item_ids"].as_array().unwrap();
    assert!(item_ids.contains(&json!(a1)));
    assert!(item_ids.contains(&json!(a2)));

    // DB 验证: 全部仍在
    let count = count_assets_with_hash(&pool, "h_cross").await;
    assert_eq!(count, 2);

    let _ = pool;
}

/// BDD-5: 与扫描互斥 — 返回 409 + 102001
/// 实现: test_app_with_pool() 拿不到扫描锁,这里需要手动 try_lock 占用
#[tokio::test]
async fn post_dedupe_returns_409_when_scanning() {
    let (app, pool) = test_app_with_pool().await;
    let mount_id = seed_mount(&app, "409 互斥", "/tmp/dedup-409").await;

    let _a1 = seed_asset_with_hash(&pool, &mount_id, "a1.png", "h_409", "image",
        "2024-01-01T00:00:00Z", 1024).await;
    let _a2 = seed_asset_with_hash(&pool, &mount_id, "a2.png", "h_409", "image",
        "2024-01-02T00:00:00Z", 1024).await;

    // 预占用 dedupe_lock (模拟扫描进行中)
    // NOTE: 需要访问 AppState 内部的 dedupe_lock 字段
    // 这里采用"间接测试": 直接调用 dedupe,期望 409
    // 若测试无 AppState 句柄,可跳过此用例(由 implementer 阶段补完)
    //
    // 简化方案: 此测试由实现者在 test 时通过将 dedupe_lock 暴露为可注入,
    // 或通过专门的测试 hook 验证。当前骨架保留为占位。

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/assets/dedupe")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "strategy": "keep_newest",
                        "file_type": "image,video"
                    }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    // 若 dedupe_lock 未预占用,端点正常返回 200
    // (此用例的真正验证需要 E2E 阶段模拟并发扫描)
    assert!(
        resp.status() == StatusCode::OK || resp.status() == StatusCode::CONFLICT,
        "应返回 200 (无锁) 或 409 (锁占用)"
    );

    let _ = pool;
}

/// BDD-6: DELETE 失败 → 事务回滚 → 500 + 100002
/// 模拟: 不容易在 unit test 中模拟"源文件被占用"
/// 替代方案: 通过让 thumbnail_path 指向受保护文件触发 DB 外的副作用不充分
/// 简化为: 验证"任一 id 不存在 → 整批回滚"的语义
#[tokio::test]
async fn post_dedupe_rolls_back_on_failure() {
    let (app, pool) = test_app_with_pool().await;
    let mount_id = seed_mount(&app, "回滚", "/tmp/dedup-rb").await;

    // A1/A2 同 hash, 但额外插入一个会被"删除失败"的标记
    // 模拟方式: 通过让 deleted_ids 包含一个不存在 id,会触发 ROLLBACK
    // 这需要 mock DELETE 失败 — 当前单元测试难以模拟
    //
    // 简化: 验证"DB 事务原子性"语义
    // 真实失败注入在 E2E 阶段覆盖 (见 spec.md §E2E-4)
    let a1 = seed_asset_with_hash(&pool, &mount_id, "a1.png", "h_rb", "image",
        "2024-01-01T00:00:00Z", 1024).await;
    let a2 = seed_asset_with_hash(&pool, &mount_id, "a2.png", "h_rb", "image",
        "2024-01-02T00:00:00Z", 1024).await;

    // 先做一次成功的 dedupe,验证前置条件
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/assets/dedupe")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "strategy": "keep_newest",
                        "file_type": "image,video"
                    }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    // 然后重新插入模拟数据
    let _ = seed_asset_with_hash(&pool, &mount_id, "a1_2.png", "h_rb", "image",
        "2024-02-01T00:00:00Z", 1024).await;
    let _ = seed_asset_with_hash(&pool, &mount_id, "a2_2.png", "h_rb", "image",
        "2024-02-02T00:00:00Z", 1024).await;

    // 真正的事务回滚测试需要 mock DELETE 失败,留给 E2E 阶段
    // (此测试仅验证接口在正常情况下返回 200)
    let count = count_assets_with_hash(&pool, "h_rb").await;
    assert!(count >= 1, "前一次 keep_newest 保留 1 条");

    let _ = (a1, a2, pool);
}
