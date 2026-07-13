# Domain Models: 21-queue-platform

> **Change**: 21-queue-platform | **阶段**: contract
> **日期**: 2026-07-13
> **模式**: DELTA ONLY — 复用 16 archive 沉淀 + 扩展多 module 基座
> **关联**: [queue-integration.md](../../../standards/queue-integration.md) · [api-contracts.md](api-contracts.md) · [events.md](events.md) · [validation-rules.md](validation-rules.md) · [spec.md](../specs/queue-platform/spec.md) · [proposal.md](../proposal.md)
> **前置**: 16-bottom-panel-queue 批次 A Accept（4.27/5.0，2026-07-12）| 11-bottom-panel-shared 协调规范

---

## 0. 模型总览

```
21-queue-platform 前端领域模型（DELTA ONLY — 引用 16 archive，不重复定义）

  ┌───────────────────────────────────────────────────────────────┐
  │                  16 沉淀层（已 Accept + Archive）                │
  │  ────────────────────────────────────────────────────────────  │
  │  • TaskStatus 6 状态  → 21 扩展 7 状态 (+cancelling)            │
  │  • useQueueStore 11 actions → 21 扩展 17 actions (+6 跨 module) │
  │  • useQueueSortStore persist 'amh-queue-filter' v1             │
  │     → 21 升级 'amh-task-platform' v2（迁移函数）                │
  │  • 5 emoji + 4 批量按钮（沿用）                                  │
  │  • 8 SSE 事件 (camelCase + snake_case)                          │
  │     → 21 扩展 32 事件 (4 module × 8)                            │
  │  • BottomPanelQueueView → 21 TaskPlatformView（3 视图）        │
  └───────────────────────────┬───────────────────────────────────┘
                              │ 21 增量
                              ▼
  ┌───────────────────────────────────────────────────────────────┐
  │                    21 多 module 增量层                          │
  │  ────────────────────────────────────────────────────────────  │
  │  • GenericTask<TaskKind, TaskPayload> 联合类型（4 Kind）         │
  │  • TaskKind = 'task' | 'model' | 'asset' | 'diagnostic'        │
  │  • 4 差异化 Payload 接口（TaskPayload / ModelDownloadPayload /  │
  │     AssetProcessPayload / DiagnosticCollectPayload）            │
  │  • 6 跨 module actions（getTasksByModule / batchCancelByModule │
  │     / pauseAllByModule / setModuleFilter / clearModuleTasks /  │
  │     exportTaskReport）                                          │
  │  • useTaskPlatformStore + useTaskPlatformSortStore（双 store）  │
  │  • 32 SSE 事件命名空间（task.* / model.* / asset.* / diagnostic.*）│
  │  • TaskPlatformView 多模块路由器（3 视图模式）                    │
  │  • 6 视图状态派生（per-module × 4 + 整体 × 4 = 4 状态互斥）      │
  └───────────────────────────┬───────────────────────────────────┘
                              │ 接入
                              ▼
  ┌───────────────────────────────────────────────────────────────┐
  │              消费方（不改 API，仅消费 SSE + 写 store）          │
  │  ────────────────────────────────────────────────────────────  │
  │  09-model-management: upsertModelDownload(task) → 21 store     │
  │  18-diagnostic-issues-api: upsertDiagnosticCollect(task) → 21  │
  └───────────────────────────────────────────────────────────────┘
```

> **DELTA ONLY 铁律（V11）**：本文仅写 21 的**增量**领域模型。16 沉淀的 `useQueueStore` / `useQueueSortStore` / `TaskStatus` 6 状态 / `BottomPanelTab` / `panelStore.setActiveBottomPanelTab` / `layoutStore.toggleBottomPanel` 等**已沉淀**的可复用模式，在本文通过 `参见 [16 archive domain-models §X]` / `复用 16 design D{X}` 引用路径，不重复定义。

---

## 1. 跨 change 引用（消费侧，不重定义）

> ⚠️ **声明**：以下类型/Store 在 16-bottom-panel-queue 批次 A 已 Accept + Archive（[archive path](../done/16-bottom-panel-queue/contracts/domain-models.md)），本 change 仅作为**消费侧/扩展侧**引用，字段与 16 一致。

### 1.1 TaskStatus 6 状态 → 21 扩展 7 状态

