// ── 09-model-management L9 P0 修复验证 ──
// P0-1: raw-json 500 → 200 (现有 L1 测试已 RED,本文件不重复)
// P0-2: scanner capability enrichment → capabilities 表非空 + recommend 非 0 items
// P0-3: recommend snake_case RecommendedModel → ModelView (camelCase + 黑名单)
//
// ponytail: 仅覆盖 P0-2 + P0-3 新增场景;P0-1 由 model_l1_rework_test.rs 现有 4 个测试覆盖
// 添加日期: 2026-07-20

use axum::body::Body;
use axum::http::{Request, StatusCode};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use tower::ServiceExt;

use aigc_media_hub_lib::api;
use aigc_media_hub_lib::config::AppConfig;
use aigc_media_hub_lib::models::scanner::ScanEvent;
use aigc_media_hub_lib::modules::models::services::scanner_service::ScannerService as ModelScannerService;
use aigc_media_hub_lib::services::logs::{create_shared_broadcaster, create_shared_buffer};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

// ── Test Harness (与 model_contract_test.rs / model_l1_rework_test.rs 保持一致) ──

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

// ═══════════════════════════════════════════════════════════════════
// P0-2: scanner capability enrichment
// ═══════════════════════════════════════════════════════════════════

/// P0-2 单元: scanner 入库后 capabilities 表非空
///
/// 根因 (L8 记录): scanner 入库时未做 capability 提取/写入
/// 期望: 扫描 .safetensors 文件后,INSERT INTO capabilities 至少 1 行
#[tokio::test]
async fn l9_p0_2_scanner_enriches_capabilities_on_insert() {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    let tmp = tempfile::TempDir::new().unwrap();
    // 文件名含 SDXL → checkpoint 类型 → 默认含 text_to_image capability
    let p = tmp.path().join("SDXL-base-1.0.safetensors");
    std::fs::write(&p, b"fake model bytes 1024 bytes padding").unwrap();

    let (tx, _rx) = tokio::sync::broadcast::channel::<ScanEvent>(64);
    let svc = ModelScannerService::new(pool.clone(), tx);

    let stats = svc
        .scan_paths("l9-cap-scan", tmp.path().to_str().unwrap())
        .await
        .expect("scan_paths should succeed");
    assert_eq!(stats.added, 1, "应新增 1 条 model");

    // P0-2 核心断言: capabilities 表非空
    let cap_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM capabilities")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(
        cap_count > 0,
        "P0-2: scanner 入库后应自动写入 capabilities 表,实际 {} 行 (根因: scanner 缺 capability enrichment)",
        cap_count
    );

    // 验证 capability 内容: checkpoint 默认应包含 text_to_image
    let has_text_to_image: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM capabilities WHERE capability = 'text_to_image'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(
        has_text_to_image, 1,
        "checkpoint 类型 model 应自动获得 text_to_image capability"
    );
}

/// P0-2 端到端: POST /api/v1/models/recommend { capabilities: ["text_to_image"] } → 非 0 items
///
/// 现象 (L8 记录): capabilities 表 0 行 → recommend JOIN 后必然 0 items
/// 修复后: scanner 自动写入 capability,推荐查询应能命中
#[tokio::test]
async fn l9_p0_2_recommend_returns_nonzero_after_scan() {
    let (app, pool) = test_app().await;

    // 通过 ScannerService 真实扫描入库(走完整 P0-2 修复路径)
    let tmp = tempfile::TempDir::new().unwrap();
    std::fs::write(
        tmp.path().join("SDXL-base-1.0.safetensors"),
        b"fake model bytes 1024 bytes padding",
    )
    .unwrap();

    let (tx, _rx) = tokio::sync::broadcast::channel::<ScanEvent>(64);
    let svc = ModelScannerService::new(pool.clone(), tx);
    let stats = svc
        .scan_paths("l9-rec-scan", tmp.path().to_str().unwrap())
        .await
        .expect("scan_paths should succeed");
    assert_eq!(stats.added, 1);

    // POST /api/v1/models/recommend { capabilities: ["text_to_image"] }
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/recommend")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "capabilities": ["text_to_image"] }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let items = body["data"]["items"]
        .as_array()
        .expect("items must be array");
    assert!(
        !items.is_empty(),
        "P0-2: POST /recommend {{capabilities:[text_to_image]}} 应返回非 0 items \
         (现象: capabilities 表 0 行 → JOIN 0 items,根因: scanner 缺 capability enrichment),\
         实际 {} items",
        items.len()
    );
}

