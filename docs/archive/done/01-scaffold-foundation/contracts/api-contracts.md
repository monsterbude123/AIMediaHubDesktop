# API Contracts: 01-scaffold-foundation

> **变更编号**: 01  
> **阶段**: contract  
> **日期**: 2026-07-06  
> **Base URL**: `http://127.0.0.1:18080/api/v1`（**文档示例**，实际地址由 `AppConfig.server.host:port` 决定，参见 [spec §11.2](../../specs/spec.md#112-零硬编码门禁v93-铁律-14) 零硬编码门禁）  
> **权威来源**: [spec.md](../specs/spec.md) §3 BDD · §8 错误码 · [domain-models.md](domain-models.md)  
> **架构决策**: ADR-002 (Axum) · ADR-004 (API 前缀) · ADR-007 (SSE)

---

## 1. 契约总览

```
/api/v1/
├── GET  /health                    → Health check
├── GET  /plugins                   → 列出所有插件
├── GET  /plugins/:id               → 获取单个插件详情
├── POST /plugins/:id/toggle        → 启用/禁用插件
├── GET  /plugins/:id/dimensions    → 获取插件标签维度
└── POST /plugins/rescan            → 重新扫描插件目录
```

> **约定**: 所有响应统一使用 `ApiResponse<T>` 包装（见 domain-models.md §3）。错误响应格式见 §5。

---

## 2. 端点详细定义

### 2.1 `GET /api/v1/health` — Health Check

**用途**: 检查服务是否正常运行，数据库是否连通。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/v1/health` |
| **Auth** | 无 |
| **Query Params** | 无 |
| **Request Body** | 无 |

**成功响应** (200):

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "version": "3.0.0-alpha",
    "db_connected": true,
    "uptime_seconds": 42
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**降级响应** (200, DB 不可用):

```json
{
  "success": true,
  "data": {
    "status": "degraded",
    "version": "3.0.0-alpha",
    "db_connected": false,
    "uptime_seconds": 10
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `data.status` | `"ok" \| "degraded"` | `ok` = 全正常，`degraded` = DB 不通但服务存活 |
| `data.version` | `string` | 来自 `CARGO_PKG_VERSION` |
| `data.db_connected` | `boolean` | `SELECT 1` 结果 |
| `data.uptime_seconds` | `number?` | 服务运行秒数 |

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 无 | — | — | health check 始终返回 200（即使 DB 不通也返回 degraded） |

---

### 2.2 `GET /api/v1/plugins` — 列出所有插件

**用途**: 获取所有已发现的插件列表（包括已启用、已禁用、不兼容的）。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/v1/plugins` |
| **Auth** | 无（平台 UI 调用） |
| **Query Params** | `?page=1&page_size=20&status=enabled&search=demo` |
| **Request Body** | 无 |

**Query Parameters**:

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `page` | `u32` | `1` | 页码（从 1 开始） |
| `page_size` | `u32` | `20` | 每页条数（最大 100） |
| `status` | `string?` | — | 过滤：`enabled` / `disabled` / `incompatible` / `error` |
| `search` | `string?` | — | 模糊搜索 `id` 和 `name` |

**成功响应** (200):

```json
{
  "success": true,
  "data": [
    {
      "id": "demo-plugin",
      "name": "Demo 插件",
      "version": "1.0.0",
      "enabled": true,
      "status": "enabled",
      "description": "用于验证插件系统的 Demo 插件",
      "permissions": ["assets:read", "tasks:create"],
      "tag_dimensions": [
        {
          "key": "demo_type",
          "name": "Demo 类型",
          "parent": null,
          "preset_values": ["类型A", "类型B"]
        }
      ],
      "ui_contributions": {
        "sidebar_menu": { "label": "Demo 插件", "icon": "box", "order": 10 },
        "routes": ["/plugins/demo-plugin/*"]
      },
      "installed_at": "2026-07-06T14:30:00",
      "updated_at": "2026-07-06T14:30:00"
    }
  ],
  "page": 1,
  "page_size": 20,
  "total": 1,
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| `src/plugins/` 目录不存在 | 200 | — | 返回空列表 `data: []`，不报错 |
| 数据库查询失败 | 500 | 100001 | DB 连接断开 |

---

### 2.3 `GET /api/v1/plugins/:id` — 获取单个插件

**用途**: 获取指定插件的完整详情（含 `manifest_json` 原文）。**manifest_json 必须为完整 JSON 对象，不可为 null。**

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/v1/plugins/:id` |
| **Auth** | 无 |
| **Query Params** | 无 |
| **Request Body** | 无 |

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 插件 ID，kebab-case |

**成功响应** (200):

```json
{
  "success": true,
  "data": {
    "id": "demo-plugin",
    "name": "Demo 插件",
    "version": "1.0.0",
    "enabled": true,
    "status": "enabled",
    "description": "用于验证插件系统的 Demo 插件",
    "permissions": ["assets:read", "tasks:create"],
    "tag_dimensions": [
      {
        "key": "demo_type",
        "name": "Demo 类型",
        "parent": null,
        "preset_values": ["类型A", "类型B"]
      }
    ],
    "ui_contributions": {
      "sidebar_menu": { "label": "Demo 插件", "icon": "box", "order": 10 },
      "routes": ["/plugins/demo-plugin/*"]
    },
    "installed_at": "2026-07-06T14:30:00",
    "updated_at": "2026-07-06T14:30:00",
    "manifest_json": {
      "id": "demo-plugin",
      "name": "Demo 插件",
      "version": "1.0.0",
      "platform_version": ">=3.0.0",
      "entry": "index.tsx",
      "permissions": ["assets:read", "tasks:create"],
      "tag_dimensions": [
        { "key": "demo_type", "name": "Demo 类型", "parent": null,
          "preset_values": ["类型A", "类型B"] }
      ],
      "ui_contributions": {
        "sidebar_menu": { "label": "Demo 插件", "icon": "box", "order": 10 },
        "routes": ["/plugins/demo-plugin/*"]
      }
    },
    "data_dir": "~/.aigc-media-hub/plugins/demo-plugin/"
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 插件不存在 | 404 | 501001 | 指定 ID 在 plugin_registry 中不存在 |
| manifest_json 为 null | 500 | 501007 | manifest_json 列存储为 NULL 或空字符串（数据完整性异常） |
| 数据库查询失败 | 500 | 100001 | DB 连接断开 |

---

### 2.4 `POST /api/v1/plugins/:id/toggle` — 启用/禁用插件

**用途**: 切换插件的启用/禁用状态。

| 项目 | 内容 |
|------|------|
| **Method** | POST |
| **Path** | `/api/v1/plugins/:id/toggle` |
| **Auth** | 无（平台 UI 调用） |
| **Content-Type** | `application/json` |

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 插件 ID |

**Request Body**:

```json
{
  "enabled": true
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `enabled` | `boolean` | ✅ | `true` = 启用，`false` = 禁用 |

**成功响应** (200) — 启用:

```json
{
  "success": true,
  "data": {
    "id": "demo-plugin",
    "name": "Demo 插件",
    "version": "1.0.0",
    "enabled": true,
    "status": "enabled",
    "description": "用于验证插件系统的 Demo 插件",
    "permissions": ["assets:read", "tasks:create"],
    "tag_dimensions": [
      {
        "key": "demo_type",
        "name": "Demo 类型",
        "parent": null,
        "preset_values": ["类型A", "类型B"]
      }
    ],
    "ui_contributions": {
      "sidebar_menu": { "label": "Demo 插件", "icon": "box", "order": 10 },
      "routes": ["/plugins/demo-plugin/*"]
    },
    "installed_at": "2026-07-06T14:30:00",
    "updated_at": "2026-07-06T14:30:05"
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**副作用（仅 `enabled: true` 时）**:

1. `UPDATE plugin_registry SET enabled = 1, updated_at = now()`
2. 遍历 `manifest.tag_dimensions`:
   - `INSERT OR IGNORE INTO tag_categories (key, name, parent_key, scope, app_id)` → `scope='app'`, `app_id=plugin_id`
   - 对每个 `preset_values`: `INSERT OR IGNORE INTO tags (category_key, name, scope)` → `scope='app'`
3. 通过 broadcast channel 发送 `PluginEnabled { plugin_id }` 事件

**副作用（仅 `enabled: false` 时）**:

1. `UPDATE plugin_registry SET enabled = 0, updated_at = now()`
2. 通过 broadcast channel 发送 `PluginDisabled { plugin_id }` 事件
3. **不删除** 标签维度/标签值/任务记录（数据保留）

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 插件不存在 | 404 | 501001 | — |
| 重复操作（已启用再启用） | 409 | 501006 | `enabled` 状态与请求相同 |
| manifest 解析失败（仅影响状态标记） | 200 | — | 插件状态标记为 `error` |
| platform_version 不兼容 | 200 | — | 插件状态标记为 `incompatible`，不允许启用 |
| 数据库更新失败 | 500 | 100001 | — |

---

### 2.5 `GET /api/v1/plugins/:id/dimensions` — 获取插件标签维度

**用途**: 获取指定插件注册的标签维度和预置标签值（从数据库 `tag_categories` + `tags` 查询，scope=app, app_id=plugin_id）。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/v1/plugins/:id/dimensions` |
| **Auth** | 无 |

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 插件 ID |

**成功响应** (200):

```json
{
  "success": true,
  "data": [
    {
      "key": "demo_type",
      "name": "Demo 类型",
      "parent": null,
      "preset_values": ["类型A", "类型B"],
      "tag_ids": [1, 2]
    }
  ],
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `key` | `string` | 维度标识 |
| `name` | `string` | 维度显示名称 |
| `parent` | `string \| null` | 父维度 key |
| `preset_values` | `string[]` | 预置标签值名称 |
| `tag_ids` | `number[]` | 预置标签在 `tags` 表中的 ID（用于后续关联操作） |

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 插件不存在 | 404 | 501001 | — |
| 插件未启用 | 200 | — | 返回空数组 `data: []` |
| 数据库查询失败 | 500 | 100001 | — |

---

### 2.6 `POST /api/v1/plugins/rescan` — 重新扫描插件目录

**用途**: 手动触发重新扫描 `src/plugins/` 目录，发现新插件或更新已有插件。

| 项目 | 内容 |
|------|------|
| **Method** | POST |
| **Path** | `/api/v1/plugins/rescan` |
| **Auth** | 无（平台 UI 调用） |
| **Request Body** | 无 |

**成功响应** (200):

```json
{
  "success": true,
  "data": {
    "scanned": 5,
    "new": 1,
    "updated": 1,
    "unchanged": 2,
    "failed": 1
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `scanned` | `number` | 扫描到的目录总数 |
| `new` | `number` | 新发现的插件 |
| `updated` | `number` | 版本已更新的插件 |
| `unchanged` | `number` | 未变化的插件 |
| `failed` | `number` | 解析失败的插件 |

**错误场景**:

| 场景 | HTTP | 错误码 | 说明 |
|------|------|--------|------|
| 插件目录不存在 | 200 | — | 自动创建空目录，返回 `{ scanned: 0, ... }` |
| 扫描过程中部分插件失败 | 200 | — | 失败计数在 `failed` 字段中，不阻塞整体 |

---

## 3. SSE 端点（事件流）

### 3.1 `GET /api/v1/events/plugin` — 插件事件流

> 此端点为 **01-scaffold-foundation** 的骨架占位。完整实现（含事件过滤逻辑）由后续 change 完成。01 仅注册路由 + 返回空 SSE 流。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/v1/events/plugin` |
| **Content-Type** | `text/event-stream` |
| **Query Params** | `?plugin_id={id}` |

**SSE 事件类型（骨架定义）**:

| event 类型 | data 结构 | 触发时机 |
|------------|-----------|----------|
| `heartbeat` | `{}` | 每 30 秒 |
| `plugin:enabled` | `{ "plugin_id": "..." }` | 插件被启用 |
| `plugin:disabled` | `{ "plugin_id": "..." }` | 插件被禁用 |

> 完整事件清单（`task:started` / `task:progress` / `task:completed` / `asset:created` 等）由后续 change 实现。参见 [modules/05-shared-module.md §5.4](../../../../modules/05-shared-module.md)。

---

## 4. 通用 HTTP 约定

### 4.1 Headers

| Header | 方向 | 说明 |
|--------|------|------|
| `Content-Type: application/json` | Request | POST/PUT 请求体 |
| `X-Plugin-ID: {id}` | Request | 插件身份标识（由 @shared/api-client 自动注入） |
| `X-Request-ID: {uuid}` | Response | 与 `response.request_id` 相同，方便日志关联 |
| `Access-Control-Allow-Origin: *` | Response | CORS（桌面应用内网，暂宽松） |

### 4.2 时间格式

所有日期/时间字段使用 **ISO 8601** 格式：`"2026-07-06T14:30:00"`。SQLite `datetime('now')` 产出的格式为 `"2026-07-06 14:30:00"`，在序列化时需转换为 ISO 8601。

### 4.3 分页约定

- 默认 `page=1`, `page_size=20`
- `page_size` 最大 `100`
- 响应含 `page`, `page_size`, `total` 三个字段
- `total` 为符合过滤条件的总记录数

---

## 5. 错误响应格式

所有错误统一使用 `ApiResponse<T>` 包装，`success=false`：

```json
{
  "success": false,
  "error": {
    "code": 501001,
    "severity": "error",
    "message": "Plugin not found: unknown-plugin"
  },
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

### 01 涉及的错误码速查

| code | HTTP | message 模板 |
|------|------|-------------|
| 100001 | 500 | `Database connection failed: {reason}` |
| 100002 | 500 | `Migration failed: {reason}` |
| 100003 | 500 | `Config load failed: {reason}` |
| 501001 | 404 | `Plugin not found: {id}` |
| 501002 | 403 | `Plugin is not enabled: {id}` |
| 501003 | 400 | `Manifest validation failed: {reason}` |
| 501004 | 403 | `Permission denied: {required_permission}` |
| 501005 | 400 | `Platform version incompatible: requires {required}, current {current}` |
| 501006 | 409 | `Plugin already {state}: {id}` |

---

## 6. Axum Router 构建伪代码

```rust
// src-tauri/src/api/mod.rs
use axum::{Router, routing::{get, post}};

pub fn build_router(state: AppState) -> Router {
    Router::new()
        // Health
        .route("/api/v1/health", get(health::health_check))
        // Plugins
        .route("/api/v1/plugins", get(plugins::list_plugins))
        .route("/api/v1/plugins/rescan", post(plugins::rescan_plugins))
        .route("/api/v1/plugins/{id}", get(plugins::get_plugin))
        .route("/api/v1/plugins/{id}/toggle", post(plugins::toggle_plugin))
        .route("/api/v1/plugins/{id}/dimensions", get(plugins::get_plugin_dimensions))
        // Events (SSE)
        .route("/api/v1/events/plugin", get(events::plugin_events))
        // Middleware layers
        .layer(tower_http::cors::CorsLayer::permissive())
        .layer(tower_http::trace::TraceLayer::new_for_http())
        .layer(tower_http::timeout::TimeoutLayer::new(std::time::Duration::from_secs(30)))
        .with_state(state)
}
```

---

## 7. 与 spec.md 的覆盖验证

| BDD 场景 | 覆盖端点 |
|----------|----------|
| 场景 1: 后端启动 & Health Check | `GET /api/v1/health` |
| 场景 2: 数据库 Migration | 无 API 端点（启动时自动执行） |
| 场景 3: 插件注册流程 | `GET /api/v1/plugins` + `POST /api/v1/plugins/:id/toggle` + `GET /api/v1/plugins/:id/dimensions` |

| E2E | 覆盖端点 |
|-----|----------|
| E2E-01: 启动 → health check | `GET /api/v1/health` |
| E2E-02: 首次启动 → DB migration | 无 API（启动日志验证） |
| E2E-03: 插件扫描 → 启用 → 菜单 | `GET /api/v1/plugins` + `POST /api/v1/plugins/:id/toggle` |
| E2E-04: 启用 → 标签维度创建 | `GET /api/v1/plugins/:id/dimensions` |
| E2E-05: 禁用 → 侧边栏移除 | `POST /api/v1/plugins/:id/toggle` |
| E2E-06: 前端 api-client 调 health | 所有端点（前端通过 ApiClient） |
