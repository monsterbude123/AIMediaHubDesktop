# Tasks: 21-queue-platform — 队列平台 + 接入标准 + 多模块支持

> **Change**: 21-queue-platform | **阶段**: 5 Plan | **日期**: 2026-07-13
> **方案**: A 完整（用户审批 2026-07-12，三大模块全做）
> **范围**: 22-28 任务 / 6-8 天
> **总预估工期**: 26 任务（22 [NOW] + 4 [OPTIONAL]）/ 约 5-7 天
> **关联**: [proposal.md](../proposal.md) · [spec.md](../specs/queue-platform/spec.md) · [design.md](design.md) · [contracts/](../contracts/) · [queue-integration.md](../../../standards/queue-integration.md) · [closure-checklist.md](closure-checklist.md)
> **🛑 硬阻塞铁律**: 21 mock-first 模式**不依赖 05/09/18 后端实跑**；16 archive / 09 plan / 18 archive **不修改**

---

## 0. 任务索引

> **依赖图**: 阶段 1 → 2 → 3 → 4 → 5 → 6（[NOW] 立即可并行）→ 阶段 7（[NOW] 测试 + DOC SYNC）
> **契约引用**: 每个 task 必标 `[Contract: <文件>#<章节>]`
> **质量门禁**: TDD 任务前置 🔴RED → 🟢GREEN → 🔍DRIFT
> **标签速查**: `[NOW]` 可立即执行 | `[OPTIONAL]` V1 性能压测/视觉验收（不阻塞 Accept）
> **复用基线**: 16-bottom-panel-queue archive（11 actions / 5 emoji / 4 批量按钮 / SSE / 乐观更新 / Zustand 双 store）

| 阶段 | 任务组 | 任务数 | [NOW] | [OPTIONAL] | 工期 | 前置 |
|:----:|--------|:----:|:-----:|:----------:|:---:|:---:|
| 1 | 多模块基座 + GenericTask 联合类型 | 4 | 4 | 0 | 1.0d | — |
| 2 | SSE 多模块适配（32 事件 + 命名空间）| 3 | 3 | 0 | 1.0d | 1 |
| 3 | 跨模块 Actions（17 actions）| 3 | 3 | 0 | 0.5d | 1, 2 |
| 4 | UI 视图（TaskPlatformView + 3 视图模式 + 6 状态派生）| 4 | 4 | 0 | 1.0d | 1, 2, 3 |
| 5 | 09-model-management 接入示例 | 3 | 3 | 0 | 0.5d | 1, 2, 3 |
| 6 | 18-diagnostic-issues-api 接入示例 | 2 | 2 | 0 | 0.5d | 1, 2, 3 |
| 7 | 测试 + DOC SYNC + 集成 | 3 | 3 | 0 | 0.5d | 1-6 |
| 8 | V1 性能压测 + 视觉验收 [OPTIONAL] | 4 | 0 | 4 | 1.0d | 1-7 |
| **合计** | | **26** | **22** | **4** | **5-7d** | |

> 22 任务 = 用户审批方案 A 范围下限（22 任务），最高 28 任务（22 + 6 备用 P1）= 用户审批范围上限。

### 任务分配说明

- **22 [NOW] 任务**（必做，对应方案 A 核心范围）：
  - 阶段 1-7 全部 [NOW] 任务
- **4 [OPTIONAL] 任务**（可选 V1 性能压测 + 视觉验收）：
  - 阶段 8 性能压测 + 3 视图模式截图 + 视觉验收 + 跨浏览器兼容
- **任务粒度**: 单任务 0.1-0.7d（最大 0.7d，最小 0.1d）
- **总工期**: 5-7 天（22 NOW 任务约 4-5 天 + 4 OPTIONAL 任务约 1-2 天）

### 复用 16/11/09/18 基线（必读）

| 复用项 | 来源 | 复用方式 |
|--------|------|---------|
| 5 emoji + 7 状态机 | [16 design D3](../../../archive/done/16-bottom-panel-queue/design.md) + [21 validation-rules §2.1](../contracts/validation-rules.md) | 跨 4 module 复用 + 21 新增 cancelling 边界态 |
| 11 actions | [16 domain-models §2](../../../archive/done/16-bottom-panel-queue/contracts/domain-models.md) | 11 + 6 跨 module = 17 actions |
| 4 批量按钮 | [queue-integration §1.2](../../../standards/queue-integration.md) | 跨 4 module 复用 |
| 乐观更新（snapshot + rollback）| [queue-integration §1.3](../../../standards/queue-integration.md) | INV-003 复用 |
| Zustand 双 store 拆分 | [queue-integration §1.4](../../../standards/queue-integration.md) | useTaskPlatformStore + SortStore |
| SSE EventSource 生命周期 | [16 design D4](../../../archive/done/16-bottom-panel-queue/design.md) | 32 事件 + EVENT_ALIAS 桥接 |
| StatusBar 联动模式 | [15 archive](../../../archive/done/15-bottom-panel-problems/) | 16「📋 3 任务」→ 21「📋 N 项」 |
| 11 协调规范 | [11 state-card §1-2](../11-bottom-panel-shared/.state-card.md) | BottomPanel 5-Tab + TabDataSource 抽象 |
| 09 emit 函数（接入）| [09 plan tasks §8.1.1-8](../09-model-management/tasks.md) | `emit_model_download_*` 公共 API |
| 18 emit 公共 API（接入）| [18 closure P0-2](../../../archive/done/18-diagnostic-issues-api/closure-checklist.md) | `emit_diagnostic_issue()` 同步 |
| module-integration v1.2 范式 | [module-integration.md](../../../standards/module-integration.md) | 21 queue-integration.md 5 段必含 |

---

## 1. 阶段 1 — 多模块基座 + GenericTask 联合类型（1.0d，全部 [NOW]）

### T-01 [NOW] GenericTask 联合类型 + 4 Kind 判别 [Contract: domain-models.md §1.1 + §2.1-§2.4]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript) |
| **工期** | 0.3d |
| **前置** | — |
| **标记** | [NOW] [TDD] 🔴RED → 🟢GREEN |
| **产出** | `src/shared/queue/types.ts` + `src/shared/queue/eventAliases.ts` |
| **Agent** | implementer |
| **契约** | [contracts/domain-models.md §2.1-§2.4](../contracts/domain-models.md) |

**步骤**:
1. 🔴 **RED**: 写 `types.test.ts`:
   - `TaskKind = 'task' | 'model' | 'asset' | 'diagnostic'` 编译时穷尽
   - `BaseTask` 字段（id / moduleKind / status / progress / name / createdAt / priority / errorMessage）
   - `TaskPayload = TaskPayload | ModelDownloadPayload | AssetProcessPayload | DiagnosticCollectPayload`
   - `GenericTask` 4 Kind 判别联合（exhaustive switch 测试）
   - `isValidTaskKind(s)` + `parseGenericTask(json)` Zod-lite 校验
2. 🟢 **GREEN**: 实现 `types.ts`（4 Kind 联合类型 + 4 Payload 接口 + GenericTask）
3. 🟢 **GREEN**: 实现 `eventAliases.ts`（32 snake_case → 32 camelCase 映射）
4. 🔍 **DRIFT**: `pnpm test types.test` + 字段对齐 [domain-models §2.1-§2.4](../contracts/domain-models.md)

**验收**:
- 8+ 测试通过
- `pnpm lint` 零警告
- `pnpm tsc --noEmit` 通过
- GenericTask 4 Kind discriminated union 编译时 exhaustive
- EVENT_ALIAS 32 条映射完整（[events.md §1.5](../contracts/events.md)）

