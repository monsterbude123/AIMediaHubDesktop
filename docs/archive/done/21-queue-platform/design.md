# Design: 21-queue-platform — 队列平台 + 接入标准 + 多模块支持

> **Change**: 21-queue-platform | **阶段**: 5 Plan | **日期**: 2026-07-13
> **方案**: A 完整（用户审批 2026-07-12，三大模块全做）
> **范围**: 22-28 任务 / 6-8 天
> **能力 ID**: `queue-platform-core`（多模块队列基座）+ `queue-integration-standard`（项目级标准）+ `09-model-download-integration`（接入示例）+ `18-diagnostic-collect-integration`（接入示例）
> **关联**: [proposal.md](../proposal.md) · [spec.md](../specs/queue-platform/spec.md) · [contracts/](../contracts/) · [queue-integration.md](../../../standards/queue-integration.md) · [16 design 基线](../../../archive/done/16-bottom-panel-queue/design.md) · [tasks.md](tasks.md) · [.state-card.md](../.state-card.md)
> **作者**: planner (V9) | **下一步**: 主上下文审阅 → 委派 implementer 启阶段 1-7

---

## 0. 范围与硬约束（DELTA ONLY 铁律 + 战略定位）

> **DELTA ONLY 铁律（V11 NEW）**：本文仅声明本 change 相对 16 沉淀的**增量技术决策**。16 已沉淀的「5 emoji + 4 批量按钮 + 11 actions + 7 invariants + 乐观更新 + SSE + Zustand 双 store + persist + 视图状态派生 + StatusBar 联动 + BottomPanel 5-Tab 容器」等可复用模式，在本文通过 `参见 [16 design §X]` / `复用 16 design D{X}` 引用路径，不重复定义。**禁止**将 16 design/contracts/spec/closure-checklist/11 协调规范/09 proposal/18 archive 的内容复制到本 design.md。

### 0.1 战略定位

21 是从 16-bottom-panel-queue 批次 A 全链路闭环（APPROVE 4.27/5.0，2026-07-12）提炼的**项目级标准 + 多模块基座**：

```
                  16 沉淀层（已 Accept + Archive）
                  ──────────────────────────────
                  • 5 emoji + 4 批量按钮 + 11 actions
                  • useQueueStore + useQueueSortStore（双 store）
                  • 8 SSE 事件 (camelCase + snake_case 兼容)
                  • 乐观更新 (snapshot + rollback)
                  • 5 视图状态派生 (loading/empty/error/ready × 1 module)
                  • 复用率 100% — 已 Accept
                              ↓ 战略提炼
                  21 增量层（多 module + 接入标准）
                  ──────────────────────────────
                  • GenericTask<TaskKind, TaskPayload> 联合类型（4 Kind）
                  • 17 actions（11 沿用 + 6 新增跨 module）
                  • 32 SSE 事件（4 module × 8 事件）
                  • 3 视图模式（grouped / switcher / mixed）
                  • 6 视图状态派生（per-module × 4 + 整体 × 4）
                              ↓ 接入示例
                  09 模型下载 + 18 诊断采集（验证标准）
                  ──────────────────────────────
                  • 09 upsertModelDownload + 18 upsertDiagnosticCollect
                  • 消费方扩展（不修改 09 + 18 API）
```

### 0.2 本 change 新增的决策维度（D1~D10）

