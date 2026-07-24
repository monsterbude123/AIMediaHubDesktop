// ── 09-model-management T3 P0 Contract Test Skeleton ──
// 04-tag-system 兼容启动检查 (D-B skill 兼容 + 04 共享边界)
//
// 来源: docs/specs/changes/09-model-management/contracts/domain-models.md §7
// 范围: 验证 ensure_compatibility() + ensure_model_tag_category() 启动期契约
// - D-B: schema_version >= 2（09 协议）
// - 04 共享: tags + tag_categories + asset_tags 三表必须存在
// - I3 不变式: 09 只写 category_key='model_tag'
//
// 关联:
// - docs/specs/changes/09-model-management/closure-checklist.md §P0
// - docs/specs/changes/09-model-management/contracts/domain-models.md §7.2
//
// TDD: 本文件为 contract test skeleton，RED 阶段由 model_service.rs 单元测试覆盖
// 集成路径（路由层 + AppError HTTP 状态码）由 Phase B 阶段在 api/mod.rs 注册
// startup_check 端点后扩展。

use aigc_media_hub_lib::modules::models::services::model_service::{
    ensure_compatibility, ensure_model_tag_category,
};
use sqlx::SqlitePool;

/// T3-CT-01: 04 共享 + schema_version=2 → ensure_compatibility 成功
#[tokio::test]
async fn t3_contract_compatibility_pass_with_full_migration() {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    let r = ensure_compatibility(&pool).await;
    assert!(
        r.is_ok(),
        "full migration should pass ensure_compatibility: {r:?}"
    );
}

/// T3-CT-02: schema_version 缺失 → 901002 错误
#[tokio::test]
async fn t3_contract_compatibility_fail_on_missing_schema_version() {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::query("CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT, scope TEXT, category_key TEXT)")
        .execute(&pool).await.unwrap();
    sqlx::query("CREATE TABLE tag_categories (key TEXT PRIMARY KEY, name TEXT, scope TEXT, sort_order INTEGER)")
        .execute(&pool).await.unwrap();
    sqlx::query("CREATE TABLE asset_tags (id INTEGER PRIMARY KEY, asset_id INTEGER, tag_id INTEGER)")
        .execute(&pool).await.unwrap();
    sqlx::query("CREATE TABLE schema_version (version INTEGER PRIMARY KEY, description TEXT, applied_at TEXT)")
        .execute(&pool).await.unwrap();

    let r = ensure_compatibility(&pool).await;
    let msg = r.unwrap_err();
    assert!(
        msg.contains("[901002]"),
        "expected 901002 in error, got: {msg}"
    );
}

/// T3-CT-03: 04 缺表 → 901001 错误
#[tokio::test]
async fn t3_contract_compatibility_fail_on_missing_04_tables() {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    // 不建任何 04 表
    sqlx::query("CREATE TABLE schema_version (version INTEGER PRIMARY KEY, description TEXT, applied_at TEXT)")
        .execute(&pool).await.unwrap();
    sqlx::query("INSERT INTO schema_version (version, description) VALUES (2, 'v2')")
        .execute(&pool).await.unwrap();

    let r = ensure_compatibility(&pool).await;
    let msg = r.unwrap_err();
    assert!(
        msg.contains("[901001]"),
        "expected 901001 in error, got: {msg}"
    );
}

/// T3-CT-04: ensure_model_tag_category 幂等
#[tokio::test]
async fn t3_contract_ensure_model_tag_category_idempotent() {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    ensure_model_tag_category(&pool).await.unwrap();
    ensure_model_tag_category(&pool).await.unwrap();
    ensure_model_tag_category(&pool).await.unwrap();

    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tag_categories WHERE key='model_tag'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(count, 1, "idempotent insert should keep 1 row");
}
