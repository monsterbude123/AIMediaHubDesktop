# Tasks: 16-bottom-panel-queue

> **Change**: 16-bottom-panel-queue | **阶段**: 5 Plan | **日期**: 2026-07-12
> **关联**: [proposal.md](proposal.md) · [specs/queue-view/spec.md](specs/queue-view/spec.md) · [design.md](design.md) · [contracts/](contracts/) · [closure-checklist.md](closure-checklist.md)
> **总预估工期**: 22 任务 / 约 4-5h（[NOW] 16 个 2-3h + [BLOCKED-05] 6 个 1-2h）
> **🛑 硬阻塞铁律**: 05-task-queue Accept 前，**所有 [BLOCKED-05] 任务不可执行**

---

## 0. 任务索引

> **依赖图**: 阶段 1 → 2 → 3 → 4 → 5 → 6（[NOW] 立即可并行）→ 阶段 7（[BLOCKED-05] 等 05 Accept）
> **契约引用**: 每个 task 必标 `[Contract: <文件>#<章节>]`
> **质量门禁**: TDD 任务前置 🔴RED → 🟢GREEN → 🔍DRIFT
> **标签速查**: `[NOW]` 可立即执行 | `[BLOCKED-05]` 需等 05 Accept

| 阶段 | 任务组 | 任务数 | [NOW] | [BLOCKED-05] | 工期 | 前置 |
|:----:|--------|:----:|:-----:|:------------:|:---:|:---:|
| 1 | 基础 + 状态管理 | 3 | 3 | 0 | 0.5h | — |
| 2 | 数据层（mock 优先）| 4 | 4 | 0 | 0.5h | 1 |
| 3 | 容器组件 | 3 | 3 | 0 | 0.5h | 1, 2 |
| 4 | 列表组件 | 4 | 4 | 0 | 1.0h | 3 |
| 5 | 过滤 + 工具栏 | 3 | 3 | 0 | 0.5h | 3 |
| 6 | 状态组件 | 3 | 3 | 0 | 0.5h | 3 |
| 7 | SSE + 联调 + E2E | 4 | 0 | 4 | 1.5h | 全部 |
| **合计** | | **24** | **20** | **4** | **5.0h** | |

> 后续可补充 task 至 25 个（如 P1 过滤栏拆分 / 性能测试）。

---

## 1. 阶段 1 — 基础 + 状态管理（0.5h，全部 [NOW]）

### M1-T1 [NOW] 共享类型 + 校验器（Task/TaskStatus/状态机） [Contract: domain-models.md §1.1 + validation-rules.md §1-2]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript) |
| **工期** | 0.2h |
| **前置** | — |
| **标记** | [NOW] [TDD] 🔴RED → 🟢GREEN |
| **产出** | `src/shared/types/task.ts` + `src/shared/validators/task.ts` + `src/shared/validators/taskStateMachine.ts` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `taskStateMachine.test.ts`:
   - `canTransition('pending', 'running') === true`
   - `canTransition('completed', 'running') === false` (终态)
   - `canTransition('failed', 'pending') === true` (retry)
   - `assertTransition('completed', 'running')` throws
   - `getStatusEmoji('running') === '🔄'`
   - `isValidProgress(50) === true` / `isValidProgress(150) === false`
   - `clampProgress(-10) === 0` / `clampProgress(150) === 100`
2. 🟢 **GREEN**: 实现 `Task` interface（占位声明，与 05 实施后对齐）+ `TaskStatus` 联合类型 + `TASK_STATUSES` 数组 + `getStatusEmoji` + `canTransition` + `assertTransition`
3. 🔍 **DRIFT**: `pnpm test taskStateMachine.test` + 字段对齐 spec §6.1

**验收**:
- 7+ 测试通过
- `pnpm lint` 零警告
- `pnpm tsc --noEmit` 通过
- 状态机合法转换矩阵与 [validation-rules §2.1](contracts/validation-rules.md) 完全一致

---

### M1-T2 [NOW] Zustand queueSortStore（持久化）[Contract: domain-models.md §3 + validation-rules.md §4]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React/Zustand) |
| **工期** | 0.15h |
| **前置** | — |
| **标记** | [NOW] [TDD] |
| **产出** | `src/stores/queueSortStore.ts` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `queueSortStore.test.ts`:
   - `setSortBy('priority-desc')` → state.sortBy === 'priority-desc'
   - localStorage[amh-queue-filter] 同步写入
   - `reset()` → sortBy 回到 `'createdAt-desc'`
   - 非法值 'invalid' → fallback 默认（通过 parseQueueSort）
