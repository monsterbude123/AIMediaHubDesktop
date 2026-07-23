// ── Diagnostic API Handlers — 18-diagnostic-issues-api + 19-source-health-monitor ──
//
// 设计: docs/specs/changes/18-diagnostic-issues-api/design.md §4.1/§4.3/§4.6
// 19 增量: docs/specs/changes/19-source-health-monitor/contracts/api-contracts.md
// 消费方契约: docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md §1.1-1.4
// 路由前缀: /api/diagnostics/* (v0.2+ 新路径; 旧路径 /api/diagnostic/* M1 期间 301 重定向)
//
// 端点清单:
//   GET    /api/diagnostics/issues          → list_issues          (C1)
//   DELETE /api/diagnostics/issues          → clear_resolved_issues (C3, 必填 ?resolved=true)
//   DELETE /api/diagnostics/issues/{id}     → delete_one_issue     (C2)
//   GET    /api/diagnostics/export          → export_diagnostic_bundle (C4, ZIP)
//   GET    /api/diagnostics/connectivity    → connectivity         (19 新增, 启动联通测试)
//
// 旧路径 1 release 兼容:
//   GET    /api/diagnostic/issues           → 301 → /api/diagnostics/issues
//   DELETE /api/diagnostic/issues/{id}      → 301 → /api/diagnostics/issues/{id}
//   GET    /api/diagnostic/export           → 301 → /api/diagnostics/export

use crate::models::connectivity::ConnectivityReport;
use crate::models::diagnostic::{
    ClearResolvedQuery, DiagnosticIssueDetail, DiagnosticIssueRow, DiagnosticLevel,
    DiagnosticSource, ExportMeta, IssuesListQuery,
};
use crate::services::source_health::build_connectivity_report;
use crate::utils::error::AppError;
use crate::AppState;
use axum::extract::{Path, Query, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use chrono::Utc;
use serde_json::json;
use std::io::Write;
use uuid::Uuid;

// ── 5 端点实现（19 新增 connectivity） ──

/// GET /api/diagnostics/connectivity — 启动联通测试
///
/// 19 新增 handler, 返回 10 source × {status, ready_ms | error}
/// 设计: 19 design.md D1 + 19 api-contracts.md §2.1
/// 性能: < 200ms (OnceCell 缓存，首次 DB SELECT 1 探活，后续零开销返回)
/// A5: OnceCell 缓存 — 首次请求强制刷新构建，后续请求直接返回缓存
pub async fn connectivity(
    State(state): State<AppState>,
) -> Result<Json<ConnectivityReport>, AppError> {
    let cache = state.connectivity_cache.clone();
    let report = cache
        .get_or_init(|| async {
            build_connectivity_report(&state).await
        })
        .await;
    // 防御性校验: 缺一即 500 (INV-CR-01)
    report
        .validate()
        .map_err(|e| AppError::Critical {
            code: 130001, // SH-CONNECTIVITY-001
            message: format!("ConnectivityReport 校验失败: {e}"),
            source: anyhow::anyhow!(e),
        })?;
    Ok(Json(report.clone()))
}

/// GET /api/diagnostic/issues — 列出问题
///
/// 消费方契约 §1.1:
/// - Query: level / source / resolved / from / to / limit ∈ [1, 1000]
/// - 响应: {success, data: {issues, total, unresolved}, request_id}
pub async fn list_issues(
    State(state): State<AppState>,
    Query(q): Query<IssuesListQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    // 1. 参数校验
    let limit = match q.limit {
        Some(n) if n == 0 || n > 1000 => {
            return Err(AppError::Error {
                code: 0,
                message: format!("limit 必须在 [1, 1000] 范围内，收到 {}", n),
                status: StatusCode::BAD_REQUEST,
            });
        }
        Some(n) => n as i64,
        None => 100, // 默认 100
    };
    if let Some(lvl) = q.level.as_deref() {
        if DiagnosticLevel::parse(lvl).is_none() {
            return Err(AppError::Error {
                code: 0,
                message: format!("非法 level: {}（仅支持 error|warning|info）", lvl),
                status: StatusCode::BAD_REQUEST,
            });
        }
    }
    if let Some(src) = q.source.as_deref() {
        if DiagnosticSource::parse(src).is_none() {
            return Err(AppError::Error {
                code: 0,
                message: format!(
                    "非法 source: {}（仅支持 api|react|scanner|plugin|manual|unhandledrejection）",
                    src
                ),
                status: StatusCode::BAD_REQUEST,
            });
        }
    }

    // 2. 动态 SQL — WHERE 子句根据可选 filter 拼装
    let mut sql = String::from(
        "SELECT id, level, source, description, context_json, code, \
         resolved, created_at, resolved_at FROM diagnostic_issues WHERE 1=1",
    );
    if q.level.is_some() {
        sql.push_str(" AND level = ?");
    }
    if q.source.is_some() {
        sql.push_str(" AND source = ?");
    }
    if q.resolved.is_some() {
        sql.push_str(" AND resolved = ?");
    }
    if q.from.is_some() {
        sql.push_str(" AND created_at >= ?");
    }
    if q.to.is_some() {
        sql.push_str(" AND created_at <= ?");
    }
    sql.push_str(" ORDER BY created_at DESC LIMIT ?");

    let mut query = sqlx::query_as::<_, DiagnosticIssueRow>(&sql);
    if let Some(lvl) = q.level.as_deref() {
        query = query.bind(lvl);
    }
    if let Some(src) = q.source.as_deref() {
        query = query.bind(src);
    }
    if let Some(r) = q.resolved_bool() {
        query = query.bind(if r { 1_i64 } else { 0_i64 });
    }
    if let Some(from) = q.from.as_deref() {
        query = query.bind(from);
    }
    if let Some(to) = q.to.as_deref() {
        query = query.bind(to);
    }
    query = query.bind(limit);

    let rows: Vec<DiagnosticIssueRow> = query.fetch_all(&state.pool).await.map_err(|e| {
        AppError::Critical {
            code: 100001,
            message: format!("查询 diagnostic_issues 失败: {}", e),
            source: anyhow::anyhow!(e),
        }
    })?;

    // 3. 二次查询 total + unresolved（不依赖 filter）
    let total: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM diagnostic_issues")
            .fetch_one(&state.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("查询 total 失败: {}", e),
                source: anyhow::anyhow!(e),
            })?;
    let unresolved: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM diagnostic_issues WHERE resolved = 0")
            .fetch_one(&state.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("查询 unresolved 失败: {}", e),
                source: anyhow::anyhow!(e),
            })?;

    // 4. 字段映射 (i64 resolved → bool, context_json → object)
    let issues: Vec<DiagnosticIssueDetail> = rows.into_iter().map(Into::into).collect();

    Ok(Json(json!({
        "success": true,
        "data": {
            "issues": issues,
            "total": total,
            "unresolved": unresolved
        },
        "request_id": Uuid::new_v4().to_string(),
    })))
}

