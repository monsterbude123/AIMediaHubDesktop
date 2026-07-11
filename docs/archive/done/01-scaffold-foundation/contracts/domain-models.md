# Domain Models: 01-scaffold-foundation

> **变更编号**: 01  
> **阶段**: contract  
> **日期**: 2026-07-06  
> **权威来源**: [schema.sql](../../../../contracts/schema.sql) · [manifest-schema.json](../../../../contracts/manifest-schema.json) · [ARCHITECTURE.md](../../../../ARCHITECTURE.md)  
> **对应 spec**: [spec.md](../specs/spec.md) §3 BDD 场景 · §4 Invariants · §8 错误码定义

---

## 1. 模型总览

```
01-scaffold-foundation 领域模型（Rust 后端）

    ┌──────────────────────┐
    │  AppConfig           │  ← figment 四层配置（default → config.toml → env → cli）
    │  - server_host/port  │
    │  - db_path           │
    │  - log_level         │
    └──────────────────────┘

    ┌──────────────────────┐     ┌──────────────────────────────────────────────┐
    │  AppState            │     │  AppError 枚举 (thiserror)                     │
    │  - pool: SqlitePool  │────→│  ├─ Critical: 系统级故障 (500)                 │
    │  - config: AppConfig │     │  ├─ Error: 业务错误 (400/403/404/409)          │
    │  - plugin_registry   │     │  ├─ Warning: 可恢复 (200 + warning)            │
    └──────────────────────┘     │  └─ Info: 调试 (仅日志)                        │
                                 └──────────────────────────────────────────────┘

    ┌──────────────────────────────────────────────────────────────────┐
    │  ApiResponse<T> — 统一响应包装                                    │
    │  { success, data, error?, request_id, page?, page_size?, total? } │
    └──────────────────────────────────────────────────────────────────┘

    ┌──────────────────────────────────────────────────────┐
    │  Plugin — 插件注册表模型 (映射 plugin_registry 表)    │
    │  ├─ PluginInfo (API 响应)                             │
    │  ├─ PluginStatus (enabled/disabled/incompatible)       │
    │  └─ PluginTagDimension (manifest.tag_dimensions)       │
    └──────────────────────────────────────────────────────┘

    ┌──────────────────┐
    │  HealthCheck     │
    │  Response        │
    └──────────────────┘
```

---

## 2. AppError — 统一错误枚举

### 2.1 四级分类

| 级别 | 枚举变体 | HTTP 状态码 | 使用场景 |
|------|----------|-------------|----------|
| `Critical` | `AppError::Critical { code, message, source }` | 500 | 数据库连接断开、文件系统不可写、配置加载失败 |
| `Error` | `AppError::Error { code, message, status }` | 400/403/404/409 | 资源不存在、权限不足、参数校验失败、重复操作 |
| `Warning` | `AppError::Warning { code, message }` | 200（附带 warning 字段） | 可恢复警告（重试建议、降级） |
| `Info` | `AppError::Info { code, message }` | 不暴露给客户端（仅日志） | 调试信息 |

### 2.2 Rust 类型定义

```rust
use axum::response::{IntoResponse, Response};
use axum::http::StatusCode;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum AppError {
    // === Critical (500) ===
    #[error("[{code}] {message}")]
    Critical {
        code: u32,
        message: String,
        #[source]
        source: anyhow::Error,
    },

    // === Error (400/403/404/409) ===
    #[error("[{code}] {message}")]
    Error {
        code: u32,
        message: String,
        status: StatusCode,
    },

    // === Warning (200 + warning field) ===
    #[error("[{code}] {message}")]
    Warning {
        code: u32,
        message: String,
    },

    // === Info (仅日志，不返回) ===
    #[error("[{code}] {message}")]
    Info {
        code: u32,
        message: String,
    },
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        match &self {
            AppError::Critical { code, message, .. } => {
                let body = serde_json::json!({
                    "success": false,
                    "error": {
                        "code": code,
                        "severity": "critical",
                        "message": message,
                    },
                    "request_id": uuid::Uuid::new_v4().to_string(),
                });
                (StatusCode::INTERNAL_SERVER_ERROR, axum::Json(body)).into_response()
            }
            AppError::Error { code, message, status } => {
                let body = serde_json::json!({
                    "success": false,
                    "error": {
                        "code": code,
                        "severity": "error",
                        "message": message,
                    },
                    "request_id": uuid::Uuid::new_v4().to_string(),
                });
                (*status, axum::Json(body)).into_response()
            }
            AppError::Warning { code, message } => {
                let body = serde_json::json!({
                    "success": true,
                    "data": null,
                    "warning": {
                        "code": code,
                        "message": message,
                    },
                    "request_id": uuid::Uuid::new_v4().to_string(),
                });
                (StatusCode::OK, axum::Json(body)).into_response()
            }
            AppError::Info { .. } => {
                // Info 级别不暴露给客户端
                let body = serde_json::json!({
                    "success": false,
                    "error": {
                        "code": 0,
                        "severity": "error",
                        "message": "Internal server error",
                    },
                    "request_id": uuid::Uuid::new_v4().to_string(),
                });
                (StatusCode::INTERNAL_SERVER_ERROR, axum::Json(body)).into_response()
            }
        }
    }
}
```

