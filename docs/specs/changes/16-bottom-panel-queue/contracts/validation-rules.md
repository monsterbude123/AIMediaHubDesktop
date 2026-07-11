# Validation Rules: 16-bottom-panel-queue

> **Change**: 16-bottom-panel-queue | **阶段**: contract
> **日期**: 2026-07-09
> **模式**: DELTA ONLY — 任务数据校验 + 前端 Store 校验 + 状态机转换校验
> **三栏对照**: Spec 需求 ↔ Domain Models ↔ Validation 校验
> **关联**: [domain-models.md](domain-models.md) · [api-contracts.md](api-contracts.md) · [events.md](events.md) · [spec.md](../specs/queue-view/spec.md)

---

## 0. 校验分层总览

| 层 | 校验内容 | 失败行为 | 实施位置 |
|----|---------|---------|----------|
| **类型系统** | TaskStatus / TaskPriority 联合类型、Task 必填字段 | TypeScript 编译错误 | `src/shared/types/task.ts`（05 产出）|
| **API 入口** | query 参数（status 枚举、limit 范围）、URL 格式 | 4xx 响应 + 错误码 | `queueApi.fetchTasks` 等 |
| **SSE 入口** | 事件名 + payload 字段、taskId 非空 | console.warn + 丢弃事件 | `useQueueSse` listener |
| **Store 入口** | tasks Map 大小（≤ 200）、progress 范围、状态机转换 | console.warn + 拒绝写入 | `useQueueStore` actions |
| **组件层** | 空数据判定、错误判定、SSE 连接状态 | 渲染对应状态视图 | `BottomPanelQueueView` |
| **持久化** | localStorage key 格式、sortBy 枚举 | fallback 默认值 | `useQueueSortStore` persist |
| **不变式** | INV-001~INV-005（spec §4）| console.error + 防御性修复 | runtime assertion |

---

## 1. 任务数据校验（消费 05-task-queue）

### 1.1 TaskStatus 枚举校验

| Spec / 03-task-queue 状态 | TaskStatus 字面量 | 含义 | 视觉 emoji |
|--------------------------|------------------|------|-----------|
| pending | `'pending'` | ⏳ 等待中 | ⏳ |
| running | `'running'` | 🔄 进行中 | 🔄 |
| paused | `'paused'` | ⏸ 已暂停 | ⏸ |
| completed | `'completed'` | ✅ 已完成 | ✅ |
| failed | `'failed'` | ❌ 失败 | ❌ |
| cancelled | `'cancelled'` | 🚫 已取消 | 🚫 |

#### 1.1.1 校验函数

```typescript
// src/shared/validators/task.ts (新增)
import type { TaskStatus } from '@shared/types/task';

export const TASK_STATUSES = ['pending', 'running', 'paused', 'completed', 'failed', 'cancelled'] as const;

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
  }[status];
}
```

#### 1.1.2 校验失败行为

| 场景 | 行为 |
|------|------|
| API 返回未知 status | `useQueueStore.upsertTask` 拒绝写入 + `console.warn('Unknown task status: {s}')` |
| SSE payload 缺 status | listener 丢弃事件 + `console.warn('task.status event missing status field')` |
| 状态机非法转换 | 拒绝更新 + `console.error('Illegal state transition: {from} → {to}')` |

---

### 1.2 TaskPriority 枚举校验

| 字面量 | 数值映射（排序用）| 含义 |
|--------|------------------|------|
| `'low'` | 1 | 低优先级 |
| `'normal'` | 2 | 普通（默认）|
| `'high'` | 3 | 高优先级 |
| `'urgent'` | 4 | 紧急（最高）|

```typescript
export const TASK_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export const PRIORITY_ORDER: Record<TaskPriority, number> = {
  low: 1, normal: 2, high: 3, urgent: 4,
};

export function isValidTaskPriority(p: unknown): p is TaskPriority {
  return typeof p === 'string' && (TASK_PRIORITIES as readonly string[]).includes(p);
}
```

---

### 1.3 progress 范围校验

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

#### 1.3.1 校验失败行为

