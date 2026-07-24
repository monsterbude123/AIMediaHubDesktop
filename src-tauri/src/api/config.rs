// ── 配置读写 API ──
// T2+T3: GET/PUT /api/v1/config/models + write_config_toml()
// 设计: define.md §4.2-4.3

use crate::models::common::ApiResponse;
use crate::utils::error::AppError;
use crate::AppState;
use axum::extract::State;
use axum::http::StatusCode;
use axum::Json;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

// ── 请求/响应类型 ──

/// GET 响应: models config
#[derive(Debug, Serialize)]
pub struct ModelsConfigResponse {
    pub root_path: String,
    pub max_concurrent_downloads: u32,
}

/// PUT 请求: models config 更新
#[derive(Debug, Deserialize)]
pub struct ModelsConfigUpdate {
    #[serde(default)]
    pub root_path: Option<String>,
    #[serde(default)]
    pub max_concurrent_downloads: Option<u32>,
}

/// PUT 响应
#[derive(Debug, Serialize)]
pub struct ModelsConfigUpdateResponse {
    pub root_path: String,
    pub max_concurrent_downloads: u32,
    pub config_file: String,
}

// ── Handlers ──

/// GET /api/v1/config/models
/// 返回当前生效的 models 配置
pub async fn get_models_config(
    State(state): State<AppState>,
) -> ApiResponse<ModelsConfigResponse> {
    let models = &state.config.models;
    ApiResponse::ok(ModelsConfigResponse {
        root_path: models.root_path.to_string_lossy().to_string(),
        max_concurrent_downloads: models.max_concurrent_downloads,
    })
}

/// PUT /api/v1/config/models
/// 更新 models 配置，写入 config.toml 的 [models] section
/// 返回 200 成功，409 路径不可写
pub async fn put_models_config(
    State(state): State<AppState>,
    Json(body): Json<ModelsConfigUpdate>,
) -> Result<ApiResponse<ModelsConfigUpdateResponse>, AppError> {
    let models = &state.config.models;

    // 合并更新值: 不传的字段保持当前值
    let new_root_path = body
        .root_path
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| models.root_path.to_string_lossy().to_string());
    let new_max_concurrent = body
        .max_concurrent_downloads
        .unwrap_or(models.max_concurrent_downloads);

    // 路径可写性检查
    let root = PathBuf::from(&new_root_path);
    if let Some(parent) = root.parent() {
        if !parent.exists() {
            if let Err(e) = std::fs::create_dir_all(parent) {
                return Err(AppError::Error {
                    code: 40901,
                    message: format!("无法创建目录 '{}': {}", parent.display(), e),
                    status: StatusCode::CONFLICT,
                });
            }
        }
    }

    // 写入 config.toml (与 figment 读取同一路径)
    let config_path = PathBuf::from("config.toml");
    write_config_toml(&config_path, &new_root_path, new_max_concurrent).map_err(|e| {
        AppError::Error {
            code: 40902,
            message: format!("写入 config.toml 失败: {}", e),
            status: StatusCode::CONFLICT,
        }
    })?;

    tracing::info!(
        "models config updated: root_path='{}', max_concurrent_downloads={}, written to '{}'",
        new_root_path,
        new_max_concurrent,
        config_path.display()
    );
    Ok(ApiResponse::ok(ModelsConfigUpdateResponse {
        root_path: new_root_path,
        max_concurrent_downloads: new_max_concurrent,
        config_file: config_path.to_string_lossy().to_string(),
    }))
}

// ── 持久化 ──

/// 原子写入 config.toml 的 [models] section
///
/// 策略: 读取现有内容 → 保留已有 section → 替换 [models] → 写临时文件 → rename
fn write_config_toml(config_path: &PathBuf, root_path: &str, max_concurrent: u32) -> Result<(), String> {
    // 1. 读取现有 config.toml（可能不存在）
    let existing_content = std::fs::read_to_string(config_path).unwrap_or_default();

    // 2. 解析现有 TOML，保留非 [models] 的所有内容
    // 使用简单的 section 重组: 找到 [models] section → 替换，否则追加
    let new_models_section = format!(
        "[models]\nroot_path = \"{}\"\nmax_concurrent_downloads = {}\n",
        root_path.replace('\\', "/"),
        max_concurrent
    );

    let new_content = if existing_content.is_empty() {
        new_models_section
    } else {
        merge_toml_section(&existing_content, &new_models_section)
    };

    // 3. 写临时文件 + rename（原子操作，同盘 rename 瞬间完成）
    let tmp_path = config_path.with_extension("toml.tmp");
    std::fs::write(&tmp_path, &new_content).map_err(|e| format!("写临时文件失败: {}", e))?;
    std::fs::rename(&tmp_path, config_path).map_err(|e| {
        // 清理临时文件
        let _ = std::fs::remove_file(&tmp_path);
        format!("rename 失败: {}", e)
    })?;

    Ok(())
}

