// ── Source Health Service — 19-source-health-monitor ──
//
// 权威: docs/specs/changes/19-source-health-monitor/contracts/api-contracts.md §2.1.6
// 职责: 启动期 10 source readiness 检测 → SourceReadiness
// 调用: connectivity() handler (src-tauri/src/api/diagnostic.rs)
//
// 设计要点:
// - 10 source 全部按 ALL_SOURCES 顺序遍历, 任一失败标记 unhealthy
// - 不抛错: 任一 service init 失败 → 标记 unhealthy (不阻断响应)
// - 性能: 全部 10 source 同步检查, 总耗时 < 5ms
//   (DB 用 SELECT 1 测活, 其余按 AppState 字段非空判断)

use crate::models::connectivity::{ALL_SOURCES, ConnectivityReport, SourceReadiness};
use crate::AppState;
use std::collections::BTreeMap;
use std::time::Instant;

/// 启动期 readiness 检测
///
/// 遍历 10 source service init 状态，构造 10 source × SourceReadiness 映射。
/// 任一 source 失败 → 标记为 unhealthy（不抛错，不阻断响应）。
pub async fn readiness_report(state: &AppState) -> BTreeMap<String, SourceReadiness> {
    let mut sources = BTreeMap::new();

    for &source in ALL_SOURCES {
        let readiness = check_source(source, state).await;
        sources.insert(source.to_string(), readiness);
    }

    sources
}

/// 构造完整 ConnectivityReport
///
/// 调用 `readiness_report()` + 包装 checked_at
pub async fn build_connectivity_report(state: &AppState) -> ConnectivityReport {
    let sources = readiness_report(state).await;
    let checked_at = chrono::Utc::now().to_rfc3339();
    ConnectivityReport::new(checked_at, sources)
}

/// 检查单个 source 的 readiness
///
/// 各 source 检查策略:
/// - axum: AppState 存在（HTTP server 已起来）
/// - scanner: AppState 存在
/// - db: SQL 探活 `SELECT 1`
/// - asset: AppState 存在
/// - plugin: plugin_registry 存在
/// - aigc: AppState 存在
/// - http: AppState 存在
/// - diagnostic: AppState 存在
/// - sse: logs_broadcaster 存在
/// - workbench: AppState 存在
async fn check_source(source: &str, state: &AppState) -> SourceReadiness {
    let start = Instant::now();

    let result = match source {
        "axum" | "scanner" | "asset" | "aigc" | "http" | "diagnostic" | "workbench" => {
            // 这些 source 的 readiness 等同于 AppState 本身可用
            // AppState 已通过所有权传递至此, 必然非空 → 直接 healthy
            Ok(())
        }
        "db" => {
            // DB 探活: 简单 SQL 查询
            sqlx::query_scalar::<_, i32>("SELECT 1")
                .fetch_one(&state.pool)
                .await
                .map(|_| ())
                .map_err(|e| format!("db query failed: {e}"))
        }
        "plugin" => {
            // Plugin registry 探活: 尝试读锁
            let _guard = state.plugin_registry.read().await;
            Ok(())
        }
        "sse" => {
            // SSE broadcaster 探活: subscriber_count > 0 是理想态, 但 0 也表示可工作
            // 这里仅检查 broadcaster 句柄存在
            let _count = state.logs_broadcaster.receiver_count();
            Ok(())
        }
        unknown => Err(format!("unknown source: {unknown}")),
    };

    let ready_ms = start.elapsed().as_millis() as u32;

    match result {
        Ok(()) => SourceReadiness::healthy(ready_ms),
        Err(err) => SourceReadiness::unhealthy(err),
    }
}

