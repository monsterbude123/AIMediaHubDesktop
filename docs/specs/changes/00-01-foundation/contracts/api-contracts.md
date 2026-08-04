---
layer: fact
---

# API Contracts — 00-01-foundation 模块

> 权威源：`src-tauri/src/api/health.rs` + `src-tauri/src/api/plugins.rs` + `src-tauri/src/api/events.rs`
> 格式：ADDED（Review） | 变更走 ADDITIVE 流程
> 项目级契约引用：参见 `../../contracts/api-contracts.md`（统一信封、分页约定、错误码体系）

---

## §0 通用约定（继承自项目级契约）

统一响应信封 `ApiResponse<T>`：
```json
{ "success": true, "data": T, "error": { "code": 500001, "message": "…" }, "request_id": "req-xxx" }
```

Base URL: `/api/v1/` | 超时：30s | 幂等性见各端点

---

## §1 Health — 健康检查

### 1.1 `GET /api/v1/health`

**描述**：返回服务健康状态，DB 不可用不抛错而是返回 degraded。

**Request**：无参数、无 Body。

**成功响应 (200)**：

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "version": "0.1.0",
    "db_connected": true,
    "uptime_seconds": 3600
  },
  "request_id": "req-xxx"
}
```

| Field | Type | Description |
|-------|------|-------------|
| `status` | `"ok" \| "degraded"` | 整体服务状态 |
| `version` | `string` | Cargo 版本号 |
| `db_connected` | `boolean` | SQLite `SELECT 1` 结果 |
| `uptime_seconds` | `number \| null` | 服务启动秒数（当前未实现，前端容缺） |

**Degraded 响应 (200 — 同一 HTTP 码不同 status)**：

```json
{
  "success": true,
  "data": {
    "status": "degraded",
    "version": "0.1.0",
    "db_connected": false,
    "uptime_seconds": null
  },
  "request_id": "req-xxx"
}
```

**错误响应**：此端点不抛 4xx/5xx（db 故障通过 `db_connected: false` 表达）。

**幂等性**：✅ GET — 完全幂等。

**Consumer**：`StatusBar` → 每 10s poll → `ConnectionStatusType`

---

## §2 Plugins — 插件管理

### 2.1 `GET /api/v1/plugins` — 插件列表（分页+过滤）

**Query Parameters**：

| Name | Type | Default | Description |
|------|------|---------|-------------|
| `page` | int | 1 | 页码 |
| `page_size` | int | 20 | 每页条数（max=100，参见 `../../contracts/api-contracts.md` §分页约定） |
| `status` | string | — | `enabled` / `disabled` / `incompatible` / `error` |
| `search` | string | — | 按插件名/id 模糊匹配 |

**成功响应 (200)**：

```json
{
  "success": true,
  "data": [
    {
      "id": "comfyui-integration",
      "name": "ComfyUI 集成",
      "version": "1.2.0",
      "enabled": true,
      "status": "enabled",
      "description": "对接 ComfyUI 工作流",
      "permissions": ["file:read", "network:outbound"],
      "tag_dimensions": [
        { "key": "model_type", "name": "模型类型", "preset_values": ["SDXL", "SD1.5"] }
      ],
      "ui_contributions": { "sidebar_menu": { "label": "ComfyUI", "order": 10 } },
      "installed_at": "2026-07-01T00:00:00Z",
      "updated_at": "2026-07-23T00:00:00Z"
    }
  ],
  "page": 1,
  "page_size": 20,
  "total": 2,
  "request_id": "req-xxx"
}
```

**错误响应**：

| HTTP | Code | Scenario |
|------|------|----------|
| 500 | — | 数据库查询失败（`AppError::Critical`） |

**幂等性**：✅ GET — 完全幂等。

---

### 2.2 `GET /api/v1/plugins/:id` — 插件详情

**Path Parameters**：

| Name | Type | Description |
|------|------|-------------|
| `id` | string | 插件 ID（kebab-case） |

**成功响应 (200)**：

```json
{
  "success": true,
  "data": {
    "id": "comfyui-integration",
    "name": "ComfyUI 集成",
    "version": "1.2.0",
    "enabled": true,
    "status": "enabled",
    "description": "对接 ComfyUI 工作流",
    "permissions": ["file:read"],
    "tag_dimensions": [],
    "ui_contributions": null,
    "installed_at": "2026-07-01T00:00:00Z",
    "updated_at": "2026-07-23T00:00:00Z",
    "manifest_json": { "name": "…", "version": "…", "…": "…" },
    "data_dir": "/app/data/plugins/comfyui-integration"
  },
  "request_id": "req-xxx"
}
```

**错误响应**：

| HTTP | Code | Scenario |
|------|------|----------|
| 404 | — | 插件不存在 |
| 500 | — | 数据库查询失败 |

**幂等性**：✅ GET — 完全幂等。

---

### 2.3 `POST /api/v1/plugins/:id/toggle` — 启用/禁用

**Path Parameters**：

| Name | Type | Description |
|------|------|-------------|
| `id` | string | 插件 ID |

**Request Body**：

```json
{ "enabled": true }
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `enabled` | boolean | ✅ | `true` 启用 / `false` 禁用 |