---

### T-02 [NOW] 7 状态机 + canTransition 守卫 [Contract: validation-rules.md §2.1 + §3.1]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript) |
| **工期** | 0.2d |
| **前置** | T-01 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/shared/queue/taskStateMachine.ts` + `src/shared/queue/statusEmoji.ts` |
| **Agent** | implementer |
| **契约** | [contracts/validation-rules.md §2.1 + §3](../contracts/validation-rules.md) |

**步骤**:
1. 🔴 **RED**: 写 `taskStateMachine.test.ts` + `statusEmoji.test.ts`:
   - `canTransition('pending', 'running') === true`
   - `canTransition('pending', 'completed') === false`（跨级禁止）
   - `canTransition('running', 'cancelling') === true`（21 新增）
   - `canTransition('cancelling', 'cancelled') === true`
   - `canTransition('paused', 'cancelling') === false`（21 限制）
   - `canTransition('completed', 'running') === false`（终态）
   - `canTransition('failed', 'pending') === true`（retry）
   - `STATUS_EMOJI['cancelling'] === '⟳'`（21 新增边界态 emoji）
2. 🟢 **GREEN**: 实现 `canTransition(from, to)` + `STATUS_EMOJI` + `STATUS_COLOR`（7 状态 emoji + Tailwind token）
3. 🔍 **DRIFT**: `pnpm test taskStateMachine.test`

**验收**:
- 10+ 测试通过
- 7 状态 × 6 转换 = 42 边界测试覆盖
- `STATUS_EMOJI` 与 [queue-integration §1.1](../../../standards/queue-integration.md) 完全一致
- `STATUS_COLOR` 使用 Tailwind token（不写 hex）

---

### T-03 [NOW] deriveTaskPlatformViewState 6 视图状态派生 [Contract: validation-rules.md §3.2]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript) |
| **工期** | 0.3d |
| **前置** | T-01, T-02 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/shared/queue/taskPlatformView.ts` |
| **Agent** | implementer |
| **契约** | [contracts/validation-rules.md §3.2](../contracts/validation-rules.md) |

**步骤**:
1. 🔴 **RED**: 写 `taskPlatformView.test.ts`:
   - `deriveTaskPlatformViewState([], 'grouped', undefined)` → `{ perModule: {task: empty, model: empty, ...}, overall: empty }`
   - `deriveTaskPlatformViewState([taskRunning], 'grouped', undefined)` → overall: ready
   - `deriveTaskPlatformViewState([taskRunning], 'switcher', 'task')` → perModule.task: ready
   - `deriveTaskPlatformViewState([taskRunning], 'mixed', undefined)` → overall: ready
   - `deriveTaskPlatformViewState([], 'grouped', undefined) + error='Network'` → overall: error
   - per-module 状态互斥（4 module 各自独立）
   - overall 状态 = per-module 状态聚合（ANY loading → overall loading / ALL empty → overall empty / ANY error → overall error / 否则 ready）
2. 🟢 **GREEN**: 实现 `deriveTaskPlatformViewState` 纯函数（参数：tasks / viewMode / module / error / loadStatus）
3. 🔍 **DRIFT**: `pnpm test taskPlatformView.test`

**验收**:
- 8+ 测试通过
- 6 状态完全覆盖（4 per-module × 4 module + 4 overall = 20 状态边界）
- INV-004 空数据严格判定（tasks.size === 0 && loadStatus='ready' && error=null 才算 empty）
- 纯函数无副作用（可独立单测）

---

