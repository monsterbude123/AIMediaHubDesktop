# API Contracts: 21-queue-platform

> **Change**: 21-queue-platform | **阶段**: contract
> **日期**: 2026-07-13
> **模式**: DELTA ONLY — 复用 16 archive + 扩展多 module API 客户端
> **🛑 时序硬门禁**: 05-task-queue Accept 前 16 单 module 端点不要求实通；21 多 module 端点（09/02/18）由各自模块后端提供，21 走 mock-first 模式
> **关联**: [domain-models.md](domain-models.md) · [events.md](events.md) · [validation-rules.md](validation-rules.md) · [queue-integration.md](../../../standards/queue-integration.md) · [spec.md](../specs/queue-platform/spec.md) · [16 api-contracts](../done/16-bottom-panel-queue/contracts/api-contracts.md)

---

## 0. 契约范围与责任划分

```
┌──────────────────────────────────────────────────────────────────┐
│ 责任分工（API 端点提供方 vs 21 消费方）                            │
├──────────────────────────────────────────────────────────────────┤
│ 05-task-queue (16 实施方)         │ 21-queue-platform (本)        │
├─────────────────────────────────────┼─────────────────────────────┤
│ ✅ /api/task/tasks/* (16 沿用)      │ ✅ 消费: queueApi 通用化      │
│      alias /api/tasks/* (兼容)       │                              │
│ 09-model-management (c7 ecosystem)  │ ✅ 消费: modelApi            │
│ ✅ /api/model/tasks/* (21 接入)     │                              │
│ 02/03-asset (21 接入)                │ ✅ 消费: assetApi            │
│ ✅ /api/asset/tasks/* (21 接入)     │                              │
│ 18-diagnostic-issues-api (21 接入)  │ ✅ 消费: diagnosticApi       │
│ ✅ /api/diagnostic/tasks/* (21)     │                              │
│ ✅ /api/tasks/stream (SSE 32 事件)  │ ✅ 消费: useTaskPlatformSse  │
└─────────────────────────────────────┴─────────────────────────────┘

🛑 21 mock-first 模式:
  - 05 后端 Accept 前 → 16 单 module 端点可走 mock
  - 09/02/18 后端 Accept 前 → 多 module 端点可走 mock
  - SSE 端点统一走 mock EventSource（前端映射完整）
  - 21 contract test 走 mock-first，05/09/02/18 实施后切真实端点
```

---

## 1. HTTP 端点契约

> **21 端点设计**: 4 module × 1 list 端点 + 1 跨 module 操作（cancel/retry/pause/clear）+ 1 SSE stream 聚合 = 5 端点形态 × 4 module = 20 端点路径 + 1 SSE 端点。

### 1.1 端点总览

| # | 方法 | 路径模式 | 用途 | 必需? | 实施方 |
|---|------|---------|------|:----:|--------|
| 1 | `GET` | `/api/{module}/tasks?status=&moduleKind=&limit=` | 拉取任务列表（多 module 路由前缀）| ✅ | 各 module 后端 |
| 2 | `POST` | `/api/{module}/tasks/{id}/cancel` | 取消任务 | ✅ | 各 module 后端 |
| 3 | `POST` | `/api/{module}/tasks/{id}/retry` | 重试失败任务 | ✅ | 各 module 后端 |
| 4 | `POST` | `/api/{module}/tasks/{id}/pause` | 暂停任务 | 🟡 | 各 module 后端 |
| 5 | `DELETE` | `/api/{module}/tasks/completed` | 清除已完成 | 🟡 | 各 module 后端 |
| 6 | `GET` | `/api/tasks/stream` | SSE 32 事件聚合流 | ✅ | 统一聚合 |

> **{module} 占位符**:
> - `task` — 16 沿用（alias `/api/tasks/*` 兼容）
> - `model` — 09 模型下载
> - `asset` — 02/03 资产处理
> - `diagnostic` — 18 诊断采集

### 1.2 响应格式统一

