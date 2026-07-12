# Design: 16-bottom-panel-queue

> **Change**: 16-bottom-panel-queue | **阶段**: 5 Plan | **日期**: 2026-07-12
> **能力 ID**: `queue-view`（BottomPanel「队列」Tab 完整实现）
> **协调来源**: 11-bottom-panel-shared（5 Tab 共享 UI 规范）+ 10-app-shell（容器 + panelStore + layoutStore 已 Accept）
> **关联**: [proposal.md](proposal.md) · [specs/queue-view/spec.md](specs/queue-view/spec.md) · [contracts/](contracts/) · [tasks.md](tasks.md) · [.state-card.md](.state-card.md)

---

## 0. 范围与硬阻塞铁律

> **DELTA ONLY** — 本文仅声明本 change 相对已有架构的**增量技术决策**。架构背景（panelStore / layoutStore / BottomPanel 容器 / Zustand / EventSource）请直接引用 ARCHITECTURE.md / ADR-020 / 10-app-shell 归档。

### 0.1 本 change 新增的决策维度（D1~D8）

| 维度 | 新增决策 | 上游引用（不重复） |
|------|---------|------------------|
| D1: 组件分层架构 | BottomPanelQueueView → QueueList → QueueRow + QueueToolbar + QueueFilter | 10-app-shell BottomPanelContent + prototypes/queue-view.md 图 4 |
| D2: 状态管理架构 | queueFilterStore（Zustand + persist, key=`amh-queue-filter`）+ useQueueStore | ADR-020 5 Store 拆分策略 + 11 协调规范 |
| D3: API 消费架构 | `queueApi` 封装 5+ 端点（消费 05-task-queue）| [contracts/api-contracts.md §1](contracts/api-contracts.md) + 11 TabDataSource 抽象 |
| D4: SSE 进度推送架构 | useQueueSse Hook（EventSource + 自动重连 + 状态机）| [contracts/events.md §1](contracts/events.md) + 09-model-management sse-bridge 复用 |
| D5: 任务状态机 + 操作 | 5 emoji（🔄/⏳/✅/❌/⏸）+ 6 操作 + 4 批量 + INV-003 乐观更新 | [contracts/validation-rules.md §2](contracts/validation-rules.md) 状态机矩阵 |
| D6: 状态联动架构 | StatusBar「📋 N 任务」→ 展开 + 切 queue Tab | 10-app-shell StatusBar + panelStore.setActiveBottomPanelTab + layoutStore.toggleBottomPanel |
| D7: 空数据 + 加载 + 错误态 | EmptyQueueState + QueueSkeleton + QueueErrorState | spec §9.3 4 状态矩阵 |
| D8: 测试策略 | 单元 + 集成 + 1 E2E + 1 性能（P95<500ms）| spec §8 Test Skeleton |

### 0.2 🛑 05 硬阻塞铁律（核心约束）

```
┌──────────────────────────────────────────────────────────────────┐
│ 🛑 实施时序铁律（spec §3.2 + state-card L73-76）                   │
├──────────────────────────────────────────────────────────────────┤
│ 05-task-queue 实施完成（Accept 通过）                                │
│   ↓                                                                │
│ 16-bottom-panel-queue 才能进 Implement                              │
│   ↓                                                                │
│ Implement 期间需与 05 联调（联调测试发现接口漂移 → 走 feedback-loop） │
└──────────────────────────────────────────────────────────────────┘

本 Plan 阶段产出物（design.md + tasks.md）已就绪，但**实际代码实施**分两批：
  批次 A（[NOW]）：可立即执行 — 与 05 完全解耦的 UI / 状态管理 / 单元测试
  批次 B（[BLOCKED-05]）：必须等 05 Accept 后才能执行 — 联调 / SSE 端到端 / E2E
```

### 0.3 Plan 阶段可启 vs Implement 阶段阻塞 划分

| 阶段 | 涉及 05 的内容 | 状态 |
|------|--------------|------|
| **设计决策（D1-D8）** | D3 API 消费 / D4 SSE / D7 错误态部分 | ✅ Plan 阶段可定（按 spec §6 假设）|
| **批次 A（[NOW]）** | 不依赖 05 实跑：组件、状态管理、URL 同步、persist、单元测试、contract test 骨架 | ✅ Plan 阶段可启；Implement 阶段无需 05 Accept |
| **批次 B（[BLOCKED-05]）** | SSE 联调 / 状态机端到端 / 真实 4 端点调用 / E2E / 性能 | 🚫 05 Accept 后才能启 |

> 🛑 **05 实施方风险提示**：05 当前在 Plan 阶段；其契约（路径前缀 `/api/tasks` vs `/api/v1/aigc/tasks`、SSE 事件名 camelCase vs snake_case、批量端点是否提供）实施时定。**本 change Plan 阶段不与 05 联调**，所有路径与事件名按 spec §6 + contracts §1 假设推进；联调时若漂移 → 走 feedback-loop 回流 spec-writer 同步。

### 0.4 复用上游架构（不重复定义，引用路径即可）