### T-04 [NOW] 排序函数 + 批量计数 + 持久化校验 [Contract: validation-rules.md §4.2 + §5.1]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript) |
| **工期** | 0.2d |
| **前置** | T-01 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/shared/queue/taskPlatformSort.ts` + `taskPlatformBatch.ts` + `taskPlatformInvariants.ts` |
| **Agent** | implementer |
| **契约** | [contracts/validation-rules.md §4-§5](../contracts/validation-rules.md) |

**步骤**:
1. 🔴 **RED**: 写 3 个测试文件:
   - `sortTasksByPlatform([...], 'createdAt-desc')` → 最新在前
   - `sortTasksByPlatform([...], 'priority-desc')` → urgent 在前
   - `countBatchableByModule(tasks, 'model')` → 按状态分组计数（running/active/failed/completed）
   - `isValidTaskPlatformSort(s)` 校验合法 sortBy
   - `parseTaskPlatformSort(json)` 非法值 console.warn 降级
   - `verifyTaskPlatformInvariants(tasks, store)` DEV 模式校验 12 INV
2. 🟢 **GREEN**: 实现 3 个 validator 文件
3. 🔍 **DRIFT**: `pnpm test`

**验收**:
- 10+ 测试通过
- 排序 priority-desc 同优先级按 createdAt desc tiebreak
- countBatchableByModule 4 状态分组准确
- 12 INV 校验函数（INV-001~010 强制 + INV-011~012 建议）

---

## 2. 阶段 2 — SSE 多模块适配（1.0d，全部 [NOW]）

### T-05 [NOW] useTaskPlatformSse Hook（mock EventSource + 32 事件订阅） [Contract: events.md §1 + §2]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React + EventSource) |
| **工期** | 0.4d |
| **前置** | T-01, T-02 |
| **标记** | [NOW] [TDD] [CONTRACT_TEST] |
| **产出** | `src/hooks/useTaskPlatformSse.ts` + `src/api-client/taskPlatform.ts`（mock SSE 部分） |
| **Agent** | implementer |
| **契约** | [contracts/events.md §1-§2](../contracts/events.md) + [contract-tests/sseEvents.contract.test.ts §3](../contracts/contract-tests/sseEvents.contract.test.ts) |

**步骤**:
1. 🔴 **RED**: 写 `useTaskPlatformSse.test.ts`:
   - `useTaskPlatformSse(active=true)` → 创建 EventSource（mock）
   - 32 事件订阅注册（task.* 8 + model.* 8 + asset.* 8 + diagnostic.* 8）
   - 32 alias 注册（EVENT_ALIAS 桥接）
   - 模拟 `task.created` 事件 → store.upsertTask 被调用
   - 模拟 `model.download-progress` 事件 → upsertModelDownload 被调用
   - 模拟 `asset.scan-started` 事件 → upsertTask 被调用
   - 模拟 `diagnostic.collect-completed` 事件 → upsertDiagnosticCollect 被调用
   - 模拟 snake_case alias `task_created` → EVENT_ALIAS 桥接到 `task.created`
   - 组件 unmount → EventSource.close() 被调用
   - onerror → sseConnected=false
   - 4 module discriminator（无串扰）
2. 🟢 **GREEN**: 实现 `useTaskPlatformSse(active: boolean)` Hook + mock EventSource
3. 🟢 **GREEN**: 实现 `taskPlatformApi` 的 SSE 部分（mock EventSource 工厂）
4. 🔍 **DRIFT**: `pnpm test useTaskPlatformSse.test` + 32 事件订阅覆盖

**验收**:
- 12+ 测试通过
- 32 事件订阅完整（INV-007 验证）
- 32 alias 桥接正确（INV-010 验证）
- 4 module 隔离（无串扰，INV-008 验证）
- INV-005 active=false 时不订阅

---

### T-06 [NOW] taskPlatformApi 客户端（5 端点 × 4 module + 3 跨 module 批量） [Contract: api-contracts.md §1-§3]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript) |
| **工期** | 0.4d |
| **前置** | T-01, T-05 |
| **标记** | [NOW] [TDD] [CONTRACT_TEST] |
| **产出** | `src/api-client/taskPlatform.ts`（完整版） |
| **Agent** | implementer |
| **契约** | [contracts/api-contracts.md §1-§3](../contracts/api-contracts.md) + [contract-tests/apiUrls.contract.test.ts §1-§2](../contracts/contract-tests/apiUrls.contract.test.ts) |

**步骤**:
1. 🔴 **RED**: 写 `taskPlatformApi.test.ts`:
   - `fetchTasks()` → URL 含 `/api/task-platform/tasks`
   - `fetchTasks({moduleKind: 'model'})` → URL 含 `moduleKind=model`
   - `fetchTasks({status: ['running', 'pending']})` → URL 含 `status=running&status=pending`
   - `cancelTask('task-008', 'task')` → POST `/api/task-platform/tasks/task-008/cancel?module=task`
   - `retryTask('model-001', 'model')` → POST `/api/task-platform/tasks/model-001/retry?module=model`
   - `pauseTask('asset-001', 'asset')` → POST `/api/task-platform/tasks/asset-001/pause?module=asset`
   - `batchCancelByModule('model')` → POST `/api/task-platform/tasks/batch/cancel` body=`{moduleKind: 'model'}`
   - `pauseAllByModule('diagnostic')` → POST `/api/task-platform/tasks/batch/pause` body=`{moduleKind: 'diagnostic'}`
   - `exportTaskReport('task', 'json')` → GET `/api/task-platform/tasks/export?module=task&format=json`
   - `clearModuleTasks('asset')` → DELETE `/api/task-platform/tasks?moduleKind=asset`
   - 5xx → throws Error（ApiResponse envelope error 解析）
   - ApiResponse 解析（data / error / meta）
2. 🟢 **GREEN**: 实现 `taskPlatformApi = { fetchTasks, cancelTask, retryTask, pauseTask, deleteCompleted, getTask, batchCancelByModule, pauseAllByModule, exportTaskReport, clearModuleTasks }`
3. 🔍 **DRIFT**: `pnpm test taskPlatformApi.test` + 5 端点 × 4 module = 20 路径 + 1 alias + 3 跨 module 批量 + 3 错误响应

**验收**:
- 15+ 测试通过
- URLSearchParams 多值序列化正确
- `validateFetchParams` clamp limit 到 [1, 200]
- 错误统一抛 `Error('...message')` + ApiResponse envelope 解析
- 27 cases 与 [apiUrls.contract.test.ts](../contracts/contract-tests/apiUrls.contract.test.ts) 一致

---

### T-07 [NOW] EVENT_ALIAS 桥接完整测试 + 32 事件映射矩阵 [Contract: events.md §1.5]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript) |
| **工期** | 0.2d |
| **前置** | T-05 |
| **标记** | [NOW] [TDD] [CONTRACT_TEST] |
| **产出** | `src/shared/queue/eventAliases.test.ts` + `src/shared/queue/__tests__/sseEvents.contract.test.ts`（实跑版）|
| **Agent** | implementer |
| **契约** | [contracts/events.md §1.5 + §6](../contracts/events.md) + [contract-tests/sseEvents.contract.test.ts §4-§5](../contracts/contract-tests/sseEvents.contract.test.ts) |

**步骤**:
1. 🔴 **RED**: 写 `eventAliases.test.ts`:
   - 32 条 EVENT_ALIAS 映射（task_* 8 + model_download_* 8 + asset_scan_* 8 + diagnostic_collect_* 8 + diagnostic_export_* 4 + 4 batch 事件）
   - `resolveEventAlias('task_created')` === `'task.created'`
   - `resolveEventAlias('model_download_progress')` === `'model.download-progress'`
   - `resolveEventAlias('asset_scan_started')` === `'asset.scan-started'`
   - `resolveEventAlias('diagnostic_collect_completed')` === `'diagnostic.collect-completed'`
   - `resolveEventAlias('unknown_event')` → null（不抛错）
2. 🟢 **GREEN**: 实现 `eventAliases.ts` 完整 EVENT_ALIAS Map
3. 🔍 **DRIFT**: `pnpm test eventAliases.test` + 32 条映射覆盖

**验收**:
- 35+ 测试通过
- 32 EVENT_ALIAS 映射完整（[events.md §1.5](../contracts/events.md)）
- 未知事件返回 null（不抛错）
- 与 16 [api-contracts §2.2.3](../../../archive/done/16-bottom-panel-queue/contracts/api-contracts.md) camelCase + snake_case 兼容模式一致

---

## 3. 阶段 3 — 跨模块 Actions（0.5d，全部 [NOW]）

### T-08 [NOW] useTaskPlatformStore（17 actions：11 沿用 + 6 跨 module） [Contract: domain-models.md §3]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React/Zustand) |
| **工期** | 0.3d |
| **前置** | T-01, T-05, T-06 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/stores/taskPlatformStore.ts` |
| **Agent** | implementer |
| **契约** | [contracts/domain-models.md §3](../contracts/domain-models.md) |

**步骤**:
1. 🔴 **RED**: 写 `taskPlatformStore.test.ts`:
   - 11 沿用 actions 测试（复用 16 test 模式）：
     - `upsertTask(task)` → tasks.get(id) === task
     - `batchUpdate(tasks[])` → 全部插入
     - `optimisticUpdate('t1', {status: 'cancelling'})` → tasks.get('t1').status === 'cancelling'
     - `rollbackUpdate('t1', snapshot)` → 恢复
     - `setSseConnected(false)` → 状态更新
     - `clearCompleted()` → 仅删除 completed + cancelled
     - `removeTask(id)` → 删除
     - `reset()` → 清空
     - `fetchTasks(params?)` → 调 taskPlatformApi
     - `cancelTask(id, moduleKind)` → 调 API + optimisticUpdate
     - `retryTask(id, moduleKind)` → 调 API
     - `pauseTask(id, moduleKind)` → 调 API
   - 6 新增 actions 测试（21 跨 module）：
     - `getTasksByModule('model')` → 仅返回 model 任务
     - `batchCancelByModule('model')` → 单 module 批量取消（NG-5 限制）
     - `pauseAllByModule('diagnostic')` → 单 module 批量暂停
     - `setModuleFilter({moduleKind: 'asset', viewMode: 'switcher'})` → 设置 filter
     - `clearModuleTasks('asset')` → 仅清除 asset 任务
     - `exportTaskReport('task', 'json')` → 导出 JSON
2. 🟢 **GREEN**: 实现 `useTaskPlatformStore` with `tasks: Map<id, GenericTask>` + 17 actions
3. 🔍 **DRIFT**: `pnpm test taskPlatformStore.test` + INV-003 乐观更新 + 7 invariants

**验收**:
- 20+ 测试通过
- Map O(1) upsertTask（性能 smoke test）
- 17 actions 完整（11 + 6）
- GenericTask 联合类型编译时 exhaustive
- 7 invariants 满足

---

