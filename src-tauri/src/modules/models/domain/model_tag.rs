// ── ModelTag Domain Struct (复用 04 tags 主表) ──
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ModelTag {
    pub id: i64,
    pub model_id: i64,
    pub tag_id: i64,
    pub source: String,
    pub created_at: String,
}