2. 🟢 **GREEN**: 实现 `useQueueSortStore` (Zustand + persist middleware, name='amh-queue-filter', version=1)
3. 🔍 **DRIFT**: `pnpm test queueSortStore.test`

**验收**:
- 4+ 测试通过
- persist key = `amh-queue-filter`（与 11 协调规范一致）
- 默认 `sortBy='createdAt-desc'`（INV-001）

---

### M1-T3 [NOW] 排序函数 + 视图状态派生 [Contract: validation-rules.md §4.2 + §3.2]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript) |
| **工期** | 0.15h |
| **前置** | M1-T1 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/shared/validators/queueSort.ts` + `src/shared/validators/queueView.ts` + `src/shared/validators/queueBatch.ts` + `src/shared/validators/queueInvariants.ts` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `queueSort.test.ts` + `queueView.test.ts` + `queueBatch.test.ts`:
   - `sortTasks([...], 'createdAt-desc')` → 最新在前
   - `sortTasks([...], 'priority-desc')` → urgent 在前
   - `deriveQueueViewState(0, 'ready', null)` → `{kind: 'empty'}` (INV-004)
   - `deriveQueueViewState(0, 'loading', null)` → `{kind: 'loading'}`
   - `deriveQueueViewState(0, 'error', 'Network')` → `{kind: 'error', error: 'Network'}`
   - `countBatchable([...])` → 按状态分组计数
2. 🟢 **GREEN**: 实现 4 个 validator 文件
3. 🔍 **DRIFT**: `pnpm test`

**验收**:
- 9+ 测试通过
- `sortTasks` priority-desc 同优先级按 createdAt desc tiebreak
- `deriveQueueViewState` 4 态完全覆盖

---

## 2. 阶段 2 — 数据层（mock 优先，0.5h，全部 [NOW]）

### M2-T1 [NOW] queueApi 客户端（mock 实现）[Contract: api-contracts.md §3]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript) |
| **工期** | 0.2h |
| **前置** | M1-T1 |
| **标记** | [NOW] [TDD] [CONTRACT_TEST] |
| **产出** | `src/api-client/queue.ts` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `queueApi.test.ts` (mock fetch):
   - `fetchTasks()` → URL 含 `/api/tasks`
   - `fetchTasks({status: ['running', 'pending']})` → URL 含 `status=running&status=pending`
   - `fetchTasks({limit: 50})` → URL 含 `limit=50`
   - `cancelTask('task-008')` → POST `/api/tasks/task-008/cancel`
   - `batchPause(['t1', 't2'])` → POST `/api/tasks/batch/pause` (with body)
   - 5xx → throws Error
2. 🟢 **GREEN**: 实现 `queueApi = { fetchTasks, cancelTask, retryTask, pauseTask, batchPause, deleteCompleted, getTask }` + `validateFetchParams`
3. 🔍 **DRIFT**: `pnpm test queueApi.test`

**验收**:
- 8+ 测试通过
- URLSearchParams 多值序列化正确
- `validateFetchParams` clamp limit 到 [1, 200]
- 错误统一抛 `Error('...message')`

---

### M2-T2 [NOW] useQueueStore（业务态）[Contract: domain-models.md §2 + validation-rules.md §2.5]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React/Zustand) |
| **工期** | 0.15h |
| **前置** | M1-T1, M2-T1 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/stores/queueStore.ts` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `queueStore.test.ts`:
   - `upsertTask(task)` → tasks.get(id) === task
   - `batchUpdate([t1, t2])` → 全部插入
   - `optimisticUpdate('t1', {status: 'cancelling'})` → tasks.get('t1').status === 'cancelling'
   - `rollbackUpdate('t1', snapshot)` → 恢复
   - `setSseConnected(false)` → 状态更新
   - `clearCompleted()` → 仅删除 completed
   - `reset()` → 清空
2. 🟢 **GREEN**: 实现 `useQueueStore` with `tasks: Map<id, Task>` + 11 actions
3. 🔍 **DRIFT**: `pnpm test queueStore.test`

**验收**:
- 7+ 测试通过
- Map O(1) upsertTask（性能 smoke test）
- 7 invariants 全部满足（[domain-models §2.5](contracts/domain-models.md)）

