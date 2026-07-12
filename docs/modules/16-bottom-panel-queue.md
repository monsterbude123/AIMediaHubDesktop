# 16 — 任务队列面板（BottomPanel Queue Tab）

> **版本**: v1.0.0
> **日期**: 2026-07-12
> **状态**: 📐 **Plan 完成 + DOC SYNC #1 + Closure-Define 完成**（2026-07-12，等 05-task-queue Accept 后启 Implement）
> **消费方**: 16-bottom-panel-queue（React UI，队列 Tab 真实实现）
> **提供方**: 05-task-queue（Rust/Axum/SQLite + 5 必需 + 3 可选端点 + 8 SSE 事件 + Task 域模型 + 7 状态机）
> **父变更**: 10-app-shell ✅ Accept（BottomPanel 容器 + panelStore 强类型）· 11-bottom-panel-shared ✅ Intake（5 Tab 共享 UI 规范）
> **协调 change**: 12-bottom-panel-logs ✅ Accept（SSE 模式参考）· 15-bottom-panel-problems ✅ Accept（StatusBar 联动模式 + Zustand persist 模式）
> **关联**: [spec.md](../specs/changes/16-bottom-panel-queue/specs/queue-view/spec.md) · [design.md](../specs/changes/16-bottom-panel-queue/design.md) · [closure-checklist.md](../specs/changes/16-bottom-panel-queue/closure-checklist.md) · [modules/03-task-queue.md](03-task-queue.md)（提供方契约）

---

## 0. 设计动机

BottomPanel 容器（10-app-shell）已 Accept，5 Tab 中「队列」Tab 当前为 `QueuePlaceholder`（仅一行静态文本）。本 change 将其替换为 `BottomPanelQueueView`，**消费 05-task-queue 已规划的 5 必需 + 3 可选 REST 端点 + 8 SSE 事件**，集中可视化所有 AIGC 任务的实时进度、状态、操作。同时与 StatusBar 的「📋 N 任务」联动：一键展开 + 切到此 Tab。

**填补价值**:
- 5 Tab 中**任务最重**的纯前端可视化（8 能力 + 5 状态机 + 8 SSE 事件 + 6 操作按钮）
- 零后端变更、零 schema 变更、零新依赖（**消费 05 已规划端点**）
- 05 提供方契约已规划，**消费方零回流**（100% 字面引用 `/api/tasks/*` + 8 SSE 事件）

**关键复用**（doc-map-manager 查询确认）:
- 10-app-shell 的 BottomPanel 容器 + `panelStore.setActiveBottomPanelTab` 强类型 API
- 10-app-shell 的 `layoutStore.toggleBottomPanel` / `setBottomPanelHeight`（StatusBar 联动）
- 12-bottom-panel-logs 的 SSE 桥接模式（sse-bridge 10s 断线检测 + 自动重连）
- 15-bottom-panel-problems 的 Zustand 5 persist 模式（`amh-problems-filter` → `amh-queue-filter`）
- 15-bottom-panel-problems 的 StatusBar 联动模式（`handleOpenProblems` → `handleOpenQueue`）
- 02-asset-management 的视觉规范（10 原型图 4 + emoji 状态机）

**🛑 时序硬门禁**: 05-task-queue Accept 前，**批次 B 4 任务不可启**（联调/SSE 真实连接/E2E/性能 P95<500ms）。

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

> **消费方契约来源**: `docs/specs/changes/16-bottom-panel-queue/contracts/api-contracts.md` §1.1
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

### 2.2 C4 — POST /api/tasks/{id}/cancel（取消单任务）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `POST /api/tasks/{id}/cancel` | `queueApi.cancelTask(id)` |
| 乐观更新 | status → 'cancelling' 立即生效 | `useQueueActions.cancelTask` (snapshot 模式) |
| SSE 确认 | 后端推送 `task:status-changed` 事件 → status → 'cancelled' | `useQueueSse` onmessage → `upsertTask` |
| 失败回滚 | API 4xx/5xx → status 回 'running' + Toast | snapshot 备份 + rollback |