| 场景 | 行为 |
|------|------|
| API 返回 progress < 0 | `clampProgress(0)` 后写入；console.warn |
| API 返回 progress > 100 | `clampProgress(100)` 后写入；console.warn |
| API 返回 progress = NaN | `clampProgress(NaN)` → 0；console.warn |
| SSE 推送 progress = 120 | `clampProgress(100)` 后写入；UI 显示 100% |

---

### 1.4 ISO 8601 时间戳校验

```typescript
const ISO_8601_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

export function isValidISOTimestamp(s: unknown): s is string {
  return typeof s === 'string' && ISO_8601_REGEX.test(s) && !Number.isNaN(Date.parse(s));
}
```

#### 1.4.1 校验失败行为

| 场景 | 行为 |
|------|------|
| createdAt 缺失或非法 | 拒绝 upsertTask + console.error |
| startedAt / completedAt 缺失或非法 | 静默跳过（这些字段是 optional）|

---

## 2. 状态机转换校验

### 2.1 合法转换矩阵

> 与 03-task-queue §3 状态机对齐，spec §6.1 5 状态扩展。

| from \ to | pending | running | paused | completed | failed | cancelled |
|-----------|:------:|:------:|:------:|:---------:|:------:|:---------:|
| **pending** | — | ✅ | ❌ | ❌ | ❌ | ✅ |
| **running** | ❌ | — | ✅ | ✅ | ✅ | ✅ |
| **paused** | ✅ (resume) | ✅ (resume) | — | ❌ | ❌ | ✅ |
| **completed** | ❌ | ❌ | ❌ | — | ❌ | ❌ |
| **failed** | ✅ (retry) | ❌ | ❌ | ❌ | — | ❌ |
| **cancelled** | ❌ | ❌ | ❌ | ❌ | ❌ | — |

### 2.2 转换校验函数

```typescript
// src/shared/validators/taskStateMachine.ts (新增)
import type { TaskStatus } from '@shared/types/task';

const VALID_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  pending:   ['running', 'cancelled'],
  running:   ['paused', 'completed', 'failed', 'cancelled'],
  paused:    ['pending', 'running', 'cancelled'],
  completed: [],
  failed:    ['pending'],
  cancelled: [],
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
```

### 2.3 校验失败行为

| 场景 | 行为 |
|------|------|
| 用户点击取消完成的任务 | `useQueueStore.optimisticUpdate` 拒绝 + console.warn；UI 不更新；toast.error('任务已终态，无法取消') |
| SSE 推送非法转换 | listener 拒绝 upsertTask + console.error('Illegal transition: {from} → {to}'); 不更新 store |
| API 409 (301002) | `rollbackUpdate` + toast.error |

---

## 3. 列表加载校验

### 3.1 loadStatus 状态机

```
   idle ──fetchTasks()──> loading ──成功──> ready
                            │
                            └──失败──> error ──fetchTasks()──> loading
```

### 3.2 校验规则

| 规则 | 校验 | 失败行为 |
|------|------|---------|
| 并发 fetch 防护 | `loadStatus !== 'loading'` 时才允许 fetch | 第二次 fetchTasks() 调用直接返回上次 Promise 或 throw |
| error 非空 | `loadStatus === 'error' ⇒ error !== null` | render 错误视图 + [重试] 按钮 |
| 空数据判定 | `tasks.size === 0 && loadStatus === 'ready' && error === null` ⇒ 渲染空状态 | INV-004 |
| 加载态判定 | `loadStatus === 'loading'` ⇒ 渲染骨架屏（3 行灰色行）| spec §9.3 |

```typescript
// src/shared/validators/queueView.ts (新增)

export type QueueViewState =
  | { kind: 'loading' }
  | { kind: 'error'; error: string }
  | { kind: 'empty' }
  | { kind: 'ready'; hasTasks: boolean };

export function deriveQueueViewState(
  tasksSize: number,
  loadStatus: QueueLoadStatus,
  error: string | null
): QueueViewState {
  if (loadStatus === 'loading') return { kind: 'loading' };
  if (loadStatus === 'error' && error) return { kind: 'error', error };
  if (loadStatus === 'ready' && tasksSize === 0) return { kind: 'empty' };
  return { kind: 'ready', hasTasks: tasksSize > 0 };
}
```