// ═══════════════════════════════════════════════════════════════════
// P0-3: recommend 端点 snake_case → ModelView camelCase
// ═══════════════════════════════════════════════════════════════════

/// 工具: 向 capabilities 表插入能力 (L9 P0-3 fixture)
async fn seed_capability(pool: &SqlitePool, model_id: i64, capability: &str) {
    sqlx::query(
        "INSERT OR IGNORE INTO capabilities (model_id, capability, source) VALUES (?, ?, 'auto')",
    )
    .bind(model_id)
    .bind(capability)
    .execute(pool)
    .await
    .unwrap();
}

/// 工具: 插入完整 model 行 (L9 P0-3 fixture)
async fn seed_model(pool: &SqlitePool, name: &str, model_type: &str, rating: f64) -> i64 {
    let (id,): (i64,) = sqlx::query_as(
        "INSERT INTO models (name, file_path, file_size, model_type, model_family, framework, \
         blake3_hash, hash_algorithm, storage, lifecycle_state, rating, is_favorite, is_archived, source) \
         VALUES (?, ?, ?, ?, ?, ?, ?, 'blake3', 'hot', 'scanned', ?, 0, 0, 'local_scan') RETURNING id",
    )
    .bind(name)
    .bind(format!("/tmp/{name}.safetensors"))
    .bind(1_500_000_000_i64) // 1.4 GB
    .bind(model_type)
    .bind("sdxl")
    .bind("safetensors")
    .bind("a".repeat(64))
    .bind(rating)
    .fetch_one(pool)
    .await
    .unwrap();
    id
}

/// P0-3 RED: recommend 必须返回 camelCase ModelView 字段 (displayName/typeLabel/shortId/sizeDisplay/storageLabel)
/// 不能暴露 snake_case (id/file_path/model_type/storage) — 治本核心
#[tokio::test]
async fn l9_p0_3_recommend_returns_camelcase_modelview() {
    let (app, pool) = test_app().await;

    let id = seed_model(&pool, "p03-sdxl", "checkpoint", 4.5).await;
    seed_capability(&pool, id, "text_to_image").await;

    // POST /api/v1/models/recommend { capabilities: ["text_to_image"] }
    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/recommend")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "capabilities": ["text_to_image"] }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let items = body["data"]["items"]
        .as_array()
        .expect("items must be array");
    assert!(!items.is_empty(), "应至少返回 1 个 item");

    let first = &items[0];

    // ── P0-3 核心: 必须返回 camelCase ModelView 字段 ──
    assert!(
        first["displayName"].is_string(),
        "P0-3: 缺少 camelCase displayName (实际 keys: {:?})",
        first.as_object().map(|o| o.keys().collect::<Vec<_>>())
    );
    assert_eq!(first["displayName"].as_str().unwrap(), "p03-sdxl");

    assert!(
        first["typeLabel"].is_string(),
        "P0-3: 缺少 camelCase typeLabel"
    );
    assert_eq!(first["typeLabel"].as_str().unwrap(), "Checkpoint");

    assert!(
        first["shortId"].is_string(),
        "P0-3: 缺少 camelCase shortId"
    );
    assert_eq!(
        first["shortId"].as_str().unwrap().len(),
        8,
        "P0-3: shortId 必须是 8 字符 (来自 short_id_from_i64)"
    );

    assert!(
        first["sizeDisplay"].is_string(),
        "P0-3: 缺少 camelCase sizeDisplay"
    );
    assert_eq!(first["sizeDisplay"].as_str().unwrap(), "1.40 GB");

    assert!(
        first["storageLabel"].is_string(),
        "P0-3: 缺少 camelCase storageLabel"
    );
    assert_eq!(first["storageLabel"].as_str().unwrap(), "热库");

    assert!(
        first["lifecycleLabel"].is_string(),
        "P0-3: 缺少 camelCase lifecycleLabel"
    );
    assert_eq!(first["lifecycleLabel"].as_str().unwrap(), "已扫描");

    assert!(
        first["modelFamily"].is_string(),
        "P0-3: 缺少 camelCase modelFamily"
    );
    assert_eq!(first["modelFamily"].as_str().unwrap(), "sdxl");

    // ── P0-3 核心: 黑名单字段必须被过滤掉 ──
    assert!(
        first.get("id").is_none() || first["id"].is_null(),
        "P0-3: 不应暴露 snake_case id (应替换为 shortId), 实际 keys: {:?}",
        first.as_object().map(|o| o.keys().collect::<Vec<_>>())
    );
    assert!(
        first.get("file_path").is_none(),
        "P0-3: 不应暴露 file_path (黑名单), 实际 keys: {:?}",
        first.as_object().map(|o| o.keys().collect::<Vec<_>>())
    );
    assert!(
        first.get("model_type").is_none(),
        "P0-3: 不应暴露 model_type (应替换为 typeLabel)"
    );
    assert!(
        first.get("storage").is_none(),
        "P0-3: 不应暴露 storage enum (应替换为 storageLabel)"
    );
    assert!(
        first.get("lifecycle_state").is_none(),
        "P0-3: 不应暴露 lifecycle_state (应替换为 lifecycleLabel)"
    );
}

