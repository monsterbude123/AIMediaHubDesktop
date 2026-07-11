use crate::utils::error::AppError;
use axum::http::StatusCode;
use semver::VersionReq;
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use std::collections::{HashMap, HashSet};
use std::path::Path;
use tokio::sync::broadcast;

// ── 插件数据模型 ──

/// 数据库行（直接映射 plugin_registry 表）
#[derive(Debug, Clone, sqlx::FromRow, Serialize, Deserialize)]
pub struct PluginRow {
    pub id: String,
    pub name: String,
    pub version: String,
    pub enabled: bool,
    pub manifest_json: String,
    pub data_dir: Option<String>,
    pub installed_at: String,
    pub updated_at: String,
}

/// API 响应 — 插件列表项
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginInfo {
    pub id: String,
    pub name: String,
    pub version: String,
    pub enabled: bool,
    pub status: PluginStatus,
    pub description: Option<String>,
    pub permissions: Vec<String>,
    pub tag_dimensions: Vec<PluginTagDimension>,
    pub ui_contributions: Option<serde_json::Value>,
    pub installed_at: String,
    pub updated_at: String,
}

/// API 响应 — 插件详情（含完整 manifest_json）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginDetail {
    #[serde(flatten)]
    pub info: PluginInfo,
    pub manifest_json: serde_json::Value,
    pub data_dir: Option<String>,
}

/// 插件状态
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum PluginStatus {
    Enabled,
    Disabled,
    Incompatible,
    Error,
}

/// 插件注册的标签维度
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginTagDimension {
    pub key: String,
    pub name: String,
    pub parent: Option<String>,
    pub preset_values: Vec<String>,
}

/// 带 tag_ids 的维度响应（用于 /dimensions 端点）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginDimensionResponse {
    pub key: String,
    pub name: String,
    pub parent: Option<String>,
    pub preset_values: Vec<String>,
    pub tag_ids: Vec<i64>,
}

/// 重新扫描结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RescanResult {
    pub scanned: u32,
    pub new: u32,
    pub updated: u32,
    pub unchanged: u32,
    pub failed: u32,
}

/// Toggle 请求体
#[derive(Debug, Deserialize)]
pub struct ToggleRequest {
    pub enabled: bool,
}

/// 广播事件类型
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "data")]
pub enum PluginEvent {
    #[serde(rename = "plugin:enabled")]
    Enabled { plugin_id: String },
    #[serde(rename = "plugin:disabled")]
    Disabled { plugin_id: String },
}

/// 当前平台版本
const CURRENT_PLATFORM_VERSION: &str = "3.0.0-alpha";

// ── PluginRegistry ──

pub struct PluginRegistry {
    pool: SqlitePool,
    plugins: HashMap<String, PluginInfo>,
    enabled_ids: HashSet<String>,
    broadcast_tx: broadcast::Sender<PluginEvent>,
}

impl PluginRegistry {
    /// 创建新的 PluginRegistry
    pub fn new(pool: SqlitePool) -> Self {
        let (tx, _) = broadcast::channel(256);
        Self {
            pool,
            plugins: HashMap::new(),
            enabled_ids: HashSet::new(),
            broadcast_tx: tx,
        }
    }

    /// 获取广播发送器（用于 SSE 桥接）
    pub fn broadcast_sender(&self) -> broadcast::Sender<PluginEvent> {
        self.broadcast_tx.clone()
    }

    /// 扫描插件目录
    pub async fn scan(&mut self, plugin_dir: &Path) -> Result<RescanResult, AppError> {
        let mut result = RescanResult {
            scanned: 0,
            new: 0,
            updated: 0,
            unchanged: 0,
            failed: 0,
        };

        // 确保目录存在
        if !plugin_dir.exists() {
            std::fs::create_dir_all(plugin_dir).map_err(|e| AppError::Critical {
                code: 100003,
                message: format!("Failed to create plugin directory: {}", e),
                source: anyhow::anyhow!(e),
            })?;
            return Ok(result);
        }

        let entries = std::fs::read_dir(plugin_dir).map_err(|e| AppError::Error {
            code: 501001,
            message: format!("Failed to read plugin directory: {}", e),
            status: StatusCode::INTERNAL_SERVER_ERROR,
        })?;

        for entry in entries {
            let entry = match entry {
                Ok(e) => e,
                Err(_) => {
                    result.failed += 1;
                    continue;
                }
            };

            let path = entry.path();
            if !path.is_dir() {
                continue;
            }

            let manifest_path = path.join("manifest.json");
            if !manifest_path.exists() {
                continue;
            }

            result.scanned += 1;

            match self.process_manifest(&manifest_path, &path).await {
                Ok(change) => match change {
                    ScanChange::New => result.new += 1,
                    ScanChange::Updated => result.updated += 1,
                    ScanChange::Unchanged => result.unchanged += 1,
                },
                Err(_) => result.failed += 1,
            }
        }

        // 刷新内存缓存
        self.refresh_cache().await?;

        Ok(result)
    }

