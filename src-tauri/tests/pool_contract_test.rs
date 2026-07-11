//! 契约测试: SQLx 连接池
//!
//! 对应 spec §4 Invariant 4 + domain-models.md §7 AppState

use sqlx::SqlitePool;

/// 契约: 连接池可执行简单查询
#[tokio::test]
async fn test_pool_can_execute_query() {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();

    let row: (i32,) = sqlx::query_as("SELECT 1").fetch_one(&pool).await.unwrap();
    assert_eq!(row.0, 1);
}

/// 契约: 连接池创建后 FOREIGN KEY 已启用
#[tokio::test]
async fn test_pool_foreign_keys_enabled() {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();

    // SQLite 连接默认启用 foreign_keys，但每个连接都需要设置
    let row: (i32,) = sqlx::query_as("PRAGMA foreign_keys")
        .fetch_one(&pool)
        .await
        .unwrap();

    assert_eq!(row.0, 1, "Foreign keys should be enabled");
}

/// 契约: 连接池支持 WAL 模式（文件数据库）
#[tokio::test]
async fn test_pool_supports_wal() {
    // 使用临时文件数据库
    let tmp_dir = std::env::temp_dir().join("aigc_test_pool_wal");
    let _ = std::fs::create_dir_all(&tmp_dir);
    let db_path = tmp_dir.join("test_pool_wal.db");

    let pool = SqlitePool::connect(&format!("sqlite://{}?mode=rwc", db_path.display()))
        .await
        .unwrap();

    // WAL mode for file DB
    sqlx::query("PRAGMA journal_mode=WAL")
        .execute(&pool)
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
    let _ = std::fs::remove_file(tmp_dir.join("test_pool_wal.db-wal"));
    let _ = std::fs::remove_file(tmp_dir.join("test_pool_wal.db-shm"));
}
