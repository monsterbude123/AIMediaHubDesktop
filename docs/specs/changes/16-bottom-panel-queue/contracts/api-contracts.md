# API Contracts: 16-bottom-panel-queue

> **Change**: 16-bottom-panel-queue | **阶段**: contract
> **日期**: 2026-07-09
> **模式**: DELTA ONLY — **API 实现方 = 05-task-queue**，本 change = 纯消费方
> **🛑 时序硬门禁**: 05-task-queue 实施完成（Accept）前，本 change 不能进 Implement
> **关联**: [domain-models.md](domain-models.md) · [events.md](events.md) · [validation-rules.md](validation-rules.md) · [spec.md §6](../specs/queue-view/spec.md) · [proposal.md](../proposal.md) · [03-task-queue.md](../../../modules/03-task-queue.md)

---

## 0. 契约范围与责任划分

```
┌──────────────────────────────────────────────────────────────────┐
│ 责任分工（API 提供方 vs 消费方）                                    │
├──────────────────────────────────────────────────────────────────┤
│ 05-task-queue (实施方)              │ 16-bottom-panel-queue (本)   │
├─────────────────────────────────────┼────────────────────────────┤
│ ✅ Rust 后端实现                      │ ❌ 不写 Rust 代码            │
│ ✅ 数据库 schema (aigc_tasks)         │ ❌ 不改 schema              │
│ ✅ HTTP 端点 (5+ 端点, 见 §1)         │ ✅ 消费: API 客户端         │
│ ✅ SSE 协议 (4 事件, 见 §2)           │ ✅ 消费: EventSource Hook   │
│ ✅ Task / TaskStatus 域模型           │ ✅ 消费: import types       │
│ ✅ 状态机转换                         │ ✅ 消费: 不变更             │
│ ✅ 错误码 (301001-301005)             │ ✅ 消费: 错误处理           │
└─────────────────────────────────────┴────────────────────────────┘

🛑 05 实施前:
  - 本契约为「占位声明」，对齐 spec §6 + 03-task-queue.md §7
  - 路径前缀以 spec 假设为准（如 /api/tasks），如 05 实际不一致 → feedback-loop 回流
  - 16 实施时（本阶段不做）→ 必须先核对 05 实际 endpoint / SSE 格式
```

> **🛑 必读门禁**：05-task-queue 当前在 **Plan 阶段**。本契约 5+ 端点形状与 SSE 事件以 spec §6 假设为准，**05 实施后若路径/字段调整 → 走 feedback-loop**。

---

## 1. HTTP 端点契约（消费 05-task-queue）

> 本节定义 16 change **消费**的 5+ 端点。**实施方 = 05-task-queue**。

### 1.1 端点清单总览

| # | 方法 | 路径 | 用途 | 必需? | spec 引用 |
|---|------|------|------|:----:|----------|
| 1 | `GET` | `/api/tasks` | 拉取任务列表（status 过滤） | ✅ | spec §6 |
| 2 | `POST` | `/api/tasks/{id}/cancel` | 取消任务 | ✅ | spec §6 |
| 3 | `POST` | `/api/tasks/{id}/retry` | 重试失败任务 | ✅ | spec §6 |
| 4 | `POST` | `/api/tasks/{id}/pause` | 暂停任务（若 05 支持） | 🟡 可选 | spec §6 |
| 5 | `POST` | `/api/tasks/batch/pause` | 批量暂停（fallback 单任务循环） | 🟡 可选 | spec S6 |
| 6 | `DELETE` | `/api/tasks/completed` | 清除已完成（fallback 单任务循环） | 🟡 可选 | spec §6 |
| 7 | `GET` | `/api/tasks/{id}` | 单任务详情（用于查看结果/日志） | 🟡 可选 | spec §6 |
| 8 | `GET` | `/api/tasks/stream` | SSE 实时任务流 | ✅ | spec §6 + S2 |

> 路径假设以 spec §6 为准（精简形式，无 `/api/v1/aigc` 前缀）。**若 05 实施时采用 `/api/v1/aigc/tasks` 完整路径 → 走 feedback-loop**。

---

### 1.2 `GET /api/tasks` — 拉取任务列表

