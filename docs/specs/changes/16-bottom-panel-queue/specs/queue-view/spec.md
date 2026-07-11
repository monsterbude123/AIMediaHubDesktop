---
name: bottom-panel-queue-view
description: BottomPanel「队列」Tab — 任务队列可视化（替换 QueuePlaceholder 占位）
capability: queue-view
change: 16-bottom-panel-queue
status: draft
segment: L2 (业务应用 — 队列可视化)
created: 2026-07-09
---

# BottomPanel Queue View — 队列 Tab 规格

> **L2-101** | **来源 Proposal**: [`docs/specs/changes/16-bottom-panel-queue/proposal.md`](../proposal.md)
> **状态**: draft | **协调**: 11-bottom-panel-shared
> **DELTA ONLY**: 容器与 panelStore 契约来自 `10-app-shell`；任务数据模型与 API 来自 `05-task-queue`。本 spec 只写本 change 的增量行为。

---

## 0. 一句话价值主张

将 `BottomPanelContent.tsx` 的 `QueuePlaceholder` 静态表格替换为 `BottomPanelQueueView` 实时任务队列：用户可在 BottomPanel「队列」Tab 中**集中监控所有 AIGC 任务**的实时进度、对单个任务执行取消/重试/查看结果/查看日志、对批量任务执行暂停/取消/重试失败/清除已完成，并支持与 StatusBar 联动（一键展开 + 切到队列 Tab）。

---

## 1. In-Scope（本 change 必须实现）

| # | 范围项 | 关联 Proposal | 关联复用 |
|---|--------|--------------|---------|
| 1 | `BottomPanelQueueView` 组件替换 `QueuePlaceholder` | C1, C7 | 10-app-shell 容器 + `panelStore.activeBottomPanelTab` |
| 2 | 5 状态机：🔄 进行中 / ⏳ 等待中 / ✅ 已完成 / ❌ 失败 / ⏸ 已暂停 | C8 | 05-task-queue Task.state |
| 3 | 进度条 + SSE 实时推送 | C2 | 05-task-queue `GET /api/tasks/stream` |
| 4 | 单任务操作：取消 / 重试 / 查看结果 / 查看日志 | C4 | 05-task-queue `POST /api/tasks/{id}/cancel` + `POST /api/tasks/{id}/retry` + 结果/日志跳转 |
| 5 | 批量操作：暂停全部 / 取消全部 / 重试失败 / 清除已完成 | C3 | 05-task-queue 批量 API（详见 §6 复用 API） |
| 6 | 排序：默认 createdAt 倒序，可切优先级 | C5 | 05-task-queue 任务优先级字段 |
| 7 | StatusBar 联动：点「📋 任务 N」→ 展开 + 切到 queue Tab | C6 | 10-app-shell `panelStore` + `layoutStore` |
| 8 | 空数据状态：✨「队列为空」 | C7 | 视觉占位 |
| 9 | 排序方式持久化到 `localStorage` | 持久化 | 与 11 协调规范保持一致 |
| 10 | 组件测试 + 集成测试（mock 05 API） + 1 个 E2E | C1-C8 | Vitest + Playwright |

---

## 2. Out of Scope（明确排除 — Proposal §4 + 额外）

| # | 排除项 | 原因 / 处理方 |
|---|--------|---------------|
| 1 | **后端任务队列实现**（NG-1） | 完全复用 05-task-queue；本 change 不写任何 Rust 代码、不改 schema、不改 SSE |
| 2 | **任务调度逻辑**（NG-2） | 05-task-queue 负责；本 change 仅消费 |
| 3 | **任务创建/编辑**（NG-2） | 14-bottom-panel-output 负责单任务执行详情；本 Tab 只读 + 状态变更 |
| 4 | **任务依赖图**（NG-3） | 16 阶段不涉及；后续 change 评估 |
| 5 | **虚拟滚动 / react-virtuoso 集成** | 任务队列量级 ≤ 200 条（05 限制），原生表格渲染即可；如后续队列膨胀再评估 |
| 6 | **任务搜索 / 多维度过滤** | 11-bottom-panel-shared 通用规范未强制；可后续 P1 |
| 7 | **日志查看器内部实现** | 点击「查看日志」→ 跳到 12-bottom-panel-logs Tab（不内置日志渲染） |
| 8 | **结果查看器内部实现** | 点击「查看结果」→ 调 05 API 拿到 result assetId → 跳 02-asset-management Lightbox |
| 9 | **跨设备/云同步** | 纯本地桌面应用 |
| 10 | **i18n / 多语言** | 12/15 一致策略：中文硬编码，i18n v2 评估 |
| 11 | **其他 4 个 BottomPanel Tab 改造** | 12/13/14/15 由各自 change 实施 |