    async fn process_manifest(&self, manifest_path: &Path, plugin_path: &Path) -> Result<ScanChange, AppError> {
        let content = std::fs::read_to_string(manifest_path).map_err(|e| AppError::Error {
            code: 501003,
            message: format!("Failed to read manifest: {}", e),
            status: StatusCode::BAD_REQUEST,
        })?;

        let manifest: serde_json::Value = serde_json::from_str(&content).map_err(|e| AppError::Error {
            code: 501003,
            message: format!("Manifest JSON parse error: {}", e),
            status: StatusCode::BAD_REQUEST,
        })?;

        let id = manifest["id"].as_str().ok_or_else(|| AppError::Error {
            code: 501003,
            message: "Manifest missing 'id' field".into(),
            status: StatusCode::BAD_REQUEST,
        })?;

        let name = manifest["name"].as_str().unwrap_or(id).to_string();
        let version = manifest["version"].as_str().unwrap_or("0.0.0").to_string();

        // platform_version 兼容性检查
        if let Some(pv) = manifest["platform_version"].as_str() {
            if let Ok(req) = VersionReq::parse(pv) {
                let current = semver::Version::parse(CURRENT_PLATFORM_VERSION.trim_start_matches('v'))
                    .unwrap_or_else(|_| semver::Version::new(3, 0, 0));
                if !req.matches(&current) {
                    // 平台版本不兼容 — 仍然记录但标记为 incompatible
                    let _ = self
                        .upsert_plugin_row(id, &name, &version, &content, plugin_path)
                        .await;
                    return Ok(ScanChange::New);
                }
            }
        }

        let change = self.upsert_plugin_row(id, &name, &version, &content, plugin_path).await?;

        Ok(change)
    }

    async fn upsert_plugin_row(
        &self,
        id: &str,
        name: &str,
        version: &str,
        manifest_json: &str,
        plugin_path: &Path,
    ) -> Result<ScanChange, AppError> {
        // 检查是否已存在
        let existing: Option<PluginRow> = sqlx::query_as(
            "SELECT id, name, version, enabled, manifest_json, data_dir, installed_at, updated_at FROM plugin_registry WHERE id = ?",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("DB query failed: {}", e),
            source: anyhow::anyhow!(e),
        })?;

        let data_dir = plugin_path.to_string_lossy().to_string();

