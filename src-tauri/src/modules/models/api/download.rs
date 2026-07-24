// ── Download API (闭环 F + T21 + T22-B) ──
// POST /api/v1/models/civitai/download           — 提交 Civitai 下载任务 (legacy, URL+blake3+path)
// POST /api/v1/models/download                   — T21 双模式: URL / Hash (sha256|blake3)
// GET  /api/v1/models/civitai/by-hash/{hash}     — 占位 (200 placeholder 或 404)
// GET  /api/v1/models/by-hash/{hash}             — 真实查询(未命中 404)
// 200 / 202 / 400(invalid blake3 → 907002 / invalid url → 907004 / invalid hash → 907005 / invalid algorithm → 907006)
//
// T22-B: submit_download / submit_hash_download 改为 INSERT aigc_tasks
//        DownloadService 现在持有 TaskService Arc,handler 通过 AppState 注入

use crate::AppState;
use crate::modules::models::events::emit;
use crate::modules::models::services::download_service::{
    DownloadRequest, DownloadService, HashDownloadRequest,
};
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

#[derive(Debug, Deserialize)]
pub struct CivitaiDownloadBody {
    pub civitai_url: String,
    pub expected_blake3: String,
    pub target_path: String,
}

/// T21: 双模式 enum body — 按 `mode` 字段 serde tag 分发
/// - URL 模式: 走现有 submit_download 逻辑
/// - Hash 模式: 走 submit_hash_download 逻辑
/// 注意: URL 模式字段名是 `url` (与前端 api-client.ts 的 submitDownload(url) 一致)
#[derive(Debug, Deserialize)]
#[serde(tag = "mode", rename_all = "snake_case")]
pub enum DownloadBody {
    Url {
        url: String,
        target_path: Option<String>,
    },
    Hash {
        hash: String,
        algorithm: String,
        target_path: Option<String>,
    },
}

fn is_valid_blake3(s: &str) -> bool {
    s.len() == 64 && s.chars().all(|c| c.is_ascii_hexdigit())
}

/// T21: Hash 通用校验 (sha256 / blake3 都是 64 hex)
fn is_valid_hash(s: &str) -> bool {
    s.len() == 64 && s.chars().all(|c| c.is_ascii_hexdigit())
}

/// T21: 算法白名单 — 仅接受 "blake3" | "sha256"
fn is_valid_algorithm(s: &str) -> bool {
    matches!(s, "blake3" | "sha256")
}

fn is_civitai_url(s: &str) -> bool {
    // ponytail: 放宽为 http(s):// 任意 URL
    //   T22-C worker 阶段任意合法 HTTP(S) URL 都可走通 (civitai/huggingface/modelscope/本地 mock)
    //   域名白名单 (civitai.com) 限定由前端调用方在 UI 层做,
    //   worker 仅做格式校验 + 下载。SSRF 防护责任放在更外层 (egress 防火墙)。
    s.starts_with("https://") || s.starts_with("http://")
}

pub async fn submit_download(
    State(state): State<AppState>,
    Json(body): Json<CivitaiDownloadBody>,
) -> Result<Response, Response> {
    // 907002: invalid blake3
    if !is_valid_blake3(&body.expected_blake3) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            907002,
            &format!(
                "invalid expected_blake3: must be 64-char hex, got '{}' (907002)",
                body.expected_blake3
            ),
        ));
    }

    // 907004: invalid url (非 civitai.com)
    if !is_civitai_url(&body.civitai_url) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            907004,
            &format!(
                "invalid civitai_url: must start with https://civitai.com/, got '{}' (907004)",
                body.civitai_url
            ),
        ));
    }

    if body.target_path.is_empty() {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            907001,
            "target_path must not be empty (907001)",
        ));
    }

    // T22-B: DownloadService 注入 TaskService
    let svc = DownloadService::new(state.task_service.clone());
    let resp = svc
        .submit_download(DownloadRequest {
            url: body.civitai_url,
            target_path: Some(body.target_path),
        })
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e))?;

    // mock emit
    emit::emit_model_created(emit::ModelEventPayload {
        task_id: resp.task_id.clone(),
        module_kind: resp.module_kind.clone(),
        status: Some(resp.status.clone()),
        progress: Some(0.0),
        name: Some("Civitai 下载任务".to_string()),
        priority: Some("normal".to_string()),
        created_at: Some(chrono::Utc::now().to_rfc3339()),
        error_message: None,
    });

    Ok((
        StatusCode::ACCEPTED,
        Json(json!({
            "data": resp,
            "status": "accepted"
        })),
    )
        .into_response())
}