/// P0-3 RED: 空 capabilities 走 D-Fix 3 治本分支 — 返回所有非 soft_deleted model
/// 且每项仍是 camelCase ModelView
#[tokio::test]
async fn l9_p0_3_recommend_empty_caps_returns_all_as_camelcase() {
    let (app, pool) = test_app().await;

    // 注入 3 个 model,验证全部返回 + 都是 camelCase
    for i in 1..=3 {
        let id = seed_model(&pool, &format!("p03-emp-{i}"), "lora", 3.0 + i as f64).await;
        seed_capability(&pool, id, "text_to_image").await;
    }

    let resp = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/recommend")
                .header("Content-Type", "application/json")
                .body(Body::from(json!({}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let items = body["data"]["items"].as_array().unwrap();
    assert_eq!(items.len(), 3, "D-Fix 3: 空 caps 应返回全部 3 个 model");

    for (i, item) in items.iter().enumerate() {
        // 每项必须有 camelCase ModelView 字段
        assert!(
            item["displayName"].is_string(),
            "P0-3 item[{i}]: 缺少 displayName, keys: {:?}",
            item.as_object().map(|o| o.keys().collect::<Vec<_>>())
        );
        assert!(
            item["typeLabel"].is_string(),
            "P0-3 item[{i}]: 缺少 typeLabel"
        );
        assert!(item["shortId"].is_string(), "P0-3 item[{i}]: 缺少 shortId");
        assert!(
            item.get("id").is_none() || item["id"].is_null(),
            "P0-3 item[{i}]: 不应暴露 id, 实际 keys: {:?}",
            item.as_object().map(|o| o.keys().collect::<Vec<_>>())
        );
        assert!(
            item.get("model_type").is_none(),
            "P0-3 item[{i}]: 不应暴露 model_type"
        );
    }
}

/// P0-3 集成: GET /api/v1/models/recommend 同样走 camelCase ModelView
/// (GET 入口也走 do_recommend → RecommendService,确保双入口一致)
#[tokio::test]
async fn l9_p0_3_recommend_get_endpoint_also_returns_camelcase() {
    let (app, pool) = test_app().await;

    let id = seed_model(&pool, "p03-get-sdxl", "checkpoint", 4.7).await;
    seed_capability(&pool, id, "text_to_image").await;

    let resp = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/models/recommend?capability=text_to_image&limit=10")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(resp.status(), StatusCode::OK);
    let body = body_to_json(resp.into_body()).await;
    let items = body["data"]["items"].as_array().expect("items must be array");
    assert!(!items.is_empty(), "GET /recommend 应返回 items");

    let first = &items[0];
    assert!(
        first["displayName"].is_string(),
        "P0-3 GET: 缺少 camelCase displayName, keys: {:?}",
        first.as_object().map(|o| o.keys().collect::<Vec<_>>())
    );
    assert!(first["shortId"].is_string(), "P0-3 GET: 缺少 shortId");
    assert!(
        first.get("id").is_none() || first["id"].is_null(),
        "P0-3 GET: 不应暴露 id"
    );
}