| 维度 | 新增决策 | 上游引用（不重复） |
|------|---------|------------------|
| **D1**: 联合类型抽象 | GenericTask<TaskKind, TaskPayload> 判别联合（4 Kind）| 16 domain-models §1.1 Task 字段 |
| **D2**: 双 store 升级 | `useTaskPlatformStore` 17 actions（11 + 6 跨 module）| [16 design D2](docs/archive/done/16-bottom-panel-queue/design.md#d2-状态管理架构--双-store-拆分业务态--偏好态) useQueueStore |
| **D3**: SSE 命名空间 | 32 事件（task.* / model.* / asset.* / diagnostic.*）+ EVENT_ALIAS 桥接 | [16 events.md §1](docs/archive/done/16-bottom-panel-queue/contracts/events.md) 8 事件 → 32 扩展 |
| **D4**: 多模块视图路由 | TaskPlatformView 3 视图模式（grouped / switcher / mixed）| [16 design D1](docs/archive/done/16-bottom-panel-queue/design.md#d1-组件分层架构--container--presentational) BottomPanelQueueView → TaskPlatformView 升级 |
| **D5**: 持久化命名空间 | `amh-task-platform` v2（迁移 v1: `amh-queue-filter`）| [16 design D2](docs/archive/done/16-bottom-panel-queue/design.md#d2-状态管理架构--双-store-拆分业务态--偏好态) `amh-queue-filter` |
| **D6**: 6 视图状态派生 | per-module × 4 + 整体 × 4（4 状态互斥）| [16 design D7](docs/archive/done/16-bottom-panel-queue/design.md#d7-空数据--加载--错误态架构--derivequeueviewstate-状态派生) `deriveQueueViewState` 扩展 |
| **D7**: 接入标准范式 | `docs/standards/queue-integration.md` 5 段必含（仿 module-integration v1.2）| [module-integration v1.2](../../../standards/module-integration.md) §1-§9 |
| **D8**: 09 模型下载接入 | upsertModelDownload + model.* SSE 桥接 | [09 api-contracts §7.1](../09-model-management/contracts/api-contracts.md) `POST /api/v1/models/civitai/download` |
| **D9**: 18 诊断采集接入 | upsertDiagnosticCollect + diagnostic.* SSE 桥接 | [18 closure P0-2](../../../archive/done/18-diagnostic-issues-api/closure-checklist.md) `emit_diagnostic_issue` |
| **D10**: 7 状态机扩展 | 6 状态 → 7 状态（+cancelling 边界态）| [16 validation-rules §2.1](docs/archive/done/16-bottom-panel-queue/contracts/validation-rules.md) 状态机矩阵 |

### 0.3 复用上游架构（不重复定义，引用路径即可）

| 复用项 | 上游位置 | 21 复用方式 |
|--------|---------|------------|
| 5 emoji 状态视觉 | [queue-integration.md §1.1](../../../standards/queue-integration.md) | 跨 4 module 复用 100% |
| 4 批量按钮（暂停/取消/重试/清除）| [queue-integration.md §1.2](../../../standards/queue-integration.md) | 跨 4 module 复用 100%（语义按 module 解释）|
| 乐观更新 (snapshot + rollback) | [queue-integration.md §1.3](../../../standards/queue-integration.md) | 21 全 module 复用（INV-003）|
| Zustand 双 store 拆分 | [queue-integration.md §1.4](../../../standards/queue-integration.md) | `useTaskPlatformStore` + `useTaskPlatformSortStore` |
| BottomPanel 5-Tab 容器 | [10-app-shell §5](../../../archive/done/10-app-shell/) | `BottomPanelTab='queue'` 复用（11 协调已锁）|
| panelStore + layoutStore | [10-app-shell §3.4](../../../archive/done/10-app-shell/) | 只读消费 + setActiveBottomPanelTab('queue') |
| StatusBar 联动模式 | [16 spec S5](../../../archive/done/16-bottom-panel-queue/specs/queue-view/spec.md) | 「📋 N 项」按钮（21 N 跨 4 module 计数）|
| EventSource 生命周期 | [12-bottom-panel-logs archive](../../../archive/done/12-bottom-panel-logs/) | `useTaskPlatformSse` 复用 onerror → setSseConnected 模式 |
| Zustand persist 模式 | [16 design D2](../../../archive/done/16-bottom-panel-queue/design.md) | `amh-task-platform` v2（v1 来自 16 `amh-queue-filter`）|
| 4 状态组件（Empty/Skeleton/Error/Ready）| [16 design D7](../../../archive/done/16-bottom-panel-queue/design.md) | 6 状态扩展（per-module + 整体）|
| Task / TaskStatus 基础 | [16 domain-models §1.1](../../../archive/done/16-bottom-panel-queue/contracts/domain-models.md) | 6 状态 → 7 状态扩展（+cancelling）|
| 11 actions 基础 | [16 domain-models §2](../../../archive/done/16-bottom-panel-queue/contracts/domain-models.md) | 11 → 17 actions（+6 跨 module）|
| 8 SSE 事件 | [16 events.md §1](../../../archive/done/16-bottom-panel-queue/contracts/events.md) | 8 → 32 事件（× 4 module）|
| 09 c7 模型下载字段 | [09 proposal §2.1 c7](../09-model-management/proposal.md) | ModelDownloadPayload 派生 |
| 18 emit 公共 API | [18 closure-checklist P0-2](../../../archive/done/18-diagnostic-issues-api/closure-checklist.md) | DiagnosticCollectPayload 派生 |
| module-integration v1.2 范式 | [module-integration.md](../../../standards/module-integration.md) | 21 queue-integration.md 5 段必含 |

### 0.4 复用比例量化（与 spec §11.5 对齐）

| 维度 | 21 复用 16 / 11 / 09 / 18 / module-integration 比例 |
|------|--------------------------------------------------:|
| 数据模型 | 80%（GenericTask 在 16 Task 基础上扩展）|
| 状态机 | 100%（6 状态 + 1 边界态 cancelling 复用 16 矩阵）|
| SSE 事件 | 25%（16 8 事件 × 1 module → 21 8 × 4 module = 32）|
| 视图状态派生 | 67%（16 4 状态 → 21 6 状态）|
| 持久化 | 80%（useQueueSortStore → useTaskPlatformSortStore，v1→v2 迁移）|
| 接入标准 | 100%（module-integration v1.2 范式复用）|
| StatusBar 联动 | 100%（11 S3 + 15 archive 复用）|
| 批量按钮 | 100%（4 按钮完全沿用）|
| 乐观更新 | 100%（snapshot + rollback 模式）|
| 5 emoji | 100%（跨 4 module 一致）|
| **综合** | **~78%（量化复用 21 change 工作量大幅降低）**|

### 0.5 🛑 5 硬阻塞铁律（核心约束）

```
┌──────────────────────────────────────────────────────────────────┐
│ 🛑 实施时序铁律（spec §1.2 NG-1 + state-card）                     │
├──────────────────────────────────────────────────────────────────┤
│ 1. 21 不依赖 05-task-queue 后端（mock-first 模式，21 启动）          │
│ 2. 16 批次 B 4 任务保持 [BLOCKED-05]（21 不解锁 16 阻塞）            │
│ 3. 21 不修改 16 archive（已 commit 锁定）                          │
│ 4. 21 不修改 09/18 archive（已 commit 锁定）                       │
│ 5. 21 不修改 21 contracts/（前置阶段已锁）                          │
│                                                                  │
│ 21 实施分两批：                                                    │
│   批次 A [NOW]：22-25 任务 — 多 module 基座 + 09/18 接入示例        │
│   批次 B [OPTIONAL]：2-3 任务 — V1 性能压测 + 视觉验收（可选）       │
└──────────────────────────────────────────────────────────────────┘
```

### 0.6 Plan 阶段可启 vs Implement 阶段阻塞 划分

| 阶段 | 涉及 05/09/18 的内容 | 状态 |
|------|-------------------|:---:|
| **设计决策（D1~D10）** | 全部不依赖 05/09/18 后端实跑 | ✅ Plan 阶段可定 |
| **批次 A [NOW]** | mock EventSource + mock fetch + 09/18 mock Provider | ✅ Plan 阶段可启；Implement 立即可写 |
| **批次 B [OPTIONAL]** | 09/18 真实联调（如有）+ V1 性能压测 | 🟡 09/18 Accept 后才完整（mock 模式可模拟）|

> 🛑 **09/18 实施方风险提示**：09 Plan 已完成（待 Implement）；18 Accept + Archive。21 接入示例走 mock Provider 模式（09/18 各自的 `emit_*` API 走 `emit` 函数触发，21 端订阅 mock EventSource），不依赖 09/18 后端实跑。09/18 真实联调时若发现字段差异 → 走 feedback-loop 回流 spec-writer 同步。

---

## 1. 关键决策（方案对比 + 选型理由）

> **严格门禁**: 每个决策必须 ≥ 2 个对比方案 + 维度对照 + 选定 + 理由 + **16 复用标记**。

### D1: 联合类型抽象 — GenericTask<TaskKind, TaskPayload> 判别联合

> **16 复用标记**: 80% 复用 16 Task 字段（id / name / status / progress / createdAt / priority / errorMessage），20% 21 增量（moduleKind 判别 + 4 Kind 差异化 payload）。
> **05/09 依赖标记**: 不依赖 05/09 后端（仅前端类型抽象）。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

| 方案 | 类型安全 | 4 module 适配 | IDE 智能提示 | 复用 16 沉淀 | 选定 |
|------|:-------:|:------------:|:-----------:|:------------:|:----:|
| **A: TS discriminated union（`GenericTask` = 4 个 `BaseTask & { moduleKind: K; payload: P_K }`）**| 🟢 exhaustive switch 编译时检查 | 🟢 每 module 独立 payload | 🟢 IDE 自动缩窄类型 | 🟢 80% 复用 | ✅ |
| B: 单 interface + optional payload 字段 | 🔴 `payload?: any` 绕过类型 | 🟡 payload 字段混用 | 🔴 字段名冲突 | 🟡 60% 复用 | ❌ |
| C: 4 个独立 type alias（Task / ModelTask / AssetTask / DiagnosticTask）| 🟢 类型安全 | 🔴 需 4 store 拆分 | 🟢 | 🔴 失去跨 module 共享 store | ❌ |
| D: 用 Zod schema 运行时校验 | 🟢 | 🟢 | 🟡 | 🟡 | 🟡 (备选) |

**选定**: A
**理由**:
- **TS 判别联合**（discriminated union）通过 `moduleKind: TaskKind` 字面量类型 + `switch (task.moduleKind) { case 'model': ... }` 编译时强制 exhaustive 检查（INV-011 验证）
- **跨 module 共享 store**：`useTaskPlatformStore<GenericTask>` 单一 store，4 module 共享 `tasks: Map<id, GenericTask>`（避免 4 个 store 重复代码）
- **IDE 智能提示**：在 `case 'model'` 分支内，`task.payload` 自动缩窄为 `ModelDownloadPayload`，IDE 提示 `payload.modelId / size / speed / eta` 等字段（无需记忆）
- **复用 16 沉淀**：`BaseTask` 字段与 16 `Task` 80% 重叠（id / name / status / progress / createdAt / priority / errorMessage）
- **runtime 校验**：`isValidTaskKind()` + `parseGenericTask()` Zod 辅助（验证 SSE EventSource payload），但**类型层不依赖 Zod**

**05/09 硬阻塞部分**: 无（纯前端类型抽象）。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

**Ponytail 标注**：
```
ponytail: 21 不引入 Zod 依赖（保持 React 19 + Zustand 5 + shadcn/ui + EventSource 零新依赖）
触发条件: 若 V2+ 视频转码 / AI 推理接入需复杂 SSE payload 校验 → 评估是否引入 Zod
添加日期: 2026-07-13
```

---

### D2: 双 store 升级 — `useTaskPlatformStore` 17 actions（11 + 6 跨 module）

> **16 复用标记**: 11 actions 完全沿用（upsertTask / batchUpdate / optimisticUpdate / rollbackUpdate / setSseConnected / clearCompleted / removeTask / reset / fetchTasks / cancelTask / retryTask / pauseTask）。
> **05/09 依赖标记**: 11 沿用 actions 不依赖 05（mock 实现）；6 新增 actions 跨 module 适配。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

| 方案 | 11 actions 沿用 | 6 跨 module 适配 | 类型安全 | 性能 | 选定 |
|------|:---------------:|:---------------:|:-------:|:----:|:----:|
| **A: 11 沿用 + 6 新增跨 module actions（getTasksByModule / batchCancelByModule / pauseAllByModule / setModuleFilter / clearModuleTasks / exportTaskReport）**| 🟢 100% 沿用 | 🟢 6 actions 跨 module 隔离 | 🟢 GenericTask 联合类型 | 🟢 Map O(1) upsert | ✅ |
| B: 重命名为统一 `taskPlatform.*` 命名空间 | 🟡 破坏 16 向后兼容 | 🟡 | 🟢 | 🟢 | ❌ |
| C: 4 个独立 store（useTaskStore / useModelTaskStore / useAssetTaskStore / useDiagnosticTaskStore）| 🔴 重复 11 actions × 4 | 🔴 6 actions × 4 = 24 | 🟢 | 🟢 | ❌（过度工程）|
| D: 11 沿用 + 全部 module-specific actions（18+）| 🟡 | 🔴 命名空间污染 | 🟡 | 🟢 | ❌（过度设计）|

**选定**: A
**理由**:
- **11 actions 完全沿用**（不破坏 16 实施 + 16 已有测试）：`upsertTask / batchUpdate / optimisticUpdate / rollbackUpdate / setSseConnected / clearCompleted / removeTask / reset / fetchTasks / cancelTask / retryTask / pauseTask` 全部接受 `GenericTask` 联合类型
- **6 跨 module actions 精确隔离**（避免 NG-5 跨 module 批量）：
  1. `getTasksByModule(kind: TaskKind): GenericTask[]` — 视图层单 module 筛选
  2. `batchCancelByModule(kind: TaskKind)` — **单 module 内**批量取消（NG-5 限制）
  3. `pauseAllByModule(kind: TaskKind)` — **单 module 内**批量暂停
  4. `setModuleFilter(filter: { moduleKind?: TaskKind; viewMode?: ViewMode })` — 视图模式 + 模块筛选
  5. `clearModuleTasks(kind: TaskKind): number` — **单 module 内**清除，返回清除数量
  6. `exportTaskReport(kind: TaskKind, format: 'json' | 'csv'): Promise<string>` — 导出报告
- **类型安全**：`useTaskPlatformStore<GenericTask>` 单一 store + 联合类型 + exhaustive switch 编译时检查
- **性能**：`tasks: Map<string, GenericTask>` 复用 16 Map O(1) upsertTask（INV-002 P95 < 500ms 性能预算）

**05/09 硬阻塞部分**: 无（mock 实现可立即写）。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

**Ponytail 标注**：
```
ponytail: 21 不实现跨 module 批量操作（batchCancelByModule 仅单 module 内，NG-5 限制）
触发条件: 若 V2 视频转码 / AI 推理需要跨 module 批量 → 评估 NG-5 是否解除
添加日期: 2026-07-13
```

---

### D3: SSE 命名空间 — 32 事件（4 module × 8 事件）+ EVENT_ALIAS 桥接

> **16 复用标记**: 8 事件基础（task.* 8 事件）→ 32 事件扩展（4 module × 8）；camelCase + snake_case 双格式兼容模式完全复用。
> **05/09 依赖标记**: mock EventSource 覆盖 32 事件；真实 EventSource 需 09/18 后端联调（[OPTIONAL]）。

| 方案 | 命名空间 | 32 事件 | 兼容性 | 命名冲突检测 | 选定 |
|------|:-------:|:------:|:------:|:------------:|:----:|
| **A: 32 事件命名空间（task.* / model.* / asset.* / diagnostic.*）+ EVENT_ALIAS 桥接（32 snake_case → 32 camelCase 映射）**| 🟢 4 module 隔离 | 🟢 4 × 8 = 32 | 🟢 双格式监听 | 🟢 conflict_matrix | ✅ |
| B: 32 事件无命名空间（仅 camelCase 区分）| 🔴 跨 module 冲突 | 🟢 | 🟡 需后端 100% 一致 | 🔴 | ❌ |
| C: 用 12-logs sse-bridge CustomEvent 桥接 | 🟢 | 🟢 | 🟢 | 🟢 | 🟡 (备选) |
| D: 引入 eventsource-client npm 包 | 🟢 | 🟢 | 🟢 | 🟢 | ❌（NG-3 零新依赖）|

**选定**: A
**理由**:
- **4 module 命名空间隔离**（INV-008 + INV-010 强制）：`task.* / model.* / asset.* / diagnostic.*` 前缀避免跨 module 事件名冲突（如 `task.progress` vs `model.download-progress`）
- **EVENT_ALIAS 桥接**：32 snake_case 别名（`task_created / model_download_progress / asset_scan_started / diagnostic_collect_completed` 等）→ 32 camelCase 主名映射（[events.md §1.5 冲突检测矩阵](../contracts/events.md)）
- **双格式监听**：`useTaskPlatformSse` 同时监听 camelCase + snake_case，浏览器 EventSource 实际只发送一种格式（按后端实现定），通过 `EVENT_ALIAS` 双向解析（复用 16 [api-contracts §2.2.3](../../../archive/done/16-bottom-panel-queue/contracts/api-contracts.md) 兼容模式）
- **冲突检测矩阵**：events.md §1.5 列出 4 module × 8 事件共 32 个 event name + 32 个 alias + 4 module discriminator 测试用例（contract-tests/sseEvents.contract.test.ts §4 跨 module 隔离）
- **零新依赖**：原生 EventSource + EVENT_ALIAS 内部 Map 映射（[16 events.md §1.2](../../../archive/done/16-bottom-panel-queue/contracts/events.md) 模式复用）

**05/09 硬阻塞部分**:
- 32 事件 mock 订阅：`Plan 阶段可启`，`Implement 立即可写`（[NOW]，mock EventSource）
- 真实 EventSource 连接 + 联调：09/18 Accept 后真实联调（[OPTIONAL]，mock 模式已可完整运行）

**32 事件分布表**（[events.md §1](../contracts/events.md) 完整定义）：

| Module | 8 事件 | snake_case 别名 |
|--------|--------|-----------------|
| `task.*` | task.created / task.progress / task.status / task.completed / task.failed / task.cancelled / task.paused / task.batch-update | task_created / task_progress / ... |
| `model.*` | model.download-started / model.download-progress / model.download-completed / model.download-failed / model.download-paused / model.download-resumed / model.download-batch / model.verify-checksum | model_download_started / ... |
| `asset.*` | asset.scan-started / asset.scan-progress / asset.scan-completed / asset.scan-failed / asset.thumbnail-progress / asset.hash-completed / asset.batch / asset.verify | asset_scan_started / ... |
| `diagnostic.*` | diagnostic.collect-started / diagnostic.collect-progress / diagnostic.collect-completed / diagnostic.collect-failed / diagnostic.export-started / diagnostic.export-progress / diagnostic.export-completed / diagnostic.batch | diagnostic_collect_started / ... |

---

### D4: 多模块视图路由 — TaskPlatformView 3 视图模式

> **16 复用标记**: 16 BottomPanelQueueView 单视图 → 21 TaskPlatformView 3 视图模式升级（'grouped' 模式与 16 单视图完全向后兼容）。
> **05/09 依赖标记**: 不依赖 05/09 后端（仅前端视图路由）。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

| 方案 | 3 视图模式 | 视图模式切换 SSE | 视图模式持久化 | 16 向后兼容 | 选定 |
|------|:--------:|:--------------:|:------------:|:----------:|:----:|
| **A: TaskPlatformView 路由器 + 3 视图模式（grouped 默认 / switcher / mixed）+ viewMode 持久化 + 切换不触发 SSE 重连**| 🟢 3 模式 | 🟢 仅 filter 切换 | 🟢 useTaskPlatformSortStore.viewMode | 🟢 grouped 与 16 单视图一致 | ✅ |
| B: 4 个独立视图组件（GroupedView / SwitcherView / MixedView / SingleView）| 🟢 | 🟢 | 🟢 | 🟡 重复代码 | 🟡 (备选) |
| C: 1 个多模式组件（内部 if-else 分发）| 🟡 | 🟢 | 🟢 | 🟡 难测试 | ❌ |
| D: 引入 react-router 嵌套路由 | 🟢 | 🔴 触发路由变化 | 🟢 | 🔴 破坏 BottomPanel 5-Tab 容器 | ❌ |

**选定**: A
**理由**:
- **3 视图模式**（[queue-integration §1.4](../../../standards/queue-integration.md) 标准）：
  1. `grouped`（默认）：4 个分组（task / model / asset / diagnostic），各分组按 sortBy 排序 — **与 16 单视图完全向后兼容**
  2. `switcher`：顶部 module 切换器（'all' | 'task' | 'model' | 'asset' | 'diagnostic'），单 module 全任务
  3. `mixed`：全部 task 平铺，按 sortBy 排序，emoji 旁显示 module tag
- **viewMode 持久化**：`useTaskPlatformSortStore.viewMode: 'grouped' | 'switcher' | 'mixed'`，Zustand persist `amh-task-platform` v2
- **切换不触发 SSE 重连**：`useTaskPlatformSse` 仅按 `panelStore.activeBottomPanelTab === 'queue'` 订阅，viewMode 切换仅触发 `setModuleFilter` 内部 filter 状态变化（INV-005 复用）
- **路由实现**：`TaskPlatformView` 容器 + 内部 `viewMode === 'grouped' ? <GroupedView /> : viewMode === 'switcher' ? <SwitcherView /> : <MixedView />` 条件渲染（简单清晰，可测）

**05/09 硬阻塞部分**: 无（纯前端视图路由）。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

---

### D5: 持久化命名空间 — `amh-task-platform` v2（迁移 v1: `amh-queue-filter`）

> **16 复用标记**: 16 `amh-queue-filter` v1 → 21 `amh-task-platform` v2（v1 → v2 migrate 函数自动升级）。
> **05/09 依赖标记**: 不依赖 05/09（仅前端持久化）。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

| 方案 | v1→v2 迁移 | 命名空间规范 | 跨 module 隔离 | 选定 |
|------|:----------:|:------------:|:--------------:|:----:|
| **A: `amh-task-platform` v2 + migrate 函数（v1 `amh-queue-filter` 自动迁移）+ 各 module 子 key `amh-task-platform-{module}`**| 🟢 自动化 | 🟢 项目级规范 | 🟢 INV-009 | ✅ |
| B: 沿用 `amh-queue-filter` 命名 | 🟡 命名空间语义不准 | 🟡 | 🟡 | ❌ |
| C: 4 个独立 persist key（`amh-task-platform-task` / `amh-task-platform-model` / `amh-task-platform-asset` / `amh-task-platform-diagnostic`）| 🟡 4 个迁移函数 | 🟢 | 🟢 | 🟡 (备选) |
| D: 不迁移（强制用户重置）| 🔴 破坏体验 | 🟢 | 🟢 | ❌ |

**选定**: A
**理由**:
- **命名空间升级**：`amh-queue-filter`（16 v1 命名）→ `amh-task-platform`（21 v2 命名），语义从「队列过滤」升级为「任务平台」
- **migrate 函数**：Zustand persist `version: 2` + `migrate(persistedState, version)` 函数：v1 状态 → v2 状态自动升级（[validation-rules.md §4.3](../contracts/validation-rules.md) 迁移函数完整定义）
- **跨 module 隔离**：5 个 persist key：
  - `amh-task-platform` v2 — 全局偏好（viewMode / sortBy / filter / groupBy）
  - `amh-task-platform-task` / `amh-task-platform-model` / `amh-task-platform-asset` / `amh-task-platform-diagnostic` — 各 module 子偏好（预留，V2 扩展）
- **INV-009 验证**：contract-tests/apiUrls.contract.test.ts §3 验证 5 个 persist key 唯一性（grep `localStorage.setItem` 验证）
- **降级策略**：非法值 `parseTaskPlatformSort()` console.warn 降级为默认值（INV-001 复用 16）

**05/09 硬阻塞部分**: 无。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

**Ponytail 标注**：
```
ponytail: 21 migrate 函数复用 Zustand persist 内置 migrate API，不引入自定义迁移库
触发条件: 若 v2→v3 迁移涉及数据 schema 变化 → 评估 Zustand persist 是否够用
添加日期: 2026-07-13
```

---

### D6: 6 视图状态派生 — per-module × 4 + 整体 × 4

> **16 复用标记**: 16 `deriveQueueViewState` 4 状态（loading / empty / error / ready）→ 21 `deriveTaskPlatformViewState` 6 状态（per-module × 4 + 整体 × 4）。
> **05/09 依赖标记**: 不依赖 05/09（仅前端派生函数）。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

| 方案 | per-module 状态 | 整体状态 | 4 状态互斥 | 可测试性 | 选定 |
|------|:--------------:|:-------:|:---------:|:-------:|:----:|
| **A: 纯函数 `deriveTaskPlatformViewState(tasks, viewMode, module)` → 6 状态（4 module × 4 + 整体 × 4）= 4 状态互斥聚合**| 🟢 | 🟢 | 🟢 | 🟢 纯函数单测 | ✅ |
| B: 组件内 if-else 嵌套 | 🔴 | 🔴 | 🟢 | 🔴 难测 | ❌ |
| C: 独立 ViewState store | 🟡 | 🟡 | 🟢 | 🟡 | ❌（过度工程）|
| D: 6 个独立派生函数 | 🔴 重复 | 🟡 | 🟢 | 🟢 | ❌ |

**选定**: A
**理由**:
- **纯函数派生**：从 `(tasks: GenericTask[], viewMode: ViewMode, module?: TaskKind)` → `{ perModule: Record<TaskKind, ViewState>, overall: ViewState }`
- **6 状态定义**（复用 16 4 状态 + 扩展）：
  - `loading` — loadStatus='loading' 或 SSE 首次连接
  - `empty` — tasks.size === 0 && loadStatus='ready' && error=null（INV-004 严格判定）
  - `error` — error !== null
  - `ready` — tasks.size > 0 && loadStatus='ready' && error=null
- **per-module 状态**：4 module 各自独立派生（`task` / `model` / `asset` / `diagnostic`）
- **整体状态聚合函数**：`perModule[task] || perModule[model] || ... → overall`（ANY loading → overall loading / ALL empty → overall empty / ANY error → overall error / 否则 ready）
- **可测试性**：6 状态边界（4 per-module + 4 overall × 4 module 配置）独立单测，单元测试覆盖率 ≥ 90%

**05/09 硬阻塞部分**: 无。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

---

### D7: 接入标准范式 — `docs/standards/queue-integration.md` 5 段必含

> **16 复用标记**: 16 设计模式（5 emoji + 4 批量按钮 + 乐观更新 + 双 store + persist）→ 21 项目级标准。
> **05/09 依赖标记**: 不依赖 05/09（仅标准文档）。**Plan 阶段可启**（已 Contract 阶段产出 947 行）。

| 方案 | 5 段必含 | 仿 module-integration v1.2 | 09/18 接入示例 | 后续模块扩展 | 选定 |
|------|:-------:|:-------------------------:|:------------:|:----------:|:----:|
| **A: 5 段必含（核心设计模式 / 数据模型 / 状态机 / SSE 事件 / UI 组件）+ §0 阅读路径 + §6 09/18 接入示例 + §7 接入清单 + §8 禁止**| 🟢 5 段 | 🟢 仿 v1.2 | 🟢 09/18 完整示例 | 🟢 V2 视频转码可直接复用 | ✅ |
| B: 简化为 3 段（数据模型 + 状态机 + UI）| 🔴 缺失核心模式 | 🔴 | 🟡 | 🟡 | ❌ |
| C: 完整 9 段（与 module-integration v1.2 完全对齐）| 🟢 5 段必含 + 4 段可选 | 🟢 | 🟢 | 🟢 | 🟡 (备选) |
| D: 不产出标准文档（仅在 21 contracts/ 内部定义）| 🔴 跨 change 不可复用 | 🟡 | 🟡 | 🔴 | ❌ |

**选定**: A
**理由**:
- **5 段必含**（已 Contract 阶段产出，947 行）：§1 核心设计模式 / §2 数据模型 / §3 状态机 / §4 SSE 事件 / §5 UI 组件 — 5 段是接入标准最小集合
- **仿 module-integration v1.2 范式**：[module-integration.md §1-§9](../../../standards/module-integration.md) 9 段范式，21 复用其 §1 接入等级 + §7 响应式 + 紧凑 UI 条款 + §8 禁止行为
- **09/18 接入示例**：§6 包含 09 模型下载 + 18 诊断采集 Before/After 对比 + 数据流图（[queue-integration.md §6](../../../standards/queue-integration.md)）
- **后续模块扩展**：§7 后续模块接入清单（V2 视频转码 / AI 推理 / 资产扫描 / 缩略图生成）— 复用率 100%
- **§8 禁止行为**：8 条禁止（5 emoji 固定 / 4 按钮固定 / 跨 module 批量禁止 / 命名空间规范 / 持久化规范 / SSE 双格式兼容 / 状态机合法 / 视图派生互斥）

**05/09 硬阻塞部分**: 无（已 Contract 阶段完成）。

---

### D8: 09 模型下载接入 — upsertModelDownload + model.* SSE 桥接

> **16 复用标记**: 16 `upsertTask` 通用方法 → 21 `upsertModelDownload(task)` 09-specific 写入（封装 moduleKind='model' 检查）。
> **09 依赖标记**: 09 Plan 已完成，21 mock Provider 模式不依赖 09 后端实跑；09 真实联调时验证字段一致性（[OPTIONAL]）。

| 方案 | 09 接入点 | 字段映射 | SSE 桥接 | 09 API 保护 | 选定 |
|------|:-------:|:-------:|:-------:|:----------:|:----:|
| **A: 21 消费方扩展（`upsertModelDownload` 写入 `useTaskPlatformStore` + 订阅 `model.*` SSE 事件 + TaskPlatformView 'model' 视图渲染）— 不修改 09 API**| 🟢 09 emit 函数 | 🟢 ModelDownloadPayload | 🟢 | 🟢 消费方扩展 0 修改 | ✅ |
| B: 09 端添加 emit 公共 API + 21 直接订阅 | 🟡 | 🟢 | 🟢 | 🔴 修改 09 archive | ❌ |
| C: 09 自实现队列组件（独立下载对话框）| 🔴 不接入 21 | 🔴 | 🔴 | 🟡 | ❌ |
| D: 09 + 21 紧耦合（共享 store）| 🟡 | 🟢 | 🟢 | 🔴 破坏模块边界 | ❌ |

**选定**: A
**理由**:
- **消费方扩展**（D6 战略）：09 业务逻辑（扫描 / 详情 / 标签 / 依赖）完全不变，21 仅消费 09 端 emit 函数（`emit_model_download_started(progress, speed, eta)` 等）
- **09 emit 函数设计**（[09 plan tasks 8.1.1-8](../09-model-management/tasks.md) 派生）：09 `download_service.rs` 在下载过程中 emit `model.download-progress` 事件 → 21 `useTaskPlatformSse` 订阅 → `upsertModelDownload(task)` 写入 store → TaskPlatformView 渲染
- **字段映射**（[queue-integration §2.4](../../../standards/queue-integration.md) 完整定义）：
  ```typescript
  upsertModelDownload({
    id: emit.id,
    moduleKind: 'model',
    status: emit.status,
    progress: emit.progress,
    name: `下载 ${emit.modelName}`,
    payload: {
      modelId: emit.modelId,
      size: emit.size,
      downloaded: emit.downloaded,
      speed: emit.speed,
      eta: emit.eta,
      checksum: emit.checksum,
      targetPath: emit.targetPath,
    }
  })
  ```
- **09 API 保护**：09 已有 `capability='model-download'` + `INSERT aigc_tasks`（[09 tasks §8.1.1-8](../09-model-management/tasks.md)），21 不修改 09 任何 API
- **09 真实联调**（[OPTIONAL]）：09 Implement 完成后真实联调验证（mock 模式已可完整运行 21 全部功能）

**09 硬阻塞部分**:
- 21 mock 模式 + 09 mock Provider：**Plan 阶段可启**，**Implement 立即可写**（[NOW]）
- 09 真实联调：09 Implement 完成后（[OPTIONAL]）

---

### D9: 18 诊断采集接入 — upsertDiagnosticCollect + diagnostic.* SSE 桥接

> **16 复用标记**: 16 `upsertTask` 通用方法 → 21 `upsertDiagnosticCollect(task)` 18-specific 写入。
> **18 依赖标记**: 18 Accept + Archive，21 mock 模式不依赖 18 后端实跑；18 真实联调时验证字段一致性（[OPTIONAL]）。

| 方案 | 18 接入点 | 字段映射 | 同步 vs 异步 | 18 API 保护 | 选定 |
|------|:-------:|:-------:|:----------:|:----------:|:----:|
| **A: 18 `emit_diagnostic_issue` 同步触发 + 21 `upsertDiagnosticCollect` 同步写入 + TaskPlatformView 'diagnostic' 视图渲染 + 与 15 problems Tab 共存**| 🟢 18 emit 公共 API | 🟢 DiagnosticCollectPayload | 🟢 同步（不依赖 SSE）| 🟢 消费方扩展 0 修改 | ✅ |
| B: 18 端添加 emit API + 21 SSE 订阅 | 🟡 | 🟢 | 🔴 异步（不必要）| 🔴 修改 18 archive | ❌ |
| C: 18 自实现独立诊断 Tab | 🔴 不接入 21 | 🔴 | — | 🟡 | ❌ |
| D: 18 替换 15 problems Tab | 🟡 | 🟢 | 🟢 | 🔴 修改 11 协调规范 | ❌ |

**选定**: A
**理由**:
- **同步 emit**（[18 closure-checklist P0-2](../../../archive/done/18-diagnostic-issues-api/closure-checklist.md)）：18 已 Accept 的 `emit_diagnostic_issue(level, source, description, contextJson?)` 公共 API 是**同步**调用，21 不需要 SSE 桥接（直接调 `upsertDiagnosticCollect` 写入 store）
- **18 公共 API 复用**：[queue-integration §6](../../../standards/queue-integration.md) 18 接入示例完整定义
- **15 problems Tab 共存**（**关键决策**）：15-bottom-panel-problems 是**问题浏览 Tab**（已有 Accept），21 队列 Tab 的 diagnostic module 是**事件流 Tab**，两者不冲突：
  - 15 problems：聚合 / 过滤 / 跳转到具体问题（`source / level / description` 列表）
  - 21 diagnostic queue：实时显示 emit 流（带 ⏳ / 🔄 / ✅ / ❌ 状态）
- **字段映射**（[queue-integration §2.4](../../../standards/queue-integration.md)）：
  ```typescript
  upsertDiagnosticCollect({
    id: emit.id,
    moduleKind: 'diagnostic',
    status: 'completed', // 18 emit 是同步事件，立即 completed
    progress: 100,
    name: `[${emit.level}] ${emit.source}: ${emit.description.slice(0, 30)}`,
    payload: {
      issueId: emit.id,
      level: emit.level,
      source: emit.source,
      contextJson: emit.contextJson,
    }
  })
  ```
- **18 API 保护**：18 已有公共 API（emit + GET `/api/diagnostics/issues`），21 不修改 18 任何 API
- **18 真实联调**（[OPTIONAL]）：18 已 Accept，21 接入示例通过 mock 模式可完整运行

**18 硬阻塞部分**:
- 21 mock 模式 + 18 emit mock：**Plan 阶段可启**，**Implement 立即可写**（[NOW]）
- 18 真实联调：18 Accept 后（[OPTIONAL]）

**Ponytail 标注**：
```
ponytail: 18 同步 emit 不走 SSE（emit 是同步事件，立即 completed 状态）
触发条件: 若 V2 18 export-completed 改为异步 → 评估是否改为 SSE 桥接
添加日期: 2026-07-13
```

---

### D10: 7 状态机扩展 — 6 状态 → 7 状态（+cancelling 边界态）

> **16 复用标记**: 16 6 状态完全保持（向后兼容 16），21 新增 1 个 cancelling 边界态。
> **05/09 依赖标记**: 不依赖 05/09（仅前端状态机扩展）。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

| 方案 | 6 状态基线 | +1 边界态 | 跨 module 复用 | 状态机合法 | 选定 |
|------|:--------:|:--------:|:-------------:|:--------:|:----:|
| **A: 16 6 状态完全保持 + 新增 `cancelling` 边界态（pending/running → cancelling → cancelled）+ 跨 4 module 复用同一矩阵**| 🟢 100% 沿用 | 🟢 cancelling 边界态 | 🟢 跨 module 共享 | 🟢 INV-006 验证 | ✅ |
| B: 改为 8 状态（+cancelling + paused-cancelling）| 🟢 | 🟡 过度设计 | 🟢 | 🟡 | ❌（过度工程）|
| C: 6 状态保持不变（用 cancelled 直接替代 cancelling）| 🟢 | 🔴 丢失过渡态 | 🟢 | 🟡 UI 闪烁 | ❌ |
| D: 12 状态（每 module × 6 状态）| 🔴 矩阵爆炸 | 🔴 | 🔴 | 🟢 | ❌ |

**选定**: A
**理由**:
- **6 状态基线保持**（向后兼容 16 实施）：`pending / running / paused / completed / failed / cancelled` 完全沿用
- **`cancelling` 边界态**（21 新增）：处理「点击取消 → API 调用 → SSE 确认 cancelled」中间过渡，避免 UI 闪烁（用户点取消后立即显示 ⟳，API 失败时 rollback）
- **合法转换矩阵**（[validation-rules.md §2.1](../contracts/validation-rules.md) 完整定义）：
  - `pending → running / cancelled / cancelling` ✅
  - `running → paused / completed / failed / cancelled / cancelling` ✅
  - `paused → pending / running / cancelled` ✅
  - `completed / cancelled` 终态 ❌
  - `failed → pending`（retry）✅
  - `cancelling → completed / cancelled` ✅
- **跨 4 module 复用同一矩阵**：`useTaskPlatformStore` 单一 `canTransition(from, to)` 守卫函数，4 module 共享
- **INV-006 验证**：canTransition 单元测试覆盖 7 状态 × 6 转换 = 42 边界测试用例

**05/09 硬阻塞部分**: 无。**Plan 阶段可启**，**Implement 立即可写**（[NOW]）。

---

## 2. 架构图

### 2.1 端到端数据流（4 module + 32 事件 + 3 视图）

```
═══════════════════════════════════════════════════════════════════════
                      Frontend (React 19) — 21-queue-platform
═══════════════════════════════════════════════════════════════════════

  ┌──────────────────────────────────────────────────────────────┐
  │ BottomPanelContent (10 容器, 16 已 Accept)                    │
  │  └─ if panelStore.activeBottomPanelTab === 'queue'           │
  │     └─ <TaskPlatformView /> (21 升级 BottomPanelQueueView)   │
  │        ├─ <ViewModeSwitcher /> (grouped / switcher / mixed)  │
  │        ├─ <TaskPlatformToolbar /> (排序 + 4 批量按钮)         │
  │        ├─ <TaskPlatformList /> (视图模式分发)                  │
  │        │   ├─ viewMode='grouped' → <GroupedView />          │
  │        │   │   └─ 4 分组 (task / model / asset / diagnostic) │
  │        │   ├─ viewMode='switcher' → <SwitcherView />         │
  │        │   │   └─ 顶部 module 切换器 + 单 module 全任务      │
  │        │   └─ viewMode='mixed' → <MixedView />              │
  │        │       └─ 全部平铺 + module tag                       │
  │        ├─ <EmptyTaskPlatformState /> (INV-004)               │
  │        ├─ <TaskPlatformSkeleton /> (loading)                 │
  │        └─ <TaskPlatformErrorState /> (error + 重试)           │
  │                                                              │
  │  useTaskPlatformSse(active = panelStore.activeBottomPanelTab==='queue')│
  │    ├─ new EventSource('/api/task-platform/stream')           │
  │    │   [MOCK 模式：mock EventSource 32 事件]                  │
  │    ├─ on 'task.*'  (8 事件) → upsertTask(task)              │
  │    ├─ on 'model.*' (8 事件) → upsertModelDownload(task)     │
  │    ├─ on 'asset.*' (8 事件) → upsertTask(task)              │
  │    ├─ on 'diagnostic.*' (8 事件) → upsertDiagnosticCollect  │
  │    ├─ on snake_case 'task_*' 等 32 alias → EVENT_ALIAS 桥接  │
  │    └─ onopen/onerror → setSseConnected                       │
  │                                                              │
  │  useTaskPlatformData() — taskPlatformApi 封装 (mock 实现)      │
  │    ├─ fetchTasks()    → GET /api/task-platform/tasks         │
  │    ├─ cancelTask()    → POST .../{id}/cancel                │
  │    ├─ retryTask()     → POST .../{id}/retry                 │
  │    ├─ pauseTask()     → POST .../{id}/pause                 │
  │    ├─ batchCancelByModule(kind)  → POST .../batch/cancel    │
  │    ├─ pauseAllByModule(kind)     → POST .../batch/pause     │
  │    ├─ exportTaskReport(kind, fmt) → GET .../export         │
  │    └─ clearModuleTasks(kind)     → DELETE .../tasks?module=│
  │                                                              │
  │  09 接入点 (mock Provider)                                      │
  │    emit_model_download_started(progress, speed, eta)         │
  │      → useTaskPlatformSse 监听 model.download-started         │
  │      → upsertModelDownload(task)                              │
  │                                                              │
  │  18 接入点 (mock Provider)                                      │
  │    emit_diagnostic_issue(level, source, description)         │
  │      → upsertDiagnosticCollect(task) (同步)                  │
  └─────────────────────┬────────────────────────────────────────┘
                       │
                       ▼
  ┌──────────────────────────────────────────────────────────────┐
  │  useTaskPlatformStore (Zustand, 内存态, 不持久化)              │
  │    tasks: Map<id, GenericTask>                                │
  │    loadStatus: 'idle' | 'loading' | 'ready' | 'error'         │
  │    sseConnected: boolean                                      │
  │                                                              │
  │    11 沿用 actions (16):                                       │
  │    upsertTask, batchUpdate, optimisticUpdate, rollbackUpdate, │
  │    setSseConnected, clearCompleted, removeTask, reset,        │
  │    fetchTasks, cancelTask, retryTask, pauseTask               │
  │                                                              │
  │    6 跨 module actions (21 新增):                              │
  │    getTasksByModule, batchCancelByModule, pauseAllByModule,   │
  │    setModuleFilter, clearModuleTasks, exportTaskReport        │
  └─────────────────────┬────────────────────────────────────────┘
                       │ 订阅 (selector 精确订阅)
                       ▼
  ┌──────────────────────────────────────────────────────────────┐
  │  useTaskPlatformSortStore (Zustand + persist)                 │
  │    viewMode: 'grouped' | 'switcher' | 'mixed'                 │
  │    module: 'all' | 'task' | 'model' | 'asset' | 'diagnostic'  │
  │    sortBy: 'createdAt-desc' | 'createdAt-asc' | ...          │
  │    filter: { status?: TaskStatus[], moduleKind?: TaskKind }   │
  │    groupBy: 'module' | 'status' | 'none'                      │
  │    localStorage key = 'amh-task-platform' version=2           │
  │    (migrate: v1 'amh-queue-filter' → v2 'amh-task-platform')  │
  └─────────────────────┬────────────────────────────────────────┘
                       │ 派生 (useMemo)
                       ▼
  ┌──────────────────────────────────────────────────────────────┐
  │  deriveTaskPlatformViewState (纯函数)                          │
  │    6 状态 = per-module × 4 + overall × 4 (4 状态互斥)         │
  │    4 状态 = loading / empty / error / ready                   │
  └─────────────────────┬────────────────────────────────────────┘
                       │ 状态分发
                       ▼
  ┌──────────────────────────────────────────────────────────────┐
  │  StatusBar (10 已有, 16 已 Accept, 21 升级文案)                │
  │    「📋 N 项」(N = 跨 4 module 计数) → 展开 + 切 queue Tab     │
  │      layoutStore.toggleBottomPanel()                         │
  │      usePanelStore.getState().setActiveBottomPanelTab('queue')│
  └──────────────────────────────────────────────────────────────┘
```

### 2.2 模块依赖图（21 增量层 + 接入示例）

```
                 ┌──────────────────────┐
                 │  TaskPlatformView    │
                 │  (Container)         │
                 │  21 升级自 16        │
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
│  useTaskPlatform-  │                  │  useTaskPlatform-    │
│  Store             │                  │  SortStore           │
│  (Zustand, 内存)    │                  │  (Zustand + persist)  │
│  tasks: Map        │                  │  viewMode / sortBy   │
│  11 沿用 + 6 跨    │                  │  amh-task-platform   │
│  module actions    │                  │  v2 (迁移 v1)        │
└────────┬───────────┘                  └──────────────────────┘
         │                                         │
         │ 提供 actions                             │ 提供 setters
         ▼                                         ▼
   ┌────────────────┐  订阅 SSE      ┌────────────────────────┐
   │  taskPlatform- │  useTask-      │  TaskPlatformToolbar   │
   │  Api           │  PlatformSse   │  TaskPlatformList      │
   │  (5 端点 × 4   │  EventSource   │  TaskPlatformRow       │
   │  module)       │  [MOCK 32 事件] │  ViewModeSwitcher      │
   └────────┬───────┘                └────────────────────────┘
            │                               │
            ▼                               ▼
   ┌─────────────────────────────────────────────────────────┐
   │  HTTP/SSE Backend (05-task-queue + 09/18 emit)           │
   │  [MOCK 模式：mock fetch + mock EventSource 32 事件]       │
   │  [05/09/18 真实联调：09 Implement 后 + 18 Accept]        │
   └─────────────────────────────────────────────────────────┘

   接入示例（不修改 09 + 18 API）：
   ┌────────────────────┐                  ┌──────────────────────┐
   │ 09-model-management│                  │ 18-diagnostic-issues │
   │ emit_model_download│                  │ emit_diagnostic_issue│
   │   _started/progress│                  │ (level, source, desc)│
   │ (consume 21 SSE)   │                  │ (sync → 21 store)    │
   └─────────┬──────────┘                  └──────────┬───────────┘
             │                                        │
             └─────────────────┬──────────────────────┘
                               ▼
                  ┌──────────────────────┐
                  │  useTaskPlatformStore│
                  │  tasks: Map<id,      │
                  │    GenericTask>      │
                  │  (4 Kind 共存)        │
                  └──────────────────────┘
```

### 2.3 复用 16 沉淀对照表（量化）

| 16 沉淀模式 | 21 复用方式 | 复用率 | 21 增量 |
|------------|------------|:-----:|---------|
| 5 emoji 状态视觉（⏳/🔄/⏸/✅/❌/🚫/⟳）| queue-integration §1.1 标准化 | 100% | 跨 4 module 一致 |
| 4 批量按钮（暂停/取消/重试/清除）| queue-integration §1.2 标准化 | 100% | 单 module 内启用 |
| 乐观更新（snapshot + rollback）| queue-integration §1.3 标准化 | 100% | INV-003 复用 |
| Zustand 双 store 拆分 | useTaskPlatformStore + SortStore | 100% | persist v1→v2 迁移 |
| 8 SSE 事件（camelCase + snake_case）| 32 事件 × 4 module | 25% | EVENT_ALIAS 桥接 |
| 11 actions | 11 + 6 跨 module = 17 | 65% | 6 跨 module actions |
| 4 视图状态派生 | 6 状态（per-module × 4 + overall × 4）| 67% | per-module 独立派生 |
| 5 emoji + 4 批量按钮模式 | queue-integration §1 标准化 | 100% | 跨 module 复用 |
| 11 状态机合法转换矩阵 | 6 状态 → 7 状态 | 100% | +cancelling 边界态 |
| StatusBar 联动 | 「📋 N 项」+ toggleBottomPanel | 100% | N 跨 4 module 计数 |
| 4 状态组件（Empty/Skeleton/Error/Ready）| 6 状态扩展 | 80% | per-module 状态组件 |
| BottomPanel 5-Tab 容器 | BottomPanelTab='queue' | 100% | 不变（'queue' Tab 标题）|
| TabDataSource 抽象（11 协调）| taskPlatformDataSource: TabDataSource<GenericTask> | 100% | 21 提供实现 |
| **综合复用率** | | **~78%** | **22% 21 增量** |

---

## 3. 模块拆分

### 3.1 React 端（src/components/bottom-panel/task-platform/）

```
src/components/bottom-panel/task-platform/
├── TaskPlatformView.tsx              # 主容器（替换 BottomPanelQueueView）[NOW]
├── ViewModeSwitcher.tsx              # 3 视图模式切换器 [NOW]
├── TaskPlatformToolbar.tsx           # 工具栏（排序下拉 + 4 批量按钮）[NOW]
├── TaskPlatformList.tsx              # 列表容器（3 视图模式分发）[NOW]
├── GroupedView.tsx                   # grouped 视图（4 分组）[NOW]
├── SwitcherView.tsx                  # switcher 视图（顶部 module 切换器）[NOW]
├── MixedView.tsx                     # mixed 视图（平铺 + module tag）[NOW]
├── TaskPlatformRow.tsx               # 单行渲染（5 emoji + 进度 + 操作 + module tag）[NOW]
├── ModuleTag.tsx                     # module 标签（task:ListTodo / model:Boxes / ...）[NOW]
├── EmptyTaskPlatformState.tsx        # 空数据状态 [NOW]
├── TaskPlatformSkeleton.tsx          # 加载骨架 [NOW]
├── TaskPlatformErrorState.tsx        # 错误状态 [NOW]
├── BatchConfirmDialog.tsx            # 批量操作确认对话框 [NOW]
├── index.ts                          # barrel export
└── __tests__/
    ├── TaskPlatformView.test.tsx
    ├── GroupedView.test.tsx
    ├── SwitcherView.test.tsx
    ├── MixedView.test.tsx
    ├── TaskPlatformRow.test.tsx
    ├── ViewModeSwitcher.test.tsx
    ├── taskPlatformStore.test.ts
    ├── taskPlatformSortStore.test.ts
    ├── deriveTaskPlatformViewState.test.ts
    ├── useTaskPlatformSse.test.ts
    ├── integration/
    │   ├── taskPlatformView.api.test.ts
    │   ├── taskPlatformSse.test.ts
    │   ├── crossModuleIsolation.test.ts
    │   ├── modelDownload.test.ts
    │   └── diagnosticCollect.test.ts
    └── perf/
        └── taskPlatformLatency.test.ts [OPTIONAL]
```

### 3.2 Stores（src/stores/）

```
src/stores/
├── taskPlatformStore.ts              # 业务态：tasks: Map<id, GenericTask> + 17 actions [NOW]
└── taskPlatformSortStore.ts          # 偏好态：viewMode/sortBy/filter/groupBy + persist v2 [NOW]
```

### 3.3 Hooks（src/hooks/）

```
src/hooks/
├── useTaskPlatformSse.ts             # EventSource 32 事件订阅生命周期 [NOW]
├── useTaskPlatformData.ts            # taskPlatformApi 封装（mock 实现可立即写）[NOW]
├── useTaskPlatformActions.ts         # 乐观更新 + 失败回滚 [NOW]
└── useTaskPlatformViewState.ts       # 6 视图状态派生 [NOW]
```

### 3.4 API Client（src/api-client/）

```
src/api-client/
└── taskPlatform.ts                   # 5 端点 × 4 module + 3 跨 module 批量 [NOW]
```

### 3.5 Validators（src/shared/queue/）

```
src/shared/queue/
├── types.ts                          # TaskKind / BaseTask / GenericTask 联合类型 [NOW]
├── taskStateMachine.ts               # 7 状态机 + canTransition 守卫 [NOW]
├── statusEmoji.ts                    # 7 状态 emoji 映射 [NOW]
├── taskPlatformView.ts               # deriveTaskPlatformViewState 6 状态 [NOW]
├── taskPlatformSort.ts               # isValidTaskPlatformSort + parseTaskPlatformSort [NOW]
├── taskPlatformBatch.ts              # countBatchableByModule [NOW]
├── taskPlatformInvariants.ts         # verifyTaskPlatformInvariants (DEV 模式) [NOW]
└── eventAliases.ts                   # EVENT_ALIAS 32 snake_case → 32 camelCase [NOW]
```

### 3.6 接入示例模块（09 + 18）

```
src/stores/taskPlatformStore.ts (扩展) [NOW]
├── upsertModelDownload(task)         # 09 模型下载写入 (modelKind='model' 检查)
├── upsertDiagnosticCollect(task)     # 18 诊断采集写入 (modelKind='diagnostic' 检查)
└── (其他 actions 跨 module 通用)

src/hooks/                            # 接入示例 [NOW]
├── useModelDownloadQueue.ts          # 09 接入：emit_model_download → upsertModelDownload
└── useDiagnosticCollectQueue.ts      # 18 接入：emit_diagnostic_issue → upsertDiagnosticCollect
```

### 3.7 修改点（最小侵入）

| 文件 | 改动 | 阻塞? |
|------|------|:----:|
| `src/components/layout/BottomPanelContent.tsx` | 1 行：`<BottomPanelQueueView />` → `<TaskPlatformView />` | [NOW] |
| `src/components/layout/StatusBar.tsx` | 修改文案：16「📋 3 任务」→ 21「📋 N 项」+ N 跨 4 module 计数 | [NOW] |
| `src/stores/queueStore.ts` | 不修改（保持 16 实施，21 新建独立 store）| [NOW] |
| `src/stores/queueSortStore.ts` | 不修改（21 新建独立 sortStore，v1→v2 migrate）| [NOW] |
| `src/components/bottom-panel/queue/BottomPanelQueueView.tsx` | 不修改（保持 16 实施，21 新建独立 TaskPlatformView）| [NOW] |

---

## 4. ADR 引用

> 本 change **不新增 ADR**。涉及的关键决策已与现有 ADR 对齐：

| 决策 | 引用 ADR | 复用方式 |
|------|----------|---------|
| 5 Store 拆分策略 | ADR-020 | useTaskPlatformStore（业务）+ useTaskPlatformSortStore（偏好）分离 |
| SSE 推送模式 | ADR-007 + modules/05-shared-module.md §5.1 | EventSource + 32 事件 + 自动重连 |
| CustomEvent 进程内事件总线 | ADR-013 | 不新增（复用 10 workbench:*）|
| API 前缀策略 | ADR-004 | `/api/task-platform/*`（21 路径，待 05/09/18 实施时定）|
| Mock Provider 测试模式 | ADR-023 | Vitest mock fetch + mock EventSource 32 事件 |
| EventSource 重连 | 12-bottom-panel-logs archive | 复用 onerror → setSseConnected(false) 模式 |
| 判别联合类型 | ADR-024 | GenericTask<TaskKind, TaskPayload> TS 判别联合 |
| 模块集成 | ADR-025 | module-integration v1.2 §1-§9 范式 |
| 持久化迁移 | ADR-026 | Zustand persist v1→v2 migrate 函数 |

---

## 5. 文档影响清单

> 经 `query-index.py --lookup` 验证，本 change 影响的文档范围：

| # | 文档 | 影响类型 | 说明 |
|---|------|---------|------|
| 1 | `docs/specs/changes/21-queue-platform/design.md` | **新增** | 本文件（21 增量技术决策）|
| 2 | `docs/specs/changes/21-queue-platform/tasks.md` | **新增** | Phase 5 输出（22-28 任务 7 阶段）|
| 3 | `docs/specs/changes/21-queue-platform/closure-checklist.md` | **新增** | Phase 5.6 输出（5 P0 + 3 P1 闭环定义）|
| 4 | `docs/specs/changes/21-queue-platform/reports/planner-completion-report-v1.md` | **新增** | 本次委派 Completion Report |
| 5 | `docs/standards/queue-integration.md` | ❌ **无影响** | Contract 阶段已产出（947 行，9 段）|
| 6 | `docs/specs/changes/21-queue-platform/contracts/*.md` | ❌ **无影响** | Contract 阶段已锁定（4 件套）|
| 7 | `docs/specs/changes/21-queue-platform/specs/queue-platform/spec.md` | ❌ **无影响** | Spec 阶段已审批 |
| 8 | `docs/specs/changes/21-queue-platform/prototypes/queue-platform.md` | ❌ **无影响** | Spec 阶段已产出（6 ASCII 原型）|
| 9 | `docs/specs/changes/21-queue-platform/proposal.md` | ❌ **无影响** | 用户已审批方案 A |
| 10 | `docs/specs/changes/21-queue-platform/.state-card.md` | 🔵 **需更新** | Phase 5.5/5.6 由 doc-updater 同步 |
| 11 | `docs/archive/done/16-bottom-panel-queue/design.md` | ❌ **无影响** | 16 已 commit 锁定（仅 reference）|
| 12 | `docs/archive/done/16-bottom-panel-queue/tasks.md` | ❌ **无影响** | 16 已 commit 锁定（仅 reference）|
| 13 | `docs/archive/done/16-bottom-panel-queue/contracts/*.md` | ❌ **无影响** | 16 已 commit 锁定（仅 reference）|
| 14 | `docs/archive/done/09-model-management/design.md` | ❌ **无影响** | 09 Plan 已完成（21 消费方扩展）|
| 15 | `docs/archive/done/09-model-management/tasks.md` | ❌ **无影响** | 09 Plan 已完成（21 消费方扩展）|
| 16 | `docs/archive/done/18-diagnostic-issues-api/closure-checklist.md` | ❌ **无影响** | 18 已 Accept + Archive（21 消费 emit）|
| 17 | `docs/ARCHITECTURE.md` | ❌ **无影响** | 架构背景由 10/16/09/18 提供 |
| 18 | `docs/adr.md` | ❌ **无影响** | 复用现有 ADR（5 Store + SSE + CustomEvent + 判别联合 + 模块集成 + 持久化迁移）|
| 19 | `docs/standards/module-integration.md` | ❌ **无影响** | 21 queue-integration.md 仿其范式（不修改）|
| 20 | `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` | 🔵 **自动更新** | 新增 design.md / tasks.md 后需重建索引 |

**`query-index.py --lookup` 验证结果**（关键查询）:

| 关键词 | 命中 | 冲突? | 处理 |
|--------|------|:-----:|------|
| `TaskPlatformView` | 0 命中（spec/proposal/prototypes）| ✅ | 新建 |
| `useTaskPlatformStore` | 0 命中 | ✅ | 新建 |
| `useTaskPlatformSortStore` | 0 命中 | ✅ | 新建 |
| `useTaskPlatformSse` | 0 命中 | ✅ | 新建 |
| `taskPlatformApi` | 0 命中 | ✅ | 新建 |
| `GenericTask` | contracts/domain-models.md | ❌ | 已锁定，引用 |
| `TaskKind` | contracts/domain-models.md §2.1 | ❌ | 已锁定，引用 |
| `EVENT_ALIAS` | contracts/events.md §1.5 | ❌ | 已锁定，引用 |
| `BottomPanelTab='queue'` | 10-app-shell §5 | ❌ | 复用（11 协调已锁）|
| `panelStore.setActiveBottomPanelTab` | 10-app-shell §3.4 | ❌ | 只读消费 |
| `amh-task-platform` | contracts/validation-rules.md §4.3 | ❌ | 已锁定 v2 命名 |
| `amh-queue-filter` | 16 archive | ❌ | v1 命名，v1→v2 migrate |

---

## 6. 风险登记与缓解

| 风险 ID | 描述 | 等级 | 缓解措施 | 验证方式 |
|---------|------|:----:|---------|---------|
| **R-21-1** | 16 重构破坏 05 后端契约 | 🟡 MEDIUM | 16 批次 B 4 任务保持 [BLOCKED-05]；21 mock 模式不依赖 05；queueApi 内部 fetch URL 集中管理 | 联调测试（09/18 Accept 后）|
| **R-21-2** | 多模块 SSE 命名空间冲突 | 🟡 MEDIUM | module 前缀（task.* / model.* / asset.* / diagnostic.*）+ EVENT_ALIAS 桥接；mock EventSource 测试覆盖 32 事件 | 单元测试 + 集成测试（32 事件订阅）|
| **R-21-3** | 09 + 18 接入工作量大 | 🟡 MEDIUM | 范围限定为接入示例（不重写 09 + 18 业务逻辑）；09 Plan 已完成 + 18 已 Accept，标准化接入 1.5-2.5 天可控 | tasks.md 阶段 5-6 任务时间估算 |
| **R-21-4** | 21 拖延其他 change 进度 | 🟢 LOW | 21 走 mock-first 模式，可与 09 Implement 并行（前端 mock 模式，09 实施时不阻塞）| 09 实施进度跟踪 |
| **R-21-5** | 状态机无法覆盖新场景 | 🟢 LOW | GenericTask 联合类型 + module-specific 字段 + 7 状态机 + canTransition 守卫 | 单元测试（7 状态 × 6 转换 = 42 边界）|
| **R-21-6** | 持久化 key 冲突 | 🟢 LOW | 命名空间 `amh-task-platform` v2 + migrate 函数（v1 自动升级）；INV-009 验证 | 单元测试（migrate v1→v2）|
| **R-21-7** | 视图模式切换 SSE 重连 | 🟢 LOW | 视图模式仅切换 filter，不触发 SSE 重连；useTaskPlatformSse 仅按 active=true 订阅（INV-005 复用）| 单元测试（viewMode 切换不创建新 EventSource）|
| **R-21-8** | 18 同步 emit 阻塞主线程 | 🟢 LOW | 18 emit 已 Accept，21 仅消费不修改 18 实现；upsertDiagnosticCollect 走 store batch update | 集成测试（18 emit 100 个事件）|
| **R-21-9** | 9 / 18 接入破坏向后兼容 | 🟡 MEDIUM | 09 / 18 已有 11 / 15 协调规范；21 接入为**消费方扩展**，不修改 09 / 18 API；16 'grouped' 模式完全向后兼容 | 单元测试（09/18 emit 函数不变性）|
| **R-21-10** | 性能（混合视图 200 任务 + 50 下载 + 100 诊断）| 🟡 MEDIUM | 视图过滤 + 原生 table 渲染（spec OOS §5 ≤ 200 用原生 table，> 200 用 react-virtuoso P2 优化）| 性能测试 P95 < 500ms [OPTIONAL]|
| **R-21-11** | viewMode 持久化升级失败 | 🟢 LOW | Zustand persist 内置 migrate 函数 + 非法值降级为默认 + 单元测试 | migrate v1→v2 单元测试 |
| **R-21-12** | GenericTask 联合类型 exhaustive 检查失败 | 🟢 LOW | TS strict + noFallthroughCasesInSwitch + 编译时检查 | tsc --noEmit 0 error |

---

## 7. 阶段检查清单

- [x] 方案对比 ≥ 2 (D1~D10 共 10 个决策，每个都 ≥ 2 方案)
- [x] 选型理由（类型安全/复用度/性能/ADR 对齐）
- [x] **DELTA ONLY 铁律**（D1~D10 仅写 21 增量，16 沉淀全部 reference）
- [x] **16 复用标记**（每个 D 标注复用 16 哪些模式 + 复用率）
- [x] **5 硬阻塞铁律**（不依赖 05/09/18 后端实跑 + 16 批次 B 不解锁 + 不修改 archive）
- [x] 架构图（text-based ASCII + 3 视图模式 + 4 module 接入示例）
- [x] 模块拆分（React 端 13 组件 + 2 Store + 4 Hook + 1 API Client + 8 Validator + 接入示例 2 Hook + 2 修改点）
- [x] ADR 引用（9 个 ADR 全部已存在，本 change 不新增）
- [x] 文档影响清单（query-index.py 验证，4 新增 + 16 复用 + 0 修改 + 1 状态卡更新 + 1 索引重建）
- [x] 风险登记（12 项，含等级 + 缓解 + 验证）
- [x] GitNexus impact 报告（D1~D10 全部为新增符号，0 调用者，5 上游依赖已识别）
- [x] 复用比例量化（~78% 复用 16/11/09/18/module-integration 沉淀）
- [x] mock-first 模式（不依赖 05/09/18 后端实跑）

---

## 8. GitNexus Impact 报告

### 8.1 新增符号影响（21 增量层）

> **目标符号**: `TaskPlatformView` / `useTaskPlatformStore` / `useTaskPlatformSortStore` / `useTaskPlatformSse` / `taskPlatformApi` / `GenericTask` 等 — **21 全新新增，代码库尚不存在**
> **方向**: upstream（**当前 0 调用者**）
> **风险等级**: **🟢 LOW**（全新组件 + 全新 store，不影响现有代码）

### 8.2 关键上游依赖（21 需复用现有符号）

| 符号 | 文件 | 依赖方式 | 阻塞? |
|------|------|---------|:----:|
| `usePanelStore` | `src/shared/stores/panelStore.ts` (10 已 Accept) | 只读 + setActiveBottomPanelTab | ❌ [NOW] |
| `useLayoutStore` | `src/shared/stores/layoutStore.ts` (10 已 Accept) | 读 bottomPanelOpen + 写 toggleBottomPanel | ❌ [NOW] |
| `BottomPanelTabBar` | `src/components/layout/BottomPanelTabBar.tsx` (10 已 Accept) | 容器（10 已 Accept）| ❌ [NOW] |
| `workbenchStore` | `src/shared/stores/workbenchStore.ts` (10 已 Accept) | 不依赖 | ❌ |
| `useQueueStore` (16 archive) | `src/stores/queueStore.ts` (16 已 Accept) | 不修改（21 新建独立 taskPlatformStore）| ❌ [NOW] |
| `useQueueSortStore` (16 archive) | `src/stores/queueSortStore.ts` (16 已 Accept) | 不修改（21 新建独立 SortStore，v1→v2 migrate）| ❌ [NOW] |
| `BottomPanelQueueView` (16 archive) | `src/components/bottom-panel/queue/BottomPanelQueueView.tsx` (16 已 Accept) | 不修改（21 新建独立 TaskPlatformView）| ❌ [NOW] |

### 8.3 修改文件影响面

| 文件 | 修改内容 | 影响行数 | 风险 |
|------|---------|---------|------|
| `src/components/layout/BottomPanelContent.tsx` | 1 行替换（BottomPanelQueueView → TaskPlatformView）| 1 | 🟢 LOW |
| `src/components/layout/StatusBar.tsx` | 修改文案：16「📋 3 任务」→ 21「📋 N 项」+ 计数 跨 4 module | 2-3 | 🟢 LOW |

### 8.4 新增文件影响面

| 类型 | 数量 | 路径 |
|------|:---:|------|
| 组件 | 13 | `src/components/bottom-panel/task-platform/` |
| Store | 2 | `src/stores/taskPlatformStore.ts` + `taskPlatformSortStore.ts` |
| Hook | 4 | `src/hooks/useTaskPlatformSse.ts` + `useTaskPlatformData.ts` + `useTaskPlatformActions.ts` + `useTaskPlatformViewState.ts` |
| API Client | 1 | `src/api-client/taskPlatform.ts` |
| Validator | 8 | `src/shared/queue/` |
| 接入示例 Hook | 2 | `src/hooks/useModelDownloadQueue.ts` + `useDiagnosticCollectQueue.ts` |
| Test | 13 | `__tests__/` 子目录（含 integration/perf）|
| 文档 | 4 | design.md + tasks.md + closure-checklist.md + planner-completion-report-v1.md |

**总计**: 45 个新文件 + 2 个修改文件 = 47 个文件。
**实施复杂度**: 🟡 MEDIUM（78% 复用 16/11/09/18 + 新增 GenericTask 联合类型 + 32 SSE 事件 + 3 视图模式 + 17 actions 跨 module）。
**mock-first 模式**: 21 全部任务可立即执行（不依赖 05/09/18 后端实跑）。

### 8.5 detect_changes 预期变更范围（实施后预演）

> 21 实施完成后，`detect_changes()` 预期影响范围：

| 范围 | 预期变更 |
|------|---------|
| 新增 src/components/bottom-panel/task-platform/ | 13 文件 |
| 新增 src/stores/taskPlatform*Store.ts | 2 文件 |
| 新增 src/hooks/useTaskPlatform* | 4 文件 + 2 接入示例 |
| 新增 src/api-client/taskPlatform.ts | 1 文件 |
| 新增 src/shared/queue/ | 8 文件 |
| 修改 src/components/layout/BottomPanelContent.tsx | 1 行 |
| 修改 src/components/layout/StatusBar.tsx | 2-3 行 |
| 新增 docs/specs/changes/21-queue-platform/* | 4 文档（design + tasks + closure + report）|
| **总计** | **45 新增 + 2 修改 + 4 文档 = 51 文件变更** |

**未预期变更**（实施后必须 🛑 立即停止并汇报）:
- ❌ 修改 `docs/archive/done/16-bottom-panel-queue/*`（已 commit 锁定）
- ❌ 修改 `docs/specs/changes/21-queue-platform/contracts/*`（已 Contract 锁定）
- ❌ 修改 `docs/specs/changes/21-queue-platform/specs/queue-platform/spec.md`（已 Spec 锁定）
- ❌ 修改 `docs/specs/changes/21-queue-platform/prototypes/*`（已 Spec 锁定）
- ❌ 修改 `docs/standards/queue-integration.md`（Contract 阶段已产出 947 行）
- ❌ 修改 `docs/standards/module-integration.md`（21 仅仿范式不修改）

---

## 9. 与 11-bottom-panel-shared + 15 + 18 协调

### 9.1 复用 11 Intake 阶段约定

| 11 约定 | 21 复用方式 |
|--------|-----------|
| 5 Tab 共享 UI 规范 | emoji 规范 + 空状态文案 + Zustand persist key 命名（11 协调已锁）|
| `TabDataSource<T>` 抽象 | 21 提供 `taskPlatformDataSource: TabDataSource<GenericTask>` 实现（供 V2 视频转码复用）|
| 协调 change 不写代码 | 11 是协调规范，21 是具体实现 |

### 9.2 复用 15 archive StatusBar 联动模式

| 15 模式 | 21 复用方式 |
|--------|-----------|
| 「📋 N 任务」按钮 → toggleBottomPanel + setActiveBottomPanelTab | 21「📋 N 项」+ N 跨 4 module 计数 |
| StatusBar 200ms ease-out 动画 | 复用 10-app-shell layoutStore 已实现 |

### 9.3 复用 18 emit 公共 API

| 18 模式 | 21 复用方式 |
|--------|-----------|
| `emit_diagnostic_issue(level, source, description, contextJson?)` 公共 API | 21 `upsertDiagnosticCollect` 同步写入（不依赖 SSE）|
| 与 15 problems Tab 共存 | 15 是问题 Tab（聚合 / 过滤），21 diagnostic module 是事件流 Tab（带状态）|
| GET `/api/diagnostics/issues` 端点 | 18 已 Accept，21 不消费（仅消费 emit 同步事件）|

### 9.4 不在 11 协调中提前落地的内容

- 21 不引入新依赖（react-virtuoso / @tanstack/react-query / Zod 等）— 保持纯 React 19 + Zustand 5 + shadcn/ui + EventSource
- 21 不实现 react-virtuoso 虚拟滚动（spec OOS §5）— 任务量级 ≤ 200 用原生 table 即可
- 21 不实现跨 module 搜索 / 多维度过滤 — 11 协调规范未强制

---

## 10. 阶段切换门禁

```
Plan 阶段（当前）
  ✅ Intake → Proposal → Spec → Contract 完成
  ✅ design.md (D1~D10) + tasks.md (7 阶段 22-28 任务)
  ✅ 5 步机械验证（planner 自审 + 上游委派方核验）
  🛑 不写代码（planner 边界）
  🛑 不修改 spec.md / proposal.md / contracts/（已 Accept/draft）
  🛑 不修改 queue-integration.md（Contract 阶段已产出）
  🛑 不修改 16 archive（已 commit 锁定）
  🛑 不修改 .state-card.md（等 doc-updater 在 Phase 5.5/5.6 同步）

Implement 阶段（两批）
  批次 A [NOW]（22-25 任务，4-6 天）
    - 阶段 1-2：GenericTask + 17 actions + 32 SSE（mock EventSource）
    - 阶段 3：3 视图模式（grouped / switcher / mixed）
    - 阶段 4：6 视图状态派生 + 4 状态组件
    - 阶段 5：09 upsertModelDownload 接入
    - 阶段 6：18 upsertDiagnosticCollect 接入
    - 阶段 7：测试 + DOC SYNC #1
  批次 B [OPTIONAL]（2-3 任务，1-2 天）
    - 09/18 真实联调（如有 mock 不足以覆盖）
    - V1 性能压测（P95 < 500ms）
    - 视觉验收（3 视图模式截图）

Review 阶段
  - 7 维度评审（spec §9 验收门禁 25/25 清单全过 + scorecard ≥ 4.0）
  - 0 严重 DRIFT
  - L1 编译门：tsc --noEmit 0 error
  - L2 测试门：vitest run 通过率 ≥ 95%
  - L3 性能门：SSE P95 < 500ms [OPTIONAL]
  - L4 安全门：0 hardcoded 端口 / 0 XSS / 0 注入 / 0 密钥泄露 / persist key 命名空间规范
  - L5 视觉门：3 视图模式截图 + 4 状态截图

Doc Sync + Commit
  - doc-updater DOC SYNC #1+#2
  - Phase 9 Archive
  - commit 决策权保留给主上下文
```

---

> **移交下游**: 主上下文审阅 design.md + tasks.md → 委派 implementer 启 7 阶段 22-28 任务。
> **🛑 实施必须等用户审批**（planner 阶段不直接进入 implement）。
> **🛑 不依赖 05/09/18 后端实跑**（mock-first 模式 + 消费方扩展 0 修改）。
