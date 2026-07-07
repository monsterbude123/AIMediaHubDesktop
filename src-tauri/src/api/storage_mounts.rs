// ── Storage Mounts API handlers ──
// ponytail: api-contracts.md §3; tasks.md Phase 1B §2.3 + Phase 2 §1.3
// 添加日期: 2026-07-06
//
// 实现:
//   - CRUD: list_mounts / create_mount / get_mount / update_mount / delete_mount
//   - POST /api/v1/storage-mounts/:id/scan — 触发扫描
//   - POST /api/v1/storage-mounts/:id/verify — 验证连接

use crate::models::storage_mount::{
    CreateMountRequest, StorageMountDetail, StorageMountRow, UpdateMountRequest, VerifyResult,
};
use crate::services::scanner::ScannerService;
use crate::utils::error::AppError;
use crate::AppState;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use serde_json::json;

/// POST /api/v1/storage-mounts/:id/scan — 触发扫描
///
/// 校验挂载点存在 + enabled + 无并发扫描 → spawn ScannerService → 返回 202
pub async fn trigger_scan(
    State(state): State<AppState>,
    Path(mount_id): Path<String>,
) -> Result<Json<serde_json::Value>, AppError> {
    // 1. 查询挂载点
    let mount: Option<StorageMountRow> = sqlx::query_as(
        "SELECT id, name, mount_type, connection_string, credentials_encrypted, \
         base_path, enabled, scan_interval, last_scanned_at, is_default \
         FROM storage_mounts WHERE id = ?",
    )
    .bind(&mount_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    let mount = mount.ok_or_else(|| AppError::Error {
        code: 101007,
        message: format!("Storage mount not found: {}", mount_id),
        status: StatusCode::NOT_FOUND,
    })?;

    // 2. 校验 enabled
    if !mount.enabled {
        return Err(AppError::Error {
            code: 0,
            message: "挂载点未启用".to_string(),
            status: StatusCode::BAD_REQUEST,
        });
    }

    // 3. 并发控制
    let scanner = ScannerService::new(state.pool.clone(), state.scan_event_tx.clone());
    if scanner.is_scanning(&mount_id).await {
        return Err(AppError::Error {
            code: 101005,
            message: "扫描任务已在进行中".to_string(),
            status: StatusCode::CONFLICT,
        });
    }

    // 4. 检查 base_path 可读
    let base_path = std::path::PathBuf::from(&mount.base_path);
    if !base_path.exists() || !base_path.is_dir() {
        return Err(AppError::Error {
            code: 101006,
            message: format!("挂载点不可访问: {}", mount.base_path),
            status: StatusCode::BAD_GATEWAY,
        });
    }

    // 5. 启动扫描
    let scan_id = scanner
        .start(mount_id, mount.name, base_path)
        .await
        .map_err(|e| AppError::Error {
            code: 101005,
            message: e,
            status: StatusCode::CONFLICT,
        })?;

    Ok(Json(json!({
        "success": true,
        "data": {
            "scan_id": scan_id,
            "message": "扫描已启动"
        },
        "request_id": uuid::Uuid::new_v4().to_string(),
    })))
}

/// POST /api/v1/storage-mounts/:id/verify — 验证挂载点连接
///
/// 检查路径可读 + 统计文件数（通过 walkdir 浅遍历）
pub async fn verify_mount(
    State(state): State<AppState>,
    Path(mount_id): Path<String>,
) -> Result<Json<serde_json::Value>, AppError> {
    // 查询挂载点
    let mount: Option<StorageMountRow> = sqlx::query_as(
        "SELECT id, name, mount_type, connection_string, credentials_encrypted, \
         base_path, enabled, scan_interval, last_scanned_at, is_default \
         FROM storage_mounts WHERE id = ?",
    )
    .bind(&mount_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    let mount = mount.ok_or_else(|| AppError::Error {
        code: 101007,
        message: format!("Storage mount not found: {}", mount_id),
        status: StatusCode::NOT_FOUND,
    })?;

    let base_path = std::path::PathBuf::from(&mount.base_path);

    let result = if base_path.exists() && base_path.is_dir() {
        // 统计文件数
        let file_count = walkdir::WalkDir::new(&base_path)
            .into_iter()
            .filter_map(|e| e.ok())
            .filter(|e| e.file_type().is_file())
            .count() as u32;

        VerifyResult {
            status: "ok".to_string(),
            message: format!("路径可访问，发现 {} 个文件", file_count),
            file_count: Some(file_count),
        }
    } else {
        VerifyResult {
            status: "error".to_string(),
            message: "路径不可访问: 目录不存在或无法读取".to_string(),
            file_count: None,
        }
    };

    Ok(Json(json!({
        "success": true,
        "data": result,
        "request_id": uuid::Uuid::new_v4().to_string(),
    })))
}

// ── CRUD Handlers (Phase 2) ──

/// GET /api/v1/storage-mounts — 获取所有挂载点列表
///
/// 返回所有挂载点，含 asset_count（关联资产数）。
pub async fn list_mounts(
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, AppError> {
    // 查询所有挂载点
    let rows: Vec<StorageMountRow> = sqlx::query_as(
        "SELECT id, name, mount_type, connection_string, credentials_encrypted, \
         base_path, enabled, scan_interval, last_scanned_at, is_default \
         FROM storage_mounts ORDER BY name",
    )
    .fetch_all(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    // 分别查询每个挂载点的 asset_count
    let mut mounts: Vec<StorageMountDetail> = Vec::new();
    for row in rows {
        let count: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) as cnt FROM assets WHERE mount_id = ?",
        )
        .bind(&row.id)
        .fetch_one(&state.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("数据库查询失败: {}", e),
            source: anyhow::anyhow!(e),
        })?;

        let mut detail: StorageMountDetail = row.into();
        detail.asset_count = Some(count.0);
        mounts.push(detail);
    }

    Ok(Json(json!({
        "success": true,
        "data": mounts,
        "request_id": uuid::Uuid::new_v4().to_string(),
    })))
}

/// POST /api/v1/storage-mounts — 创建挂载点
///
/// 校验 name/base_path/mount_type → 重复检测 → 入库 → 返回 201。
pub async fn create_mount(
    State(state): State<AppState>,
    Json(req): Json<CreateMountRequest>,
) -> Result<(StatusCode, Json<serde_json::Value>), AppError> {
    // 1. name 校验
    let name = req.name.trim();
    if name.is_empty() {
        return Err(AppError::Error {
            code: 0,
            message: "name 不能为空".to_string(),
            status: StatusCode::UNPROCESSABLE_ENTITY,
        });
    }
    if name.len() > 255 {
        return Err(AppError::Error {
            code: 0,
            message: "name 不能超过 255 字符".to_string(),
            status: StatusCode::UNPROCESSABLE_ENTITY,
        });
    }

    // 2. mount_type 校验 (Phase 1 仅 local)
    if !matches!(req.mount_type.as_str(), "local") {
        return Err(AppError::Error {
            code: 0,
            message: "Phase 1 仅支持 local 挂载类型".to_string(),
            status: StatusCode::BAD_REQUEST,
        });
    }

    // 3. base_path 校验
    let base_path = req.base_path.trim();
    if base_path.is_empty() {
        return Err(AppError::Error {
            code: 0,
            message: "base_path 不能为空".to_string(),
            status: StatusCode::UNPROCESSABLE_ENTITY,
        });
    }
    if !is_absolute_path(base_path) {
        return Err(AppError::Error {
            code: 0,
            message: "base_path 必须是绝对路径".to_string(),
            status: StatusCode::UNPROCESSABLE_ENTITY,
        });
    }

    // 4. 重复检测（路径规范化后比较）
    let normalized = normalize_path(base_path);
    let existing: Option<(String,)> = sqlx::query_as(
        "SELECT name FROM storage_mounts WHERE REPLACE(RTRIM(base_path, '/'), '\\', '/') = ?",
    )
    .bind(&normalized)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    if let Some((existing_name,)) = existing {
        return Err(AppError::Error {
            code: 0,
            message: format!("该路径已被挂载点 '{}' 使用", existing_name),
            status: StatusCode::CONFLICT,
        });
    }

    // 5. 入库
    let mount_id = uuid::Uuid::new_v4().to_string();

    sqlx::query(
        "INSERT INTO storage_mounts (id, name, mount_type, base_path, enabled, scan_interval, is_default) \
         VALUES (?, ?, ?, ?, 1, 0, 0)",
    )
    .bind(&mount_id)
    .bind(name)
    .bind(&req.mount_type)
    .bind(base_path)
    .execute(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("创建挂载点失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    let detail = StorageMountDetail {
        id: mount_id,
        name: name.to_string(),
        mount_type: req.mount_type,
        base_path: base_path.to_string(),
        enabled: true,
        scan_interval: 0,
        last_scanned_at: None,
        asset_count: Some(0),
        is_default: false,
    };

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "data": detail,
            "request_id": uuid::Uuid::new_v4().to_string(),
        })),
    ))
}

