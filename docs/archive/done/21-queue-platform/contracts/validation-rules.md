# Validation Rules: 21-queue-platform

> **Change**: 21-queue-platform | **阶段**: contract | **日期**: 2026-07-13
> **模式**: DELTA ONLY — 任务数据校验 + 跨 4 module 校验 + 状态机扩展 + 12 INV 完整清单
> **三栏对照**: Spec 需求 ↔ Domain Models ↔ Validation 校验
> **关联**: [domain-models.md](domain-models.md) · [api-contracts.md](api-contracts.md) · [events.md](events.md) · [spec.md](../specs/queue-platform/spec.md) · [16 validation-rules.md](../done/16-bottom-panel-queue/contracts/validation-rules.md)

---

## 0. 校验分层总览

| 层 | 校验内容 | 失败行为 | 实施位置 |
|----|---------|---------|----------|
| **类型系统** | `TaskStatus` 7 状态 / `TaskKind` 4 Kind / `GenericTask` 联合类型 | TypeScript 编译错误 | `src/shared/queue/types.ts` |
| **API 入口** | query 参数（status 枚举、moduleKind 枚举、limit 范围）| 4xx 响应 + 错误码 | `queueApi.fetchTasks` 等 |
| **SSE 入口** | 32 事件名 + payload 字段（moduleKind 强类型）| console.warn + 丢弃事件 | `useTaskPlatformSse` listener |
| **Store 入口** | tasks Map 大小（≤ 200）、progress 范围、状态机转换、跨 module 命名空间 | console.warn + 拒绝写入 | `useTaskPlatformStore` actions |
| **组件层** | 6 视图状态派生（per-module × 4 + 整体 × 4）| 渲染对应状态视图 | `TaskPlatformView` |
| **持久化** | localStorage key `amh-task-platform` v2、5 字段（viewMode/module/sortBy/filter/groupBy）| fallback 默认值 + v1→v2 迁移 | `useTaskPlatformSortStore` persist |
| **不变式** | INV-001~INV-012（spec §3，10 强制 + 2 建议）| console.error + 防御性修复 | runtime assertion |

---

## 1. 任务数据校验（消费 4 module 跨 32 SSE 事件）

### 1.1 TaskStatus 7 状态校验（5 状态 + 2 边界态）

> **基础 6 状态见** [16 validation-rules.md §1.1](../done/16-bottom-panel-queue/contracts/validation-rules.md#11-taskstatus-枚举校验) · **21 扩展**：新增 `cancelling` 边界态

| Spec 状态 | TaskStatus 字面量 | 含义 | 视觉 emoji |
|----------|------------------|------|-----------|
| pending | `'pending'` | ⏳ 等待中 | ⏳ |
| running | `'running'` | 🔄 进行中 | 🔄 |
| paused | `'paused'` | ⏸ 已暂停 | ⏸ |
| completed | `'completed'` | ✅ 已完成 | ✅ |
| failed | `'failed'` | ❌ 失败 | ❌ |
| cancelled | `'cancelled'` | 🚫 已取消 | 🚫 |
| **cancelling（21 新增）** | `'cancelling'` | ⟳ 取消中（乐观更新过渡态）| ⟳ |

#### 1.1.1 校验函数

```typescript
// src/shared/queue/validators/taskStatus.ts (21 新增)

import type { TaskStatus } from '../types';

export const TASK_STATUSES: readonly TaskStatus[] = [
  'pending', 'running', 'paused', 'completed',
  'failed', 'cancelled', 'cancelling',
] as const;

export function isValidTaskStatus(s: unknown): s is TaskStatus {
  return typeof s === 'string' && (TASK_STATUSES as readonly string[]).includes(s);
}

export function getStatusEmoji(status: TaskStatus): string {
  return {
    pending: '⏳',
    running: '🔄',
    paused: '⏸',
    completed: '✅',
    failed: '❌',
    cancelled: '🚫',
    cancelling: '⟳',
  }[status];
}
```

#### 1.1.2 校验失败行为

| 场景 | 行为 |
|------|------|
| API 返回未知 status | `useTaskPlatformStore.upsertTask` 拒绝写入 + `console.warn('Unknown task status: {s}')` |
| SSE payload 缺 status | listener 丢弃事件 + `console.warn('task.status event missing status field')` |
| 状态机非法转换 | 拒绝更新 + `console.error('Illegal state transition: {from} → {to}')` |
| cancelling 状态泄漏到组件 | TaskPlatformView 渲染橙色 ⟳ + animate-spin（21 新增样式） |

### 1.2 TaskKind 4 Kind 校验（21 新增）

```typescript
// src/shared/queue/validators/taskKind.ts (21 新增)

import type { TaskKind } from '../types';

export const TASK_KINDS: readonly TaskKind[] = ['task', 'model', 'asset', 'diagnostic'] as const;

export function isValidTaskKind(s: unknown): s is TaskKind {
  return typeof s === 'string' && (TASK_KINDS as readonly string[]).includes(s);
}

/** 模块图标（21 新增，TaskPlatformView 渲染用） */
export function getModuleIcon(kind: TaskKind): string {
  return {
    task: 'ListTodo',
    model: 'Boxes',
    asset: 'FolderOpen',
    diagnostic: 'Activity',
  }[kind];
}

/** 模块 emoji（21 新增，StatusBar / ListTodo 行内显示） */
export function getModuleEmoji(kind: TaskKind): string {
  return {
    task: '📋',
    model: '📦',
    asset: '📁',
    diagnostic: '🔍',
  }[kind];
}
```

#### 1.2.1 校验失败行为

| 场景 | 行为 |
|------|------|
| API 返回未知 moduleKind | 拒绝写入 + `console.warn('Unknown task moduleKind: {k}')` |
| 32 SSE 事件 moduleKind 不匹配 | listener 丢弃事件 + `console.error('SSE event moduleKind mismatch')` |
| TaskPayload 类型与 moduleKind 不匹配 | 拒绝写入 + TS 编译时拦截（discriminated union） |

### 1.3 TaskPriority 枚举校验（沿用 16）

```typescript
export const TASK_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export const PRIORITY_ORDER: Record<TaskPriority, number> = {
  low: 1, normal: 2, high: 3, urgent: 4,
};

export function isValidTaskPriority(p: unknown): p is TaskPriority {
  return typeof p === 'string' && (TASK_PRIORITIES as readonly string[]).includes(p);
}
```

### 1.4 progress 范围校验（沿用 16）

```typescript
export const PROGRESS_MIN = 0;
export const PROGRESS_MAX = 100;

export function isValidProgress(p: unknown): p is number {
  return typeof p === 'number' && Number.isFinite(p) && p >= PROGRESS_MIN && p <= PROGRESS_MAX;
}

export function clampProgress(p: number): number {
  if (Number.isNaN(p)) return 0;
  return Math.max(PROGRESS_MIN, Math.min(PROGRESS_MAX, p));
}
```

#### 1.4.1 校验失败行为

| 场景 | 行为 |
|------|------|
| API 返回 progress < 0 | `clampProgress(0)` 后写入；console.warn |
| API 返回 progress > 100 | `clampProgress(100)` 后写入；console.warn |
| API 返回 progress = NaN | `clampProgress(NaN)` → 0；console.warn |
| SSE 推送 progress = 120 | `clampProgress(100)` 后写入；UI 显示 100% |

### 1.5 ISO 8601 时间戳校验（沿用 16）

```typescript
const ISO_8601_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

export function isValidISOTimestamp(s: unknown): s is string {
  return typeof s === 'string' && ISO_8601_REGEX.test(s) && !Number.isNaN(Date.parse(s));
}
```

#### 1.5.1 校验失败行为

| 场景 | 行为 |
|------|------|
| createdAt 缺失或非法 | 拒绝 upsertTask + console.error |
| startedAt / completedAt 缺失或非法 | 静默跳过（optional 字段）|

### 1.6 ModelDownloadPayload 校验（21 接入 09）

```typescript
// src/shared/queue/validators/modelDownload.ts (21 新增)

import type { ModelDownloadPayload } from '../types';

export function isValidModelDownloadPayload(p: unknown): p is ModelDownloadPayload {
  if (typeof p !== 'object' || p === null) return false;
  const obj = p as Record<string, unknown>;
  return (
    typeof obj.modelId === 'string' && obj.modelId.length > 0 &&
    typeof obj.size === 'number' && obj.size >= 0 &&
    typeof obj.downloaded === 'number' && obj.downloaded >= 0 && obj.downloaded <= obj.size &&
    typeof obj.speed === 'number' && obj.speed >= 0 &&
    typeof obj.eta === 'number' && obj.eta >= 0 &&
    (obj.checksum === null || typeof obj.checksum === 'string') &&
    typeof obj.targetPath === 'string'
  );
}

export function formatBytesPerSecond(bytesPerSec: number): string {
  if (bytesPerSec >= 1024 * 1024) return `${(bytesPerSec / 1024 / 1024).toFixed(1)} MB/s`;
  if (bytesPerSec >= 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${bytesPerSec} B/s`;
}