| 复用项 | 上游位置 | 复用方式 |
|--------|---------|---------|
| BottomPanel 容器（BottomPanelContent + BottomPanelTabBar）| [archive/done/10-app-shell/](docs/archive/done/10-app-shell/) | 替换 QueuePlaceholder 为 BottomPanelQueueView |
| `panelStore` (`activeBottomPanelTab` + `setActiveBottomPanelTab`)| [10-app-shell/contracts/domain-models.md §3.4](docs/archive/done/10-app-shell/contracts/domain-models.md) | 只读消费 + 写 setActiveBottomPanelTab |
| `layoutStore` (`bottomPanelOpen` + `toggleBottomPanel`)| [10-app-shell/contracts/domain-models.md §3.3](docs/archive/done/10-app-shell/contracts/domain-models.md) | 只读消费 + 写 toggleBottomPanel |
| `BottomPanelTab = 'queue'` 联合类型 | 10-app-shell §5 | `import` 复用（'queue' 已是成员）|
| 原型图 4（默认/列表状态）| [10-app-shell/prototypes/bottom-panel.md 图 4](docs/specs/changes/10-app-shell/prototypes/bottom-panel.md) | 完全沿用，不重画 |
| 本地增量原型（5 状态 + 乐观更新 + 空/加载/错误）| [prototypes/queue-view.md](prototypes/queue-view.md) 图 A-E | 实施时严格按图实现 |
| 5 Tab 共享 UI 规范 | [11-bottom-panel-shared state-card](docs/specs/changes/11-bottom-panel-shared/.state-card.md) §1-2 | emoji 规范 + 空状态文案 + Zustand persist key 命名 |
| 12 归档 SSE 模式 | [archive/done/12-bottom-panel-logs/contracts/events.md](docs/archive/done/12-bottom-panel-logs/contracts/events.md) | EventSource 生命周期参考 |
| 15 协调模式 | [docs/specs/changes/15-bottom-panel-problems/](docs/specs/changes/15-bottom-panel-problems/) | Zustand persist + 状态联动参考 |
| Task / TaskStatus / TaskPriority 类型 | 03-task-queue.md §3-4 + spec §6.1 | 占位声明，05 实施后 `import` 替换 |

---

## 1. 关键决策（方案对比 + 选型理由）

> 严格门禁: 每个决策必须 ≥ 2 个对比方案 + 维度对照 + 选定 + 理由 + **05 依赖标记**。

### D1: 组件分层架构 — Container + Presentational

> **05 依赖标记**: 不依赖 05 实施（仅 UI 分层）。**Plan 阶段可启**。

| 方案 | 复用度 | 5 状态机渲染 | 与 12/15 一致 | 选定 |
|------|:------:|:------------:|:-------------:|:----:|
| **A: Container (BottomPanelQueueView) + Presentational (QueueList/QueueRow) + Toolbar/Filter 拆分** | 🟢 高（80% 复用 10 + 15 模式）| 🟢 集中渲染 + 行内分发 | ✅ 与 12-logs/15-problems 同构 | ✅ |
| B: 单一大组件 (BottomPanelQueueView 包含全部逻辑) | 🔴 低（600+ 行）| 🟡 可行但难维护 | ❌ 偏离 12/15 模式 | ❌ |
| C: 用 TanStack Table headless 库 | 🟡 中（节省行渲染代码）| 🟢 灵活 | 🟡 12-logs 用 react-virtuoso 不用 Table | ❌ |

**选定**: A
**理由**:
- 与 12-bottom-panel-logs 的 `LogsView + LogList + LogRow` 拆分模式完全一致（实现期可参考归档代码）
- 与 15-bottom-panel-problems 的 `ProblemsView + ProblemsTable + ProblemRow` 拆分模式完全一致
- BottomPanel 高度有限（200px），单行渲染量级 ≤ 200 条，**无需 react-virtuoso**（spec OOS §5 明确）
- Container 负责 store 订阅 + 视图状态派生（loading/empty/error/ready），Presentational 只接收 props

**05 硬阻塞部分**: 无（纯 UI 分层，Plan 阶段可启，Implement 阶段不阻塞）。

---

### D2: 状态管理架构 — 双 Store 拆分（业务态 + 偏好态）

> **05 依赖标记**: useQueueStore 涉及 05 API；useQueueSortStore 不涉及 05。**Plan 阶段可启**（SortStore 立即可写，QueueStore 的 actions 用 mock 实现）。

| 方案 | Store 拆分粒度 | 持久化 | 与 ADR-020 对齐 | 选定 |
|------|:-------------:|:------:|:---------------:|:----:|
| **A: `useQueueStore`（业务态：tasks/loading/error/sseConnected） + `useQueueSortStore`（偏好态：sortBy，persist）**| 🟢 业务 vs 偏好分离 | ✅ SortStore 持久化到 localStorage | ✅ 5 Store 拆分 | ✅ |
| B: 合并到 panelStore | 🔴 全局污染 | 🟡 | ❌ 违反 ADR-020 | ❌ |
| C: 全部用 useState | 🟡 | ❌ | ❌ 无跨组件共享 | ❌ |
| D: 单 useQueueStore（含 sortBy + persist）| 🟡 中 | ✅ | 🟡 sortBy 任务列表混在一起，难维护 | ❌ |

**选定**: A
**理由**:
- **ADR-020「5 Store 拆分策略」**：按职责拆分避免交叉重渲染。SortStore 变更只触发工具栏重渲染，不影响任务列表 200 行
- **持久化**仅 SortStore 持久化（INV-001），QueueStore 不持久化（任务数据权威源是后端，spec 明确）
- **Zustand persist 命名** `amh-queue-filter`（**注**：实际 localStorage key 格式与 11 协调规范保持一致 — Zustand persist 默认使用 `amh-queue-filter` 字符串 key，本设计不加点号以保持简洁，与 12/15 实践一致）
- **Map 存储** `tasks: Map<id, Task>` — O(1) upsert 满足 SSE 高频推送需求（spec §4 I2 P95 < 500ms）
- **Selector 精确订阅** — 组件用 `useQueueStore(s => s.tasks.get(id))` 单任务订阅，避免列表 re-render 风暴

**05 硬阻塞部分**:
- useQueueSortStore：**Plan 阶段可启**，**Implement 立即可写**（不依赖 05）— **[NOW]**
- useQueueStore：**Plan 阶段可启**（接口已定），**Implement 阶段 actions 实现分两批**：
  - fetchTasks / upsertTask / batchUpdate：**可立即用 mock**（[NOW]）— 用 fixture 数据
  - cancelTask / retryTask / pauseTask / batchPause：**真实调用需 05 Accept** — [BLOCKED-05]

---

### D3: API 消费架构 — `queueApi` 模块 + URLSearchParams 序列化

> **05 依赖标记**: 100% 依赖 05 实施。**Plan 阶段可定接口**；**Implement 阶段真实调用需 05 Accept** — [BLOCKED-05]。

