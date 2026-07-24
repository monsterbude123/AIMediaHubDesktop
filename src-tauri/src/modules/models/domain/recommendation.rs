// ── Recommendation Domain Struct ──
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Recommendation {
    pub id: i64,
    pub model_id: i64,
    pub use_case: String,
    pub priority: i64,
    pub rationale: Option<String>,
    pub source: String,
    pub created_at: String,
}
