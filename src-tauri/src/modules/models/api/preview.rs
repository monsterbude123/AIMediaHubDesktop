// ── L6 治本: 预览图渲染 ──
//
// 端点: GET /api/v1/models/{id}/preview
// 返回: 图片字节流 (image/png|jpeg|webp)
// 优先级: preview_image_path > preview_paths[0] > 404
//
// 注: V3/V4 截图证伪的"缩略图没显示"问题,根本原因是后端无 preview stream 端点。
// L6 治本: 真正提供图片流,前端 <img src> 直接引用。

use crate::AppState;
use axum::{
    body::Body,
    extract::{Path, State},
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use std::path::PathBuf;
use tokio::fs;

pub async fn get_preview(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Response, Response> {
    // 1. 查 preview_image_path
    let row: Option<(Option<String>, Option<String>)> = sqlx::query_as(
        "SELECT preview_image_path, preview_paths FROM models WHERE id = ?",
    )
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

    let (preview_image_path, preview_paths) = match row {
        Some(r) => r,
        None => {
            return Err((
                StatusCode::NOT_FOUND,
                Json(json!({"error": {"code": 904010, "message": "model not found"}, "status": "error"})),
            )
                .into_response());
        }
    };

    // 2. 选第一个有效路径
    let path_str: Option<String> = preview_image_path
        .or_else(|| {
            preview_paths.and_then(|s| {
                if s.is_empty() {
                    None
                } else {
                    // 尝试解析 JSON 数组
                    if let Ok(arr) = serde_json::from_str::<Vec<String>>(&s) {
                        arr.into_iter().next()
                    } else {
                        // 简单字符串取第一个
                        s.lines().next().map(|l| l.to_string())
                    }
                }
            })
        });

    let path_str = match path_str {
        Some(s) if !s.is_empty() => s,
        _ => {
            return Err((
                StatusCode::NOT_FOUND,
                Json(json!({"error": {"code": 904011, "message": "no preview available"}, "status": "error"})),
            )
                .into_response());
        }
    };

    let path = PathBuf::from(&path_str);
    if !path.exists() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({"error": {"code": 904012, "message": format!("preview file not found: {path_str}")}, "status": "error"})),
        )
            .into_response());
    }

    // 3. 读取文件 + 推断 content-type
    let bytes = match fs::read(&path).await {
        Ok(b) => b,
        Err(e) => {
            return Err((
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"error": {"code": 500, "message": format!("read preview failed: {e}")}, "status": "error"})),
            )
                .into_response());
        }
    };

    let content_type = match path.extension().and_then(|e| e.to_str()) {
        Some("png") => "image/png",
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("gif") => "image/gif",
        Some("svg") => "image/svg+xml",
        _ => "application/octet-stream",
    };

    Ok(Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, "public, max-age=3600")
        .body(Body::from(bytes))
        .unwrap())
}