---

### M2-T3 [NOW] useQueueData Hook（mock 包装）[Contract: api-contracts.md §3.1]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.1h |
| **前置** | M2-T1, M2-T2 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/hooks/useQueueData.ts` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `useQueueData.test.tsx`:
   - `useQueueData()` 挂载 → 调用 queueApi.fetchTasks → 写入 store
   - 失败 → loadStatus='error' + error msg
2. 🟢 **GREEN**: 实现 `useQueueData()` 封装 fetchTasks + upsertTask + error handling
3. 🔍 **DRIFT**: `pnpm test`

**验收**:
- 2+ 测试通过
- 失败时正确设置 error 状态
- 不阻塞 UI（fire-and-forget）

---

### M2-T4 [NOW] useQueueSse Hook（mock EventSource 优先）[Contract: events.md §1.2 + §1.3]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.15h |
| **前置** | M2-T2 |
| **标记** | [NOW] [TDD] [CONTRACT_TEST] |
| **产出** | `src/hooks/useQueueSse.ts` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `useQueueSse.test.ts`:
   - `useQueueSse(false)` → EventSource 未创建
   - `useQueueSse(true)` → `new EventSource('/api/tasks/stream')` 被调用
   - 模拟 `task.created` 事件 → store.upsertTask 被调用
   - 模拟 `task.progress` 事件 → 仅更新 progress 字段
   - 模拟 `task.completed` 事件 → 整 task upsert
   - 模拟 `task.status` 事件 → 仅更新 status
   - 组件 unmount → EventSource.close() 被调用
   - onerror → sseConnected=false
2. 🟢 **GREEN**: 实现 `useQueueSse(active: boolean)` Hook + mock EventSource
3. 🔍 **DRIFT**: `pnpm test useQueueSse.test`

**验收**:
- 8+ 测试通过
- 监听 camelCase（task.*）+ snake_case（task_*）事件名（兼容 05 实施时定）
- INV-005 active=false 时不订阅

---

## 3. 阶段 3 — 容器组件（0.5h，全部 [NOW]）

### M3-T1 [NOW] BottomPanelQueueView 容器 + 视图状态分发 [Contract: spec.md §S1 + §S7 + prototypes/queue-view.md 图 B/D/E]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.2h |
| **前置** | M1-T3, M2-T3, M2-T4 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/components/bottom-panel/queue/BottomPanelQueueView.tsx` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `BottomPanelQueueView.test.tsx`:
   - activeBottomPanelTab='queue' → 渲染 BottomPanelQueueView
   - 内部调用 useQueueData + useQueueSse(active=true)
   - tasks 空 + loadStatus='ready' + error=null → 渲染 <EmptyQueueState />
   - loadStatus='loading' → 渲染 <QueueSkeleton />
   - loadStatus='error' → 渲染 <QueueErrorState />
   - tasks 非空 → 渲染 <QueueList />
2. 🟢 **GREEN**: 实现 BottomPanelQueueView 容器（无业务逻辑，仅视图分发）
3. 🔍 **DRIFT**: `pnpm test BottomPanelQueueView.test`

**验收**:
- 5+ 测试通过
- 4 状态分发（loading/error/empty/ready）正确
- 不包含具体 UI 细节（拆分给子组件）

---

### M3-T2 [NOW] BottomPanelContent 集成（替换 QueuePlaceholder）[Contract: spec.md §1.1]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.1h |
| **前置** | M3-T1 |
| **标记** | [NOW] [DRIFT_CHECK] |
| **产出** | `src/components/layout/BottomPanelContent.tsx` (1 行修改) |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `BottomPanelContent.test.tsx`:
   - activeBottomPanelTab='queue' → 渲染 BottomPanelQueueView（不渲染 QueuePlaceholder）
   - 其他 4 Tab 占位组件未修改
2. 🟢 **GREEN**: 修改 BottomPanelContent.tsx:
   - `if (activeBottomPanelTab === 'queue') return <BottomPanelQueueView />`
   - 保留其他 4 Tab 占位
3. 🔍 **DRIFT**: `pnpm test BottomPanelContent.test` + `grep -r "setActiveBottomPanelTab" src/components/bottom-panel/queue/ → 0 命中`

**验收**:
- QueuePlaceholder 出现次数 === 0（grep 验证）
- panelStore 只读消费（grep 验证 0 写命中）

