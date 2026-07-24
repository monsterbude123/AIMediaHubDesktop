// ── Dependency Domain Struct (D-G 3 枚举) ──
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Dependency {
    pub id: i64,
    pub model_id: i64,
    pub depends_on_id: i64,
    pub relation_type: String,
    pub version_spec: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
}