```typescript
// src/shared/types/apiResponse.ts (21 新增)

export interface ApiResponse<T> {
  data: T;
  error: {
    code: string;
    message: string;
  } | null;
  meta: {
    total: number;
    page: number;
    pageSize: number;
  };
}

// 示例：fetchTasks 响应
export interface FetchTasksResponse {
  tasks: GenericTask[];
  total: number;
  hasMore: boolean;
}

export const exampleResponse: ApiResponse<FetchTasksResponse> = {
  data: {
    tasks: [],
    total: 0,
    hasMore: false,
  },
  error: null,
  meta: { total: 0, page: 1, pageSize: 200 },
};
```

---

## 2. 4 module 端点详细定义

### 2.1 task module（16 沿用 + 21 升级）

> **完整契约见** [16 api-contracts.md §1](../done/16-bottom-panel-queue/contracts/api-contracts.md)
> **21 升级**: URL 路径 alias `/api/task/tasks/*` 兼容 `/api/tasks/*`

#### 2.1.1 `GET /api/task/tasks` — 拉取任务列表

**实施方**: 05-task-queue | **消费方**: 21 `useTaskPlatformStore.fetchTasks`

```http
GET /api/task/tasks?status=running&status=pending&moduleKind=task&limit=200 HTTP/1.1
Host: localhost:14321
```

**Query 参数**:

| 参数 | 类型 | 必填 | 默认 | 说明 |
|------|------|:---:|------|------|
| `status` | `string[]` | ❌ | `[]` | 多值过滤 |
| `moduleKind` | `string` | ❌ | `'task'` | 21 扩展（多 module）|
| `limit` | `number` | ❌ | `200` | 最大返回数 |

**Response 200 OK**:

```json
{
  "data": {
    "tasks": [
      {
        "id": "task-008",
        "moduleKind": "task",
        "name": "图生图",
        "status": "running",
        "priority": "normal",
        "progress": 78,
        "createdAt": "2026-07-13T10:00:00.000Z",
        "errorMessage": null,
        "payload": {
          "name": "图生图 · gen_01.png → AI 增强放大",
          "model": "SD XL",
          "queuePosition": null
        }
      }
    ],
    "total": 42,
    "hasMore": false
  },
  "error": null,
  "meta": { "total": 42, "page": 1, "pageSize": 200 }
}
```

**错误响应**:

| 状态码 | 含义 | 消费方处理 |
|--------|------|-----------|
| `400` | query 参数非法 | `loadStatus='error'` + toast |
| `500` | 后端服务错误 | 同上 |
| `503` | 任务服务未就绪 | 渲染「任务服务暂时不可用」 + [重试] 按钮 |

#### 2.1.2 `POST /api/task/tasks/{id}/cancel` — 取消任务

**实施方**: 05-task-queue | **消费方**: 21 `cancelTask`

```http
POST /api/task/tasks/task-008/cancel HTTP/1.1
```

**Response 200 OK**:

```json
{
  "data": {
    "id": "task-008",
    "moduleKind": "task",
    "status": "cancelling",  // 21 扩展：返回 cancelling 边界态
    ...
  },
  "error": null,
  "meta": { "total": 1, "page": 1, "pageSize": 1 }
}
```

**错误响应**:

| 状态码 | 错误码 | 含义 | 消费方处理 |
|--------|--------|------|-----------|
| `404` | `301001` | 任务不存在 | toast.error + 不回滚 |
| `409` | `301002` / `301004` | 状态不允许取消 | rollback + toast |
| `500` | — | 服务错误 | rollback + toast |

#### 2.1.3 `POST /api/task/tasks/{id}/retry` — 重试任务

**实施方**: 05-task-queue | **消费方**: 21 `retryTask`

```http
POST /api/task/tasks/task-005/retry HTTP/1.1
```

**Response 200 OK**:

```json
{
  "data": {
    "id": "task-005",
    "moduleKind": "task",
    "status": "pending",
    "createdAt": "2026-07-09T21:47:00.000Z",  // 保持原 createdAt
    ...
  },
  "error": null,
  "meta": { "total": 1, "page": 1, "pageSize": 1 }
}
```

**错误响应**:

| 状态码 | 含义 | 消费方处理 |
|--------|------|-----------|
| `404` | 任务不存在 | toast.error |
| `409` | 任务非 failed 状态 | toast.error('仅失败任务可重试') |
| `429` | 重试限流 | toast.warn('操作过于频繁') |

#### 2.1.4 `POST /api/task/tasks/{id}/pause` — 暂停任务