| 方案 | URL 序列化 | 错误处理 | 端点路径假设 | 选定 |
|------|:----------:|:--------:|:-----------:|:----:|
| **A: 独立 `queueApi` 模块 + URLSearchParams 多值 + ApiRequestError 统一抛错** | 🟢 `search.append('status', s)` | 🟢 统一 try/catch | `/api/tasks` (spec §6 假设) | ✅ |
| B: 复用 02-asset-management 的 `apiClient` 通用封装 | 🟢 复用度高 | 🟢 | 🟡 受 02 实现约束 | 🟡 (备选) |
| C: 内联 fetch 调用 | 🔴 重复 | 🔴 散落 | — | ❌ |

**选定**: A
**理由**:
- 单一职责：`queueApi` 专管 05 端点，不污染通用 `apiClient`
- URLSearchParams 多值序列化天然支持 `?status=running&status=pending`（spec §1.2.2）
- `validateFetchParams` 客户端预校验（validation-rules §6.1）— 减少 4xx 请求
- 端点路径**按 spec §6 假设** `/api/tasks`；若 05 实施时改用 `/api/v1/aigc/tasks` → 走 feedback-loop，**仅修改 queueApi 内部 fetch URL，不影响消费方组件**
- `BatchPauseResponse` 复用 [contracts/api-contracts.md §1.6](contracts/api-contracts.md) 类型，fallback 单任务循环已声明（spec §1.6.4）

**05 硬阻塞部分**:
- queueApi 模块骨架（TypeScript 类型 + 错误处理）：**Plan 阶段可定**，**Implement 立即可写 mock**（[NOW]）
- queueApi 真实端点调用：**需 05 Accept**（[BLOCKED-05]）
- 联调测试：**需 05 Accept**（[BLOCKED-05]）— 漂移发现走 feedback-loop

---

### D4: SSE 进度推送架构 — `useQueueSse` Hook + EventSource

> **05 依赖标记**: 100% 依赖 05 实施。**Plan 阶段可定接口**；**Implement 阶段真实 EventSource 连接需 05 Accept** — [BLOCKED-05]。

| 方案 | 自动重连 | 切 Tab 关闭 | 事件分发 | 性能 | 选定 |
|------|:--------:|:----------:|:--------:|:----:|:----:|
| **A: 原生 EventSource + cleanup 关闭 + onerror 自动重连** | 🟢 浏览器原生 3s 重试 | ✅ useEffect cleanup | 🟢 upsertTask Map | 🟢 零依赖 | ✅ |
| B: 复用 09 sse-bridge.ts CustomEvent | 🟢 统一事件总线 | 🟢 | 🟢 | 🟡 增加 1 跳 dispatch | 🟡 备选（用于跨模块） |
| C: 引入 eventsource-client npm 包 | 🟢 | 🟢 | 🟡 | 🔴 +8KB 依赖 | ❌ |
| D: WebSocket | 🟢 | 🟢 | 🟢 | ❌ 双向不必要 | ❌ |

**选定**: A
**理由**:
- **零依赖**：原生 EventSource 满足 spec §4 I2 P95 < 500ms 性能预算（12 归档 sse-bridge 模式可参考但本场景跨模块性弱）
- **INV-005 切 Tab 关闭**：通过 `useQueueSse(active: boolean)` 参数 + useEffect cleanup 保证（spec §3.3）
- **幂等性**：upsertTask 用 Map key 保证重复事件不破坏状态（[events.md §1.3](contracts/events.md)）
- **状态机重连**：onerror → setSseConnected(false)；onopen → setSseConnected(true)；EventSource 浏览器原生 3s 重试
- **断线指示器**（可选 P1）：`sseConnected=false` 时显示「🔴 实时连接断开」（spec §2.5）
- **事件名格式**：同时监听 camelCase（`task.progress`）和 snake_case（`task_progress`），**与 03 §7.2 + 16 spec §6 保持兼容**（[api-contracts §2.2](contracts/api-contracts.md)）

**05 硬阻塞部分**:
- useQueueSse Hook 接口 + 事件处理逻辑：**Plan 阶段可定**，**Implement 用 mock EventSource 立即可写**（[NOW]）
- 真实 EventSource 连接 `/api/tasks/stream`：**需 05 Accept**（[BLOCKED-05]）
- SSE 端到端性能测试 P95 < 500ms：**需 05 Accept**（[BLOCKED-05]）

---

### D5: 任务状态机 + 操作矩阵

> **05 依赖标记**: 状态机规则由 03-task-queue §3 定义；本 change 仅消费。**Plan 阶段可定**；**Implement 阶段 actions 需 05 Accept 才真实跑** — 部分 [NOW] + 部分 [BLOCKED-05]。

#### D5.1 5 状态机渲染

| 状态 | emoji | 进度条颜色 | 操作按钮（行内）| 视觉处理 |
|------|-------|----------|---------------|--------|
| `pending` | ⏳ | 灰色「排队 #N」| [取消] | 弱化 opacity-60 |
| `running` | 🔄 | 蓝色实心 | [取消] | 正常 |
| `paused` | ⏸ | 黄色 50% | [重试][取消] | 弱化 |
| `completed` | ✅ | 绿色 100% | [查看结果][查看日志] | 弱化 opacity-70 |
| `failed` | ❌ | 红色 + errorMessage | [重试][查看日志] | 加红边 border-l-2 |
| `cancelled` | 🚫 | 灰色 | 无 | 删除线 |
| `cancelling` (过渡) | ⟳ | 灰色 | [取消中…] disabled | 灰背景 |

> 状态机合法转换矩阵见 [validation-rules.md §2.1](contracts/validation-rules.md)。`canTransition()` 守卫乐观更新 + SSE 推送。

#### D5.2 单任务操作（行内按钮）

