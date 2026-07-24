// ── Capability Domain Struct ──
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Capability {
    pub id: i64,
    pub model_id: i64,
    pub capability: String,
    pub confidence: f64,
    pub source: String,
    pub created_at: String,
}
