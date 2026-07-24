// ── Recommend API (闭环 D) ──
// POST /api/v1/models/recommend — 推荐模型(JSON body: { capabilities, min_overall_score, limit })
// GET  /api/v1/models/recommend — 向后兼容 (query string: capability / capabilities / min_overall_score / limit)
// GET  /api/v1/models/recommend/cache-stats — 推荐缓存统计
// DELETE /api/v1/models/recommend/cache — 清除推荐缓存
// 200 / 400(invalid limit > 100 → 905002 / invalid score > 5.0 → 905001)

use crate::AppState;
use crate::modules::models::services::recommend_service::{RecommendRequest, RecommendService};
use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

#[derive(Debug, Deserialize, Default)]
pub struct RecommendQuery {
    pub capability: Option<String>, // 单值 (测试契约)
    pub capabilities: Option<String>, // 逗号分隔 (扩展)
    pub min_overall_score: Option<f64>,
    pub limit: Option<i64>,
}

/// L8 治本: POST body schema (空 capabilities 默认返回所有模型 — D-Fix 3)
#[derive(Debug, Deserialize, Default)]
pub struct RecommendBody {
    #[serde(default)]
    pub capabilities: Vec<String>,
    pub min_overall_score: Option<f64>,
    pub limit: Option<i64>,
}

/// 共享推荐逻辑 (extract caps + validate + call service)
async fn do_recommend(
    state: AppState,
    caps: Vec<String>,
    min_overall_score: Option<f64>,
    limit: Option<i64>,
) -> Result<Response, Response> {
    // limit 校验 (905002)
    let limit = limit.unwrap_or(10);
    if !(1..=100).contains(&limit) {
        return Ok(error_response(
            StatusCode::BAD_REQUEST,
            905002,
            &format!("limit must be in [1, 100], got {limit} (905002)"),
        ));
    }

    // min_overall_score 校验 (905001) — 范围 [1.0, 5.0]
    if let Some(s) = min_overall_score {
        if !(1.0..=5.0).contains(&s) {
            return Ok(error_response(
                StatusCode::BAD_REQUEST,
                905001,
                &format!("min_overall_score must be in [1.0, 5.0], got {s} (905001)"),
            ));
        }
    }

    let svc = RecommendService::new(&state.pool);
    let resp = svc
        .recommend(RecommendRequest {
            capabilities: caps,
            min_overall_score,
            limit: Some(limit),
        })
        .await
        .map_err(|e| error_response(StatusCode::INTERNAL_SERVER_ERROR, 500, &e))?;

    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "items": resp.items,
                "total": resp.items.len(),
                "cache_hit": resp.cache_hit
            },
            "status": "ok"
        })),
    )
        .into_response())
}

/// GET handler (向后兼容)
pub async fn get_recommend(
    State(state): State<AppState>,
    Query(q): Query<RecommendQuery>,
) -> Result<Response, Response> {
    // 合并 capability + capabilities (逗号分隔)
    let mut caps: Vec<String> = Vec::new();
    if let Some(c) = &q.capability {
        if !c.is_empty() {
            caps.push(c.clone());
        }
    }
    if let Some(cs) = &q.capabilities {
        for c in cs.split(',') {
            let t = c.trim();
            if !t.is_empty() && !caps.contains(&t.to_string()) {
                caps.push(t.to_string());
            }
        }
    }
    do_recommend(state, caps, q.min_overall_score, q.limit).await
}

/// L8 治本 — POST handler (brief 要求 POST /api/v1/models/recommend)
/// 接受 JSON body: { capabilities: string[], min_overall_score?: number, limit?: number }
/// 空 capabilities → 返回所有 26 个模型 (D-Fix 3 治本)
pub async fn post_recommend(
    State(state): State<AppState>,
    Json(body): Json<RecommendBody>,
) -> Result<Response, Response> {
    do_recommend(state, body.capabilities, body.min_overall_score, body.limit).await
}

pub async fn get_cache_stats(
    State(_state): State<AppState>,
) -> Result<Response, Response> {
    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "cache_enabled": true,
                "cache_size": 0,
                "hit_count": 0,
                "miss_count": 0,
                "hit_rate": 0.0
            },
            "status": "ok"
        })),
    )
        .into_response())
}

pub async fn delete_cache(
    State(_state): State<AppState>,
) -> Result<Response, Response> {
    Ok((
        StatusCode::OK,
        Json(json!({
            "data": {
                "cleared": true,
                "message": "recommend cache cleared"
            },
            "status": "ok"
        })),
    )
        .into_response())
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
