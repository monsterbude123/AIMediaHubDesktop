// ── T23-D: ModelDownloadHandler 接入 tracing 日志的验证测试 ──
//
// 用户痛点: 切到底部日志面板看不到任何 model_download 任务日志。
// 根因:    handler 完全没调用 tracing::info!/warn!/error!,
//          错误只包在 TaskError::Handler(format!(...)) 里返回,
//          LogsLayer 拦截不到 → /api/logs 空 → 底部面板空。
//
// 修复:
//   1. handler 加 tracing 日志点 (info/warn/error/debug, target=model_download)
//   2. scheduler.rs:260 去掉双重 "handler error: " prefix
//      (TaskError::Handler Display 已自带 "handler error: " 前缀)
//
// 测试策略:
//   1. t23d_handler_emits_tracing_events:
//      用项目自带的 LogsLayer + set_default 捕获 tracing 事件 (复用 layer.rs 范式),
//      跑 handle_hash,断言 buffer 里有 target=model_download 的 info + warn 事件。
//      不引入新依赖 (ponytail: 用生产组件而非 tracing-test)。
//
//   2. t23d_error_message_not_duplicated:
//      走 scheduler.tick_once() → fail_task → error_message 存 DB,
//      断言 error_message 不含双重 "handler error: handler error:" prefix。

use aigc_media_hub_lib::config::{AppConfig, ModelsConfig};
use aigc_media_hub_lib::modules::models::workers::model_download_handler::ModelDownloadHandler;
use aigc_media_hub_lib::modules::task_queue::domain::capability::Capability;
use aigc_media_hub_lib::modules::task_queue::services::retry::RetryConfig;
use aigc_media_hub_lib::modules::task_queue::services::scheduler::{
    CapabilityHandler, Scheduler, TaskContext,
};
use aigc_media_hub_lib::modules::task_queue::services::sse_broadcaster::SseBroadcaster;
use aigc_media_hub_lib::modules::task_queue::services::task_service::TaskService;
use aigc_media_hub_lib::services::logs::{
    create_shared_broadcaster, create_shared_buffer, LogLevel, LogsLayer,
};
use aigc_media_hub_lib::services::plugin_registry::PluginRegistry;
use aigc_media_hub_lib::AppState;

use serde_json::json;
use sqlx::SqlitePool;
use std::sync::Arc;
use std::time::Duration;
use tempfile::TempDir;
use tracing_subscriber::layer::SubscriberExt;

// ═══════════════════════════════════════════════════════════════════
// Test utilities
// ═══════════════════════════════════════════════════════════════════

async fn make_pool() -> SqlitePool {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
    pool
}

async fn make_test_state() -> (AppState, TempDir) {
    let pool = make_pool().await;
    let root = tempfile::tempdir().expect("tempdir");
    let mut config = AppConfig::default();
    config.models = ModelsConfig {
        root_path: root.path().to_path_buf(),
        max_concurrent_downloads: 1,
    };
    let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
    let sse_broadcaster = Arc::new(SseBroadcaster::new(1024));
    let task_service = Arc::new(
        TaskService::new(pool.clone()).with_sse_broadcaster(sse_broadcaster.clone()),
    );
    let scheduler = Arc::new(Scheduler::new(
        pool.clone(),
        task_service.clone(),
        sse_broadcaster.clone(),
        Duration::from_millis(50),
        RetryConfig::default(),
    ));
    let state = AppState::new(
        pool.clone(),
        config,
        Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            SqlitePool::connect("sqlite::memory:").await.unwrap(),
        ))),
        scan_event_tx,
        create_shared_buffer(),
        create_shared_broadcaster(),
        task_service.clone(),
        scheduler.clone(),
        sse_broadcaster.clone(),
    );

    // 注册 ModelDownloadHandler 到 scheduler (供 t23d_error_message_not_duplicated 用)
    let handler = Arc::new(ModelDownloadHandler::new(
        state.pool.clone(),
        Arc::new(state.config.models.clone()),
        state.sse_broadcaster.clone(),
    ));
    scheduler.register_handler(handler).await;

    (state, root)
}