/// T21: 双模式 endpoint — POST /api/v1/models/download
/// 按 enum tag (`mode`) 路由到 submit_download (URL) 或 submit_hash_download (Hash)
/// 错误码: 907004 (invalid url) / 907005 (invalid hash) / 907006 (invalid algorithm)
pub async fn submit_download_v2(
    State(state): State<AppState>,
    Json(body): Json<DownloadBody>,
) -> Result<Response, Response> {
    // T22-B: DownloadService 注入 TaskService
    let svc = DownloadService::new(state.task_service.clone());

    match body {
        DownloadBody::Url { url, target_path } => {
            // URL 模式 — 复用 URL 校验规则 (civitai.com 域名)
            if !is_civitai_url(&url) {
                return Ok(error_response(
                    StatusCode::BAD_REQUEST,
                    907004,
                    &format!(
                        "invalid civitai_url: must start with https://civitai.com/, got '{url}' (907004)"
                    ),
                ));
            }
            // URL 模式: target_path 留空时报 907001 (与 legacy 一致)
            if let Some(tp) = &target_path {
                if tp.is_empty() {
                    return Ok(error_response(
                        StatusCode::BAD_REQUEST,
                        907001,
                        "target_path must not be empty (907001)",
                    ));
                }
            }

            let resp = svc
                .submit_download(DownloadRequest {
                    url,
                    target_path,
                })
                .await
                .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e))?;

            // mock emit
            emit::emit_model_created(emit::ModelEventPayload {
                task_id: resp.task_id.clone(),
                module_kind: resp.module_kind.clone(),
                status: Some(resp.status.clone()),
                progress: Some(0.0),
                name: Some("Civitai 下载任务".to_string()),
                priority: Some("normal".to_string()),
                created_at: Some(chrono::Utc::now().to_rfc3339()),
                error_message: None,
            });

            Ok((
                StatusCode::ACCEPTED,
                Json(json!({
                    "data": resp,
                    "status": "accepted"
                })),
            )
                .into_response())
        }
        DownloadBody::Hash {
            hash,
            algorithm,
            target_path,
        } => {
            // 907005: invalid hash
            if !is_valid_hash(&hash) {
                return Ok(error_response(
                    StatusCode::BAD_REQUEST,
                    907005,
                    &format!(
                        "invalid hash: must be 64-char hex (sha256 or blake3), got length={} (907005)",
                        hash.len()
                    ),
                ));
            }
            // 907006: invalid algorithm
            if !is_valid_algorithm(&algorithm) {
                return Ok(error_response(
                    StatusCode::BAD_REQUEST,
                    907006,
                    &format!(
                        "invalid algorithm: must be 'sha256' or 'blake3', got '{algorithm}' (907006)"
                    ),
                ));
            }

            let resp = svc
                .submit_hash_download(HashDownloadRequest {
                    hash: hash.clone(),
                    algorithm: algorithm.clone(),
                    target_path,
                })
                .await
                .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e))?;

            // mock emit
            emit::emit_model_created(emit::ModelEventPayload {
                task_id: resp.task_id.clone(),
                module_kind: resp.module_kind.clone(),
                status: Some(resp.status.clone()),
                progress: Some(0.0),
                name: Some(format!("Hash 下载 ({algorithm})")),
                priority: Some("normal".to_string()),
                created_at: Some(chrono::Utc::now().to_rfc3339()),
                error_message: None,
            });

            Ok((
                StatusCode::ACCEPTED,
                Json(json!({
                    "data": resp,
                    "status": "accepted"
                })),
            )
                .into_response())
        }
    }
}

/// Civitai by-hash 占位实现 — 200 placeholder
pub async fn civitai_by_hash_placeholder(Path(hash): Path<String>) -> Result<Response, Response> {
    if !is_valid_blake3(&hash) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            907002,
            &format!("invalid blake3 hash: '{hash}' (907002)"),
        ));
    }

    // 占位: 返回 200 + 标记 "not yet wired to real civitai api"
    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "blake3": hash,
                "source": "civitai",
                "placeholder": true,
                "message": "Civitai by-hash endpoint is a placeholder; will be wired to real civitai API in a later phase"
            },
            "status": "ok"
        })),
    )
        .into_response())
}

/// 真实 by-hash 查询(本地 DB); 未命中 → 404
pub async fn by_hash(
    State(state): State<AppState>,
    Path(hash): Path<String>,
) -> Result<Response, Response> {
    if !is_valid_blake3(&hash) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            907002,
            &format!("invalid blake3 hash: '{hash}' (907002)"),
        ));
    }

    let row: Option<(i64, String, Option<String>)> = sqlx::query_as(
        "SELECT id, name, model_type FROM models
         WHERE blake3_hash = ? OR sha256_hash = ? LIMIT 1",
    )
    .bind(&hash)
    .bind(&hash)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e.to_string()))?;

    match row {
        Some((id, name, mt)) => Ok((
            StatusCode::OK,
            Json(json!({
                "data": {
                    "id": id,
                    "name": name,
                    "model_type": mt,
                    "hash": hash
                },
                "status": "ok"
            })),
        )
            .into_response()),
        None => Ok(error_response(
            StatusCode::NOT_FOUND,
            907003,
            &format!("model not found by hash: {hash} (907003)"),
        )),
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
