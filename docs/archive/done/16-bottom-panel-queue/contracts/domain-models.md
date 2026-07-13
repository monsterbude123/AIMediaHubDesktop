# Domain Models: 16-bottom-panel-queue

> **Change**: 16-bottom-panel-queue | **阶段**: contract
> **日期**: 2026-07-09
> **模式**: DELTA ONLY — 复用 10-app-shell + 消费 05-task-queue（**未实施前为占位声明**）
> **关联**: [api-contracts.md](api-contracts.md) · [events.md](events.md) · [validation-rules.md](validation-rules.md) · [spec.md](../specs/queue-view/spec.md) · [proposal.md](../proposal.md)

---

## 0. 模型总览

```
16-bottom-panel-queue 前端领域模型（纯 TypeScript / Zustand Store + 消费 05 端点）

  ┌───────────────────────────────────────────────────────────────┐
  │                  panelStore (来自 10-app-shell)                │
  │  ────────────────────────────────────────────────────────────  │
  │  activeBottomPanelTab: BottomPanelTab = 'logs' | ... | 'queue'│
  │  setActiveBottomPanelTab(tab) → void                          │
  └───────────────────────────┬───────────────────────────────────┘
                              │ 复用
                              ▼
  ┌───────────────────────────────────────────────────────────────┐
  │                  layoutStore (来自 10-app-shell)               │
  │  ────────────────────────────────────────────────────────────  │
  │  bottomPanelOpen: boolean                                     │
  │  toggleBottomPanel() → void                                   │
  └───────────────────────────┬───────────────────────────────────┘
                              │
                              ▼
  ┌───────────────────────────────────────────────────────────────┐
  │                       useQueueStore (16 新增)                  │
  │  ────────────────────────────────────────────────────────────  │
  │  tasks: Map<id, Task>                                          │
  │  loading / error / lastFetchedAt                              │
  │  upsertTask / removeTask / setStatus / batchUpdate            │
  │  subscribe / unsubscribe                                       │
  └───────────────────────────┬───────────────────────────────────┘
                              │
                              ▼
  ┌───────────────────────────────────────────────────────────────┐
  │                useQueueSortStore (16 新增)                     │
  │  ────────────────────────────────────────────────────────────  │
  │  sortBy: 'createdAt-desc' | 'priority-desc' | 'createdAt-asc'  │
  │  setSortBy / persisted to localStorage                        │
  └───────────────────────────────────────────────────────────────┘

  跨 change 引用（消费侧，不重定义）:
    - Task / TaskStatus / TaskPriority  ← 05-task-queue 产出（待实施）
    - BottomPanelTab = 'queue'         ← 10-app-shell/contracts/domain-models §5
```

> **架构决策**：16 change 是**纯消费方**，不写 Rust 后端、不改 schema、不改 SSE。Task / TaskStatus 等数据模型由 05-task-queue 定义；本 change 仅定义前端 Store 层和与 05 接口对齐的 TypeScript 类型**占位声明**（待 05 实施后用 import 替换或保留为 re-export 形式）。

---

## 1. 跨 change 引用（消费侧，不重定义）

> ⚠️ **声明**：以下类型在 05-task-queue 实施时定义，本 change 仅作为**消费侧 TS 声明**列出，字段与 03-task-queue.md + spec §6.1 保持一致。如 05 实施后字段调整 → 走 feedback-loop 回流本文件 §1.1。

### 1.1 Task（消费 05-task-queue）

```typescript
// 消费方占位声明（不实施，import 来自 05 实施时产出路径）
// 路径：05 实施时定（如 src/shared/types/task.ts）
// 字段对齐: docs/modules/03-task-queue.md §4.1 + spec §6.1

export type TaskStatus =
  | 'pending'      // ⏳ 等待中
  | 'running'      // 🔄 进行中
  | 'paused'       // ⏸ 已暂停
  | 'completed'    // ✅ 已完成
  | 'failed'       // ❌ 失败
  | 'cancelled';   // 🚫 已取消

export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface Task {
  /** 全局唯一任务 ID（UUID/nanoid） */
  id: string;
  /** 任务显示名（如 "图生图 · gen_01.png → AI 增强放大"） */
  name: string;
  /** 模型名称（如 "SD XL"） */
  model: string;
  /** 任务状态 */
  status: TaskStatus;
  /** 任务优先级 */
  priority: TaskPriority;
  /** 进度百分比，0-100（**注意：与 03 §4.1 字段一致；不是 0-1 小数**） */
  progress: number;
  /** ISO 8601 创建时间 */
  createdAt: string;
  /** ISO 8601 开始时间（pending → running 时填充） */
  startedAt?: string;
  /** ISO 8601 完成时间（completed/failed/cancelled 时填充） */
  completedAt?: string;
  /** 失败原因（status='failed' 时填充） */
  errorMessage?: string;
  /** 产出资产 ID（status='completed' 时填充，用于跳 02 Lightbox） */
  resultAssetId?: string;
  /** 队列位置（status='pending' 时填充，1-based） */
  queuePosition?: number;
}
```

