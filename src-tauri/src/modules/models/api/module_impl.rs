// src-tauri/src/modules/models/api/module_impl.rs
// 09-model-management Module trait å®žçŽ° (contract 1 åŽç«¯ demo)
//
// è§’è‰²: æ¼”ç¤º "åœ¨ foundation ä¸Šåšå¼€å‘" â€” ä¸å¦èµ·ç‚‰ç¶,ç›´æŽ¥å¤ç”¨ Module trait + AppState
// åŽç»­æ¨¡å—ç…§æ­¤æ¨¡æ¿å®žçŽ°å³å¯

use async_trait::async_trait;
use std::sync::Arc;

use crate::contracts::module::Module;
use crate::utils::error::{AppError, AppResult};

/// 09-model-management æ¨¡å—å®žçŽ°
pub struct ModelsModule {
    pool: sqlx::SqlitePool,
}

impl ModelsModule {
    pub fn new(pool: sqlx::SqlitePool) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl Module for ModelsModule {
    fn id(&self) -> &str {
        "models"
    }

    fn name(&self) -> &str {
        "Model Management"
    }

    async fn register(&self, _state: &mut crate::AppState) -> AppResult<()> {
        // çœŸå®ž register å·²ç»åœ¨ lib.rs setup hook ä¸­å®Œæˆ (router merge + scheduler.register_handler)
        // æ­¤å¤„ä»…åš hook å®Œæ•´æ€§å ä½,åŽç»­å¯æ‰©å±•ä¸º module-level é…ç½®åŠ è½½
        tracing::info!("[models] Module::register() called (foundation integration OK)");
        Ok(())
    }

    async fn shutdown(&self) -> AppResult<()> {
        // å…³é—­æœŸæ¸…ç†: å–æ¶ˆ in-flight æ‰«æä»»åŠ¡, flush sse broadcaster
        // çœŸå®žå®žçŽ°: scanner_service.cancel_all + sse_broadcaster.close()
        tracing::info!("[models] Module::shutdown() called");
        Ok(())
    }
}

/// å·¥åŽ‚: ä¸Ž Arc::new(...) é£Žæ ¼ä¸€è‡´
pub fn models_module(pool: sqlx::SqlitePool) -> Arc<dyn Module> {
    Arc::new(ModelsModule::new(pool))
}

// å¼•ç”¨ AppError é¿å… unused warning
#[allow(dead_code)]
fn _ensure_app_error_in_scope() -> AppResult<()> {
    Err(AppError::Info {
        code: 0,
        message: "placeholder".to_string(),
    })
}