        match existing {
            None => {
                sqlx::query(
                    "INSERT INTO plugin_registry (id, name, version, enabled, manifest_json, data_dir) VALUES (?, ?, ?, 0, ?, ?)",
                )
                .bind(id)
                .bind(name)
                .bind(version)
                .bind(manifest_json)
                .bind(&data_dir)
                .execute(&self.pool)
                .await
                .map_err(|e| AppError::Critical {
                    code: 100001,
                    message: format!("DB insert failed: {}", e),
                    source: anyhow::anyhow!(e),
                })?;
                Ok(ScanChange::New)
            }
            Some(row) => {
                if row.version != version {
                    sqlx::query(
                        "UPDATE plugin_registry SET name = ?, version = ?, manifest_json = ?, data_dir = ?, updated_at = datetime('now') WHERE id = ?",
                    )
                    .bind(name)
                    .bind(version)
                    .bind(manifest_json)
                    .bind(&data_dir)
                    .bind(id)
                    .execute(&self.pool)
                    .await
                    .map_err(|e| AppError::Critical {
                        code: 100001,
                        message: format!("DB update failed: {}", e),
                        source: anyhow::anyhow!(e),
                    })?;
                    Ok(ScanChange::Updated)
                } else {
                    Ok(ScanChange::Unchanged)
                }
            }
        }
    }

    async fn refresh_cache(&mut self) -> Result<(), AppError> {
        let rows: Vec<PluginRow> = sqlx::query_as(
            "SELECT id, name, version, enabled, manifest_json, data_dir, installed_at, updated_at FROM plugin_registry",
        )
        .fetch_all(&self.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("DB query failed: {}", e),
            source: anyhow::anyhow!(e),
        })?;

        self.plugins.clear();
        self.enabled_ids.clear();

        for row in rows {
            let info = row_to_plugin_info(&row);
            if info.enabled && info.status == PluginStatus::Enabled {
                self.enabled_ids.insert(info.id.clone());
            }
            self.plugins.insert(info.id.clone(), info);
        }

        Ok(())
    }

    /// 启用插件
    pub async fn enable(&mut self, id: &str) -> Result<PluginInfo, AppError> {
        let plugin = self.get_plugin_row(id).await?;

        if plugin.enabled {
            return Err(AppError::Error {
                code: 501006,
                message: format!("Plugin already enabled: {}", id),
                status: StatusCode::CONFLICT,
            });
        }

        // 检查 platform_version 兼容性
        let manifest: serde_json::Value =
            serde_json::from_str(&plugin.manifest_json).unwrap_or_default();
        if let Some(pv) = manifest["platform_version"].as_str() {
            if let Ok(req) = VersionReq::parse(pv) {
                let current = semver::Version::parse(CURRENT_PLATFORM_VERSION.trim_start_matches('v'))
                    .unwrap_or_else(|_| semver::Version::new(3, 0, 0));
                if !req.matches(&current) {
                    return Err(AppError::Error {
                        code: 501005,
                        message: format!(
                            "Platform version incompatible: requires {}, current {}",
                            pv, CURRENT_PLATFORM_VERSION
                        ),
                        status: StatusCode::BAD_REQUEST,
                    });
                }
            }
        }

        // 更新 DB
        sqlx::query("UPDATE plugin_registry SET enabled = 1, updated_at = datetime('now') WHERE id = ?")
            .bind(id)
            .execute(&self.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("DB update failed: {}", e),
                source: anyhow::anyhow!(e),
            })?;

        // 创建标签维度和预置值
        self.create_tag_dimensions(id, &manifest).await?;

        // 刷新缓存
        self.refresh_cache().await?;

        // 广播事件
        let _ = self.broadcast_tx.send(PluginEvent::Enabled {
            plugin_id: id.to_string(),
        });

        self.plugins
            .get(id)
            .cloned()
            .ok_or_else(|| AppError::Error {
                code: 501001,
                message: format!("Plugin not found: {}", id),
                status: StatusCode::NOT_FOUND,
            })
    }

    /// 禁用插件
    pub async fn disable(&mut self, id: &str) -> Result<PluginInfo, AppError> {
        let plugin = self.get_plugin_row(id).await?;

        if !plugin.enabled {
            return Err(AppError::Error {
                code: 501006,
                message: format!("Plugin already disabled: {}", id),
                status: StatusCode::CONFLICT,
            });
        }

        sqlx::query("UPDATE plugin_registry SET enabled = 0, updated_at = datetime('now') WHERE id = ?")
            .bind(id)
            .execute(&self.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("DB update failed: {}", e),
                source: anyhow::anyhow!(e),
            })?;

        // 刷新缓存
        self.refresh_cache().await?;

        // 广播事件
        let _ = self.broadcast_tx.send(PluginEvent::Disabled {
            plugin_id: id.to_string(),
        });

        self.plugins
            .get(id)
            .cloned()
            .ok_or_else(|| AppError::Error {
                code: 501001,
                message: format!("Plugin not found: {}", id),
                status: StatusCode::NOT_FOUND,
            })
    }

    /// 重新扫描
    pub async fn rescan(&mut self, plugin_dir: &Path) -> Result<RescanResult, AppError> {
        self.scan(plugin_dir).await
    }

    /// 列出插件（支持分页、过滤、搜索）
    pub fn list(
        &self,
        page: u32,
        page_size: u32,
        status_filter: Option<&str>,
        search: Option<&str>,
    ) -> (Vec<PluginInfo>, u64) {
        let mut filtered: Vec<&PluginInfo> = self.plugins.values().collect();

        // 状态过滤
        if let Some(s) = status_filter {
            filtered.retain(|p| match s {
                "enabled" => p.status == PluginStatus::Enabled,
                "disabled" => p.status == PluginStatus::Disabled,
                "incompatible" => p.status == PluginStatus::Incompatible,
                "error" => p.status == PluginStatus::Error,
                _ => true,
            });
        }

        // 模糊搜索
        if let Some(q) = search {
            let q = q.to_lowercase();
            filtered.retain(|p| {
                p.id.to_lowercase().contains(&q) || p.name.to_lowercase().contains(&q)
            });
        }

        // 排序（按 installed_at 降序）
        filtered.sort_by(|a, b| b.installed_at.cmp(&a.installed_at));

        let total = filtered.len() as u64;

        // 分页
        let start = ((page.saturating_sub(1)) * page_size) as usize;
        let end = (start + page_size as usize).min(filtered.len());
        let page_data: Vec<PluginInfo> = if start < filtered.len() {
            filtered[start..end].iter().map(|p| (*p).clone()).collect()
        } else {
            vec![]
        };

        (page_data, total)
    }

    /// 获取单个插件详情（同步，从内存缓存）
    ///
    /// 注意：此方法从内存缓存返回，manifest_json 从 PluginInfo 派生。
    /// 如需完整的 manifest_json（从 DB 读取），请使用 `get_detail()`。
    pub fn get(&self, id: &str) -> Result<PluginDetail, AppError> {
        self.plugins
            .get(id)
            .map(|info| PluginDetail {
                info: info.clone(),
                // manifest_json 不可为 null — 从 info 的 tag_dimensions + permissions + description
                // 重建基本结构。完整 manifest_json 请使用 get_detail()。
                manifest_json: {
                    let mut m = serde_json::json!({
                        "id": info.id,
                        "name": info.name,
                        "version": info.version,
                        "permissions": info.permissions,
                        "tag_dimensions": info.tag_dimensions,
                    });
                    if let Some(ref desc) = info.description {
                        m["description"] = serde_json::Value::String(desc.clone());
                    }
                    if let Some(ref ui) = info.ui_contributions {
                        m["ui_contributions"] = ui.clone();
                    }
                    m
                },
                data_dir: None,
            })
            .ok_or_else(|| AppError::Error {
                code: 501001,
                message: format!("Plugin not found: {}", id),
                status: StatusCode::NOT_FOUND,
            })
    }

    /// 获取插件详情（从 DB，含 manifest_json）
    pub async fn get_detail(&self, id: &str) -> Result<PluginDetail, AppError> {
        let row = self.get_plugin_row(id).await?;
        let info = row_to_plugin_info(&row);
        let manifest_json: serde_json::Value =
            serde_json::from_str(&row.manifest_json).unwrap_or_default();

        Ok(PluginDetail {
            info,
            manifest_json,
            data_dir: row.data_dir,
        })
    }

    /// 获取插件标签维度（从 DB）
    pub async fn get_dimensions(&self, id: &str) -> Result<Vec<PluginDimensionResponse>, AppError> {
        // 确认插件存在
        self.get_plugin_row(id).await?;

        // 查询 tag_categories（scope=app, app_id=plugin_id）
        let categories: Vec<(String, String, Option<String>)> = sqlx::query_as(
            "SELECT key, name, parent_key FROM tag_categories WHERE scope = 'app' AND app_id = ?",
        )
        .bind(id)
        .fetch_all(&self.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("DB query failed: {}", e),
            source: anyhow::anyhow!(e),
        })?;

        let mut dimensions = Vec::new();
        for (key, name, parent_key) in categories {
            // 查询 preset_values (tags with scope=app)
            let tags: Vec<(i64, String)> = sqlx::query_as(
                "SELECT id, name FROM tags WHERE category_key = ? AND scope = 'app'",
            )
            .bind(&key)
            .fetch_all(&self.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("DB query failed: {}", e),
                source: anyhow::anyhow!(e),
            })?;

            let tag_ids: Vec<i64> = tags.iter().map(|(id, _)| *id).collect();
            let preset_values: Vec<String> = tags.into_iter().map(|(_, name)| name).collect();

            dimensions.push(PluginDimensionResponse {
                key,
                name,
                parent: parent_key,
                preset_values,
                tag_ids,
            });
        }

        Ok(dimensions)
    }

    // ── 私有辅助方法 ──

    async fn get_plugin_row(&self, id: &str) -> Result<PluginRow, AppError> {
        sqlx::query_as(
            "SELECT id, name, version, enabled, manifest_json, data_dir, installed_at, updated_at FROM plugin_registry WHERE id = ?",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("DB query failed: {}", e),
            source: anyhow::anyhow!(e),
        })?
        .ok_or_else(|| AppError::Error {
            code: 501001,
            message: format!("Plugin not found: {}", id),
            status: StatusCode::NOT_FOUND,
        })
    }

    async fn create_tag_dimensions(
        &self,
        plugin_id: &str,
        manifest: &serde_json::Value,
    ) -> Result<(), AppError> {
        let tag_dimensions = match manifest["tag_dimensions"].as_array() {
            Some(arr) => arr,
            None => return Ok(()),
        };

        for dim in tag_dimensions {
            let key = dim["key"].as_str().unwrap_or("");
            let name = dim["name"].as_str().unwrap_or(key);
            let parent = dim["parent"].as_str();

            if key.is_empty() {
                continue;
            }

            // INSERT OR IGNORE tag_categories
            sqlx::query(
                "INSERT OR IGNORE INTO tag_categories (key, name, parent_key, scope, app_id) VALUES (?, ?, ?, 'app', ?)",
            )
            .bind(key)
            .bind(name)
            .bind(parent)
            .bind(plugin_id)
            .execute(&self.pool)
            .await
            .map_err(|e| AppError::Critical {
                code: 100001,
                message: format!("DB insert tag_category failed: {}", e),
                source: anyhow::anyhow!(e),
            })?;

            // INSERT OR IGNORE preset_values
            if let Some(values) = dim["preset_values"].as_array() {
                for v in values {
                    if let Some(val) = v.as_str() {
                        sqlx::query(
                            "INSERT OR IGNORE INTO tags (category_key, name, scope) VALUES (?, ?, 'app')",
                        )
                        .bind(key)
                        .bind(val)
                        .execute(&self.pool)
                        .await
                        .map_err(|e| AppError::Critical {
                            code: 100001,
                            message: format!("DB insert tag failed: {}", e),
                            source: anyhow::anyhow!(e),
                        })?;
                    }
                }
            }
        }

        Ok(())
    }
}