export function formatEta(seconds: number): string {
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)} 小时 ${Math.floor((seconds % 3600) / 60)} 分`;
  if (seconds >= 60) return `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
  if (seconds > 0) return `${seconds} 秒`;
  return '即将完成';
}
```

#### 1.6.1 校验失败行为

| 场景 | 行为 |
|------|------|
| downloaded > size | 拒绝写入 + console.error |
| checksum 格式非法（BLAKE3 应为 64 hex）| 静默跳过（不强制格式）|
| speed 为负数 | 强制 0 |
| modelId 为空 | 拒绝写入 + console.error |

### 1.7 DiagnosticCollectPayload 校验（21 接入 18）

```typescript
// src/shared/queue/validators/diagnosticCollect.ts (21 新增)

import type { DiagnosticCollectPayload } from '../types';

export const DIAGNOSTIC_LEVELS = ['info', 'warning', 'error'] as const;
export const DIAGNOSTIC_SOURCES = ['api', 'react', 'scanner', 'plugin', 'manual', 'unhandledrejection'] as const;

export function isValidDiagnosticLevel(s: unknown): boolean {
  return typeof s === 'string' && (DIAGNOSTIC_LEVELS as readonly string[]).includes(s);
}

export function isValidDiagnosticSource(s: unknown): boolean {
  return typeof s === 'string' && (DIAGNOSTIC_SOURCES as readonly string[]).includes(s);
}

export function isValidDiagnosticCollectPayload(p: unknown): p is DiagnosticCollectPayload {
  if (typeof p !== 'object' || p === null) return false;
  const obj = p as Record<string, unknown>;
  return (
    typeof obj.issueId === 'string' && obj.issueId.length > 0 &&
    isValidDiagnosticLevel(obj.level) &&
    isValidDiagnosticSource(obj.source) &&
    (obj.contextJson === undefined || typeof obj.contextJson === 'string')
  );
}
```

---

## 2. 状态机转换校验（5 状态 + 2 边界态 跨 4 module 复用）

### 2.1 合法转换矩阵（5 状态 + 2 边界态 = 7 状态）

> **基础 6 状态矩阵见** [16 validation-rules.md §2.1](../done/16-bottom-panel-queue/contracts/validation-rules.md#21-合法转换矩阵) · **21 扩展**：新增 `cancelling` 边界态 + 跨 4 module 共享

| from \ to | pending | running | paused | completed | failed | cancelled | cancelling（21 新增）|
|-----------|:------:|:------:|:------:|:---------:|:------:|:---------:|:-------------------:|
| **pending** | — | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ |
| **running** | ❌ | — | ✅ | ✅ | ✅ | ✅ | ✅ |
| **paused** | ✅ (resume) | ✅ (resume) | — | ❌ | ❌ | ✅ | ❌ |
| **completed** | ❌ | ❌ | ❌ | — | ❌ | ❌ | ❌ |
| **failed** | ✅ (retry) | ❌ | ❌ | ❌ | — | ❌ | ❌ |
| **cancelled** | ❌ | ❌ | ❌ | ❌ | ❌ | — | ❌ |
| **cancelling（21 新增）** | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ | — |

**21 跨 module 复用规则**：

```
✅ 7 状态 × 4 module 共享同一矩阵（INV-006 强制）
✅ 任意 module 的 task 都遵循相同的合法转换
✅ 状态机非法转换：拒绝更新 + console.error
❌ 禁止 4 module 各自定义独立状态机
❌ 禁止引入第 8 状态（除非新 change 提案）
```

### 2.2 转换校验函数

```typescript
// src/shared/queue/validators/taskStateMachine.ts (21 新增 — 沿用 16 模式 + 7 状态扩展)

import type { TaskStatus } from '../types';

const VALID_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  pending:    ['running', 'cancelled'],
  running:    ['paused', 'completed', 'failed', 'cancelled', 'cancelling'],  // 21 扩展：cancelling
  paused:     ['pending', 'running', 'cancelled'],
  completed:  [],
  failed:     ['pending'],
  cancelled:  [],
  cancelling: ['completed', 'cancelled'],  // 21 新增
};

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  if (from === to) return true; // 幂等
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: TaskStatus, to: TaskStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Illegal state transition: ${from} → ${to}`);
  }
}

/** 跨 module 状态机一致性（INV-006） */
export function canTransitionByModule(
  moduleKind: 'task' | 'model' | 'asset' | 'diagnostic',
  from: TaskStatus,
  to: TaskStatus
): boolean {
  // 21 简化：4 module 共享同一矩阵
  return canTransition(from, to);
}
```