---

### M3-T3 [NOW] StatusBar 联动（📋 N 任务）[Contract: spec.md §S5 + design.md D6]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.2h |
| **前置** | M2-T2, M3-T1 |
| **标记** | [NOW] [TDD] [DRIFT_CHECK] |
| **产出** | `src/components/layout/StatusBar.tsx` (新增按钮) |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `StatusBar.test.tsx`:
   - 渲染 StatusBar → 显示「📋 0 任务」
   - 点击「📋 N 任务」→ layoutStore.toggleBottomPanel() + panelStore.setActiveBottomPanelTab('queue') 被调用
   - layoutStore.bottomPanelOpen=false 时显示「∧ 展开」图标
2. 🟢 **GREEN**: 实现 StatusBar 按钮:
   - 读 `useQueueStore(s => s.tasks.size)` 显示 N
   - onClick 调 `useLayoutStore.getState().toggleBottomPanel()` + `usePanelStore.getState().setActiveBottomPanelTab('queue')`
3. 🔍 **DRIFT**: `pnpm test StatusBar.test`

**验收**:
- 3+ 测试通过
- 联动调用顺序：toggleBottomPanel() 先 → setActiveBottomPanelTab() 后
- N 实时反映 useQueueStore.tasks.size

---

## 4. 阶段 4 — 列表组件（1.0h，全部 [NOW]）

### M4-T1 [NOW] QueueRow 单行渲染（5 emoji + 进度条 + 操作按钮）[Contract: spec.md §S1 + §S3 + §S4 + prototypes/queue-view.md §3]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.3h |
| **前置** | M1-T1 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/components/bottom-panel/queue/QueueRow.tsx` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `QueueRow.test.tsx`:
   - status='running' → 渲染 🔄 + 蓝色进度条 + [取消] 按钮
   - status='pending' → 渲染 ⏳ + 灰色「排队 #N」+ [取消]
   - status='completed' → 渲染 ✅ + 100% + [查看结果][查看日志]
   - status='failed' → 渲染 ❌ + errorMessage + [重试][查看日志]
   - status='paused' → 渲染 ⏸ + 50% + [重试][取消]
   - status='cancelled' → 渲染 🚫 + 删除线
   - status='cancelling' → 渲染 ⟳ + 灰色 + [取消中…] disabled
   - 点击 [取消] → onCancel(id) 被调用
2. 🟢 **GREEN**: 实现 QueueRow（接收 task + onCancel/onRetry/onViewResult/onViewLog 回调）
3. 🔍 **DRIFT**: `pnpm test QueueRow.test`

**验收**:
- 8+ 测试通过
- 5 emoji 全部正确映射
- 操作按钮按状态动态显示

---

### M4-T2 [NOW] QueueList 列表容器（原生 table 渲染）[Contract: spec.md §1.1 + prototypes/queue-view.md 图 4]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.2h |
| **前置** | M4-T1 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/components/bottom-panel/queue/QueueList.tsx` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `QueueList.test.tsx`:
   - 渲染 QueueList with tasks=[t1, t2, t3] → 3 个 QueueRow
   - sortBy='priority-desc' → 排序后渲染
   - 任务行 onClick 调 onCancel/onRetry
2. 🟢 **GREEN**: 实现 QueueList（接收 tasks + sortBy + 回调）
3. 🔍 **DRIFT**: `pnpm test QueueList.test`

**验收**:
- 3+ 测试通过
- key=`task.id`（I4 稳定 key）
- 不使用 react-virtuoso（spec OOS §5）

---

### M4-T3 [NOW] 乐观更新（cancelling）+ SSE 确认集成 [Contract: spec.md §S3 + §S8 + validation-rules.md §2.3]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.2h |
| **前置** | M2-T1, M2-T2, M4-T1 |
| **标记** | [NOW] [TDD] [CONTRACT_TEST] |
| **产出** | `src/hooks/useQueueActions.ts` (含乐观更新逻辑) |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `useQueueActions.test.ts`:
   - `cancelTask('t1')` → 立即 status='cancelling' + 调 API + 成功 → 保持
   - `cancelTask('t1')` + API 500 → rollback 到 snapshot + 触发 error callback
   - `retryTask('t1')` → 立即 status='pending' + 调 API