---

## 4. 排序校验

### 4.1 sortBy 枚举

```typescript
// src/shared/validators/queueSort.ts (新增)
export const QUEUE_SORT_OPTIONS = ['createdAt-desc', 'createdAt-asc', 'priority-desc'] as const;

export function isValidQueueSort(s: unknown): s is QueueSortBy {
  return typeof s === 'string' && (QUEUE_SORT_OPTIONS as readonly string[]).includes(s);
}

export function parseQueueSort(raw: string | null): QueueSortBy {
  if (raw && isValidQueueSort(raw)) return raw;
  return 'createdAt-desc'; // fallback
}
```

### 4.2 排序函数

```typescript
export function sortTasks(tasks: Task[], sortBy: QueueSortBy): Task[] {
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
        return b.createdAt.localeCompare(a.createdAt); // 同优先级按 createdAt 倒序 tiebreak
      });
  }
}
```

### 4.3 持久化校验

| 规则 | 校验 | 失败行为 |
|------|------|---------|
| localStorage key 格式 | 必须是 `amh.queue.sortBy` | 拒绝 persist |
| sortBy 字面量 | `parseQueueSort` 校验 | 非枚举值 → fallback `'createdAt-desc'` |
| version 兼容性 | 升级 version → migration 或 reset | 当前 version=1，无 migration |

---

## 5. 批量操作校验

### 5.1 批量按钮启用条件

| 按钮 | 启用条件 | 禁用条件 |
|------|---------|---------|
| 暂停全部 | `tasks.filter(t => t.status === 'running').length > 0` | 0 个 running |
| 取消全部 | `tasks.filter(t => t.status === 'running' \|\| t.status === 'pending' \|\| t.status === 'paused').length > 0` | 0 个活跃任务 |
| 重试失败 | `tasks.filter(t => t.status === 'failed').length > 0` | 0 个 failed |
| 清除已完成 | `tasks.filter(t => t.status === 'completed').length > 0` | 0 个 completed |

```typescript
// src/shared/validators/queueBatch.ts (新增)
export interface BatchCounts {
  running: number;
  pending: number;
  paused: number;
  failed: number;
  completed: number;
  cancelled: number;
}

export function countBatchable(tasks: Iterable<Task>): BatchCounts {
  const counts: BatchCounts = { running: 0, pending: 0, paused: 0, failed: 0, completed: 0, cancelled: 0 };
  for (const t of tasks) {
    counts[t.status]++;
  }
  return counts;
}
```

### 5.2 批量操作前确认

| 操作 | 确认对话框 | 默认行为 |
|------|----------|---------|
| 暂停 N 个 | 「确定暂停 N 个运行中任务？」| [确认] → 调 batch 端点 |
| 取消 N 个 | 「确定取消 N 个活跃任务？此操作不可撤销」| [确认] → 调 batch 端点 |
| 重试 N 个 | 「重试 N 个失败任务？」| [确认] → 调 batch 端点 |
| 清除 N 个 | 「清除 N 个已完成任务？」| [确认] → 调 delete 端点 |

---

## 6. API 请求参数校验

### 6.1 fetchTasks 查询参数

| 参数 | 类型 | 校验 | 失败行为 |
|------|------|------|---------|
| `status[]` | `TaskStatus[]` | 每个值必须在 TASK_STATUSES 中 | 客户端预校验：过滤非法值；API 端 400 |
| `limit` | `number` | 1 ≤ limit ≤ 200 | clamp 到 [1, 200]；API 端 400 |

```typescript
// src/api-client/queue.ts (新增)
export function validateFetchParams(params?: FetchTasksParams): FetchTasksParams {
  if (!params) return { limit: 200 };
  const result: FetchTasksParams = { limit: 200 };

  if (params.status) {
    result.status = params.status.filter(isValidTaskStatus);
  }
  if (params.limit !== undefined) {
    result.limit = Math.max(1, Math.min(200, Math.floor(params.limit)));
  }
  return result;
}
```

### 6.2 单任务操作参数

