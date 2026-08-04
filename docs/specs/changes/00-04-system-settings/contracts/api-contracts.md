---
layer: fact
---

# 00-04-system-settings — API Contracts

> **状态**: 🟢 approved
> **Base URL**: `/api/v1/config`
> **Consumer**: `useAppConfigStore`（前端）、`agent sidecar`（编排层）
> **所属层**: 基座层（Foundation），新增端点

---

## 端点总览

| # | Method | Path | Description |
|---|--------|------|-------------|
| 1 | `GET` | `/api/v1/config/{key}` | 获取单条配置 |
| 2 | `PUT` | `/api/v1/config/{key}` | 写入/更新单条配置（upsert） |
| 3 | `DELETE` | `/api/v1/config/{key}` | 删除单条配置 |
| 4 | `POST` | `/api/v1/config/bulk` | 批量写入配置（事务） |

---

## §1 `GET /api/v1/config/{key}` — 获取单条配置

### Request

| 属性 | 值 |
|------|-----|
| Method | `GET` |
| Path | `/api/v1/config/{key}` |
| Path Param | `key`（string，点分路径格式，如 `ui.theme`） |

### Response

**200 OK** — key 存在：
```json
{
  "key": "ui.theme",
  "value": "\"dark\"",
  "updated_at": "2026-07-24T08:00:00Z"
}
```

**404 Not Found** — key 不存在：
```json
{
  "error": "not_found"
}
```

### Consumer
- `useAppConfigStore.getSetting(key)` → `GET /api/v1/config/{key}`
- Agent sidecar 启动时读取 `agent.default_model` / `agent.default_provider` / `agent.system_prompt_suffix`

---

## §2 `PUT /api/v1/config/{key}` — 写入/更新单条配置

### Request

| 属性 | 值 |
|------|-----|
| Method | `PUT` |
| Path | `/api/v1/config/{key}` |
| Content-Type | `application/json` |

**Body**:
```json
{
  "value": "\"dark\""
}
```

- `value` **必须**是合法 JSON 字符串。允许的 JSON 类型：string（引号转义后）、number、boolean、array、object。

### Response

**200 OK** — 写入成功（含 upsert）：
```json
{
  "key": "ui.theme",
  "value": "\"dark\"",
  "updated_at": "2026-07-24T08:01:00Z"
}
```

**400 Bad Request** — value 不是合法 JSON：
```json
{
  "error": "invalid_json",
  "detail": "unexpected character at line 1 column 2"
}
```

**400 Bad Request** — key 格式非法：
```json
{
  "error": "invalid_key",
  "detail": "key must match [a-z0-9._]+"
}
```

### Consumer
- `useAppConfigStore.setSetting(key, value)` → `PUT /api/v1/config/{key}`
- 设置页表单控件 onChange → `PUT /api/v1/config/{key}`

---

## §3 `DELETE /api/v1/config/{key}` — 删除单条配置

### Request

| 属性 | 值 |
|------|-----|
| Method | `DELETE` |
| Path | `/api/v1/config/{key}` |

### Response

**200 OK** — 删除成功（幂等，key 不存在也返回 200）：
```json
{
  "deleted": true
}
```

### Consumer
- `useAppConfigStore.resetSetting(key)` → `DELETE /api/v1/config/{key}`（重置为 default 时不调用 DELETE，仅手动清除时调用）

---

## §4 `POST /api/v1/config/bulk` — 批量写入配置

### Request

| 属性 | 值 |
|------|-----|
| Method | `POST` |
| Path | `/api/v1/config/bulk` |
| Content-Type | `application/json` |

**Body**:
```json
{
  "items": [
    { "key": "ui.theme", "value": "\"dark\"" },
    { "key": "agent.default_model", "value": "\"gpt-4o\"" },
    { "key": "workbench.sidebarWidth", "value": "280" }
  ]
}
```

- `items` 为数组，每个元素包含 `key`（string）和 `value`（合法 JSON 字符串）
- 允许空数组（`"items": []`），返回 200 且写入 0 条

### Response

**200 OK** — 全部成功：
```json
{
  "written": 3,
  "updated_at": "2026-07-24T08:02:00Z"
}
```

**400 Bad Request** — 任一 value 非法（事务回滚，0 条写入）：
```json
{
  "error": "bulk_atomic_fail",
  "detail": "item[2] value is not valid JSON: unexpected character at line 1 column 2",
  "item_index": 2
}
```

**400 Bad Request** — items 非数组或为空字段：
```json
{
  "error": "invalid_request",
  "detail": "items must be a non-empty array"
}
```

### Consumer
- Settings 页面"保存全部"按钮 → `POST /api/v1/config/bulk`
- Agent 初始化批量写入默认值 → `POST /api/v1/config/bulk`

---

## §5 通用响应约定

### 5.1 响应格式

本项目配置端点**不走** `ApiResponse<T>` 通用信封（与 `docs/specs/contracts/api-contracts.md` 中诊断 connectivity 端点类似）。理由：
- Config 端点与 Agent 编排层交互时按最小 payload 设计
- 错误直接返回 `{ "error": "..." }`，无需 `request_id`/`severity` 包装

### 5.2 错误码速查

| HTTP Status | error 值 | 含义 |
|-------------|---------|------|
| 200 | — | 成功 |
| 400 | `invalid_json` | value 不是合法 JSON 字符串 |
| 400 | `invalid_key` | key 格式不符合约束 |
| 400 | `invalid_request` | 请求体结构错误（如 bulk 的 items 缺失） |
| 400 | `bulk_atomic_fail` | bulk 事务中某条失败 → 全部回滚 |
| 404 | `not_found` | GET/DELETE 时 key 不存在 |
| 500 | `internal` | 服务器内部错误 |

### 5.3 幂等性

| 端点 | 幂等性 |
|------|--------|
| `GET /api/v1/config/{key}` | ✅ 天然幂等 |
| `PUT /api/v1/config/{key}` | ✅ 幂等（同一 key 多次 PUT 相同 value 结果一致） |
| `DELETE /api/v1/config/{key}` | ✅ 幂等（多次 DELETE 同一 key 均返回 200） |
| `POST /api/v1/config/bulk` | ⚠️ 非严格幂等：重复 POST 相同 items 会覆盖 `updated_at` |

---

## 附录 A：curl 验证命令

```bash
# 写入
curl -X PUT http://localhost:5173/api/v1/config/ui.theme \
  -H "Content-Type: application/json" \
  -d '{"value": "\"dark\""}'

# 读取
curl http://localhost:5173/api/v1/config/ui.theme

# 删除
curl -X DELETE http://localhost:5173/api/v1/config/ui.theme

# 批量写入
curl -X POST http://localhost:5173/api/v1/config/bulk \
  -H "Content-Type: application/json" \
  -d '{"items":[{"key":"a","value":"\"1\""},{"key":"b","value":"\"2\""}]}'
```