| 操作 | API 端点 | 乐观更新 | 失败处理 | 05 依赖 |
|------|---------|---------|---------|---------|
| 取消 | `POST /api/tasks/{id}/cancel` | status='cancelling' | rollbackUpdate + toast | [BLOCKED-05] |
| 重试 | `POST /api/tasks/{id}/retry` | status='pending' | toast.error | [BLOCKED-05] |
| 暂停（可选）| `POST /api/tasks/{id}/pause` | status='paused' | toast.error | [BLOCKED-05] |
| 查看结果 | 跳 02 Lightbox（用 resultAssetId）| — | toast if asset 404 | [NOW]（导航逻辑可立即写）|
| 查看日志 | 跳 12 logs Tab（用 logPath）| — | — | [NOW]（导航逻辑可立即写）|

#### D5.3 批量操作（工具栏）

| 按钮 | 启用条件 | API | 确认对话框 | 05 依赖 |
|------|---------|-----|-----------|---------|
| 暂停全部 | N=running > 0 | `POST /api/tasks/batch/pause` 或单任务循环 fallback | 「确定暂停 N 个运行中任务？」| [BLOCKED-05] |
| 取消全部 | N=active > 0 | 单任务循环 cancel | 「确定取消 N 个活跃任务？不可撤销」 | [BLOCKED-05] |
| 重试失败项 | N=failed > 0 | 单任务循环 retry | 「重试 N 个失败任务？」| [BLOCKED-05] |
| 🗑 清除已完成 | N=completed > 0 | `DELETE /api/tasks/completed` 或单任务循环 | 「清除 N 个已完成任务？」| [BLOCKED-05] |

**方案对比（批量暂停）**:

| 方案 | 调用次数 | 一致性 | 后端实现依赖 | 选定 |
|------|:--------:|:------:|:----------:|:----:|
| **A: 优先 batch 端点 → fallback 单任务循环** | 1 或 N | 🟢 优先原子性 | 🟡 依赖 05 实现 | ✅ |
| B: 仅单任务循环 | N | 🟡 部分失败需手工处理 | 🟢 不依赖 | ❌（不一致风险）|
| C: 强制 batch 端点 | 1 | 🟢 | 🔴 05 不实现则失败 | ❌（脆弱）|

**选定**: A（与 [api-contracts §1.6.4](contracts/api-contracts.md) fallback 策略一致）
**理由**: 优先原子性，05 不实现时降级不破坏功能。

**05 硬阻塞部分**: 5 状态机渲染逻辑、按钮启用规则、确认对话框均为纯 UI：**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。**实际 API 调用** = [BLOCKED-05]。

---

### D6: 状态联动架构 — StatusBar「📋 N 任务」一键展开

> **05 依赖标记**: 不依赖 05 实施（仅 UI 联动 + layoutStore + panelStore 操作）。**Plan 阶段可启**；**Implement 立即可写** — [NOW]。

| 方案 | 复用度 | 动画 | 错误处理 | 选定 |
|------|:------:|:----:|:--------:|:----:|
| **A: 复用 15-problems S3 联动模式（同步 toggleBottomPanel + setActiveBottomPanelTab）** | 🟢 100% 复用 | 🟢 200ms ease-out（10-app-shell 已实现）| 🟢 复用 layoutStore action | ✅ |
| B: 自实现复杂状态机 | 🔴 | 🟡 | 🟡 | ❌ |
| C: 用 sonner toast 通知用户去展开 | 🔴 破坏体验 | — | — | ❌ |

**选定**: A
**理由**:
- **15-bottom-panel-problems** 已建立联动模式（archive 待 Accept，proposal §C4 + spec S3），16 完全复用
- **10-app-shell** layoutStore 已实现 `toggleBottomPanel()` 200ms 缓动动画
- **panelStore** setActiveBottomPanelTab 已实现，零修改
- **联动链路**：StatusBar onClick → `layoutStore.toggleBottomPanel()` + `usePanelStore.getState().setActiveBottomPanelTab('queue')` → BottomPanel 200ms 展开 + Tab 切换 → `<BottomPanelQueueView />` 挂载 → 触发 S1 拉取 + SSE 连接
- **副作用**（spec INV-005）：active 变 true → `useQueueSse` 订阅启动；变 false → 关闭 EventSource

**05 硬阻塞部分**: 无。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

---

### D7: 空数据 + 加载 + 错误态架构 — `deriveQueueViewState` 状态派生

> **05 依赖标记**: 部分依赖（错误态需 05 真实错误响应；空/加载态不依赖）。**Plan 阶段可定**；**Implement 阶段组件立即可写**（[NOW]），**错误态联调**（[BLOCKED-05]）。

| 方案 | 状态派生方式 | 复用度 | 可测试性 | 选定 |
|------|:----------:|:------:|:--------:|:----:|
| **A: 纯函数 `deriveQueueViewState(tasksSize, loadStatus, error)` 派生 4 态**| 🟢 函数式 + 纯 | 🟢 12/15 同模式 | 🟢 单元测试简单 | ✅ |
| B: 组件内 if-else 嵌套 | 🔴 | 🔴 | 🔴 难测 | ❌ |
| C: 独立 ViewState store | 🟡 | 🟡 | 🟡 引入新 store | ❌（过度工程）|

**选定**: A
**理由**:
- **纯函数派生**：从 (tasksSize, loadStatus, error) → `{ kind: 'loading' | 'error' | 'empty' | 'ready', ... }` 1:1 映射
- **可测试性**：4 状态边界（loading/error/empty/ready）独立单测
- **INV-004 严格判定**：`tasksSize === 0 && loadStatus === 'ready' && error === null` 三条件全部满足才渲染 EmptyState
- **4 状态组件**：
  - `loading` → `<QueueSkeleton />` 3 行灰色 + 4 按钮骨架（prototype 图 D）
  - `error` → `<QueueErrorState error={msg} onRetry />` 🔴 + 重试按钮（prototype 图 E）
  - `empty` → `<EmptyQueueState />` ✨ 队列为空 + 副标题（prototype 图 B）
  - `ready` → `<QueueList tasks={sortedTasks} />` 主列表

