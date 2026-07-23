// ── 模块声明 ──

pub mod api;
pub mod config;
pub mod db;
pub mod middleware;
pub mod models;
pub mod modules;  // 09-model-management: 新增子模块命名空间
pub mod services;
pub mod utils;

// ── 重新导出核心类型 ──

pub use config::AppConfig;
pub use services::logs::{SharedLogBroadcaster, SharedLogsBuffer};
pub use services::plugin_registry::PluginRegistry;

use crate::models::connectivity::ConnectivityReport;
use crate::models::scanner::ScanEvent;
use crate::modules::task_queue::services::retry::RetryConfig;
use crate::modules::task_queue::services::scheduler::Scheduler;
use crate::modules::task_queue::services::sse_broadcaster::SseBroadcaster;
use crate::modules::task_queue::services::task_service::TaskService;
use sqlx::SqlitePool;
use std::sync::Arc;
use tokio::sync::{broadcast, OnceCell, RwLock};

/// 应用全局状态，注入到 Axum Router 和 Tauri 状态管理
#[derive(Clone)]
pub struct AppState {
    pub pool: SqlitePool,
    pub config: AppConfig,
    pub plugin_registry: Arc<RwLock<PluginRegistry>>,
    pub scan_event_tx: broadcast::Sender<ScanEvent>,
    /// 12-bottom-panel-logs: ring buffer 句柄
    pub logs_buffer: SharedLogsBuffer,
    /// 12-bottom-panel-logs: SSE 广播器
    pub logs_broadcaster: SharedLogBroadcaster,
    /// 03-task-queue (T22-A): 任务服务 (CRUD + 状态机)
    pub task_service: Arc<TaskService>,
    /// 03-task-queue (T22-A): 任务调度器
    pub scheduler: Arc<Scheduler>,
    /// 03-task-queue (T22-A): 任务事件 SSE 广播器
    pub sse_broadcaster: Arc<SseBroadcaster>,
    /// 25-asset-deduplication (T8): 与扫描互斥的 advisory lock
    /// POST /dedupe 与扫描启动共享此锁; try_lock 立即返回 409 + 102001
    pub dedupe_lock: Arc<tokio::sync::Mutex<()>>,
    /// 19-source-health-monitor (A5): connectivity 报告 OnceCell 缓存
    /// 首次请求强制刷新构建，后续请求直接返回缓存
    pub connectivity_cache: Arc<OnceCell<ConnectivityReport>>,
}

impl AppState {
    /// 统一构造函数 — 一处创建所有字段，避免 20+ test 文件连锁修改
    /// ponytail: tasks.md T8 红旗-1 解决方案 | 添加日期: 2026-07-19
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        pool: SqlitePool,
        config: AppConfig,
        plugin_registry: Arc<RwLock<PluginRegistry>>,
        scan_event_tx: broadcast::Sender<ScanEvent>,
        logs_buffer: SharedLogsBuffer,
        logs_broadcaster: SharedLogBroadcaster,
        task_service: Arc<TaskService>,
        scheduler: Arc<Scheduler>,
        sse_broadcaster: Arc<SseBroadcaster>,
    ) -> Self {
        Self {
            pool,
            config,
            plugin_registry,
            scan_event_tx,
            logs_buffer,
            logs_broadcaster,
            task_service,
            scheduler,
            sse_broadcaster,
            dedupe_lock: Arc::new(tokio::sync::Mutex::new(())),
            connectivity_cache: Arc::new(OnceCell::new()),
        }
    }
}

#[doc(hidden)]
/// 内部辅助:为测试构造 task_queue 三件套 (TaskService / Scheduler / SseBroadcaster)
///
/// Scheduler 共享同一个 SseBroadcaster,所以 SSE 事件会自动路由。
pub fn make_task_queue_components(
    pool: SqlitePool,
) -> (Arc<TaskService>, Arc<Scheduler>, Arc<SseBroadcaster>) {
    let sse = Arc::new(SseBroadcaster::new(64));
    let svc = Arc::new(TaskService::new(pool.clone()).with_sse_broadcaster(sse.clone()));
    let sch = Arc::new(Scheduler::new(
        pool,
        svc.clone(),
        sse.clone(),
        std::time::Duration::from_millis(500),
        RetryConfig::default(),
    ));
    (svc, sch, sse)
}

