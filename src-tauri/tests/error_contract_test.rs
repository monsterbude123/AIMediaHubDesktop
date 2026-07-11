//! 契约测试: AppError 四级分类
//!
//! 对应 spec §8 + domain-models.md §2

use axum::body::to_bytes;
use axum::http::StatusCode;
use axum::response::IntoResponse;

use aigc_media_hub_lib::utils::error::AppError;

async fn body_to_json(response: axum::response::Response) -> serde_json::Value {
    let bytes = to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    serde_json::from_slice(&bytes).unwrap()
}

/// 契约: Critical → HTTP 500 + severity="critical"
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

/// 契约: Error(404) → HTTP 404 + severity="error"
#[tokio::test]
async fn test_error_404_to_response() {
    let err = AppError::Error {
        code: 501001,
        message: "Plugin not found: test".into(),
        status: StatusCode::NOT_FOUND,
    };
    let response = err.into_response();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);

    let body = body_to_json(response).await;
    assert_eq!(body["success"], false);
    assert_eq!(body["error"]["code"], 501001);
    assert_eq!(body["error"]["severity"], "error");
}

/// 契约: Warning → HTTP 200 + success=true + warning 字段
#[tokio::test]
async fn test_warning_to_response() {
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

/// 契约: Info → HTTP 500 + 不暴露详情
#[tokio::test]
async fn test_info_hides_details() {
    let err = AppError::Info {
        code: 900001,
        message: "secret debug info".into(),
    };
    let response = err.into_response();
    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);

    let body = body_to_json(response).await;
    assert_eq!(body["success"], false);
    // 不应暴露原始消息
    assert_ne!(body["error"]["message"], "secret debug info");
    assert_eq!(body["error"]["message"], "Internal server error");
    assert_eq!(body["error"]["code"], 0);
}
