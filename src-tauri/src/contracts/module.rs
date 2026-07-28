// src-tauri/src/contracts/module.rs
// åŽç«¯ Module trait â€” 09-models / åŽç»­æ¨¡å—ç»Ÿä¸€æŽ¥å…¥å¥‘çº¦
//
// ç”¨æ³•:
//   pub struct ModelsModule { pool: SqlitePool }
//   #[async_trait]
//   impl Module for ModelsModule {
//       fn id(&self) -> &str { "models" }
//       fn name(&self) -> &str { "Model Management" }
//       async fn register(&self, state: &mut AppState) -> AppResult<()> { ... }
//       async fn shutdown(&self) -> AppResult<()> { Ok(()) }
//   }

use async_trait::async_trait;
use std::collections::HashMap;
use std::sync::Arc;

use crate::AppState;
use crate::utils::error::AppResult;

/// æ¨¡å—ç»Ÿä¸€æŽ¥å…¥å¥‘çº¦ (contract 1 â€” åŽç«¯)
///
/// å®žçŽ°è¦ç‚¹:
/// - `id`: å”¯ä¸€çŸ­å (lowercase, ä¸Žå‰ç«¯ moduleId å¯¹é½)
/// - `name`: äººç±»å¯è¯»å (ç”¨äºŽè®¾ç½®ä¸­å¿ƒæ˜¾ç¤º)
/// - `register`: å¯åŠ¨æœŸ â€” æ³¨å…¥ router / SSE è®¢é˜… / scheduler handler
/// - `shutdown`: å…³é—­æœŸ â€” æ¸…ç†èµ„æº (å…³é—­ task / flush buffer)
#[async_trait]
pub trait Module: Send + Sync {
    fn id(&self) -> &str;
    fn name(&self) -> &str;
    async fn register(&self, _state: &mut AppState) -> AppResult<()> {
        Ok(())
    }
    async fn shutdown(&self) -> AppResult<()> {
        Ok(())
    }
}

/// å…¨å±€æ¨¡å—è¡¨ â€” AppState.modules ç”± build_app_state() å¡«å……
pub type ModuleMap = HashMap<String, Arc<dyn Module>>;

/// æ¨¡å—æ³¨å†Œè¡¨å°è£…
pub struct ModuleRegistry {
    pub modules: ModuleMap,
}

impl ModuleRegistry {
    pub fn new() -> Self {
        Self {
            modules: HashMap::new(),
        }
    }

    /// æ³¨å†Œä¸€ä¸ªæ¨¡å— (å¹‚ç­‰: é‡å¤ id ç›´æŽ¥è¦†ç›–)
    pub fn register(&mut self, m: Arc<dyn Module>) {
        self.modules.insert(m.id().to_string(), m);
    }

    pub fn get(&self, id: &str) -> Option<Arc<dyn Module>> {
        self.modules.get(id).cloned()
    }
}

impl Default for ModuleRegistry {
    fn default() -> Self {
        Self::new()
    }
}

/// AppState æ‰©å±•è¯´æ˜Ž:
/// lib.rs::AppState åº”åŒ…å«å­—æ®µ `pub module_registry: Arc<RwLock<ModuleRegistry>>`,
/// å¯åŠ¨æœŸé€šè¿‡ init_default_mount ä¹‹åŽ, ç”± build_app_state() é¡ºåºè°ƒç”¨å„æ¨¡å— register().

#[doc(hidden)]
pub const _MODULE_DOC_NOTE: &str = " ";