### 2.3 C4 — POST /api/tasks/{id}/retry（重试失败任务）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `POST /api/tasks/{id}/retry` | `queueApi.retryTask(id)` |
| 乐观更新 | status → 'pending' 立即生效 | `useQueueActions.retryTask` (snapshot 模式) |
| 失败回滚 | API 4xx/5xx → status 回 'failed' + Toast | snapshot 备份 + rollback |

### 2.4 C4 — POST /api/tasks/{id}/pause（暂停单任务 — 可选）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `POST /api/tasks/{id}/pause` | `queueApi.pauseTask(id)` |
| 乐观更新 | status → 'pausing' 立即生效 | `useQueueActions.pauseTask` |
| SSE 确认 | 后端推送 → status → 'paused' | — |

### 2.5 C3 — POST /api/tasks/batch/pause（批量暂停 — 可选）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `POST /api/tasks/batch/pause` (body: `{ ids: string[] }`) | `queueApi.batchPause(ids)` |
| Fallback | 若 05 不提供批量端点 → 单任务循环 `POST /api/tasks/{id}/pause` | 同 useQueueActions.batchPause 入口 |
| 确认对话框 | `BatchConfirmDialog` 风险等级提示 | shadcn/ui AlertDialog |
| 失败回滚 | 部分失败 → 已成功的保留 + 失败 ID 列表 Toast | 进度跟踪 + 错误聚合 |

### 2.6 C3 — DELETE /api/tasks/completed（清除已完成 — 可选）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `DELETE /api/tasks/completed` | `queueApi.deleteCompleted()` |
| Fallback | 若 05 不提供 → 单任务循环 `DELETE /api/tasks/{id}` | 同 useQueueActions.deleteCompleted 入口 |
| 确认对话框 | `BatchConfirmDialog`（含清除数量） | — |

### 2.7 C4 — GET /api/tasks/{id}（单任务详情 — 可选）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `GET /api/tasks/{id}` | `queueApi.getTask(id)` |
| 用途 | 「查看结果」跳 02 Lightbox / 「查看日志」跳 12 logs Tab | resultAssetId → 02 Lightbox / logRef → 12 logs |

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

> **权威来源**: `docs/specs/changes/16-bottom-panel-queue/contracts/domain-models.md`（05 实施后 link 修正）
> **TS 镜像位置**: `src/shared/types/task.ts`（批次 A [NOW] 占位声明，05 实施后 import 替换）

```typescript
// Task 域模型（消费 05 提供的类型，本 change 不定义）
interface Task {
  id: string;                    // UUID v4
  name: string;                  // 如 "图生图 · gen_01.png → AI 增强放大"
  model: string;                 // 如 "SD XL"
  status: TaskStatus;            // 7 状态联合类型
  priority: TaskPriority;        // 4 级别
  progress: number;              // 0~1 (后端) → 0~100 (前端展示)
  createdAt: string;             // ISO 8601
  startedAt?: string;
  completedAt?: string;
  errorMessage?: string;         // failed 时填充
  resultAssetId?: string;        // completed 时填充（跳 02 Lightbox）
  queuePosition?: number;        // pending 时填充
}

// 7 状态联合类型
type TaskStatus = 
  | 'pending'      // ⏳ 等待中
  | 'running'      // 🔄 进行中
  | 'paused'       // ⏸ 已暂停
  | 'completed'    // ✅ 已完成
  | 'failed'       // ❌ 失败
  | 'cancelled'    // 🚫 已取消
  | 'cancelling';  // ⟳ 取消中（乐观更新过渡态）

// 4 优先级
type TaskPriority = 'low' | 'normal' | 'high' | 'urgent';

// 4 响应类型
type GetTasksResponse = { tasks: Task[]; total: number };
type CancelTaskResponse = { id: string; status: TaskStatus };
type RetryTaskResponse = { id: string; status: TaskStatus };
type ApiResponse<T> = { success: true; data: T; request_id: string };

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

// QueueApiError 自定义错误类
class QueueApiError extends Error {
  code: string;       // 业务错误码字符串（301001-301005）
  status: number;     // HTTP 状态码
  message: string;
}
```

### 3.1 校验工具（src/shared/validators/）

