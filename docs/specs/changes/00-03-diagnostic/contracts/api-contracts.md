---
layer: fact
---

# API Contracts — 00-03-diagnostic 诊断与健康监控

> **模块**: 00-03-diagnostic（诊断问题 API + 源健康监控）
> **权威源**: `src-tauri/src/api/diagnostic.rs` 5 端点实现
> **消费方**: 03-06-bottom-panel-problems（React UI）+ 26-ui-redesign DiagnosticSidebar/DiagnosticDetailPanel
> **项目级契约引用**: `docs/specs/contracts/api-contracts.md`
> **变更类型**: ADDITIVE（Review 已实现端点）

---

## §1 端点清单

| # | Method | Path | Description | 实现 |
|---|--------|------|-------------|------|
| **C1** | `GET` | `/api/diagnostics/issues` | 诊断问题列表（分页+过滤） | `list_issues` |
| **C2** | `DELETE` | `/api/diagnostics/issues/{id}` | 删除单条问题 | `delete_one_issue` |
| **C3** | `DELETE` | `/api/diagnostics/issues?resolved=true` | 批量清除已解决 | `clear_resolved_issues` |
| **C4** | `GET` | `/api/diagnostics/export` | 导出诊断包 ZIP | `export_diagnostic_bundle` |
| **C5** | `GET` | `/api/diagnostics/connectivity` | 启动联通测试 | `connectivity` |

> **路由前缀**: `/api/diagnostics/*`（v0.2+ 最终路径）。旧路径 `/api/diagnostic/*` 301 重定向（M1 兼容期）。

---

## §2 端点详细契约

### 2.1 C1 — `GET /api/diagnostics/issues`

**Query Parameters**:

| Name | Type | Default | Description |
|------|------|---------|-------------|
| `level` | string | — | 过滤级别: `error` / `warning` / `info` |
| `source` | string | — | 过滤来源: `api` / `react` / `scanner` / `plugin` / `manual` / `unhandledrejection` |
| `resolved` | string | — | 过滤解决态: `"true"` / `"false"` |
| `from` | string (ISO 8601) | — | 起止时间 |
| `to` | string (ISO 8601) | — | 截止时间 |
| `limit` | int (1–1000) | 100 | 每页条数（`limit=0` 或 `>1000` → 400） |

**Response 200**:

```json
{
  "success": true,
  "data": {
    "issues": [
      {
        "id": "uuid",
        "level": "error",
        "source": "api",
        "description": "简短描述",
        "context": { "request_id": "r-1" },
        "code": 500,
        "resolved": false,
        "timestamp": "2026-07-10T12:00:00Z"
      }
    ],
    "total": 42,
    "unresolved": 5
  },
  "request_id": "uuid"
}
```

**Errors**:

| 状态码 | 场景 | 响应体 |
|-------|------|--------|
| 400 | `limit=0` 或 `>1000` | `"limit 必须在 [1, 1000] 范围内"` |
| 400 | `level` 非法值 | `"非法 level: foo（仅支持 error|warning|info）"` |
| 400 | `source` 非法值 | `"非法 source: bar（仅支持 api|react|scanner|plugin|manual|unhandledrejection）"` |
| 500 | DB 故障 | `AppError::Critical { code: 100001 }` |

**幂等性**: ✅ 纯查询，无副作用。

**排序**: `ORDER BY created_at DESC`（最新在前）。

---

### 2.2 C2 — `DELETE /api/diagnostics/issues/{id}`

**Path Parameters**:

| Name | Type | Description |
|------|------|-------------|
| `id` | string | Issue UUID |

**Response 200**:

```json
{
  "success": true,
  "data": { "deleted": 1 },
  "request_id": "uuid"
}
```

**幂等性**: ✅ 严格幂等。
- 存在 → `deleted: 1`
- 不存在 / 重复删除 → `deleted: 0`（静默成功，不报 404）

**Errors**:

| 状态码 | 场景 | 响应体 |
|-------|------|--------|
| 500 | DB 故障 | `AppError::Critical { code: 100001 }` |

---

### 2.3 C3 — `DELETE /api/diagnostics/issues?resolved=true`

**Query Parameters**:

| Name | Type | Required | Description |
|------|------|----------|-------------|
| `resolved` | string | **必填** | 必须等于 `"true"`，其余值 → 400 |

**Response 200**:

```json
{
  "success": true,
  "data": { "deleted": 3 },
  "request_id": "uuid"
}
```

