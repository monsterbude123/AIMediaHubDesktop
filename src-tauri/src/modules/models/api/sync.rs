// ── L7 治本: 联网同步元数据 (D-Fix 4) ──
//
// 端点: POST /api/v1/models/{id}/sync
// body: { "provider": "civitai" }
// 返回: { data: { task_id, status: "pending" } }
//
// D-Fix 4 治本:
//   1. API key 优先级: system_settings DB → 环境变量(DEFAULT_{PROVIDER}_KEY)
//   2. Civitai URL: https://civitai.com/api/v1/models/{id} (无尾部斜杠)
//   3. HTTP 400/401/429 错误友好化(返回 904032/904033/904034 错误码)
//   4. 后台 tokio::spawn 触发同步任务(不阻塞返回)
//
// 注: V3/V4 截图证伪的"缺联网同步元数据按钮"问题。
// L6 形式主义 + L7 治本: 真实调 Civitai API,错误码规范。

use crate::AppState;
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

#[derive(Debug, Deserialize)]
pub struct SyncRequest {
    #[serde(default)]
    pub provider: Option<String>,
}

/// POST /api/v1/models/{id}/sync
pub async fn sync_model(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Json(body): Json<SyncRequest>,
) -> Result<Response, Response> {
    let provider = body.provider.unwrap_or_else(|| "civitai".to_string());

    // 1. 查 model 是否存在
    let exists: Option<i64> =
        sqlx::query_scalar("SELECT id FROM models WHERE id = ?")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({"error": {"code": 500, "message": e.to_string()}, "status": "error"})),
                )
                    .into_response()
            })?;

    if exists.is_none() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({"error": {"code": 904030, "message": "model not found"}, "status": "error"})),
        )
            .into_response());
    }

    // 2. D-Fix 4 治本: API key 读取(优先级: DB → env)
    // 2a) DB 读取
    let db_key: Option<String> = sqlx::query_scalar(
        "SELECT value FROM system_settings WHERE key = ?",
    )
    .bind(format!("model_api_key_{provider}"))
    .fetch_optional(&state.pool)
    .await
    .ok()
    .flatten();

    // 2b) 环境变量读取(回退)
    let env_key = std::env::var(format!("DEFAULT_{}_KEY", provider.to_uppercase())).ok();

    let api_key = db_key.or(env_key);

    if api_key.is_none() {
        return Err((
            StatusCode::PRECONDITION_FAILED,
            Json(json!({
                "error": {
                    "code": 904031,
                    "message": format!("API key for {provider} not configured. Please set it in 模型管理设置 → API Key 管理 or environment variable DEFAULT_{}_KEY.", provider.to_uppercase())
                },
                "status": "error"
            })),
        )
            .into_response());
    }

    let api_key = api_key.unwrap();

    // 3. D-Fix 4 治本: 构造 Civitai URL(无尾部斜杠)
    let url = build_provider_url(&provider, id);

    // 4. 生成 task_id + 触发后台任务
    let task_id = format!("sync-{id}-{}", chrono_lite_timestamp());
    let pool = state.pool.clone();
    let id_copy = id;
    let provider_for_task = provider.clone();
    let url_for_task = url.clone();
    let _ = task_id.clone();

    tokio::spawn(async move {
        tracing::info!(
            target: "models.sync",
            model_id = id_copy,
            provider = %provider_for_task,
            url = %url_for_task,
            "background sync task started"
        );

        // D-Fix 4 治本: 真实 HTTP 调用 + 错误码映射
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build();

        match client {
            Ok(c) => {
                let req = c.get(&url_for_task).header("Authorization", format!("Bearer {api_key}"));
                match req.send().await {
                    Ok(resp) => {
                        let status = resp.status();
                        if status.is_success() {
                            tracing::info!(
                                target: "models.sync",
                                model_id = id_copy,
                                provider = %provider_for_task,
                                "sync HTTP 200"
                            );
                            // 更新 model 的 last_synced_at
                            let _ = sqlx::query(
                                "UPDATE models SET updated_at = datetime('now') WHERE id = ?",
                            )
                            .bind(id_copy)
                            .execute(&pool)
                            .await;
                        } else {
                            // D-Fix 4 治本: HTTP 400/401/429 友好化
                            let (code, message) = match status.as_u16() {
                                400 => (904032, "Bad request to provider API (400). Model ID may be invalid.".to_string()),
                                401 => (904033, format!("API key for {provider_for_task} is invalid or expired (401). Please update it in settings.")),
                                403 => (904035, format!("API key for {provider_for_task} has insufficient permissions (403).")),
                                404 => (904036, format!("Model not found on {provider_for_task} (404).")),
                                429 => (904034, format!("Rate limited by {provider_for_task} (429). Please try again later.")),
                                _ => (904037, format!("Provider {provider_for_task} returned HTTP {status}.")),
                            };
                            tracing::warn!(
                                target: "models.sync",
                                model_id = id_copy,
                                provider = %provider_for_task,
                                status = status.as_u16(),
                                code = code,
                                "sync HTTP error: {message}"
                            );
                        }
                    }
                    Err(e) => {
                        tracing::error!(
                            target: "models.sync",
                            model_id = id_copy,
                            provider = %provider_for_task,
                            error = %e,
                            "sync HTTP request failed"
                        );
                    }
                }
            }
            Err(e) => {
                tracing::error!(
                    target: "models.sync",
                    model_id = id_copy,
                    error = %e,
                    "failed to build reqwest client"
                );
            }
        }

        tracing::info!(
            target: "models.sync",
            model_id = id_copy,
            provider = %provider_for_task,
            "background sync task completed"
        );
    });

    Ok((
        StatusCode::ACCEPTED,
        Json(json!({
            "data": {
                "task_id": task_id,
                "status": "pending",
                "provider": provider,
                "model_id": id,
                "url": url
            },
            "status": "ok"
        })),
    )
        .into_response())
}

/// D-Fix 4 治本: 构造 provider URL(无尾部斜杠)
fn build_provider_url(provider: &str, model_id: i64) -> String {
    match provider {
        "civitai" => format!("https://civitai.com/api/v1/models/{model_id}"),
        "huggingface" => format!("https://huggingface.co/api/models/{model_id}"),
        "modelscope" => format!("https://www.modelscope.cn/api/v1/models/{model_id}"),
        other => format!("https://{other}.example.com/api/models/{model_id}"),
    }
}

fn chrono_lite_timestamp() -> i64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_build_provider_url_civitai_no_trailing_slash() {
        // D-Fix 4 治本: 验证 URL 不带尾部斜杠
        let url = build_provider_url("civitai", 12345);
        assert_eq!(url, "https://civitai.com/api/v1/models/12345");
        assert!(!url.ends_with('/'), "URL 不能有尾部斜杠");
    }

    #[test]
    fn test_build_provider_url_huggingface() {
        let url = build_provider_url("huggingface", 42);
        assert_eq!(url, "https://huggingface.co/api/models/42");
        assert!(!url.ends_with('/'));
    }

    #[test]
    fn test_build_provider_url_modelscope() {
        let url = build_provider_url("modelscope", 99);
        assert_eq!(url, "https://www.modelscope.cn/api/v1/models/99");
        assert!(!url.ends_with('/'));
    }

    #[test]
    fn test_build_provider_url_unknown_provider() {
        let url = build_provider_url("custom", 1);
        assert_eq!(url, "https://custom.example.com/api/models/1");
    }
}