**实施方**: 05-task-queue | **消费方**: 16 `useQueueStore.fetchTasks`

#### 1.2.1 请求

```http
GET /api/tasks?status=running&status=pending&status=paused&limit=200 HTTP/1.1
Host: localhost:14321
Authorization: Bearer <session_token>  // 如启用 auth
```

#### 1.2.2 查询参数

| 参数 | 类型 | 必填 | 默认 | 说明 |
|------|------|:---:|------|------|
| `status` | `string[]` | ❌ | `[]`（全部状态） | 多值过滤：可重复 `?status=running&status=pending` |
| `limit` | `number` | ❌ | `200` | 最大返回数（spec §2.5 量级约束） |
| `offset` | `number` | ❌ | `0` | 分页 offset（spec §2.6 P1，MVP 不实现） |

#### 1.2.3 响应 200 OK

```json
{
  "tasks": [
    {
      "id": "task-008",
      "name": "图生图 · gen_01.png → AI 增强放大",
      "model": "SD XL",
      "status": "running",
      "priority": "normal",
      "progress": 78,
      "createdAt": "2026-07-09T21:50:00.000Z",
      "startedAt": "2026-07-09T21:50:30.000Z",
      "queuePosition": null
    },
    {
      "id": "task-005",
      "name": "风格迁移 · gen_05 → 动漫风格",
      "model": "SD Turbo",
      "status": "failed",
      "priority": "high",
      "progress": 0,
      "createdAt": "2026-07-09T21:47:00.000Z",
      "startedAt": "2026-07-09T21:47:15.000Z",
      "completedAt": "2026-07-09T21:48:30.000Z",
      "errorMessage": "OOM: VRAM exceeded (8GB)",
      "resultAssetId": null
    }
  ],
  "total": 42,
  "hasMore": false
}
```

#### 1.2.4 错误响应

| 状态码 | 含义 | 消费方处理 |
|--------|------|-----------|
| `400` | query 参数非法（如 `status=invalid`） | `useQueueStore.loadStatus='error'`, `error=msg` |
| `500` | 后端服务错误 | 同上 |
| `503` | 任务服务未就绪 | 渲染「任务服务暂时不可用」 + 重试按钮 |

#### 1.2.5 字段对齐

- 返回 Task 对象与 [domain-models.md §1.1](domain-models.md) 一致
- 字段命名：camelCase（前端消费友好）
- ISO 8601 时间戳字符串

---

### 1.3 `POST /api/tasks/{id}/cancel` — 取消任务

**实施方**: 05-task-queue | **消费方**: 16 `optimisticUpdate` + 调用 API + SSE 确认

#### 1.3.1 请求

```http
POST /api/tasks/task-008/cancel HTTP/1.1
Host: localhost:14321
```

无 body。

#### 1.3.2 响应 200 OK

```json
{
  "id": "task-008",
  "status": "cancelling",
  ... // 完整 Task 对象（status 已变更）
}
```

#### 1.3.3 错误响应

| 状态码 | 错误码 (03 §11) | 含义 | 消费方处理 |
|--------|----------------|------|-----------|
| `404` | `301001` | 任务不存在 | toast.error('任务不存在') + 不回滚 |
| `409` | `301002` / `301004` | 状态不允许取消 | `rollbackUpdate` + toast.error('任务已终态，无法取消') |
| `500` | — | 服务错误 | `rollbackUpdate` + toast.error('取消失败: {error}') |

#### 1.3.4 消费方时序（spec S3 + INV-003）

```
T+0ms    user 点击 [取消]
         ↓
T+0ms    useQueueStore.optimisticUpdate(id, { status: 'cancelling' })
         ↓
T+0ms    UI 立即显示 ⟳ + 按钮变 [取消中…] disabled
         ↓
T+50ms   fetch POST /api/tasks/{id}/cancel
         ↓
T+150ms  API 200 OK → 返回 { status: 'cancelling' }
         ↓
T+200ms  后端 SSE 推送 event: task.status { status: 'cancelled' }
         ↓
T+250ms  useQueueStore.upsertTask(SSE-pushed Task) → status='cancelled'

失败分支:
T+2500ms fetch 失败 → useQueueStore.rollbackUpdate(id, snapshot)
                 → toast.error('取消失败: {error}')
                 → UI 恢复 status='running'
```