/// 初始化默认挂载点（公开版本，供测试使用）
///
/// 从 `config.default_assets_dir` 读取路径，如果路径存在则 INSERT OR IGNORE
/// 创建 is_default=1 挂载点；路径不存在则 warn! 日志，不阻止启动。
pub async fn init_default_mount(pool: &SqlitePool, config: &AppConfig) {
    let default_dir = match &config.default_assets_dir {
        Some(dir) if !dir.is_empty() => dir.clone(),
        _ => {
            tracing::debug!("DEFAULT_ASSETS_DIR not set, skipping default mount creation");
            return;
        }
    };

    // 检查路径是否存在
    let path = std::path::Path::new(default_dir.as_str());
    if !path.exists() {
        tracing::warn!(
            "DEFAULT_ASSETS_DIR '{}' does not exist, skipping default mount creation",
            default_dir
        );
        return;
    }

    if !path.is_dir() {
        tracing::warn!(
            "DEFAULT_ASSETS_DIR '{}' is not a directory, skipping default mount creation",
            default_dir
        );
        return;
    }

    // 规范化路径：Windows 上 /tmp/assets 会变成 C:\tmp\assets（当前盘符前缀），
    // canonicalize 将其转为真实绝对路径，避免相对路径拼接到错误盘符。
    let canonical_dir = match std::fs::canonicalize(path) {
        Ok(p) => {
            let s = p.to_string_lossy().to_string();
            // Windows canonicalize 返回 \\?\ 前缀，需剥离
            #[cfg(target_os = "windows")]
            let s = s.strip_prefix("\\\\?\\").unwrap_or(&s).to_string();
            s
        }
        Err(e) => {
            tracing::warn!(
                "Failed to canonicalize '{}': {}, using raw path as fallback",
                default_dir,
                e
            );
            default_dir.clone()
        }
    };

    // 从规范化路径提取目录名作为挂载名
    let mount_name = std::path::Path::new(&canonical_dir)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "Default Assets".to_string());

    let mount_id = uuid::Uuid::new_v4().to_string();

    // 清理之前版本因 Windows canonicalize \\?\ 前缀导致的残留记录
    #[cfg(target_os = "windows")]
    {
        let cleaned = sqlx::query(
            "DELETE FROM storage_mounts WHERE is_default = 1 AND base_path LIKE '\\\\?\\%'",
        )
        .execute(pool)
        .await;
        if let Ok(r) = cleaned {
            if r.rows_affected() > 0 {
                tracing::info!(
                    "Cleaned up {} stale default mount(s) with \\\\?\\ prefix",
                    r.rows_affected()
                );
            }
        }
    }

    match sqlx::query(
        "INSERT OR IGNORE INTO storage_mounts \
         (id, name, mount_type, base_path, enabled, scan_interval, is_default) \
         VALUES (?, ?, 'local', ?, 1, 0, 1)",
    )
    .bind(&mount_id)
    .bind(&mount_name)
    .bind(&canonical_dir)
    .execute(pool)
    .await
    {
        Ok(result) => {
            if result.rows_affected() > 0 {
                tracing::info!(
                    "Default mount '{}' created at '{}' (is_default=true, raw_env='{}')",
                    mount_name,
                    canonical_dir,
                    default_dir
                );
            } else {
                tracing::debug!(
                    "Default mount at '{}' already exists (INSERT OR IGNORE skipped)",
                    canonical_dir
                );
            }
        }
        Err(e) => {
            tracing::warn!(
                "Failed to create default mount at '{}' (raw_env='{}'): {:?}",
                canonical_dir,
                default_dir,
                e
            );
        }
    }
}

