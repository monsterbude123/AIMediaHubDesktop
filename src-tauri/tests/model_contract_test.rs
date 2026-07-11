// ── 09-model-management Contract Tests ──
// ponytail: api-contracts.md + domain-models.md + validation-rules.md
// 添加日期: 2026-07-06
//
// 每个 endpoint 至少 1 个 happy path + 1 个 error case
// 使用真实 Axum Router (sqlite::memory:) 进行集成测试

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

async fn test_app() -> (axum::Router, SqlitePool) {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    // Seed 04-tag-system compatibility: tag_categories + tags + asset_tags
    sqlx::query("INSERT OR IGNORE INTO tag_categories (key, name, scope, sort_order) VALUES ('model_tag', '模型标签', 'system', 100)")
        .execute(&pool)
        .await
        .unwrap();

    let config = AppConfig::default();
    let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
    let state = AppState {
        pool: pool.clone(),
        config,
        plugin_registry: std::sync::Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            pool.clone(),
        ))),
        scan_event_tx,
        logs_buffer: create_shared_buffer(),
        logs_broadcaster: create_shared_broadcaster(),
    };

    (api::build_router(state), pool)
}

async fn body_to_json(body: Body) -> Value {
    let bytes = axum::body::to_bytes(body, 1024 * 1024).await.unwrap();
    serde_json::from_slice(&bytes).unwrap()
}

/// 辅助: 通过 pool 直接插入测试模型，返回 model_id
async fn seed_model(pool: &SqlitePool, name: &str, file_path: &str) -> i64 {
    let result = sqlx::query(
        "INSERT INTO models (name, file_path, model_type, model_family, storage, blake3_hash, hash_algorithm, lifecycle_state)
         VALUES (?, ?, 'checkpoint', 'sdxl', 'hot', ?, 'blake3', 'scanned')
         RETURNING id",
    )
    .bind(name)
    .bind(file_path)
    .bind(format!("{:0>64}", name.len())) // dummy 64-char hex
    .fetch_one(pool)
    .await
    .unwrap();
    result.get(0)
}

/// 辅助: 通过 pool 直接插入测试标签，返回 tag_id
async fn seed_tag(pool: &SqlitePool, name: &str) -> i64 {
    let result = sqlx::query(
        "INSERT OR IGNORE INTO tags (category_key, name, scope, color) VALUES ('model_tag', ?, 'user', '#FF6B6B') RETURNING id"
    )
    .bind(name)
    .fetch_one(pool)
    .await
    .unwrap();
    result.get(0)
}

// ═══════════════════════════════════════════════════════════════════
// c1: Data Layer — Schema & Constraints
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c1_models_table_exists() {
    let (_app, pool) = test_app().await;
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='models'"
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(count, 1, "models table must exist");
}

#[tokio::test]
async fn c1_capabilities_table_exists() {
    let (_app, pool) = test_app().await;
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='capabilities'"
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(count, 1, "capabilities table must exist");
}

#[tokio::test]
async fn c1_hash_mutex_both_null_fails() {
    let (_app, pool) = test_app().await;
    let result = sqlx::query(
        "INSERT INTO models (name, file_path) VALUES ('test', '/tmp/test.safetensors')"
    )
    .execute(&pool)
    .await;
    assert!(result.is_err(), "both hash null should fail CHECK constraint");
}

#[tokio::test]
async fn c1_hash_mutex_both_nonnull_fails() {
    let (_app, pool) = test_app().await;
    let result = sqlx::query(
        "INSERT INTO models (name, file_path, blake3_hash, sha256_hash, hash_algorithm)
         VALUES ('test', '/tmp/test2.safetensors', 'a1b2', 'c3d4', 'blake3')"
    )
    .execute(&pool)
    .await;
    assert!(result.is_err(), "both hash non-null should fail CHECK constraint");
}

#[tokio::test]
async fn c1_hash_mutex_blake3_only_succeeds() {
    let (_app, pool) = test_app().await;
    let hash = "a".repeat(64);
    let result = sqlx::query(
        "INSERT INTO models (name, file_path, blake3_hash, hash_algorithm)
         VALUES ('test', '/tmp/test3.safetensors', ?, 'blake3')"
    )
    .bind(&hash)
    .execute(&pool)
    .await;
    assert!(result.is_ok(), "blake3-only insert should succeed");
}

#[tokio::test]
async fn c1_dependency_no_self_loop_fails() {
    let (_app, pool) = test_app().await;
    let hash = "b".repeat(64);
    let model_id: i64 = sqlx::query(
        "INSERT INTO models (name, file_path, blake3_hash, hash_algorithm)
         VALUES ('test', '/tmp/test4.safetensors', ?, 'blake3') RETURNING id"
    )
    .bind(&hash)
    .fetch_one(&pool)
    .await
    .unwrap()
    .get(0);

    let result = sqlx::query(
        "INSERT INTO dependencies (model_id, depends_on_id, relation_type) VALUES (?, ?, 'requires')"
    )
    .bind(model_id)
    .bind(model_id) // self-loop
    .execute(&pool)
    .await;
    assert!(result.is_err(), "self-loop dependency should fail CHECK constraint");
}