2. 🟢 **GREEN**: 实现 `useQueueActions()` 返回 `{cancelTask, retryTask, pauseTask, batchPause, deleteCompleted}` 封装乐观更新
3. 🔍 **DRIFT**: `pnpm test useQueueActions.test`

**验收**:
- 5+ 测试通过
- INV-003 乐观更新（< 16ms UI 响应）
- 失败回滚 + toast.error 触发

---

### M4-T4 [NOW] 批量操作逻辑（优先 batch 端点 + fallback 单任务循环）[Contract: api-contracts.md §1.6.4]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.3h |
| **前置** | M4-T3 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/hooks/useQueueActions.ts` (扩展) |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写批量测试:
   - `batchPause(['t1', 't2', 't3'])` → 调用 POST /api/tasks/batch/pause (mock 200 succeeded=[t1,t2], failed=[t3])
   - 5xx batch 端点 → fallback 单任务循环
   - `deleteCompleted()` → 成功删除 N 条
2. 🟢 **GREEN**: 实现 batchPause + deleteCompleted 完整逻辑
3. 🔍 **DRIFT**: `pnpm test`

**验收**:
- 4+ 测试通过
- batch 失败时部分成功仍正确处理
- toast 列出失败 ID

---

## 5. 阶段 5 — 过滤 + 工具栏（0.5h，全部 [NOW]）

### M5-T1 [NOW] QueueToolbar（排序下拉 + 4 批量按钮）[Contract: spec.md §1.5 + §1.4 + prototypes/queue-view.md §4-5]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.2h |
| **前置** | M1-T2, M4-T4 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/components/bottom-panel/queue/QueueToolbar.tsx` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `QueueToolbar.test.tsx`:
   - 渲染 QueueToolbar with tasks → 显示 4 按钮 + 排序下拉
   - 排序下拉选 'priority-desc' → useQueueSortStore.setSortBy 被调用
   - 暂停全部按钮 N=0 → disabled
   - 暂停全部按钮 N=3 → enabled + 显示「暂停全部 (3)」
   - 点击 [暂停全部] → 调 batchPause + 显示确认对话框
2. 🟢 **GREEN**: 实现 QueueToolbar（shadcn/ui Select + Button + AlertDialog）
3. 🔍 **DRIFT**: `pnpm test QueueToolbar.test`

**验收**:
- 5+ 测试通过
- 4 批量按钮按 `countBatchable` 启用/禁用
- 排序下拉切换持久化（INV-001）

---

### M5-T2 [NOW] QueueFilter（状态过滤 — P1 可选）[Contract: validation-rules.md §1.1]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.15h |
| **前置** | M1-T1 |
| **标记** | [NOW] [TDD] [P1 可选] |
| **产出** | `src/components/bottom-panel/queue/QueueFilter.tsx` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `QueueFilter.test.tsx`:
   - 渲染 QueueFilter with tasks → 6 状态多选
   - 选 'running' → 仅显示 running
   - 全部取消 → 显示全部
2. 🟢 **GREEN**: 实现 QueueFilter（shadcn/ui Checkbox + Badge）
3. 🔍 **DRIFT**: `pnpm test QueueFilter.test`

**验收**:
- 3+ 测试通过
- 6 状态（pending/running/paused/completed/failed/cancelled）多选

---

### M5-T3 [NOW] 工具栏确认对话框 [Contract: validation-rules.md §5.2]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.15h |
| **前置** | M5-T1 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/components/bottom-panel/queue/BatchConfirmDialog.tsx` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写测试:
   - 点击 [暂停全部] (3 个) → 弹对话框「确定暂停 3 个运行中任务？」
   - 点击 [确认] → batchPause 调用 + 对话框关闭
   - 点击 [取消] → batchPause 不调用
2. 🟢 **GREEN**: 实现 BatchConfirmDialog（shadcn/ui AlertDialog）
3. 🔍 **DRIFT**: `pnpm test`

**验收**:
- 3+ 测试通过
- 4 种批量操作（暂停/取消/重试/清除）共用对话框

---

## 6. 阶段 6 — 状态组件（0.5h，全部 [NOW]）

### M6-T1 [NOW] EmptyQueueState 空数据状态 [Contract: spec.md §S7 + prototypes/queue-view.md 图 B]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.15h |
| **前置** | M1-T3 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/components/bottom-panel/queue/EmptyQueueState.tsx` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `EmptyQueueState.test.tsx`:
   - 渲染 → 显示 ✨ + 「队列为空」 + 副标题
   - 不显示表头 / 进度条 / 操作按钮
