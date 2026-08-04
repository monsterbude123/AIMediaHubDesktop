---
layer: fact
---

# 00-05-task-queue API 契约

> 来源: fullstack4TraeV10 流水线 · Contract-Writer 阶段产出
> 状态: 草稿（V10 V10 spec-purge 阶段后将物理归档至 `docs/specs/changes/00-05-task-queue/contracts/api-contracts.md`）
> 关联 spec: `docs/specs/changes/00-05-task-queue/spec.md`

---

## 1. 通用约定

| 项目 | 规范 |
|------|------|
| Base URL | `/api/v1` |
| Auth | Bearer Token（来自 01-auth） |
| 任务 ID | UUIDv7，32 hex chars |
| 时间 | ISO 8601 UTC |
| 错误 | RFC 7807 Problem Details |

---

## 2. 端点清单

| # | Method | Path | 必需 | spec REQ |
|---|--------|------|:---:|----------|
| 1 | POST | `/api/v1/tasks` | ✓ | REQ-2 |
| 2 | GET  | `/api/v1/tasks/{id}` | ✓ | REQ-2 |
| 3 | GET  | `/api/v1/tasks` | ✓ | REQ-2 |
| 4 | POST | `/api/v1/tasks/{id}/cancel` | ✓ | REQ-2 |
| 5 | POST | `/api/v1/tasks/{id}/retry` | optional | REQ-2 |
| 6 | POST | `/api/v1/tasks:batch-pause` | optional | REQ-2 |
| 7 | DELETE | `/api/v1/tasks/completed` | optional | REQ-2 |
| 8 | GET  | `/api/v1/tasks/events?session={sid}` | ✓ | REQ-3 |
| 9 | GET  | `/api/v1/tasks/dlq` | optional | E2E-2 |

> 共 9 端点（4 必需 + 3 可选 + 2 事件/管理）

---

## 3. 端点契约

### 3.1 POST /api/v1/tasks

提交任务到队列。

**Request body**:
```json
{
  "capability": "asset_query | agent.run | tts | image_gen | ...",
  "payload": { "any": "object" },
  "priority": "low | normal | high",
  "user_id": "string (required when capability=agent.run)"
}
```

**Response 202 Accepted**:
```json
{
  "task_id": "0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6b",
  "status": "pending",
  "created_at": "2026-07-27T10:00:00Z"
}
```

**Response 503 Service Unavailable**（队列满）:
```json
{
  "type": "https://errors.aigc.dev/queue-full",
  "title": "Queue is full",
  "status": 503,
  "retry_after": 30
}
```
Headers: `Retry-After: 30`

**错误码**:
- 400 — payload 非法
- 401 — 未认证
- 503 — 队列满

---

### 3.2 GET /api/v1/tasks/{id}

查询单个任务。

**Path params**: `id` (uuid)

**Response 200 OK**:
```json
{
  "id": "0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6b",
  "status": "pending | queued | processing | completed | failed | cancelled | cancelling",
  "capability": "asset_query",
  "payload": {},
  "result": null,
  "error": null,
  "retry_count": 0,
  "created_at": "2026-07-27T10:00:00Z",
  "updated_at": "2026-07-27T10:00:01Z"
}
```

**错误码**:
- 404 — task 不存在

---

### 3.3 GET /api/v1/tasks

任务列表查询。

**Query params**:
- `status` (optional, multi) — 状态过滤
- `capability` (optional) — 能力过滤
- `from` / `to` (optional, ISO 8601) — 时间窗
- `limit` (default 50, max 200)
- `cursor` (optional) — 分页

**Response 200 OK**:
```json
{
  "items": [ { ...Task... } ],
  "next_cursor": "string | null",
  "total": 1234
}
```

---

### 3.4 POST /api/v1/tasks/{id}/cancel

取消任务（仅允许 pending/queued/processing）。

**Response 200 OK**:
```json
{
  "id": "...",
  "status": "cancelling",
  "updated_at": "..."
}
```

**错误码**:
- 409 — 任务状态不允许取消

---

### 3.5 POST /api/v1/tasks/{id}/retry

手动重试（仅允许 failed）。

**Response 202 Accepted**:
```json
{
  "id": "...",
  "status": "pending",
  "retry_count": 1
}
```

---

### 3.6 POST /api/v1/tasks:batch-pause

批量暂停匹配条件的任务。

**Request body**:
```json
{ "filter": { "capability": "tts", "status": "pending" } }
```

**Response 200 OK**:
```json
{ "paused_count": 42 }
```

---

### 3.7 DELETE /api/v1/tasks/completed

清理已完成任务（保留期 7 天硬上限见 INV-TQ-05）。

**Response 200 OK**:
```json
{ "deleted_count": 1024 }
```

---

### 3.8 GET /api/v1/tasks/events?session={sid}

SSE 事件流（5 类事件见 REQ-3）。

**事件格式**:
```
event: task.created
data: {"task_id":"...","capability":"...","created_at":"..."}

event: task.status_changed
data: {"task_id":"...","from":"processing","to":"completed","at":"..."}

event: task.progress
data: {"task_id":"...","progress":0.5,"at":"..."}

event: task.output
data: {"task_id":"...","chunk":"partial output text","at":"..."}

event: task.done
data: {"task_id":"...","status":"completed","result":{...},"at":"..."}
```

---

### 3.9 GET /api/v1/tasks/dlq

列出 DLQ 任务。

**Response 200 OK**:
```json
{
  "items": [ { ...Task with error+retry_count... } ],
  "total": 87
}
```

---

## 4. 状态机

7 状态合法转换：

```
pending → queued → processing → completed
                  → processing → failed
                  → processing → cancelling → cancelled
queued → cancelled (before worker pickup)
```

非法转换由 INV-TQ-01 保证拒绝。

---

## 5. 错误模型（RFC 7807）

所有 4xx/5xx 响应使用 Problem Details：

```json
{
  "type": "https://errors.aigc.dev/...",
  "title": "Human-readable summary",
  "status": 400,
  "detail": "Detailed explanation",
  "instance": "/api/v1/tasks/abc"
}
```

---

## 6. 测试骨架

测试文件位于 `tests/task_queue/`（V10 Implementer 阶段落地）：

- `test_models.py` — 状态机 + 校验
- `test_queue.py` — QueueManager 行为
- `test_api.py` — 4 必需端点契约

每个测试文件须对应至少 1 个 BDD 场景（见 spec.md）。