> **🚧 实施对齐纪律**：05-task-queue 实施后，本 change 的 `useQueueStore` 应通过 `import type { Task, TaskStatus } from '@shared/types/task'` 引用 05 实际产出的类型，**禁止**复制定义。**当前契约阶段用占位声明 + 字段约束表**对齐 03-task-queue + spec §6.1。

### 1.2 BottomPanelTab（复用 10-app-shell）

```typescript
// 直接引用 10-app-shell/contracts/domain-models.md §5
// 路径: src/shared/types/workbench.ts
export type BottomPanelTab = 'logs' | 'terminal' | 'output' | 'problems' | 'queue';
```

> 16 change 消费 `'queue'` 这个新成员。10-app-shell 已 Accept → 字段已生效，16 实施时直接 `import { usePanelStore } from '@shared/stores/panelStore'` 即可。

---

## 2. useQueueStore — 任务列表状态（16 新增）

### 2.1 用途

存储 BottomPanel「队列」Tab 渲染所需的任务列表 + 元数据 + 乐观更新操作。由 `BottomPanelQueueView` 订阅渲染；由 `useQueueSse` 写入 SSE 事件。

### 2.2 类型定义

```typescript
// src/stores/queueStore.ts (新增)

import { create } from 'zustand';
import type { Task, TaskStatus } from '@shared/types/task'; // 05 实施时产出

export type QueueLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface QueueFetchParams {
  status?: TaskStatus[];
  limit?: number; // 默认 200（spec §11.5 量级约束）
}

export interface QueueFetchResult {
  tasks: Task[];
  total: number;
  hasMore: boolean;
}

export interface QueueState {
  // ── 数据 ──
  /** 任务列表，key=Task.id，value=Task（Map 便于 upsert） */
  tasks: Map<string, Task>;
  /** 列表加载状态 */
  loadStatus: QueueLoadStatus;
  /** 列表加载错误 */
  error: string | null;
  /** 最近一次 fetch 时间（ISO 8601） */
  lastFetchedAt: string | null;
  /** SSE 连接状态（独立于 list 加载） */
  sseConnected: boolean;

  // ── Actions ──
  /**
   * 拉取任务列表（GET /api/tasks?...）
   * @param params 过滤条件
   * @throws Error 网络错误时
   */
  fetchTasks: (params?: QueueFetchParams) => Promise<QueueFetchResult>;

  /**
   * 插入或更新任务（幂等）
   * @param task 完整 Task 对象
   */
  upsertTask: (task: Task) => void;

  /**
   * 批量更新（一次性 upsert 多个，用于 SSE 批量推送）
   */
  batchUpdate: (tasks: Task[]) => void;

  /**
   * 乐观更新任务状态（如点击取消时立即变更 status='cancelling'）
   * @param id 任务 ID
   * @param patch 局部更新（status + 可选 progress）
   */
  optimisticUpdate: (id: string, patch: Partial<Task>) => void;

  /**
   * 回滚乐观更新（API 失败时使用）
   * @param id 任务 ID
   * @param snapshot 乐观更新前的状态快照
   */
  rollbackUpdate: (id: string, snapshot: Task) => void;

  /**
   * 设置 SSE 连接状态
   */
  setSseConnected: (connected: boolean) => void;

  /**
   * 清空任务列表（如用户点击"清除已完成"）
   */
  clearCompleted: () => number; // 返回删除数量

  /**
   * 重置整个 store
   */
  reset: () => void;
}
```

### 2.3 字段约束

| 字段 | 类型 | 默认值 | 范围 / 约束 | 说明 |
|------|------|--------|------------|------|
| `tasks` | `Map<string, Task>` | `new Map()` | size ≤ 200（spec §2.5） | 任务 Map，key 必须 = Task.id |
| `loadStatus` | `QueueLoadStatus` | `'idle'` | `'idle' \| 'loading' \| 'ready' \| 'error'` | 加载状态机 |
| `error` | `string \| null` | `null` | 非空时显示错误视图 | 仅 `loadStatus === 'error'` 时非空 |
| `lastFetchedAt` | `string \| null` | `null` | ISO 8601 | 用于缓存判断 |
| `sseConnected` | `boolean` | `false` | — | SSE 连接指示器 |

### 2.4 Actions 行为契约