/// DELETE /api/diagnostic/issues/{id} — 删除单个问题
///
/// 消费方契约 §1.2:
/// - 200 + {deleted: 1} 成功
/// - id 不存在 → 静默成功 (idempotent): 返回 200 + {deleted: 0}
///   （15 契约 §1.2.2 明确"静默成功（idempotent）"，不暴露 404）
pub async fn delete_one_issue(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<serde_json::Value>, AppError> {
    let result = sqlx::query("DELETE FROM diagnostic_issues WHERE id = ?")
        .bind(&id)
        .execute(&state.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("删除 diagnostic_issue 失败: {}", e),
            source: anyhow::anyhow!(e),
        })?;

    let deleted = result.rows_affected() as i64;
    Ok(Json(json!({
        "success": true,
        "data": { "deleted": deleted },
        "request_id": Uuid::new_v4().to_string(),
    })))
}

/// DELETE /api/diagnostic/issues?resolved=true — 批量清除已解决
///
/// 消费方契约 §1.3:
/// - `resolved=true` 必填（否则 400）— 避免误删全部
/// - 200 + {deleted: N} 成功（N 可能为 0）
pub async fn clear_resolved_issues(
    State(state): State<AppState>,
    Query(q): Query<ClearResolvedQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    if q.resolved.as_deref() != Some("true") {
        return Err(AppError::Error {
            code: 0,
            message: "DELETE /api/diagnostic/issues 必须带 ?resolved=true".to_string(),
            status: StatusCode::BAD_REQUEST,
        });
    }

    let result = sqlx::query("DELETE FROM diagnostic_issues WHERE resolved = 1")
        .execute(&state.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("批量清除已解决 diagnostic_issues 失败: {}", e),
            source: anyhow::anyhow!(e),
        })?;

    let deleted = result.rows_affected() as i64;
    Ok(Json(json!({
        "success": true,
        "data": { "deleted": deleted },
        "request_id": Uuid::new_v4().to_string(),
    })))
}

