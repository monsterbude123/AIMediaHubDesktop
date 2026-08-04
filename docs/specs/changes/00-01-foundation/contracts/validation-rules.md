---
layer: fact
---

# Validation Rules — 00-01-foundation 模块

> **权威源**:
> - 后端: `src-tauri/src/api/*.rs` (Path/Query extractor + serde validation)
> - 通用错误处理: `src-tauri/src/utils/error.rs` (`handle_json_rejection` 422 转换)
> - 前端: `src/shared/api-client.ts` (参数序列化 + 超时)
> **格式**: ADDED（Review） | 变更走 ADDITIVE 流程
> **追溯**: spec.md REQ-06 (ADDED) | REQ-07 (ADDED) | INV-11, INV-12

---

## §0 通用约定

### 0.1 错误码体系（继承自项目级 `api-contracts.md`）

| 错误码段 | 严重度 | HTTP 默认 | 使用场景 |
|---------|--------|-----------|----------|
| `100000-199999` | Critical | 500 | 系统级故障（DB 断开、文件系统不可写） |
| `200000-299999` | Critical | 500 | 启动失败（配置缺失、迁移失败） |
| `300000-399999` | Error | 4xx | 输入校验失败（422 详 field details） |
| `400000-499999` | Error | 4xx | 资源不存在（404）、权限不足（403） |
| `500000-599999` | Warning | 200 | 业务可恢复警告（部分降级、retry 建议） |
| `900000-999999` | Info | — | 仅日志（不暴露） |

### 0.2 422 Validation Error 响应结构

```json
{
  "success": false,
  "error": {
    "code": 422,
    "severity": "error",
    "message": "请求参数校验失败"
  },
  "details": [
    {
      "field": "page_size",
      "message": "page_size 不能超过 100",
      "type": "out_of_range"
    }
  ],
  "request_id": "req-xxx"
}
```

`details.type` 枚举：
- `missing_field` — 必填字段缺失
- `invalid_type` — 类型不匹配
- `out_of_range` — 数值越界
- `invalid_enum` — 枚举值非法
- `json_syntax_error` — JSON 语法错误
- `content_type_error` — 缺少 Content-Type: application/json
- `body_too_large` — 请求体过大

### 0.3 Path / Query / Body 三层校验顺序

```
Request
  │
  ├── 1. Path Extractor    (axum::extract::Path<T>) — 类型转换失败 → 400
  │
  ├── 2. Query Extractor   (axum::extract::Query<T>) — 反序列化失败 → 400
  │
  ├── 3. Body Extractor    (axum::Json<T>)            — 失败 → 422 (handle_json_rejection)
  │
  └── 4. Business Logic    (返回 AppError)           — 4xx/5xx
```

---

## §1 Health 端点校验

### 1.1 `GET /api/v1/health`

**无参数** — 不需要校验

**响应校验**:
- 永远返回 HTTP 200（即使 DB 不可用）
- `status: "ok" | "degraded"` 必须二选一
- `db_connected: boolean` 必填
- `uptime_seconds: number | null`（当前实现始终为 null，前端容缺）

**实现约束**:
- 端点不抛 `AppError`（`db_connected: false` 表达降级，而非 HTTP 错误）
- Tower TimeoutLayer 30s 仍生效

---

## §2 Plugins 端点校验

### 2.1 `GET /api/v1/plugins` — 列表

**Query 参数校验**:

| Name | Type | Required | Default | Validation Rule | Failure → 422 type |
|------|------|:---:|---------|-----------------|-------------------|
| `page` | int | NO | 1 | `>= 1` | `out_of_range` |
| `page_size` | int | NO | 20 | `1 <= n <= 100` | `out_of_range` |
| `status` | string | NO | — | enum: `enabled` \| `disabled` \| `incompatible` \| `error` | `invalid_enum` |
| `search` | string | NO | — | `1 <= len <= 100` | `out_of_range` |