---

## 3. 依赖声明（🔴 关键）

### 3.1 上游依赖

| 依赖 | 状态 | 阻塞? | 备注 |
|------|------|:---:|------|
| `10-app-shell` | ✅ Accept | 否 | 容器（`BottomPanelContent`）、`panelStore`、`layoutStore`、原型图 4 |
| `11-bottom-panel-shared` | ✅ Intake 完成 | 否 | 协调 change：5 Tab 共享 UI 规范 + `TabDataSource<T>` 抽象 |
| **`05-task-queue`** | 📐 **Plan** | 🛑 **强阻塞** | 任务数据模型 + API + SSE + 状态机 **未实施完成前，本 change 只能停在 Spec/Contract/Plan 阶段** |

### 3.2 时序硬约束

```
🛑 实施时序铁律：
  05-task-queue 实施完成（Accept 通过）
    ↓
  16-bottom-panel-queue 才能进 Implement
    ↓
  Implement 期间需与 05 联调（联调测试发现接口漂移 → 走 feedback-loop 回流）
```

### 3.3 05 依赖的内容（本 change 仅消费）

| 资源 | 路径（预期） | 本 change 用法 |
|------|------------|---------------|
| 任务数据模型 | `docs/specs/changes/05-task-queue/contracts/domain-models.md`（05 实施时产出） | `Task` 类型定义 + 5 状态枚举 + 进度字段 |
| 任务 API 契约 | `docs/specs/changes/05-task-queue/contracts/api-contracts.md`（05 实施时产出） | 5 个端点（详见 §6） |
| 任务 SSE 协议 | 同上 | `GET /api/tasks/stream`（EventSource 订阅） |
| 任务数据契约测试 | 同上 | 复用 05 的 mock 数据集 |

> ⚠️ 上述资源**当前不存在**（05 在 Plan 阶段），本 spec.md 提前 1 步定义**期望的 05 接口形状**（与本 change 8 能力对齐），但实施时必须以 05 最终接口为准；若 05 接口与本 spec 假设不一致，**走 feedback-loop 回流** spec-writer 同步。

---

## 4. Invariants（本能力必须满足）

> 与 `contracts/domain-models.md` 的不变量对齐（05 出文档后 link 修正）。

- **INV-001（排序不变）**：任务列表**默认**按 `createdAt` 倒序（最新在上）。仅当用户主动切换排序方式后才改变；切换后**持久化**到 `localStorage`（key=`amh.queue.sortBy`，值=`'createdAt-desc' | 'priority-desc' | 'createdAt-asc'`）。
- **INV-002（SSE 实时性）**：后端 SSE 推送 → 前端 UI 进度条更新的端到端延迟 SHALL < 500ms（P95）。实现细节：使用 `EventSource` 原生 API（无第三方封装），onmessage 回调 → Zustand `useQueueStore.upsertTask(task)` → 组件 selector 订阅更新。
- **INV-003（取消/重试乐观更新）**：用户点击取消/重试 → UI SHALL **立即**反映乐观状态（status=pending 的「取消中」、status=pending 的「重试中」），同时调用 API；若 API 失败 → 回滚状态 + 提示 toast。
- **INV-004（空数据严格判定）**：当 `useQueueStore.tasks.length === 0` AND `useQueueStore.loading === false` AND `useQueueStore.error === null` 时，SHALL 渲染「✨ 队列为空」空状态视图。
- **INV-005（活跃 Tab 才订阅）**：仅当 `panelStore.activeBottomPanelTab === 'queue'` 时才保持 SSE 连接 + 拉取历史；切到其他 Tab → 关闭 SSE + 保留内存中的任务列表（避免反复 reconnect）。

---

## 5. BDD Scenarios（≥ 3）