2. 🟢 **GREEN**: 实现 EmptyQueueState（Lucide Sparkles 图标 + text-base + text-sm）
3. 🔍 **DRIFT**: `pnpm test`

**验收**:
- 2+ 测试通过
- 视觉与 prototypes/queue-view.md 图 B 一致

---

### M6-T2 [NOW] QueueSkeleton 加载骨架 [Contract: spec.md §S1 + prototypes/queue-view.md 图 D]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.15h |
| **前置** | M3-T1 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/components/bottom-panel/queue/QueueSkeleton.tsx` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `QueueSkeleton.test.tsx`:
   - 渲染 → 3 行灰色骨架 + 4 按钮骨架
   - 骨架使用 pulse 动画
2. 🟢 **GREEN**: 实现 QueueSkeleton（shadcn/ui Skeleton + tailwind animate-pulse）
3. 🔍 **DRIFT**: `pnpm test`

**验收**:
- 2+ 测试通过
- 视觉与 prototypes/queue-view.md 图 D 一致

---

### M6-T3 [NOW] QueueErrorState 错误状态 [Contract: spec.md §S1 + prototypes/queue-view.md 图 E]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.15h |
| **前置** | M3-T1 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/components/bottom-panel/queue/QueueErrorState.tsx` |
| **Agent** | implementer |

**步骤**:
1. 🔴 **RED**: 写 `QueueErrorState.test.tsx`:
   - 渲染 with error='Network Error' → 显示 🔴 + 「加载失败」 + 「Network Error」 + [重试]
   - 点击 [重试] → onRetry 被调用
2. 🟢 **GREEN**: 实现 QueueErrorState（Lucide AlertCircle + Button）
3. 🔍 **DRIFT**: `pnpm test`

**验收**:
- 2+ 测试通过
- 视觉与 prototypes/queue-view.md 图 E 一致

---

## 7. 阶段 7 — SSE + 联调 + E2E（1.5h，全部 [BLOCKED-05]）

### M7-T1 [BLOCKED-05] useQueueSse 真实 EventSource 连接 + 联调 [Contract: events.md §1 + api-contracts.md §2]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.3h |
| **前置** | M2-T4, **🛑 05 Accept** |
| **标记** | [BLOCKED-05] [TDD] [DRIFT_CHECK] |
| **产出** | `src/hooks/useQueueSse.ts` (真实 EventSource 验证) |
| **Agent** | implementer |

**步骤**:
1. **前置检查**: 05 已 Accept（state-card 阶段 ≥ 6）— 否则 🛑 阻塞
2. **核对契约**: 比对 16 实际 EventSource 监听事件名（camelCase vs snake_case）+ payload 字段与 05 contracts/api-contracts.md §2 + events.md §1
3. **联调测试**: 用 05 实际后端跑通：
   - 启动 05 + 16 → 提交任务 → 验证 EventSource 接收 task.created
   - 进度更新 → 验证 task.progress 推送 + 进度条实时更新
   - 失败任务 → 验证 task.failed
4. **漂移处理**: 若事件名/字段与本 change 假设不一致 → 走 feedback-loop 回流 spec-writer 同步 spec.md
5. 🔍 **DRIFT**: `pnpm test useQueueSse.integration.test`

**验收**:
- 5+ 联调测试通过
- 事件格式 100% 对齐 05 实际契约
- 漂移处理：如有，feedback-loop 完成 + spec.md 更新

---

### M7-T2 [BLOCKED-05] queueApi 真实端点调用 + 漂移检测 [Contract: api-contracts.md §1 + §7]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript) |
| **工期** | 0.3h |
| **前置** | M2-T1, **🛑 05 Accept** |
| **标记** | [BLOCKED-05] [CONTRACT_TEST] [DRIFT_CHECK] |
| **产出** | `src/api-client/queue.ts` (URL 校正) |
| **Agent** | implementer |

**步骤**:
1. **前置检查**: 05 已 Accept
2. **核对契约**: 比对 16 实际端点 URL 与 05 contracts/api-contracts.md §1
3. **校正 URL**: 若 05 用 `/api/v1/aigc/tasks` 而非 spec 假设 `/api/tasks` → 校正 queueApi 内部 fetch URL
4. **联调测试**: 用 05 实际后端跑通：
   - GET /api/tasks?status=running&status=pending → 200 OK
   - POST /api/tasks/{id}/cancel → 200 OK + status='cancelling'
   - POST /api/tasks/{id}/retry → 200 OK + status='pending'
   - 404 / 409 / 500 错误码映射