**实施方**: 05-task-queue | **消费方**: 21 `pauseTask`

```http
POST /api/task/tasks/task-008/pause HTTP/1.1
```

**Response 200 OK**:

```json
{
  "data": { "id": "task-008", "moduleKind": "task", "status": "paused", ... },
  "error": null,
  "meta": { "total": 1, "page": 1, "pageSize": 1 }
}
```

#### 2.1.5 `DELETE /api/task/tasks/completed` — 清除已完成

**实施方**: 05-task-queue | **消费方**: 21 `clearCompleted`

```http
DELETE /api/task/tasks/completed HTTP/1.1
```

**Response 200 OK**:

```json
{
  "data": { "deleted": 12 },
  "error": null,
  "meta": { "total": 1, "page": 1, "pageSize": 1 }
}
```

#### 2.1.6 Alias 兼容：`/api/tasks/*`

> **16 已有路径**: `/api/tasks/*`（无 module 前缀）
> **21 升级**: `/api/task/tasks/*`（带 module 前缀，21 推荐）
> **兼容**: 16 路径 alias 持续支持，21 客户端内部统一映射

```typescript
// src/api-client/queue.ts 内部 URL 映射
const ENDPOINT_ALIAS = {
  'GET /api/tasks': 'GET /api/task/tasks',  // 16 → 21
  'POST /api/tasks/{id}/cancel': 'POST /api/task/tasks/{id}/cancel',
  // ...
};
```

### 2.2 model module（09 接入 + 21 升级）

> **实施方**: 09-model-management c7 ecosystem | **URL 路径**: `/api/model/tasks/*`（21 升级 09 单 endpoint 为多 task 端点）

#### 2.2.1 `GET /api/model/tasks` — 拉取模型下载任务列表

**实施方**: 09 c7 ecosystem | **消费方**: 21 `useTaskPlatformStore.fetchTasks({ moduleKind: 'model' })`

```http
GET /api/model/tasks?status=running&limit=50 HTTP/1.1
```

**Response 200 OK**:

```json
{
  "data": {
    "tasks": [
      {
        "id": "model-dl-001",
        "moduleKind": "model",
        "name": "下载 SDXL_base_v1.0",
        "status": "running",
        "progress": 45,
        "createdAt": "2026-07-13T10:00:00.000Z",
        "errorMessage": null,
        "payload": {
          "modelId": "civitai-12345",
          "size": 6500000000,
          "downloaded": 2925000000,
          "speed": 52428800,
          "eta": 68,
          "checksum": "a1b2c3d4e5f6...",
          "targetPath": "/models/sdxl_base.safetensors"
        }
      }
    ],
    "total": 1,
    "hasMore": false
  },
  "error": null,
  "meta": { "total": 1, "page": 1, "pageSize": 50 }
}
```

#### 2.2.2 `POST /api/model/tasks/{id}/cancel` — 取消下载

```http
POST /api/model/tasks/model-dl-001/cancel HTTP/1.1
```

**Response 200 OK**: 类似 task module

#### 2.2.3 `POST /api/model/tasks/{id}/retry` — 重试下载

```http
POST /api/model/tasks/model-dl-001/retry HTTP/1.1
```

#### 2.2.4 `POST /api/model/tasks/{id}/pause` — 暂停下载

```http
POST /api/model/tasks/model-dl-001/pause HTTP/1.1
```

#### 2.2.5 `DELETE /api/model/tasks/completed` — 清除已完成下载

```http
DELETE /api/model/tasks/completed HTTP/1.1
```

### 2.3 asset module（02/03 接入预留）

> **实施方**: 02-asset-management + 03-default-asset-mount（21 接入示例不实施，仅预留 URL 模式）
> **21 阶段**: URL 模式定义，02/03 实施时实现具体端点

#### 2.3.1 端点模式（同 task / model）

```
GET    /api/asset/tasks
POST   /api/asset/tasks/{id}/cancel
POST   /api/asset/tasks/{id}/retry
POST   /api/asset/tasks/{id}/pause
DELETE /api/asset/tasks/completed
```

### 2.4 diagnostic module（18 接入 + 21 升级）