### 2.3 校验失败行为

| 场景 | 行为 |
|------|------|
| 用户点击取消完成的任务 | `useTaskPlatformStore.optimisticUpdate` 拒绝 + console.warn；UI 不更新；toast.error('任务已终态，无法取消') |
| SSE 推送非法转换 | listener 拒绝 upsertTask + console.error('Illegal transition: {from} → {to}') |
| API 409 (301002/301004) | `rollbackUpdate` + toast.error |
| 32 事件跨 module 状态冲突 | console.error + 不写入 store |

---

## 3. 列表加载校验（6 视图状态派生）

### 3.1 per-module 加载状态机（4 状态）

```
   idle ──fetchTasks({moduleKind})──> loading ──成功──> ready
                                       │
                                       └──失败──> error ──fetchTasks()──> loading
```

### 3.2 校验规则

| 规则 | 校验 | 失败行为 |
|------|------|---------|
| 并发 fetch 防护 | `loadStatus !== 'loading'` 时才允许 fetch | 第二次 fetchTasks() 调用直接返回上次 Promise |
| error 非空 | `loadStatus === 'error' ⇒ error !== null` | render 错误视图 + [重试] 按钮 |
| 空数据判定 | `tasks.size === 0 && loadStatus === 'ready' && error === null` ⇒ 渲染空状态 | INV-004 |
| 加载态判定 | `loadStatus === 'loading'` ⇒ 渲染骨架屏 | spec §9.3 |

```typescript
// src/shared/queue/validators/viewState.ts (21 新增)

import type { GenericTask, TaskKind } from '../types';

export type ViewStateKind = 'loading' | 'empty' | 'error' | 'ready';

export interface ViewState {
  kind: ViewStateKind;
  error?: string;
  hasTasks?: boolean;
}

export type ModuleViewStates = Record<TaskKind, ViewState>;

/** per-module 视图状态派生（单 module，4 状态互斥） */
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

/** 整体视图状态派生（4 module 聚合，4 状态互斥，INV-007） */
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
```

### 3.3 强制规则

```
✅ 4 状态互斥（loading/empty/error/ready），per-module 与整体均互斥
✅ 整体状态 = per-module 聚合（ANY loading → loading / ANY error → error / ALL empty → empty / 否则 ready）
✅ 派生函数为纯函数（无副作用）
❌ 禁止引入第 5 状态
❌ 禁止派生函数依赖外部状态
```

---

## 4. 排序校验（TaskPlatformSortBy 4 字面量 + 视图模式 3 字面量）

### 4.1 sortBy 枚举

```typescript
// src/shared/queue/validators/taskPlatformSort.ts (21 新增)

export const TASK_PLATFORM_SORT_OPTIONS = [
  'createdAt-desc',  // 默认
  'createdAt-asc',
  'priority-desc',
  'status',
] as const;

export const VIEW_MODES = ['grouped', 'switcher', 'mixed'] as const;
export const GROUP_BY_OPTIONS = ['module', 'status', 'none'] as const;

export function isValidTaskPlatformSort(s: unknown): s is TaskPlatformSortBy {
  return typeof s === 'string' && (TASK_PLATFORM_SORT_OPTIONS as readonly string[]).includes(s);
}

export function isValidViewMode(s: unknown): s is ViewMode {
  return typeof s === 'string' && (VIEW_MODES as readonly string[]).includes(s);
}

export function isValidGroupBy(s: unknown): s is GroupBy {
  return typeof s === 'string' && (GROUP_BY_OPTIONS as readonly string[]).includes(s);
}

export function parseTaskPlatformSort(raw: string | null): TaskPlatformSortBy {
  if (raw && isValidTaskPlatformSort(raw)) return raw;
  return 'createdAt-desc'; // fallback
}
```

### 4.2 排序函数（4 module 通用）

```typescript
export function sortTasks(tasks: GenericTask[], sortBy: TaskPlatformSortBy): GenericTask[] {
  const sorted = Array.from(tasks.values());
  switch (sortBy) {
    case 'createdAt-desc':
      return sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case 'createdAt-asc':
      return sorted.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    case 'priority-desc':
      return sorted.sort((a, b) => {
        const pa = PRIORITY_ORDER[b.priority] - PRIORITY_ORDER[a.priority];
        if (pa !== 0) return pa;
        return b.createdAt.localeCompare(a.createdAt);
      });
    case 'status':
      return sorted.sort((a, b) => {
        const sa = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
        if (sa !== 0) return sa;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }
}

const STATUS_ORDER: Record<TaskStatus, number> = {
  running: 0, pending: 1, paused: 2, cancelling: 3,
  failed: 4, completed: 5, cancelled: 6,
};
```

### 4.3 持久化校验（v2 + v1→v2 迁移）

| 规则 | 校验 | 失败行为 |
|------|------|---------|
| localStorage key 格式 | 必须是 `amh-task-platform` | 拒绝 persist |
| 5 字段字面量 | `parseTaskPlatformSort` / `isValidViewMode` / `isValidGroupBy` | 非法值 → fallback 默认 |
| version 兼容性 | v1 → v2 迁移函数 | 读取 v1 旧数据并转换 |
| 跨 module 隔离 | persist key 命名空间 `amh-task-platform-{module}`（INV-009 验证）| 重复 key → 自动覆盖（按设计） |

---

## 5. 批量操作校验（4 按钮 × 4 module 启用条件）

### 5.1 批量按钮启用条件（4 module 通用）

| 按钮 | 启用条件 | 跨 module 语义 |
|------|---------|----------------|
| 暂停全部 | `tasks.filter(t => t.status === 'running').length > 0` | task 暂停 / model 暂停下载 / asset 暂停扫描 / diagnostic 暂停采集（各 module 独立触发）|
| 取消全部 | `tasks.filter(t => ['running', 'pending', 'paused', 'cancelling'].includes(t.status)).length > 0` | 同上但**单 module 复用**（NG-5 不实现跨模块批量）|
| 重试失败项 | `tasks.filter(t => t.status === 'failed').length > 0` | 各 module 独立触发 retry 端点 |
| 🗑 清除已完成 | `tasks.filter(t => ['completed', 'cancelled'].includes(t.status)).length > 0` | 各 module 独立清理 |

```typescript
// src/shared/queue/validators/batchActions.ts (21 新增)

import type { GenericTask, TaskKind, TaskStatus } from '../types';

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
  return counts.pending + counts.running + counts.paused + counts.cancelling > 0;
}

export function canBatchRetry(counts: BatchCounts): boolean {
  return counts.failed > 0;
}

export function canClearCompleted(counts: BatchCounts): boolean {
  return counts.completed + counts.cancelled > 0;
}

/** 跨 module 批量启用条件（NG-5：单 module 复用） */
export function canBatchByModule(tasks: Iterable<GenericTask>, kind: TaskKind): BatchCounts {
  const moduleTasks = Array.from(tasks).filter(t => t.moduleKind === kind);
  return countBatchable(moduleTasks);
}
```

