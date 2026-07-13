# 16 — 任务队列面板（BottomPanel Queue Tab）

> **版本**: v1.1.0
> **日期**: 2026-07-12
> **状态**: ✅ **Implement 批次 A 完成 + Review 4.27/5.0 APPROVE**（2026-07-12，commit 93b7268 fix-task，批次 B 4 任务 [BLOCKED-05] 等 05-task-queue Accept）
> **消费方**: 16-bottom-panel-queue（React UI，队列 Tab 真实实现）
> **提供方**: 05-task-queue（Rust/Axum/SQLite + 5 必需 + 3 可选端点 + 8 SSE 事件 + Task 域模型 + 7 状态机）
> **父变更**: 10-app-shell ✅ Accept（BottomPanel 容器 + panelStore 强类型）· 11-bottom-panel-shared ✅ Intake（5 Tab 共享 UI 规范）
> **协调 change**: 12-bottom-panel-logs ✅ Accept（SSE 模式参考）· 15-bottom-panel-problems ✅ Accept（StatusBar 联动模式 + Zustand persist 模式）
> **关联**: [spec.md](../archive/done/16-bottom-panel-queue/specs/queue-view/spec.md) · [design.md](../archive/done/16-bottom-panel-queue/design.md) · [closure-checklist.md](../archive/done/16-bottom-panel-queue/closure-checklist.md) · [modules/03-task-queue.md](03-task-queue.md)（提供方契约）

---

## 0. 设计动机

BottomPanel 容器（10-app-shell）已 Accept，5 Tab 中「队列」Tab 当前为 `QueuePlaceholder`。本 change 替换为 `BottomPanelQueueView`，**消费 05-task-queue 已规划的 5 必需 + 3 可选 REST 端点 + 8 SSE 事件**，集中可视化所有 AIGC 任务的实时进度、状态、操作，与 StatusBar「📋 N 任务」一键联动。

**填补价值**: 5 Tab 中任务最重的纯前端可视化（8 能力 + 5 状态机 + 8 SSE 事件 + 6 操作按钮）；零后端/零 schema/零新依赖；05 提供方契约已规划，**消费方零回流**（100% 字面引用 `/api/tasks/*`）。

**关键复用**: 10-app-shell BottomPanel + panelStore 强类型 API · 12-bottom-panel-logs SSE 桥接模式 · 15-bottom-panel-problems Zustand 5 persist + StatusBar 联动模式 · 02-asset-management 视觉规范。

**🛑 时序硬门禁**: 05-task-queue Accept 前，**批次 B 4 任务不可启**（联调/SSE 真实连接/E2E/性能 P95<500ms）。

## §0 摘要