**05 硬阻塞部分**:
- 4 状态组件渲染：**Plan 阶段可启**，**Implement 立即可写**（[NOW]）
- 错误态真实错误响应联调：[BLOCKED-05]

---

### D8: 测试策略 — 单元 + 集成 + E2E + 性能

> **05 依赖标记**: 单元 + 集成 mock 不依赖 05；E2E + 性能需 05 Accept。

| 测试类型 | 数量 | 05 依赖 | 工具 | 选定 |
|---------|:---:|:-------:|:---:|:----:|
| **单元测试（Store/Hook/Validator）** | 14 | [NOW] | Vitest | ✅ |
| **集成测试（API + SSE mock）** | 6 | [NOW]（mock fetch/EventSource）| Vitest + MSW | ✅ |
| **组件测试（React Testing Library）** | 5 | [NOW] | Vitest + @testing-library/react | ✅ |
| **E2E（Playwright）** | 1 (E2E-001) | [BLOCKED-05] | Playwright | ✅ |
| **性能（SSE P95 < 500ms）** | 1 | [BLOCKED-05] | criterion-style + manual | 🟡 (可选) |

**方案对比（E2E 工具）**:

| 工具 | React 19 兼容 | 已集成 | 选定 |
|------|:-----------:|:------:|:----:|
| **Playwright** | ✅ | ✅ (项目已有) | ✅ |
| Cypress | ✅ | ❌ | ❌ |
| 自实现 puppeteer | ✅ | ❌ | ❌ |

**选定**: Playwright
**理由**: 项目已集成（AGENTS.md §0.4 提到 e2e 目录），React 19 支持稳定，支持 Tauri WebView。

**05 硬阻塞部分**:
- 单元 + 集成 + 组件测试：**Plan 阶段可启**，**Implement 立即可写**（[NOW]）— 用 mock fetch + mock EventSource
- E2E：**需 05 Accept**（[BLOCKED-05]）
- 性能：**需 05 Accept**（[BLOCKED-05]，可降级为可选）

---

## 2. 架构图

### 2.1 端到端数据流

```
═══════════════════════════════════════════════════════════════════════
                      Backend (Rust) — 05-task-queue
═══════════════════════════════════════════════════════════════════════

  ┌────────────────────┐
  │  Task Worker       │ (05 实施)
  │  (DB UPDATE +      │ ── DB ──→ aigc_tasks
  │   broadcast::send) │ ── broadcast ──→ /api/tasks/stream
  └────────────────────┘
            │
            ▼
  ┌────────────────────────────────────────────────┐
  │  Axum Handlers (05)                              │
  │  GET    /api/tasks              (history)       │
  │  POST   /api/tasks/{id}/cancel                  │
  │  POST   /api/tasks/{id}/retry                   │
  │  POST   /api/tasks/{id}/pause   (optional)      │
  │  POST   /api/tasks/batch/pause  (optional)      │
  │  DELETE /api/tasks/completed    (optional)      │
  │  GET    /api/tasks/{id}                         │
  │  GET    /api/tasks/stream       (SSE)           │
  └────────────────────┬───────────────────────────┘
                       │ HTTP + SSE
═══════════════════════════════════════════════════════════════════
                      Frontend (React 19) — 16-bottom-panel-queue
═══════════════════════════════════════════════════════════════════

  ┌──────────────────────────────────────────────────────────────┐
  │ BottomPanelContent (10 容器, 修改 1 行)                       │
  │  └─ if panelStore.activeBottomPanelTab === 'queue'           │
  │     └─ <BottomPanelQueueView />                              │
  │        ├─ <QueueToolbar> (排序下拉 + 批量按钮)                 │
  │        │   └─ useQueueSortStore (Zustand + persist)          │
  │        ├─ <QueueFilter> (状态过滤 P1)                          │
  │        ├─ <QueueList> (主列表)                                 │
  │        │   └─ <QueueRow> (5 emoji + 进度 + 操作)               │
  │        ├─ <EmptyQueueState /> (INV-004 严格判定)              │
  │        ├─ <QueueSkeleton /> (loading)                         │
  │        └─ <QueueErrorState /> (error + 重试)                   │
  │                                                              │
  │  useQueueSse(active = panelStore.activeBottomPanelTab==='queue')│
  │    ├─ new EventSource('/api/tasks/stream')  [BLOCKED-05]     │
  │    ├─ on 'task.created'   → upsertTask(task)                 │
  │    ├─ on 'task.progress'  → upsertTask({...task, progress})  │
  │    ├─ on 'task.completed' → upsertTask(task)                 │
  │    ├─ on 'task.failed'    → upsertTask(task)                 │
  │    ├─ on 'task.status'    → upsertTask({...task, status})    │
  │    └─ onopen/onerror → setSseConnected                       │
  │                                                              │
  │  useQueueData() — queueApi 封装 (mock 实现可立即写)            │
  │    ├─ fetchTasks()        → GET /api/tasks  [BLOCKED-05]     │
  │    ├─ cancelTask()        → POST cancel     [BLOCKED-05]     │
  │    ├─ retryTask()         → POST retry      [BLOCKED-05]     │
  │    ├─ pauseTask()         → POST pause      [BLOCKED-05]     │
  │    ├─ batchPause()        → batch or loop   [BLOCKED-05]     │
  │    └─ deleteCompleted()   → DELETE          [BLOCKED-05]     │
  └────────────────────┬─────────────────────────────────────────┘
                       │
                       ▼
  ┌──────────────────────────────────────────────────────────────┐
  │  useQueueStore (Zustand, 内存态, 不持久化)                     │
  │    tasks: Map<id, Task>                                       │
  │    loadStatus: 'idle' | 'loading' | 'ready' | 'error'         │
  │    sseConnected: boolean                                      │
  │    upsertTask / optimisticUpdate / rollbackUpdate / ...       │
  └────────────────────┬─────────────────────────────────────────┘
                       │ 订阅 (selector 精确订阅)
                       ▼
  ┌──────────────────────────────────────────────────────────────┐
  │  StatusBar (10 已有, 修改联动逻辑)                              │
  │    「📋 N 任务」按钮 → onClick:                                │
  │      layoutStore.toggleBottomPanel()                          │
  │      usePanelStore.getState().setActiveBottomPanelTab('queue')│
  └──────────────────────────────────────────────────────────────┘
```

