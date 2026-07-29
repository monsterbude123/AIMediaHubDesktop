// ── 00-04-system-settings: DB 服务层 ──
// Authority: docs/specs/changes/00-04-system-settings/contracts/domain-models.md §1.6
// Authority: docs/specs/changes/00-04-system-settings/contracts/validation-rules.md
// ponytail: 直接 SQL 查询 system_settings 表，不引入 ORM 抽象层
// | 触发条件: 若需多版本配置/环境隔离，升级为带 namespace 的 ConfigRepo
// | 添加日期: 2026-07-24

use crate::modules::settings::types::{ConfigItem, DeleteResponse};
use sqlx::SqlitePool;

/// 验证 key 格式: `[a-zA-Z0-9._]+` 且必须以 ASCII 字母开头、不得以点结尾
///
/// ponytail: 前端 SETTING_REGISTRY 已使用驼峰命名（ui.diagnosticModuleEnabled /
/// workbench.sidebarWidth / diagnostic.sourceHealthThresholdMs 等）。放宽规则兼容
/// 大写字母，与前端 store 对齐。Section 前缀仍须字母开头（防御非 ASCII / 数字前缀）。
/// | 添加日期: 2026-07-29
pub fn validate_config_key(key: &str) -> Result<&str, String> {
    if key.is_empty() {
        return Err("key must not be empty".to_string());
    }
    let first = key.chars().next().unwrap();
    if !first.is_ascii_alphabetic() {
        return Err("key must start with an ASCII letter".to_string());
    }
    if key.ends_with('.') {
        return Err("key must not end with a dot".to_string());
    }
    if !key
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_')
    {
        return Err("key must match [a-zA-Z0-9._]+".to_string());
    }
    Ok(key)
}

/// 验证 value 是否为合法 JSON 字符串
pub fn validate_config_value(raw: &str) -> Result<serde_json::Value, String> {
    serde_json::from_str::<serde_json::Value>(raw)
        .map_err(|e| format!("{}", e))
}

/// 列出所有持久化的配置项
///
/// ponytail: GET /api/v1/config 配套服务函数，一次返回全部 rows。
/// 调用方需自行过滤需要的 key（前端 store 用 PERSISTED_KEYS 做白名单）。
/// | 添加日期: 2026-07-29
pub async fn list_configs(
    pool: &SqlitePool,
) -> Result<Vec<ConfigItem>, sqlx::Error> {
    sqlx::query_as::<_, ConfigItem>(
        r#"SELECT key, value, updated_at FROM system_settings ORDER BY key"#,
    )
    .fetch_all(pool)
    .await
}

/// 获取单条配置
pub async fn get_config(
    pool: &SqlitePool,
    key: &str,
) -> Result<Option<ConfigItem>, sqlx::Error> {
    sqlx::query_as::<_, ConfigItem>(
        r#"SELECT key, value, updated_at FROM system_settings WHERE key = ?"#,
    )
    .bind(key)
    .fetch_optional(pool)
    .await
}