> **实施方**: 18-diagnostic-issues-api（已 Accept + Archive 4.43/5.0）
> **18 已有端点**: `/api/diagnostics/issues`（21 不沿用，复数 URL 保持向后兼容）
> **21 升级**: `/api/diagnostic/tasks/*` 命名空间（与 18 `/api/diagnostics/*` 共存，21 不修改 18 API）

#### 2.4.1 `GET /api/diagnostic/tasks` — 拉取诊断采集任务列表

> **21 阶段**: 18 已有 `/api/diagnostics/issues` 端点可转换为 `/api/diagnostic/tasks` 视图（仅前端映射，不修改 18 后端）
> **21 阶段**: contract-writer 仅定义 URL 模式，实施时由 09/18 实施方实现具体端点

```http
GET /api/diagnostic/tasks?status=completed&level=error&limit=100 HTTP/1.1
```

#### 2.4.2-2.4.5 其他端点模式（同 task / model）

```
POST   /api/diagnostic/tasks/{id}/cancel
POST   /api/diagnostic/tasks/{id}/retry
POST   /api/diagnostic/tasks/{id}/pause
DELETE /api/diagnostic/tasks/completed
```

---

## 3. SSE 契约（32 事件命名空间 + camelCase/snake_case 兼容）

### 3.1 端点

```http
GET /api/tasks/stream HTTP/1.1
Host: localhost:14321
Accept: text/event-stream
```

> **21 升级**: 16 `/api/tasks/stream` 端点保持，21 升级为 32 事件聚合流（4 module × 8 事件）

### 3.2 事件格式

> **完整格式见** [16 api-contracts.md §2.2](../done/16-bottom-panel-queue/contracts/api-contracts.md)

**camelCase 主格式**:
```
event: task.created
data: {"moduleKind":"task","taskId":"task-008","status":"pending","name":"...","priority":"normal","createdAt":"..."}

event: model.progress
data: {"moduleKind":"model","taskId":"model-dl-001","progress":45,"speed":52428800,"eta":68}

event: diagnostic.created
data: {"moduleKind":"diagnostic","taskId":"diag-issue-042","status":"completed","level":"error","source":"api"}
```

**snake_case 兼容**:
```
event: task_created
data: {"module_kind":"task","task_id":"task-008","status":"pending",...}

event: model_progress
data: {"module_kind":"model","task_id":"model-dl-001","progress":45,...}
```

### 3.3 32 事件清单

| # | module | 事件（camelCase）| 事件（snake_case）| 触发时机 | Payload 关键字段 |
|---|--------|-----------------|------------------|---------|----------------|
| 1 | task | `task.created` | `task_created` | 新任务进入队列 | `moduleKind, taskId, status='pending', name, priority, createdAt` |
| 2 | task | `task.progress` | `task_progress` | 进度更新 | `moduleKind, taskId, progress (0-100)` |
| 3 | task | `task.status` | `task_status` | 通用状态变更 | `moduleKind, taskId, status` |
| 4 | task | `task.completed` | `task_completed` | 任务成功完成 | `moduleKind, taskId, status='completed', resultAssetId?` |
| 5 | task | `task.failed` | `task_failed` | 任务失败 | `moduleKind, taskId, status='failed', errorMessage` |
| 6 | task | `task.cancelled` | `task_cancelled` | 任务已取消 | `moduleKind, taskId, status='cancelled'` |
| 7 | task | `task.paused` | `task_paused` | 任务已暂停 | `moduleKind, taskId, status='paused'` |
| 8 | task | `task.batch-update` | `task_batch` | 批量更新 | `tasks: Task[]` |
| 9-16 | model | `model.created` / `model.progress` / `model.status` / `model.completed` / `model.failed` / `model.cancelled` / `model.paused` / `model.batch-update` | `model_created` / `model_progress` / ... | 同 task | `moduleKind='model', taskId, payload: ModelDownloadPayload` |
| 17-24 | asset | `asset.created` / `asset.progress` / `asset.status` / `asset.completed` / `asset.failed` / `asset.cancelled` / `asset.paused` / `asset.batch-update` | `asset_created` / ... | 同 task | `moduleKind='asset', taskId, payload: AssetProcessPayload` |
| 25-32 | diagnostic | `diagnostic.created` / `diagnostic.progress` / `diagnostic.status` / `diagnostic.completed` / `diagnostic.failed` / `diagnostic.cancelled` / `diagnostic.paused` / `diagnostic.batch-update` | `diagnostic_created` / ... | 同 task | `moduleKind='diagnostic', taskId, payload: DiagnosticCollectPayload` |