| 文件 | 函数 | 职责 | 不变量 |
|------|------|------|--------|
| `task.ts` | `isValidTaskStatus` | 7 状态白名单校验 | — |
| `task.ts` | `isValidTaskPriority` | 4 优先级白名单校验 | — |
| `taskStateMachine.ts` | `canTransition` | 状态机转换合法性（pending→running→paused/completed/failed 合法）| INV-006 |
| `queueView.ts` | `deriveQueueViewState` | 4 视图状态（loading/error/empty/ready）派生 | INV-007 |
| `queueSort.ts` | `sortTasks` + `parseQueueSort` | 4 排序策略 + 非法值降级 | INV-001 |
| `queueBatch.ts` | `countBatchable` + `validateBatchTargets` | 批量操作前置校验 | — |
| `queueInvariants.ts` | `verifyQueueInvariants` | 7 invariants 运行时检查 (DEV 模式) | INV-001~007 |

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

> **契约来源**: `docs/specs/changes/16-bottom-panel-queue/contracts/api-contracts.md` §3.3

| 错误码 | 触发场景 | UI 行为 |
|--------|---------|---------|
| `TASK_NOT_FOUND` | 任务 ID 不存在（idempotent）| 静默 no-op（不报错）|
| `TASK_INVALID_STATUS_TRANSITION` | 状态机非法转换（如 paused → running）| Toast「操作失败: 状态不允许」 |
| `TASK_CANCEL_FAILED` | 取消 API 失败 | useQueueActions rollback + Toast |
| `TASK_SSE_DISCONNECTED` | EventSource 断开 5s 未重连 | SseReconnectBanner（同 12-logs 模式）|
| `TASK_UNKNOWN` | 兜底 | QueueErrorState + 重试按钮 |

**handleQueueError 归一化**（`src/api-client/queue.ts` L27-41）:
- `QueueApiError` → 透传
- `ApiRequestError` → 提取 `code` + `status` + `message` → 包装为 `QueueApiError`
- 其他 → `QueueApiError('TASK_UNKNOWN', 0, String(e))`

---

## 7. 已知 Finding（Reviewer 报告 — 实施后填）

> 📝 实施完成 + Review 后由 reviewer 填充。当前为空（Plan 阶段）。

### 7.1 P0 闭环清单（Closure-Define 必填）

| ID | 描述 | 验证方法 |
|:--:|------|---------|
| **P0-1** | 核心渲染（5 状态机 + 进度条 + 操作按钮）| container test + e2e E2E-001 |
| **P0-2** | SSE 实时进度（INV-003 P95 < 500ms）| useQueueSse test + 性能 perf |
| **P0-3** | 取消乐观更新 + 失败回滚（INV-004）| useQueueActions test + e2e E2E-005 |
| **P0-4** | StatusBar 联动（折叠态 → 一键展开 + 切 queue）| e2e E2E-004 |
| **P0-5** | 空数据严格判定（INV-007 4 状态互斥）| container test empty 分支 |

### 7.2 P1 可选闭环清单

| ID | 描述 | 验证方法 |
|:--:|------|---------|
| **P1-1** | 重试流程完整路径（failed → pending → running → completed）| e2e E2E-002 |
| **P1-2** | 批量暂停（3 个 running → paused + Toast）| e2e E2E-003 |
| **P1-3** | 排序持久化（INV-001 key=`amh-queue-filter`）| queueSortStore test |

### 7.3 P3 推迟 Finding

| ID | 描述 | 计划 |
|:--:|------|------|
| **P3-1** | 200 任务列表滚动帧率未压测 | V2 性能加固（参考 12-logs react-virtuoso 10K ≥ 55 FPS 模式）|
| **P3-2** | EventSource 100 次重连内存泄漏测试 | V2 验收加固 |

详见 [closure-checklist.md](../specs/changes/16-bottom-panel-queue/closure-checklist.md)（本次 Closure-Define 新建 2026-07-12）。

---

## 8. 测试策略

### 8.1 TDD 计划（V5 NEW — 24 任务 = 20 [NOW] + 4 [BLOCKED-05]）