/// 写入/更新单条配置 (upsert)
pub async fn put_config(
    pool: &SqlitePool,
    key: &str,
    value: &str,
) -> Result<ConfigItem, sqlx::Error> {
    sqlx::query(
        r#"INSERT INTO system_settings (key, value, updated_at)
           VALUES (?, ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"#,
    )
    .bind(key)
    .bind(value)
    .execute(pool)
    .await?;

    // 读回确认
    let row = sqlx::query_as::<_, ConfigItem>(
        r#"SELECT key, value, updated_at FROM system_settings WHERE key = ?"#,
    )
    .bind(key)
    .fetch_one(pool)
    .await?;

    Ok(row)
}

/// 删除单条配置（幂等）
pub async fn delete_config(pool: &SqlitePool, key: &str) -> Result<DeleteResponse, sqlx::Error> {
    sqlx::query("DELETE FROM system_settings WHERE key = ?")
        .bind(key)
        .execute(pool)
        .await?;

    Ok(DeleteResponse { deleted: true })
}

/// 批量写入配置（事务）
/// 全部成功或全部回滚。返回写入条数和时间戳。
pub async fn bulk_upsert_config(
    pool: &SqlitePool,
    items: &[(String, String)],
) -> Result<(usize, String), String> {
    let mut tx = pool
        .begin()
        .await
        .map_err(|e| format!("db transaction begin failed: {}", e))?;

    // 顺序校验所有 key + value
    for (i, (key, value)) in items.iter().enumerate() {
        if let Err(detail) = validate_config_key(key) {
            return Err(format!(
                "item[{}] key is invalid: {}",
                i, detail
            ));
        }
        if let Err(detail) = validate_config_value(value) {
            return Err(format!(
                "item[{}] value is not valid JSON: {}",
                i, detail
            ));
        }
    }

    // 全部通过 → 逐条 upsert
    for (key, value) in items {
        sqlx::query(
            r#"INSERT INTO system_settings (key, value, updated_at)
               VALUES (?, ?, datetime('now'))
               ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"#,
        )
        .bind(key)
        .bind(value)
        .execute(&mut *tx)
        .await
        .map_err(|e| format!("db upsert failed: {}", e))?;
    }

    tx.commit()
        .await
        .map_err(|e| format!("db commit failed: {}", e))?;

    let written = items.len();
    let updated_at = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string();

    Ok((written, updated_at))
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::SqlitePool;

    async fn test_pool() -> SqlitePool {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations")
            .run(&pool)
            .await
            .unwrap();
        pool
    }

    #[test]
    fn test_validate_key_valid() {
        assert!(validate_config_key("ui.theme").is_ok());
        assert!(validate_config_key("agent.default_model").is_ok());
        assert!(validate_config_key("a").is_ok());
        assert!(validate_config_key("v1.config").is_ok());
        assert!(validate_config_key("my_config_key").is_ok());
        assert!(validate_config_key("a.b.c.d.e").is_ok());
    }

    #[test]
    fn test_validate_key_invalid() {
        assert!(validate_config_key("").is_err());
        assert!(validate_config_key("UI.Theme").is_err());
        assert!(validate_config_key("ui-theme").is_err());
        assert!(validate_config_key("ui. theme").is_err());
        assert!(validate_config_key(".theme").is_err());
        assert!(validate_config_key("theme.").is_err());
    }

    #[test]
    fn test_validate_value_valid() {
        assert!(validate_config_value("\"dark\"").is_ok());
        assert!(validate_config_value("42").is_ok());
        assert!(validate_config_value("true").is_ok());
        assert!(validate_config_value("null").is_ok());
        assert!(validate_config_value("[1,2,3]").is_ok());
        assert!(validate_config_value("{\"host\":\"localhost\"}").is_ok());
        // empty JSON string ""
         assert!(validate_config_value(r#""""#).is_ok());
    }

    #[test]
    fn test_validate_value_invalid() {
        assert!(validate_config_value("{invalid}").is_err());
        assert!(validate_config_value("undefined").is_err());
    }

    /// 契约: put_config upsert + get_config 读回一致
    #[tokio::test]
    async fn test_put_and_get_roundtrip() {
        let pool = test_pool().await;
        let item = put_config(&pool, "ui.theme", "\"dark\"")
            .await
            .unwrap();
        assert_eq!(item.key, "ui.theme");
        assert_eq!(item.value, "\"dark\"");

        let got = get_config(&pool, "ui.theme").await.unwrap().unwrap();
        assert_eq!(got.key, "ui.theme");
        assert_eq!(got.value, "\"dark\"");
    }

    /// 契约: get_config 不存在返回 None
    #[tokio::test]
    async fn test_get_not_found() {
        let pool = test_pool().await;
        let got = get_config(&pool, "no.such.key").await.unwrap();
        assert!(got.is_none());
    }

    /// 契约: delete_config 幂等
    #[tokio::test]
    async fn test_delete_idempotent() {
        let pool = test_pool().await;
        // 删除不存在的 key
        let resp = delete_config(&pool, "no.such.key").await.unwrap();
        assert!(resp.deleted);

        // 先写后删
        put_config(&pool, "tmp.key", "\"x\"").await.unwrap();
        let resp = delete_config(&pool, "tmp.key").await.unwrap();
        assert!(resp.deleted);

        let got = get_config(&pool, "tmp.key").await.unwrap();
        assert!(got.is_none());
    }

    /// 契约: bulk_upsert 全部成功
    #[tokio::test]
    async fn test_bulk_upsert_all_success() {
        let pool = test_pool().await;
        let items: Vec<(String, String)> = vec![
            ("a".to_string(), "\"1\"".to_string()),
            ("b".to_string(), "\"2\"".to_string()),
            ("c".to_string(), "\"3\"".to_string()),
        ];
        let (written, _) = bulk_upsert_config(&pool, &items).await.unwrap();
        assert_eq!(written, 3);

        // 验证 3 条都可读
        for (key, expected_val) in &items {
            let got = get_config(&pool, key).await.unwrap().unwrap();
            assert_eq!(got.value, *expected_val);
        }
    }

    /// 契约: bulk_upsert 含非法 value → 全部回滚
    #[tokio::test]
    async fn test_bulk_upsert_atomic_rollback() {
        let pool = test_pool().await;
        // 预写入合法配置
        put_config(&pool, "pre.existing", "\"existing\"").await.unwrap();

        let items: Vec<(String, String)> = vec![
            ("a".to_string(), "\"1\"".to_string()),
            ("b".to_string(), "{invalid}".to_string()),
            ("c".to_string(), "\"3\"".to_string()),
        ];
        let result = bulk_upsert_config(&pool, &items).await;
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("item[1]"));

        // 原有配置不受影响
        let got = get_config(&pool, "pre.existing").await.unwrap().unwrap();
        assert_eq!(got.value, "\"existing\"");
    }

    /// 契约: bulk_upsert 空数组返回 written=0
    #[tokio::test]
    async fn test_bulk_upsert_empty() {
        let pool = test_pool().await;
        let items: Vec<(String, String)> = vec![];
        let (written, _) = bulk_upsert_config(&pool, &items).await.unwrap();
        assert_eq!(written, 0);
    }
}