### 5.2 批量操作前确认

| 操作 | 确认对话框 | 默认行为 |
|------|----------|---------|
| 暂停 N 个（按 module）| 「确定暂停 {module} 模块的 N 个运行中任务？」| [确认] → 调 batch 端点 |
| 取消 N 个（按 module）| 「确定取消 {module} 模块的 N 个活跃任务？此操作不可撤销」| [确认] → 调 batch 端点 |
| 重试 N 个（按 module）| 「重试 {module} 模块的 N 个失败任务？」| [确认] → 调 batch 端点 |
| 清除 N 个（按 module）| 「清除 {module} 模块的 N 个已完成任务？」| [确认] → 调 delete 端点 |

---

## 6. API 请求参数校验（4 module URL 模式）

### 6.1 fetchTasks 查询参数

| 参数 | 类型 | 校验 | 失败行为 |
|------|------|------|---------|
| `moduleKind` | `TaskKind` | 必须在 TASK_KINDS 中（4 字面量）| 客户端预校验；非法 → 默认 'task'；API 端 400 |
| `status[]` | `TaskStatus[]` | 每个值必须在 TASK_STATUSES 中（7 字面量）| 客户端预校验：过滤非法值；API 端 400 |
| `limit` | `number` | 1 ≤ limit ≤ 200 | clamp 到 [1, 200]；API 端 400 |

```typescript
// src/api-client/queue.ts (21 升级)

export function validateFetchParams(params?: FetchTasksParams): FetchTasksParams {
  if (!params) return { limit: 200 };
  const result: FetchTasksParams = { limit: 200 };

  if (params.moduleKind && isValidTaskKind(params.moduleKind)) {
    result.moduleKind = params.moduleKind;
  }
  if (params.status) {
    result.status = params.status.filter(isValidTaskStatus);
  }
  if (params.limit !== undefined) {
    result.limit = Math.max(1, Math.min(200, Math.floor(params.limit)));
  }
  return result;
}
```

### 6.2 单任务操作参数（4 module URL 模式）

| 端点 | 参数 | 校验 |
|------|------|------|
| `POST /api/{moduleKind}/tasks/{id}/cancel` | id 非空 + moduleKind ∈ TASK_KINDS | 客户端不校验（API 端 404）；UI 在点击时 tasks.has(id) |
| `POST /api/{moduleKind}/tasks/{id}/retry` | 同上 | 同上 |
| `POST /api/{moduleKind}/tasks/{id}/pause` | 同上 | 同上 |
| `DELETE /api/{moduleKind}/tasks/completed` | moduleKind ∈ TASK_KINDS | 客户端预校验 |

### 6.3 跨 module 路由校验

| 场景 | 校验 | 失败行为 |
|------|------|---------|
| moduleKind 不在 4 Kind 中 | 拒绝 + console.error | toast.error('模块未就绪') |
| API 端 404 (901001) | rollback + toast.error | 渲染「模块服务暂时不可用」+ [重试] |
| 5 端点 URL 跨 module 切换 | URL 路径动态拼接 | 失败时回退到 'task' module |

---

## 7. 12 INV 完整清单（不变式）

> spec §3 INV-001 ~ INV-012 — 10 强制 + 2 建议

### 7.1 INV-001（排序持久化，v2 + v1→v2 迁移）

```
∀ user session, useTaskPlatformSortStore 5 字段（viewMode/module/sortBy/filter/groupBy）
持久化到 localStorage('amh-task-platform' v2)
刷新页面后 5 字段保持原值
默认值为 viewMode='grouped' / module='all' / sortBy='createdAt-desc' / filter={} / groupBy='module'
v1 'amh-queue-filter' 数据自动迁移到 v2
```

**实现位置**：`useTaskPlatformSortStore` persist middleware（Zustand v2 + migrate 函数）

**验证**：
```typescript
it('INV-001: 5 字段持久化到 localStorage', () => {
  useTaskPlatformSortStore.getState().setSortBy('priority-desc');
  expect(localStorage.getItem('amh-task-platform')).toContain('priority-desc');
});
```

### 7.2 INV-002（SSE 实时性 P95 < 500ms，32 事件 + 100 任务并发）

```
SSE 推送 → onmessage → upsertTask → 组件 re-render
端到端延迟 P95 < 500ms（100 任务并发 + 32 事件订阅 + 4 module）
```

**实现位置**：`useTaskPlatformSse` + `useTaskPlatformStore.upsertTask`（O(1) Map 写入）

**验证**：性能测试 `__tests__/perf/taskPlatformLatency.test.ts`

### 7.3 INV-003（乐观更新 + 跨 module 回滚）

```
user 点击 → optimisticUpdate (status 立即变更) → API 调用
成功: 32 SSE 事件确认 → upsertTask（保持一致）
失败: rollbackUpdate → toast.error
跨 module: 4 module 共享同一 snapshot + rollback 模式
```

**实现位置**：`useTaskPlatformStore.optimisticUpdate` + `rollbackUpdate`

### 7.4 INV-004（空数据严格判定，per-module + 整体 6 状态互斥）

```
per-module:
  tasks.size === 0 && loadStatus === 'ready' && error === null
  ⇒ 渲染 <EmptyQueueState moduleKind={kind} />

整体:
  4 module 状态聚合 → deriveOverallViewState
  4 状态互斥（loading/empty/error/ready）
```

**实现位置**：`deriveModuleViewState` + `deriveOverallViewState` + `TaskPlatformView` 渲染逻辑

### 7.5 INV-005（活跃 Tab 才订阅 SSE）

```
panelStore.activeBottomPanelTab === 'queue' ⇒ useTaskPlatformSse active=true
panelStore.activeBottomPanelTab !== 'queue' ⇒ useTaskPlatformSse active=false → 关闭 EventSource
32 事件订阅仅在 active=true 时注册
```

**实现位置**：`useTaskPlatformSse(active)` + `panelStore` 订阅

### 7.6 INV-006（状态机合法转换，5 状态 + 2 边界态 跨 4 module 共享）

```
∀ moduleKind ∈ {task, model, asset, diagnostic}
∀ transition, canTransition(from, to) === true
7 状态 × 4 module 共享同一矩阵（pending/running/paused/completed/failed/cancelled/cancelling）
非法转换：拒绝 + console.error
```

**实现位置**：`canTransition` + `canTransitionByModule` + `useTaskPlatformStore` actions

### 7.7 INV-007（视图状态派生唯一性，6 状态 = 4 module × 4 + 整体 × 4）