/// GET /api/v1/storage-mounts/:id — 获取挂载点详情
pub async fn get_mount(
    State(state): State<AppState>,
    Path(mount_id): Path<String>,
) -> Result<Json<serde_json::Value>, AppError> {
    let row: Option<StorageMountRow> = sqlx::query_as(
        "SELECT id, name, mount_type, connection_string, credentials_encrypted, \
         base_path, enabled, scan_interval, last_scanned_at, is_default \
         FROM storage_mounts WHERE id = ?",
    )
    .bind(&mount_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    let row = row.ok_or_else(|| AppError::Error {
        code: 101007,
        message: format!("Storage mount not found: {}", mount_id),
        status: StatusCode::NOT_FOUND,
    })?;

    // 单独查询 asset_count
    let count: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) as cnt FROM assets WHERE mount_id = ?",
    )
    .bind(&mount_id)
    .fetch_one(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    let mut detail: StorageMountDetail = row.into();
    detail.asset_count = Some(count.0);

    Ok(Json(json!({
        "success": true,
        "data": detail,
        "request_id": uuid::Uuid::new_v4().to_string(),
    })))
}

/// PUT /api/v1/storage-mounts/:id — 更新挂载点
///
/// 支持部分更新：仅更新提供的字段。
pub async fn update_mount(
    State(state): State<AppState>,
    Path(mount_id): Path<String>,
    Json(req): Json<UpdateMountRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    // 1. 确认挂载点存在
    let existing: Option<StorageMountRow> = sqlx::query_as(
        "SELECT id, name, mount_type, connection_string, credentials_encrypted, \
         base_path, enabled, scan_interval, last_scanned_at, is_default \
         FROM storage_mounts WHERE id = ?",
    )
    .bind(&mount_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    let existing = existing.ok_or_else(|| AppError::Error {
        code: 101007,
        message: format!("Storage mount not found: {}", mount_id),
        status: StatusCode::NOT_FOUND,
    })?;

    // 2. 校验更新字段
    if let Some(ref name) = req.name {
        let name = name.trim();
        if name.is_empty() {
            return Err(AppError::Error {
                code: 0,
                message: "name 不能为空".to_string(),
                status: StatusCode::UNPROCESSABLE_ENTITY,
            });
        }
        if name.len() > 255 {
            return Err(AppError::Error {
                code: 0,
                message: "name 不能超过 255 字符".to_string(),
                status: StatusCode::UNPROCESSABLE_ENTITY,
            });
        }
    }

    if let Some(ref base_path) = req.base_path {
        let bp = base_path.trim();
        if bp.is_empty() {
            return Err(AppError::Error {
                code: 0,
                message: "base_path 不能为空".to_string(),
                status: StatusCode::UNPROCESSABLE_ENTITY,
            });
        }
        if !is_absolute_path(bp) {
            return Err(AppError::Error {
                code: 0,
                message: "base_path 必须是绝对路径".to_string(),
                status: StatusCode::UNPROCESSABLE_ENTITY,
            });
        }
        // 重复检测（排除自身）
        let normalized = normalize_path(bp);
        let dup: Option<(String,)> = sqlx::query_as(
            "SELECT name FROM storage_mounts \
             WHERE REPLACE(RTRIM(base_path, '/'), '\\', '/') = ? AND id != ?",
        )
        .bind(&normalized)
        .bind(&mount_id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("数据库查询失败: {}", e),
            source: anyhow::anyhow!(e),
        })?;

        if let Some((dup_name,)) = dup {
            return Err(AppError::Error {
                code: 0,
                message: format!("该路径已被挂载点 '{}' 使用", dup_name),
                status: StatusCode::CONFLICT,
            });
        }
    }

    if let Some(scan_interval) = req.scan_interval {
        if scan_interval < 0 {
            return Err(AppError::Error {
                code: 0,
                message: "scan_interval 必须 ≥ 0".to_string(),
                status: StatusCode::UNPROCESSABLE_ENTITY,
            });
        }
    }

    // 3. 动态构建 UPDATE（仅更新提供的字段）
    let name = req.name.unwrap_or(existing.name);
    let base_path = req.base_path.unwrap_or(existing.base_path);
    let enabled = req.enabled.unwrap_or(existing.enabled);
    let scan_interval = req.scan_interval.unwrap_or(existing.scan_interval);

    sqlx::query(
        "UPDATE storage_mounts SET name = ?, base_path = ?, enabled = ?, scan_interval = ? \
         WHERE id = ?",
    )
    .bind(&name)
    .bind(&base_path)
    .bind(enabled)
    .bind(scan_interval)
    .bind(&mount_id)
    .execute(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("更新挂载点失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    // 4. 查询更新后的数据
    let updated: Option<StorageMountRow> = sqlx::query_as(
        "SELECT id, name, mount_type, connection_string, credentials_encrypted, \
         base_path, enabled, scan_interval, last_scanned_at, is_default \
         FROM storage_mounts WHERE id = ?",
    )
    .bind(&mount_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    let row = updated.ok_or_else(|| AppError::Error {
        code: 101007,
        message: format!("Storage mount not found: {}", mount_id),
        status: StatusCode::NOT_FOUND,
    })?;

    // 单独查询 asset_count
    let count: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) as cnt FROM assets WHERE mount_id = ?",
    )
    .bind(&mount_id)
    .fetch_one(&state.pool)
    .await
    .map_err(|e| AppError::Critical {
        code: 100001,
        message: format!("数据库查询失败: {}", e),
        source: anyhow::anyhow!(e),
    })?;

    let mut detail: StorageMountDetail = row.into();
    detail.asset_count = Some(count.0);

    Ok(Json(json!({
        "success": true,
        "data": detail,
        "request_id": uuid::Uuid::new_v4().to_string(),
    })))
}

/// DELETE /api/v1/storage-mounts/:id — 删除挂载点
///
/// 关联 assets 的 mount_id 被 SET NULL（FK ON DELETE SET NULL），不删除资产。
/// 若 is_default=1 则返回 403（默认挂载点不可删除）。
/// 返回 204 No Content。
pub async fn delete_mount(
    State(state): State<AppState>,
    Path(mount_id): Path<String>,
) -> Result<(StatusCode, Json<serde_json::Value>), AppError> {
    // 确认存在 + 同时获取 is_default
    let existing: Option<(String, bool)> =
        sqlx::query_as("SELECT id, is_default FROM storage_mounts WHERE id = ?")
            .bind(&mount_id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("数据库查询失败: {}", e),
                source: anyhow::anyhow!(e),
            })?;

    let (_existing_id, is_default) = existing.ok_or_else(|| AppError::Error {
        code: 101007,
        message: format!("Storage mount not found: {}", mount_id),
        status: StatusCode::NOT_FOUND,
    })?;

    // 默认挂载点保护
    if is_default {
        return Err(AppError::Error {
            code: 0,
            message: "默认挂载点不可删除".to_string(),
            status: StatusCode::FORBIDDEN,
        });
    }

    // FK ON DELETE SET NULL 自动处理 assets.mount_id
    sqlx::query("DELETE FROM storage_mounts WHERE id = ?")
        .bind(&mount_id)
        .execute(&state.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("删除挂载点失败: {}", e),
            source: anyhow::anyhow!(e),
        })?;

    Ok((
        StatusCode::NO_CONTENT,
        Json(json!({
            "success": true,
            "data": null,
            "request_id": uuid::Uuid::new_v4().to_string(),
        })),
    ))
}