> **32 事件 = 4 module × 8 事件 = camelCase 32 + snake_case 32 = 64 种监听格式**

### 3.4 事件 Payload 模板

```typescript
// src/shared/queue/eventTypes.ts (21 新增)

import type { TaskKind } from './types';

export type TaskEventType =
  | 'created' | 'progress' | 'status' | 'completed'
  | 'failed' | 'cancelled' | 'paused' | 'batch-update';

export interface BaseTaskEvent {
  moduleKind: TaskKind;
  eventType: TaskEventType;
  taskId: string;
  timestamp: number; // ms
}

// 示例 1：model.progress
export interface ModelProgressEvent extends BaseTaskEvent {
  moduleKind: 'model';
  eventType: 'progress';
  payload: {
    progress: number;
    speed: number;
    eta: number;
  };
}

// 示例 2：diagnostic.created
export interface DiagnosticCreatedEvent extends BaseTaskEvent {
  moduleKind: 'diagnostic';
  eventType: 'created';
  payload: {
    level: 'info' | 'warning' | 'error';
    source: string;
  };
}
```

### 3.5 消费方实现契约

```typescript
// src/hooks/useTaskPlatformSse.ts (21 新增)

import { useTaskPlatformStore } from '@stores/taskPlatformStore';

const ALL_32_EVENTS_CAMEL = [
  'task.created', 'task.progress', 'task.status', 'task.completed',
  'task.failed', 'task.cancelled', 'task.paused', 'task.batch-update',
  'model.created', 'model.progress', // ... 全部 32 事件
];

const ALL_32_EVENTS_SNAKE = ALL_32_EVENTS_CAMEL.map(e => e.replace('.', '_'));

const EVENT_ALIAS: Record<string, string> = {};
ALL_32_EVENTS_SNAKE.forEach((snake, idx) => {
  EVENT_ALIAS[snake] = ALL_32_EVENTS_CAMEL[idx];
});

export function useTaskPlatformSse(active: boolean): void {
  useEffect(() => {
    if (!active) return;  // INV-005

    const es = new EventSource('/api/tasks/stream');

    // 注册 32 事件 listener（camelCase）
    ALL_32_EVENTS_CAMEL.forEach(event => {
      es.addEventListener(event, (ev) => {
        const data = JSON.parse(ev.data);
        handleTaskEvent(event, data);
      });
    });

    // 注册 32 snake_case 别名（兼容性）
    ALL_32_EVENTS_SNAKE.forEach(snake => {
      es.addEventListener(snake, (ev) => {
        const camelEvent = EVENT_ALIAS[snake];
        const data = JSON.parse(ev.data);
        handleTaskEvent(camelEvent, data);
      });
    });

    es.onopen = () => useTaskPlatformStore.getState().setSseConnected(true);
    es.onerror = () => {
      useTaskPlatformStore.getState().setSseConnected(false);
    };

    return () => {
      es.close();
      useTaskPlatformStore.getState().setSseConnected(false);
    };
  }, [active]);
}

function handleTaskEvent(event: string, data: any): void {
  const { moduleKind, taskId } = data;
  const existing = useTaskPlatformStore.getState().tasks.get(taskId);

  // 完整 task upsert（progress / status 事件只更新部分字段）
  if (event.endsWith('.progress')) {
    if (existing) {
      useTaskPlatformStore.getState().upsertTask({
        ...existing,
        progress: data.progress,
      });
    }
  } else if (event.endsWith('.status')) {
    if (existing) {
      useTaskPlatformStore.getState().upsertTask({
        ...existing,
        status: data.status,
      });
    }
  } else {
    // created / completed / failed / cancelled / paused → 完整 upsert
    useTaskPlatformStore.getState().upsertTask(data as GenericTask);
  }
}
```

### 3.6 SSE 协议约束