### S1: activeTab='queue' → QueueView 渲染 + 拉取任务列表

```
GIVEN panelStore.activeBottomPanelTab === 'queue'
  AND useQueueStore.tasks === []
  AND useQueueStore.loading === false
WHEN  BottomPanelContent 渲染
THEN  SHALL 渲染 <BottomPanelQueueView /> 组件
AND   SHALL 立即调用 GET /api/tasks?status=running&status=pending
  (拉取活跃任务：进行中 + 等待中)
AND   SHALL 在 200ms 内建立 EventSource 连接到 GET /api/tasks/stream
AND   useQueueStore.loading SHALL 变为 true
```

### S2: SSE 推送进度更新 → UI 进度条实时更新

```
GIVEN <BottomPanelQueueView /> 已挂载
  AND EventSource 连接到 /api/tasks/stream
WHEN  后端推送事件: { type: 'task.progress', taskId: 'task-008', progress: 0.45 }
THEN  useQueueStore SHALL upsert task-008 的 progress = 0.45
AND   <TaskRow taskId='task-008' /> 的进度条 SHALL 在 500ms 内更新到 45%
AND   进度条 SHALL 使用 5 段字符或 <Progress> 组件（shadcn/ui）渲染
```

### S3: 用户点击取消 → API 调用 + 状态变更为 cancelled

```
GIVEN 任务 task-008 状态 === 'running' 进度 78%
  AND user 已确认取消意图（无确认对话框，直接乐观更新）
WHEN  user 点击 task-008 行的 [取消] 按钮
THEN  useQueueStore SHALL 立即将 task-008 状态变更为 'cancelling'（乐观）
AND   SHALL 立即调用 POST /api/tasks/task-008/cancel
AND   若 API 返回 200 → 后端推送事件将状态变更为 'cancelled'，UI 保持一致
AND   若 API 返回 4xx/5xx → 回滚 status 到 'running' + Toast 提示「取消失败: {error}」
```

### S4: 用户点击重试 → API 调用 + 状态变更为 pending

```
GIVEN 任务 task-005 状态 === 'failed'（原因: OOM）
WHEN  user 点击 task-005 行的 [重试] 按钮
THEN  SHALL 调用 POST /api/tasks/task-005/retry
AND   后端将 task-005 状态变更为 'pending'，SSE 推送
AND   UI SHALL 更新 task-005 的状态 emoji 为 ⏳ + 操作按钮变为 [取消]
AND   若 task-005 的 createdAt 更新 → 根据 INV-001 排序可能位置变化
```

### S5: StatusBar「📋 任务 N」点击 → 展开 + 切到 queue Tab

```
GIVEN layoutStore.bottomPanelOpen === false
  AND panelStore.activeBottomPanelTab === 'logs'（默认值）
  AND StatusBar 显示「📋 0 任务」（或 N 任务）
WHEN  user 点击 StatusBar 的「任务 N」按钮
THEN  layoutStore.toggleBottomPanel() SHALL 被调用 → bottomPanelOpen = true
AND   panelStore.setActiveBottomPanelTab('queue') SHALL 被调用
AND   BottomPanel SHALL 以 200ms 缓动展开（height 0→200）
AND   SHALL 立即渲染 <BottomPanelQueueView /> 并触发 S1 的拉取 + SSE 连接
```

### S6: 用户点击「暂停全部」→ 批量操作

```
GIVEN 任务列表含 N 个 status='running' 的任务
WHEN  user 点击工具栏的 [暂停全部] 按钮
THEN  SHALL 显示确认对话框: "确定暂停 N 个运行中任务？"
  (如 N=0 → 按钮 disabled)
WHEN  user 确认
THEN  SHALL 对每个 running 任务调用 POST /api/tasks/{id}/pause
  (若 05 提供批量端点 POST /api/tasks/batch/pause，则优先使用)
AND   SHALL 立即乐观更新所有目标任务 status='pausing' → SSE 推送 'paused'
AND   完成时 SHALL Toast 提示「已暂停 N 个任务」
```

### S7: 空数据状态显示