| 阶段 | 文件数 | 测试数 | 状态 |
|------|:----:|:----:|:----:|
| **Contract Test** | 1 (`fetchTasks.contract.test.ts`) | 8 契约断言 (URL/params/response shape) | 📐 Plan 完成 (批次 A [NOW] 骨架) |
| **Store Test (业务态)** | 1 (`queueStore.test.ts`) | 11 actions + Map 行为 + optimistic rollback | 📐 Plan 完成 (批次 A [NOW]) |
| **Store Test (偏好态)** | 1 (`queueSortStore.test.ts`) | persist + migrate + 非法值降级 | 📐 Plan 完成 (批次 A [NOW]) |
| **Hook Test (SSE)** | 1 (`useQueueSse.test.ts`) | EventSource lifecycle + 自动重连 + cleanup | 📐 Plan 完成 (批次 A [NOW]) |
| **Hook Test (Data)** | 1 (`useQueueData.test.ts`) | 初始 fetch + SSE 联动 + 增量更新 | 📐 Plan 完成 (批次 A [NOW]) |
| **Hook Test (Actions)** | 1 (`useQueueActions.test.ts`) | 5 操作 + snapshot + rollback | 📐 Plan 完成 (批次 A [NOW]) |
| **Validator Test** | 1 (`taskStateMachine.test.ts`) | 状态机转换 + 非法转换拒绝 | 📐 Plan 完成 (批次 A [NOW]) |
| **Container Test** | 1 (`BottomPanelQueueView.test.tsx`) | 4 状态分支 + 工具栏联动 | 📐 Plan 完成 (批次 A [NOW]) |
| **List/Row Test** | 2 (`QueueList.test.tsx` + `QueueRow.test.tsx`) | 排序/选中/操作按钮 | 📐 Plan 完成 (批次 A [NOW]) |
| **Toolbar/Filter Test** | 2 (`QueueToolbar.test.tsx` + `QueueFilter.test.tsx`) | 4 批量按钮 + 状态过滤 | 📐 Plan 完成 (批次 A [NOW]) |
| **BatchConfirm Test** | 1 (`BatchConfirmDialog.test.tsx`) | 4 确认对话框 | 📐 Plan 完成 (批次 A [NOW]) |
| **State Tests** | 3 (Skeleton/EmptyState/ErrorState) | 9 tests (3 × 3) | 📐 Plan 完成 (批次 A [NOW]) |
| **E2E Test** | `e2e-16-queue-view.spec.ts` | 4 tests (E1 提交/进度 + E2 失败重试 + E3 批量暂停 + E4 联动展开) | 🛑 [BLOCKED-05] |
| **Performance Test** | `perf/queueLatency.test.ts` | SSE P95 < 500ms (100 任务并发) | 🛑 [BLOCKED-05] |
| **SSE 真实连接 Test** | `integration/queueSse.test.ts` | EventSource 真实 05 API 联调 | 🛑 [BLOCKED-05] |
| **联调 Test** | `integration/queueApi.test.ts` | 5 必需 + 3 可选端点真实调用 | 🛑 [BLOCKED-05] |
| **合计** | **15 文件 (13 NOW + 4 BLOCKED)** | **~120+ tests 计划** | 📐 Plan 完成 |

### 8.2 关键不变量（INV-001~007）

| 编号 | 描述 | 验证 |
|------|------|------|
| **INV-001** | 排序持久化 (queueSortStore key=`amh-queue-filter` + 非法值降级) | store test |
| **INV-002** | 稳定 key=`task.id` (无 index 兜底) (QueueList L24-30 useMemo) | list test |
| **INV-003** | SSE 增量更新 < 16ms (60 FPS, useQueueData 增量更新路径) | performance perf |
| **INV-004** | 乐观更新一致性 (snapshot 模式 + rollback on failure) | actions test + e2e E2E-005 |
| **INV-005** | 切 Tab 关闭 SSE (useQueueSse active=false 时 cleanup EventSource) | useQueueSse test |
| **INV-006** | 状态机合法性 (canTransition 拒绝非法转换) | taskStateMachine test |
| **INV-007** | 视图状态派生唯一性 (deriveQueueViewState 单一来源，4 状态互斥) | container test |

### 8.3 覆盖率目标

- **bottom-panel/queue 目录**: ≥ 85%
- **`src/api-client/queue.ts`**: ≥ 90%（避免 15 F2 P1 教训）

---

## 9. 复用关系