### T-09 [NOW] useTaskPlatformSortStore（persist v2 + v1→v2 migrate） [Contract: validation-rules.md §4.3 + domain-models.md §3.2]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React/Zustand) |
| **工期** | 0.2d |
| **前置** | T-01 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/stores/taskPlatformSortStore.ts` |
| **Agent** | implementer |
| **契约** | [contracts/validation-rules.md §4.3](../contracts/validation-rules.md) + [domain-models.md §3.2](../contracts/domain-models.md) |

**步骤**:
1. 🔴 **RED**: 写 `taskPlatformSortStore.test.ts`:
   - 默认 state: `{viewMode: 'grouped', module: 'all', sortBy: 'createdAt-desc', filter: {}, groupBy: 'module'}`
   - `setViewMode('switcher')` → state.viewMode === 'switcher'
   - `setModule('model')` → state.module === 'model'
   - `setSortBy('priority-desc')` → state.sortBy === 'priority-desc'
   - `setFilter({status: ['running']})` → state.filter.status === ['running']
   - `setGroupBy('status')` → state.groupBy === 'status'
   - `reset()` → 回到默认 state
   - localStorage['amh-task-platform'] 同步写入
   - 非法值 → console.warn 降级为默认
   - v1 迁移: 旧 `amh-queue-filter` 数据自动升级到 v2 `amh-task-platform`（[validation-rules §4.3](../contracts/validation-rules.md) 完整 migrate 函数）
2. 🟢 **GREEN**: 实现 `useTaskPlatformSortStore` (Zustand + persist middleware, name='amh-task-platform', version=2, migrate=v1toV2)
3. 🔍 **DRIFT**: `pnpm test taskPlatformSortStore.test` + INV-001 排序持久化 + INV-009 命名空间

**验收**:
- 12+ 测试通过
- persist key = `amh-task-platform` version=2（INV-009 验证）
- v1 → v2 migrate 函数（自动升级）
- 默认 viewMode='grouped'（向后兼容 16）
- 非法值降级（INV-001 复用）

---

### T-10 [NOW] useTaskPlatformActions Hook（乐观更新 + 失败回滚） [Contract: spec.md B-S2 + validation-rules.md §2.3]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.1d（与 T-08 部分重叠，并行可省时）|
| **前置** | T-08 |
| **标记** | [NOW] [TDD] [DRIFT_CHECK] |
| **产出** | `src/hooks/useTaskPlatformActions.ts` |
| **Agent** | implementer |
| **契约** | [spec.md B-S2](../specs/queue-platform/spec.md) + [validation-rules §2.3](../contracts/validation-rules.md) |

**步骤**:
1. 🔴 **RED**: 写 `useTaskPlatformActions.test.ts`:
   - `cancelTask('m1', 'model')` → 立即 status='cancelling' + 调 API + 成功 → 保持
   - `cancelTask('m1', 'model')` + API 500 → rollback 到 snapshot + 触发 toast.error
   - `retryTask('t1', 'task')` → 立即 status='pending' + 调 API
   - `pauseTask('a1', 'asset')` → 立即 status='paused' + 调 API
   - `batchCancelByModule('model')` → 乐观批量更新 + 调 API + 部分失败回滚
2. 🟢 **GREEN**: 实现 `useTaskPlatformActions()` 返回 `{cancelTask, retryTask, pauseTask, batchCancelByModule, pauseAllByModule, exportTaskReport, clearModuleTasks}` 封装乐观更新
3. 🔍 **DRIFT**: `pnpm test useTaskPlatformActions.test` + INV-003 乐观更新

**验收**:
- 6+ 测试通过
- INV-003 乐观更新（< 16ms UI 响应）
- 失败回滚 + toast.error 触发
- 6 跨 module actions 完整

---

## 4. 阶段 4 — UI 视图（1.0d，全部 [NOW]）

### T-11 [NOW] TaskPlatformView 容器 + 视图模式分发 [Contract: spec.md B-S4 + prototypes/queue-platform.md]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.3d |
| **前置** | T-05, T-08, T-09, T-10 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/components/bottom-panel/task-platform/TaskPlatformView.tsx` + `ViewModeSwitcher.tsx` + `TaskPlatformToolbar.tsx` |
| **Agent** | implementer |
| **契约** | [spec.md B-S4](../specs/queue-platform/spec.md) + [prototypes/queue-platform.md](../prototypes/queue-platform.md) |

**步骤**:
1. 🔴 **RED**: 写 `TaskPlatformView.test.tsx` + `ViewModeSwitcher.test.tsx` + `TaskPlatformToolbar.test.tsx`:
   - `TaskPlatformView`: activeBottomPanelTab='queue' → 渲染 TaskPlatformView
   - 内部调用 useTaskPlatformData + useTaskPlatformSse(active=true)
   - 视图模式分发: viewMode='grouped' → GroupedView / 'switcher' → SwitcherView / 'mixed' → MixedView
   - 视图模式切换不触发 SSE 重连（仅 setViewMode 调用）
   - 4 状态分发（loading/error/empty/ready）正确
   - `ViewModeSwitcher`: 3 视图模式按钮 + active 状态 + 点击切换
   - `TaskPlatformToolbar`: 4 批量按钮（暂停/取消/重试/清除）+ 排序下拉
2. 🟢 **GREEN**: 实现 TaskPlatformView 容器 + ViewModeSwitcher + TaskPlatformToolbar
3. 🔍 **DRIFT**: `pnpm test TaskPlatformView.test`

**验收**:
- 10+ 测试通过
- 3 视图模式分发正确
- 4 状态分发（loading/error/empty/ready）正确
- 视图模式切换不触发 SSE 重连

---

### T-12 [NOW] GroupedView + SwitcherView + MixedView 三视图组件 [Contract: spec.md B-S4 + prototypes/queue-platform.md]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.4d |
| **前置** | T-11 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/components/bottom-panel/task-platform/GroupedView.tsx` + `SwitcherView.tsx` + `MixedView.tsx` |
| **Agent** | implementer |
| **契约** | [spec.md B-S4](../specs/queue-platform/spec.md) + [prototypes/queue-platform.md](../prototypes/queue-platform.md) |

**步骤**:
1. 🔴 **RED**: 写 3 个 view 组件测试:
   - `GroupedView`: 4 分组（task / model / asset / diagnostic），各分组按 sortBy 排序
   - `SwitcherView`: 顶部 module 切换器（'all' | 'task' | 'model' | 'asset' | 'diagnostic'），单 module 全任务
   - `MixedView`: 全部平铺 + module tag（task:ListTodo / model:Boxes / asset:FolderOpen / diagnostic:Activity）
2. 🟢 **GREEN**: 实现 3 个 view 组件
3. 🔍 **DRIFT**: `pnpm test GroupedView.test` + `SwitcherView.test` + `MixedView.test`

**验收**:
- 9+ 测试通过
- 3 视图模式视觉与 prototypes 一致
- module tag 使用 Lucide 图标
- 切换器 5 个 module 选项
- 视图模式持久化（viewMode 切换触发 useTaskPlatformSortStore.setViewMode）

---

### T-13 [NOW] TaskPlatformRow 单行渲染（5 emoji + 进度条 + 操作按钮 + module tag） [Contract: prototypes/queue-platform.md]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.2d |
| **前置** | T-01, T-02 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/components/bottom-panel/task-platform/TaskPlatformRow.tsx` + `ModuleTag.tsx` |
| **Agent** | implementer |
| **契约** | [prototypes/queue-platform.md](../prototypes/queue-platform.md) + [queue-integration §1.1](../../../standards/queue-integration.md) |

**步骤**:
1. 🔴 **RED**: 写 `TaskPlatformRow.test.tsx` + `ModuleTag.test.tsx`:
   - 7 状态 emoji 渲染（pending ⏳ / running 🔄 / paused ⏸ / completed ✅ / failed ❌ / cancelled 🚫 / cancelling ⟳）
   - 进度条（h-1.5） + 状态颜色
   - 操作按钮按状态动态显示（取消 / 重试 / 暂停 / 查看结果 / 查看日志）
   - module tag（task:ListTodo / model:Boxes / asset:FolderOpen / diagnostic:Activity）
   - GenericTask 4 Kind 联合类型 + exhaustive switch