**成功响应 (200)**：

```json
{
  "success": true,
  "data": { /* PluginInfo — 同 2.1 data[0] 结构 */ },
  "request_id": "req-xxx"
}
```

**副作用**：
- `enabled=true`：自动创建标签维度和预置值
- `enabled=false`：停用插件，保留数据

**错误响应**：

| HTTP | Code | Scenario | Idempotent? |
|------|------|----------|:---:|
| 409 | 501006 | 重复启用/禁用（状态不变） | ✅ 幂等保护 |
| 404 | — | 插件不存在 | ✅ 幂等（始终 404） |

**幂等性说明**：同一 `{ "enabled": false }` 对已禁用插件重复调用 → 409 `Plugin already disabled`。后端通过状态检查保活，不会产生重复效果。

---

### 2.4 `GET /api/v1/plugins/:id/dimensions` — 标签维度

**Path Parameters**：

| Name | Type | Description |
|------|------|-------------|
| `id` | string | 插件 ID |

**成功响应 (200)**：

```json
{
  "success": true,
  "data": [
    {
      "key": "model_type",
      "name": "模型类型",
      "parent": null,
      "preset_values": ["SDXL", "SD1.5", "Flux"],
      "tag_ids": [1, 2, 3]
    }
  ],
  "request_id": "req-xxx"
}
```

**错误响应**：

| HTTP | Code | Scenario |
|------|------|----------|
| 404 | — | 插件不存在 |
| 500 | — | 数据库查询失败 |

**幂等性**：✅ GET — 完全幂等。

---

### 2.5 `POST /api/v1/plugins/rescan` — 重新扫描

**描述**：增量对比 `manifest.json` 的 `version` 字段，仅处理变化的插件。

**Request**：无参数、无 Body。

**成功响应 (200)**：

```json
{
  "success": true,
  "data": {
    "scanned": 5,
    "new": 1,
    "updated": 2,
    "unchanged": 2,
    "failed": 0
  },
  "request_id": "req-xxx"
}
```

**错误响应**：

| HTTP | Code | Scenario |
|------|------|----------|
| 500 | 100003 | 插件目录创建失败 |
| 500 | — | 扫描中数据库写入失败 |

**幂等性**：⚠️ 非幂等（每次都会重新扫描并更新 `updated_at`），但结果可预测（二次 rescan → `unchanged`）。

---

## §3 Events — SSE 事件流

### 3.1 `GET /api/v1/events/plugin` — 插件事件流

**描述**：Browser `EventSource` 长连接，广播插件启用/禁用事件。

**Headers**：

| Header | Value |
|--------|-------|
| `Content-Type` | `text/event-stream` |
| `Cache-Control` | `no-cache` |
| `Connection` | `keep-alive` |

**SSE Events**：

| Event Name | Data Payload | 触发时机 |
|------------|-------------|---------|
| `plugin:enabled` | `{ "plugin_id": "comfyui-integration" }` | POST toggle `enabled=true` |
| `plugin:disabled` | `{ "plugin_id": "comfyui-integration" }` | POST toggle `enabled=false` |
| `heartbeat` | 空（KeepAlive text） | 每 30s |

**连接生命周期**：
- 后端 `broadcast::channel(256)` → `BroadcastStream`
- 客户端 `EventSource` 断开 → 自动 3s 重连（浏览器原生）
- 服务端 closes 流 → 客户端 `onerror` → 自动重连

**错误响应**：SSE 流式端点，不适用 HTTP 错误码。流异常时连接断开。

**幂等性**：✅ GET — SSE 流，重复订阅不影响数据一致性。

**Consumer**：前端 `EventSource(url)` → `CustomEvent` → `EventBus` → Store

---

## §4 跨切关注点（参见项目级契约）

| 关注点 | 引用 |
|--------|------|
| 统一错误码体系 | `../../contracts/api-contracts.md` §错误码 |
| Pagination Query 参数 | `../../contracts/api-contracts.md` §分页约定 |
| `ApiResponse<T>` 结构 | `../../contracts/api-contracts.md` §统一信封 |
| SSE 桥接架构 | `../../contracts/event-contracts.md` §1 |
| 安全约束（本地 only） | `../../contracts/api-contracts.md` §安全 |
