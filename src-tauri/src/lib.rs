// â”€â”€ æ¨¡å—å£°æ˜Ž â”€â”€

pub mod api;
pub mod config;
pub mod contracts;  // 09-models Module trait (V10 å¥‘çº¦ 1)
pub mod db;
pub mod middleware;
pub mod models;
pub mod modules;  // 09-model-management: æ–°å¢žå­æ¨¡å—å‘½åç©ºé—´
pub mod services;
pub mod utils;

// â”€â”€ é‡æ–°å¯¼å‡ºæ ¸å¿ƒç±»åž‹ â”€â”€

pub use config::AppConfig;
pub use contracts::module::{Module, ModuleMap, ModuleRegistry};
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

/// åº”ç”¨å…¨å±€çŠ¶æ€ï¼Œæ³¨å…¥åˆ° Axum Router å’Œ Tauri çŠ¶æ€ç®¡ç†
#[derive(Clone)]
pub struct AppState {
    pub pool: SqlitePool,
    pub config: AppConfig,
    pub plugin_registry: Arc<RwLock<PluginRegistry>>,
    pub scan_event_tx: broadcast::Sender<ScanEvent>,
    /// 12-bottom-panel-logs: ring buffer å¥æŸ„
    pub logs_buffer: SharedLogsBuffer,
    /// 12-bottom-panel-logs: SSE å¹¿æ’­å™¨
    pub logs_broadcaster: SharedLogBroadcaster,
    /// 03-task-queue (T22-A): ä»»åŠ¡æœåŠ¡ (CRUD + çŠ¶æ€æœº)
    pub task_service: Arc<TaskService>,
    /// 03-task-queue (T22-A): ä»»åŠ¡è°ƒåº¦å™¨
    pub scheduler: Arc<Scheduler>,
    /// 03-task-queue (T22-A): ä»»åŠ¡äº‹ä»¶ SSE å¹¿æ’­å™¨
    pub sse_broadcaster: Arc<SseBroadcaster>,
    /// 25-asset-deduplication (T8): ä¸Žæ‰«æäº’æ–¥çš„ advisory lock
    /// POST /dedupe ä¸Žæ‰«æå¯åŠ¨å…±äº«æ­¤é”; try_lock ç«‹å³è¿”å›ž 409 + 102001
    pub dedupe_lock: Arc<tokio::sync::Mutex<()>>,
    /// 19-source-health-monitor (A5): connectivity æŠ¥å‘Š OnceCell ç¼“å­˜
    /// é¦–æ¬¡è¯·æ±‚å¼ºåˆ¶åˆ·æ–°æž„å»ºï¼ŒåŽç»­è¯·æ±‚ç›´æŽ¥è¿”å›žç¼“å­˜
    pub connectivity_cache: Arc<OnceCell<ConnectivityReport>>,
    /// V10 (2026-07-28): æ¨¡å—æ³¨å†Œè¡¨ â€” åŽç«¯ Module trait ç»Ÿä¸€æŽ¥å…¥å¥‘çº¦ (contract 1)
    pub module_registry: Arc<RwLock<ModuleRegistry>>,
}

impl AppState {
    /// ç»Ÿä¸€æž„é€ å‡½æ•° â€” ä¸€å¤„åˆ›å»ºæ‰€æœ‰å­—æ®µï¼Œé¿å… 20+ test æ–‡ä»¶è¿žé”ä¿®æ”¹
    /// ponytail: tasks.md T8 çº¢æ——-1 è§£å†³æ–¹æ¡ˆ | æ·»åŠ æ—¥æœŸ: 2026-07-19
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
            module_registry: Arc::new(RwLock::new(ModuleRegistry::new())),
        }
    }
}

#[doc(hidden)]
/// å†…éƒ¨è¾…åŠ©:ä¸ºæµ‹è¯•æž„é€  task_queue ä¸‰ä»¶å¥— (TaskService / Scheduler / SseBroadcaster)
///
/// Scheduler å…±äº«åŒä¸€ä¸ª SseBroadcaster,æ‰€ä»¥ SSE äº‹ä»¶ä¼šè‡ªåŠ¨è·¯ç”±ã€‚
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