---

### 1.4 `POST /api/tasks/{id}/retry` — 重试任务

**实施方**: 05-task-queue | **消费方**: 16 `optimisticUpdate` + 调用 API

#### 1.4.1 请求

```http
POST /api/tasks/task-005/retry HTTP/1.1
Host: localhost:14321
```

无 body。

#### 1.4.2 响应 200 OK

```json
{
  "id": "task-005",
  "status": "pending",
  "retryCount": 1,
  "createdAt": "2026-07-09T21:47:00.000Z", // 保持原始时间，不更新（spec S4）
  ... // 完整 Task 对象
}
```

#### 1.4.3 错误响应

| 状态码 | 错误码 | 含义 | 消费方处理 |
|--------|--------|------|-----------|
| `404` | `301001` | 任务不存在 | toast.error |
| `409` | `301002` | 任务非 failed 状态 | toast.error('仅失败任务可重试') |
| `429` | — | 重试限流（如 1 分钟内最多 5 次）| toast.error('操作过于频繁，请稍后再试') |

---

### 1.5 `POST /api/tasks/{id}/pause` — 暂停任务（可选）

**实施方**: 05-task-queue | **消费方**: 16 批量暂停（spec S6）

#### 1.5.1 请求

```http
POST /api/tasks/task-008/pause HTTP/1.1
```

无 body。

#### 1.5.2 响应 200 OK

```json
{ "id": "task-008", "status": "paused", ... }
```

#### 1.5.3 错误响应

| 状态码 | 含义 | 消费方处理 |
|--------|------|-----------|
| `404` | 任务不存在 | toast + 跳过 |
| `409` | 任务非 running 状态 | toast + 跳过 |

#### 1.5.4 行为契约

- 仅 `status='running'` 的任务可暂停
- 暂停后 status='paused'，可通过「重试」恢复（05 决定是否走 retry 端点或独立 resume 端点）
- **若 05 不实现此端点 → 16 实施时走 fallback：循环调用 `cancel` 替代（与用户确认）**

---

### 1.6 `POST /api/tasks/batch/pause` — 批量暂停（可选）

**实施方**: 05-task-queue | **消费方**: 16 「暂停全部」按钮（spec S6）

#### 1.6.1 请求

```http
POST /api/tasks/batch/pause HTTP/1.1
Content-Type: application/json

{
  "taskIds": ["task-001", "task-002", "task-003"]
}
```

#### 1.6.2 响应 200 OK

```json
{
  "succeeded": ["task-001", "task-002"],
  "failed": [
    { "id": "task-003", "code": "301002", "message": "任务已终态" }
  ]
}
```

#### 1.6.3 错误响应

| 状态码 | 含义 | 消费方处理 |
|--------|------|-----------|
| `400` | taskIds 为空 / 超过 100 个 | toast.error |
| `500` | 服务错误 | 全量回滚 + toast.error |

#### 1.6.4 Fallback（若 05 不实现批量端点）

```typescript
// 16 消费方实现 fallback
async function batchPause(taskIds: string[]): Promise<BatchResult> {
  const results = await Promise.allSettled(
    taskIds.map(id => fetch(`/api/tasks/${id}/pause`, { method: 'POST' }))
  );
  return {
    succeeded: results.map((r, i) => r.status === 'fulfilled' ? taskIds[i] : null).filter(Boolean),
    failed: results.map((r, i) => r.status === 'rejected' ? { id: taskIds[i], reason: r.reason } : null).filter(Boolean),
  };
}
```

---

### 1.7 `DELETE /api/tasks/completed` — 清除已完成（可选）

**实施方**: 05-task-queue | **消费方**: 16 「🗑 清除已完成」按钮

#### 1.7.1 请求

```http
DELETE /api/tasks/completed HTTP/1.1
```

无 body（清除所有 status='completed' 的任务）。

#### 1.7.2 响应 200 OK

```json
{ "deleted": 12 }
```

#### 1.7.3 Fallback