### 2.3 01 涉及的错误码

| 错误码 | 级别 | HTTP | 场景 | 所属模块 |
|--------|------|------|------|----------|
| 100001 | Error | 500 | 数据库连接失败 | db/pool.rs |
| 100002 | Error | 500 | Migration 执行失败 | db/pool.rs |
| 100003 | Critical | 500 | 配置文件加载失败 | config.rs |
| 501001 | Error | 404 | 插件目录不存在或无 manifest | services/plugin_registry.rs |
| 501002 | Error | 403 | 插件未启用 | services/plugin_registry.rs |
| 501003 | Error | 400 | manifest JSON Schema 校验失败 | services/plugin_registry.rs |
| 501004 | Error | 403 | 插件权限不足 | middleware (预留) |
| 501005 | Error | 400 | platform_version 不兼容 | services/plugin_registry.rs |
| 501006 | Error | 409 | 重复启用/禁用 | services/plugin_registry.rs |

---

## 3. ApiResponse\<T\> — 统一响应包装

### 3.1 Rust 类型定义

```rust
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize)]
pub struct ApiResponse<T: Serialize> {
    pub success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<T>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<ApiErrorDetail>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub warning: Option<ApiWarningDetail>,
    pub request_id: String,
    // 分页字段
    #[serde(skip_serializing_if = "Option::is_none")]
    pub page: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub page_size: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total: Option<u64>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ApiErrorDetail {
    pub code: u32,
    pub severity: String,    // "critical" | "error"
    pub message: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ApiWarningDetail {
    pub code: u32,
    pub message: String,
}

impl<T: Serialize> ApiResponse<T> {
    /// 成功响应（无分页）
    pub fn ok(data: T) -> Self {
        Self {
            success: true,
            data: Some(data),
            error: None,
            warning: None,
            request_id: Uuid::new_v4().to_string(),
            page: None,
            page_size: None,
            total: None,
        }
    }

    /// 成功响应（带分页）
    pub fn ok_paginated(data: T, page: u32, page_size: u32, total: u64) -> Self {
        Self {
            success: true,
            data: Some(data),
            error: None,
            warning: None,
            request_id: Uuid::new_v4().to_string(),
            page: Some(page),
            page_size: Some(page_size),
            total: Some(total),
        }
    }
}
```

### 3.2 前端类型对齐

```typescript
// src/shared/types/common.ts — 与 Rust ApiResponse<T> 1:1 对齐
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiErrorDetail;
  warning?: ApiWarningDetail;
  request_id: string;
  page?: number;
  page_size?: number;
  total?: number;
}

export interface ApiErrorDetail {
  code: number;
  severity: 'critical' | 'error';
  message: string;
}

export interface ApiWarningDetail {
  code: number;
  message: string;
}
```

---

## 4. Pagination — 分页模型

### 4.1 Rust 类型定义

```rust
#[derive(Debug, Deserialize)]
pub struct Pagination {
    #[serde(default = "default_page")]
    pub page: u32,
    #[serde(default = "default_page_size")]
    pub page_size: u32,
}

fn default_page() -> u32 { 1 }
fn default_page_size() -> u32 { 20 }
```

### 4.2 Axum 提取器

```rust
use axum::extract::Query;

// 在 handler 中:
async fn list_plugins(
    Query(pagination): Query<Pagination>,
) -> ApiResponse<Vec<PluginInfo>> {
    // page = pagination.page, page_size = pagination.page_size
    // ...
}
```

---

## 5. Plugin — 插件模型

### 5.1 与 plugin_registry 表映射