/// 在已有 TOML 内容中替换 [models] section，保留其他 section
fn merge_toml_section(existing: &str, new_models: &str) -> String {
    let lines: Vec<&str> = existing.lines().collect();
    let mut result = String::with_capacity(existing.len() + new_models.len());
    let mut in_models_section = false;
    let mut skip_trailing_empty = true;
    let mut models_appended = false;

    for i in 0..lines.len() {
        let line = lines[i];
        let trimmed = line.trim();

        // 检测进入 [models] section
        if trimmed == "[models]" {
            in_models_section = true;
            // 如果前面没有空行，添加一个
            if !result.ends_with('\n') {
                result.push('\n');
            }
            // 追加新的 [models] section
            result.push_str(new_models);
            models_appended = true;
            skip_trailing_empty = true;
            continue;
        }

        // 检测进入下一个 section（退出 models section）
        if in_models_section && trimmed.starts_with('[') {
            in_models_section = false;
            // 继续处理当前行
        }

        // 跳过 models section 内的所有行
        if in_models_section {
            continue;
        }

        // 处理尾部空白
        if line.is_empty() {
            if skip_trailing_empty {
                continue;
            } else {
                result.push('\n');
                skip_trailing_empty = true;
            }
        } else {
            result.push_str(line);
            result.push('\n');
            skip_trailing_empty = false;
        }
    }

    // 如果没有找到 [models] section，追加到末尾
    if !models_appended {
        if !result.ends_with('\n') {
            result.push('\n');
        }
        result.push('\n');
        result.push_str(new_models);
    }

    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    /// 契约: write_config_toml 新建 config.toml 正确写入 [models] section
    #[test]
    fn test_write_config_toml_create_new() {
        let dir = TempDir::new().unwrap();
        let config_path = dir.path().join("config.toml");

        write_config_toml(&config_path, "D:/AIGC/models", 5).unwrap();

        let content = std::fs::read_to_string(&config_path).unwrap();
        assert!(content.contains("[models]"));
        assert!(content.contains("root_path = \"D:/AIGC/models\""));
        assert!(content.contains("max_concurrent_downloads = 5"));
    }

    /// 契约: write_config_toml 覆写已存在的 [models] section，保留其他 section
    #[test]
    fn test_write_config_toml_update_existing() {
        let dir = TempDir::new().unwrap();
        let config_path = dir.path().join("config.toml");

        // 先创建包含多个 section 的 config
        std::fs::write(
            &config_path,
            "[server]\nhost = \"0.0.0.0\"\nport = 18080\n\n[models]\nroot_path = \"old/path\"\nmax_concurrent_downloads = 2\n\n[logging]\nlevel = \"info\"\n",
        )
        .unwrap();

        // 更新 [models]
        write_config_toml(&config_path, "/new/models/path", 10).unwrap();

        let content = std::fs::read_to_string(&config_path).unwrap();
        assert!(content.contains("[server]"), "server section 应被保留");
        assert!(content.contains("host = \"0.0.0.0\""), "server host 应保留");
        assert!(content.contains("[models]"), "models section 应存在");
        assert!(content.contains("root_path = \"/new/models/path\""), "路径应更新");
        assert!(content.contains("max_concurrent_downloads = 10"), "并发数应更新");
        assert!(content.contains("[logging]"), "logging section 应保留");
        assert!(content.contains("level = \"info\""), "logging level 应保留");
        // 旧值不应存在
        assert!(!content.contains("old/path"));
    }

    /// 契约: root_path 中的反斜杠自动转正斜杠
    #[test]
    fn test_write_config_toml_backslash_normalization() {
        let dir = TempDir::new().unwrap();
        let config_path = dir.path().join("config.toml");

        write_config_toml(&config_path, "D:\\AIGC\\models", 3).unwrap();

        let content = std::fs::read_to_string(&config_path).unwrap();
        assert!(content.contains("root_path = \"D:/AIGC/models\""));
        assert!(!content.contains("D:\\\\AIGC\\\\models"));
    }
}

/// API 集成测试（异步: 通过 build_router 测试完整请求-响应流）
#[cfg(test)]
mod api_tests {
    use super::*;
    use crate::api::build_router;
    use crate::config::AppConfig;
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use axum::Router;
    use sqlx::SqlitePool;
    use tower::ServiceExt;

    async fn test_app() -> Router {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();

        let config = AppConfig::default();
        let (scan_event_tx, _) = tokio::sync::broadcast::channel(256);
        let (task_service, scheduler, sse_broadcaster) =
            crate::make_task_queue_components(pool.clone());
        let state = AppState::new(
            pool.clone(),
            config,
            std::sync::Arc::new(tokio::sync::RwLock::new(
                crate::services::plugin_registry::PluginRegistry::new(pool),
            )),
            scan_event_tx,
            crate::services::logs::create_shared_buffer(),
            crate::services::logs::create_shared_broadcaster(),
            task_service,
            scheduler,
            sse_broadcaster,
        );

        build_router(state)
    }

    /// 契约: GET /api/v1/config/models 返回默认 models 配置
    #[tokio::test]
    async fn test_get_models_config_default() {
        let app = test_app().await;

        let response = app
            .oneshot(
                Request::builder()
                    .uri("/api/v1/config/models")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK);

        let body = axum::body::to_bytes(response.into_body(), 1024 * 1024)
            .await
            .unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();

        assert_eq!(json["success"], true);
        assert!(json["data"]["root_path"].is_string());
        assert!(json["data"]["max_concurrent_downloads"].is_number());
        // 默认值验证: max_concurrent_downloads = 2
        assert_eq!(json["data"]["max_concurrent_downloads"], 2);
        // 默认值验证: root_path 以 AIGCMediaDesktop/models 或 data/models 结尾
        let root = json["data"]["root_path"].as_str().unwrap();
        assert!(
            root.ends_with("AIGCMediaDesktop\\models")
                || root.ends_with("AIGCMediaDesktop/models")
                || root.ends_with("data\\models")
                || root.ends_with("data/models"),
            "GET root_path 应以预期路径结尾，实际: {}",
            root
        );
    }
}