**Pagination 约束**（继承自项目级 `api-contracts.md` §分页约定）:
- `page=0` 或负数 → 自动 clamp 到 1
- `page_size=0` 或负数 → 自动 clamp 到 20
- `page_size > 100` → 自动 clamp 到 100
- 非整数 → 422 `invalid_type`

**Status enum 校验**:
- 不在 4 选 1 枚举内 → 422 `invalid_enum` + field=status
- 大小写敏感（`ENABLED` 视为非法）

**Search 校验**:
- 空字符串视为无 search
- 长度 > 100 → 422
- 包含 SQL 通配符（`%`、`_`）需转义（LIKE 查询安全）

### 2.2 `GET /api/v1/plugins/:id` — 详情

**Path 参数校验**:

| Name | Type | Required | Validation Rule | Failure |
|------|------|:---:|-----------------|---------|
| `id` | string | YES | kebab-case 正则 `^[a-z][a-z0-9-]{0,63}$` | 404 not found（任何 id 都返回 404，避免泄露存在性） |

**业务校验**:
- 插件不存在 → `AppError::Error { code: 501001, status: 404, message: "Plugin not found" }`
- 不暴露 plugin 存在性（即使 id 格式非法也返回 404）

### 2.3 `POST /api/v1/plugins/:id/toggle` — 启用/禁用

**Path 参数**: 同 2.2

**Body 校验**:

```json
{ "enabled": true }
```

| Field | Type | Required | Validation | Failure → 422 type |
|-------|------|:---:|-----------|-------------------|
| `enabled` | boolean | YES | 必须为 true 或 false（无 null/0/1 数字） | `invalid_type` |

**业务校验（错误码 501006）**:
- 重复启用已启用插件 → `AppError::Error { code: 501006, status: 409, message: "Plugin already enabled" }`
- 重复禁用已禁用插件 → 同上，message = "Plugin already disabled"
- 插件不存在 → 404

**副作用校验**:
- `enabled=true` → 触发 `tag_categories` (scope='app') + `tags` 自动创建
- 失败 → 事务回滚，返回 5xx Critical

### 2.4 `GET /api/v1/plugins/:id/dimensions` — 标签维度

**Path 参数**: 同 2.2

**业务校验**:
- 插件不存在 → 404
- 插件无 `tag_dimensions` 配置 → 200 + `data: []`（空数组，非 404）

### 2.5 `POST /api/v1/plugins/rescan` — 重新扫描

**无参数 / 无 Body**

**业务校验**:
- 插件目录创建失败 → `AppError::Critical { code: 100003, message: "Plugin directory creation failed" }`
- 扫描中数据库写入失败 → 5xx Critical

**幂等性约束**:
- 重复调用结果可预测（二次 rescan → `unchanged`）
- 但**非幂等**（每次都会更新 `updated_at`，前提是 version 变化）

---

## §3 Events 端点校验

### 3.1 `GET /api/v1/events/plugin` — SSE 流

**Query 参数**:

| Name | Type | Required | Validation | Failure |
|------|------|:---:|-----------|---------|
| `plugin_id` | string | NO | kebab-case 正则（保留参数，当前未应用过滤） | 接受任意值 |

**响应校验**:
- 必须返回 `Content-Type: text/event-stream`
- 30s 内无业务事件 → 服务端注入 `:heartbeat`
- 客户端断开 → 服务端自动退订

**无 HTTP 错误响应**（SSE 端点不返回 4xx/5xx，错误通过连接断开传达）

---

## §4 全局校验规则

### 4.1 Content-Type 校验

| Method | Content-Type 要求 | 缺失/错误时行为 |
|--------|------------------|----------------|
| GET / DELETE | 无要求 | — |
| POST / PUT / PATCH | `application/json` 必需 | 422 `content_type_error` |

### 4.2 请求体大小限制

- 默认 2MB（Axum `DefaultBodyLimit::max(2 * 1024 * 1024)`）
- 超出 → 422 `body_too_large`

### 4.3 时间格式