```
∀ moduleKind, deriveModuleViewState 返回 4 状态互斥（loading/empty/error/ready）
∀ 4 module 状态, deriveOverallViewState 聚合返回 4 状态互斥
per-module 状态与整体状态无冲突（前者用 moduleTasks 过滤，后者聚合）
```

**实现位置**：`deriveModuleViewState` + `deriveOverallViewState` + `TaskPlatformView` 渲染逻辑

### 7.8 INV-008（跨模块命名空间隔离，moduleKind 字段强类型）

```
∀ task ∈ tasks.values(), task.moduleKind ∈ {task, model, asset, diagnostic}
32 SSE 事件 payload 必含 moduleKind
moduleKind 不匹配的事件拒绝写入
TS 编译时 exhaustive switch 强制
```

**实现位置**：`GenericTask` discriminated union + `useTaskPlatformSse.handleTaskEvent`

### 7.9 INV-009（持久化 key 命名空间唯一性）

```
localStorage key 命名空间: 'amh-task-platform' v2（21 唯一）
旧 16 'amh-queue-filter' v1 → v2 自动迁移
跨 module 不冲突（module 字段在 store 内，不在 key 中）
```

**实现位置**：`useTaskPlatformSortStore` persist name='amh-task-platform' + version=2

### 7.10 INV-010（SSE 事件按 module 命名空间，32 事件 0 冲突）

```
32 事件命名空间:
  task.* (8) + model.* (8) + asset.* (8) + diagnostic.* (8) = 32
4 module 互不重叠
camelCase 主格式 + snake_case 兼容别名
命名空间冲突检测: 0 冲突
```

**实现位置**：`ALL_32_EVENTS_CAMEL` + `ALL_32_EVENTS_SNAKE` + `EVENT_ALIAS` 常量

### 7.11 INV-011（建议：TaskKind 判别联合，switch 必须 exhaustive）

```
∀ switch (task.moduleKind), 4 case 必须全部覆盖
TS strict + noFallthroughCasesInSwitch 编译时保证
GenericTask 联合类型穷尽性检查
```

**实现位置**：`tsconfig.json` strict + noFallthroughCasesInSwitch

### 7.12 INV-012（建议：GenericTask 序列化兼容 localStorage）

```
GenericTask 可序列化（JSON.stringify / JSON.parse 完整往返）
无循环引用
无函数 / Symbol / undefined 值
payload.contextJson 为 string（非 object 嵌套）
```

**实现位置**：`JSON.stringify(task)` + `JSON.parse(json)` 单元测试

---

## 8. 三栏对照（Spec ↔ Domain ↔ Validation）

| Spec 需求 | Domain Model 定义 | Validation 校验 |
|----------|------------------|----------------|
| 5 状态机 + 2 边界态 | `TaskStatus` 7 状态 | `canTransition` 状态机 + `assertTransition` |
| 4 Kind 联合类型 | `TaskKind` 4 字面量 + `GenericTask` 联合 | `isValidTaskKind` + TS exhaustive |
| 32 SSE 事件 | 32 事件命名空间 | `ALL_32_EVENTS_CAMEL` + 冲突检测矩阵 |
| 17 actions 跨 4 module | `useTaskPlatformStore` 17 actions | INV-003 乐观更新 |
| progress ∈ [0, 100] | `BaseTask.progress: number` | `isValidProgress` + `clampProgress` |
| moduleKind 过滤值 | `FetchTasksParams.moduleKind: TaskKind` | `validateFetchParams` + `isValidTaskKind` |
| 排序默认 createdAt 倒序 | `useTaskPlatformSortStore.sortBy` | `parseTaskPlatformSort` + persist v2 |
| 持久化到 localStorage v2 | localStorage key `amh-task-platform` v2 | persist middleware + migrate 函数 |
| 空数据判定（per-module + 整体）| 6 视图状态派生 | `deriveModuleViewState` + `deriveOverallViewState` |
| 取消终态任务 | `cancelTask` API | `assertTransition` + UI 按钮 disabled |
| 批量按钮 N=0 禁用 | `BatchCounts` | `countBatchable` + 按钮 enabled 绑定 |
| P95 < 500ms | INV-002 | 性能测试 |
| SSE 切 Tab 关闭 | `useTaskPlatformSse(active)` | `useEffect` cleanup |
| 32 事件命名空间 0 冲突 | 4 module × 8 事件 | `ALL_32_EVENTS_CAMEL` + 冲突检测 |
| ModelDownloadPayload | 09 接入 | `isValidModelDownloadPayload` + format helpers |
| DiagnosticCollectPayload | 18 接入 | `isValidDiagnosticCollectPayload` |

---

## 9. 错误码与 Toast 文案

| 错误场景 | 错误码（消费 4 module）| Toast 文案 |
|---------|---------------------|-----------|
| 任务不存在 | 301001 | 「任务不存在」|
| 状态不允许 | 301002 | 「任务已终态，无法操作」|
| 取消失败（终态）| 301004 | 「取消失败: 任务已处于终态」|
| 模块路由不存在 | 901001 | 「模块服务未就绪」|
| 任务池已满 | 301003 | 「任务池已满，请稍后再试」|
| 任务提交参数校验失败 | 301005 | 「任务参数校验失败」|
| 网络断开 | — | 「网络错误: 请检查连接后重试」|
| 服务器 500 | — | 「服务错误: {message}」|
| 服务器 503 | — | 「任务服务暂时不可用」|
| SSE 连接断开 | — | 不弹 toast；显示「🔴 实时连接断开」指示器 |
| 限流 429 | — | 「操作过于频繁，请稍后再试」|
| 重试失败任务非 failed 状态 | 301002 | 「仅失败任务可重试」|
| **跨 module 路由 404（21 新增）** | 901001 | 「{module} 模块未就绪」|
| **持久化迁移失败（21 新增）** | — | 「排序配置升级失败，已重置为默认」|

---

## 10. Contract Test 校验用例骨架

### 10.1 状态机转换校验（5 状态 + 2 边界态 + 跨 4 module）