### 2.2 模块依赖图

```
                 ┌──────────────────────┐
                 │  BottomPanelQueueView│
                 │  (Container)         │
                 └──────────┬───────────┘
                            │ 消费 + 订阅
                            ▼
                 ┌──────────────────────┐
                 │  panelStore          │
                 │  layoutStore         │
                 │  (10 已有, 只读消费)  │
                 └──────────────────────┘
                            │
                            ▼
       ┌────────────────────┴────────────────────┐
       │                                          │
       ▼                                          ▼
┌────────────────────┐                  ┌──────────────────────┐
│  useQueueStore     │                  │  useQueueSortStore   │
│  (Zustand, 内存)    │                  │  (Zustand + persist)  │
│  tasks: Map        │                  │  sortBy              │
│  loadStatus        │                  │  localStorage        │
│  sseConnected      │                  │  amh-queue-filter    │
└────────┬───────────┘                  └──────────────────────┘
         │                                         │
         │ 提供 actions                             │ 提供 setSortBy
         ▼                                         ▼
   ┌────────────────┐  订阅 SSE      ┌────────────────────────┐
   │  queueApi      │  useQueueSse   │  QueueToolbar          │
   │  (05 消费方)   │  EventSource   │  (排序下拉 + 批量按钮)  │
   └────────┬───────┘  [BLOCKED-05] └────────────────────────┘
            │                               │
            ▼                               ▼
   ┌─────────────────────────────────────────────────────────┐
   │  HTTP/SSE Backend (05-task-queue)                        │
   │  [BLOCKED-05] - 05 Accept 后才联通                       │
   │  GET /api/tasks · POST cancel/retry/pause · GET /stream  │
   └─────────────────────────────────────────────────────────┘
```

---

## 3. 模块拆分

### 3.1 React 端（src/components/bottom-panel/queue/）

```
src/components/bottom-panel/queue/
├── BottomPanelQueueView.tsx     # 主容器（替换 QueuePlaceholder）
├── QueueToolbar.tsx              # 工具栏（排序下拉 + 4 批量按钮）
├── QueueFilter.tsx               # 状态过滤下拉（P1，可选）
├── QueueList.tsx                 # 列表容器
├── QueueRow.tsx                  # 单行渲染（5 emoji + 进度 + 操作）
├── EmptyQueueState.tsx           # 空数据状态
├── QueueSkeleton.tsx             # 加载骨架（3 行 + 4 按钮）
├── QueueErrorState.tsx           # 错误状态
├── QueueStatusBar.tsx            # 状态行（SSE 连接指示器 P1）
├── index.ts                      # barrel export
└── __tests__/
    ├── BottomPanelQueueView.test.tsx
    ├── QueueRow.test.tsx
    ├── QueueToolbar.test.tsx
    ├── queueStore.test.ts
    ├── queueSortStore.test.ts
    ├── useQueueSse.test.ts
    ├── integration/queueView.api.test.ts
    ├── integration/queueCancel.test.ts
    ├── integration/queueRetry.test.ts
    ├── integration/queueBatch.test.ts
    ├── integration/statusbarLink.test.ts
    └── perf/queueLatency.test.ts
```

### 3.2 Stores（src/stores/）

```
src/stores/
├── queueStore.ts                # 业务态（不持久化）[NOW 部分 / BLOCKED-05 部分]
└── queueSortStore.ts            # 偏好态（persist amh-queue-filter）[NOW]
```

### 3.3 Hooks（src/hooks/）

```
src/hooks/
└── useQueueSse.ts               # EventSource 订阅生命周期 [NOW 骨架 / BLOCKED-05 真实连接]
```

### 3.4 API Client（src/api-client/）

```
src/api-client/
└── queue.ts                     # 05 端点封装 [NOW 骨架 / BLOCKED-05 真实调用]
```

### 3.5 Validators（src/shared/validators/）

```
src/shared/validators/
├── task.ts                      # isValidTaskStatus + isValidProgress + getStatusEmoji
├── taskStateMachine.ts          # canTransition + assertTransition
├── queueView.ts                 # deriveQueueViewState
├── queueSort.ts                 # isValidQueueSort + parseQueueSort + sortTasks
├── queueBatch.ts                # countBatchable
└── queueInvariants.ts           # verifyQueueInvariants (DEV 模式)
```

### 3.6 修改点（最小侵入）

| 文件 | 改动 | 05 依赖 |
|------|------|---------|
| `src/components/layout/BottomPanelContent.tsx` | 1 行：`<QueuePlaceholder />` → `<BottomPanelQueueView />` | [NOW] |
| `src/components/layout/StatusBar.tsx` | 新增：「📋 N 任务」按钮 onClick 调 layoutStore + panelStore | [NOW] |

---

## 4. ADR 引用

> 本 change **不新增 ADR**。涉及的关键决策已与现有 ADR 对齐：

| 决策 | 引用 ADR | 复用方式 |
|------|----------|---------|
| 5 Store 拆分策略 | ADR-020 | useQueueStore（业务）+ useQueueSortStore（偏好）分离 |
| SSE 推送模式 | ADR-007 + modules/05-shared-module.md §5.1 | EventSource + 15s heartbeat + 自动重连 |
| CustomEvent 进程内事件总线 | ADR-013 | 不新增（复用 10 workbench:*）|
| API 前缀策略 | ADR-004 | `/api/tasks`（待 05 实施时定，可能改为 `/api/v1/aigc/tasks`）|
| Mock Provider 测试模式 | ADR-023 | Vitest mock fetch + mock EventSource |
| EventSource 重连 | 12-bottom-panel-logs archive | 复用 onerror → setSseConnected(false) 模式 |

---

## 5. 文档影响清单

> 经 `query-index.py --lookup` 验证，本 change 影响的文档范围：