| Rust 字段 | SQL 列 | 类型 | 说明 |
|-----------|--------|------|------|
| `id` | `id` | `String` (TEXT PK) | 插件唯一标识，kebab-case |
| `name` | `name` | `String` | 人类可读名称 |
| `version` | `version` | `String` | 语义化版本 "1.0.0" |
| `enabled` | `enabled` | `bool` | 是否启用 (SQLite INTEGER 0/1) |
| `manifest_json` | `manifest_json` | `serde_json::Value` | 完整 manifest.json |
| `data_dir` | `data_dir` | `Option<String>` | 插件数据目录路径 |
| `installed_at` | `installed_at` | `String` (ISO 8601) | 安装时间 |
| `updated_at` | `updated_at` | `String` (ISO 8601) | 更新时间 |

### 5.2 Rust 类型定义

```rust
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

/// 数据库行（直接映射 plugin_registry 表）
#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct PluginRow {
    pub id: String,
    pub name: String,
    pub version: String,
    pub enabled: bool,          // SQLx: INTEGER → bool
    pub manifest_json: String,  // JSON 字符串
    pub data_dir: Option<String>,
    pub installed_at: String,
    pub updated_at: String,
}

/// API 响应 — 插件列表项（不返回完整 manifest_json）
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
///
/// **契约约束**: manifest_json 必须从 plugin_registry 表的 manifest_json 列读取
/// 并解析为完整的 serde_json::Value，**不可为 null**。
/// 如果数据库中 manifest_json 列为 NULL 或空字符串，
/// PluginRegistry::get() 应返回 AppError::Error(501001)。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginDetail {
    #[serde(flatten)]
    pub info: PluginInfo,
    /// 完整的 manifest.json 内容，不可为 null
    pub manifest_json: serde_json::Value,
    pub data_dir: Option<String>,
}

/// 插件状态
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum PluginStatus {
    Enabled,        // 已启用
    Disabled,       // 已禁用
    Incompatible,   // platform_version 不兼容
    Error,          // manifest 解析失败
}
```

### 5.3 PluginTagDimension

```rust
/// 插件注册的标签维度（从 manifest.tag_dimensions 解析）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginTagDimension {
    pub key: String,                       // 维度标识，snake_case
    pub name: String,                      // 维度显示名称
    pub parent: Option<String>,            // 父维度 key（null = 根维度）
    pub preset_values: Vec<String>,        // 预置标签值
}
```

### 5.4 前端类型对齐

```typescript
// src/shared/types/plugin.ts — 与 Rust PluginInfo/PluginDetail 1:1 对齐
export interface PluginInfo {
  id: string;
  name: string;
  version: string;
  enabled: boolean;
  status: 'enabled' | 'disabled' | 'incompatible' | 'error';
  description?: string;
  permissions: string[];
  tag_dimensions: PluginTagDimension[];
  ui_contributions?: {
    sidebar_menu?: { label: string; icon: string; order: number };
    routes?: string[];
  };
  installed_at: string;
  updated_at: string;
}

export interface PluginDetail extends PluginInfo {
  manifest_json: Record<string, unknown>;
  data_dir?: string;
}

export interface PluginTagDimension {
  key: string;
  name: string;
  parent: string | null;
  preset_values: string[];
}

export type PluginPermission =
  | 'assets:read'
  | 'assets:write'
  | 'tasks:create'
  | 'tasks:read'
  | 'tasks:cancel'
  | 'tags:read'
  | 'tags:write'
  | 'config:read'
  | 'config:write';
```

---

## 6. HealthCheckResponse

### 6.1 Rust 类型定义

```rust
#[derive(Debug, Serialize, Deserialize)]
pub struct HealthCheckResponse {
    pub status: String,          // "ok" | "degraded"
    pub version: String,         // "3.0.0-alpha"
    pub db_connected: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub uptime_seconds: Option<u64>,
}
```

### 6.2 前端类型对齐

```typescript
export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  version: string;
  db_connected: boolean;
  uptime_seconds?: number;
}
```

---

## 7. AppState — 应用全局状态

```rust
use sqlx::SqlitePool;

/// Axum 全局状态，通过 axum::extract::State 注入 handler
#[derive(Clone)]
pub struct AppState {
    pub pool: SqlitePool,
    pub config: AppConfig,
    pub plugin_registry: std::sync::Arc<tokio::sync::RwLock<PluginRegistry>>,
}
```

> **约束**: `AppState` 不包含任何 Mutex 锁 — 数据库操作由 SQLx 连接池管理并发，PluginRegistry 使用 `tokio::sync::RwLock` 保护。