/// GET /api/diagnostic/export — 导出诊断包 ZIP
///
/// 消费方契约 §1.4:
/// - Content-Type: application/zip
/// - Content-Disposition: attachment; filename="amh-diagnostic-{YYYYMMDD-HHmmss}.zip"
/// - ZIP 内部 3 文件: meta.json + incidents.json + system.log (可选)
pub async fn export_diagnostic_bundle(
    State(state): State<AppState>,
) -> Result<Response, AppError> {
    // 1. 查询所有 issues (D8: LIMIT 10000)
    let rows: Vec<DiagnosticIssueRow> = sqlx::query_as(
        "SELECT id, level, source, description, context_json, code, \
         resolved, created_at, resolved_at FROM diagnostic_issues \
         ORDER BY created_at DESC LIMIT 10000",
    )
    .fetch_all(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("查询 diagnostic_issues 失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    // 2. 构造 ZIP
    let buf: Vec<u8> = Vec::new();
    let cursor = std::io::Cursor::new(buf);
    let mut zip = zip::ZipWriter::new(cursor);
    // 使用 SimpleFileOptions 类型别名（zip 2.x 的 `FileOptions::default()` 返回类型不明确）
    let opts: zip::write::SimpleFileOptions = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .unix_permissions(0o644);

    // 2.1 meta.json
    let meta = ExportMeta {
        app: "AIGC Media Hub".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        generated_at: Utc::now().to_rfc3339(),
        issue_count: rows.len(),
    };
    zip.start_file("meta.json", opts).map_err(map_zip_err)?;
    let meta_json = serde_json::to_string_pretty(&meta).map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("序列化 meta.json 失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;
    zip.write_all(meta_json.as_bytes())
        .map_err(|e| map_zip_err(zip::result::ZipError::Io(e)))?;

    // 2.2 incidents.json
    let details: Vec<DiagnosticIssueDetail> = rows.into_iter().map(Into::into).collect();
    zip.start_file("incidents.json", opts).map_err(map_zip_err)?;
    let incidents_json = serde_json::to_string_pretty(&details).map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("序列化 incidents.json 失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;
    zip.write_all(incidents_json.as_bytes())
        .map_err(|e| map_zip_err(zip::result::ZipError::Io(e)))?;

    // 2.3 system.log (D7: 限 1MB；log 文件不存在时优雅降级跳过)
    if let Ok(log_bytes) = read_recent_logs(1024 * 1024).await {
        zip.start_file("system.log", opts).map_err(map_zip_err)?;
        zip.write_all(&log_bytes)
            .map_err(|e| map_zip_err(zip::result::ZipError::Io(e)))?;
    }

    // 3. 完成 ZIP
    let cursor = zip.finish().map_err(map_zip_err)?;
    let zip_bytes = cursor.into_inner();

    // 4. 响应包装
    let filename = format!(
        "amh-diagnostic-{}.zip",
        Utc::now().format("%Y%m%d-%H%M%S")
    );
    let response = (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "application/zip".to_string()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"{}\"", filename),
            ),
        ],
        zip_bytes,
    )
        .into_response();
    Ok(response)
}

// ── 辅助函数 ──

fn map_zip_err(e: zip::result::ZipError) -> AppError {
    AppError::Critical {
        code: 100001,
        message: format!("ZIP 打包失败: {}", e),
        source: anyhow::anyhow!(e),
    }
}

/// 读取最近的 tracing log（D7: 限 1MB 上限）
///
/// 实现策略：从全局默认 Subscriber 的 LogTracer 不可用（已 destroyed），
/// 改为读取 tracing-appender 文件（如果存在）。文件不存在时返回 None（优雅降级）。
async fn read_recent_logs(max_bytes: usize) -> std::io::Result<Vec<u8>> {
    use tokio::io::AsyncReadExt;

    // 1. 尝试常规路径（tracing-appender 默认输出到 stdout / 文件）
    //    Tauri 应用通常输出到 stdout（被 tauri-plugin-log 或 dev 控制台捕获），
    //    此处降级为：尝试读 `./logs/app.log` 相对路径，文件不存在则跳过。
    let candidate_paths = [
        std::path::PathBuf::from("./logs/app.log"),
        std::path::PathBuf::from("./app.log"),
    ];

    for path in &candidate_paths {
        if let Ok(mut file) = tokio::fs::File::open(path).await {
            // 取文件末尾 max_bytes
            let metadata = file.metadata().await.ok();
            let start_pos = metadata
                .as_ref()
                .map(|m| m.len().saturating_sub(max_bytes as u64))
                .unwrap_or(0);

            use tokio::io::AsyncSeekExt;
            if file.seek(std::io::SeekFrom::Start(start_pos)).await.is_ok() {
                let mut buf = Vec::with_capacity(max_bytes);
                let _ = file.take(max_bytes as u64).read_to_end(&mut buf).await;
                return Ok(buf);
            }
        }
    }
    Err(std::io::Error::new(
        std::io::ErrorKind::NotFound,
        "no log file found",
    ))
}

// ── 路由注册 ──

/// 构建 Diagnostic 路由
///
/// 注册 5 端点（新路径 `/api/diagnostics/*`）+ 旧路径 301 重定向：
/// - GET    /api/diagnostics/issues
/// - DELETE /api/diagnostics/issues
/// - DELETE /api/diagnostics/issues/{id}
/// - GET    /api/diagnostics/export
/// - GET    /api/diagnostics/connectivity  (19 新增)
///
/// 旧路径（仅 v0.1 → v0.2 期间保留，1 release 兼容期）：
/// - GET    /api/diagnostic/issues           → 301 → /api/diagnostics/issues
/// - DELETE /api/diagnostic/issues/{id}      → 301 → /api/diagnostics/issues/{id}
/// - GET    /api/diagnostic/export           → 301 → /api/diagnostics/export
///
/// 设计: 19 design.md D5 / api-contracts.md §3.1 M1
///
/// 旧路径重定向使用 301（而非 axum `Redirect::permanent()` 默认的 308），
/// 原因：proposal §3 / api-contracts.md §3.1 明确指定 301；
/// DELETE 客户端在 301 上会保留 method，符合 19 spec 的迁移预期。
fn legacy_redirect_301(location: &str) -> axum::response::Response {
    use axum::http::StatusCode;
    use axum::http::header::LOCATION;
    use axum::response::IntoResponse;
    let mut response = (StatusCode::MOVED_PERMANENTLY, "").into_response();
    if let Ok(value) = location.parse() {
        response.headers_mut().insert(LOCATION, value);
    }
    response
}

pub fn build_routes() -> axum::Router<AppState> {
    use axum::routing::{delete, get};

    // === 新路径（v0.2+ 唯一保留） ===
    let new_routes = axum::Router::new()
        .route(
            "/api/diagnostics/issues",
            get(list_issues).delete(clear_resolved_issues),
        )
        .route(
            "/api/diagnostics/issues/{id}",
            delete(delete_one_issue),
        )
        .route("/api/diagnostics/export", get(export_diagnostic_bundle))
        .route("/api/diagnostics/connectivity", get(connectivity));

    // === 旧路径（仅 v0.1 → v0.2 期间保留，301 → 新路径） ===
    // M4 下一 release 独立 change 删除 (api-contracts.md §3.4)
    let legacy_redirects = axum::Router::new()
        .route(
            "/api/diagnostic/issues",
            get(|| async { legacy_redirect_301("/api/diagnostics/issues") }),
        )
        .route(
            "/api/diagnostic/issues/{id}",
            delete(|axum::extract::Path(id): axum::extract::Path<String>| async move {
                let location = format!("/api/diagnostics/issues/{id}");
                legacy_redirect_301(&location)
            }),
        )
        .route(
            "/api/diagnostic/export",
            get(|| async { legacy_redirect_301("/api/diagnostics/export") }),
        );

    new_routes.merge(legacy_redirects)
}

// ── 单元测试（5 个 emit 单测在 services/diagnostic.rs，本文件为 handler 集成测试） ──

#[cfg(test)]
mod tests {
    // 占位 — 真实集成测试在 tests/diagnostic_api_contract_test.rs
    // 18 个 contract test 覆盖 4 端点全 happy/error 场景
}