| 端点 | 参数 | 校验 |
|------|------|------|
| `POST /api/tasks/{id}/cancel` | id 非空 + 32-36 字符 UUID/nanoid | 客户端不校验（API 端 404）；UI 在点击时 tasks.has(id) |
| `POST /api/tasks/{id}/retry` | 同上 | 同上 |
| `POST /api/tasks/batch/pause` | taskIds 长度 1-100 | 客户端：长度 0 throw；>100 throw |
| `DELETE /api/tasks/completed` | 无参数 | — |

---

## 7. 不变式（Invariants）

> spec §4 INV-001 ~ INV-005 全部映射到运行时校验。

### 7.1 INV-001（排序不变）

```
∀ user session, useQueueSortStore.sortBy 持久化到 localStorage('amh.queue.sortBy')
刷新页面后 sortBy 保持原值
默认值为 'createdAt-desc'
```

**实现位置**：`useQueueSortStore` persist middleware

**验证**：
```typescript
it('INV-001: sortBy persists to localStorage', () => {
  useQueueSortStore.getState().setSortBy('priority-desc');
  expect(localStorage.getItem('amh.queue.sortBy')).toContain('priority-desc');
});
```

### 7.2 INV-002（SSE 实时性 P95 < 500ms）

```
SSE 推送 → onmessage → upsertTask → 组件 re-render
端到端延迟 P95 < 500ms
```

**实现位置**：`useQueueSse` + `useQueueStore.upsertTask`（O(1) Map）

**验证**：性能测试 `__tests__/perf/queueLatency.test.ts`

### 7.3 INV-003（取消/重试乐观更新）

```
user 点击 → optimisticUpdate (status 立即变更) → API 调用
成功: SSE 推送确认 → upsertTask（保持一致）
失败: rollbackUpdate → toast.error
```

**实现位置**：`useQueueStore.optimisticUpdate` + `rollbackUpdate`

### 7.4 INV-004（空数据严格判定）

```
useQueueStore.tasks.size === 0
  && useQueueStore.loadStatus === 'ready'
  && useQueueStore.error === null
  ⇒ 渲染 <EmptyQueueState />
```

**实现位置**：`deriveQueueViewState` + `BottomPanelQueueView` 渲染逻辑

### 7.5 INV-005（活跃 Tab 才订阅）

```
panelStore.activeBottomPanelTab === 'queue' ⇒ useQueueSse active=true
panelStore.activeBottomPanelTab !== 'queue' ⇒ useQueueSse active=false → 关闭 EventSource
```

**实现位置**：`useQueueSse(active)` + `panelStore` 订阅

---

## 8. 三栏对照（Spec ↔ Domain ↔ Validation）

| Spec 需求 | Domain Model 定义 | Validation |
|----------|------------------|------------|
| 5 状态机 | `TaskStatus` 联合类型 | `canTransition` 状态机 + `assertTransition` |
| progress ∈ [0, 100] | `Task.progress: number` | `isValidProgress` + `clampProgress` |
| status 过滤值 | `FetchTasksParams.status: TaskStatus[]` | `validateFetchParams` + `isValidTaskStatus` |
| 排序默认 createdAt 倒序 | `useQueueSortStore.sortBy: QueueSortBy` | `parseQueueSort` + persist |
| 持久化到 localStorage | localStorage key `amh.queue.sortBy` | persist middleware 验证 |
| 空数据判定 | `tasks.size === 0 && loadStatus === 'ready' && error === null` | `deriveQueueViewState` |
| 取消终态任务 | `cancelTask` API | `assertTransition` + UI 按钮 disabled |
| 批量按钮 N=0 禁用 | BatchCounts | `countBatchable` + 按钮 enabled 绑定 |
| P95 < 500ms | INV-002 | 性能测试 |
| SSE 切 Tab 关闭 | `useQueueSse(active)` | `useEffect` cleanup |

---

## 9. 错误码与 Toast 文案