// ── Tauri 原有模板（保留 00 的所有代码） ──

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run(logs_buffer: SharedLogsBuffer, logs_broadcaster: SharedLogBroadcaster) {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![greet])
        .setup(|app| {
            // ── 01-scaffold-foundation: 启动流程（在 Tauri setup hook 中） ──

            let _tauri_handle = app.handle().clone();

            // 步骤 1: tracing 已在 main.rs 中最早初始化（这里做 fallback）
            // 步骤 2: 加载配置
            let app_config = AppConfig::load().unwrap_or_else(|e| {
                tracing::warn!("Failed to load config, using defaults: {}", e);
                AppConfig::default()
            });

            let config = app_config.clone();

            // 步骤 3-8: 在后台线程中启动专用 Tokio runtime
            // Tauri v2 setup hook 不保证 Tokio 上下文，用独立线程保持 runtime 存活
            std::thread::spawn(move || {
                let rt = tokio::runtime::Runtime::new().expect("Failed to create Tokio runtime");
                rt.block_on(async move {
                // 步骤 3: 创建数据库连接池
                let pool = match db::pool::create_pool(&config.database.path, 5).await {
                    Ok(p) => p,
                    Err(e) => {
                        tracing::error!("Failed to create DB pool: {:?}", e);
                        return;
                    }
                };

                // 步骤 4: 运行 migration
                if let Err(e) = sqlx::migrate!("src/db/migrations").run(&pool).await {
                    tracing::error!("Migration failed: {:?}", e);
                    return;
                }
                tracing::info!("Database migrations completed successfully");

                // 步骤 4.5: 初始化默认挂载点（在 migration 后、AppState 前）
                init_default_mount(&pool, &config).await;

                // 步骤 5: 扫描插件目录
                let plugin_dir = std::path::PathBuf::from(&config.plugins.dir);
                let mut registry = PluginRegistry::new(pool.clone());

                match registry.scan(&plugin_dir).await {
                    Ok(result) => {
                        tracing::info!(
                            "Plugin scan complete: scanned={}, new={}, updated={}, unchanged={}, failed={}",
                            result.scanned,
                            result.new,
                            result.updated,
                            result.unchanged,
                            result.failed
                        );
                    }
                    Err(e) => {
                        tracing::warn!("Plugin scan failed: {:?}", e);
                    }
                }

                // 步骤 5.5: 创建扫描事件广播通道
                // V4-A 修复 (2026-07-15): 第二个变量从 _rx 改为 _subscriber_placeholder。
                //   broadcast::Sender 自身不依赖 Receiver 保活,所有订阅者 (包括 events_sse.rs 通过
                //   state.scan_event_tx.subscribe() 拿到的) 各自持有 Receiver。scan_event_tx 已注入
                //   AppState,供 events_sse::model_events 等 SSE handler 实时订阅 ScanEvent 推送。
                let (scan_event_tx, _subscriber_placeholder) =
                    broadcast::channel::<ScanEvent>(256);

                // 步骤 5.6 (T22-A): 03-task-queue 任务队列初始化
                //  - TaskService: 状态机 + CRUD
                //  - SseBroadcaster: 单任务 SSE 推送
                //  - Scheduler: 启动恢复 + 后台轮询
                let sse_broadcaster = Arc::new(SseBroadcaster::new(1024));
                let task_service = Arc::new(
                    TaskService::new(pool.clone())
                        .with_sse_broadcaster(sse_broadcaster.clone()),
                );
                // 启动恢复:把上次崩溃时仍 processing 的任务重置为 pending
                match TaskService::recover_processing(&pool).await {
                    Ok(n) if n > 0 => {
                        tracing::info!(
                            "Task queue startup recovery: reset {} 'processing' tasks to 'pending'",
                            n
                        );
                    }
                    Ok(_) => {}
                    Err(e) => {
                        tracing::warn!("Task queue startup recovery failed: {:?}", e);
                    }
                }
                let scheduler = Arc::new(Scheduler::new(
                    pool.clone(),
                    task_service.clone(),
                    sse_broadcaster.clone(),
                    std::time::Duration::from_millis(500),
                    RetryConfig::default(),
                ));
                // 启动调度器后台循环
                let scheduler_clone = scheduler.clone();
                tokio::spawn(async move {
                    scheduler_clone.run().await;
                });

                // T22-C: 注册 ModelDownloadHandler → 09-model-management 模型下载
                // - capability = 'model-download'
                // - 双模式 url / hash
                // - 真实 HTTP 下载 + 流式 hash + 原子 rename + INSERT models
                //   (D-3 强制 BLAKE3,D-5 附属文件,D-11 model_type 单值)
                use crate::modules::models::workers::model_download_handler::ModelDownloadHandler;
                let model_dl_handler = Arc::new(ModelDownloadHandler::new(
                    pool.clone(),
                    Arc::new(config.models.clone()),
                    sse_broadcaster.clone(),
                ));
                scheduler.register_handler(model_dl_handler).await;

                // 步骤 8 前置: 提取地址（在 config move 之前）
                let addr = format!("{}:{}", config.server.host, config.server.port);

                // 步骤 6: 构建 AppState (T8 改造: 使用 AppState::new 统一构造函数)
                let state = AppState::new(
                    pool,
                    config,
                    Arc::new(RwLock::new(registry)),
                    scan_event_tx,
                    logs_buffer,
                    logs_broadcaster,
                    task_service,
                    scheduler,
                    sse_broadcaster,
                );

                // 步骤 7: 构建 Axum Router
                let router = api::build_router(state);

                // 步骤 8: 启动 Axum server（地址来自 AppConfig，零硬编码）
                let listener = match tokio::net::TcpListener::bind(&addr).await {
                    Ok(l) => l,
                    Err(e) => {
                        tracing::error!("Failed to bind to {}: {}", addr, e);
                        return;
                    }
                };

                tracing::info!("Axum server starting on {}", addr);

                if let Err(e) = axum::serve(listener, router).await {
                    tracing::error!("Axum server error: {}", e);
                }
                });
            });

            // 步骤 9: Tauri 窗口已由默认模板创建
            tracing::info!("Tauri application setup complete");
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