```typescript
// src/__tests__/contracts/validators/taskStateMachine.test.ts
import { describe, it, expect } from 'vitest';
import { canTransition, assertTransition, canTransitionByModule } from '@shared/queue/validators/taskStateMachine';

describe('TaskStateMachine Validator Contract (7 状态 × 4 module)', () => {
  it('canTransition: pending → running should be allowed', () => {
    expect(canTransition('pending', 'running')).toBe(true);
  });

  it('canTransition: running → cancelled should be allowed', () => {
    expect(canTransition('running', 'cancelled')).toBe(true);
  });

  it('canTransition: running → cancelling (21 新增边界态) should be allowed', () => {
    expect(canTransition('running', 'cancelling')).toBe(true);
  });

  it('canTransition: cancelling → cancelled (21 新增) should be allowed', () => {
    expect(canTransition('cancelling', 'cancelled')).toBe(true);
  });

  it('canTransition: cancelling → completed (21 新增, API 直接确认) should be allowed', () => {
    expect(canTransition('cancelling', 'completed')).toBe(true);
  });

  it('canTransition: completed → running should be denied (terminal state)', () => {
    expect(canTransition('completed', 'running')).toBe(false);
    expect(() => assertTransition('completed', 'running')).toThrow('Illegal state transition');
  });

  it('canTransition: failed → pending (retry) should be allowed', () => {
    expect(canTransition('failed', 'pending')).toBe(true);
  });

  it('canTransition: cancelled → any should be denied (terminal state)', () => {
    expect(canTransition('cancelled', 'pending')).toBe(false);
    expect(canTransition('cancelled', 'running')).toBe(false);
  });

  it('canTransition: same state should be allowed (idempotent)', () => {
    expect(canTransition('running', 'running')).toBe(true);
  });

  it('canTransitionByModule: 4 module 共享同一矩阵', () => {
    expect(canTransitionByModule('task', 'running', 'paused')).toBe(true);
    expect(canTransitionByModule('model', 'running', 'paused')).toBe(true);
    expect(canTransitionByModule('asset', 'running', 'paused')).toBe(true);
    expect(canTransitionByModule('diagnostic', 'running', 'paused')).toBe(true);
  });
});
```

### 10.2 progress 校验（沿用 16）

```typescript
// src/__tests__/contracts/validators/progress.test.ts
import { describe, it, expect } from 'vitest';
import { isValidProgress, clampProgress } from '@shared/queue/validators/taskStatus';

describe('Progress Validator Contract', () => {
  it('isValidProgress: 0, 50, 100 should be valid', () => {
    expect(isValidProgress(0)).toBe(true);
    expect(isValidProgress(50)).toBe(true);
    expect(isValidProgress(100)).toBe(true);
  });

  it('isValidProgress: -1, 101, NaN should be invalid', () => {
    expect(isValidProgress(-1)).toBe(false);
    expect(isValidProgress(101)).toBe(false);
    expect(isValidProgress(NaN)).toBe(false);
    expect(isValidProgress('50')).toBe(false);
  });

  it('clampProgress: out-of-range values should be clamped', () => {
    expect(clampProgress(-10)).toBe(0);
    expect(clampProgress(120)).toBe(100);
    expect(clampProgress(NaN)).toBe(0);
    expect(clampProgress(50)).toBe(50);
  });
});
```

### 10.3 视图状态派生校验（6 状态 = per-module × 4 + 整体 × 4）

```typescript
// src/__tests__/contracts/validators/viewState.test.ts
import { describe, it, expect } from 'vitest';
import { deriveModuleViewState, deriveOverallViewState } from '@shared/queue/validators/viewState';
import type { GenericTask, TaskKind } from '@shared/queue/types';

describe('ViewState 派生 Contract (6 状态互斥)', () => {
  it('deriveModuleViewState: loading should return loading state', () => {
    expect(deriveModuleViewState([], 'loading', null)).toEqual({ kind: 'loading' });
  });

  it('deriveModuleViewState: error should return error state when error', () => {
    expect(deriveModuleViewState([], 'error', 'Network Error'))
      .toEqual({ kind: 'error', error: 'Network Error' });
  });

  it('deriveModuleViewState: empty should return empty state (INV-004)', () => {
    expect(deriveModuleViewState([], 'ready', null)).toEqual({ kind: 'empty' });
  });

  it('deriveModuleViewState: ready should return ready state when has tasks', () => {
    const tasks = [{ id: '1', moduleKind: 'task', status: 'running', progress: 50 } as GenericTask];
    expect(deriveModuleViewState(tasks, 'ready', null))
      .toEqual({ kind: 'ready', hasTasks: true });
  });

  it('deriveOverallViewState: ANY loading → 整体 loading', () => {
    const states: any = {
      task: { kind: 'loading' },
      model: { kind: 'ready', hasTasks: true },
      asset: { kind: 'ready', hasTasks: false },
      diagnostic: { kind: 'empty' },
    };
    expect(deriveOverallViewState(states)).toEqual({ kind: 'loading' });
  });

  it('deriveOverallViewState: ANY error → 整体 error', () => {
    const states: any = {
      task: { kind: 'ready', hasTasks: true },
      model: { kind: 'error', error: 'Model not found' },
      asset: { kind: 'ready', hasTasks: false },
      diagnostic: { kind: 'empty' },
    };
    expect(deriveOverallViewState(states)).toEqual({ kind: 'error', error: 'Model not found' });
  });

  it('deriveOverallViewState: ALL empty → 整体 empty', () => {
    const states: any = {
      task: { kind: 'empty' },
      model: { kind: 'empty' },
      asset: { kind: 'empty' },
      diagnostic: { kind: 'empty' },
    };
    expect(deriveOverallViewState(states)).toEqual({ kind: 'empty' });
  });

  it('deriveOverallViewState: ANY ready + hasTasks → 整体 ready', () => {
    const states: any = {
      task: { kind: 'ready', hasTasks: true },
      model: { kind: 'empty' },
      asset: { kind: 'empty' },
      diagnostic: { kind: 'empty' },
    };
    expect(deriveOverallViewState(states)).toEqual({ kind: 'ready', hasTasks: true });
  });
});
```

### 10.4 排序持久化校验（含 v1→v2 迁移）

