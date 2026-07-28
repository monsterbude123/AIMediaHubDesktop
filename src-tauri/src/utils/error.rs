use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::extract::rejection::JsonRejection;
use thiserror::Error;

/// 统一错误枚举 — 四级分类
///
/// | 级别 | HTTP 状态码 | 使用场景 |
/// |------|-------------|----------|
/// | Critical | 500 | 系统级故障（DB 断开、文件系统不可写） |
/// | Error | 400/403/404/409 | 业务错误（资源不存在、权限不足） |
/// | Warning | 200（附带 warning 字段） | 可恢复警告（重试建议、降级） |
/// | Info | 不暴露（仅日志） | 调试信息 |
#[derive(Error, Debug)]
pub enum AppError {
    /// Critical: 系统级故障，HTTP 500
    #[error("[{code}] {message}")]
    Critical {
        code: u32,
        message: String,
        #[source]
        source: anyhow::Error,
    },

    /// Error: 业务错误，HTTP 状态码由 status 字段指定
    #[error("[{code}] {message}")]
    Error {
        code: u32,
        message: String,
        status: StatusCode,
    },

    /// Warning: 可恢复警告，HTTP 200 + warning 字段
    #[error("[{code}] {message}")]
    Warning {
        code: u32,
        message: String,
    },

    /// Info: 调试信息，不暴露给客户端
    #[error("[{code}] {message}")]
    Info {
        code: u32,
        message: String,
    },
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        match &self {
            AppError::Critical { code, message, .. } => {
                let body = serde_json::json!({
                    "success": false,
                    "error": {
                        "code": code,
                        "severity": "critical",
                        "message": message,
                    },
                    "request_id": uuid::Uuid::new_v4().to_string(),
                });
                (StatusCode::INTERNAL_SERVER_ERROR, axum::Json(body)).into_response()
            }
            AppError::Error { code, message, status } => {
                let body = serde_json::json!({
                    "success": false,
                    "error": {
                        "code": code,
                        "severity": "error",
                        "message": message,
                    },
                    "request_id": uuid::Uuid::new_v4().to_string(),
                });
                (*status, axum::Json(body)).into_response()
            }
            AppError::Warning { code, message } => {
                let body = serde_json::json!({
                    "success": true,
                    "data": null,
                    "warning": {
                        "code": code,
                        "message": message,
                    },
                    "request_id": uuid::Uuid::new_v4().to_string(),
                });
                (StatusCode::OK, axum::Json(body)).into_response()
            }
            AppError::Info { .. } => {
                // Info 级别不暴露详情给客户端
                let body = serde_json::json!({
                    "success": false,
                    "error": {
                        "code": 0,
                        "severity": "error",
                        "message": "Internal server error",
                    },
                    "request_id": uuid::Uuid::new_v4().to_string(),
                });
                (StatusCode::INTERNAL_SERVER_ERROR, axum::Json(body)).into_response()
            }
        }
    }
}

/// Result<T, AppError> 的简写别名
pub type AppResult<T> = Result<T, AppError>;

// ── Axum JsonRejection Handler ──
//
// ponytail: Axum JsonRejection → 422 + field details | 触发条件: JSON 解析失败 | 添加日期: 2026-07-06

/// 将 Axum JsonRejection 转换为 422 响应 + 字段级详情
///
/// JsonRejection variant → details 映射:
/// - JsonDataError / JsonSyntaxError → type="json_syntax_error"
/// - MissingJsonContentType → type="content_type_error"
/// - BytesRejection → type="body_too_large"
pub fn handle_json_rejection(rejection: JsonRejection) -> Response {
    let (detail_type, detail_message) = match &rejection {
        JsonRejection::JsonDataError(err) => {
            ("json_syntax_error", format!("JSON 语法错误: {}", err))
        }
        JsonRejection::JsonSyntaxError(err) => {
            ("json_syntax_error", format!("JSON 语法错误: {}", err))
        }
        JsonRejection::MissingJsonContentType(_) => {
            ("content_type_error", "缺少 Content-Type: application/json".to_string())
        }
        JsonRejection::BytesRejection(_) => {
            ("body_too_large", "请求体过大".to_string())
        }
        _ => ("validation_error", rejection.to_string()),
    };

    let body = serde_json::json!({
        "success": false,
        "error": {
            "code": 422,
            "severity": "error",
            "message": "请求参数校验失败",
        },
        "details": [{
            "field": null,
            "message": detail_message,
            "type": detail_type,
        }],
        "request_id": uuid::Uuid::new_v4().to_string(),
    });

    (StatusCode::UNPROCESSABLE_ENTITY, axum::Json(body)).into_response()
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::to_bytes;

    async fn body_to_json(response: Response) -> serde_json::Value {
        let (parts, body) = response.into_parts();
        let bytes = to_bytes(body, 1024 * 1024).await.unwrap();
        // Preserve status code
        let _status = parts.status;
        serde_json::from_slice(&bytes).unwrap()
    }

    /// 契约: Critical 错误 → HTTP 500 + severity="critical"
    #[tokio::test]
    async fn test_critical_error_returns_500() {
        let err = AppError::Critical {
            code: 100001,
            message: "DB connection failed".into(),
            source: anyhow::anyhow!("timeout"),
        };
        let response = err.into_response();
        assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);

        let body = body_to_json(response).await;
        assert_eq!(body["success"], false);
        assert_eq!(body["error"]["code"], 100001);
        assert_eq!(body["error"]["severity"], "critical");
        assert_eq!(body["error"]["message"], "DB connection failed");
        assert!(body["request_id"].is_string());
    }

    /// 契约: Error 错误 → 指定 HTTP 状态码 + severity="error"
    #[tokio::test]
    async fn test_error_returns_correct_status() {
        let err = AppError::Error {
            code: 501001,
            message: "Plugin not found".into(),
            status: StatusCode::NOT_FOUND,
        };
        let response = err.into_response();
        assert_eq!(response.status(), StatusCode::NOT_FOUND);

        let body = body_to_json(response).await;
        assert_eq!(body["success"], false);
        assert_eq!(body["error"]["code"], 501001);
        assert_eq!(body["error"]["severity"], "error");
        assert_eq!(body["error"]["message"], "Plugin not found");
    }

    /// 契约: Warning 错误 → HTTP 200 + warning 字段
    #[tokio::test]
    async fn test_warning_returns_200_with_warning_field() {
        let err = AppError::Warning {
            code: 500001,
            message: "Retry suggested".into(),
        };
        let response = err.into_response();
        assert_eq!(response.status(), StatusCode::OK);

        let body = body_to_json(response).await;
        assert_eq!(body["success"], true);
        assert_eq!(body["data"], serde_json::Value::Null);
        assert_eq!(body["warning"]["code"], 500001);
        assert_eq!(body["warning"]["message"], "Retry suggested");
    }

    /// 契约: Info 错误 → HTTP 500（不暴露详情）
    #[tokio::test]
    async fn test_info_error_hides_details() {
        let err = AppError::Info {
            code: 900001,
            message: "Debug info".into(),
        };
        let response = err.into_response();
        assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);

        let body = body_to_json(response).await;
        assert_eq!(body["success"], false);
        // 不应暴露 "Debug info"
        assert_eq!(body["error"]["message"], "Internal server error");
        assert_ne!(body["error"]["message"], "Debug info");
    }
}

