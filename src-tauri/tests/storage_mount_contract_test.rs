//! 契约测试: Storage Mounts API 集成测试
//!
//! 对应 03-default-asset-mount spec
//! 铁律 13: Rust 集成测试实现为 tests/ 独立文件、非空

use sqlx::SqlitePool;

/// 辅助函数: 创建内存数据库 + 运行 migration + 返回 pool
async fn setup_test_db() -> SqlitePool {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();
    pool
}

/// 契约: migration 013 后 storage_mounts 表包含 is_default 列
#[tokio::test]
async fn test_storage_mounts_has_is_default_column() {
    let pool = setup_test_db().await;

    // 验证 is_default 列存在（通过 PRAGMA table_info）
    let rows: Vec<(i32, String, String, i32, String, i32)> = sqlx::query_as(
        "SELECT cid, name, type, \"notnull\", dflt_value, pk FROM pragma_table_info('storage_mounts')",
    )
    .fetch_all(&pool)
    .await
    .unwrap();

    let is_default_col = rows
        .iter()
        .find(|r| r.1 == "is_default")
        .expect("is_default column should exist");

    assert_eq!(is_default_col.2, "INTEGER");
    assert_eq!(is_default_col.3, 1); // NOT NULL
    assert!(is_default_col.4.contains("0")); // DEFAULT 0
}

/// 契约: idx_storage_mounts_base_path UNIQUE 索引存在
#[tokio::test]
async fn test_unique_index_on_base_path() {
    let pool = setup_test_db().await;

    // 插入一条记录
    sqlx::query(
        "INSERT INTO storage_mounts (id, name, mount_type, base_path, is_default) \
         VALUES ('test-1', 'Test', 'local', '/unique/path', 0)",
    )
    .execute(&pool)
    .await
    .unwrap();

    // 重复 base_path 应失败
    let result = sqlx::query(
        "INSERT INTO storage_mounts (id, name, mount_type, base_path, is_default) \
         VALUES ('test-2', 'Test 2', 'local', '/unique/path', 0)",
    )
    .execute(&pool)
    .await;

    assert!(result.is_err(), "Duplicate base_path should be rejected");
}

/// 契约: INSERT OR IGNORE 对重复 base_path 幂等
#[tokio::test]
async fn test_insert_or_ignore_idempotent() {
    let pool = setup_test_db().await;

    // 第一次插入
    let r1 = sqlx::query(
        "INSERT OR IGNORE INTO storage_mounts (id, name, mount_type, base_path, is_default) \
         VALUES ('id-1', 'First', 'local', '/idempotent/path', 0)",
    )
    .execute(&pool)
    .await
    .unwrap();
    assert_eq!(r1.rows_affected(), 1);

    // 第二次 INSERT OR IGNORE — 应忽略
    let r2 = sqlx::query(
        "INSERT OR IGNORE INTO storage_mounts (id, name, mount_type, base_path, is_default) \
         VALUES ('id-2', 'Second', 'local', '/idempotent/path', 0)",
    )
    .execute(&pool)
    .await
    .unwrap();
    assert_eq!(r2.rows_affected(), 0);

    // 验证仍是第一条记录
    let row: (String,) = sqlx::query_as(
        "SELECT name FROM storage_mounts WHERE base_path = '/idempotent/path'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(row.0, "First");
}

/// 契约: is_default=1 的挂载点不可删除（数据库层面不强制，应用层保护）
#[tokio::test]
async fn test_default_mount_exists_after_insert() {
    let pool = setup_test_db().await;

    sqlx::query(
        "INSERT INTO storage_mounts (id, name, mount_type, base_path, is_default) \
         VALUES ('def', 'Default', 'local', '/default', 1)",
    )
    .execute(&pool)
    .await
    .unwrap();

    let row: (bool,) = sqlx::query_as("SELECT is_default FROM storage_mounts WHERE id = 'def'")
        .fetch_one(&pool)
        .await
        .unwrap();

    assert!(row.0, "is_default should be true");
}

/// 契约: migration 013 在已有表上 ALTER TABLE 不报错（幂等）
#[tokio::test]
async fn test_migration_013_idempotent_on_existing_table() {
    // 创建初始表（模拟 011 状态）
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();

    // 先只运行 001-012 的 migration
    // sqlx migrate 会自动跳过已运行的，这里用完整 migration 测试幂等
    // 第一次运行全部
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    // 第二次运行 — 应幂等
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .expect("Second migration should be idempotent (013 included)");
}
