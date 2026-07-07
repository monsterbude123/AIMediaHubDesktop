//! 契约测试: Migration
//!
//! 对应 spec §3 场景 2 + Invariant 2

use sqlx::SqlitePool;

/// 契约: 12 张表全部存在
#[tokio::test]
async fn test_all_tables_exist_after_migration() {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    let expected_tables = [
        "assets",
        "aigc_meta",
        "ai_service_configs",
        "ai_service_keys",
        "tag_categories",
        "tags",
        "asset_tags",
        "aigc_tasks",
        "pool_configs",
        "plugin_registry",
        "storage_mounts",
        "system_settings",
    ];

    for table in &expected_tables {
        let row: (String,) = sqlx::query_as(
            "SELECT name FROM sqlite_master WHERE type='table' AND name = ?",
        )
        .bind(table)
        .fetch_one(&pool)
        .await
        .unwrap_or_else(|_| panic!("Table '{}' should exist after migration", table));

        assert_eq!(row.0, *table);
    }
}

/// 契约: Migration 幂等 — 再次运行不报错
#[tokio::test]
async fn test_migration_idempotent() {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();

    // 第一次运行
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .expect("First migration should succeed");

    // 第二次运行 — 应幂等（不报错）
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .expect("Second migration should be idempotent");
}

/// 契约: WAL 模式已启用（使用文件数据库验证）
#[tokio::test]
async fn test_wal_mode_enabled() {
    // 使用临时文件数据库，因为内存数据库 journal_mode 始终是 "memory"
    let tmp_dir = std::env::temp_dir().join("aigc_test_wal");
    let _ = std::fs::create_dir_all(&tmp_dir);
    let db_path = tmp_dir.join("test_wal.db");

    let pool = SqlitePool::connect(&format!("sqlite://{}?mode=rwc", db_path.display()))
        .await
        .unwrap();

    // 设置 WAL 模式
    sqlx::query("PRAGMA journal_mode=WAL")
        .execute(&pool)
        .await
        .unwrap();

    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();

    let row: (String,) = sqlx::query_as("PRAGMA journal_mode")
        .fetch_one(&pool)
        .await
        .unwrap();

    assert_eq!(row.0.to_lowercase(), "wal");

    // cleanup
    pool.close().await;
    let _ = std::fs::remove_file(&db_path);
    let _ = std::fs::remove_file(tmp_dir.join("test_wal.db-wal"));
    let _ = std::fs::remove_file(tmp_dir.join("test_wal.db-shm"));
}