```
GIVEN panelStore.activeBottomPanelTab === 'queue'
  AND useQueueStore.tasks === []
  AND useQueueStore.loading === false
  AND useQueueStore.error === null
WHEN  <BottomPanelQueueView /> 渲染
THEN  SHALL 渲染 <EmptyState> 组件
AND   SHALL 显示居中图标 + 「✨ 队列为空」 + 副标题「提交 AIGC 任务后将自动显示」
AND   SHALL NOT 显示表头、进度条、操作按钮
```

### S8: 取消操作失败 → 回滚 + Toast（错误场景）

```
GIVEN 任务 task-008 状态 === 'running'
  AND POST /api/tasks/task-008/cancel 由于网络错误返回 500
WHEN  user 点击 [取消] 按钮
THEN  useQueueStore SHALL 立即乐观更新 status='cancelling'
AND   SHALL 调用 API
AND   收到 500 错误后 SHALL 回滚 status 到 'running'
AND   SHALL 调用 toast.error('取消失败: Internal Server Error')
AND   进度条 SHALL 继续从 78% 推进（不重置）
```

---

## 6. 复用 05 任务队列 API（消费清单）

> 端点路径以 05 实际产出为准（本 spec 假设 05 接口设计如下，若 05 实际接口差异 → feedback-loop 同步）。

| HTTP | 端点 | 用途 | 失败处理 |
|------|------|------|---------|
| `GET` | `/api/tasks?status={running\|pending\|paused\|failed\|completed\|cancelled}&limit={N}` | 拉取任务列表（按 status 过滤） | 500 → 渲染错误态「加载失败: [重试]」 |
| `POST` | `/api/tasks/{id}/cancel` | 取消任务 | 4xx/5xx → 回滚 + Toast |
| `POST` | `/api/tasks/{id}/retry` | 重试失败任务 | 4xx/5xx → 回滚 + Toast |
| `POST` | `/api/tasks/{id}/pause` | 暂停任务（可选，若 05 支持） | 同上 |
| `POST` | `/api/tasks/batch/pause`（批量，可选） | 批量暂停 | 4xx → 部分回滚 + Toast 列出失败 ID |
| `DELETE` | `/api/tasks/completed`（批量，可选） | 清除已完成 | 4xx → Toast |
| `GET` | `/api/tasks/stream`（SSE） | 实时进度推送 | EventSource 原生重连 |

### 6.1 Task 数据模型（消费侧 TS 声明 — 复用自 05）

```typescript
// 本 change 不定义此类型，从 05 导入（05 实施时产出）。
// 此处仅为说明消费形状：
type TaskStatus = 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
type TaskPriority = 'low' | 'normal' | 'high' | 'urgent';

interface Task {
  id: string;
  name: string;             // 如 "图生图 · gen_01.png → AI 增强放大"
  model: string;            // 如 "SD XL"
  status: TaskStatus;
  priority: TaskPriority;
  progress: number;         // 0~1
  createdAt: string;        // ISO 8601
  startedAt?: string;
  completedAt?: string;
  errorMessage?: string;    // failed 时填充
  resultAssetId?: string;   // completed 时填充（跳 02 Lightbox）
  queuePosition?: number;   // pending 时填充
}
```

---

## 7. E2E Scenarios（≥ 3，供 acceptance-discipline）

### E2E-001: 任务提交 → 队列显示 → 实时进度 → 完成

- **用户故事**: 作为 AIGC 创作者，我想提交一个图生图任务后在 BottomPanel 队列中看到实时进度，无需切换到主视图
- **前置条件**:
  - 应用已启动，10-app-shell 容器就位
  - 05-task-queue API + SSE 已就位
  - mock 一个图生图 Provider 接受任务并 30 秒内完成
- **步骤**:
  1. 打开应用 → 进入资产管理模块 → 选中一张图 → 触发「图生图」操作
  2. 提交任务后 → 自动展开 BottomPanel（联动 S5）+ 切到 queue Tab
  3. 观察任务行：⏳ pending → 🔄 running + 进度条 0% → 25% → 78% → 100% → ✅ completed
  4. 完成后「查看结果」按钮变为可点击
- **预期结果**:
  - 任务行 30 秒内完成
  - 进度条 5 段字符或 <Progress> 实时更新（P95 < 500ms）
  - 状态 emoji 与状态机一致
  - 完成后 resultAssetId 可用于跳 02 Lightbox