5. **漂移处理**: 走 feedback-loop
6. 🔍 **DRIFT**: `pnpm test queueApi.integration.test`

**验收**:
- 7+ 联调测试通过
- 端点 URL 100% 对齐 05 实际契约
- 错误码映射 100% 对齐 [api-contracts §7](contracts/api-contracts.md)

---

### M7-T3 [BLOCKED-05] E2E 测试 E2E-001（任务提交 → 队列显示 → 实时进度 → 完成）[Contract: spec.md §7 E2E-001]

| 项目 | 内容 |
|------|------|
| **类型** | Test (E2E) |
| **工期** | 0.5h |
| **前置** | M3-T2, M4-T2, M7-T1, **🛑 05 Accept + 05 提供 mock Provider** |
| **标记** | [BLOCKED-05] [E2E] |
| **产出** | `e2e/16-bottom-panel-queue.spec.ts` |
| **Agent** | implementer |

**步骤**:
1. **前置检查**: 05 Accept + 05 提供一个 30 秒完成的 mock Provider
2. 🔴 **RED**: 写 Playwright E2E 场景:
   - 启动应用 → 进入资产管理 → 选一张图 → 触发「图生图」
   - 提交任务后 → BottomPanel 自动展开 + 切到 queue Tab
   - 观察任务行：⏳ pending → 🔄 running + 进度条 0% → 25% → 78% → 100% → ✅ completed
   - 完成后「查看结果」按钮 enabled
3. 🟢 **GREEN**: 实现页面对象 + 步骤 + 断言
4. 🔍 **DRIFT**: `pnpm e2e 16-bottom-panel-queue`

**验收**:
- 1 个 E2E 场景通过
- 进度条 P95 < 500ms（性能 smoke test）
- 截图存档 `e2e-screenshots/E2E-001.png`

---

### M7-T4 [BLOCKED-05] 性能测试 SSE 端到端延迟 P95 < 500ms [Contract: spec.md §4 I2 + INV-002]

| 项目 | 内容 |
|------|------|
| **类型** | Test (Performance) |
| **工期** | 0.4h |
| **前置** | M7-T1, **🛑 05 Accept** |
| **标记** | [BLOCKED-05] [PERF] |
| **产出** | `e2e/perf/queue-latency.spec.ts` |
| **Agent** | implementer |

**步骤**:
1. **前置检查**: 05 Accept
2. 🔴 **RED**: 写性能测试:
   - 注入 100 个并发任务进度更新
   - 测量 SSE 推送 → 组件 re-render 端到端延迟
3. 🟢 **GREEN**: 实现测量逻辑（performance.now()）
4. 🔍 **DRIFT**: 跑 5 次取 P95

**验收**:
- P95 < 500ms
- 100 任务并发无丢失
- 无内存泄漏（100 次重连后 EventSource 引用计数归零）

---

## 8. 任务依赖图

```
阶段 1 (基础)                阶段 2 (数据层)             阶段 3 (容器)            阶段 4 (列表)
M1-T1 验证器 ─┬─→ M2-T1 queueApi ─┬─→ M3-T1 容器 ─┬─→ M4-T1 QueueRow ─┐
              ├─→ M2-T2 Store ────┤                ├─→ M3-T2 集成 ────┤
M1-T2 Sort ──┤                    ├─→ M3-T3 联动 ─┤                   ├─→ M4-T2 QueueList
M1-T3 派生 ──┘                    └─→ M2-T4 SSE ───┘                   ├─→ M4-T3 乐观
                                                                          └─→ M4-T4 批量

阶段 5 (工具栏)            阶段 6 (状态组件)            阶段 7 (SSE + 联调 + E2E) [BLOCKED-05]
M5-T1 工具栏 ←── M4-T4     M6-T1 Empty ←── M1-T3     🛑 05 Accept ─┬─→ M7-T1 SSE 真实
M5-T2 过滤   ←── M1-T1     M6-T2 Skel   ←── M3-T1                    ├─→ M7-T2 API 真实
M5-T3 对话框 ←── M5-T1     M6-T3 Error  ←── M3-T1                    ├─→ M7-T3 E2E-001
                                                                       └─→ M7-T4 性能
```

