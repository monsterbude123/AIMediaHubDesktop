// ── L6 治本: API Key 配置 (Civitai / HuggingFace / ModelScope) ──
//
// 端点:
//   GET    /api/v1/models/api-keys          — 列出 3 个 provider 的 key 状态（masked）
//   POST   /api/v1/models/api-keys          — upsert 一个 provider 的 key
//   DELETE /api/v1/models/api-keys/{provider} — 删除一个 provider 的 key
//
// 存储: 使用 system_settings 表 (key, value)
// 安全性: 返回时永远 masked,只显示前 4 位 + ****
//
// 注: V3/V4 截图证伪的"缺 Civitai/HF/ModelScope API Key 配置入口"问题。
// L6 治本: 真正实现 3 provider key CRUD + masked 显示 + 后端通过 env 读取。

use crate::AppState;
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

const PROVIDERS: &[&str] = &["civitai", "huggingface", "modelscope"];

#[derive(Debug, Deserialize)]
pub struct UpsertKeyRequest {
    pub provider: String,
    pub api_key: String,
}

/// GET /api/v1/models/api-keys
/// 返回 3 个 provider 的 masked 状态
pub async fn list_api_keys(State(state): State<AppState>) -> Result<Response, Response> {
    // 优先级: 1) system_settings DB  2) 环境变量  3) 不存在
    let mut keys = Vec::new();
    for provider in PROVIDERS {
        let db_key: Option<String> = sqlx::query_scalar(
            "SELECT value FROM system_settings WHERE key = ?",
        )
        .bind(format!("model_api_key_{provider}"))
        .fetch_optional(&state.pool)
        .await
        .ok()
        .flatten();

        // env 变量读取
        let env_key = std::env::var(format!("DEFAULT_{}_KEY", provider.to_uppercase())).ok();

        // 优先级: 1) system_settings DB  2) 环境变量  3) 不存在
        // 注意: 用 as_ref() 取 Option<&String>,避免消耗 db_key/env_key
        let actual = db_key.as_ref().or(env_key.as_ref());
        let masked = actual.map(|k| mask_key(k));
        let source = if db_key.is_some() {
            "user"
        } else if env_key.is_some() {
            "env"
        } else {
            "none"
        };

        keys.push(json!({
            "provider": provider,
            "configured": actual.is_some(),
            "masked_key": masked,
            "source": source
        }));
    }

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": { "items": keys },
            "status": "ok"
        })),
    )
        .into_response())
}

/// POST /api/v1/models/api-keys
/// body: { "provider": "civitai", "api_key": "sk-xxxx" }
pub async fn upsert_api_key(
    State(state): State<AppState>,
    Json(body): Json<UpsertKeyRequest>,
) -> Result<Response, Response> {
    if !PROVIDERS.contains(&body.provider.as_str()) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904020,
            &format!(
                "invalid provider: '{}', expected one of {}",
                body.provider,
                PROVIDERS.join(", ")
            ),
        ));
    }

    if body.api_key.trim().is_empty() {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904021,
            "api_key cannot be empty",
        ));
    }

    // 存入 system_settings
    sqlx::query(
        "INSERT INTO system_settings (key, value, updated_at) \
         VALUES (?, ?, datetime('now')) \
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
    )
    .bind(format!("model_api_key_{}", body.provider))
    .bind(&body.api_key)
    .execute(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "provider": body.provider,
                "configured": true,
                "masked_key": mask_key(&body.api_key)
            },
            "status": "ok"
        })),
    )
        .into_response())
}

/// DELETE /api/v1/models/api-keys/{provider}
pub async fn delete_api_key(
    State(state): State<AppState>,
    Path(provider): Path<String>,
) -> Result<Response, Response> {
    if !PROVIDERS.contains(&provider.as_str()) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            904020,
            &format!("invalid provider: '{provider}'"),
        ));
    }

    sqlx::query("DELETE FROM system_settings WHERE key = ?")
        .bind(format!("model_api_key_{provider}"))
        .execute(&state.pool)
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": { "provider": provider, "deleted": true },
            "status": "ok"
        })),
    )
        .into_response())
}

/// Mask API key — 前 4 位 + ****
fn mask_key(key: &str) -> String {
    if key.len() <= 4 {
        "****".to_string()
    } else {
        let prefix: String = key.chars().take(4).collect();
        format!("{prefix}****")
    }
}

fn error_response(status: StatusCode, code: i64, message: &str) -> Response {
    (
        status,
        Json(json!({
            "error": {
                "code": code,
                "message": message
            },
            "status": "error"
        })),
    )
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mask_key_long() {
        assert_eq!(mask_key("sk-1234567890abcdef"), "sk-1****");
    }

    #[test]
    fn test_mask_key_short() {
        assert_eq!(mask_key("abc"), "****");
        assert_eq!(mask_key("abcd"), "****");
    }

    #[test]
    fn test_mask_key_empty() {
        assert_eq!(mask_key(""), "****");
    }
}