- **请求**: 接受 ISO 8601 (`"2026-07-25T00:00:00Z"`) 或 SQLite datetime (`"2026-07-25 00:00:00"`)
- **响应**: 始终 ISO 8601（`serde` 序列化自动转换）

### 4.4 ID 格式

| ID 类型 | 格式 | 正则 |
|---------|------|------|
| 插件 ID | kebab-case | `^[a-z][a-z0-9-]{0,63}$` |
| 任务 ID | UUID v4 | `^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$` |
| Asset ID | INTEGER | `\d+` |
| Mount ID | 语义化 | `^[a-zA-Z][a-zA-Z0-9_-]{0,63}$` |

### 4.5 字符编码

- 所有字符串字段 UTF-8
- 不支持 GBK / ISO-8859-1 等其他编码

---

## §5 前端 ApiClient 校验

### 5.1 参数序列化

| 场景 | 行为 |
|------|------|
| `params = { page: 1, page_size: 20 }` | 序列化为 `?page=1&page_size=20` |
| `params = { search: undefined }` | **忽略**该字段（不发送） |
| `params = { search: null }` | **忽略**该字段（不发送） |
| `params = { tags: ['a', 'b'] }` | 序列化为 `?tags=a&tags=b`（数组参数） |

### 5.2 路径拼接

- `baseUrl = 'http://127.0.0.1:18080/api/v1'`
- `path = '/plugins'` → `'http://127.0.0.1:18080/api/v1/plugins'`
- `path = 'plugins'` (无前导 /) → 自动补全 → `'http://127.0.0.1:18080/api/v1/plugins'`
- `baseUrl` 末尾 `/` → 自动 trim

### 5.3 超时与中止

- 默认 30s 超时（`AbortController` + `setTimeout`）
- 测试环境（`process.env.VITEST === 'true'`）→ 跳过超时注入（避免 jsdom + undici 兼容问题）
- 网络错误（fetch 抛错）→ `ApiRequestError { code: 0, severity: 'error', message: <fetch err> }`
- 超时（`AbortError`）→ `ApiRequestError { code: 0, severity: 'error', message: 'Request timeout after 30000ms: <method> <path>' }`

### 5.4 错误统一处理

```typescript
class ApiRequestError extends Error {
  code: number;
  severity: 'critical' | 'error' | 'warning';
  status: number;          // HTTP 状态码
  requestId: string;       // 后端 request_id（关联前后端日志）
}
```

- 任意 4xx/5xx 响应 → 抛 `ApiRequestError`
- 任意网络/超时错误 → 抛 `ApiRequestError`
- 调用方 catch 后可通过 `code` / `severity` 决定 UI 行为

---

## §6 校验失败响应示例

### 6.1 Query 参数越界

**Request**:
```http
GET /api/v1/plugins?page_size=500
```

**Response (422)**:
```json
{
  "success": false,
  "error": {
    "code": 422,
    "severity": "error",
    "message": "请求参数校验失败"
  },
  "details": [
    {
      "field": "page_size",
      "message": "page_size 不能超过 100",
      "type": "out_of_range"
    }
  ],
  "request_id": "req-abc123"
}
```

### 6.2 Status enum 非法

**Request**:
```http
GET /api/v1/plugins?status=active
```

**Response (422)**:
```json
{
  "success": false,
  "error": {
    "code": 422,
    "severity": "error",
    "message": "请求参数校验失败"
  },
  "details": [
    {
      "field": "status",
      "message": "status 必须是以下之一: enabled, disabled, incompatible, error",
      "type": "invalid_enum"
    }
  ],
  "request_id": "req-def456"
}
```

### 6.3 Body 缺字段

**Request**:
```http
POST /api/v1/plugins/comfyui-integration/toggle
Content-Type: application/json

{}
```

**Response (422)**:
```json
{
  "success": false,
  "error": {
    "code": 422,
    "severity": "error",
    "message": "请求参数校验失败"
  },
  "details": [
    {
      "field": "enabled",
      "message": "缺少必填字段 enabled",
      "type": "missing_field"
    }
  ],
  "request_id": "req-ghi789"
}
```