---

## 9. 总工期估算

| 阶段 | 任务数 | [NOW] | [BLOCKED-05] | 工期 |
|------|:-----:|:-----:|:------------:|:---:|
| 1 基础 | 3 | 3 | 0 | 0.5h |
| 2 数据层 | 4 | 4 | 0 | 0.5h |
| 3 容器 | 3 | 3 | 0 | 0.5h |
| 4 列表 | 4 | 4 | 0 | 1.0h |
| 5 工具栏 | 3 | 3 | 0 | 0.5h |
| 6 状态 | 3 | 3 | 0 | 0.5h |
| 7 SSE+E2E | 4 | 0 | 4 | 1.5h |
| **合计** | **24** | **20 (83%)** | **4 (17%)** | **5.0h** |

> 5.0h ≈ 1 个工作日（按 8h 计），或 2-3 个工作段（含 review + commit 时间）。
> 后续可补充 1-2 个 P1 任务（任务依赖图、虚拟滚动评估）至 25 个。

---

## 10. [BLOCKED-05] 任务清单

| 任务 | 前置 | 阻塞原因 | 实施时机 |
|------|------|---------|---------|
| M7-T1 SSE 真实连接 | M2-T4 | 需 05 /api/tasks/stream 实际可调 | 05 Accept |
| M7-T2 queueApi 真实端点 | M2-T1 | 需 05 4 端点实际可调 | 05 Accept |
| M7-T3 E2E-001 | M3-T2, M4-T2, M7-T1 | 需 05 + mock Provider + 真后端联调 | 05 Accept + mock 就绪 |
| M7-T4 SSE 性能 P95 < 500ms | M7-T1 | 需 05 真后端跑通 | 05 Accept |

> **🛑 实施纪律**: 05 未 Accept 前，主上下文**禁止**委派 implementer 执行上述 4 个任务。State-card L73-76 硬阻塞铁律。

---

## 11. 任务标注速查

| 标签 | 含义 | 数量 |
|------|------|:----:|
| [NOW] | 可立即执行（不依赖 05）| 20 |
| [BLOCKED-05] | 需等 05 Accept | 4 |
| [TDD] | 测试驱动（🔴RED → 🟢GREEN）| 14 |
| [CONTRACT_TEST] | 契约测试（来自 contracts/contract-tests/）| 4 |
| [DRIFT_CHECK] | 契约 vs 代码漂移检查 | 4 |
| [E2E] | 端到端测试 | 1 |
| [PERF] | 性能测试 | 1 |
| [P1 可选] | 优先级 P1，可延后 | 1 (M5-T2) |

---

## 12. 阶段检查清单

- [x] 任务粒度 0.1-0.5h 可完成（最大 0.5h，最小 0.1h）
- [x] 任务标注契约（每个 task 引用 contract 路径/章节）
- [x] 任务分类: Frontend (TypeScript/React) / Test (E2E/Performance)
- [x] 任务依赖 (M1 → M2 → M3 → M4 → M5 → M6 → M7)
- [x] 任务标注 [NOW] / [BLOCKED-05] / [TDD] / [CONTRACT_TEST] / [DRIFT_CHECK] / [E2E] / [PERF]
- [x] **🛑 05 硬阻塞铁律**（M7-T1~T4 全部 [BLOCKED-05]）
- [x] 总预估工期 5.0h（约 1 个工作日）
- [x] 依赖图清晰可见
- [x] 拆分比例合理（83% [NOW] / 17% [BLOCKED-05]）

---

> **移交下游**: 主上下文分两批委派 implementer
> 1. **批次 A** [NOW]：M1-T1 → M1-T2 → M1-T3 → M2-T1 → M2-T2 → M2-T3 → M2-T4 → M3-T1 → M3-T2 → M3-T3 → M4-T1 → M4-T2 → M4-T3 → M4-T4 → M5-T1 → M5-T2 → M5-T3 → M6-T1 → M6-T2 → M6-T3（共 20 个，2-3h）
> 2. **批次 B** [BLOCKED-05]：等 05 Accept 后委派 M7-T1 → M7-T2 → M7-T3 → M7-T4（共 4 个，1-2h）
>
> **🛑 批次 B 必须等 05 Accept**。