- **关联 Spec Scenario**: S1, S2
- **优先级**: P0
- **验证工具**: Playwright

### E2E-002: 失败任务重试完整流程

- **用户故事**: 作为用户，我想重试一个失败的任务，验证 retry API + UI 反馈
- **前置条件**:
  - 存在 1 个 status='failed' 的任务（模拟 OOM 错误）
- **步骤**:
  1. 展开 BottomPanel → 切到 queue Tab
  2. 找到 failed 任务行 → 看到 [重试] [查看日志] 按钮
  3. 点击 [重试] → 任务行立即变更为 ⏳ pending
  4. 等待后端处理 → 任务重新进入 running → 成功完成 ✅
- **预期结果**:
  - 任务 status 经历 failed → pending → running → completed
  - 操作按钮从 [重试][查看日志] 变为 [取消]
  - 重试后 createdAt 不更新（保持原始时间；05 接口决定）
- **关联 Spec Scenario**: S4
- **优先级**: P0
- **验证工具**: Playwright

### E2E-003: 批量暂停全部运行中任务

- **用户故事**: 作为用户，我想一键暂停所有正在运行的任务（如需紧急释放 GPU）
- **前置条件**:
  - 队列含 3 个 running 任务 + 2 个 pending 任务 + 1 个 completed 任务
- **步骤**:
  1. 展开 BottomPanel → 切到 queue Tab
  2. 点击工具栏 [暂停全部] 按钮
  3. 确认对话框「确定暂停 3 个运行中任务？」→ 点击 [确认]
  4. 观察 3 个 running 任务变为 ⏸ paused（批量乐观更新）
- **预期结果**:
  - 3 个 running 任务状态变更为 paused
  - pending 任务不受影响
  - completed 任务不受影响
  - Toast 提示「已暂停 3 个任务」
  - N=0 时 [暂停全部] 按钮 disabled
- **关联 Spec Scenario**: S6
- **优先级**: P1
- **验证工具**: Playwright

### E2E-004: StatusBar 联动 — 从折叠态一键展开

- **用户故事**: 作为用户，我看到 StatusBar 显示「📋 5 任务」想点开看，验证一键展开 + 切到 queue
- **前置条件**:
  - BottomPanel 折叠（bottomPanelOpen=false）
  - 队列含 5 个任务
  - panelStore.activeBottomPanelTab='logs'（默认值）
- **步骤**:
  1. 点击 StatusBar 的 [📋 5 任务] 按钮
  2. 观察 BottomPanel 200ms 滑入 + 切到队列 Tab
  3. 5 个任务全部显示
- **预期结果**:
  - BottomPanel 展开
  - activeBottomPanelTab === 'queue'
  - 5 个任务立即可见
  - SSE 连接建立
- **关联 Spec Scenario**: S5
- **优先级**: P0
- **验证工具**: Playwright

### E2E 覆盖矩阵

| Spec Scenario | E2E 场景 | 覆盖 |
|--------------|---------|:----:|
| S1（拉取列表） | E2E-001 步骤 1-2 | ✅ |
| S2（SSE 实时） | E2E-001 步骤 3 | ✅ |
| S3（取消） | — | ❌ 缺失（建议补 E2E-005） |
| S4（重试） | E2E-002 | ✅ |
| S5（StatusBar 联动） | E2E-004 | ✅ |
| S6（批量暂停） | E2E-003 | ✅ |
| S7（空数据） | — | ❌ 缺失（建议补 E2E-006，启动后无任务即触发） |
| S8（取消失败） | — | ❌ 缺失（建议补 E2E-007，mock API 500） |

> 缺失项可在 acceptance 阶段补 E2E-005/006/007，或评审时合并到 E2E-001/002 步骤中。

---

## 8. Test Skeleton Mapping（V5 NEW — TDD 起点）