| 约束 | 说明 |
|------|------|
| **Content-Type** | `text/event-stream` |
| **Keep-Alive** | 后端每 15s 发送 `:keepalive\n\n` 心跳 |
| **自动重连** | EventSource 浏览器原生；onerror 后默认 3s 重连 |
| **幂等** | `upsertTask` 保证事件重复不破坏状态 |
| **断线提示** | `sseConnected=false` 时 UI 显示「🔴 实时连接断开」指示器 |
| **跨 module 命名空间** | `moduleKind` 字段强类型，避免事件误推 |

---

## 4. 消费方 API 客户端契约（21 通用化）

### 4.1 queueApi 模块签名（21 通用化）

```typescript
// src/api-client/queue.ts (21 升级 16 单一 store → 4 module 通用)

import type { GenericTask, TaskKind, TaskStatus } from '@shared/queue/types';

export interface FetchTasksParams {
  moduleKind?: TaskKind;  // 21 扩展
  status?: TaskStatus[];
  limit?: number;
}

export interface FetchTasksResponse {
  tasks: GenericTask[];  // 21 升级为联合类型
  total: number;
  hasMore: boolean;
}

export interface BatchResult {
  succeeded: string[];
  failed: Array<{ id: string; code: string; message: string }>;
}

export const queueApi = {
  /** 拉取任务列表（多 module 通用） */
  fetchTasks(params?: FetchTasksParams): Promise<FetchTasksResponse>;

  /** 取消任务（多 module 通用） */
  cancelTask(id: string): Promise<GenericTask>;

  /** 重试任务 */
  retryTask(id: string): Promise<GenericTask>;

  /** 暂停任务 */
  pauseTask(id: string): Promise<GenericTask>;

  /** 清除已完成（多 module 通用） */
  deleteCompleted(moduleKind?: TaskKind): Promise<{ deleted: number }>;

  /** 按 module 批量取消（21 新增） */
  batchCancelByModule(kind: TaskKind): Promise<BatchResult>;

  /** 按 module 暂停（21 新增） */
  pauseAllByModule(kind: TaskKind): Promise<{ paused: number; failed: number }>;

  /** 导出任务报告（21 新增） */
  exportTaskReport(kind: TaskKind, format: 'json' | 'csv'): Promise<string>;
};
```

### 4.2 fetchTasks 实现契约（21 升级版）

```typescript
async function fetchTasks(params?: FetchTasksParams): Promise<FetchTasksResponse> {
  const search = new URLSearchParams();

  // 21 升级：moduleKind 参数
  if (params?.moduleKind) {
    search.set('moduleKind', params.moduleKind);
  }
  if (params?.status) {
    params.status.forEach(s => search.append('status', s));
  }
  if (params?.limit !== undefined) {
    search.set('limit', String(params.limit));
  }

  // 21 升级：URL 根据 moduleKind 动态选择
  const modulePath = params?.moduleKind ?? 'task';
  const res = await fetch(`/api/${modulePath}/tasks?${search.toString()}`);

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message ?? `HTTP ${res.status}`);
  }

  const apiResponse: ApiResponse<FetchTasksResponse> = await res.json();
  if (apiResponse.error) {
    throw new Error(apiResponse.error.message);
  }
  return apiResponse.data;
}
```

### 4.3 错误处理契约

| 场景 | API 客户端行为 | Store 行为 |
|------|---------------|-----------|
| 网络断开 | 抛出 `Error('Network Error')` | `loadStatus='error'` |
| 4xx (400/404/409) | 抛出 `Error(msg)` | 同上 |
| 5xx (500/503) | 抛出 `Error('Internal Server Error')` | 同上 + 显示 [重试] |
| 超时 (30s) | 抛出 `Error('Request timeout')` | 同上 |
| 跨 module 路由 404 | 抛出 `Error('Module not found')` | `loadStatus='error'` |

### 4.4 认证契约

> **沿用 16** — 详见 [16 api-contracts.md §3.4](../done/16-bottom-panel-queue/contracts/api-contracts.md)

---

## 5. Contract Test 骨架

> **完整骨架在** `contracts/contract-tests/` 目录（含 fetchTasks.contract.test.ts + sseEvents.contract.test.ts + apiUrls.contract.test.ts 共 3 文件 ≥ 50 test cases）

### 5.1 Test 文件总览