**幂等性**: ✅ 重复执行 `?resolved=true` → 删除数递减为 0。

**Errors**:

| 状态码 | 场景 | 响应体 |
|-------|------|--------|
| 400 | 缺参或 `resolved=false` | `"DELETE /api/diagnostics/issues 必须带 ?resolved=true"` |
| 500 | DB 故障 | `AppError::Critical { code: 100001 }` |

**安全保护**: `?resolved=true` 必填 — 防止误删未解决问题。仅物理删除已 `resolved=1` 的行。

---

### 2.4 C4 — `GET /api/diagnostics/export`

**Response 200**:

| Header | Value |
|--------|-------|
| `Content-Type` | `application/zip` |
| `Content-Disposition` | `attachment; filename="amh-diagnostic-{YYYYMMDD-HHmmss}.zip"` |

**ZIP 内部结构**:

| 文件名 | 内容 | 状态 |
|--------|------|------|
| `meta.json` | `ExportMeta { app, version, generated_at, issue_count }` | 必含 |
| `incidents.json` | `DiagnosticIssueDetail[]`（LIMIT 10000） | 必含 |
| `system.log` | 最近 1MB tracing 日志 | 可选（优雅降级） |

**Errors**:

| 状态码 | 场景 |
|-------|------|
| 500 | ZIP 打包失败 → `AppError::Critical` |

**幂等性**: ✅ 纯查询（每次生成新 ZIP，文件名含时间戳，无副作用）。

**安全**: 3 个 ZIP 入口文件名硬编码常量，**0 路径穿越风险**（INV-DIAG-04）。

---

### 2.5 C5 — `GET /api/diagnostics/connectivity`

**Response 200** (ConnectivityReport):

```json
{
  "sources": {
    "axum":    { "status": "healthy", "ready_ms": 12 },
    "scanner": { "status": "healthy", "ready_ms": 8 },
    "db":      { "status": "healthy", "ready_ms": 5 },
    "asset":   { "status": "idle" },
    "plugin":  { "status": "idle" },
    "aigc":    { "status": "idle" },
    "http":    { "status": "healthy", "ready_ms": 3 },
    "diagnostic": { "status": "healthy", "ready_ms": 2 },
    "sse":     { "status": "healthy", "ready_ms": 0 },
    "workbench": { "status": "idle" }
  },
  "checked_at": "2026-07-10T12:00:00Z"
}
```

**性能**: `< 200ms`（OnceCell 缓存，首次 DB SELECT 1 探活，后续零开销返回）。

**Errors**:

| 状态码 | 场景 |
|-------|------|
| 500 | `ConnectivityReport` 校验失败（缺 source → INV-CR-01）|

**幂等性**: ✅ 纯查询。OnceCell 缓存使首次请求后所有后续请求返回相同结果。

---

## §3 响应信封规范

所有端点返回统一 JSON 信封：

```typescript
{
  success: boolean;
  data: T;             // 端点特有 payload
  request_id: string;  // UUID v4，用于请求追踪
}
```

例外：`GET /export` 返回 `application/zip` blob，非 JSON 信封。

---

## §4 不变式（Invariants）

| ID | 描述 | 校验位置 |
|----|------|----------|
| **INV-DIAG-01** | `diagnostic_issues` 软删除（`resolved` 字段），不物理删除 | `api/diagnostic.rs` — C3 只 DELETE resolved=1 行 |
| **INV-DIAG-04** | ZIP 文件名硬编码常量（无用户输入拼接） | `api/diagnostic.rs` ZIP 3 文件名 |
| **INV-CR-01** | `ConnectivityReport` 缺一 source → 500 拒绝服务 | `api/diagnostic.rs:55-61` `validate()` |

> 完整不变式清单见 `docs/modules/00-03-diagnostic.md §9`。

---

## §5 M1 迁移（旧路径 301 重定向）

| 旧路径 | 新路径 | 重定向 | 移除计划 |
|--------|--------|--------|---------|
| `GET /api/diagnostic/issues` | `GET /api/diagnostics/issues` | 301 | M4 独立 change |
| `DELETE /api/diagnostic/issues/{id}` | `DELETE /api/diagnostics/issues/{id}` | 301 | M4 |
| `GET /api/diagnostic/export` | `GET /api/diagnostics/export` | 301 | M4 |

> 重定向使用 301（`STATUS_MOVED_PERMANENTLY`），DELETE 客户端在 301 上保留 method。