- **功能**: BottomPanel 5-Tab 之 Queue Tab（容器 + 4 子组件 + 5 状态 emoji + 4 批量按钮 + 乐观更新 + SSE 进度）
- **职责**: 消费 05 任务队列 API（/api/tasks/* 8 端点）；SSE 进度推送 + 批次操作
- **状态**: 📦 Phase 9 Archive（4.27/5, 批次 A 20/20 任务完成 + 批次 B [BLOCKED-05] 4 任务保留, commit 2f297d5 + 93b7268, fix-task F1 tsconfig 路径同步修复触发的 37 个下游错误归零）
- **DoD**: 8 端点消费 + 8 SSE 事件 + 17 actions + 7 invariants + 5 修复路径全完成

> **何时读**: 实现 Queue Tab / 接入任务队列 / 写 SSE 进度 / 写乐观更新
> **不读**: 写资产管理 / 标签 / 诊断（这些模块与任务队列独立）| [返回 INDEX](../INDEX.md)
---

## 1. 能力矩阵（8 Capabilities + 1 联动）

| # | Capability | 端点/函数 | 状态 |
|:-:|-----------|-----------|:--:|
| **C1** | 队列列表渲染（5 状态机：🔄/⏳/✅/❌/⏸） | `GET /api/tasks?status=&limit=` | 📐 Plan 完成 (批次 A [NOW] 立即可写) |
| **C2** | SSE 实时进度推送（P95 < 500ms） | `useQueueSse` (EventSource) | 📐 Plan 完成 (骨架 [NOW] / 真实连接 [BLOCKED-05]) |
| **C3** | 批量操作（暂停全部/取消全部/重试失败/清除已完成） | `POST /api/tasks/batch/pause` (可选) + 单任务循环 fallback | 📐 Plan 完成 (P1 批次 A) |
| **C4** | 单任务操作（取消/重试/暂停/查看结果/查看日志） | `POST /api/tasks/{id}/cancel` + `/retry` + `/pause` | 📐 Plan 完成 (批次 A [NOW]) |
| **C5** | 排序（默认 createdAt 倒序，可切优先级，持久化） | `useQueueSortStore` (Zustand 5 + persist) | 📐 Plan 完成 (P1 批次 A INV-001) |
| **C6** | StatusBar 联动（点击计数 → 展开 + 切到 queue Tab） | `layoutStore.toggleBottomPanel` + `panelStore.setActiveBottomPanelTab('queue')` | 📐 Plan 完成 (批次 A [NOW] 5-10 行) |
| **C7** | 空数据状态（✨ "队列为空"） | `EmptyQueueState` 组件 + `QueueSkeleton` (3 行) + `QueueErrorState` (重试) | 📐 Plan 完成 (批次 A [NOW]) |
| **C8** | 8 客户端端点封装 | `src/api-client/queue.ts` (5 必需 + 3 可选) | 📐 Plan 完成 (骨架 [NOW] / 真实调用 [BLOCKED-05]) |
| **C9** | 乐观更新（取消/重试/暂停 → 立即反映 + API 失败回滚） | `useQueueActions` (snapshot 模式 + rollback) | 📐 Plan 完成 (批次 A [NOW] INV-003/004) |

---

## 2. 8 端点契约（消费 05 提供方契约）

> **消费方契约来源**: `docs/archive/done/16-bottom-panel-queue/contracts/api-contracts.md` §1.1
> **提供方契约来源**: [modules/03-task-queue.md](03-task-queue.md) §7 + `docs/specs/changes/05-task-queue/contracts/`（规划中）
> **消费方零回流**: 100% 字面引用 `/api/tasks/*`（05 Accept 后 16 实施零修改契约）

### 2.1 C1/C8 — GET /api/tasks（列出任务）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `GET /api/tasks?status=running&status=pending&status=paused&limit=200` | `queueApi.fetchTasks()` → `useQueueData` 初始挂载 |
| Query 参数 | `status` (多值) / `limit` (默认 200) / `offset` (P1) | `validateFetchParams` 客户端预校验 |
| 响应 | `ApiResponse<{ tasks: Task[], total: number }>` | `res.data.tasks` → `useQueueStore.upsertTask` |
| 排序 | 后端 ORDER BY `created_at DESC` (默认) / `priority DESC` (可选) | `useQueueSortStore.sortBy` 切前端排序 |
| 错误 | 400 / 500 | `handleQueueError` → `QueueApiError` → sonner toast |

### 2.2 C3/C4 — 7 操作端点（单任务 + 批量 + 详情）

| 端点 | 乐观更新 | SSE 确认 | 失败回滚 |
|------|---------|---------|---------|
| `POST /api/tasks/{id}/cancel` | status → 'cancelling' | `task:status-changed` → 'cancelled' | → 'running' + Toast |
| `POST /api/tasks/{id}/retry` | status → 'pending' | `task:status-changed` → 'pending' | → 'failed' + Toast |
| `POST /api/tasks/{id}/pause` | status → 'pausing' | `task:status-changed` → 'paused' | → 'running' + Toast |
| `POST /api/tasks/batch/pause` (可选) | 全部 → 'pausing' | — | 部分回滚 + 失败 ID 列表 |
| `DELETE /api/tasks/completed` (可选) | 立即从 Map 移除 | — | 重新插入 + Toast |
| `GET /api/tasks/{id}` | — | — | 404 → no-op |

**Fallback**: 批量端点不可用时循环调用单任务端点（`useQueueActions.batchPause` 入口同）。

### 2.8 C2 — GET /api/tasks/stream（SSE 实时任务流）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `GET /api/tasks/stream` (SSE) | `useQueueSse` EventSource 订阅 |
| 8 事件类型 | `task:created` / `task:progress` / `task:status-changed` / `task:completed` / `task:failed` / `task:cancelled` / `task:paused` / `task:batch-update` | 兼容 camelCase + snake_case 事件名 |
| 心跳 | 30s heartbeat (05 标准) | onmessage 维护连接活性 |
| 自动重连 | onerror → 5s 后重试 | `useQueueSse` 状态机 |
| 切 Tab 关闭 | active=false → cleanup EventSource | INV-005 |

---

## 3. 数据模型（TypeScript 镜像）

> **权威来源**: `docs/archive/done/16-bottom-panel-queue/contracts/domain-models.md`（05 实施后 link 修正）
> **TS 镜像位置**: `src/shared/types/task.ts`（批次 A [NOW] 占位声明，05 实施后 import 替换）

```typescript
// Task 域模型（消费 05 提供的类型，本 change 不定义）
interface Task {
  id: string; name: string; model: string;
  status: TaskStatus; priority: TaskPriority; progress: number;
  createdAt: string; startedAt?: string; completedAt?: string;
  errorMessage?: string; resultAssetId?: string; queuePosition?: number;
}

// 7 状态联合类型
type TaskStatus = 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'cancelling';
type TaskPriority = 'low' | 'normal' | 'high' | 'urgent';

// 8 SSE 事件类型（兼容 camelCase + snake_case）
type QueueSseEvent =
  | { type: 'task:created' | 'task_created'; task: Task }
  | { type: 'task:progress' | 'task_progress'; taskId: string; progress: number }
  | { type: 'task:status-changed' | 'task_status_changed'; taskId: string; status: TaskStatus; prevStatus: TaskStatus }
  | { type: 'task:completed' | 'task_completed'; taskId: string; resultAssetId: string }
  | { type: 'task:failed' | 'task_failed'; taskId: string; errorMessage: string }
  | { type: 'task:cancelled' | 'task_cancelled'; taskId: string }
  | { type: 'task:paused' | 'task_paused'; taskId: string }
  | { type: 'task:batch-update' | 'task_batch_update'; updates: Partial<Task>[] };

class QueueApiError extends Error { code: string; status: number; message: string; }
```

### 3.1 校验工具（src/shared/validators/）

`task.ts`（状态/优先级白名单）· `taskStateMachine.ts`（canTransition，INV-006）· `queueView.ts`（4 视图状态派生，INV-007）· `queueSort.ts`（sortTasks + parseQueueSort，INV-001）· `queueBatch.ts`（批量前置校验）· `queueInvariants.ts`（7 invariants 运行时检查）。

---

## 4. 组件架构（8 组件 + 3 状态组件 + 2 集成点）

```
BottomPanelContent (10-app-shell 既有)
  └─ <BottomPanelQueueView /> (activeTab === 'queue' 时渲染)
       ├─ <QueueToolbar /> (排序下拉 + 4 批量按钮 + 「已选 N 项」)
       │   └─ onClick → useQueueActions → api-client/queue.ts → toast
       ├─ <QueueFilter /> (状态过滤 P1, all/pending/running/paused/completed/failed)
       │   └─ onChange → useQueueSortStore.setFilter (持久化)
       ├─ <QueueList data={sortedTasks} selectedIds={...} />
       │   ├─ 表头 (select-all checkbox)
       │   └─ <QueueRow task={...} selected={...} onAction={...} />
       │       ├─ 状态 emoji (🔄/⏳/✅/❌/⏸/⟳/🚫)
       │       ├─ 名称 + 模型 + 进度条 (<Progress>)
       │       ├─ 优先级 badge
       │       ├─ 创建时间 (相对时间)
       │       └─ 6 操作按钮 (cancel/retry/pause/resume/viewResult/viewLogs 按状态动态显示)
       ├─ <BatchConfirmDialog /> (4 种批量操作确认)
       │   └─ shadcn/ui AlertDialog + 风险等级提示
       └─ 状态组件 (按 deriveQueueViewState 分支):
           ├─ <QueueSkeleton /> (3 行 pulse 动画, loading)
           ├─ <EmptyQueueState /> ("✨ 队列为空" + 副文案, empty)
           └─ <QueueErrorState /> ("🔴 加载失败" + 重试按钮, error)
```

### 4.1 容器职责（BottomPanelQueueView）

| 职责 | 实现 |
|------|------|
| 4 状态分支 | loading → Skeleton / error → ErrorState / empty → EmptyState / ready → List+Toolbar |
| selectedIds 状态 | `useState<Set<string>>(new Set())` + 复选框联动 |
| 全选 | 表头 checkbox → sortedTasks.every(t => selectedIds.has(t.id)) |
| 数据获取 | `useQueueData()` hook (初始 fetch + SSE 增量更新) |
| 操作执行 | `useQueueActions()` hook (乐观更新 + rollback) |
| SSE 订阅 | `useQueueSse(active = panelStore.activeBottomPanelTab === 'queue')` |
| 视图状态派生 | `deriveQueueViewState({ loading, error, tasks })` 单一来源 |
| 过滤联动 | `useQueueSortStore` 持久化 + `sortTasks` 应用 |
| 工具栏联动 | `selectedIds.size` → 「已选 N 项」 + 4 批量按钮启用条件 |
| StatusBar 联动 | `handleOpenQueue` 暴露 (在 StatusBar 调用) |

### 4.2 集成点

| 文件 | 修改 |
|------|------|
| `src/components/layout/BottomPanelContent.tsx` | 1 行替换 — `<QueuePlaceholder />` → `<BottomPanelQueueView />` |
| `src/components/layout/StatusBar.tsx` | 增量 — 「📋 N 任务」按钮 + `handleOpenQueue` 联动 (同 15 S3 模式) |

---

## 5. 状态管理（Zustand 5 + SSE 增量更新）

### 5.1 useQueueStore（Zustand 5 — 业务态，**不持久化**）

> **不持久化的原因**: 任务数据权威源是后端，持久化会导致 stale state 与 SSE 增量更新冲突。

| 字段 | 类型 | 持久化 | 不变量 |
|------|------|:------:|--------|
| `tasks` | `Map<string, Task>` | ❌ | INV-002 稳定 key=`task.id` |
| `loading` | `boolean` | ❌ | — |
| `error` | `string \| null` | ❌ | — |
| `sseConnected` | `boolean` | ❌ | — |
| `upsertTask` | `(task: Task) => void` | — | SSE 增量更新 |
| `batchUpdate` | `(updates: Partial<Task>[]) => void` | — | task:batch-update 事件 |
| `optimisticUpdate` | `(id, patch) => void` | — | INV-004 乐观更新 |
| `rollbackUpdate` | `(id, snapshot) => void` | — | INV-004 失败回滚 |
| `setSseConnected` | `(connected) => void` | — | UI 状态显示 |
| `clearCompleted` | `() => void` | — | 批量操作后清理 |
| `reset` | `() => void` | — | 状态卡联动 |

### 5.2 useQueueSortStore（Zustand 5 + persist — 偏好态）

| 字段 | 类型 | 持久化 | 不变量 |
|------|------|:------:|--------|
| `sortBy` | `'newest' \| 'oldest' \| 'priority' \| 'status'` | ✅ | INV-001 (key=`amh-queue-filter`) |
| `setSortBy` | `(sortBy) => void` | — | parseQueueSort enum 校验 + 非法值降级 |
| `reset` | `() => void` | — | — |

**持久化策略**:
- key: `amh-queue-filter` (localStorage)
- `version: 1` + `migrate` (向旧版本兼容)
- 非法值降级：未匹配 enum → 回退到 `newest`（默认 createdAt 倒序）

### 5.3 useQueueSse（React Hook — SSE 订阅）

| 配置 | 值 | 来源 |
|------|------|------|
| EventSource URL | `/api/tasks/stream` | 02 端点 |
| 自动重连 | `onerror` → 5s 后重试 | 12-logs sse-bridge 模式 |
| 切 Tab 关闭 | `active=false` → cleanup EventSource | INV-005 |
| 心跳 | 30s heartbeat | 05 标准 |
| 事件兼容 | camelCase + snake_case 双解析 | 防御 05 字段名漂移 |
| 增量更新 | onmessage → `useQueueStore.upsertTask` | INV-003 < 16ms |

### 5.4 useQueueData（React Hook — 数据挂载）

| 配置 | 值 | 来源 |
|------|------|------|
| 初始 fetch | `GET /api/tasks?status=running&status=pending&status=paused&limit=200` | 02 端点 |
| SSE 联动 | 订阅 `useQueueSse` → 增量更新 | useQueueStore.upsertTask |
| enabled | `panelStore.activeBottomPanelTab === 'queue'` | INV-005 性能优化 |

### 5.5 useQueueActions（React Hook — 乐观更新）

| 操作 | API 调用 | 乐观状态 | 失败回滚 |
|------|---------|---------|---------|
| `cancelTask(id)` | `POST /api/tasks/{id}/cancel` | status → 'cancelling' | → 'running' + Toast |
| `retryTask(id)` | `POST /api/tasks/{id}/retry` | status → 'pending' | → 'failed' + Toast |
| `pauseTask(id)` | `POST /api/tasks/{id}/pause` | status → 'pausing' | → 'running' + Toast |
| `batchPause(ids)` | `POST /api/tasks/batch/pause` (或循环) | 所有 → 'pausing' | 部分回滚 + 失败 ID 列表 |
| `deleteCompleted()` | `DELETE /api/tasks/completed` (或循环) | 立即从 Map 移除 | 失败 → 重新插入 + Toast |

**Snapshot 模式**:
- 操作前: `snapshot = tasks.get(id)` (Map.get)
- 乐观更新: `tasks.set(id, { ...snapshot, status: 'cancelling' })`
- 失败: `tasks.set(id, snapshot)` + Toast
- 成功: 等待 SSE `task:status-changed` 事件确认（不手动 set 状态）

### 5.6 状态机

```
loading  → useQueueData.loading === true
ready    → useQueueData.loading === false && tasks.size > 0
empty    → useQueueData.loading === false && tasks.size === 0 && error === null
error    → useQueueData.error !== null
```

`deriveQueueViewState({ loading, error, tasks })` 单一来源，4 状态互斥（INV-007）。

---

## 6. 错误处理（5 错误码 + 4 fallback）

> **契约来源**: `docs/archive/done/16-bottom-panel-queue/contracts/api-contracts.md` §3.3

| 错误码 | 触发场景 | UI 行为 |
|--------|---------|---------|
| `TASK_NOT_FOUND` | 任务 ID 不存在（idempotent）| 静默 no-op（不报错）|
| `TASK_INVALID_STATUS_TRANSITION` | 状态机非法转换（如 paused → running）| Toast「操作失败: 状态不允许」 |
| `TASK_CANCEL_FAILED` | 取消 API 失败 | useQueueActions rollback + Toast |
| `TASK_SSE_DISCONNECTED` | EventSource 断开 5s 未重连 | SseReconnectBanner（同 12-logs 模式）|
| `TASK_UNKNOWN` | 兜底 | QueueErrorState + 重试按钮 |

---

## 7. 已知 Finding（Reviewer 报告 — 实施后填）

> 📝 实施完成 + Review 后由 reviewer 填充。当前为空（Plan 阶段）。

详见 [closure-checklist.md](../archive/done/16-bottom-panel-queue/closure-checklist.md)（本次 Closure-Define 新建 2026-07-12）。

---