// ═══════════════════════════════════════════════════════════════════
// T23-D-1: handler 发出 tracing 事件 (target=model_download)
// (T23-E: 桩已替换为 Civitai 反查,失败 warn 改为 "Civitai hash lookup HTTP failed")
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t23d_handler_emits_tracing_events() {
    // 用项目自带的 LogsLayer + set_default 在本测试线程注册捕获器
    // (#[tokio::test] 默认 current-thread runtime,set_default 全程有效)
    let buffer = create_shared_buffer();
    let broadcaster = create_shared_broadcaster();
    let layer = LogsLayer::new(buffer.clone(), broadcaster);
    let _guard = tracing::subscriber::set_default(
        tracing_subscriber::registry()
            .with(tracing_subscriber::filter::LevelFilter::INFO)
            .with(layer),
    );

    let (state, _root) = make_test_state().await;
    let task_service = state.task_service.clone();

    // 入队 hash 任务 (本地未命中 → Civitai 反查失败,触发 warn!)
    // civitai_base_url 指向不可达端口,避免测试依赖真实网络
    let params = json!({
        "mode": "hash",
        "hash": "c".repeat(64),
        "algorithm": "blake3",
        "civitai_base_url": "http://127.0.0.1:1"
    })
    .to_string();
    let task_id = task_service
        .insert_task(Capability::ModelDownload, params, None, None)
        .await
        .expect("insert");
    let task = task_service.get_task(&task_id).await.expect("get_task");

    // 直接调 handle (不经 scheduler),验证 handler 自己 emit tracing 事件
    let direct_handler = ModelDownloadHandler::new(
        state.pool.clone(),
        Arc::new(state.config.models.clone()),
        state.sse_broadcaster.clone(),
    );
    let ctx = TaskContext {
        task_id: task.id.clone(),
        pool_key: task.pool_key.clone(),
        priority: task.priority,
    };

    let _ = direct_handler.handle(task, ctx).await;

    // 检查 buffer 里有 target=model_download 的事件
    let buf = buffer.lock().unwrap();
    let md_events: Vec<_> = buf
        .entries
        .iter()
        .filter(|e| e.target.as_deref() == Some("model_download"))
        .collect();

    assert!(
        !md_events.is_empty(),
        "should have model_download events, all targets: {:?}",
        buf.entries
            .iter()
            .map(|e| e.target.as_ref().map(|s| s.as_str()))
            .collect::<Vec<_>>()
    );

    let has_info = md_events.iter().any(|e| e.level == LogLevel::Info);
    let has_warn = md_events.iter().any(|e| e.level == LogLevel::Warn);

    assert!(
        has_info,
        "should have INFO event (handle/handle_hash entry), levels: {:?}",
        md_events.iter().map(|e| e.level).collect::<Vec<_>>()
    );
    assert!(
        has_warn,
        "should have WARN event (Civitai lookup failure), levels: {:?}",
        md_events.iter().map(|e| e.level).collect::<Vec<_>>()
    );

    // 额外验证: message 内容符合预期
    let has_dispatch_log = md_events
        .iter()
        .any(|e| e.message.contains("handler dispatching task"));
    let has_lookup_warn = md_events.iter().any(|e| {
        e.message.contains("Civitai hash lookup HTTP failed")
    });
    assert!(
        has_dispatch_log,
        "should have 'handler dispatching task' log"
    );
    assert!(has_lookup_warn, "should have Civitai lookup warn log");
}

// ═══════════════════════════════════════════════════════════════════
// T23-D-2: error_message 不含双重 "handler error:" prefix
// (T23-E: 桩已替换为 Civitai 反查,失败消息改为 "Civitai hash lookup HTTP failed")
// ═══════════════════════════════════════════════════════════════════

#[tokio::test]
async fn t23d_error_message_not_duplicated() {
    let (state, _root) = make_test_state().await;

    // 入队 hash 任务 (本地未命中 → Civitai 反查失败 → fail_task 会写 error_message)
    // civitai_base_url 指向不可达端口,避免测试依赖真实网络
    let params = json!({
        "mode": "hash",
        "hash": "d".repeat(64),
        "algorithm": "blake3",
        "civitai_base_url": "http://127.0.0.1:1"
    })
    .to_string();
    let task_id = state
        .task_service
        .insert_task(Capability::ModelDownload, params, None, None)
        .await
        .expect("insert");

    // 跑 scheduler 直到 task 终态 (failed after retry exhausted)
    let sch = state.scheduler.clone();
    let _runner = tokio::spawn(async move { sch.run().await });

    let deadline = std::time::Instant::now() + Duration::from_millis(30000);
    loop {
        let row: Option<(String, Option<String>, i64, i64)> = sqlx::query_as(
            "SELECT status, error, retry_count, max_retries FROM aigc_tasks WHERE id = ?",
        )
        .bind(&task_id)
        .fetch_optional(&state.pool)
        .await
        .unwrap();

        if let Some((status, error, retry_count, max_retries)) = row {
            if status == "failed" && retry_count >= max_retries {
                let err = error.unwrap_or_default();

                // 关键 assert: 不含双重 "handler error:" prefix
                assert!(
                    !err.contains("handler error: handler error:"),
                    "error_message should NOT have duplicated prefix, got: {err}"
                );

                // 仍应含单重 prefix (TaskError::Handler Display 自带)
                assert!(
                    err.contains("handler error:"),
                    "error_message should contain single 'handler error: ' prefix, got: {err}"
                );

                // 仍应含原始消息 (T23-E 后: Civitai 反查失败)
                assert!(
                    err.contains("Civitai hash lookup HTTP failed"),
                    "error_message should contain 'Civitai hash lookup HTTP failed', got: {err}"
                );
                break;
            }
        }

        if std::time::Instant::now() >= deadline {
            panic!("task {task_id} did not exhaust in 30s");
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
}