| Requirement | Scenario | 测试类型 | 测试名 | 测试文件 |
|------------|----------|---------|--------|---------|
| 队列渲染 | S1 | unit | test_queue_view_renders_tasks_on_active_tab | `__tests__/BottomPanelQueueView.test.tsx` |
| 队列渲染 | S1 | integration | test_queue_view_calls_get_tasks_on_mount | `__tests__/integration/queueView.api.test.ts` |
| 队列渲染 | S1 | e2e | E2E-001 队列显示 | `e2e/queue.spec.ts` |
| SSE 进度 | S2 | unit | test_progress_bar_updates_on_sse_event | `__tests__/BottomPanelQueueView.test.tsx` |
| SSE 进度 | S2 | integration | test_sse_connection_opens_when_active | `__tests__/integration/queueSse.test.ts` |
| SSE 进度 | S2 | e2e | E2E-001 实时进度 | `e2e/queue.spec.ts` |
| 取消 | S3 | unit | test_cancel_button_calls_api | `__tests__/BottomPanelQueueView.test.tsx` |
| 取消 | S3 | integration | test_cancel_optimistic_update_and_rollback | `__tests__/integration/queueCancel.test.ts` |
| 取消 | S8 | unit | test_cancel_failure_rolls_back_status | `__tests__/BottomPanelQueueView.test.tsx` |
| 取消 | S3 | e2e | E2E-005 取消流程（待补） | `e2e/queue.spec.ts` |
| 重试 | S4 | unit | test_retry_button_calls_api | `__tests__/BottomPanelQueueView.test.tsx` |
| 重试 | S4 | integration | test_retry_resets_status_to_pending | `__tests__/integration/queueRetry.test.ts` |
| 重试 | S4 | e2e | E2E-002 失败重试 | `e2e/queue.spec.ts` |
| StatusBar 联动 | S5 | unit | test_statusbar_click_expands_panel_and_switches_tab | `__tests__/StatusBar.test.tsx` |
| StatusBar 联动 | S5 | integration | test_statusbar_calls_layoutstore_and_panelstore | `__tests__/integration/statusbarLink.test.ts` |
| StatusBar 联动 | S5 | e2e | E2E-004 联动展开 | `e2e/queue.spec.ts` |
| 批量暂停 | S6 | unit | test_pause_all_button_calls_api_for_running_tasks | `__tests__/BottomPanelQueueView.test.tsx` |
| 批量暂停 | S6 | integration | test_pause_all_disabled_when_no_running | `__tests__/integration/queueBatch.test.ts` |
| 批量暂停 | S6 | e2e | E2E-003 批量暂停 | `e2e/queue.spec.ts` |
| 空数据 | S7 | unit | test_empty_state_shows_when_tasks_empty | `__tests__/BottomPanelQueueView.test.tsx` |
| 空数据 | S7 | e2e | E2E-006 启动空状态（待补） | `e2e/queue.spec.ts` |
| 排序持久化 | INV-001 | unit | test_sort_preference_persists_to_localstorage | `__tests__/queueSortStore.test.ts` |
| SSE 延迟 | INV-002 | performance | test_sse_to_ui_latency_p95_under_500ms | `__tests__/perf/queueLatency.test.ts` |
| 取消乐观更新 | INV-003 | unit | test_cancel_optimistic_then_sse_confirm | `__tests__/BottomPanelQueueView.test.tsx` |
| 活跃 Tab 订阅 | INV-005 | unit | test_sse_disconnects_when_tab_not_active | `__tests__/BottomPanelQueueView.test.tsx` |

---

## 9. 原型复用与本地增量

### 9.1 复用 10-app-shell 容器原型

队列 Tab 的**默认 / 列表 / 工具栏 / 表头结构**完全沿用 `docs/specs/changes/10-app-shell/prototypes/bottom-panel.md` **图 4（队列 Tab — 任务队列列表）**。本 change 不重画容器线框。

### 9.2 本 change 增量原型

本 change 补 3 张本地增量原型（详见 `prototypes/queue-view.md`）：

1. **图 A：状态变更乐观更新** — running → cancelling → cancelled 过渡视觉
2. **图 B：空数据状态** — 「✨ 队列为空」视觉
3. **图 C：StatusBar 联动** — 点击 [📋 N 任务] 后的展开动画

### 9.3 4 状态矩阵

| 状态 | 视觉 | Spec Scenario |
|------|------|--------------|
| 默认（列表） | 表头 + N 行任务 | S1 |
| 加载 | 骨架屏（3 行灰色行） | S1 loading=true |
| 空 | ✨「队列为空」+ 副标题 | S7 |
| 错误 | 🔴「加载失败」 + [重试] 按钮 | S1 错误态 |
| 取消中 | 状态 emoji 变 ⟳ + 进度条变灰 | S3 |
| 失败 | 状态 emoji ❌ + errorMessage + [重试] 按钮 | S4 |