```typescript
// src/__tests__/contracts/validators/taskPlatformSort.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { useTaskPlatformSortStore } from '@stores/taskPlatformSortStore';
import { isValidTaskPlatformSort, parseTaskPlatformSort, sortTasks, isValidViewMode, isValidGroupBy } from '@shared/queue/validators/taskPlatformSort';

describe('TaskPlatformSort Validator Contract (5 字段 + v2 持久化)', () => {
  beforeEach(() => {
    localStorage.clear();
    useTaskPlatformSortStore.setState({
      viewMode: 'grouped', module: 'all', sortBy: 'createdAt-desc', filter: {}, groupBy: 'module',
    });
  });

  it('isValidTaskPlatformSort: should accept valid sortBy values', () => {
    expect(isValidTaskPlatformSort('createdAt-desc')).toBe(true);
    expect(isValidTaskPlatformSort('createdAt-asc')).toBe(true);
    expect(isValidTaskPlatformSort('priority-desc')).toBe(true);
    expect(isValidTaskPlatformSort('status')).toBe(true);
  });

  it('isValidTaskPlatformSort: should reject invalid sortBy values', () => {
    expect(isValidTaskPlatformSort('invalid')).toBe(false);
    expect(isValidTaskPlatformSort(null)).toBe(false);
    expect(isValidTaskPlatformSort(123)).toBe(false);
  });

  it('isValidViewMode: should accept 3 view modes', () => {
    expect(isValidViewMode('grouped')).toBe(true);
    expect(isValidViewMode('switcher')).toBe(true);
    expect(isValidViewMode('mixed')).toBe(true);
    expect(isValidViewMode('unknown')).toBe(false);
  });

  it('isValidGroupBy: should accept 3 group by options', () => {
    expect(isValidGroupBy('module')).toBe(true);
    expect(isValidGroupBy('status')).toBe(true);
    expect(isValidGroupBy('none')).toBe(true);
  });

  it('parseTaskPlatformSort: should fallback to default for invalid input', () => {
    expect(parseTaskPlatformSort(null)).toBe('createdAt-desc');
    expect(parseTaskPlatformSort('invalid')).toBe('createdAt-desc');
    expect(parseTaskPlatformSort('priority-desc')).toBe('priority-desc');
  });

  it('sortTasks: createdAt-desc should sort newest first', () => {
    const tasks = [
      { id: 'a', createdAt: '2026-07-13T10:00:00.000Z', priority: 'normal', status: 'running' },
      { id: 'b', createdAt: '2026-07-13T12:00:00.000Z', priority: 'normal', status: 'running' },
      { id: 'c', createdAt: '2026-07-13T11:00:00.000Z', priority: 'normal', status: 'running' },
    ] as any;
    const sorted = sortTasks(tasks, 'createdAt-desc');
    expect(sorted[0].id).toBe('b');
  });

  it('INV-001: 5 字段持久化到 localStorage v2', () => {
    useTaskPlatformSortStore.getState().setSortBy('priority-desc');
    useTaskPlatformSortStore.getState().setViewMode('mixed');
    expect(localStorage.getItem('amh-task-platform')).toContain('priority-desc');
    expect(localStorage.getItem('amh-task-platform')).toContain('mixed');
  });

  it('INV-001: v1 → v2 迁移', () => {
    localStorage.setItem('amh-queue-filter', JSON.stringify({ sortBy: 'priority-desc' }));
    // Reload store (Zustand persist 自动触发 migrate)
    useTaskPlatformSortStore.persist.rehydrate();
    expect(useTaskPlatformSortStore.getState().sortBy).toBe('priority-desc');
    expect(useTaskPlatformSortStore.getState().viewMode).toBe('grouped');
  });
});
```

### 10.5 批量操作计数校验（4 module 通用）

```typescript
// src/__tests__/contracts/validators/batchActions.test.ts
import { describe, it, expect } from 'vitest';
import { countBatchable, canBatchPause, canBatchCancel, canBatchRetry, canClearCompleted, canBatchByModule } from '@shared/queue/validators/batchActions';

describe('BatchActions Validator Contract (4 按钮 × 4 module)', () => {
  it('countBatchable: should count tasks by status', () => {
    const tasks = [
      { id: '1', moduleKind: 'task', status: 'running' },
      { id: '2', moduleKind: 'model', status: 'running' },
      { id: '3', moduleKind: 'task', status: 'pending' },
      { id: '4', moduleKind: 'asset', status: 'failed' },
      { id: '5', moduleKind: 'diagnostic', status: 'completed' },
    ] as any;
    const counts = countBatchable(tasks);
    expect(counts.running).toBe(2);
    expect(counts.pending).toBe(1);
    expect(counts.failed).toBe(1);
    expect(counts.completed).toBe(1);
  });

  it('canBatchByModule: should filter by moduleKind', () => {
    const tasks = [
      { id: '1', moduleKind: 'task', status: 'running' },
      { id: '2', moduleKind: 'model', status: 'running' },
      { id: '3', moduleKind: 'task', status: 'failed' },
    ] as any;
    const taskCounts = canBatchByModule(tasks, 'task');
    expect(taskCounts.running).toBe(1);
    expect(taskCounts.failed).toBe(1);
  });

  it('canBatchPause: should be true when running > 0', () => {
    expect(canBatchPause({ running: 1, pending: 0, paused: 0, completed: 0, failed: 0, cancelled: 0, cancelling: 0 })).toBe(true);
    expect(canBatchPause({ running: 0, pending: 0, paused: 0, completed: 0, failed: 0, cancelled: 0, cancelling: 0 })).toBe(false);
  });

  it('canBatchCancel: should be true when active > 0 (含 cancelling)', () => {
    expect(canBatchCancel({ running: 0, pending: 0, paused: 0, completed: 0, failed: 0, cancelled: 0, cancelling: 1 })).toBe(true);
  });
});
```

### 10.6 ModelDownloadPayload 校验（21 接入 09）

```typescript
// src/__tests__/contracts/validators/modelDownload.test.ts
import { describe, it, expect } from 'vitest';
import { isValidModelDownloadPayload, formatBytesPerSecond, formatEta } from '@shared/queue/validators/modelDownload';

describe('ModelDownloadPayload Validator Contract (21 接入 09)', () => {
  it('isValidModelDownloadPayload: 完整有效 payload', () => {
    const payload = {
      modelId: 'civitai-123',
      size: 6500000000,
      downloaded: 2925000000,
      speed: 52428800,
      eta: 68,
      checksum: 'a1b2c3',
      targetPath: '/models/sdxl.safetensors',
    };
    expect(isValidModelDownloadPayload(payload)).toBe(true);
  });

  it('isValidModelDownloadPayload: downloaded > size 应该拒绝', () => {
    const payload = {
      modelId: 'civitai-123', size: 100, downloaded: 200, speed: 0, eta: 0, checksum: null, targetPath: '',
    };
    expect(isValidModelDownloadPayload(payload)).toBe(false);
  });

  it('isValidModelDownloadPayload: modelId 空应该拒绝', () => {
    const payload = {
      modelId: '', size: 100, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '',
    };
    expect(isValidModelDownloadPayload(payload)).toBe(false);
  });

  it('formatBytesPerSecond: 应该格式化为人类可读', () => {
    expect(formatBytesPerSecond(1024)).toBe('1.0 KB/s');
    expect(formatBytesPerSecond(1024 * 1024)).toBe('1.0 MB/s');
    expect(formatBytesPerSecond(52428800)).toBe('50.0 MB/s');
  });

  it('formatEta: 应该格式化为人类可读', () => {
    expect(formatEta(30)).toBe('30 秒');
    expect(formatEta(90)).toBe('1 分 30 秒');
    expect(formatEta(3700)).toBe('1 小时 1 分');
    expect(formatEta(0)).toBe('即将完成');
  });
});
```

### 10.7 DiagnosticCollectPayload 校验（21 接入 18）

