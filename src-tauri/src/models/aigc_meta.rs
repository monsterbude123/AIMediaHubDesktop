// ── AigcMeta Model — 映射 aigc_meta 表 ──
// ponytail: domain-models.md §3 | DDL: schema.sql §2
// 添加日期: 2026-07-06

use serde::{Deserialize, Serialize};
use sqlx::FromRow;

/// 数据库行（直接映射 aigc_meta 表）
#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct AigcMetaRow {
    pub id: i64,
    pub asset_id: i64,
    pub source_tool: Option<String>,
    pub model_name: Option<String>,
    pub model_hash: Option<String>,
    pub prompt: Option<String>,
    pub negative_prompt: Option<String>,
    pub steps: Option<i32>,
    pub sampler: Option<String>,
    pub cfg_scale: Option<f64>,
    pub seed: Option<i64>,
    pub width: Option<i32>,
    pub height: Option<i32>,
    pub workflow_json: Option<String>,
    pub raw_parameters: Option<String>,
    pub vision_description: Option<String>,
    pub extracted_at: Option<String>,
}