| Action | 前置条件 | 行为 | 后置条件 | 错误处理 |
|--------|---------|------|---------|---------|
| `fetchTasks(params)` | `loadStatus !== 'loading'`（防止并发） | 1. `loadStatus='loading'`；2. 调 `GET /api/tasks?status=&limit=`；3. 成功 → 清空旧 tasks + 写入新 tasks + `loadStatus='ready'`；4. 失败 → `loadStatus='error'`, `error=msg` | tasks 反映 API 返回；lastFetchedAt 更新 | 网络/5xx → 抛出 Error；4xx → 抛出 Error 含具体 message |
| `upsertTask(task)` | `task.id` 非空 | 若 tasks.has(task.id) → 覆盖；否则插入 | tasks.size += 1 或值更新 | — |
| `batchUpdate(tasks)` | `tasks.length ≤ 200` | 循环 upsertTask | tasks 反映合并后状态 | — |
| `optimisticUpdate(id, patch)` | tasks.has(id) | Object.assign 合并 patch | tasks.get(id) 含新字段 | 任务不存在 → `console.warn` + no-op |
| `rollbackUpdate(id, snapshot)` | `snapshot.id === id` | 直接 upsertTask(snapshot) | tasks.get(id) === snapshot | snapshot.id 不匹配 → throw |
| `setSseConnected(c)` | — | 直接 set | sseConnected === c | — |
| `clearCompleted()` | — | 删除 status='completed' 的 task，返回删除数 | tasks 中无 completed 项 | — |
| `reset()` | — | tasks 清空 + loadStatus='idle' + error=null | store 回到初始态 | — |

### 2.5 Invariants

```
I1: ∀ task ∈ tasks.values(), task.id 唯一（Map key 保证）
I2: ∀ task ∈ tasks.values(), task.progress ∈ [0, 100]
I3: ∀ task ∈ tasks.values(), task.status ∈ TaskStatus 联合类型
I4: tasks.size ≤ 200（spec §2.5：队列量级约束）
I5: loadStatus === 'error' ⇒ error !== null
I6: loadStatus !== 'error' ⇒ error === null
I7: optimisticUpdate 调用后, tasks.get(id).status === patch.status（SSE 推送前是临时态）
```

### 2.6 实现要点

- **Map vs Array**：选用 `Map` 是因为 `upsertTask` 是高频操作（SSE 推送），Map 查找 O(1) 优于 Array.find
- **不持久化**：任务列表不写 localStorage（与 11-bottom-panel-shared 协调规范一致 — 任务数据权威源是后端）
- **selector 订阅**：组件用 `useQueueStore((s) => s.tasks.get(id))` 单任务订阅，避免列表 re-render 风暴
- **去重**：SSE `task.updated` 事件可能重复推送；upsertTask 幂等保证不重复插入

---

## 3. useQueueSortStore — 排序方式（16 新增，带持久化）

### 3.1 用途

存储 BottomPanel 队列 Tab 的排序方式选择，持久化到 `localStorage`。与 `useQueueStore` 分离：排序偏 UI 偏好，任务数据偏业务状态。

### 3.2 类型定义

```typescript
// src/stores/queueSortStore.ts (新增)

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type QueueSortBy =
  | 'createdAt-desc'   // 默认：最新任务在前
  | 'createdAt-asc'    // 最旧任务在前
  | 'priority-desc';   // 高优先级在前（urgent → high → normal → low）

export interface QueueSortState {
  sortBy: QueueSortBy;
  setSortBy: (sortBy: QueueSortBy) => void;
  reset: () => void;
}

export const useQueueSortStore = create<QueueSortState>()(
  persist(
    (set) => ({
      sortBy: 'createdAt-desc', // spec INV-001 默认值
      setSortBy: (sortBy) => set({ sortBy }),
      reset: () => set({ sortBy: 'createdAt-desc' }),
    }),
    {
      name: 'amh.queue.sortBy', // spec INV-001 持久化 key
      version: 1,
    }
  )
);
```

### 3.3 字段约束

| 字段 | 类型 | 默认值 | 范围 | 说明 |
|------|------|--------|------|------|
| `sortBy` | `QueueSortBy` | `'createdAt-desc'` | 3 个字面量 | 排序方式 |
| localStorage key | `string` | `'amh.queue.sortBy'` | — | 持久化键 |
| version | `number` | `1` | — | 持久化 schema 版本 |

### 3.4 Invariants

```
I1: sortBy ∈ QueueSortBy 联合类型
I2: 持久化到 localStorage 后，刷新页面 sortBy 保持原值
I3: 切换排序时 tasks 顺序立即变化（useQueueStore selector 重排）
```

### 3.5 与 11-bottom-panel-shared 协调

- 11-bottom-panel-shared Intake 阶段已约定"5 Tab 共享 UI 规范 + `TabDataSource<T>` 抽象"
- 排序方式持久化 key `amh.{tabId}.sortBy` 与 11 协调规范一致
- 本 change 仅为本 Tab 实现，**不**在 11 抽象中提前落地（11 后续统一实现）