若 05 不提供批量端点 → 16 实施时走 fallback：`fetchTasks({ status: ['completed'], limit: 200 })` → 循环 `DELETE /api/tasks/{id}`（需 05 提供单任务删除端点，spec 未列出；**若 05 不提供 → 16 只显示清除按钮 disabled，标注「不支持此操作」**）。

---

### 1.8 `GET /api/tasks/{id}` — 单任务详情

**实施方**: 05-task-queue | **消费方**: 16 「查看结果」「查看日志」按钮

#### 1.8.1 请求

```http
GET /api/tasks/task-008 HTTP/1.1
```

#### 1.8.2 响应 200 OK

完整 Task 对象 + 额外字段：

```json
{
  "id": "task-008",
  "status": "completed",
  "resultAssetId": "asset-042",  // 用于跳 02 Lightbox
  "resultUrls": ["file:///path/to/output.png"],
  "logPath": "file:///logs/task-008.log",  // 12-bottom-panel-logs 消费
  ... // 完整 Task
}
```

#### 1.8.3 错误响应

| 状态码 | 含义 | 消费方处理 |
|--------|------|-----------|
| `404` | 任务不存在 | toast.error |

---

## 2. SSE 契约（消费 05-task-queue）

**实施方**: 05-task-queue（Rust Axum SSE）| **消费方**: 16 `useQueueSse` Hook

### 2.1 端点

```http
GET /api/tasks/stream HTTP/1.1
Host: localhost:14321
Accept: text/event-stream
```

### 2.2 事件格式

> 与 03-task-queue §7.2 对齐。事件名用 snake_case（如 `task_started`）或 camelCase（如 `task.started`），**由 05 实施时定**。本契约 2 种都列，05 实施后走 feedback-loop 删除不一致项。

#### 2.2.1 候选格式 A：snake_case（03-task-queue §7.2 原样）

```
event: task_started
data: {"task_id":"task-008","status":"processing"}

event: task_progress
data: {"task_id":"task-008","progress":45.0,"message":"Generating..."}

event: task_completed
data: {"task_id":"task-008","result":{"urls":[...],"file_paths":[...]}}

event: task_failed
data: {"task_id":"task-008","error":"Provider timeout after 3 retries"}
```

#### 2.2.2 候选格式 B：camelCase（与 16 spec §6 一致，前端友好）

```
event: task.created
data: {"taskId":"task-008","status":"running","name":"图生图 · ...","model":"SD XL","priority":"normal","createdAt":"..."}

event: task.progress
data: {"taskId":"task-008","progress":45}

event: task.status
data: {"taskId":"task-008","status":"paused"}

event: task.completed
data: {"taskId":"task-008","status":"completed","resultAssetId":"asset-042","completedAt":"..."}

event: task.failed
data: {"taskId":"task-008","status":"failed","errorMessage":"OOM","completedAt":"..."}
```

> **🛑 格式决策权属 05**：本契约 16 实施时以 05 实际产出为准。**消费方**需要兼容两种格式（用 `tryParse` 容忍）。

### 2.3 事件清单

| 事件名（snake_case） | 事件名（camelCase） | 触发时机 | Payload 字段 |
|---------------------|--------------------|---------|-------------|
| `task_started` | `task.created` / `task.started` | 新任务进入队列 / pending → running | `task_id/taskId, status, name?, model?` |
| `task_progress` | `task.progress` | 进度更新（Worker 推送） | `task_id/taskId, progress, message?` |
| `task_completed` | `task.completed` | 任务成功完成 | `task_id/taskId, status=completed, result?/resultAssetId?` |
| `task_failed` | `task.failed` | 任务失败 | `task_id/taskId, status=failed, error/errorMessage` |
| `task_status` | `task.status` | 通用状态变更（cancelling/cancelled/paused 等） | `task_id/taskId, status` |

### 2.4 消费方实现契约（16 实施侧）