### 6.4 重复 toggle

**Request**:
```http
POST /api/v1/plugins/comfyui-integration/toggle
Content-Type: application/json

{"enabled": true}
```

**Response (409)**:
```json
{
  "success": false,
  "error": {
    "code": 501006,
    "severity": "error",
    "message": "Plugin already enabled"
  },
  "request_id": "req-jkl012"
}
```

### 6.5 插件不存在

**Request**:
```http
GET /api/v1/plugins/nonexistent-plugin
```

**Response (404)**:
```json
{
  "success": false,
  "error": {
    "code": 501001,
    "severity": "error",
    "message": "Plugin not found"
  },
  "request_id": "req-mno345"
}
```

---

## §7 校验测试契约

### 7.1 后端测试（test-skeleton.md §1.2 增量）

```rust
#[cfg(test)]
mod validation_tests {
    #[tokio::test]
    async fn list_plugins_page_size_over_100_clamps_to_100() {
        // Given: 5 个插件
        // When: GET /api/v1/plugins?page_size=500
        // Then: 200 + page_size=100 + data 上限 5 项
    }

    #[tokio::test]
    async fn list_plugins_invalid_status_returns_422() {
        // When: GET /api/v1/plugins?status=invalid
        // Then: 422 + details[0].type = "invalid_enum" + field = "status"
    }

    #[tokio::test]
    async fn toggle_plugin_missing_enabled_field_returns_422() {
        // When: POST /api/v1/plugins/x/toggle {}
        // Then: 422 + details[0].type = "missing_field" + field = "enabled"
    }

    #[tokio::test]
    async fn toggle_plugin_duplicate_enable_returns_409() {
        // Given: 已启用插件
        // When: POST /api/v1/plugins/x/toggle {"enabled": true}
        // Then: 409 + error.code = 501006
    }
}
```

### 7.2 前端 ApiClient 测试（test-skeleton.md §3 增量）

```typescript
// src/shared/__tests__/api-client.contract.test.ts
describe('ApiClient — Validation', () => {
  it('undefined 参数被忽略', async () => {
    const url = apiClient.buildUrl('/test', { a: 1, b: undefined });
    expect(url).toBe('http://127.0.0.1:18080/api/v1/test?a=1');
  });

  it('null 参数被忽略', async () => {
    const url = apiClient.buildUrl('/test', { a: 1, b: null });
    expect(url).toBe('http://127.0.0.1:18080/api/v1/test?a=1');
  });

  it('baseUrl 末尾 / 被 trim', async () => {
    const client = new ApiClient({ baseUrl: 'http://x.com/api/v1/' });
    expect(client.config.baseUrl).toBe('http://x.com/api/v1');
  });

  it('422 响应抛 ApiRequestError 含 details', async () => {
    // Mock 422 response
    // When: apiClient.post('/test', {})
    // Then: throw ApiRequestError with details
  });

  it('超时抛 ApiRequestError status=0', async () => {
    // Mock fetch delay > 30s
    // Then: throw ApiRequestError with status=0, message includes "timeout"
  });
});
```

---

## §8 不变量（INV 校验）

- **INV-11** (ADDED): 所有 API 响应必须符合 `ApiResponse<T>` 结构 — Rust 集成测试断言 `success/data/error/request_id` 字段存在
- **INV-12** (ADDED): `AppError` 四级枚举 + `IntoResponse` 唯一 HTTP 转换路径 — 业务代码禁止手动构造 `axum::Json` 错误响应
- **INV-13** (ADDED): 12 张核心表 DDL 不可运行时变更 — `sqlx::migrate!()` 编译时 embed，部署无外部 SQL 文件

---

> **变更追溯**: 本文件由 definer + contract-writer 联合 agent 在 2026-07-26 规划补全时创建，作为 REQ-06/07 (ADDED) 的权威契约。变更走 ADDITIVE 流程，新增校验规则或修改错误码需走 review。