| 复用项 | 来源 | 复用方式 |
|--------|------|----------|
| BottomPanel 容器 + 拖拽 + 折叠 | 10-app-shell | 不修改，按图 4 渲染 |
| `panelStore.setActiveBottomPanelTab('queue')` | 10-app-shell `panelStore` | TypeScript 强类型直接调用 |
| `layoutStore.toggleBottomPanel()` / `setBottomPanelHeight` | 10-app-shell `layoutStore` | StatusBar 联动 |
| `sse-bridge` (10s 断线检测 + 自动重连) | 12-bottom-panel-logs | `useQueueSse` 实现参考 |
| React Query 30s refetchInterval 模式 | 12-bottom-panel-logs `useLogStream` | 备选方案（实际用 useQueueData） |
| Zustand 5 persist 模式 | 15-bottom-panel-problems `amh-problems-filter` | `queueSortStore` 复用 key 命名 |
| StatusBar 联动 (S3 模式) | 15-bottom-panel-problems `handleOpenProblems` | `handleOpenQueue` 复用 toggle + setActiveBottomPanelTab |
| `useProblemsData` 校验模式 | 15-bottom-panel-problems | `validateFetchParams` 客户端预校验 |
| `SseReconnectBanner` 4 变体 | 12-bottom-panel-logs | useQueueSse 复用 |
| Problems 视觉规范 (emoji + 列结构) | 10-app-shell 原型图 5 | 复用 emoji 状态机 |
| 队列视觉规范 (原型图 4) | 10-app-shell | 复用 5 状态机 emoji |
| sonner toast | 07-diagnostic-feedback 集成 | 复制/导出/操作反馈 |
| MSW handler 模式 | 02-asset-management 集成 | `__tests__/msw/handlers/queue.ts`（批次 A [NOW] 骨架）|

---

## 10. 安全（SEC-1~4 全过目标，5.0/5.0）

| 编号 | 描述 | 实现 |
|------|------|------|
| **SEC-1** | 持久化 key 命名空间隔离 | `amh-queue-filter` 前缀 + version |
| **SEC-2** | 客户端校验（防注入）| `validateFetchParams` (status/limit enum 校验 + 非法值降级) |
| **SEC-3** | 错误信息脱敏 | `handleQueueError` 透传不泄漏 stack |
| **SEC-4** | 乐观更新原子性 | snapshot 模式 + rollback on failure（不暴露中间态） |

---

## 11. 关键数据

- **总文件数**: 29 个新文件（8 组件 + 3 状态组件 + 2 store + 1 hook SSE + 1 hook Actions + 1 hook Data + 1 api-client + 6 validators + 1 types + 5 测试文件）
- **修改文件**: 2 个（BottomPanelContent 1 行 + StatusBar 增量联动）
- **总任务数**: 24 任务（20 [NOW] 立即可启 + 4 [BLOCKED-05] 硬阻塞等 05 Accept）
- **设计决策**: D1-D7（批次 A/B 划分 + 8 能力矩阵 + 7 状态机 + 8 SSE 事件 + 乐观更新策略）
- **不变量数**: 7 个（INV-001~007）
- **能力数**: 8 + 1 联动（C1-C9）
- **P0 闭环数**: 5 个（核心渲染/SSE 实时/取消乐观更新/StatusBar 联动/空数据严格判定）
- **P1 可选闭环数**: 3 个（重试流程/批量操作/排序持久化）
- **依赖变更**: 0（零新依赖）
- **后端变更**: 0（消费 05 已规划端点，**硬阻塞等 05 Accept**）
- **契约对齐**: 100% 字面引用 `/api/tasks/*` + 8 SSE 事件（消费方零回流）
- **批次划分**: **批次 A [NOW]** 20 任务 (2-3h) 立即可启（UI/状态管理/单元测试/contract test 骨架） + **批次 B [BLOCKED-05]** 4 任务 (1-2h) 需等 05-task-queue Accept

详见 [closure-checklist.md](../specs/changes/16-bottom-panel-queue/closure-checklist.md) + [design.md](../specs/changes/16-bottom-panel-queue/design.md) + [specs/queue-view/spec.md](../specs/changes/16-bottom-panel-queue/specs/queue-view/spec.md)。