```typescript
// src/hooks/useQueueSse.ts (新增)
export function useQueueSse(active: boolean): void {
  useEffect(() => {
    if (!active) return;  // INV-005: 仅 active=true 时订阅

    const es = new EventSource('/api/tasks/stream');

    es.addEventListener('task.created', (ev) => {
      const task = JSON.parse(ev.data) as Task;
      useQueueStore.getState().upsertTask(task);
    });

    es.addEventListener('task.progress', (ev) => {
      const { taskId, progress } = JSON.parse(ev.data);
      const task = useQueueStore.getState().tasks.get(taskId);
      if (task) {
        useQueueStore.getState().upsertTask({ ...task, progress });
      }
    });

    es.addEventListener('task.completed', (ev) => {
      const task = JSON.parse(ev.data) as Task;
      useQueueStore.getState().upsertTask(task);
    });

    es.addEventListener('task.failed', (ev) => {
      const task = JSON.parse(ev.data) as Task;
      useQueueStore.getState().upsertTask(task);
    });

    es.addEventListener('task.status', (ev) => {
      const { taskId, status } = JSON.parse(ev.data);
      const task = useQueueStore.getState().tasks.get(taskId);
      if (task) {
        useQueueStore.getState().upsertTask({ ...task, status });
      }
    });

    es.onopen = () => useQueueStore.getState().setSseConnected(true);
    es.onerror = () => {
      useQueueStore.getState().setSseConnected(false);
      // EventSource 自动重连，onerror 触发后浏览器会 retry
    };

    return () => {
      es.close();  // INV-005: 切 Tab 关闭 SSE
      useQueueStore.getState().setSseConnected(false);
    };
  }, [active]);
}
```

### 2.5 SSE 协议约束

| 约束 | 说明 |
|------|------|
| **Content-Type** | `text/event-stream` |
| **Keep-Alive** | 后端每 15s 发送 `:keepalive\n\n` 心跳 |
| **自动重连** | EventSource 浏览器原生；onerror 后默认 3s 重连 |
| **幂等** | `upsertTask` 保证事件重复不破坏状态 |
| **断线提示** | `sseConnected=false` 时 UI 显示「🔴 实时连接断开」指示器（可选） |

---

## 3. 消费方 API 客户端契约

### 3.1 客户端模块签名

```typescript
// src/api-client/queue.ts (新增)
import type { Task, TaskStatus } from '@shared/types/task';

export interface FetchTasksParams {
  status?: TaskStatus[];
  limit?: number;
}

export interface FetchTasksResponse {
  tasks: Task[];
  total: number;
  hasMore: boolean;
}

export interface BatchPauseResponse {
  succeeded: string[];
  failed: Array<{ id: string; code: string; message: string }>;
}

export const queueApi = {
  fetchTasks(params?: FetchTasksParams): Promise<FetchTasksResponse>;
  cancelTask(id: string): Promise<Task>;
  retryTask(id: string): Promise<Task>;
  pauseTask(id: string): Promise<Task>;
  batchPause(taskIds: string[]): Promise<BatchPauseResponse>;  // 走 batch 端点或 fallback
  deleteCompleted(): Promise<{ deleted: number }>;
  getTask(id: string): Promise<Task>;
};
```

### 3.2 fetchTasks 实现契约

