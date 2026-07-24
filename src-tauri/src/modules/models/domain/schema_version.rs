// ── SchemaVersion Domain Struct (D-B skill 兼容) ──
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct SchemaVersion {
    pub version: i64,
    pub description: String,
    pub applied_at: String,
    pub compatible_from: Option<i64>,
}