| 错误场景 | 错误码（消费 05）| Toast 文案 |
|---------|-----------------|-----------|
| 任务不存在 | 301001 | 「任务不存在」 |
| 状态不允许 | 301002 | 「任务已终态，无法操作」 |
| 取消失败（终态）| 301004 | 「取消失败: 任务已处于终态」 |
| 网络断开 | — | 「网络错误: 请检查连接后重试」 |
| 服务器 500 | — | 「服务错误: {message}」 |
| 服务器 503 | — | 「任务服务暂时不可用」 |
| SSE 连接断开 | — | 不弹 toast；显示「🔴 实时连接断开」指示器 |
| 限流 429 | — | 「操作过于频繁，请稍后再试」 |
| 重试失败任务非 failed 状态 | 301002 | 「仅失败任务可重试」 |

---

## 10. Contract Test 校验用例骨架

### 10.1 状态机转换校验

```typescript
// src/__tests__/contracts/validators/taskStateMachine.test.ts
import { describe, it, expect } from 'vitest';
import { canTransition, assertTransition } from '@shared/validators/taskStateMachine';

describe('TaskStateMachine Validator Contract', () => {
  it('canTransition: pending → running should be allowed', () => {
    expect(canTransition('pending', 'running')).toBe(true);
  });

  it('canTransition: running → cancelled should be allowed', () => {
    expect(canTransition('running', 'cancelled')).toBe(true);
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
});
```

### 10.2 progress 校验

```typescript
// src/__tests__/contracts/validators/progress.test.ts
import { describe, it, expect } from 'vitest';
import { isValidProgress, clampProgress } from '@shared/validators/task';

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

### 10.3 列表状态判定校验

```typescript
// src/__tests__/contracts/validators/queueView.test.ts
import { describe, it, expect } from 'vitest';
import { deriveQueueViewState } from '@shared/validators/queueView';

describe('QueueView State Derivation Contract', () => {
  it('loading: should return loading state when loadStatus=loading', () => {
    expect(deriveQueueViewState(0, 'loading', null)).toEqual({ kind: 'loading' });
  });

  it('error: should return error state when loadStatus=error with error', () => {
    expect(deriveQueueViewState(0, 'error', 'Network Error'))
      .toEqual({ kind: 'error', error: 'Network Error' });
  });

  it('empty: should return empty state when ready and no tasks (INV-004)', () => {
    expect(deriveQueueViewState(0, 'ready', null)).toEqual({ kind: 'empty' });
  });

  it('ready: should return ready state when has tasks', () => {
    expect(deriveQueueViewState(5, 'ready', null))
      .toEqual({ kind: 'ready', hasTasks: true });
  });
});
```

### 10.4 排序持久化校验

```typescript
// src/__tests__/contracts/validators/queueSort.test.ts
import { describe, it, expect } from 'vitest';
import { isValidQueueSort, parseQueueSort, sortTasks } from '@shared/validators/queueSort';

describe('QueueSort Validator Contract', () => {
  it('isValidQueueSort: should accept valid sortBy values', () => {
    expect(isValidQueueSort('createdAt-desc')).toBe(true);
    expect(isValidQueueSort('createdAt-asc')).toBe(true);
    expect(isValidQueueSort('priority-desc')).toBe(true);
  });

  it('isValidQueueSort: should reject invalid sortBy values', () => {
    expect(isValidQueueSort('invalid')).toBe(false);
    expect(isValidQueueSort(null)).toBe(false);
    expect(isValidQueueSort(123)).toBe(false);
  });

  it('parseQueueSort: should fallback to default for invalid input', () => {
    expect(parseQueueSort(null)).toBe('createdAt-desc');
    expect(parseQueueSort('invalid')).toBe('createdAt-desc');
    expect(parseQueueSort('priority-desc')).toBe('priority-desc');
  });

  it('sortTasks: createdAt-desc should sort newest first', () => {
    const tasks = [
      { id: 'a', createdAt: '2026-07-09T10:00:00.000Z', priority: 'normal', ... },
      { id: 'b', createdAt: '2026-07-09T12:00:00.000Z', priority: 'normal', ... },
      { id: 'c', createdAt: '2026-07-09T11:00:00.000Z', priority: 'normal', ... },
    ];
    const sorted = sortTasks(tasks, 'createdAt-desc');
    expect(sorted[0].id).toBe('b');
    expect(sorted[1].id).toBe('c');
    expect(sorted[2].id).toBe('a');
  });

  it('sortTasks: priority-desc should sort urgent first', () => {
    const tasks = [
      { id: 'a', priority: 'low', createdAt: '...' },
      { id: 'b', priority: 'urgent', createdAt: '...' },
      { id: 'c', priority: 'normal', createdAt: '...' },
    ];
    const sorted = sortTasks(tasks, 'priority-desc');
    expect(sorted[0].priority).toBe('urgent');
  });
});
```

### 10.5 批量操作计数校验

```typescript
// src/__tests__/contracts/validators/queueBatch.test.ts
import { describe, it, expect } from 'vitest';
import { countBatchable } from '@shared/validators/queueBatch';