```typescript
async function fetchTasks(params?: FetchTasksParams): Promise<FetchTasksResponse> {
  const search = new URLSearchParams();
  if (params?.status) {
    params.status.forEach(s => search.append('status', s));
  }
  if (params?.limit !== undefined) {
    search.set('limit', String(params.limit));
  }

  const res = await fetch(`/api/tasks?${search.toString()}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message ?? `HTTP ${res.status}`);
  }
  return res.json();
}
```

### 3.3 错误处理契约

| 场景 | API 客户端行为 | Store 行为 |
|------|---------------|-----------|
| 网络断开 (fetch reject) | 抛出 `Error('Network Error')` | `loadStatus='error'`, `error=msg` |
| 4xx (400/404/409) | 抛出 `Error(msg)` | 同上 |
| 5xx (500/503) | 抛出 `Error('Internal Server Error')` | 同上 + 显示 [重试] 按钮 |
| 超时 (AbortController 30s) | 抛出 `Error('Request timeout')` | 同上 |

### 3.4 认证契约（如启用）

- 所有 `/api/tasks/*` 请求需 `Authorization: Bearer <token>`
- Token 来自 Tauri 后端启动时分发（如 02 已建立 session 机制）
- **当前 MVP**: 16 假设无 auth（local desktop）；05 实施时确认

---

## 4. 契约测试骨架（Contract Tests）

> 每个 API 端点的 contract test 骨架见下。完整实现由 implementer 在 `src/__tests__/contracts/queueApi/` 中完成。

### 4.1 GET /api/tasks Contract Tests

```typescript
// src/__tests__/contracts/queueApi/fetchTasks.test.ts
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { queueApi } from '@api-client/queue';

describe('queueApi.fetchTasks API Contract', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    global.fetch = fetchMock as any;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetchTasks: should return tasks array on 200 (happy path)', async () => {
    // given: GET /api/tasks 返回 200 + tasks 数组
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        tasks: [
          { id: 'task-001', name: '...', status: 'running', progress: 50, ... },
          { id: 'task-002', name: '...', status: 'pending', progress: 0, ... },
        ],
        total: 2,
        hasMore: false,
      }),
    });

    // when: fetchTasks()
    const result = await queueApi.fetchTasks();

    // then: 返回 FetchTasksResponse
    expect(result.tasks).toHaveLength(2);
    expect(result.total).toBe(2);
    expect(result.hasMore).toBe(false);
  });

  it('fetchTasks: should pass status as multi-value query param', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200, json: async () => ({ tasks: [], total: 0, hasMore: false }),
    });

    await queueApi.fetchTasks({ status: ['running', 'pending'], limit: 50 });

    // then: URL 包含 status=running&status=pending&limit=50
    const calledUrl = fetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('status=running');
    expect(calledUrl).toContain('status=pending');
    expect(calledUrl).toContain('limit=50');
  });

  it('fetchTasks: should throw Error on 500', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 500, statusText: 'Internal Server Error',
      json: async () => ({ message: 'DB connection lost' }),
    });

    await expect(queueApi.fetchTasks()).rejects.toThrow('DB connection lost');
  });

  it('fetchTasks: should throw Error on 400 (invalid status filter)', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 400,
      json: async () => ({ message: 'Invalid status: invalid' }),
    });

    await expect(queueApi.fetchTasks({ status: ['invalid'] as any })).rejects.toThrow('Invalid status');
  });
});
```

### 4.2 POST /api/tasks/{id}/cancel Contract Tests

```typescript
// src/__tests__/contracts/queueApi/cancelTask.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { queueApi } from '@api-client/queue';

describe('queueApi.cancelTask API Contract', () => {
  beforeEach(() => {
    global.fetch = vi.fn() as any;
  });

  it('cancelTask: should return Task with status=cancelling on 200 (happy path)', async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ id: 'task-008', status: 'cancelling', ... }),
    });

    const task = await queueApi.cancelTask('task-008');

    expect(task.id).toBe('task-008');
    expect(task.status).toBe('cancelling');
  });

  it('cancelTask: should throw Error on 404 (task not found)', async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: false, status: 404,
      json: async () => ({ code: '301001', message: '任务不存在' }),
    });

    await expect(queueApi.cancelTask('task-999')).rejects.toThrow('任务不存在');
  });

  it('cancelTask: should throw Error on 409 (status not allowed)', async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: false, status: 409,
      json: async () => ({ code: '301002', message: '任务已终态，无法取消' }),
    });

    await expect(queueApi.cancelTask('task-005')).rejects.toThrow('无法取消');
  });
});
```

### 4.3 POST /api/tasks/{id}/retry Contract Tests

```typescript
// src/__tests__/contracts/queueApi/retryTask.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { queueApi } from '@api-client/queue';

describe('queueApi.retryTask API Contract', () => {
  beforeEach(() => { global.fetch = vi.fn() as any; });

  it('retryTask: should return Task with status=pending on 200 (happy path)', async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ id: 'task-005', status: 'pending', retryCount: 1, createdAt: '2026-07-09T21:47:00.000Z', ... }),
    });

    const task = await queueApi.retryTask('task-005');

    expect(task.status).toBe('pending');
    expect(task.retryCount).toBe(1);
    // createdAt 不更新（spec S4）
  });

  it('retryTask: should throw Error on 409 (task not in failed state)', async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: false, status: 409,
      json: async () => ({ code: '301002', message: '仅失败任务可重试' }),
    });

    await expect(queueApi.retryTask('task-001')).rejects.toThrow('仅失败任务可重试');
  });
});
```

### 4.4 POST /api/tasks/batch/pause Contract Tests

```typescript
// src/__tests__/contracts/queueApi/batchPause.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { queueApi } from '@api-client/queue';

describe('queueApi.batchPause API Contract', () => {
  beforeEach(() => { global.fetch = vi.fn() as any; });

  it('batchPause: should return succeeded/failed split on 200 (happy path)', async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({
        succeeded: ['task-001', 'task-002'],
        failed: [{ id: 'task-003', code: '301002', message: '任务已终态' }],
      }),
    });

    const result = await queueApi.batchPause(['task-001', 'task-002', 'task-003']);

    expect(result.succeeded).toEqual(['task-001', 'task-002']);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0].id).toBe('task-003');
  });

  it('batchPause: should throw Error on 400 (empty taskIds)', async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: false, status: 400,
      json: async () => ({ message: 'taskIds must not be empty' }),
    });

    await expect(queueApi.batchPause([])).rejects.toThrow('empty');
  });
});
```

### 4.5 SSE EventSource Contract Tests

```typescript
// src/__tests__/contracts/queueApi/sse.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useQueueStore } from '@stores/queueStore';

describe('useQueueSse EventSource Contract', () => {
  let mockEventSource: any;

  beforeEach(() => {
    useQueueStore.setState({
      tasks: new Map(), sseConnected: false, loadStatus: 'idle', error: null,
    });
    mockEventSource = {
      addEventListener: vi.fn(),
      close: vi.fn(),
      onopen: null,
      onerror: null,
    };
    global.EventSource = vi.fn(() => mockEventSource) as any;
  });

  it('SSE: should call upsertTask on task.created event', () => {
    // given: useQueueSse 挂载
    // when: EventSource 触发 task.created 事件
    // then: useQueueStore.upsertTask 被调用，task 出现在 tasks Map

    // 实现略: 模拟渲染 hook → 触发 EventSource mock → 调用 listener
  });

  it('SSE: should call upsertTask on task.progress event (camelCase)', () => {
    // given: tasks 含 task-008, progress=50
    // when: SSE 推送 task.progress { taskId: 'task-008', progress: 75 }
    // then: tasks.get('task-008').progress === 75
  });

  it('SSE: should set sseConnected=true on open', () => {
    // when: EventSource.onopen 触发
    // then: useQueueStore.sseConnected === true
  });

  it('SSE: should set sseConnected=false on error', () => {
    // when: EventSource.onerror 触发
    // then: useQueueStore.sseConnected === false
  });

  it('SSE: should close EventSource on unmount (INV-005)', () => {
    // given: useQueueSse 挂载
    // when: 组件卸载 (cleanup 函数触发)
    // then: EventSource.close() 被调用，sseConnected=false
  });
});
```

---

## 5. 三栏对照（Spec ↔ API ↔ Validation）

| Spec 引用 | API 端点 | Validation |
|----------|---------|------------|
| S1（拉取）| `GET /api/tasks?status=running&status=pending` | status 枚举校验；limit ≤ 200 |
| S2（SSE 实时）| `GET /api/tasks/stream` | 事件名枚举；payload 字段必填 |
| S3（取消）| `POST /api/tasks/{id}/cancel` | id 非空；4xx/5xx 错误处理 |
| S4（重试）| `POST /api/tasks/{id}/retry` | 同上 |
| S5（联动）| 复用 `panelStore` + `layoutStore` | 10-app-shell 契约 |
| S6（批量暂停）| `POST /api/tasks/batch/pause` | taskIds 长度 1-100 |
| S7（空数据）| `GET /api/tasks` 返回 `tasks: []` | `loadStatus='ready' && error=null && tasks.size=0` |
| S8（取消失败）| `POST /api/tasks/{id}/cancel` 5xx | rollbackUpdate + toast.error |

---

## 6. 责任划分与门禁

| 项目 | 05-task-queue 责任 | 16-bottom-panel-queue 责任 |
|------|--------------------|-----------------------------|
| API 端点实现 | ✅ Rust Axum handlers | ❌ 不实现 |
| SSE 协议 | ✅ Rust 推流 | ❌ 不实现 |
| Task 数据模型 | ✅ TypeScript types 输出 | ✅ 消费 |
| API 客户端 | ❌ 不写 | ✅ `src/api-client/queue.ts` |
| EventSource Hook | ❌ 不写 | ✅ `src/hooks/useQueueSse.ts` |
| 乐观更新 | ❌ 不写 | ✅ `useQueueStore.optimisticUpdate` |
| 批量操作 UI | ❌ 不写 | ✅ 「暂停全部」按钮 → 调 batch 端点 |
| 错误处理 | ✅ 5xx/4xx + 错误码 | ✅ toast + rollback |
| 联调测试 | ✅ E2E | ✅ 集成测试 mock 05 API |
| 文档维护 | ✅ 05 contracts 更新 | ✅ 16 contracts 引用 |

### 6.1 联调时序

```
05-task-queue Accept (后端就位)
  ↓
16-bottom-panel-queue Implement 启动
  ↓
步骤 1: 联调测试 — 用真后端跑通所有端点
  ↓
步骤 2: 漂移检测 — 比对 16 实际请求/响应与本契约
  ↓
步骤 3: 漂移发现 → feedback-loop 回流 spec-writer + contract-writer
  ↓
步骤 4: contract test 全部 PASS
  ↓
16 Accept
```

### 6.2 🛑 硬门禁

```
05-task-queue 实施未完成 (Accept 未通过)
  → 16-bottom-panel-queue 不进入 Implement
  → 即使契约已锁定也不允许实施

本契约当前状态: DRAFT (LOCKED, 等待 05 实施反馈)
  → 05 实施后若接口漂移 → 走 feedback-loop
  → 05 实施后若接口一致 → 本契约升级为 APPROVED
```

---

## 7. 错误码映射表（消费 05-task-queue）

| 05 错误码 (03 §11) | HTTP 状态 | 含义 | 16 消费方处理 |
|---------------------|----------|------|--------------|
| `301001` | 404 | 任务不存在 | toast.error('任务不存在') + 不回滚乐观更新 |
| `301002` | 409 | 状态不允许此操作 | `rollbackUpdate` + toast.error('任务已终态') |
| `301003` | 503 | 任务池已满 | toast.warn('任务池已满，请稍后重试') |
| `301004` | 409 | 取消失败（终态） | `rollbackUpdate` + toast.error('取消失败: 任务已终态') |
| `301005` | 400 | 任务提交参数校验失败 | toast.error（消费方不涉及提交，但保留映射）|
| — | 429 | 重试限流 | toast.warn('操作过于频繁') |
| — | 500 | 服务错误 | `rollbackUpdate` + toast.error('Internal Server Error') |
| — | 503 | 服务未就绪 | 渲染「任务服务暂时不可用」 + [重试] 按钮 |

---

## 8. 去重声明

经 doc-map-manager 查询验证（grep + glob 等价查询，**不读 SQLite `docs/.docmap/docmap.db`**）：

| API / 端点 | 查询结果 |
|------------|---------|
| `GET /api/tasks` | ✅ 03-task-queue §7 有完整设计（路径以 `/api/v1/aigc/tasks` 形式），16 spec §6 假设为 `/api/tasks`，**与 05 实施时定** |
| `POST /api/tasks/{id}/cancel` | ✅ 03-task-queue §7 有 |
| `POST /api/tasks/{id}/retry` | ✅ 对应 03 §7 的 `/resume`（语义差异待 05 实施确认） |
| `GET /api/tasks/stream` SSE | ✅ 03 §7.2 有 4 事件定义 |
| `Task` / `TaskStatus` | ✅ 03 §3-4 + 16 spec §6.1 一致 |
| `queueApi` 模块 | ✅ 无既有实现 |
| `useQueueSse` Hook | ✅ 无既有实现 |

> ⚠️ **路径差异提醒**：03 §7 用 `/api/v1/aigc/tasks`（带版本前缀），16 spec §6 假设 `/api/tasks`（无前缀）。**05 实施时定**，16 消费方按 05 实际路径调整 `queueApi` 内部 fetch URL。

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始版本：5 必需端点 + 3 可选端点 + SSE 4-5 事件 + 错误码映射 + 责任划分表 + contract test 骨架 5 组 |