// ── 辅助函数 ──

enum ScanChange {
    New,
    Updated,
    Unchanged,
}

fn row_to_plugin_info(row: &PluginRow) -> PluginInfo {
    let manifest: serde_json::Value = serde_json::from_str(&row.manifest_json).unwrap_or_default();

    let description = manifest["description"].as_str().map(|s| s.to_string());

    let permissions: Vec<String> = manifest["permissions"]
        .as_array()
        .map(|arr| arr.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect())
        .unwrap_or_default();

    let tag_dimensions: Vec<PluginTagDimension> = manifest["tag_dimensions"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .map(|dim| PluginTagDimension {
                    key: dim["key"].as_str().unwrap_or("").to_string(),
                    name: dim["name"].as_str().unwrap_or("").to_string(),
                    parent: dim["parent"].as_str().map(|s| s.to_string()),
                    preset_values: dim["preset_values"]
                        .as_array()
                        .map(|v| v.iter().filter_map(|s| s.as_str().map(|s| s.to_string())).collect())
                        .unwrap_or_default(),
                })
                .collect()
        })
        .unwrap_or_default();

    let ui_contributions = manifest.get("ui_contributions").cloned();

    // 判断状态
    let status = if row.enabled {
        // 检查 platform_version 兼容性
        if let Some(pv) = manifest["platform_version"].as_str() {
            if let Ok(req) = VersionReq::parse(pv) {
                let current =
                    semver::Version::parse(CURRENT_PLATFORM_VERSION.trim_start_matches('v'))
                        .unwrap_or_else(|_| semver::Version::new(3, 0, 0));
                if !req.matches(&current) {
                    PluginStatus::Incompatible
                } else {
                    PluginStatus::Enabled
                }
            } else {
                PluginStatus::Enabled
            }
        } else {
            PluginStatus::Enabled
        }
    } else {
        // 检查是否不兼容
        if let Some(pv) = manifest["platform_version"].as_str() {
            if let Ok(req) = VersionReq::parse(pv) {
                let current =
                    semver::Version::parse(CURRENT_PLATFORM_VERSION.trim_start_matches('v'))
                        .unwrap_or_else(|_| semver::Version::new(3, 0, 0));
                if !req.matches(&current) {
                    PluginStatus::Incompatible
                } else {
                    PluginStatus::Disabled
                }
            } else {
                PluginStatus::Disabled
            }
        } else {
            PluginStatus::Disabled
        }
    };

    PluginInfo {
        id: row.id.clone(),
        name: row.name.clone(),
        version: row.version.clone(),
        enabled: row.enabled,
        status,
        description,
        permissions,
        tag_dimensions,
        ui_contributions,
        installed_at: row.installed_at.clone(),
        updated_at: row.updated_at.clone(),
    }
}