/// åˆå§‹åŒ–é»˜è®¤æŒ‚è½½ç‚¹ï¼ˆå…¬å¼€ç‰ˆæœ¬ï¼Œä¾›æµ‹è¯•ä½¿ç”¨ï¼‰
///
/// ä»Ž `config.default_assets_dir` è¯»å–è·¯å¾„ï¼Œå¦‚æžœè·¯å¾„å­˜åœ¨åˆ™ INSERT OR IGNORE
/// åˆ›å»º is_default=1 æŒ‚è½½ç‚¹ï¼›è·¯å¾„ä¸å­˜åœ¨åˆ™ warn! æ—¥å¿—ï¼Œä¸é˜»æ­¢å¯åŠ¨ã€‚
pub async fn init_default_mount(pool: &SqlitePool, config: &AppConfig) {
    let default_dir = match &config.default_assets_dir {
        Some(dir) if !dir.is_empty() => dir.clone(),
        _ => {
            tracing::debug!("DEFAULT_ASSETS_DIR not set, skipping default mount creation");
            return;
        }
    };

    // æ£€æŸ¥è·¯å¾„æ˜¯å¦å­˜åœ¨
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

    // è§„èŒƒåŒ–è·¯å¾„ï¼šWindows ä¸Š /tmp/assets ä¼šå˜æˆ C:\tmp\assetsï¼ˆå½“å‰ç›˜ç¬¦å‰ç¼€ï¼‰ï¼Œ
    // canonicalize å°†å…¶è½¬ä¸ºçœŸå®žç»å¯¹è·¯å¾„ï¼Œé¿å…ç›¸å¯¹è·¯å¾„æ‹¼æŽ¥åˆ°é”™è¯¯ç›˜ç¬¦ã€‚
    let canonical_dir = match std::fs::canonicalize(path) {
        Ok(p) => {
            let s = p.to_string_lossy().to_string();
            // Windows canonicalize è¿”å›ž \\?\ å‰ç¼€ï¼Œéœ€å‰¥ç¦»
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

    // ä»Žè§„èŒƒåŒ–è·¯å¾„æå–ç›®å½•åä½œä¸ºæŒ‚è½½å
    let mount_name = std::path::Path::new(&canonical_dir)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "Default Assets".to_string());

    let mount_id = uuid::Uuid::new_v4().to_string();

    // æ¸…ç†ä¹‹å‰ç‰ˆæœ¬å›  Windows canonicalize \\?\ å‰ç¼€å¯¼è‡´çš„æ®‹ç•™è®°å½•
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

// â”€â”€ Tauri åŽŸæœ‰æ¨¡æ¿ï¼ˆä¿ç•™ 00 çš„æ‰€æœ‰ä»£ç ï¼‰ â”€â”€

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
            // â”€â”€ 01-scaffold-foundation: å¯åŠ¨æµç¨‹ï¼ˆåœ¨ Tauri setup hook ä¸­ï¼‰ â”€â”€

            let _tauri_handle = app.handle().clone();

            // æ­¥éª¤ 1: tracing å·²åœ¨ main.rs ä¸­æœ€æ—©åˆå§‹åŒ–ï¼ˆè¿™é‡Œåš fallbackï¼‰
            // æ­¥éª¤ 2: åŠ è½½é…ç½®
            let app_config = AppConfig::load().unwrap_or_else(|e| {
                tracing::warn!("Failed to load config, using defaults: {}", e);
                AppConfig::default()
            });

            let config = app_config.clone();

            // æ­¥éª¤ 3-8: åœ¨åŽå°çº¿ç¨‹ä¸­å¯åŠ¨ä¸“ç”¨ Tokio runtime
            // Tauri v2 setup hook ä¸ä¿è¯ Tokio ä¸Šä¸‹æ–‡ï¼Œç”¨ç‹¬ç«‹çº¿ç¨‹ä¿æŒ runtime å­˜æ´»
            std::thread::spawn(move || {
                let rt = tokio::runtime::Runtime::new().expect("Failed to create Tokio runtime");
                rt.block_on(async move {
                // æ­¥éª¤ 3: åˆ›å»ºæ•°æ®åº“è¿žæŽ¥æ± 
                let pool = match db::pool::create_pool(&config.database.path, 5).await {
                    Ok(p) => p,
                    Err(e) => {
                        tracing::error!("Failed to create DB pool: {:?}", e);
                        return;
                    }
                };

                // æ­¥éª¤ 4: è¿è¡Œ migration
                if let Err(e) = sqlx::migrate!("src/db/migrations").run(&pool).await {
                    tracing::error!("Migration failed: {:?}", e);
                    return;
                }
                tracing::info!("Database migrations completed successfully");

                // æ­¥éª¤ 4.5: åˆå§‹åŒ–é»˜è®¤æŒ‚è½½ç‚¹ï¼ˆåœ¨ migration åŽã€AppState å‰ï¼‰
                init_default_mount(&pool, &config).await;

                // æ­¥éª¤ 5: æ‰«ææ’ä»¶ç›®å½•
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

                // æ­¥éª¤ 5.5: åˆ›å»ºæ‰«æäº‹ä»¶å¹¿æ’­é€šé“
                // V4-A ä¿®å¤ (2026-07-15): ç¬¬äºŒä¸ªå˜é‡ä»Ž _rx æ”¹ä¸º _subscriber_placeholderã€‚
                //   broadcast::Sender è‡ªèº«ä¸ä¾èµ– Receiver ä¿æ´»,æ‰€æœ‰è®¢é˜…è€… (åŒ…æ‹¬ events_sse.rs é€šè¿‡
                //   state.scan_event_tx.subscribe() æ‹¿åˆ°çš„) å„è‡ªæŒæœ‰ Receiverã€‚scan_event_tx å·²æ³¨å…¥
                //   AppState,ä¾› events_sse::model_events ç­‰ SSE handler å®žæ—¶è®¢é˜… ScanEvent æŽ¨é€ã€‚
                let (scan_event_tx, _subscriber_placeholder) =
                    broadcast::channel::<ScanEvent>(256);

                // æ­¥éª¤ 5.6 (T22-A): 03-task-queue ä»»åŠ¡é˜Ÿåˆ—åˆå§‹åŒ–
                //  - TaskService: çŠ¶æ€æœº + CRUD
                //  - SseBroadcaster: å•ä»»åŠ¡ SSE æŽ¨é€
                //  - Scheduler: å¯åŠ¨æ¢å¤ + åŽå°è½®è¯¢
                let sse_broadcaster = Arc::new(SseBroadcaster::new(1024));
                let task_service = Arc::new(
                    TaskService::new(pool.clone())
                        .with_sse_broadcaster(sse_broadcaster.clone()),
                );
                // å¯åŠ¨æ¢å¤:æŠŠä¸Šæ¬¡å´©æºƒæ—¶ä» processing çš„ä»»åŠ¡é‡ç½®ä¸º pending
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
                // å¯åŠ¨è°ƒåº¦å™¨åŽå°å¾ªçŽ¯
                let scheduler_clone = scheduler.clone();
                tokio::spawn(async move {
                    scheduler_clone.run().await;
                });

                // T22-C: æ³¨å†Œ ModelDownloadHandler â†’ 09-model-management æ¨¡åž‹ä¸‹è½½
                // - capability = 'model-download'
                // - åŒæ¨¡å¼ url / hash
                // - çœŸå®ž HTTP ä¸‹è½½ + æµå¼ hash + åŽŸå­ rename + INSERT models
                //   (D-3 å¼ºåˆ¶ BLAKE3,D-5 é™„å±žæ–‡ä»¶,D-11 model_type å•å€¼)
                use crate::modules::models::workers::model_download_handler::ModelDownloadHandler;
                let model_dl_handler = Arc::new(ModelDownloadHandler::new(
                    pool.clone(),
                    Arc::new(config.models.clone()),
                    sse_broadcaster.clone(),
                ));
                scheduler.register_handler(model_dl_handler).await;

                // æ­¥éª¤ 8 å‰ç½®: æå–åœ°å€ï¼ˆåœ¨ config move ä¹‹å‰ï¼‰
                let addr = format!("{}:{}", config.server.host, config.server.port);

                // æ­¥éª¤ 6: æž„å»º AppState (T8 æ”¹é€ : ä½¿ç”¨ AppState::new ç»Ÿä¸€æž„é€ å‡½æ•°)
                let state = AppState::new(
                    pool.clone(),
                    config,
                    Arc::new(RwLock::new(registry)),
                    scan_event_tx,
                    logs_buffer,
                    logs_broadcaster,
                    task_service,
                    scheduler,
                    sse_broadcaster,
                );

                // V10 (2026-07-28): æ³¨å†Œ 09-models Module (contract 1 demo)
                //   åŽç»­æ¨¡å—æŒ‰åŒæ ·æ¨¡å¼ impl Module + åœ¨æ­¤å¤„ register()
                use crate::modules::models::api::module_impl::models_module;
                {
                    let mut reg = state.module_registry.write().await;
                    reg.register(models_module(pool.clone()));
                    tracing::info!(
                        "ModuleRegistry: registered {} modules",
                        reg.modules.len()
                    );
                }

                // æ­¥éª¤ 7: æž„å»º Axum Router
                let router = api::build_router(state);

                // æ­¥éª¤ 8: å¯åŠ¨ Axum serverï¼ˆåœ°å€æ¥è‡ª AppConfigï¼Œé›¶ç¡¬ç¼–ç ï¼‰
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

            // æ­¥éª¤ 9: Tauri çª—å£å·²ç”±é»˜è®¤æ¨¡æ¿åˆ›å»º
            tracing::info!("Tauri application setup complete");
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}