describe('QueueBatch Counter Contract', () => {
  it('countBatchable: should count tasks by status', () => {
    const tasks = [
      { id: '1', status: 'running', ... },
      { id: '2', status: 'running', ... },
      { id: '3', status: 'pending', ... },
      { id: '4', status: 'failed', ... },
      { id: '5', status: 'completed', ... },
    ];
    const counts = countBatchable(tasks);
    expect(counts.running).toBe(2);
    expect(counts.pending).toBe(1);
    expect(counts.failed).toBe(1);
    expect(counts.completed).toBe(1);
    expect(counts.paused).toBe(0);
  });

  it('countBatchable: should handle empty list', () => {
    expect(countBatchable([])).toEqual({
      running: 0, pending: 0, paused: 0, failed: 0, completed: 0, cancelled: 0,
    });
  });
});
```

---

## 11. 不变式运行时断言

```typescript
// src/shared/validators/queueInvariants.ts (新增)
import { useQueueStore } from '@stores/queueStore';

/**
 * 运行时不变式断言（仅开发模式）
 * 验证 store 状态一致性
 */
export function verifyQueueInvariants(): void {
  if (!import.meta.env.DEV) return;

  const state = useQueueStore.getState();

  // I2: progress ∈ [0, 100]
  for (const task of state.tasks.values()) {
    if (task.progress < 0 || task.progress > 100) {
      console.error(`[INV-I2] Invalid progress: ${task.id} = ${task.progress}`);
    }
  }

  // I4: tasks.size ≤ 200
  if (state.tasks.size > 200) {
    console.error(`[INV-I4] tasks.size ${state.tasks.size} > 200`);
  }

  // I5/I6: loadStatus 与 error 一致性
  if (state.loadStatus === 'error' && !state.error) {
    console.error('[INV-I5] loadStatus=error but error is null');
  }
  if (state.loadStatus !== 'error' && state.error) {
    console.error('[INV-I6] loadStatus !== error but error is not null');
  }
}
```

---

## 12. 去重声明

经 doc-map-manager 查询验证（grep + glob 等价查询，**不读 SQLite `docs/.docmap/docmap.db`**）：

| 校验函数 / 类型 | 查询结果 |
|---------------|---------|
| `isValidTaskStatus` | ✅ 无既有实现 |
| `isValidTaskPriority` | ✅ 无既有实现 |
| `isValidProgress` | ✅ 无既有实现 |
| `canTransition` / `assertTransition` | ✅ 无既有实现（与 03-task-queue §3 状态机对齐，不重复定义）|
| `deriveQueueViewState` | ✅ 无既有实现 |
| `parseQueueSort` / `sortTasks` | ✅ 无既有实现 |
| `countBatchable` | ✅ 无既有实现 |
| `validateFetchParams` | ✅ 无既有实现 |
| `TASK_STATUSES` / `TASK_PRIORITIES` 数组 | ✅ 无既有常量（与 03-task-queue §3-4 状态枚举对齐）|
| localStorage key `amh.queue.sortBy` | ✅ 无既有冲突（与 11 协调规范一致）|

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始版本：5 个 spec 不变式映射 + 状态机转换校验 + progress 范围校验 + 排序校验 + 批量按钮启用条件 + 5 组 contract test 骨架 + 9 错误码 Toast 文案 |
