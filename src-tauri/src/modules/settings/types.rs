// ── 00-04-system-settings: 请求/响应类型 ──
// Authority: docs/specs/changes/00-04-system-settings/contracts/api-contracts.md
// Authority: docs/specs/changes/00-04-system-settings/contracts/domain-models.md §1.2

use serde::{Deserialize, Serialize};

/// PUT 请求体
#[derive(Debug, Deserialize)]
pub struct SetConfigRequest {
    pub value: String,
}

/// bulk 请求体
#[derive(Debug, Deserialize)]
pub struct BulkConfigRequest {
    pub items: Vec<BulkConfigItem>,
}

#[derive(Debug, Deserialize)]
pub struct BulkConfigItem {
    pub key: String,
    pub value: String,
}

/// 单条配置响应
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct ConfigItem {
    pub key: String,
    pub value: String,
    pub updated_at: String,
}

/// DELETE 响应
#[derive(Debug, Serialize)]
pub struct DeleteResponse {
    pub deleted: bool,
}

/// bulk 响应
#[derive(Debug, Serialize)]
pub struct BulkResponse {
    pub written: usize,
    pub updated_at: String,
}