2. 🟢 **GREEN**: 实现 TaskPlatformRow（接收 task + onCancel/onRetry/onPause/onViewResult/onViewLog 回调）
3. 🔍 **DRIFT**: `pnpm test TaskPlatformRow.test` + 7 状态 × 4 module = 28 边界测试

**验收**:
- 12+ 测试通过
- 7 状态 emoji 正确映射
- 4 module tag 视觉一致
- 操作按钮按状态动态显示
- GenericTask exhaustive switch 编译时检查

---

### T-14 [NOW] 4 状态组件（Empty/Skeleton/Error/Ready）+ BottomPanelContent 集成 + StatusBar 联动 [Contract: spec.md §5 + 11 协调 + 15 StatusBar 联动]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (React) |
| **工期** | 0.1d |
| **前置** | T-11, T-12, T-13 |
| **标记** | [NOW] [TDD] [DRIFT_CHECK] |
| **产出** | `src/components/bottom-panel/task-platform/EmptyTaskPlatformState.tsx` + `TaskPlatformSkeleton.tsx` + `TaskPlatformErrorState.tsx` + 修改 `BottomPanelContent.tsx`（1 行）+ 修改 `StatusBar.tsx`（2-3 行）|
| **Agent** | implementer |
| **契约** | [spec.md §5.4-§5.5](../specs/queue-platform/spec.md) + [16 design D6](../../../archive/done/16-bottom-panel-queue/design.md#d6-状态联动架构--statusbar任务一键展开) |

**步骤**:
1. 🔴 **RED**: 写 3 个状态组件测试 + 集成测试:
   - `EmptyTaskPlatformState`: 渲染 → ✨ + 「队列为空」 + 副标题
   - `TaskPlatformSkeleton`: 3 行灰色骨架 + 4 按钮骨架 + pulse 动画
   - `TaskPlatformErrorState`: 渲染 with error → 🔴 + 「加载失败」 + error msg + [重试]
   - `BottomPanelContent`: activeBottomPanelTab='queue' → 渲染 TaskPlatformView（不渲染 BottomPanelQueueView）
   - `StatusBar`: 渲染 → 「📋 N 项」（N = 跨 4 module 计数）+ 点击 → layoutStore.toggleBottomPanel() + panelStore.setActiveBottomPanelTab('queue')
2. 🟢 **GREEN**: 实现 3 个状态组件 + 修改 BottomPanelContent（1 行）+ 修改 StatusBar（2-3 行）
3. 🔍 **DRIFT**: `pnpm test` + `grep -r "setActiveBottomPanelTab" src/components/bottom-panel/task-platform/ → 0 命中`

**验收**:
- 8+ 测试通过
- 4 状态组件视觉与 prototypes 一致
- BottomPanelContent 替换为 TaskPlatformView
- StatusBar 联动调用顺序：toggleBottomPanel() 先 → setActiveBottomPanelTab() 后
- N 实时反映 useTaskPlatformStore.tasks.size

---

## 5. 阶段 5 — 09-model-management 接入示例（0.5d，全部 [NOW]）

### T-15 [NOW] upsertModelDownload action + useModelDownloadQueue Hook [Contract: domain-models.md §3.3 + 09 plan tasks §8.1.1-8]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript + React) |
| **工期** | 0.2d |
| **前置** | T-08, T-10 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/stores/taskPlatformStore.ts` (扩展 upsertModelDownload) + `src/hooks/useModelDownloadQueue.ts` |
| **Agent** | implementer |
| **契约** | [contracts/domain-models.md §3.3](../contracts/domain-models.md) + [09 tasks §8.1.1-8](../09-model-management/tasks.md) |

**步骤**:
1. 🔴 **RED**: 写 `useModelDownloadQueue.test.ts`:
   - `upsertModelDownload(task)` → 写入 useTaskPlatformStore（moduleKind='model' 检查）
   - `useModelDownloadQueue()` → 订阅 model.* SSE 事件 → 自动 upsertModelDownload
   - 模型下载字段映射（modelId / size / downloaded / speed / eta / checksum / targetPath）
   - 跨 module 隔离（不会写入 model 之外的 kind）
2. 🟢 **GREEN**: 实现 `upsertModelDownload` action + `useModelDownloadQueue` Hook
3. 🔍 **DRIFT**: `pnpm test useModelDownloadQueue.test`

**验收**:
- 5+ 测试通过
- moduleKind='model' 强制检查（GenericTask 联合类型）
- model.* SSE 事件订阅（model.download-started / model.download-progress / model.download-completed 等 8 事件）
- 09 API 保护：09 业务逻辑完全不变（21 仅消费 emit 函数）

---

### T-16 [NOW] 09 emit_model_download mock Provider + 集成测试 [Contract: 09 plan tasks §8.1.1-8]

| 项目 | 内容 |
|------|------|
| **类型** | Test (Integration) |
| **工期** | 0.2d |
| **前置** | T-15 |
| **标记** | [NOW] [INTEGRATION] [CONTRACT_TEST] |
| **产出** | `src/__mocks__/emitModelDownload.ts` + `src/hooks/__tests__/integration/modelDownload.test.ts` |
| **Agent** | implementer |
| **契约** | [09 plan tasks §8.1.1-8](../09-model-management/tasks.md) + [spec.md C-S1](../specs/queue-platform/spec.md) |

**步骤**:
1. 🔴 **RED**: 写 `modelDownload.test.ts`:
   - mock `emit_model_download_started(progress, speed, eta)` → useTaskPlatformStore.tasks 中有 model 任务
   - mock `emit_model_download_progress(progress, speed, eta)` → 更新对应 task 字段
   - mock `emit_model_download_completed()` → status='completed' + progress=100
   - mock `emit_model_download_failed(errorMessage)` → status='failed' + errorMessage
   - E2E-001: 09 提交下载 → 21 队列显示进度 → 完成（mock Provider 模式）
2. 🟢 **GREEN**: 实现 mock Provider + 集成测试
3. 🔍 **DRIFT**: `pnpm test integration/modelDownload.test`

**验收**:
- 5+ 集成测试通过
- E2E-001 mock 版本通过（提交 → 队列显示 → 完成）
- 09 emit 函数完全不变性（mock Provider 仅模拟事件流）
- 21 TaskPlatformView 'model' module 渲染下载进度 + 速度 + ETA

---

### T-17 [NOW] 09 接入迁移报告（Before/After 对比 + 数据流图） [Contract: spec.md C-S3]

| 项目 | 内容 |
|------|------|
| **类型** | Documentation |
| **工期** | 0.1d |
| **前置** | T-15, T-16 |
| **标记** | [NOW] [DOC] |
| **产出** | `docs/specs/changes/21-queue-platform/reports/c-migration-report.md` |
| **Agent** | implementer |
| **契约** | [spec.md C-S3](../specs/queue-platform/spec.md) |

**步骤**:
1. 写迁移报告（4 段）:
   - **Before**: 16 单一 task 类型 + 09 独立下载对话框 + 09 自实现 emit（无队列视图）
   - **After**: 21 多模块队列 + 09 下载进度进队列 + 09 emit 函数接入 21
   - **数据流图**: 09 `emit_model_download_started` → 21 `useTaskPlatformSse` 监听 `model.download-started` → `upsertModelDownload(task)` → `useTaskPlatformStore` → `TaskPlatformView 'model' 视图`
   - **量化对比**: 单一 store → 17 actions / 32 SSE 事件 / 3 视图模式 / 4 module 命名空间
2. 包含：9 接入点（`/api/v1/models/civitai/download` → SSE model.download-*）+ 字段映射表（ModelDownloadPayload）

**验收**:
- 迁移报告 4 段完整
- 量化对比（17 actions / 32 SSE / 3 视图 / 4 module）
- 路径: `docs/specs/changes/21-queue-platform/reports/c-migration-report.md`

---

## 6. 阶段 6 — 18-diagnostic-issues-api 接入示例（0.5d，全部 [NOW]）

### T-18 [NOW] upsertDiagnosticCollect action + useDiagnosticCollectQueue Hook [Contract: domain-models.md §3.3 + 18 closure P0-2]

| 项目 | 内容 |
|------|------|
| **类型** | Frontend (TypeScript + React) |
| **工期** | 0.2d |
| **前置** | T-08, T-10 |
| **标记** | [NOW] [TDD] |
| **产出** | `src/stores/taskPlatformStore.ts` (扩展 upsertDiagnosticCollect) + `src/hooks/useDiagnosticCollectQueue.ts` |
| **Agent** | implementer |
| **契约** | [contracts/domain-models.md §3.3](../contracts/domain-models.md) + [18 closure P0-2](../../../archive/done/18-diagnostic-issues-api/closure-checklist.md) |

**步骤**:
1. 🔴 **RED**: 写 `useDiagnosticCollectQueue.test.ts`:
   - `upsertDiagnosticCollect(task)` → 写入 useTaskPlatformStore（moduleKind='diagnostic' 检查，status='completed'）
   - `useDiagnosticCollectQueue()` → 订阅 emit_diagnostic_issue → 自动 upsertDiagnosticCollect（同步）
   - 诊断采集字段映射（issueId / level / source / contextJson）
   - 跨 module 隔离（不会写入 diagnostic 之外的 kind）
   - 同步 emit 立即 completed 状态（不依赖 SSE）
2. 🟢 **GREEN**: 实现 `upsertDiagnosticCollect` action + `useDiagnosticCollectQueue` Hook
3. 🔍 **DRIFT**: `pnpm test useDiagnosticCollectQueue.test`

**验收**:
- 6+ 测试通过
- moduleKind='diagnostic' 强制检查（GenericTask 联合类型）
- 18 emit 同步处理（不依赖 SSE）
- 18 API 保护：18 业务逻辑完全不变（21 仅消费 emit 函数）

---

### T-19 [NOW] 18 emit_diagnostic_issue mock Provider + 集成测试 + 迁移报告 [Contract: 18 closure P0-2 + spec.md C-S2-C3]

| 项目 | 内容 |
|------|------|
| **类型** | Test (Integration) + Documentation |
| **工期** | 0.3d |
| **前置** | T-18 |
| **标记** | [NOW] [INTEGRATION] [CONTRACT_TEST] [DOC] |
| **产出** | `src/__mocks__/emitDiagnosticIssue.ts` + `src/hooks/__tests__/integration/diagnosticCollect.test.ts` + 更新 `docs/specs/changes/21-queue-platform/reports/c-migration-report.md`（追加 18 段）|
| **Agent** | implementer |
| **契约** | [18 closure P0-2](../../../archive/done/18-diagnostic-issues-api/closure-checklist.md) + [spec.md C-S2-C3](../specs/queue-platform/spec.md) |

**步骤**:
1. 🔴 **RED**: 写 `diagnosticCollect.test.ts`:
   - mock `emit_diagnostic_issue('error', 'api', 'Network error')` → useTaskPlatformStore.tasks 中有 diagnostic 任务（status='completed'，立即同步）
   - mock `emit_diagnostic_issue('warning', 'react', 'XSS')` → upsertDiagnosticCollect
   - mock `emit_diagnostic_issue('info', 'scanner', 'file added')` → 100 个事件全部正确 upsert
   - E2E-002: 18 触发诊断事件 → 21 队列显示 diagnostic 任务 → 实时更新
   - 与 15 problems Tab 共存测试（15 是问题 Tab，21 diagnostic module 是事件流 Tab）
2. 🟢 **GREEN**: 实现 mock Provider + 集成测试
3. 🟢 **GREEN**: 追加 18 接入迁移报告到 c-migration-report.md（5 段: Before/After/数据流/量化/共存策略）
4. 🔍 **DRIFT**: `pnpm test integration/diagnosticCollect.test`

**验收**:
- 6+ 集成测试通过
- E2E-002 mock 版本通过（18 emit → 21 队列显示 → 实时更新）
- 18 emit 函数完全不变性（mock Provider 仅模拟事件流）
- 21 TaskPlatformView 'diagnostic' module 渲染诊断事件
- 与 15 problems Tab 共存（不替代）

---

## 7. 阶段 7 — 测试 + DOC SYNC + 集成（0.5d，全部 [NOW]）

### T-20 [NOW] 集成测试套件（crossModuleIsolation + taskPlatformView.api + taskPlatformSse） [Contract: contract-tests/*]

| 项目 | 内容 |
|------|------|
| **类型** | Test (Integration) |
| **工期** | 0.2d |
| **前置** | T-05, T-06, T-08, T-15, T-18 |
| **标记** | [NOW] [INTEGRATION] [CONTRACT_TEST] |
| **产出** | `src/hooks/__tests__/integration/crossModuleIsolation.test.ts` + `taskPlatformView.api.test.ts` + `taskPlatformSse.test.ts` |
| **Agent** | implementer |
| **契约** | [contracts/contract-tests/*](../contracts/contract-tests/)（89 cases，mock-first 模式）|

**步骤**:
1. 🔴 **RED**: 写 3 个集成测试文件（实跑 [contract-tests](../contracts/contract-tests/) 89 cases）:
   - `crossModuleIsolation.test.ts`: 4 module 隔离（无串扰，INV-008 验证）
   - `taskPlatformView.api.test.ts`: 5 端点 × 4 module = 20 路径 + 1 alias + 3 跨 module 批量（27 cases）
   - `taskPlatformSse.test.ts`: 32 事件订阅 + 32 alias 桥接 + 4 module discriminator（48 cases）
2. 🟢 **GREEN**: 实现 3 个集成测试套件
3. 🔍 **DRIFT**: `pnpm test integration/*` 89 cases 通过

**验收**:
- 89 cases 全通过（与 Contract 阶段 contract-tests 一致）
- mock-first 模式（fetchMock + setupMockEventSource 全部 mock）
- 跨 module 隔离 + 32 SSE 事件 + 5 端点 × 4 module 完整覆盖

---

### T-21 [NOW] DOC SYNC #1（docs/standards/queue-integration.md 引用 + ARCHITECTURE.md 链接） [Contract: spec.md §11 + design.md §0.3]

| 项目 | 内容 |
|------|------|
| **类型** | Documentation (DOC SYNC) |
| **工期** | 0.1d |
| **前置** | T-17, T-19 |
| **标记** | [NOW] [DOC_SYNC] |
| **产出** | 5 持久化文档更新（[queue-integration.md](../../../standards/queue-integration.md) 追加链接 + [ARCHITECTURE.md](../../../ARCHITECTURE.md) 链接 + [adr.md](../../../adr.md) 引用 + 索引重建）|
| **Agent** | doc-updater（主上下文后续委派）|
| **契约** | [spec.md §11.4-§11.5](../specs/queue-platform/spec.md) + [design.md §0.3](design.md) |

**步骤**:
1. 🟢 验证 `docs/standards/queue-integration.md` 已 Contract 阶段产出（947 行）
2. 🟢 在 `docs/ARCHITECTURE.md` 添加 21-queue-platform 链接（BottomPanel Queue Tab 部分）
3. 🟢 在 `docs/adr.md` 引用 queue-integration.md（V8 治理章节）
4. 🟢 在 `docs/specs/.state-card.md` 更新 21 阶段（Plan → Implement）
5. 🟢 重建索引（`docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db`）

**验收**:
- 4 文档更新完整
- 主驾驶舱 21 阶段切换为 Plan-complete
- 索引重建无错

---

### T-22 [NOW] Closure-Define 阶段（5 P0 + 3 P1 闭环定义） [Contract: spec.md §9 验收门禁]

| 项目 | 内容 |
|------|------|
| **类型** | Documentation (Closure) |
| **工期** | 0.2d |
| **前置** | T-20, T-21 |
| **标记** | [NOW] [CLOSURE] |
| **产出** | `docs/specs/changes/21-queue-platform/closure-checklist.md` |
| **Agent** | doc-updater（主上下文后续委派）|
| **契约** | [spec.md §9 验收门禁 25/25 清单](../specs/queue-platform/spec.md) + [16 closure-checklist 范式](../../../archive/done/16-bottom-panel-queue/closure-checklist.md) |

**步骤**:
1. 🟢 写 `closure-checklist.md` 5 段:
   - §1 **5 P0 闭环定义**: 必含 17 actions 完整 / 32 SSE 事件订阅 / GenericTask 联合类型 exhaustive / 7 状态机合法 / persist v1→v2 migrate
   - §2 **3 P1 闭环定义**: 可选 INV-011 视图过滤 P95 / INV-012 批量操作粒度 / 09/18 真实联调
   - §3 **25/25 验收清单**: L1 编译门 + L2 测试门 + L3 性能门 + L4 安全门 + L5 视觉门 + BDD + INV + E2E + DELTA ONLY + 7 维度 + DRIFT
   - §4 **4 BLOCKED 声明**: 05-task-queue 后端 / 16 批次 B 4 任务 / 09 真实联调（如选 [OPTIONAL]）/ 18 真实联调（如选 [OPTIONAL]）
   - §5 **承接关系**: 21 → V2 视频转码（直接复用标准 + 多 module 基座）
2. 🟢 与 16 closure-checklist 范式对齐（[16 closure-checklist §1-§4](../../../archive/done/16-bottom-panel-queue/closure-checklist.md)）

**验收**:
- 5 段必含
- 5 P0 闭环定义非空
- 3 P1 闭环定义非空
- 4 BLOCKED 声明完整
- 25/25 验收清单对齐 spec §9

---

## 8. 阶段 8 — V1 性能压测 + 视觉验收（1.0d，全部 [OPTIONAL]）

### T-23 [OPTIONAL] SSE 端到端延迟 P95 < 500ms（32 事件 100 任务并发） [Contract: spec.md §4 I2 + INV-002 + INV-011]

| 项目 | 内容 |
|------|------|
| **类型** | Test (Performance) |
| **工期** | 0.3d |
| **前置** | T-20 |
| **标记** | [OPTIONAL] [PERF] |
| **产出** | `e2e/perf/taskPlatformLatency.spec.ts` |
| **Agent** | implementer |
| **契约** | [spec.md §6.1 L3 性能门](../specs/queue-platform/spec.md) + INV-002 + INV-011 |

**步骤**:
1. 🔴 **RED**: 写性能测试:
   - 注入 100 个并发任务进度更新（32 事件混合）
   - 测量 SSE 推送 → 组件 re-render 端到端延迟
2. 🟢 **GREEN**: 实现测量逻辑（performance.now()）
3. 🔍 **DRIFT**: 跑 5 次取 P95

**验收**:
- P95 < 500ms
- 100 任务并发无丢失
- 无内存泄漏（100 次重连后 EventSource 引用计数归零）
- [OPTIONAL]：失败不阻塞 Accept

---

### T-24 [OPTIONAL] 3 视图模式截图 + 视觉验收 [Contract: spec.md §6.4 L5 视觉门 + prototypes/queue-platform.md]

| 项目 | 内容 |
|------|------|
| **类型** | Test (Visual) |
| **工期** | 0.2d |
| **前置** | T-11, T-12 |
| **标记** | [OPTIONAL] [VISUAL] |
| **产出** | `e2e-screenshots/21-task-platform-grouped.png` + `21-task-platform-switcher.png` + `21-task-platform-mixed.png` + 4 状态截图 |
| **Agent** | implementer |
| **契约** | [spec.md §6.4 L5 视觉门](../specs/queue-platform/spec.md) + [prototypes/queue-platform.md](../prototypes/queue-platform.md) |

**步骤**:
1. 🔴 **RED**: 写视觉测试:
   - 渲染 grouped 视图 → 截图
   - 渲染 switcher 视图 → 截图
   - 渲染 mixed 视图 → 截图
   - 渲染 4 状态（默认/加载中/空数据/错误）→ 截图
2. 🟢 **GREEN**: 实现 Playwright 截图 + 视觉对比
3. 🔍 **DRIFT**: 视觉验收（与 prototypes 像素级一致 + module tag 一致性）

**验收**:
- 3 视图模式截图完整
- 4 状态截图完整
- 视觉与 prototypes 一致
- [OPTIONAL]：失败不阻塞 Accept

---

### T-25 [OPTIONAL] 跨浏览器兼容测试（Tauri WebView + Chromium） [Contract: spec.md §5.1-§5.6 + module-integration v1.2 §7]

| 项目 | 内容 |
|------|------|
| **类型** | Test (Cross-browser) |
| **工期** | 0.2d |
| **前置** | T-20, T-24 |
| **标记** | [OPTIONAL] [BROWSER] |
| **产出** | `e2e/21-task-platform-browsers.spec.ts` |
| **Agent** | implementer |
| **契约** | [spec.md §5 视觉一致性约束](../specs/queue-platform/spec.md) + [module-integration §7](../../../standards/module-integration.md) |

**步骤**:
1. 🔴 **RED**: 写跨浏览器测试:
   - Tauri WebView（默认 WebKitGTK / WebView2 / WKWebView 视平台）
   - Chromium（开发环境）
2. 🟢 **GREEN**: 实现 Playwright + Tauri 测试
3. 🔍 **DRIFT**: 跨浏览器视觉一致

**验收**:
- Tauri WebView + Chromium 一致
- [OPTIONAL]：失败不阻塞 Accept

---

### T-26 [OPTIONAL] 09/18 真实联调（如 mock 模式不足以覆盖） [Contract: 09 plan + 18 archive]

| 项目 | 内容 |
|------|------|
| **类型** | Test (Real Integration) |
| **工期** | 0.3d |
| **前置** | 09 Implement 完成后 + 18 Accept 后（09 + 18 状态确认）|
| **标记** | [OPTIONAL] [REAL_INTEGRATION] |
| **产出** | `e2e/21-task-platform-real-integration.spec.ts` |
| **Agent** | implementer |
| **契约** | [09 plan tasks §8.1.1-8](../09-model-management/tasks.md) + [18 closure-checklist P0-2](../../../archive/done/18-diagnostic-issues-api/closure-checklist.md) |

**步骤**:
1. **前置检查**: 09 Implement 完成后 + 18 Accept 后 — 否则 [OPTIONAL] 跳过
2. 🔴 **RED**: 写真实联调测试:
   - 启动 09 + 18 + 21 真实后端
   - 09 提交下载 → 21 队列显示真实进度
   - 18 emit 诊断事件 → 21 队列显示真实事件
3. 🟢 **GREEN**: 实现联调测试
4. 🔍 **DRIFT**: 字段漂移检测（走 feedback-loop）

**验收**:
- 09 + 18 真实联调通过
- 字段无漂移
- [OPTIONAL]：09/18 状态未就绪时跳过

---

## 9. 任务依赖图

```
阶段 1 (基座)                 阶段 2 (SSE)                 阶段 3 (跨 module Actions)
T-01 types ─┬─→ T-02 stateMachine ─┐                    T-08 taskPlatformStore ─┐
            ├─→ T-03 viewState ─────┤                    T-09 sortStore (v1→v2)  │
            └─→ T-04 sort/batch ────┤                    T-10 useTaskPlatformActions
                                     │                            │
T-05 useTaskPlatformSse ─────────────┤                            │
T-06 taskPlatformApi ─────────────────┤                            │
T-07 EVENT_ALIAS ─────────────────────┘                            │
                                                                      │
阶段 4 (UI 视图)              阶段 5 (09 接入)              阶段 6 (18 接入)
T-11 TaskPlatformView ──┐   T-15 upsertModelDownload ─┐  T-18 upsertDiagnosticCollect ─┐
T-12 3 视图组件 ─────────┤   T-16 09 mock Provider ───┤  T-19 18 mock Provider + 迁移 ─┤
T-13 TaskPlatformRow ────┤   T-17 09 迁移报告 ─────────┘                               │
T-14 4 状态 + 集成 ─────┘                                                            │
                                                                                      │
                                              ┌───────────────────────────────────────┘
                                              ▼
阶段 7 (测试 + DOC SYNC)                阶段 8 (V1 OPTIONAL)
T-20 集成测试套件 (89 cases) ─┐         T-23 性能 P95 < 500ms [OPTIONAL]
T-21 DOC SYNC #1 ─────────────┤         T-24 3 视图截图 [OPTIONAL]
T-22 Closure-Define ──────────┘         T-25 跨浏览器 [OPTIONAL]
                                       T-26 09/18 真实联调 [OPTIONAL]
```

---

## 10. 总工期估算

| 阶段 | 任务数 | [NOW] | [OPTIONAL] | 工期 |
|------|:-----:|:-----:|:----------:|:---:|
| 1 多模块基座 | 4 | 4 | 0 | 1.0d |
| 2 SSE 多模块 | 3 | 3 | 0 | 1.0d |
| 3 跨 module Actions | 3 | 3 | 0 | 0.5d |
| 4 UI 视图 | 4 | 4 | 0 | 1.0d |
| 5 09 接入 | 3 | 3 | 0 | 0.5d |
| 6 18 接入 | 2 | 2 | 0 | 0.5d |
| 7 测试 + DOC SYNC | 3 | 3 | 0 | 0.5d |
| 8 V1 OPTIONAL | 4 | 0 | 4 | 1.0d |
| **合计** | **26** | **22 (85%)** | **4 (15%)** | **5-7d** |

> **5-7d** ≈ 1 个工作周（按 5d/周计），或 1.5 个工作周。
> **22 [NOW] 任务** 必做（约 4-5d），**4 [OPTIONAL] 任务** 可选（约 1-2d，不阻塞 Accept）。

---

## 11. [OPTIONAL] 任务清单

| 任务 | 前置 | 不阻塞原因 | 实施时机 |
|------|------|----------|---------|
| T-23 性能 P95 < 500ms | T-20 | 性能压测 V1 阶段，V2 立项后完善 | V1 性能基线（mock 模式已可跑）|
| T-24 3 视图截图 + 视觉验收 | T-11, T-12 | 视觉验收可在 Accept 后补 | Accept 前 |
| T-25 跨浏览器兼容 | T-20, T-24 | Tauri WebView 默认即可 | Accept 前 |
| T-26 09/18 真实联调 | 09 Implement + 18 Accept | mock 模式已可完整运行 | 09/18 状态就绪后 |

> **🛑 实施纪律**: 22 [NOW] 任务全部完成后即可进入 Review + Accept 阶段；4 [OPTIONAL] 任务可在 V1 完成后补做或 V2 立项后做。

---

## 12. 任务标注速查

| 标签 | 含义 | 数量 |
|------|------|:----:|
| [NOW] | 可立即执行（mock-first 模式，不依赖 05/09/18 后端）| 22 |
| [OPTIONAL] | V1 性能/视觉/真实联调（不阻塞 Accept）| 4 |
| [TDD] | 测试驱动（🔴RED → 🟢GREEN）| 18 |
| [CONTRACT_TEST] | 契约测试（来自 contracts/contract-tests/ 89 cases）| 4 |
| [DRIFT_CHECK] | 契约 vs 代码漂移检查 | 3 |
| [INTEGRATION] | 集成测试 | 4 |
| [DOC] / [DOC_SYNC] | 文档同步 | 2 |
| [CLOSURE] | Closure-Define 阶段 | 1 |
| [PERF] | 性能测试 | 1 |
| [VISUAL] | 视觉验收 | 1 |
| [BROWSER] | 跨浏览器兼容 | 1 |
| [REAL_INTEGRATION] | 真实联调 | 1 |

---

## 13. 5 硬阻塞铁律（plan + implement 边界）

```
🛑 铁律 1: 21 不依赖 05-task-queue 后端（mock-first 模式，21 启动）
🛑 铁律 2: 16 批次 B 4 任务保持 [BLOCKED-05]（21 不解锁 16 阻塞）
🛑 铁律 3: 21 不修改 16 archive（已 commit 锁定）
🛑 铁律 4: 21 不修改 09/18 archive（已 commit 锁定）
🛑 铁律 5: 21 不修改 21 contracts/（前置阶段已锁）
```

---

## 14. 阶段检查清单

- [x] 任务粒度 0.1-0.7d 可完成（最大 0.4d，最小 0.1d）
- [x] 任务标注契约（每个 task 引用 contract 路径/章节）
- [x] 任务分类: Frontend (TypeScript/React) / Test (Integration/Performance/Visual) / Documentation (DOC SYNC/Closure)
- [x] 任务依赖 (T-01 → T-02~04 → T-05~07 → T-08~10 → T-11~14 → T-15~17 → T-18~19 → T-20~22 → [OPTIONAL] T-23~26)
- [x] 任务标注 [NOW] / [OPTIONAL] / [TDD] / [CONTRACT_TEST] / [DRIFT_CHECK] / [INTEGRATION] / [DOC] / [CLOSURE] / [PERF] / [VISUAL] / [BROWSER] / [REAL_INTEGRATION]
- [x] **🛑 5 硬阻塞铁律**（不依赖 05/09/18 后端实跑）
- [x] 总预估工期 5-7d（约 1.0-1.5 个工作周）
- [x] 依赖图清晰可见
- [x] 拆分比例合理（85% [NOW] / 15% [OPTIONAL]）
- [x] 22 任务对齐用户审批方案 A 范围下限（22-28 任务）
- [x] 4 [OPTIONAL] 任务对齐方案 A 范围上限（28 任务）
- [x] **复用 16/11/09/18 基线**（必读表格）

---

> **移交下游**: 主上下文审阅 design.md + tasks.md → 委派 implementer 启 22 [NOW] 任务（阶段 1-7）。
> **🛑 实施必须等用户审批**（planner 阶段不直接进入 implement）。
> **🛑 不依赖 05/09/18 后端实跑**（mock-first 模式 + 消费方扩展 0 修改）。
> **🛑 22 任务完成即可进入 Review + Accept**（4 [OPTIONAL] 任务可在 V1 完成后补做或 V2 立项后做）。
