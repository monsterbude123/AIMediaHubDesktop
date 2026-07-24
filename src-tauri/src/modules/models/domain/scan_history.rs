// ── ScanHistory Domain Struct ──
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ScanHistory {
    pub id: i64,
    pub scan_id: String,
    pub root_path: String,
    pub models_found: i64,
    pub models_added: i64,
    pub models_updated: i64,
    pub models_removed: i64,
    pub duration_sec: f64,
    pub status: String,
    pub error_message: Option<String>,
    pub started_at: String,
    pub completed_at: Option<String>,
}