| # | 文档 | 影响类型 | 说明 |
|---|------|---------|------|
| 1 | `docs/specs/changes/16-bottom-panel-queue/design.md` | **新增** | 本文件 |
| 2 | `docs/specs/changes/16-bottom-panel-queue/tasks.md` | **新增** | Phase 5 输出 |
| 3 | `docs/specs/changes/16-bottom-panel-queue/closure-checklist.md` | **新增** | Phase 5.6 输出 |
| 4 | `docs/contracts/schema.sql` | ❌ **无影响** | `aigc_tasks` 表由 05 实施，本 change 仅消费 |
| 5 | `docs/ARCHITECTURE.md` | ❌ **无影响** | 架构背景由 10-app-shell/03-task-queue 提供 |
| 6 | `docs/adr.md` | ❌ **无影响** | 复用现有 ADR（5 Store + SSE + CustomEvent）|
| 7 | `docs/specs/changes/10-app-shell/contracts/api-contracts.md` | ❌ **无影响** | panelStore 只读消费 |
| 8 | `docs/specs/changes/11-bottom-panel-shared/.state-card.md` | ⚠️ **轻微协调** | 11 协调 change 需落定 5 Tab UI 规范（已 Intake 阶段）|
| 9 | `docs/specs/changes/15-bottom-panel-problems/` | ⚠️ **参考复用** | StatusBar 联动模式 + Zustand persist 模式 |
| 10 | `docs/archive/done/12-bottom-panel-logs/` | ⚠️ **参考复用** | SSE + 列表 + 过滤 + Zustand persist 模式 |
| 11 | `docs/specs/changes/16-bottom-panel-queue/proposal.md` | ❌ **已存在** | 不修改 |
| 12 | `docs/specs/changes/16-bottom-panel-queue/specs/queue-view/spec.md` | ❌ **已存在** | 不修改 |
| 13 | `docs/specs/changes/16-bottom-panel-queue/contracts/*.md` | ❌ **已存在** | 不修改 |
| 14 | `docs/specs/changes/16-bottom-panel-queue/.state-card.md` | 🔵 **需更新** | Phase 5.5/5.6 由 doc-updater 同步 |
| 15 | `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` | 🔵 **自动更新** | 新增 design.md / tasks.md 后需重建索引 |

**`query-index.py --lookup` 验证结果**（关键查询）:

| 关键词 | 命中 | 冲突? | 处理 |
|--------|------|:-----:|------|
| `BottomPanelQueueView` | 0 命中（spec/proposal/prototypes）| ✅ | 新建 |
| `useQueueStore` | 0 命中 | ✅ | 新建 |
| `useQueueSortStore` | 0 命中 | ✅ | 新建 |
| `useQueueSse` | 0 命中 | ✅ | 新建 |
| `queueApi` | 0 命中 | ✅ | 新建 |
| `Task` / `TaskStatus` | 03-task-queue.md §3-4 | ❌ | 复用，05 实施后 import |
| `BottomPanelTab='queue'` | 10-app-shell §5 | ❌ | 复用 |
| `panelStore.setActiveBottomPanelTab` | 10-app-shell §3.4 | ❌ | 只读消费 |
| `amh-queue-filter` | 0 命中 | ✅ | 新增 persist key |

---

## 6. 风险登记与缓解

| 风险 ID | 描述 | 等级 | 缓解措施 | 验证方式 |
|---------|------|:----:|---------|---------|
| R-Q-1 | **05 实施时序未确定** | 🟡 MEDIUM | Plan 阶段可启，Implement 阶段分批（[NOW] / [BLOCKED-05]）| tasks.md 标签 + state-card L73-76 硬阻塞 |
| R-Q-2 | **05 端点路径漂移**（spec §6 假设 `/api/tasks`，可能改 `/api/v1/aigc/tasks`）| 🟡 MEDIUM | queueApi 内部 fetch URL 集中管理 + 联调时 feedback-loop 回流 | contract test + 联调测试 |
| R-Q-3 | **SSE 事件名格式漂移**（camelCase vs snake_case）| 🟢 LOW | 消费方兼容 2 种格式（api-contracts §2.2.3 已声明）| 单元测试 |
| R-Q-4 | **05 不实现批量端点** | 🟢 LOW | fallback 单任务循环（api-contracts §1.6.4）| 集成测试 |
| R-Q-5 | **SSE 高频推送性能**（100+ 任务并发进度）| 🟡 MEDIUM | Map O(1) upsertTask + selector 精确订阅 | 性能测试 P95 < 500ms |
| R-Q-6 | **乐观更新失败回滚遗漏** | 🟡 MEDIUM | snapshot 模式 + rollbackUpdate 显式调用 | 单元测试 + 集成测试 |
| R-Q-7 | **StatusBar 联动动画抖动** | 🟢 LOW | 复用 10-app-shell layoutStore 200ms ease-out | E2E |
| R-Q-8 | **localStorage 持久化冲突** | 🟢 LOW | Zustand persist version=1 + partialize | 单元测试 |
| R-Q-9 | **大量任务渲染性能** | 🟢 LOW | ≤ 200 条 + 原生 table 渲染（spec OOS §5）| 性能 smoke test |
| R-Q-10 | **Cancel 失败回滚 toast 不显眼** | 🟢 LOW | sonner toast.error + 行内颜色变化 | 单元测试 |

---

## 7. 阶段检查清单

- [x] 方案对比 ≥ 2 (D1~D8 共 8 个决策，每个都 ≥ 2 方案)
- [x] 选型理由（复用度/性能/复杂度/ADR 对齐）
- [x] **05 硬阻塞标记**（D2/D3/D4/D5/D7/D8 全部标注 [NOW] vs [BLOCKED-05]）
- [x] 架构图（text-based ASCII）
- [x] 模块拆分（React 端 + Stores + Hooks + API Client + Validators + 修改点）
- [x] ADR 引用（6 个 ADR 全部已存在，本 change 不新增）
- [x] 文档影响清单（query-index.py 验证，3 新增 + 3 复用参考 + 0 修改 + 1 状态卡更新）
- [x] DELTA ONLY（不复制 ARCHITECTURE/ADR/模块文档）
- [x] 风险登记（10 项，含等级 + 缓解 + 验证）
- [x] GitNexus impact 报告（BottomPanelQueueView 不存在 → 0 调用者，5 上游依赖已识别）