// ── 校验辅助函数 ──

/// 判断是否为绝对路径（Unix `/` 开头，Windows 盘符或 `\\` 开头）
fn is_absolute_path(path: &str) -> bool {
    let p = path.trim();
    if p.is_empty() {
        return false;
    }
    // Unix: starts with /
    if p.starts_with('/') {
        return true;
    }
    // Windows: drive letter (e.g., C:\) or UNC (\\)
    #[cfg(windows)]
    {
        if p.len() >= 3 {
            let bytes = p.as_bytes();
            if bytes[0].is_ascii_alphabetic()
                && bytes[1] == b':'
                && (bytes[2] == b'\\' || bytes[2] == b'/')
            {
                return true;
            }
        }
        if p.starts_with("\\\\") {
            return true;
        }
    }
    false
}

/// 规范化路径：去除末尾 `/` 和 `\`，统一使用 `/`
fn normalize_path(path: &str) -> String {
    let trimmed = path.trim().trim_end_matches('/').trim_end_matches('\\');
    trimmed.replace('\\', "/")
}

/// 构建 Storage Mounts 路由
///
/// 注册: POST scan / POST verify / GET list / POST create / GET get /
///       PATCH update / DELETE delete
pub fn build_routes() -> axum::Router<AppState> {
    use axum::routing::{get, post};

    axum::Router::new()
        .route("/api/v1/storage-mounts/{id}/scan", post(trigger_scan))
        .route("/api/v1/storage-mounts/{id}/verify", post(verify_mount))
        .route("/api/v1/storage-mounts", get(list_mounts).post(create_mount))
        .route(
            "/api/v1/storage-mounts/{id}",
            get(get_mount).patch(update_mount).delete(delete_mount),
        )
}