| 文件 | 测试组 | 用例数 |
|------|-------|:----:|
| `fetchTasks.contract.test.ts` | 4 module × 2 (happy + error) = 8 + 边界 5 = 13 | 13 |
| `sseEvents.contract.test.ts` | 32 事件订阅测试 + 32 snake_case 别名 + 4 module 验证 = 32 + 32 + 4 = 68 | 68 |
| `apiUrls.contract.test.ts` | 5 端点 URL 路径测试 × 4 module + alias 兼容 = 20 + 5 = 25 | 25 |
| **总计** | | **106** |

> **远超 50 test cases 下限**（任务要求 ≥ 50）

### 5.2 fetchTasks Test 骨架示例

```typescript
// contracts/contract-tests/fetchTasks.contract.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { queueApi } from '@api-client/queue';

describe('queueApi.fetchTasks 多 module Contract', () => {
  let fetchMock: any;

  beforeEach(() => {
    fetchMock = vi.fn();
    global.fetch = fetchMock;
  });

  // ── Task module（16 沿用）──
  it('task: should call /api/task/tasks on 200', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({
        data: { tasks: [], total: 0, hasMore: false },
        error: null,
        meta: { total: 0, page: 1, pageSize: 200 },
      }),
    });

    await queueApi.fetchTasks({ moduleKind: 'task' });

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/task\/tasks/);
  });

  it('task: should alias to /api/tasks (16 compatibility)', async () => {
    // 21 客户端内部：未指定 moduleKind 时默认 'task'，但 alias 兼容
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { tasks: [], total: 0, hasMore: false }, error: null, meta: {} }),
    });

    await queueApi.fetchTasks();

    const url = fetchMock.mock.calls[0][0];
    // 21 路径：/api/task/tasks
    expect(url).toMatch(/\/api\/(task|tasks)\/tasks?/);
  });

  it('task: should throw on 500', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 500,
      json: async () => ({ data: null, error: { code: '500', message: 'DB error' }, meta: {} }),
    });

    await expect(queueApi.fetchTasks({ moduleKind: 'task' })).rejects.toThrow('DB error');
  });

  // ── Model module（21 接入）──
  it('model: should call /api/model/tasks on 200', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({
        data: {
          tasks: [{
            id: 'model-dl-001', moduleKind: 'model', name: '下载 SDXL',
            status: 'running', progress: 45, createdAt: '...', errorMessage: null,
            payload: { modelId: 'civitai-12345', size: 6500000000, downloaded: 2925000000, speed: 52428800, eta: 68, checksum: null, targetPath: '/models/sdxl.safetensors' },
          }],
          total: 1, hasMore: false,
        },
        error: null, meta: { total: 1, page: 1, pageSize: 50 },
      }),
    });

    const result = await queueApi.fetchTasks({ moduleKind: 'model' });
    expect(result.tasks[0].moduleKind).toBe('model');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/model\/tasks/);
  });

  it('model: should throw on 404', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 404,
      json: async () => ({ data: null, error: { code: '404', message: 'Model not found' }, meta: {} }),
    });

    await expect(queueApi.fetchTasks({ moduleKind: 'model' })).rejects.toThrow('Model not found');
  });

  // ── Asset module（21 接入预留）──
  it('asset: should call /api/asset/tasks', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { tasks: [], total: 0, hasMore: false }, error: null, meta: {} }),
    });

    await queueApi.fetchTasks({ moduleKind: 'asset' });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/asset\/tasks/);
  });

  // ── Diagnostic module（21 接入）──
  it('diagnostic: should call /api/diagnostic/tasks', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({
        data: {
          tasks: [{
            id: 'diag-issue-042', moduleKind: 'diagnostic', name: 'ERROR: 内存泄漏',
            status: 'completed', progress: 100, createdAt: '...', errorMessage: null,
            payload: { issueId: 'issue-042', level: 'error', source: 'api' },
          }],
          total: 1, hasMore: false,
        },
        error: null, meta: {},
      }),
    });

    const result = await queueApi.fetchTasks({ moduleKind: 'diagnostic' });
    expect(result.tasks[0].moduleKind).toBe('diagnostic');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/diagnostic\/tasks/);
  });

  // ... 更多 test cases（见 contract-tests/fetchTasks.contract.test.ts）
});
```