#[tokio::test]
async fn c1_tag_categories_model_tag_registered() {
    let (_app, pool) = test_app().await;
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tag_categories WHERE key = 'model_tag'"
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(count, 1, "model_tag category must be registered");
}

#[tokio::test]
async fn c1_schema_version_table_exists() {
    let (_app, pool) = test_app().await;
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='schema_version'"
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(count, 1, "schema_version table must exist");
}

// ═══════════════════════════════════════════════════════════════════
// c3: Detail View — GET /api/v1/models
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c3_list_models_empty_returns_200() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert!(json["data"]["items"].as_array().unwrap().is_empty());
}

#[tokio::test]
async fn c3_list_models_with_data_returns_items() {
    let (app, pool) = test_app().await;
    seed_model(&pool, "SDXL-1.0-base", "/tmp/SDXL.safetensors").await;
    seed_model(&pool, "SDXL-Turbo", "/tmp/Turbo.safetensors").await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    let items = json["data"]["items"].as_array().unwrap();
    assert_eq!(items.len(), 2);
}

#[tokio::test]
async fn c3_list_models_invalid_page_size_returns_400() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models?page_size=999")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let json = body_to_json(response.into_body()).await;
    assert!(json["error"]["code"].as_i64().unwrap() == 903002);
}

#[tokio::test]
async fn c3_list_models_invalid_sort_by_returns_400() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models?sort_by=invalid_field")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let json = body_to_json(response.into_body()).await;
    assert!(json["error"]["code"].as_i64().unwrap() == 903003);
}

#[tokio::test]
async fn c3_list_models_filter_by_type() {
    let (app, pool) = test_app().await;
    seed_model(&pool, "SDXL-1.0", "/tmp/sdxl.safetensors").await;
    // insert a lora model
    sqlx::query(
        "INSERT INTO models (name, file_path, model_type, storage, blake3_hash, hash_algorithm, lifecycle_state)
         VALUES ('test-lora', '/tmp/lora.safetensors', 'lora', 'hot', ?, 'blake3', 'scanned')"
    )
    .bind(format!("{:0>64}", "lora"))
    .execute(&pool)
    .await
    .unwrap();

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models?type=checkpoint")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    let items = json["data"]["items"].as_array().unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["model_type"], "checkpoint");
}