---

## 4. 与 10-app-shell / 05-task-queue 边界

### 4.1 不重定义

| 类型 / 字段 | 来源 | 本 change 行为 |
|------------|------|--------------|
| `BottomPanelTab` | 10-app-shell §5 | `import` 复用 |
| `Task` / `TaskStatus` / `TaskPriority` | 05-task-queue 实施产出 | 消费侧占位声明，05 实施后用 `import` 替换 |
| 5 状态机 | 03-task-queue §3 + spec §6.1 | 直接消费（无新增状态） |
| 5 列布局 | 10-app-shell 原型图 4 | 直接消费（无新增列） |
| 面板容器 | 10-app-shell `BottomPanelContent` | 替换 `QueuePlaceholder` 为 `<BottomPanelQueueView />` |

### 4.2 新增（DELTA）

| 类型 / 字段 | 路径 | 说明 |
|------------|------|------|
| `useQueueStore` | `src/stores/queueStore.ts` | 任务列表 + 乐观更新 |
| `useQueueSortStore` | `src/stores/queueSortStore.ts` | 排序 + 持久化 |
| `useQueueSse`（Hook） | `src/hooks/useQueueSse.ts` | EventSource 订阅生命周期 |
| `BottomPanelQueueView` | `src/components/bottom-panel/queue/BottomPanelQueueView.tsx` | 组件主入口 |

### 4.3 修改（DELTA）

| 文件 | 修改内容 |
|------|---------|
| `src/components/layout/BottomPanelContent.tsx` | 1 行：`<QueuePlaceholder />` → `<BottomPanelQueueView />` |
| `src/components/layout/StatusBar.tsx` | 读 `useQueueStore.tasks.size` 替换原占位 N 值 |

---

## 5. 三栏对照（Spec ↔ Domain ↔ Validation）

| Spec 引用 | Domain 字段 | Validation 校验 |
|----------|------------|----------------|
| S1（拉取）| `useQueueStore.fetchTasks` | `loadStatus` 状态机切换正确 |
| S2（SSE 实时）| `useQueueStore.upsertTask` + `useQueueSse` | upsertTask 幂等；SSE 断线重连 |
| S3（取消）| `optimisticUpdate` + `rollbackUpdate` | 状态机合法转换 + 回滚 |
| S4（重试）| `optimisticUpdate` | 状态机合法转换 |
| S5（StatusBar 联动）| `panelStore.setActiveBottomPanelTab('queue')` + `layoutStore.toggleBottomPanel()` | 见 10-app-shell 契约 |
| S6（批量暂停）| `batchUpdate` | 状态机合法转换（running → paused）|
| S7（空数据）| `tasks.size === 0` | `loadStatus='ready' && error=null` |
| S8（取消失败）| `rollbackUpdate` | snapshot 还原正确 |
| INV-001 | `useQueueSortStore.sortBy` + localStorage | 持久化 key 正确 |
| INV-002 | `useQueueSse` + `upsertTask` | P95 < 500ms（性能测试）|
| INV-003 | `optimisticUpdate` | UI 立即反映，SSE 推送后确认 |
| INV-004 | `tasks.size === 0` + `loadStatus='ready'` + `error=null` | 三条件同时满足 |
| INV-005 | `useQueueSse` 内 `panelStore.activeBottomPanelTab === 'queue'` 订阅 | 切 Tab 关闭 SSE |

---

## 6. 去重声明

经 doc-map-manager 查询验证（grep + glob 等价查询，**不读 SQLite `docs/.docmap/docmap.db`**），以下模型名称在项目文档中无冲突：

| 模型 / 类型 | 查询结果 |
|------------|---------|
| `Task` | ✅ 03-task-queue.md §4.1 + spec §6.1 已有 schema，16 消费不重定义 |
| `TaskStatus`（'pending' \| 'running' \| 'paused' \| 'completed' \| 'failed' \| 'cancelled'） | ✅ 来自 03-task-queue §3 + spec §6.1，无重名 |
| `TaskPriority` | ✅ 03-task-queue §4.1 priority 字段（数值）→ spec 转 'low'\|'normal'\|'high'\|'urgent'，无重名 |
| `useQueueStore` | ✅ 无既有实现 |
| `useQueueSortStore` | ✅ 无既有实现 |
| `useQueueSse` | ✅ 无既有实现 |
| `BottomPanelQueueView` | ✅ 无既有实现 |
| `BottomPanelTab`（含 'queue' 成员）| ✅ 10-app-shell §5 已定义 |
| `panelStore.setActiveBottomPanelTab` | ✅ 10-app-shell §3.4 已定义 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始版本：定义 useQueueStore（11 actions + 7 invariants）+ useQueueSortStore（持久化）+ 消费 05 Task 占位声明 + DELTA 边界 |
