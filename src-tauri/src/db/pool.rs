use crate::utils::error::AppError;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::SqlitePool;
use std::str::FromStr;

/// 创建 SQLite 连接池，启用 WAL 模式和 FK 约束
///
/// # 参数
/// - `path`: 数据库文件路径
/// - `max_connections`: 最大连接数（默认 5）
///
/// # 行为
/// - 连接后执行 `PRAGMA journal_mode=WAL`
/// - 连接后执行 `PRAGMA foreign_keys=ON`
pub async fn create_pool(path: &str, max_connections: u32) -> Result<SqlitePool, AppError> {
    let options = SqliteConnectOptions::from_str(path)
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("Invalid database path: {}", e),
            source: anyhow::anyhow!(e),
        })?
        .create_if_missing(true)
        .journal_mode(sqlx::sqlite::SqliteJournalMode::Wal)
        .foreign_keys(true);

    let pool = SqlitePoolOptions::new()
        .max_connections(max_connections)
        .connect_with(options)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("Database connection failed: {}", e),
            source: anyhow::anyhow!(e),
        })?;

    // 额外验证 pragma 已生效
    sqlx::query("PRAGMA foreign_keys = ON")
        .execute(&pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("Failed to enable foreign_keys: {}", e),
            source: anyhow::anyhow!(e),
        })?;

    Ok(pool)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 测试 WAL 模式已启用
    /// 注意: SQLite 内存数据库 journal_mode 为 "memory"，非 WAL。
    /// 此测试仅验证文件数据库的 WAL 模式。
    #[tokio::test]
    async fn test_wal_mode_enabled() {
        // 使用临时文件数据库来测试 WAL
        let tmp_dir = std::env::temp_dir();
        let db_path = tmp_dir.join("test_wal_mode.db");
        let pool = create_pool(&db_path.to_string_lossy(), 2).await.unwrap();

        let row: (String,) = sqlx::query_as("PRAGMA journal_mode")
            .fetch_one(&pool)
            .await
            .unwrap();

        assert_eq!(row.0.to_lowercase(), "wal");

        // 清理
        let _ = std::fs::remove_file(&db_path);
        let _ = std::fs::remove_file(format!("{}-wal", db_path.display()));
        let _ = std::fs::remove_file(format!("{}-shm", db_path.display()));
    }

    /// 测试 FOREIGN KEY 已启用
    #[tokio::test]
    async fn test_foreign_keys_enabled() {
        let pool = create_pool("sqlite::memory:", 2).await.unwrap();

        let row: (i32,) = sqlx::query_as("PRAGMA foreign_keys")
            .fetch_one(&pool)
            .await
            .unwrap();

        assert_eq!(row.0, 1);
    }

    /// 测试连接池可用（可执行查询）
    #[tokio::test]
    async fn test_pool_can_execute_query() {
        let pool = create_pool("sqlite::memory:", 2).await.unwrap();

        let row: (i32,) = sqlx::query_as("SELECT 1")
            .fetch_one(&pool)
            .await
            .unwrap();

        assert_eq!(row.0, 1);
    }
}