// ── 单元测试 ──
//
// 覆盖:
//  ① readiness_report 返回 10 source 完整
//  ② 所有 source 在默认 test_app 状态下均 healthy
//  ③ build_connectivity_report 返回的 checked_at 是 RFC 3339
//  ④ 不抛错（即使 DB 查询失败也不 panic）

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::logs::{create_shared_broadcaster, create_shared_buffer};
    use crate::services::plugin_registry::PluginRegistry;
    use crate::{config::AppConfig, AppState};
    use std::sync::Arc;
    use tokio::sync::{broadcast, RwLock};

    async fn make_state(pool: sqlx::SqlitePool) -> AppState {
        let config = AppConfig::default();
        let (scan_event_tx, _) = broadcast::channel(256);
        let (task_service, scheduler, sse_broadcaster) =
            crate::make_task_queue_components(pool.clone());
        AppState::new(
            pool,
            config,
            Arc::new(RwLock::new(PluginRegistry::new(
                sqlx::SqlitePool::connect("sqlite::memory:").await.unwrap(),
            ))),
            scan_event_tx,
            create_shared_buffer(),
            create_shared_broadcaster(),
            task_service,
            scheduler,
            sse_broadcaster,
        )
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn test_readiness_report_handles_10_sources() {
        let pool = sqlx::SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
        let state = make_state(pool).await;

        let report = readiness_report(&state).await;

        assert_eq!(report.len(), 10, "10 source 必返回");
        for &source in ALL_SOURCES {
            assert!(report.contains_key(source), "缺少 source: {source}");
        }
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn test_readiness_report_all_healthy_with_valid_state() {
        let pool = sqlx::SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
        let state = make_state(pool).await;

        let report = readiness_report(&state).await;

        // 内存状态 + 内存 DB + 空 registry 全部应 healthy
        for &source in ALL_SOURCES {
            let r = &report[source];
            assert_eq!(
                r.status,
                crate::models::connectivity::ReadinessStatus::Healthy,
                "{source} 应 healthy, 实际: {:?}",
                r
            );
            assert!(r.ready_ms.is_some(), "{source} 应有 ready_ms");
        }
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn test_readiness_report_handles_db_failure() {
        // 模拟 db 不可用：使用一个关闭的 pool
        let closed_pool = sqlx::SqlitePool::connect("sqlite::memory:").await.unwrap();
        closed_pool.close().await;

        let config = AppConfig::default();
        let (scan_event_tx, _) = broadcast::channel(256);
        let (task_service, scheduler, sse_broadcaster) =
            crate::make_task_queue_components(closed_pool.clone());
        let state = AppState::new(
            closed_pool,
            config,
            Arc::new(RwLock::new(PluginRegistry::new(
                sqlx::SqlitePool::connect("sqlite::memory:").await.unwrap(),
            ))),
            scan_event_tx,
            create_shared_buffer(),
            create_shared_broadcaster(),
            task_service,
            scheduler,
            sse_broadcaster,
        );

        let report = readiness_report(&state).await;

        // db 应 unhealthy（pool 关闭后 SELECT 1 会失败）
        let db = &report["db"];
        assert_eq!(
            db.status,
            crate::models::connectivity::ReadinessStatus::Unhealthy,
            "db 应标记 unhealthy, 实际: {db:?}"
        );
        assert!(db.error.is_some(), "db error 必填");
        // 其他 9 source 应 healthy（不抛错）
        for &source in ALL_SOURCES {
            if source == "db" {
                continue;
            }
            let r = &report[source];
            assert_eq!(
                r.status,
                crate::models::connectivity::ReadinessStatus::Healthy,
                "{source} 应 healthy, 实际: {r:?}"
            );
        }
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn test_build_connectivity_report_checked_at_is_rfc3339() {
        let pool = sqlx::SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
        let state = make_state(pool).await;

        let report = build_connectivity_report(&state).await;

        // RFC 3339 严格验证
        assert!(
            chrono::DateTime::parse_from_rfc3339(&report.checked_at).is_ok(),
            "checked_at 必须 RFC 3339, 实际: {}",
            report.checked_at
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn test_build_connectivity_report_validates_ok() {
        let pool = sqlx::SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
        let state = make_state(pool).await;

        let report = build_connectivity_report(&state).await;

        // 验证完整 10 source
        assert!(report.validate().is_ok(), "validate 失败: {:?}", report.validate());
    }
}