```typescript
// src/__tests__/contracts/validators/diagnosticCollect.test.ts
import { describe, it, expect } from 'vitest';
import { isValidDiagnosticCollectPayload, isValidDiagnosticLevel, isValidDiagnosticSource } from '@shared/queue/validators/diagnosticCollect';

describe('DiagnosticCollectPayload Validator Contract (21 接入 18)', () => {
  it('isValidDiagnosticLevel: 接受 3 等级', () => {
    expect(isValidDiagnosticLevel('info')).toBe(true);
    expect(isValidDiagnosticLevel('warning')).toBe(true);
    expect(isValidDiagnosticLevel('error')).toBe(true);
    expect(isValidDiagnosticLevel('debug')).toBe(false);
  });

  it('isValidDiagnosticSource: 接受 6 来源', () => {
    expect(isValidDiagnosticSource('api')).toBe(true);
    expect(isValidDiagnosticSource('react')).toBe(true);
    expect(isValidDiagnosticSource('scanner')).toBe(true);
    expect(isValidDiagnosticSource('plugin')).toBe(true);
    expect(isValidDiagnosticSource('manual')).toBe(true);
    expect(isValidDiagnosticSource('unhandledrejection')).toBe(true);
    expect(isValidDiagnosticSource('unknown')).toBe(false);
  });

  it('isValidDiagnosticCollectPayload: 完整有效 payload', () => {
    const payload = {
      issueId: 'issue-042',
      level: 'error',
      source: 'api',
      contextJson: '{"trace":"..."}',
    };
    expect(isValidDiagnosticCollectPayload(payload)).toBe(true);
  });

  it('isValidDiagnosticCollectPayload: issueId 空应该拒绝', () => {
    const payload = { issueId: '', level: 'error', source: 'api' };
    expect(isValidDiagnosticCollectPayload(payload)).toBe(false);
  });

  it('isValidDiagnosticCollectPayload: level 非法应该拒绝', () => {
    const payload = { issueId: 'issue-042', level: 'debug', source: 'api' };
    expect(isValidDiagnosticCollectPayload(payload)).toBe(false);
  });
});
```

---

## 11. 不变式运行时断言

```typescript
// src/shared/queue/validators/invariants.ts (21 新增)

import { useTaskPlatformStore } from '@stores/taskPlatformStore';
import { useTaskPlatformSortStore } from '@stores/taskPlatformSortStore';
import { isValidTaskStatus, isValidTaskKind } from './index';
import { ALL_32_EVENTS_CAMEL } from '@shared/queue/eventNamespaces';

/**
 * 运行时不变式断言（仅开发模式）
 * 验证 store 状态一致性 + 跨 module 命名空间隔离
 */
export function verifyTaskPlatformInvariants(): void {
  if (!import.meta.env.DEV) return;

  const state = useTaskPlatformStore.getState();
  const sortState = useTaskPlatformSortStore.getState();

  // ── INV-002: progress ∈ [0, 100] ──
  for (const task of state.tasks.values()) {
    if (task.progress < 0 || task.progress > 100) {
      console.error(`[INV-002] Invalid progress: ${task.id} = ${task.progress}`);
    }
  }

  // ── INV-004: tasks.size ≤ 200 ──
  if (state.tasks.size > 200) {
    console.error(`[INV-004] tasks.size ${state.tasks.size} > 200`);
  }

  // ── INV-006: loadStatus 与 error 一致性 ──
  if (state.loadStatus === 'error' && !state.error) {
    console.error('[INV-006] loadStatus=error but error is null');
  }
  if (state.loadStatus !== 'error' && state.error) {
    console.error('[INV-006] loadStatus !== error but error is not null');
  }

  // ── INV-008: 跨模块命名空间隔离（21 新增）──
  for (const task of state.tasks.values()) {
    if (!isValidTaskKind(task.moduleKind)) {
      console.error(`[INV-008] task ${task.id} has invalid moduleKind: ${task.moduleKind}`);
    }
    if (!isValidTaskStatus(task.status)) {
      console.error(`[INV-008] task ${task.id} has invalid status: ${task.status}`);
    }
  }

  // ── INV-009: 持久化 key 唯一性（21 新增）──
  const keys = ['amh-task-platform', 'amh-queue-filter']; // v1 + v2
  for (const key of keys) {
    if (localStorage.getItem(key)) {
      try {
        JSON.parse(localStorage.getItem(key)!);
      } catch (e) {
        console.error(`[INV-009] localStorage[${key}] is not valid JSON`);
      }
    }
  }

  // ── INV-010: 32 事件命名空间（21 新增）──
  if (ALL_32_EVENTS_CAMEL.length !== 32) {
    console.error(`[INV-010] ALL_32_EVENTS_CAMEL.length = ${ALL_32_EVENTS_CAMEL.length}, expected 32`);
  }
}
```

---

## 12. 去重声明

经 doc-map-manager 查询验证（grep + glob 等价查询，**不读 SQLite `docs/.docmap/docmap.db`**）：

| 校验函数 / 类型 | 查询结果 |
|---------------|---------|
| `isValidTaskStatus` | ✅ 16 已有，21 扩展 7 状态（+cancelling）|
| `isValidTaskKind` | ✅ 无既有实现（21 新增）|
| `isValidTaskPriority` | ✅ 16 已有，21 沿用 |
| `isValidProgress` / `clampProgress` | ✅ 16 已有，21 沿用 |
| `isValidISOTimestamp` | ✅ 16 已有，21 沿用 |
| `isValidModelDownloadPayload` | ✅ 无既有实现（21 新增，09 接入）|
| `isValidDiagnosticCollectPayload` | ✅ 无既有实现（21 新增，18 接入）|
| `canTransition` / `assertTransition` | ✅ 16 已有，21 扩展 7 状态 + `canTransitionByModule` |
| `deriveModuleViewState` / `deriveOverallViewState` | ✅ 无既有实现（21 新增，扩展 16 deriveQueueViewState）|
| `parseTaskPlatformSort` / `sortTasks` | ✅ 16 已有，21 扩展 4 sortBy + 3 viewMode + 3 groupBy |
| `countBatchable` / `canBatchByModule` | ✅ 16 已有，21 扩展 `canBatchByModule` 跨 module |
| `validateFetchParams` | ✅ 16 已有，21 扩展 `moduleKind` 校验 |
| `TASK_STATUSES` / `TASK_KINDS` / `TASK_PLATFORM_SORT_OPTIONS` | ✅ 21 新增（与 16 部分重叠，扩展）|
| localStorage key `amh-task-platform` v2 | ✅ 无既有冲突（16 v1 'amh-queue-filter' 自动迁移）|

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-13 | 初始版本（DELTA ONLY）：7 状态机 + 跨 4 module 复用 + 6 视图状态派生（per-module × 4 + 整体 × 4）+ 5 字段持久化（v2 + v1→v2 迁移）+ 4 module 批量按钮 + 12 INV 完整清单（10 强制 + 2 建议）+ ModelDownloadPayload/DiagnosticCollectPayload 校验 + 7 组 contract test 骨架 + 9 段完整结构 |