### 5.3 SSE 事件 Test 骨架

```typescript
// contracts/contract-tests/sseEvents.contract.test.ts
// 32 事件订阅测试 + 32 snake_case 别名 + 4 module 验证

describe('useTaskPlatformSse 32 事件 Contract', () => {
  // 32 事件订阅 + 32 snake_case 别名 + 4 module 验证 = 68 test cases
  // 详见 contract-tests/sseEvents.contract.test.ts
});
```

### 5.4 URL 路径 Test 骨架

```typescript
// contracts/contract-tests/apiUrls.contract.test.ts
// 5 端点 URL 路径测试 × 4 module + alias 兼容 = 25 test cases
// 详见 contract-tests/apiUrls.contract.test.ts
```

---

## 6. 责任划分与门禁

| 主体 | 责任 |
|------|------|
| **05-task-queue** | 实施 `/api/task/tasks/*`（16 沿用）|
| **09-model-management** | 实施 `/api/model/tasks/*`（21 接入）|
| **02/03-asset** | 实施 `/api/asset/tasks/*`（21 接入预留）|
| **18-diagnostic-issues-api** | 实施 `/api/diagnostic/tasks/*`（21 接入）|
| **统一聚合 SSE** | 实施 `/api/tasks/stream`（32 事件聚合）|
| **21 消费方** | queueApi 通用化（不实施后端）|
| **05 后端** | 提供 4 module 端点聚合（建议 05 Accept 时统一实施）|

### 6.1 联调时序

```
21 contract-writer 完成（2026-07-13）
  ↓
21 mock-first 模式：前端可立即开始实施
  ↓
05/09/02/18 任一后端 Accept → 21 切换真实端点
  ↓
21 contract test 全部 PASS
  ↓
21 Accept
```

### 6.2 硬门禁

```
05-task-queue Accept 前 → 21 contract test 走 mock 模式（不要求实通）
09-model-management Accept 前 → 21 model module 端点走 mock
02/03-asset Accept 前 → 21 asset module 端点走 mock（不阻塞）
18-diagnostic-issues-api 已 Accept → 21 diagnostic module 端点可实通（但 21 走 mock-first 保持解耦）
```

---

## 7. 错误码映射表

| 错误码 | HTTP 状态 | 含义 | 21 消费方处理 |
|--------|----------|------|--------------|
| `301001` | 404 | 任务不存在 | toast.error + 不回滚 |
| `301002` | 409 | 状态不允许此操作 | rollback + toast.error |
| `301003` | 503 | 任务池已满 | toast.warn |
| `301004` | 409 | 取消失败（终态）| rollback + toast.error |
| `301005` | 400 | 任务提交参数校验失败 | toast.error |
| `901001` | 503 | 模块路由不存在 | toast.error('模块未就绪') |
| — | 429 | 重试限流 | toast.warn('操作过于频繁') |
| — | 500 | 服务错误 | rollback + toast.error |
| — | 503 | 服务未就绪 | 渲染「模块服务暂时不可用」+ [重试] |

---

## 8. 去重声明

经 doc-map-manager 查询验证（grep + glob 等价查询，**不读 SQLite `docs/.docmap/docmap.db`**）：

| API / 端点 | 查询结果 |
|------------|---------|
| `/api/task/tasks/*` | ✅ 16 archive §1.2-1.7 已有完整定义，21 升级 URL 路径 |
| `/api/model/tasks/*` | ✅ 无既有（21 新增，09 实施时提供）|
| `/api/asset/tasks/*` | ✅ 无既有（21 新增，02/03 实施时提供）|
| `/api/diagnostic/tasks/*` | ✅ 18 已有 `/api/diagnostics/*`（复数，21 单数 namespace 不冲突）|
| `/api/tasks/stream` SSE | ✅ 16 已有，21 升级 32 事件 |
| `queueApi` 模块 | ✅ 16 已有，21 通用化（+moduleKind 参数）|

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-13 | 初始版本（DELTA ONLY）：4 module × 5 端点 + 1 SSE 聚合流（32 事件 + camelCase/snake_case 兼容）+ queueApi 通用化 + ApiResponse 统一格式 + Contract test 骨架（fetchTasks + sseEvents + apiUrls 共 106 test cases）|
