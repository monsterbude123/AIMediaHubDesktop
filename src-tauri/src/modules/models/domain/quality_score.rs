// ── QualityScore Domain Struct ──
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct QualityScore {
    pub id: i64,
    pub model_id: i64,
    pub dimension: String,
    pub score: f64,
    pub source: String,
    pub evaluator: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
}