#[cfg(test)]
mod json_rejection_tests {
    use super::*;
    use axum::body::to_bytes;
    use axum::body::Body;
    use axum::extract::FromRequest;
    use axum::http::Request;

    async fn body_to_json(response: Response) -> serde_json::Value {
        let (_, body) = response.into_parts();
        let bytes = to_bytes(body, 1024 * 1024).await.unwrap();
        serde_json::from_slice(&bytes).unwrap()
    }

    /// T6.1-1: JsonSyntaxError → 422 + details 含 json_syntax_error
    #[tokio::test]
    async fn test_json_syntax_error_returns_422() {
        // 构造一个 JSON 语法错误请求
        let body = Body::from("{invalid json");
        let request = Request::builder()
            .method("POST")
            .uri("/api/v1/test")
            .header("Content-Type", "application/json")
            .body(body)
            .unwrap();

        // 尝试从 request 提取 Json
        let result = axum::Json::<serde_json::Value>::from_request(request, &()).await;
        assert!(result.is_err());

        let rejection = result.unwrap_err();
        let response = handle_json_rejection(rejection);

        assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);

        let json_body = body_to_json(response).await;
        assert_eq!(json_body["success"], false);
        assert_eq!(json_body["error"]["code"], 422);
        assert_eq!(json_body["error"]["severity"], "error");
        assert_eq!(json_body["error"]["message"], "请求参数校验失败");
        assert!(json_body["request_id"].is_string());

        let details = &json_body["details"][0];
        assert_eq!(details["type"], "json_syntax_error");
        assert!(details["message"].as_str().unwrap().contains("JSON 语法错误"));
        assert!(details["field"].is_null());
    }

    /// T6.1-2: MissingJsonContentType → 422 + content_type_error
    #[tokio::test]
    async fn test_missing_content_type_returns_422() {
        let body = Body::from(r#"{"key":"value"}"#);
        let request = Request::builder()
            .method("POST")
            .uri("/api/v1/test")
            // 不设置 Content-Type header
            .body(body)
            .unwrap();

        let result = axum::Json::<serde_json::Value>::from_request(request, &()).await;
        assert!(result.is_err());

        let rejection = result.unwrap_err();
        let response = handle_json_rejection(rejection);

        assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);

        let json_body = body_to_json(response).await;
        let details = &json_body["details"][0];
        assert_eq!(details["type"], "content_type_error");
        assert_eq!(
            details["message"],
            "缺少 Content-Type: application/json"
        );
    }

    /// 验证 handle_json_rejection 不暴露内部 Rust 错误详情
    #[tokio::test]
    async fn test_json_rejection_no_internal_details() {
        let body = Body::from("{bad");
        let request = Request::builder()
            .method("POST")
            .uri("/api/v1/test")
            .header("Content-Type", "application/json")
            .body(body)
            .unwrap();

        let result = axum::Json::<serde_json::Value>::from_request(request, &()).await;
        let rejection = result.unwrap_err();
        let response = handle_json_rejection(rejection);

        let json_body = body_to_json(response).await;
        let body_str = serde_json::to_string(&json_body).unwrap();

        // 不应包含 Rust 内部路径或行号
        assert!(!body_str.contains(".rs:"));
        assert!(!body_str.contains("panicked"));
        assert!(!body_str.contains("at src/"));
    }
}