---

## 8. GitNexus Impact 报告

### 8.1 BottomPanelQueueView 上游影响

> **目标符号**: `BottomPanelQueueView`（**尚未在代码库中存在** — 本 change 新增）
> **方向**: upstream（**当前 0 调用者**）
> **风险等级**: **🟢 LOW**（全新组件，不影响现有代码）

### 8.2 关键上游依赖（本 change 需复用）

| 符号 | 文件 | 依赖方式 | 05 阻塞? |
|------|------|---------|---------|
| `usePanelStore` | `src/shared/stores/panelStore.ts:23` | 只读 + setActiveBottomPanelTab | ❌ [NOW] |
| `setActiveBottomPanelTab` | `src/shared/stores/panelStore.ts:36` | 写（StatusBar 联动）| ❌ [NOW] |
| `toggleBottomPanel` | `src/shared/stores/layoutStore.ts:76` | 写（StatusBar 联动）| ❌ [NOW] |
| `setBottomPanelTab` | `src/shared/stores/layoutStore.ts:77` | 备选写 | ❌ [NOW] |
| `BottomPanelTabBar` | `src/components/layout/BottomPanelTabBar.tsx:18` | 容器（10 已 Accept）| ❌ [NOW] |
| `workbenchStore` | `src/shared/stores/workbenchStore.ts` | 不依赖 | ❌ |

### 8.3 修改文件影响面

| 文件 | 修改内容 | 影响行数 | 风险 |
|------|---------|---------|------|
| `src/components/layout/BottomPanelContent.tsx` | 1 行替换（QueuePlaceholder → BottomPanelQueueView）| 1 | 🟢 LOW |
| `src/components/layout/StatusBar.tsx` | 新增「📋 N 任务」按钮 + onClick | 5-10 | 🟢 LOW |

### 8.4 新增文件影响面

| 类型 | 数量 | 路径 |
|------|:---:|------|
| 组件 | 8 | `src/components/bottom-panel/queue/` |
| Store | 2 | `src/stores/queueStore.ts` + `queueSortStore.ts` |
| Hook | 1 | `src/hooks/useQueueSse.ts` |
| API Client | 1 | `src/api-client/queue.ts` |
| Validator | 6 | `src/shared/validators/` |
| Test | 11 | `__tests__/` 子目录 |

**总计**: 29 个新文件 + 2 个修改文件 = 31 个文件。
**实施复杂度**: 🟡 MEDIUM（80% 复用 10/11/12/15 + 新增 5 状态机 + SSE + 乐观更新）。

---

## 9. 与 11-bottom-panel-shared 协调

### 9.1 复用 11 Intake 阶段约定

| 11 约定 | 16 复用方式 |
|--------|-----------|
| 5 Tab 共享 UI 规范 | emoji 规范 + 空状态文案 + Zustand persist key 命名 |
| `TabDataSource<T>` 抽象 | 16 提供 `queueDataSource: TabDataSource<Task>` 实现（供 13/14/17 复用）|
| 协调 change 不写代码 | 16 是具体实现，11 后续统一抽象 |

### 9.2 16 提供给其他 Tab 的可复用模式

| 模式 | 路径 | 13/14/17 是否可复用 |
|------|------|:------------------:|
| StatusBar 联动（toggleBottomPanel + setActiveBottomPanelTab）| StatusBar.tsx | ✅ |
| Zustand persist 模式（localStorage key 命名）| useQueueSortStore.ts | ✅ |
| useEffect cleanup 关闭 EventSource | useQueueSse.ts | ✅（如有 SSE 需求）|
| 4 状态派生（loading/empty/error/ready）| deriveQueueViewState | ✅ |

### 9.3 不在 11 协调中提前落地的内容

- 16 不引入新依赖（react-virtuoso / @tanstack/react-query 等）— 保持纯 React 19 + Zustand
- 16 不实现虚拟滚动（spec OOS §5）— 任务量级 ≤ 200 用原生 table 即可
- 16 不实现搜索 / 多维度过滤 — 11 协调规范未强制

---

## 10. 阶段切换门禁

```
Plan 阶段（当前）
  ✅ Intake → Proposal → Spec → Contract 完成
  ✅ design.md (D1-D8) + tasks.md (7 阶段 20-25 任务)
  🛑 不写代码（planner 边界）
  🛑 不修改 spec.md / proposal.md / contracts/（已 Accept/draft）
  🛑 不修改 .state-card.md（等 doc-updater 在 Phase 5.5/5.6 同步）

Implement 阶段（两批）
  批次 A [NOW]（14-17 任务，2-3h）
    - Zustand store + persist + URL 同步
    - 4 状态组件（Empty/Skeleton/Error/Ready）
    - QueueRow 5 emoji + 进度条
    - 单元 + 集成测试（mock fetch/EventSource）
    - StatusBar 联动
  批次 B [BLOCKED-05]（6-8 任务，1-2h）
    - queueApi 真实端点调用
    - useQueueSse 真实连接
    - 联调测试（漂移发现走 feedback-loop）
    - 1 E2E（E2E-001）
    - 性能测试 P95 < 500ms（可选）

Review 阶段
  - 7 维度评审（spec 11.1-11.3 全部 AC + scorecard ≥ 4.0）

Doc Sync + Commit
  - doc-updater DOC SYNC #1+#2
  - Phase 9 Archive
  - commit 决策权保留给主上下文
```

---

> **移交下游**: implementer 接收 tasks.md，分两批执行（[NOW] 立即 / [BLOCKED-05] 等 05 Accept）。
> **🛑 实施必须等 05-task-queue Accept 通过**。