---

## 8. AppConfig — 应用配置模型

```rust
use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
pub struct AppConfig {
    pub server: ServerConfig,
    pub database: DatabaseConfig,
    pub logging: LoggingConfig,
    pub plugins: PluginConfig,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ServerConfig {
    #[serde(default = "default_host")]
    pub host: String,              // 默认 "127.0.0.1"
    #[serde(default = "default_port")]
    pub port: u16,                 // 默认 18080
}

#[derive(Debug, Clone, Deserialize)]
pub struct DatabaseConfig {
    #[serde(default = "default_db_path")]
    pub path: String,              // 默认 "app_data.db"
    #[serde(default = "default_wal")]
    pub wal_mode: bool,            // 默认 true
}

#[derive(Debug, Clone, Deserialize)]
pub struct LoggingConfig {
    #[serde(default = "default_log_level")]
    pub level: String,             // 默认 "info"
    #[serde(default = "default_log_dir")]
    pub dir: String,               // 默认 "logs"
}

#[derive(Debug, Clone, Deserialize)]
pub struct PluginConfig {
    #[serde(default = "default_plugin_dir")]
    pub dir: String,               // 默认 "src/plugins"
    #[serde(default = "default_plugin_auto_enable")]
    pub auto_enable: bool,         // 默认 false（新插件需手动启用）
}

// 默认值函数
fn default_host() -> String { "127.0.0.1".to_string() }
fn default_port() -> u16 { 18080 }
fn default_db_path() -> String { "app_data.db".to_string() }
fn default_wal() -> bool { true }
fn default_log_level() -> String { "info".to_string() }
fn default_log_dir() -> String { "logs".to_string() }
fn default_plugin_dir() -> String { "src/plugins".to_string() }
fn default_plugin_auto_enable() -> bool { false }
```

### figment 四层合并

```
优先级（低→高）:
  1. 代码默认值 (AppConfig::default())
  2. config.toml (项目根目录)
  3. 环境变量 (APP_SERVER__PORT=18081)
  4. 命令行参数 (--server.port 18081)
```

---

## 9. 模型间关系

```
                    AppConfig ──────────────────────────────┐
                       │                                    │
                       ▼                                    │
                    AppState                                │
                    ├── pool: SqlitePool ───→ SQLite DB     │
                    │    ├── plugin_registry 表             │
                    │    ├── tag_categories 表 (scope=app)   │
                    │    └── tags 表 (preset_values)         │
                    │                                       │
                    └── plugin_registry: Arc<RwLock<...>>   │
                         ├── plugins: HashMap<String, Plugin>│
                         └── enabled_plugins: Vec<String>    │
                                                             │
  ┌──────────────────────────────────────────────────────────┘
  │
  ▼
  Plugin (内存) ──→ PluginInfo (API 响应)
   │                    ├── id, name, version
   │                    ├── status: Enabled/Disabled/Incompatible/Error
   │                    ├── permissions: Vec<String>
   │                    ├── tag_dimensions: Vec<PluginTagDimension>
   │                    └── ui_contributions: { sidebar_menu, routes }
   │
   └── PluginDetail (API 响应) = PluginInfo + manifest_json + data_dir
```

---

## 10. 约束与验证规则

| 模型 | 约束 | 来源 |
|------|------|------|
| `Plugin.id` | `^[a-z0-9-]+$` kebab-case | manifest-schema.json |
| `Plugin.version` | `^\d+\.\d+\.\d+$` semver | manifest-schema.json |
| `PluginTagDimension.key` | `^[a-z_]+$` snake_case | manifest-schema.json |
| `PluginStatus` | 由 `enabled` + `platform_version` 校验结果决定 | PluginRegistry 逻辑 |
| `PluginDetail.manifest_json` | **必须为完整 JSON 对象，不可为 null** | PluginRegistry::get() 从 DB manifest_json 列反序列化 |
| `AppError.code` | 6 位数字，前 3 位为模块编号 | spec.md §8.2 |
| `ApiResponse.request_id` | UUID v4 | 每次请求自动生成 |
| `Pagination.page` | 最小值 1，默认 1 | 提取器默认值 |
| `Pagination.page_size` | 最小值 1，最大值 100，默认 20 | 提取器默认值 + handler 校验 |
| `HealthCheckResponse.version` | `"3.0.0-alpha"` | Cargo.toml `CARGO_PKG_VERSION` |
