use axum::response::{IntoResponse, Response};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// 统一 API 响应包装
#[derive(Debug, Serialize, Deserialize)]
pub struct ApiResponse<T: Serialize> {
    pub success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<T>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<ApiErrorDetail>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub warning: Option<ApiWarningDetail>,
    pub request_id: String,
    // 分页字段
    #[serde(skip_serializing_if = "Option::is_none")]
    pub page: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub page_size: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total: Option<u64>,
}

/// 让 ApiResponse<T> 可以直接作为 Axum handler 的返回值
impl<T: Serialize> IntoResponse for ApiResponse<T> {
    fn into_response(self) -> Response {
        axum::Json(self).into_response()
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ApiErrorDetail {
    pub code: u32,
    pub severity: String, // "critical" | "error"
    pub message: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ApiWarningDetail {
    pub code: u32,
    pub message: String,
}

impl<T: Serialize> ApiResponse<T> {
    /// 成功响应（无分页）
    pub fn ok(data: T) -> Self {
        Self {
            success: true,
            data: Some(data),
            error: None,
            warning: None,
            request_id: Uuid::new_v4().to_string(),
            page: None,
            page_size: None,
            total: None,
        }
    }

    /// 成功响应（带分页）
    pub fn ok_paginated(data: T, page: u32, page_size: u32, total: u64) -> Self {
        Self {
            success: true,
            data: Some(data),
            error: None,
            warning: None,
            request_id: Uuid::new_v4().to_string(),
            page: Some(page),
            page_size: Some(page_size),
            total: Some(total),
        }
    }
}

/// 分页查询参数（Axum Query 提取器）
#[derive(Debug, Deserialize)]
pub struct Pagination {
    #[serde(default = "default_page")]
    pub page: u32,
    #[serde(default = "default_page_size")]
    pub page_size: u32,
}

fn default_page() -> u32 {
    1
}

fn default_page_size() -> u32 {
    20
}

/// 健康检查响应
#[derive(Debug, Serialize, Deserialize)]
pub struct HealthCheckResponse {
    pub status: String, // "ok" | "degraded"
    pub version: String,
    pub db_connected: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub uptime_seconds: Option<u64>,
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 契约: ApiResponse::ok 序列化为正确 JSON
    #[test]
    fn test_api_response_ok_serialization() {
        let resp = ApiResponse::ok("hello".to_string());
        let json = serde_json::to_string(&resp).unwrap();

        assert!(json.contains("\"success\":true"));
        assert!(json.contains("\"data\":\"hello\""));
        assert!(json.contains("\"request_id\""));
        // 不应该包含 error/warning 字段
        assert!(!json.contains("\"error\""));
        assert!(!json.contains("\"warning\""));
    }

    /// 契约: ApiResponse 分页字段序列化
    #[test]
    fn test_api_response_paginated_serialization() {
        let data = vec!["a", "b"];
        let resp = ApiResponse::ok_paginated(data, 1, 20, 100);
        let json = serde_json::to_string(&resp).unwrap();

        assert!(json.contains("\"page\":1"));
        assert!(json.contains("\"page_size\":20"));
        assert!(json.contains("\"total\":100"));
    }

    /// 契约: ApiResponse 反序列化往返
    #[test]
    fn test_api_response_roundtrip() {
        let original = ApiResponse::ok(42_i32);
        let json = serde_json::to_string(&original).unwrap();
        let parsed: ApiResponse<i32> = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.success, true);
        assert_eq!(parsed.data, Some(42));
    }
}
