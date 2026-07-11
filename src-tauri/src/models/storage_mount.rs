// ── Storage Mount Model — 映射 storage_mounts 表 ──
// ponytail: domain-models.md §4 | DDL: schema.sql §11
// 添加日期: 2026-07-06

use serde::{Deserialize, Serialize};
use sqlx::FromRow;

/// 数据库行（直接映射 storage_mounts 表）
#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct StorageMountRow {
    pub id: String,
    pub name: String,
    pub mount_type: String,
    pub connection_string: Option<String>,
    pub credentials_encrypted: Option<String>,
    pub base_path: String,
    pub enabled: bool,
    pub scan_interval: i32,
    pub last_scanned_at: Option<String>,
    pub is_default: bool,
}

/// API 响应 — 挂载点详情
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StorageMountDetail {
    pub id: String,
    pub name: String,
    pub mount_type: String,
    pub base_path: String,
    pub enabled: bool,
    pub scan_interval: i32,
    pub last_scanned_at: Option<String>,
    pub asset_count: Option<i64>,
    pub is_default: bool,
}

impl From<StorageMountRow> for StorageMountDetail {
    fn from(row: StorageMountRow) -> Self {
        Self {
            id: row.id,
            name: row.name,
            mount_type: row.mount_type,
            base_path: row.base_path,
            enabled: row.enabled,
            scan_interval: row.scan_interval,
            last_scanned_at: row.last_scanned_at,
            asset_count: None,
            is_default: row.is_default,
        }
    }
}

/// API 请求 — 创建挂载点
#[derive(Debug, Clone, Deserialize)]
pub struct CreateMountRequest {
    pub name: String,
    pub mount_type: String,
    pub base_path: String,
}

/// API 请求 — 更新挂载点
#[derive(Debug, Clone, Deserialize)]
pub struct UpdateMountRequest {
    pub name: Option<String>,
    pub base_path: Option<String>,
    pub enabled: Option<bool>,
    pub scan_interval: Option<i32>,
}

/// 连接验证结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerifyResult {
    pub status: String,
    pub message: String,
    pub file_count: Option<u32>,
}

/// 扫描触发响应
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanTriggerResponse {
    pub scan_id: String,
    pub message: String,
}

/// 扫描进度事件（SSE 推送用）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScannerProgress {
    pub scan_id: String,
    pub current_file: Option<String>,
    pub scanned: u32,
    pub total: u32,
    pub status: String, // "progress" | "completed" | "stopped" | "error"
}

/// 扫描完成摘要
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanCompletedSummary {
    pub scan_id: String,
    pub status: String,
    pub scanned: u32,
    pub new: u32,
    pub updated: u32,
    pub skipped: u32,
}

#[cfg(test)]
mod tests {
    use super::*;

    /// StorageMountDetail From<StorageMountRow> 转换
    #[test]
    fn test_storage_mount_detail_from_row() {
        let row = StorageMountRow {
            id: "uuid-1".into(),
            name: "测试".into(),
            mount_type: "local".into(),
            connection_string: None,
            credentials_encrypted: None,
            base_path: "/tmp/test".into(),
            enabled: true,
            scan_interval: 0,
            last_scanned_at: None,
            is_default: false,
        };
        let detail: StorageMountDetail = row.into();
        assert_eq!(detail.id, "uuid-1");
        assert_eq!(detail.name, "测试");
        assert!(detail.enabled);
        assert!(!detail.is_default);
        assert!(detail.asset_count.is_none());
    }

    /// StorageMountDetail From<StorageMountRow> — is_default=true 转换
    #[test]
    fn test_storage_mount_detail_from_row_is_default_true() {
        let row = StorageMountRow {
            id: "uuid-default".into(),
            name: "默认资产目录".into(),
            mount_type: "local".into(),
            connection_string: None,
            credentials_encrypted: None,
            base_path: "/tmp/default".into(),
            enabled: true,
            scan_interval: 0,
            last_scanned_at: None,
            is_default: true,
        };
        let detail: StorageMountDetail = row.into();
        assert_eq!(detail.id, "uuid-default");
        assert_eq!(detail.name, "默认资产目录");
        assert!(detail.is_default);
    }

    /// VerifyResult — ok 状态序列化
    #[test]
    fn test_verify_result_ok() {
        let result = VerifyResult {
            status: "ok".into(),
            message: "路径可访问".into(),
            file_count: Some(100),
        };
        let json = serde_json::to_string(&result).unwrap();
        assert!(json.contains("\"status\":\"ok\""));
        assert!(json.contains("\"file_count\":100"));
    }

    /// VerifyResult — error 状态序列化
    #[test]
    fn test_verify_result_error() {
        let result = VerifyResult {
            status: "error".into(),
            message: "路径不可访问".into(),
            file_count: None,
        };
        let json = serde_json::to_string(&result).unwrap();
        assert!(json.contains("\"status\":\"error\""));
        assert!(json.contains("\"file_count\":null"));
    }
}