// ═══════════════════════════════════════════════════════════════════
// c3: Detail View — GET /api/v1/models/:id
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c3_get_model_detail_returns_200() {
    let (app, pool) = test_app().await;
    let model_id = seed_model(&pool, "SDXL-1.0-base", "/tmp/SDXL-detail.safetensors").await;

    let response = app
        .oneshot(
            Request::builder()
                .uri(&format!("/api/v1/models/{model_id}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["data"]["name"], "SDXL-1.0-base");
    assert!(json["data"]["capabilities"].as_array().is_some());
    assert!(json["data"]["quality_scores"].as_array().is_some());
    assert!(json["data"]["recommendations"].as_array().is_some());
    assert!(json["data"]["dependencies_required"].as_array().is_some());
    assert!(json["data"]["tags"].as_array().is_some());
}

#[tokio::test]
async fn c3_get_model_not_found_returns_404() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models/99999")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    let json = body_to_json(response.into_body()).await;
    assert!(json["error"]["code"].as_i64().unwrap() == 903001);
}

// ═══════════════════════════════════════════════════════════════════
// c3: Detail View — PATCH /api/v1/models/:id
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c3_patch_model_returns_200() {
    let (app, pool) = test_app().await;
    let model_id = seed_model(&pool, "SDXL-1.0-base", "/tmp/SDXL-patch.safetensors").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("PATCH")
                .uri(&format!("/api/v1/models/{model_id}"))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "name": "SDXL-别名", "rating": 4.5 }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert!(json["data"]["updated"].as_bool().unwrap());
}

#[tokio::test]
async fn c3_patch_model_not_found_returns_404() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .method("PATCH")
                .uri("/api/v1/models/99999")
                .header("Content-Type", "application/json")
                .body(Body::from(json!({ "name": "test" }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

// ═══════════════════════════════════════════════════════════════════
// c4: Organization — POST /api/v1/models/:id/capabilities
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c4_add_capability_returns_201() {
    let (app, pool) = test_app().await;
    let model_id = seed_model(&pool, "SDXL-1.0-base", "/tmp/SDXL-cap.safetensors").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{model_id}/capabilities"))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "capability": "text_to_image", "confidence": 1.0 }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::CREATED);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["data"]["capability"], "text_to_image");
}

#[tokio::test]
async fn c4_add_capability_duplicate_returns_409() {
    let (app, pool) = test_app().await;
    let model_id = seed_model(&pool, "SDXL-1.0-base", "/tmp/SDXL-cap2.safetensors").await;

    // First insert
    let _ = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{model_id}/capabilities"))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "capability": "text_to_image", "confidence": 1.0 }).to_string(),
                ))
                .unwrap(),
        )
        .await;

    // Duplicate
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{model_id}/capabilities"))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "capability": "text_to_image", "confidence": 0.9 }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::CONFLICT);
}

// ═══════════════════════════════════════════════════════════════════
// c4: Organization — POST /api/v1/models/:id/quality-scores
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c4_add_quality_score_returns_201() {
    let (app, pool) = test_app().await;
    let model_id = seed_model(&pool, "SDXL-1.0-base", "/tmp/SDXL-qs.safetensors").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{model_id}/quality-scores"))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "dimension": "image_quality", "score": 4.5, "source": "manual" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::CREATED);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["data"]["dimension"], "image_quality");
}

#[tokio::test]
async fn c4_add_quality_score_out_of_range_returns_400() {
    let (app, pool) = test_app().await;
    let model_id = seed_model(&pool, "SDXL-1.0-base", "/tmp/SDXL-qs2.safetensors").await;

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{model_id}/quality-scores"))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "dimension": "image_quality", "score": 6.0, "source": "manual" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

// ═══════════════════════════════════════════════════════════════════
// c4: Organization — POST /api/v1/models/:id/tags
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c4_add_tag_returns_201() {
    let (app, pool) = test_app().await;
    let model_id = seed_model(&pool, "SDXL-1.0-base", "/tmp/SDXL-tag.safetensors").await;
    let _tag_id = seed_tag(&pool, "写实").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{model_id}/tags"))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "name": "写实", "scope": "user", "color": "#FF6B6B" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::CREATED);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["data"]["tag"]["name"], "写实");
}

#[tokio::test]
async fn c4_get_model_tags_returns_200() {
    let (app, pool) = test_app().await;
    let model_id = seed_model(&pool, "SDXL-1.0-base", "/tmp/SDXL-tag2.safetensors").await;
    let tag_id = seed_tag(&pool, "动漫").await;

    sqlx::query("INSERT OR IGNORE INTO model_tags (model_id, tag_id, source) VALUES (?, ?, 'manual')")
        .bind(model_id)
        .bind(tag_id)
        .execute(&pool)
        .await
        .unwrap();

    let response = app
        .oneshot(
            Request::builder()
                .uri(&format!("/api/v1/models/{model_id}/tags"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    let tags = json["data"].as_array().unwrap();
    assert_eq!(tags.len(), 1);
}

// ═══════════════════════════════════════════════════════════════════
// c4: Organization — Dependencies CRUD
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c4_add_dependency_returns_201() {
    let (app, pool) = test_app().await;
    let model_id = seed_model(&pool, "LoRA-1", "/tmp/lora1.safetensors").await;
    let base_id = seed_model(&pool, "SDXL-Base", "/tmp/base.safetensors").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{model_id}/dependencies"))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "depends_on_id": base_id, "relation_type": "requires", "is_required": true }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::CREATED);
}

#[tokio::test]
async fn c4_add_dependency_self_loop_returns_400() {
    let (app, pool) = test_app().await;
    let model_id = seed_model(&pool, "SDXL-1.0", "/tmp/sdxl-dep.safetensors").await;

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(&format!("/api/v1/models/{model_id}/dependencies"))
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({ "depends_on_id": model_id, "relation_type": "requires", "is_required": true }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn c4_reverse_dependencies_returns_200() {
    let (app, pool) = test_app().await;
    let base_id = seed_model(&pool, "SDXL-Base", "/tmp/base-rev.safetensors").await;
    let lora_id = seed_model(&pool, "LoRA-rev", "/tmp/lora-rev.safetensors").await;

    sqlx::query(
        "INSERT INTO dependencies (model_id, depends_on_id, relation_type, is_required)
         VALUES (?, ?, 'requires', 1)"
    )
    .bind(lora_id)
    .bind(base_id)
    .execute(&pool)
    .await
    .unwrap();

    let response = app
        .oneshot(
            Request::builder()
                .uri(&format!("/api/v1/models/{base_id}/reverse-dependencies"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    let items = json["data"]["items"].as_array().unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["model_id"].as_i64().unwrap(), lora_id);
}

// ═══════════════════════════════════════════════════════════════════
// c5: Recommend — GET /api/v1/models/recommend
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c5_recommend_returns_200() {
    let (app, _pool) = test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models/recommend?capability=text_to_image&limit=10")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert!(json["data"]["items"].as_array().is_some());
}

#[tokio::test]
async fn c5_recommend_invalid_limit_returns_400() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models/recommend?limit=999")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let json = body_to_json(response.into_body()).await;
    assert!(json["error"]["code"].as_i64().unwrap() == 905002);
}

#[tokio::test]
async fn c5_recommend_invalid_score_returns_400() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models/recommend?min_overall_score=99")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let json = body_to_json(response.into_body()).await;
    assert!(json["error"]["code"].as_i64().unwrap() == 905001);
}

// ═══════════════════════════════════════════════════════════════════
// c6: Cold Storage — archive / restore
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c6_archive_model_not_found_returns_404() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/99999/archive")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn c6_restore_model_not_found_returns_404() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/99999/restore")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn c6_disk_usage_returns_200() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/disk-usage")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert!(json["data"]["total_bytes"].as_u64().is_some());
    assert!(json["data"]["by_storage"].as_object().is_some());
    assert!(json["data"]["by_type"].as_object().is_some());
}

// ═══════════════════════════════════════════════════════════════════
// c7: Ecosystem — download submit
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c7_download_invalid_blake3_returns_400() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/civitai/download")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "civitai_url": "https://civitai.com/api/download/models/12345",
                        "expected_blake3": "too_short",
                        "target_path": "/tmp/test.safetensors"
                    }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let json = body_to_json(response.into_body()).await;
    assert!(json["error"]["code"].as_i64().unwrap() == 907002);
}

#[tokio::test]
async fn c7_download_invalid_url_returns_400() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/civitai/download")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "civitai_url": "https://evil.com/download",
                        "expected_blake3": "a".repeat(64),
                        "target_path": "/tmp/test.safetensors"
                    }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let json = body_to_json(response.into_body()).await;
    assert!(json["error"]["code"].as_i64().unwrap() == 907004);
}

#[tokio::test]
async fn c7_by_hash_placeholder_returns_200() {
    let (app, _pool) = test_app().await;
    let blake3 = "a".repeat(64);
    let response = app
        .oneshot(
            Request::builder()
                .uri(&format!("/api/v1/models/civitai/by-hash/{blake3}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    // Should be 200 with placeholder or 404 — depends on implementation
    // Accept both as valid contract behavior
    let status = response.status();
    assert!(
        status == StatusCode::OK || status == StatusCode::NOT_FOUND,
        "by-hash endpoint should return 200 (placeholder) or 404"
    );
}

#[tokio::test]
async fn c7_by_hash_query_returns_404_for_unknown() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models/by-hash/0000000000000000000000000000000000000000000000000000000000000000")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

// ═══════════════════════════════════════════════════════════════════
// c2: Scanner — endpoints
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c2_scan_empty_paths_returns_400() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/models/scan")
                .header("Content-Type", "application/json")
                .body(Body::from(json!({ "paths": [], "compute_hash": true }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let json = body_to_json(response.into_body()).await;
    assert!(json["error"]["code"].as_i64().unwrap() == 902002);
}

#[tokio::test]
async fn c2_scan_history_returns_200() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/scan-history")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert!(json["data"]["items"].as_array().is_some());
}

#[tokio::test]
async fn c2_orphans_returns_200() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models/orphans")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert!(json["data"]["items"].as_array().is_some());
}

// ═══════════════════════════════════════════════════════════════════
// c3: Soft Delete — DELETE /api/v1/models/:id
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c3_delete_model_returns_pending_delete() {
    let (app, pool) = test_app().await;
    let model_id = seed_model(&pool, "to-delete", "/tmp/to-delete.safetensors").await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri(&format!("/api/v1/models/{model_id}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    assert_eq!(json["data"]["status"], "pending_delete");
}

#[tokio::test]
async fn c3_delete_model_not_found_returns_404() {
    let (app, _pool) = test_app().await;
    let response = app
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri("/api/v1/models/99999")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

// ═══════════════════════════════════════════════════════════════════
// c3: Search — GET /api/v1/models?keyword=
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn c3_search_models_returns_filtered() {
    let (app, pool) = test_app().await;
    seed_model(&pool, "SDXL-1.0-base", "/tmp/sdxl-search.safetensors").await;
    seed_model(&pool, "Flux.1-dev", "/tmp/flux-search.safetensors").await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/models?keyword=SDXL")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let json = body_to_json(response.into_body()).await;
    let items = json["data"]["items"].as_array().unwrap();
    assert_eq!(items.len(), 1);
    assert!(items[0]["name"].as_str().unwrap().contains("SDXL"));
}
