// ── Diagnostic Service — 18-diagnostic-issues-api ──
//
// 设计: docs/specs/changes/18-diagnostic-issues-api/design.md §4.5
// 公共 API: emit_diagnostic_issue() — 业务模块（02/05/09）调用入口
// 约束: D5 用 `tokio::task::block_in_place` 防高频调用阻塞 async runtime
//       D6 emit 失败不阻断调用方 (返回 Result，调用方决定 warn 或静默)

use crate::models::diagnostic::{DiagnosticLevel, DiagnosticSource};
use crate::utils::error::AppError;
use serde_json::Value;
use sqlx::SqlitePool;
use uuid::Uuid;

/// 公共 API: 业务模块（02/05/09）调用此函数记录诊断问题
///
/// # 签名锁定（design §2.4 D5）
/// 12 implementer (services::logs) 在 V2 集成时也调用此函数；签名变更需回流 design。
///
/// # 行为
/// 1. 生成 UUID v4
/// 2. 序列化 context JSON（失败回退到 `"{}"`）
/// 3. `tokio::task::block_in_place` + 同步 INSERT（防高频调用阻塞 async runtime）
/// 4. 返回 `Result<(), AppError>` — 调用方决定如何处理错误
///
/// # 失败语义
/// emit 失败不阻断主流程（emit 是诊断而非业务核心）。
/// 调用方常见 pattern: `if let Err(e) = emit_diagnostic_issue(...) { tracing::warn!(...) }`
pub fn emit_diagnostic_issue(
    pool: &SqlitePool,
    level: DiagnosticLevel,
    source: DiagnosticSource,
    description: &str,
    context: Value,
    code: Option<i32>,
) -> Result<(), AppError> {
    let id = Uuid::new_v4().to_string();
    let level_str = level.as_str();
    let source_str = source.as_str();
    let context_str = serde_json::to_string(&context).unwrap_or_else(|_| "{}".to_string());

    // D5: block_in_place 包裹同步 INSERT (D5 决策：高频调用防 async runtime 阻塞)
    // 调用方必须在 multi_thread runtime 上下文中 (Tauri 生产环境 + unit tests 都满足)
    tokio::task::block_in_place(|| {
        let handle = tokio::runtime::Handle::current();
        handle.block_on(async {
            sqlx::query(
                "INSERT INTO diagnostic_issues \
                 (id, level, source, description, context_json, code, resolved) \
                 VALUES (?, ?, ?, ?, ?, ?, 0)",
            )
            .bind(&id)
            .bind(level_str)
            .bind(source_str)
            .bind(description)
            .bind(&context_str)
            .bind(code)
            .execute(pool)
            .await
        })
    })
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("写入 diagnostic_issues 失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;
    Ok(())
}

// ── 单元测试 ──
//
// 5 个单测 (closure-checklist P0-2):
//  ① 正常写入 + 行数 +1
//  ② context 为 `{}` 默认值
//  ③ code 为 None → 字段为 NULL
//  ④ level='error' 写入成功
//  ⑤ 高频 1000 次调用不 panic（性能 smoke）

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use sqlx::SqlitePool;

    async fn make_pool() -> SqlitePool {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
        pool
    }

    fn count(pool: &SqlitePool) -> i64 {
        tokio::task::block_in_place(|| {
            let pool = pool.clone();
            tokio::runtime::Handle::current().block_on(async move {
                sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM diagnostic_issues")
                    .fetch_one(&pool)
                    .await
                    .unwrap()
            })
        })
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn test_emit_increments_row_count() {
        let pool = make_pool().await;
        assert_eq!(count(&pool), 0);
        emit_diagnostic_issue(
            &pool,
            DiagnosticLevel::Error,
            DiagnosticSource::Api,
            "test",
            json!({}),
            Some(500),
        )
        .unwrap();
        assert_eq!(count(&pool), 1);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn test_emit_empty_context_defaults_to_object() {
        let pool = make_pool().await;
        emit_diagnostic_issue(
            &pool,
            DiagnosticLevel::Info,
            DiagnosticSource::Manual,
            "empty ctx",
            json!({}),
            None,
        )
        .unwrap();
        let ctx: String = tokio::task::block_in_place(|| {
            let pool = pool.clone();
            tokio::runtime::Handle::current().block_on(async move {
                sqlx::query_scalar("SELECT context_json FROM diagnostic_issues LIMIT 1")
                    .fetch_one(&pool)
                    .await
                    .unwrap()
            })
        });
        assert_eq!(ctx, "{}");
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn test_emit_code_none_persists_null() {
        let pool = make_pool().await;
        emit_diagnostic_issue(
            &pool,
            DiagnosticLevel::Warning,
            DiagnosticSource::Scanner,
            "no code",
            json!({"hint":"scan retry"}),
            None,
        )
        .unwrap();
        let code: Option<i32> = tokio::task::block_in_place(|| {
            let pool = pool.clone();
            tokio::runtime::Handle::current().block_on(async move {
                sqlx::query_scalar("SELECT code FROM diagnostic_issues LIMIT 1")
                    .fetch_one(&pool)
                    .await
                    .unwrap()
            })
        });
        assert_eq!(code, None);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn test_emit_error_level_persists() {
        let pool = make_pool().await;
        emit_diagnostic_issue(
            &pool,
            DiagnosticLevel::Error,
            DiagnosticSource::Api,
            "boom",
            json!({"url":"/x"}),
            Some(500),
        )
        .unwrap();
        let (lvl, src): (String, String) = tokio::task::block_in_place(|| {
            let pool = pool.clone();
            tokio::runtime::Handle::current().block_on(async move {
                sqlx::query_as("SELECT level, source FROM diagnostic_issues LIMIT 1")
                    .fetch_one(&pool)
                    .await
                    .unwrap()
            })
        });
        assert_eq!(lvl, "error");
        assert_eq!(src, "api");
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn test_emit_high_frequency_no_panic() {
        // 1000 次连续写入不应 panic / 死锁
        let pool = make_pool().await;
        for i in 0..1000 {
            emit_diagnostic_issue(
                &pool,
                DiagnosticLevel::Info,
                DiagnosticSource::Manual,
                &format!("bulk-{}", i),
                json!({"i": i}),
                None,
            )
            .expect("emit should not fail");
        }
        assert_eq!(count(&pool), 1000);
    }
}