> **基础类型定义见** [16 domain-models.md §1.1](../done/16-bottom-panel-queue/contracts/domain-models.md#11-task消费-05-task-queue) · **完整 6 状态枚举见** [16 archive path] · **21 增量**见本文 §2.3

```typescript
// 21 扩展：6 状态 → 7 状态（新增 cancelling 边界态）
// 引用 16 TaskStatus，新增 1 个字面量
// 路径: src/shared/queue/types.ts (新增)

import type { TaskStatus as TaskStatus16 } from '@shared/types/task'; // 16 + 05 产出

export type TaskStatus =
  | 'pending'      // ⏳ 等待中
  | 'running'      // 🔄 进行中
  | 'paused'       // ⏸ 已暂停
  | 'completed'    // ✅ 已完成
  | 'failed'       // ❌ 失败
  | 'cancelled'    // 🚫 已取消
  | 'cancelling';  // ⟳ 取消中（21 新增边界态）

export const TASK_STATUSES: readonly TaskStatus[] = [
  'pending', 'running', 'paused', 'completed', 'failed', 'cancelled', 'cancelling',
] as const;
```

**21 增量变更**：
- ✅ 新增 `cancelling` 边界态（处理「点击取消 → API 调用 → SSE 确认 cancelled」中间过渡）
- ✅ 16 已有 6 状态完全保持（向后兼容 16 实施）
- ❌ 禁止删除 16 已有状态

### 1.2 BottomPanelTab（复用 10-app-shell，沿用 16）

```typescript
// 直接引用 10-app-shell/contracts/domain-models §5
// 路径: src/shared/types/workbench.ts
// 16 §1.2 已 Accept
export type BottomPanelTab = 'logs' | 'terminal' | 'output' | 'problems' | 'queue';
// 21 继续消费 'queue' 成员（不变）
```

### 1.3 panelStore / layoutStore（复用 10-app-shell）

```typescript
// 16 §4.1 已 Accept
// 21 继续消费（不变）：
// - panelStore.setActiveBottomPanelTab('queue')
// - layoutStore.toggleBottomPanel()
```

---

## 2. 21 新增：GenericTask<TaskKind, TaskPayload> 联合类型

> **路径**: `src/shared/queue/types.ts`（21 新增，仿 16 useQueueStore 路径但放到 shared/queue 命名空间）

### 2.1 TaskKind 联合类型（4 Kind 判别字段）

```typescript
// 21 新增 — 4 module 共享 kind 判别

/** 任务类模块枚举（21 阶段固定 4 Kind） */
export type TaskKind = 'task' | 'model' | 'asset' | 'diagnostic';

/** 运行时校验常量 */
export const TASK_KINDS: readonly TaskKind[] = [
  'task', 'model', 'asset', 'diagnostic',
] as const;

/** 校验函数 */
export function isValidTaskKind(s: unknown): s is TaskKind {
  return typeof s === 'string' && (TASK_KINDS as readonly string[]).includes(s);
}
```

**强制规则**：

```
✅ 4 Kind 在 21 阶段固定
✅ 后续 task 类模块扩展（如 V2 视频转码 'video'）走新 change + 新增字面量
✅ moduleKind 字段为 discriminated union key
❌ 禁止 magic string
❌ 禁止跨 module 共享同一 kind 值
```

### 2.2 BaseTask 通用字段（4 Kind 共享）

```typescript
// 21 新增 — 4 Kind 共享基础字段
// 字段语义与 16 Task 保持一致（id / name / status / progress / createdAt 等）
// 差异：新增 moduleKind 判别字段（21 强制）

import type { TaskStatus } from './taskStatus';

export interface BaseTask {
  /** 全局唯一任务 ID（UUID/nanoid） */
  id: string;
  /** 模块 kind 判别（discriminated union key） */
  moduleKind: TaskKind;
  /** 任务状态（7 状态 = 5 状态 + 2 边界态） */
  status: TaskStatus;
  /** 进度 0-100 */
  progress: number;
  /** 任务显示名（中文优先） */
  name: string;
  /** ISO 8601 创建时间 */
  createdAt: string;
  /** 任务优先级（与 16 一致） */
  priority: 'low' | 'normal' | 'high' | 'urgent';
  /** 失败原因（status='failed' 时填充） */
  errorMessage: string | null;
}
```

### 2.3 TaskStatus 完整 7 状态（含 cancelling 边界态）

> **基础 6 状态见** [16 domain-models.md §1.1](../done/16-bottom-panel-queue/contracts/domain-models.md#11-task消费-05-task-queue)

```typescript
// 21 扩展：新增 cancelling 边界态

export type TaskStatus =
  | 'pending'      // ⏳ 等待中
  | 'running'      // 🔄 进行中
  | 'paused'       // ⏸ 已暂停
  | 'completed'    // ✅ 已完成
  | 'failed'       // ❌ 失败
  | 'cancelled'    // 🚫 已取消
  | 'cancelling';  // ⟳ 取消中（21 新增）

/** emoji 映射（跨 module 复用） */
export const STATUS_EMOJI: Record<TaskStatus, string> = {
  pending: '⏳',
  running: '🔄',
  paused: '⏸',
  completed: '✅',
  failed: '❌',
  cancelled: '🚫',
  cancelling: '⟳',
};

/** 颜色映射（Tailwind token） */
export const STATUS_COLOR: Record<TaskStatus, string> = {
  pending: 'text-muted-foreground',
  running: 'text-blue-500',
  paused: 'text-yellow-500',
  completed: 'text-green-500',
  failed: 'text-red-500',
  cancelled: 'text-muted-foreground',
  cancelling: 'text-orange-500 animate-spin',
};
```

### 2.4 4 差异化 Payload 接口（discriminated union）

> **21 新增 — 4 module 各自独立的 Payload 接口**（避免字段冲突）

```typescript
// 21 新增 — 4 差异化 Payload

// ① task — 16 原有 Task 字段（最小集合）
// 完整字段见 16 domain-models §1.1（16 archive 详细定义）
export interface TaskPayload {
  /** 任务显示名（与 BaseTask.name 区分：payload.name 是详细描述） */
  name: string;
  /** 模型名称 */
  model: string;
  /** 产出资产 ID（status='completed' 时填充） */
  resultAssetId?: string;
  /** 队列位置（status='pending' 时填充，1-based） */
  queuePosition?: number;
  // 16 完整 11 字段见 archive path
}

// ② model — 09 模型下载字段
export interface ModelDownloadPayload {
  /** 模型 ID（关联 09 models.id） */
  modelId: string;
  /** 文件总大小（bytes） */
  size: number;
  /** 已下载字节数 */
  downloaded: number;
  /** 下载速度（bytes/s） */
  speed: number;
  /** 预计剩余时间（秒） */
  eta: number;
  /** 校验和（BLAKE3 / SHA256） */
  checksum: string | null;
  /** 目标路径 */
  targetPath: string;
}

// ③ asset — 02/03 资产处理字段
export interface AssetProcessPayload {
  /** 文件路径 */
  filePath: string;
  /** 总字节数 */
  totalBytes: number;
  /** 已处理字节数 */
  processedBytes: number;
  /** 当前 chunk 索引 */
  chunkIndex: number;
  /** chunk 总数 */
  totalChunks: number;
}

// ④ diagnostic — 18 诊断采集字段
export interface DiagnosticCollectPayload {
  /** 诊断问题 ID（关联 18 diagnostic_issues.id） */
  issueId: string;
  /** 严重级别 */
  level: 'info' | 'warning' | 'error';
  /** 来源 */
  source: 'api' | 'react' | 'scanner' | 'plugin' | 'manual' | 'unhandledrejection';
  /** 上下文 JSON 字符串 */
  contextJson?: string;
}
```

### 2.5 GenericTask 联合类型（discriminated union）

```typescript
// 21 新增 — discriminated union，编译时 exhaustive 检查

export type GenericTask =
  | (BaseTask & { moduleKind: 'task'; payload: TaskPayload })
  | (BaseTask & { moduleKind: 'model'; payload: ModelDownloadPayload })
  | (BaseTask & { moduleKind: 'asset'; payload: AssetProcessPayload })
  | (BaseTask & { moduleKind: 'diagnostic'; payload: DiagnosticCollectPayload });

/** 辅助函数：按 kind 创建空 task 模板 */
export function createEmptyTask(kind: TaskKind, id: string, name: string): GenericTask {
  const base: BaseTask = {
    id,
    moduleKind: kind,
    status: 'pending',
    progress: 0,
    name,
    createdAt: new Date().toISOString(),
    priority: 'normal',
    errorMessage: null,
  };

  switch (kind) {
    case 'task':
      return { ...base, moduleKind: 'task', payload: { name, model: '' } };
    case 'model':
      return {
        ...base, moduleKind: 'model',
        payload: { modelId: '', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' },
      };
    case 'asset':
      return {
        ...base, moduleKind: 'asset',
        payload: { filePath: '', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 },
      };
    case 'diagnostic':
      return {
        ...base, moduleKind: 'diagnostic',
        payload: { issueId: '', level: 'info', source: 'api' },
      };
  }
}
```

**强制规则**：

```
✅ 4 Kind discriminated union（INV-008 + INV-011 验证）
✅ 编译时 exhaustive switch 强制
❌ 禁止 any / unknown 绕过
❌ 禁止 4 Kind 共享同一 payload
```

---

## 3. 21 新增：useTaskPlatformStore（17 actions 跨 module 适配）

> **基础 11 actions 模式见** [16 domain-models.md §2](../done/16-bottom-panel-queue/contracts/domain-models.md#2-usequeuestore--任务列表状态16-新增)
> **21 扩展**：保留 11 原有 + 新增 6 跨 module = 17 actions 总数

### 3.1 路径与目的

```
src/stores/taskPlatformStore.ts  (21 新增)
└── src/stores/taskPlatformSortStore.ts  (21 新增，含 persist v2)
```

**useTaskPlatformStore 职责**（与 16 useQueueStore 一致 + 跨 module 扩展）：
- 任务数据存储（Map<id, GenericTask>）
- 17 actions 跨 module 适配
- 乐观更新 + 回滚
- SSE 写入

### 3.2 类型定义（21 完整版）

```typescript
// src/stores/taskPlatformStore.ts (21 新增)

import { create } from 'zustand';
import type { GenericTask, TaskKind, TaskStatus } from '@shared/queue/types';

export type TaskPlatformLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface TaskPlatformFetchParams {
  status?: TaskStatus[];
  moduleKind?: TaskKind;
  limit?: number; // 默认 200（与 16 一致）
}

export interface TaskPlatformFetchResult {
  tasks: GenericTask[];
  total: number;
  hasMore: boolean;
}

export interface TaskPlatformState {
  // ── 数据 ──
  /** 任务 Map，key = GenericTask.id，value = GenericTask 联合类型 */
  tasks: Map<string, GenericTask>;
  /** 列表加载状态 */
  loadStatus: TaskPlatformLoadStatus;
  /** 列表加载错误 */
  error: string | null;
  /** 最近一次 fetch 时间（ISO 8601） */
  lastFetchedAt: string | null;
  /** SSE 连接状态（独立于 list 加载） */
  sseConnected: boolean;

  // ── Actions（11 原有 + 6 新增 = 17）──
  // ①-⑪ 沿用 16 模式（接受 GenericTask 联合类型替代 Task）
  fetchTasks: (params?: TaskPlatformFetchParams) => Promise<TaskPlatformFetchResult>;
  upsertTask: (task: GenericTask) => void;
  batchUpdate: (tasks: GenericTask[]) => void;
  optimisticUpdate: (id: string, patch: Partial<GenericTask>) => void;
  rollbackUpdate: (id: string, snapshot: GenericTask) => void;
  setSseConnected: (connected: boolean) => void;
  clearCompleted: () => number; // 返回删除数量
  removeTask: (id: string) => void;
  reset: () => void;
  cancelTask: (id: string) => Promise<GenericTask>;
  retryTask: (id: string) => Promise<GenericTask>;
  pauseTask: (id: string) => Promise<GenericTask>;

  // ⑫-⑰ 21 新增（跨 module 适配）
  getTasksByModule: (kind: TaskKind) => GenericTask[];
  batchCancelByModule: (kind: TaskKind) => Promise<{ succeeded: string[]; failed: string[] }>;
  pauseAllByModule: (kind: TaskKind) => Promise<{ paused: number; failed: number }>;
  setModuleFilter: (filter: { moduleKind?: TaskKind; viewMode?: 'grouped' | 'switcher' | 'mixed' }) => void;
  clearModuleTasks: (kind: TaskKind) => number;
  exportTaskReport: (kind: TaskKind, format: 'json' | 'csv') => Promise<string>;
}
```

### 3.3 11 原有 Actions 行为契约

> **完整契约见** [16 domain-models §2.4](../done/16-bottom-panel-queue/contracts/domain-models.md#24-actions-行为契约)

| Action | 前置条件 | 行为 | 后置条件 | 错误处理 |
|--------|---------|------|---------|---------|
| `fetchTasks(params)` | `loadStatus !== 'loading'` | 1. `loadStatus='loading'`；2. 调 `GET /api/tasks?status=&moduleKind=&limit=`；3. 成功 → 清空旧 tasks + 写入新 tasks；4. 失败 → `loadStatus='error'` | tasks 反映 API 返回 | 网络/5xx → throw Error |
| `upsertTask(task)` | `task.id` 非空 | 若 tasks.has(task.id) → 覆盖；否则插入 | tasks.size += 1 或值更新 | — |
| `batchUpdate(tasks)` | `tasks.length ≤ 200` | 循环 upsertTask | tasks 反映合并后状态 | — |
| `optimisticUpdate(id, patch)` | tasks.has(id) | Object.assign 合并 patch | tasks.get(id) 含新字段 | 任务不存在 → `console.warn` + no-op |
| `rollbackUpdate(id, snapshot)` | `snapshot.id === id` | 直接 upsertTask(snapshot) | tasks.get(id) === snapshot | snapshot.id 不匹配 → throw |
| `setSseConnected(c)` | — | 直接 set | sseConnected === c | — |
| `clearCompleted()` | — | 删除 status='completed' + 'cancelled' 的 task，返回删除数 | tasks 中无 completed/cancelled | — |
| `removeTask(id)` | tasks.has(id) | 删除该 task | tasks.size -= 1 | 任务不存在 → no-op |
| `reset()` | — | tasks 清空 + loadStatus='idle' + error=null | store 回到初始态 | — |
| `cancelTask(id)` | tasks.has(id) | optimisticUpdate → API → SSE 确认 | status='cancelled' | API 失败 → rollback + toast |
| `retryTask(id)` | tasks.has(id) | optimisticUpdate → API → SSE 确认 | status='pending' | 同上 |
| `pauseTask(id)` | tasks.has(id) | optimisticUpdate → API → SSE 确认 | status='paused' | 同上 |

### 3.4 6 新增 Actions 行为契约

| # | Action | 行为 | 跨 module 隔离 |
|---|--------|------|--------------|
| ⑫ | `getTasksByModule(kind)` | 过滤 tasks.values() 返回 `moduleKind === kind` 的子集 | ✅ 仅返回该 module |
| ⑬ | `batchCancelByModule(kind)` | 调 `/api/{kind}/tasks/batch/cancel`（或单任务循环 fallback）| ✅ 单 module 内批量（NG-5）|
| ⑭ | `pauseAllByModule(kind)` | 调 `/api/{kind}/tasks/batch/pause`（或单任务循环 fallback）| ✅ 单 module 内批量 |
| ⑮ | `setModuleFilter(filter)` | 写 useTaskPlatformSortStore | ✅ 全局偏好 |
| ⑯ | `clearModuleTasks(kind)` | 删除 `moduleKind === kind` 的所有 task | ✅ 单 module |
| ⑰ | `exportTaskReport(kind, format)` | 调 `/api/{kind}/tasks/export?format=...` | ✅ 单 module |

### 3.5 字段约束

| 字段 | 类型 | 默认值 | 范围 / 约束 | 说明 |
|------|------|--------|------------|------|
| `tasks` | `Map<string, GenericTask>` | `new Map()` | size ≤ 200 | 任务 Map，key 必须 = GenericTask.id |
| `loadStatus` | `TaskPlatformLoadStatus` | `'idle'` | 4 字面量 | 加载状态机 |
| `error` | `string \| null` | `null` | 非空时显示错误视图 | 仅 `loadStatus === 'error'` 时非空 |
| `lastFetchedAt` | `string \| null` | `null` | ISO 8601 | 用于缓存判断 |
| `sseConnected` | `boolean` | `false` | — | SSE 连接指示器 |

### 3.6 Invariants

```
I1: ∀ task ∈ tasks.values(), task.id 唯一（Map key 保证）
I2: ∀ task ∈ tasks.values(), task.progress ∈ [0, 100]
I3: ∀ task ∈ tasks.values(), task.status ∈ TaskStatus 联合类型（7 状态）
I4: ∀ task ∈ tasks.values(), task.moduleKind ∈ TaskKind 联合类型（4 Kind）
I5: tasks.size ≤ 200（spec §2.5）
I6: loadStatus === 'error' ⇒ error !== null
I7: loadStatus !== 'error' ⇒ error === null
I8: ∀ task ∈ tasks.values(), task.moduleKind 决定 task.payload 类型（exhaustive switch）
I9: optimisticUpdate 调用后, tasks.get(id).status === patch.status
I10: 跨 module 命名空间隔离：∀ task, task.moduleKind 唯一（INV-008）
```

### 3.7 实现要点

- **Map vs Array**：沿用 16 Map（O(1) upsert）
- **不持久化**：任务数据不写 localStorage（与 11 协调规范一致）
- **selector 订阅**：组件用 `useTaskPlatformStore((s) => s.tasks.get(id))` 单任务订阅
- **跨 module 命名空间**：`moduleKind` 字段强类型，TS 编译时保证

---

## 4. 21 新增：useTaskPlatformSortStore（persist v2 + 视图模式）

> **基础 persist 模式见** [16 domain-models.md §3](../done/16-bottom-panel-queue/contracts/domain-models.md#3-usequeuesortstore--排序方式16-新增带持久化)
> **21 扩展**：从 3 字段扩展为 5 字段（+viewMode +module +groupBy），v1 → v2 迁移

### 4.1 路径与目的

```
src/stores/taskPlatformSortStore.ts  (21 新增，含 persist v2)
- 排序 / 过滤 / 视图模式 / 分组方式
- Zustand persist 中间件
- localStorage key: 'amh-task-platform' (version=2)
```

### 4.2 类型定义

```typescript
// src/stores/taskPlatformSortStore.ts (21 新增)

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { TaskKind, TaskStatus } from '@shared/queue/types';

export type TaskPlatformSortBy =
  | 'createdAt-desc'   // 默认
  | 'createdAt-asc'
  | 'priority-desc'
  | 'status';

export type ViewMode = 'grouped' | 'switcher' | 'mixed';
export type GroupBy = 'module' | 'status' | 'none';

export interface TaskPlatformFilter {
  status?: TaskStatus[];
  moduleKind?: TaskKind;
}

export interface TaskPlatformSortState {
  /** 视图模式（默认 'grouped'） */
  viewMode: ViewMode;
  /** 当前模块（仅 'switcher' 视图模式有效） */
  module: TaskKind | 'all';
  /** 排序方式（默认 'createdAt-desc'） */
  sortBy: TaskPlatformSortBy;
  /** 过滤器 */
  filter: TaskPlatformFilter;
  /** 分组方式（仅 'grouped' 视图模式有效） */
  groupBy: GroupBy;

  // Setters
  setViewMode: (mode: ViewMode) => void;
  setModule: (module: TaskKind | 'all') => void;
  setSortBy: (sortBy: TaskPlatformSortBy) => void;
  setFilter: (filter: TaskPlatformFilter) => void;
  setGroupBy: (groupBy: GroupBy) => void;
  reset: () => void;
}

export const useTaskPlatformSortStore = create<TaskPlatformSortState>()(
  persist(
    (set) => ({
      viewMode: 'grouped',
      module: 'all',
      sortBy: 'createdAt-desc',
      filter: {},
      groupBy: 'module',

      setViewMode: (viewMode) => set({ viewMode }),
      setModule: (module) => set({ module }),
      setSortBy: (sortBy) => set({ sortBy }),
      setFilter: (filter) => set({ filter }),
      setGroupBy: (groupBy) => set({ groupBy }),
      reset: () => set({
        viewMode: 'grouped',
        module: 'all',
        sortBy: 'createdAt-desc',
        filter: {},
        groupBy: 'module',
      }),
    }),
    {
      name: 'amh-task-platform',  // 21 persist key（v2）
      version: 2,
      // v1 → v2 迁移：从 16 'amh-queue-filter' 升级
      migrate: (persistedState: any, version: number) => {
        if (version === 1) {
          // v1 → v2 迁移逻辑
          return {
            viewMode: 'grouped',
            module: 'all',
            sortBy: persistedState?.sortBy ?? 'createdAt-desc',
            filter: {},
            groupBy: 'module',
          };
        }
        return persistedState;
      },
    }
  )
);
```

### 4.3 字段约束

| 字段 | 类型 | 默认值 | 范围 | 说明 |
|------|------|--------|------|------|
| `viewMode` | `ViewMode` | `'grouped'` | 3 字面量 | 视图模式 |
| `module` | `TaskKind \| 'all'` | `'all'` | 5 字面量 | 当前模块（仅 switcher 模式）|
| `sortBy` | `TaskPlatformSortBy` | `'createdAt-desc'` | 4 字面量 | 排序方式 |
| `filter` | `TaskPlatformFilter` | `{}` | — | 过滤器 |
| `groupBy` | `GroupBy` | `'module'` | 3 字面量 | 分组方式 |
| localStorage key | `string` | `'amh-task-platform'` | — | persist key |
| version | `number` | `2` | — | v1 → v2 迁移 |

### 4.4 Invariants

```
I1: viewMode ∈ ViewMode 联合类型
I2: module ∈ TaskKind | 'all' 联合类型
I3: sortBy ∈ TaskPlatformSortBy 联合类型
I4: 持久化到 localStorage 后，刷新页面 5 字段保持原值
I5: 切换视图模式时 tasks 顺序立即变化
I6: v1 'amh-queue-filter' 数据自动迁移到 v2 'amh-task-platform'（INV-001 扩展）
I7: 非法值 console.warn 降级为默认值
```

### 4.5 v1 → v2 迁移协议

> **16 持久化**: `amh-queue-filter` v1（仅 sortBy）
> **21 持久化**: `amh-task-platform` v2（5 字段）
> **迁移触发**: 用户从 16 升级到 21 时，读取 v1 旧 key 并转换

```typescript
// 迁移函数（Zustand persist middleware）
migrate: (persistedState, version) => {
  if (version === 1) {
    // 读取 16 旧 'amh-queue-filter' 数据
    const oldSortBy = persistedState?.sortBy ?? 'createdAt-desc';
    return {
      viewMode: 'grouped',
      module: 'all',
      sortBy: oldSortBy,
      filter: {},
      groupBy: 'module',
    };
  }
  return persistedState;
}
```

---

## 5. 21 新增：useTaskPlatformViewState 派生（4 状态互斥）

> **基础 4 状态派生见** [16 validation-rules §3.2](../done/16-bottom-panel-queue/contracts/validation-rules.md#32-校验规则)
> **21 扩展**：per-module × 4 + 整体 × 4 = 4 状态互斥

```typescript
// src/shared/queue/viewState.ts (21 新增)

import type { GenericTask, TaskKind } from './types';

export type ViewStateKind = 'loading' | 'empty' | 'error' | 'ready';

export interface ViewState {
  kind: ViewStateKind;
  error?: string;
  hasTasks?: boolean;
}

export type ModuleViewStates = Record<TaskKind, ViewState>;

/** 整体视图状态派生（聚合 4 module） */
export function deriveOverallViewState(moduleStates: ModuleViewStates): ViewState {
  const allStates = Object.values(moduleStates);

  // ANY loading → 整体 loading
  if (allStates.some(s => s.kind === 'loading')) {
    return { kind: 'loading' };
  }

  // ANY error → 整体 error（取第一个 error 消息）
  const firstError = allStates.find(s => s.kind === 'error');
  if (firstError) {
    return { kind: 'error', error: firstError.error };
  }

  // ALL ready 且无 task → 整体 empty
  const hasAnyTask = allStates.some(s => s.kind === 'ready' && s.hasTasks);
  if (!hasAnyTask) {
    return { kind: 'empty' };
  }

  return { kind: 'ready', hasTasks: true };
}

/** per-module 视图状态派生（单 module） */
export function deriveModuleViewState(
  moduleTasks: GenericTask[],
  loadStatus: 'idle' | 'loading' | 'ready' | 'error',
  error: string | null
): ViewState {
  if (loadStatus === 'loading') return { kind: 'loading' };
  if (loadStatus === 'error' && error) return { kind: 'error', error };
  if (loadStatus === 'ready' && moduleTasks.length === 0) return { kind: 'empty' };
  return { kind: 'ready', hasTasks: moduleTasks.length > 0 };
}
```

**强制规则**：

```
✅ 4 状态互斥（loading/empty/error/ready）
✅ 整体状态 = per-module 聚合
✅ 派生函数为纯函数（无副作用）
❌ 禁止引入第 5 状态
❌ 禁止派生函数依赖外部状态
```

---

## 6. 21 新增：BatchCounts + canBatchAction（4 批量按钮启用规则）

> **基础 4 按钮启用条件见** [16 validation-rules §5.1](../done/16-bottom-panel-queue/contracts/validation-rules.md#51-批量按钮启用条件)

```typescript
// src/shared/queue/batchActions.ts (21 新增)

import type { GenericTask, TaskStatus } from './types';

export interface BatchCounts {
  pending: number;
  running: number;
  paused: number;
  completed: number;
  failed: number;
  cancelled: number;
  cancelling: number;
}

export function countBatchable(tasks: Iterable<GenericTask>): BatchCounts {
  const counts: BatchCounts = {
    pending: 0, running: 0, paused: 0, completed: 0,
    failed: 0, cancelled: 0, cancelling: 0,
  };
  for (const t of tasks) {
    counts[t.status as keyof BatchCounts]++;
  }
  return counts;
}

export function canBatchPause(counts: BatchCounts): boolean {
  return counts.running > 0;
}

export function canBatchCancel(counts: BatchCounts): boolean {
  return counts.pending + counts.running + counts.paused > 0;
}

export function canBatchRetry(counts: BatchCounts): boolean {
  return counts.failed > 0;
}

export function canClearCompleted(counts: BatchCounts): boolean {
  return counts.completed + counts.cancelled > 0;
}
```

---

## 7. 12 INV 完整清单

| ID | 描述 | 复用 / 新增 | 验证方式 |
|----|------|----------|---------|
| **INV-001** | 排序持久化（useTaskPlatformSortStore + Zustand persist `amh-task-platform` v2）| 16 INV-001 扩展 | localStorage 单元测试 + v1→v2 迁移测试 |
| **INV-002** | SSE P95 < 500ms（100 任务并发 + 32 事件订阅）| 16 INV-002 复用 | 性能测试 mock EventSource |
| **INV-003** | 乐观更新（snapshot + rollback）| 16 INV-003 复用 | useTaskPlatformActions 单元测试 |
| **INV-004** | 空数据严格判定（per-module + 整体 4 状态互斥）| 16 INV-004 扩展 | deriveTaskPlatformViewState 单元测试 |
| **INV-005** | 切 Tab 关闭 SSE（useTaskPlatformSse cleanup）| 16 INV-005 复用 | 卸载测试 + 32 事件订阅生命周期 |
| **INV-006** | 状态机合法转换（7 状态 = 5 状态 + 2 边界态 跨 module 复用）| 16 INV-006 扩展 | canTransition 单元测试（4 module 共享矩阵）|
| **INV-007** | 视图状态派生唯一性（3 视图模式 + 4 状态）| 16 INV-007 扩展 | deriveOverallViewState 单元测试（per-module + 整体）|
| **INV-008** | 跨模块命名空间隔离（moduleKind 字段强类型）| 21 新增 | TS 编译时穷尽性检查（exhaustive switch）|
| **INV-009** | 持久化 key 命名空间 `amh-task-platform-{module}` 唯一性 | 21 新增 | grep 验证 + 单元测试 |
| **INV-010** | SSE 事件按 module 命名空间（task.* / model.* / asset.* / diagnostic.*）| 21 新增 | mock EventSource 32 事件订阅测试 |
| **INV-011** | TaskKind 判别联合（switch 必须 exhaustive）| 21 新增 | TypeScript strict + noFallthroughCasesInSwitch |
| **INV-012** | GenericTask 序列化兼容 localStorage（无循环引用）| 21 新增 | serialize / deserialize 单元测试 |

---

## 8. 字段差异表（4 Kind 对照）

| 字段 | task | model | asset | diagnostic |
|------|:----:|:-----:|:-----:|:----------:|
| `id` | ✅ | ✅ | ✅ | ✅ |
| `name` | ✅ | ✅ | ✅ | ✅ |
| `status` | ✅ | ✅ | ✅ | ✅ |
| `progress` | ✅ | ✅ | ✅ | ✅ |
| `createdAt` | ✅ | ✅ | ✅ | ✅ |
| `priority` | ✅ | ✅ | ✅ | ✅ |
| `errorMessage` | ✅ | ✅ | ✅ | ✅ |
| `payload.name` | ✅ | — | — | — |
| `payload.model` | ✅ | — | — | — |
| `payload.resultAssetId` | ✅ | — | — | — |
| `payload.queuePosition` | ✅ | — | — | — |
| `payload.modelId` | — | ✅ | — | — |
| `payload.size` | — | ✅ | — | — |
| `payload.downloaded` | — | ✅ | — | — |
| `payload.speed` | — | ✅ | — | — |
| `payload.eta` | — | ✅ | — | — |
| `payload.checksum` | — | ✅ | — | — |
| `payload.targetPath` | — | ✅ | — | — |
| `payload.filePath` | — | — | ✅ | — |
| `payload.totalBytes` | — | — | ✅ | — |
| `payload.processedBytes` | — | — | ✅ | — |
| `payload.chunkIndex` | — | — | ✅ | — |
| `payload.totalChunks` | — | — | ✅ | — |
| `payload.issueId` | — | — | — | ✅ |
| `payload.level` | — | — | — | ✅ |
| `payload.source` | — | — | — | ✅ |
| `payload.contextJson` | — | — | — | ✅ |

---

## 9. 三栏对照（Spec ↔ Domain ↔ Validation）

| Spec 引用 | Domain 字段 | Validation 校验 |
|----------|------------|----------------|
| S1 模块 A 接入标准 | `docs/standards/queue-integration.md` | 5 段必含 ≥ 460 行 |
| S2 模块 B B-S1 (GenericTask 联合类型)| `GenericTask` discriminated union | INV-008 + INV-011 |
| S2 B-S2 (17 actions) | `useTaskPlatformStore` 17 actions | INV-003 乐观更新 |
| S2 B-S3 (32 SSE 事件) | 32 事件命名空间 | INV-010 |
| S2 B-S4 (3 视图模式) | `useTaskPlatformSortStore.viewMode` | INV-007 |
| S2 B-S5 (持久化 v2) | `amh-task-platform` v2 | INV-001 + INV-009 |
| S2 B-S6 (6 视图状态) | `deriveOverallViewState` | INV-007 |
| S2 B-S7 (5 状态机 + 2 边界态) | `TaskStatus` 7 状态 | INV-006 |
| S3 模块 C C-S1 (09 接入) | `ModelDownloadPayload` | — |
| S3 C-S2 (18 接入) | `DiagnosticCollectPayload` | — |
| INV-001 持久化 | `useTaskPlatformSortStore` persist v2 | localStorage 测试 |
| INV-008 跨模块命名空间 | `moduleKind` 强类型 | TS exhaustive |
| INV-009 持久化 key 唯一 | `amh-task-platform-{module}` | grep 验证 |

---

## 10. 责任划分

| 21 职责 | 16 职责 | 09 职责 | 18 职责 |
|--------|--------|--------|--------|
| ✅ GenericTask 联合类型 | ✅ useQueueStore 11 actions | ❌ 不修改 09 API | ❌ 不修改 18 API |
| ✅ 17 actions 跨 module | ✅ useQueueSortStore v1 | ✅ 09 消费方：upsertModelDownload | ✅ 18 消费方：upsertDiagnosticCollect |
| ✅ 32 SSE 事件命名空间 | ✅ 8 事件 camelCase + snake_case | ❌ | ❌ |
| ✅ TaskPlatformView 3 视图 | ✅ BottomPanelQueueView 单视图 | ❌ | ❌ |
| ✅ useTaskPlatformSortStore v2 | ❌ | ❌ | ❌ |
| ✅ 6 视图状态派生 | ✅ 4 视图状态派生 | ❌ | ❌ |
| ✅ 4 批量按钮跨 module | ✅ 4 批量按钮单 module | ❌ | ❌ |

---

## 11. 与 module-integration v1.2 集成

> **不重复** module-integration.md v1.2 已有内容（仅引用路径）

| module-integration v1.2 段 | 21 集成方式 |
|--------------------------|----------|
| §1 接入等级 | 任务类模块默认 **B 级**（最低等级，21 不注册新模块）|
| §2 ModuleDef 命名 | 视图组件命名 `TaskPlatformView`（替代 `BottomPanelQueueView`）|
| §3 注册清单 | **不重复**（21 不注册新模块）|
| §4 ModuleConfigContribution | **不涉及**（21 不贡献新设置项）|
| §5 接入状态跟踪 | **不涉及** |
| §6 验证清单 | **派生** 21 验证清单（10 项必查 + 10 项验证）|
| §7 响应式 + 紧凑 UI | 引用（5.7 视觉一致性约束）|
| §8 禁止行为 | 引用（21 不涉及）|
| §9 V8 治理 | 按 V8 11 phase 流水线执行（21 当前在 Phase 4 Contract）|

---

## 12. 去重声明

经 doc-map-manager 查询验证（grep + glob 等价查询，**不读 SQLite `docs/.docmap/docmap.db`**）：

| 模型 / 类型 | 查询结果 |
|------------|---------|
| `Task` (16 archive) | ✅ 16 domain-models §1.1 已 Accept，21 消费不重定义 |
| `TaskStatus` (16 6 状态) | ✅ 16 archive 已定义，21 扩展 7 状态（+cancelling）|
| `BottomPanelTab` | ✅ 10-app-shell §5 已定义 |
| `panelStore.setActiveBottomPanelTab` | ✅ 10-app-shell §3.4 已定义 |
| **`useTaskPlatformStore`** | ✅ 无既有实现（21 新增）|
| **`useTaskPlatformSortStore`** | ✅ 无既有实现（21 新增，替代 16 useQueueSortStore）|
| **`GenericTask` 联合类型** | ✅ 无既有实现（21 新增）|
| **`TaskKind` 联合类型** | ✅ 无既有实现（21 新增）|
| **`ModelDownloadPayload`** | ✅ 无既有实现（21 新增，09 消费）|
| **`DiagnosticCollectPayload`** | ✅ 无既有实现（21 新增，18 消费）|
| **`TaskPlatformView`** | ✅ 无既有实现（21 新增，替代 16 BottomPanelQueueView）|
| **`deriveOverallViewState`** | ✅ 无既有实现（21 新增，扩展 16 deriveQueueViewState）|
| **persist key `amh-task-platform` v2** | ✅ 无既有冲突（16 v1 'amh-queue-filter' 自动迁移）|

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-13 | 初始版本（DELTA ONLY）：GenericTask<TaskKind, TaskPayload> 联合类型（4 Kind）+ 17 actions 跨 module 适配（11 沿用 + 6 新增）+ useTaskPlatformSortStore v2（5 字段 + 迁移函数）+ 6 视图状态派生 + 12 INV 完整清单 + 字段差异表 4 Kind + 责任划分表 + module-integration 集成 + 去重声明 13 项 |