---

## 10. 文件产出清单（预期）

> 本 change 实施时（05 完成后）由 implementer 创建。

```
src/components/bottom-panel/queue/
├── BottomPanelQueueView.tsx       # 主组件，替换 QueuePlaceholder
├── QueueTaskRow.tsx               # 单行渲染（emoji + name + model + createdAt + progress + actions）
├── QueueToolbar.tsx               # 工具栏（排序下拉 + 批量按钮）
├── EmptyQueueState.tsx            # 空数据状态
├── QueueSkeleton.tsx              # 加载骨架
└── index.ts                       # 导出

src/stores/queueStore.ts           # 任务列表 + 排序 + 乐观更新
src/hooks/useQueueSse.ts           # EventSource 封装（SSE 订阅生命周期）
src/api-client/queue.ts            # 05 任务 API 客户端（消费侧）

src/components/layout/StatusBar.tsx  # MODIFY: 联动逻辑改为读 useQueueStore.tasks.length
src/components/layout/BottomPanelContent.tsx  # MODIFY: QueuePlaceholder → <BottomPanelQueueView />

__tests__/BottomPanelQueueView.test.tsx
__tests__/queueStore.test.ts
__tests__/queueSortStore.test.ts
__tests__/integration/queueView.api.test.ts
__tests__/integration/queueSse.test.ts
__tests__/integration/queueCancel.test.ts
__tests__/integration/queueRetry.test.ts
__tests__/integration/queueBatch.test.ts
__tests__/integration/statusbarLink.test.ts
__tests__/perf/queueLatency.test.ts
e2e/queue.spec.ts
```

---

## 11. Acceptance（验收清单）

### 11.1 功能验收

- [ ] 队列 Tab 渲染真实任务列表（替换占位组件）
- [ ] 5 状态机 emoji + 进度条 + 操作按钮均正确显示
- [ ] SSE 实时进度更新（P95 < 500ms）
- [ ] 单任务：取消 / 重试 / 查看结果（跳 02 Lightbox）/ 查看日志（跳 12 logs Tab）
- [ ] 批量：暂停全部 / 取消全部 / 重试失败 / 清除已完成（N=0 时按钮 disabled）
- [ ] 排序：默认 createdAt 倒序，可切优先级；选择持久化到 localStorage
- [ ] StatusBar 联动：点击 [📋 N 任务] → 展开 + 切到 queue
- [ ] 空数据：✨「队列为空」 + 副标题
- [ ] 错误：🔴「加载失败」 + [重试] 按钮

### 11.2 非功能验收

- [ ] 单元测试覆盖率 ≥ 80%
- [ ] E2E 测试 4 个核心场景全部通过（E2E-001/002/003/004）
- [ ] 集成测试 5 个核心流程全部通过（拉取 / SSE / 取消 / 重试 / 批量）
- [ ] Lint 0 warning + TypeScript 0 error
- [ ] 性能：P95 SSE 延迟 < 500ms（100 任务并发）
- [ ] 无内存泄漏：连续 100 次重连 → EventSource 引用计数归零

### 11.3 文档验收

- [ ] proposal.md 状态更新 + spec 路径映射已添加
- [ ] .state-card.md 阶段从 1 → 3，spec 标记 ✅
- [ ] 后续阶段（Contract / Plan）由 contract-writer / planner 接手

### 11.4 依赖门禁

- [ ] 05-task-queue 已 Accept（实施完成 + Review 通过）
- [ ] 05 任务 API + SSE 接口与本 spec §6 一致（不一致 → feedback-loop 回流）

---

## 12. 变更记录

| 日期 | 变更 | 作者 |
|------|------|------|
| 2026-07-09 | 初始 draft：8 capabilities + 5 invariants + 8 BDD scenarios + 4 E2E + 12+ test skeleton | spec-writer |

---

> **移交下游**: fullstack-contract-writer（产出 `contracts/api-contracts.md` + `contracts/domain-models.md` + contract test 骨架）。**🛑 05-task-queue 完成前不进 Implement**。
