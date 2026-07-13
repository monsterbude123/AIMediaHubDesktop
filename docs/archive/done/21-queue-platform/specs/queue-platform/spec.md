# Spec: 21-queue-platform — 队列平台 + 接入标准 + 多模块支持

> **Change**: 21-queue-platform | **阶段**: V8 Phase 3 Spec | **日期**: 2026-07-13
> **方案**: A 完整（用户审批 2026-07-12，三大模块全做）
> **范围**: 22-28 任务 / 6-8 天
> **战略定位**: 16-bottom-panel-queue 批次 A 闭环（APPROVE 4.27/5.0）后的项目级标准提炼 + 多模块基座 + 09/18 接入示例
> **作者**: spec-writer (V9.3)

---

## 0. 元数据

| 字段 | 值 |
|------|---|
| **版本** | 1.0 |
| **日期** | 2026-07-13 |
| **状态** | draft（待用户审批） |
| **提案** | [proposal.md](../proposal.md)（13 段 + 7 capability + 5 non-goal + 7 风险 + 3 替代方案 + 8 决策）|
| **DELTA ONLY 基线** | [16 spec 基线](../../../archive/done/16-bottom-panel-queue/specs/queue-view/spec.md)（8 BDD + 7 INV + 4 E2E）· [module-integration v1.2](../../../standards/module-integration.md) · [11 协调规范](../11-bottom-panel-shared/.state-card.md) · [09 计划](../09-model-management/proposal.md) · [18 archive](../../../archive/done/18-diagnostic-issues-api/) |
| **下游阶段** | contract-writer（产出 `docs/standards/queue-integration.md` + `contracts/`）→ planner（design.md + tasks.md）→ implementer |
| **N/A 预声明** | 见 §8 |

> **DELTA ONLY 铁律（V11 NEW）**：本文仅写 21 的**增量 BDD 场景**。16 沉淀的 5 emoji / 4 批量按钮 / 11 actions / 7 invariants / 5 状态 + 2 边界 / 乐观更新 / SSE / Zustand 双 store / persist / 视图状态派生 / StatusBar 联动 / BottomPanel 5-Tab 容器 等**已沉淀**的可复用模式，在本文通过 `参见 [16 spec §X]` / `复用 16 design D{X}` 引用路径，不重复定义。**禁止**将 16 spec/contracts/design/closure-checklist/11 协调规范/09 proposal/18 archive 的内容复制到本 spec.md。

---

## 1. 范围 (Scope)

### 1.1 IN SCOPE（21 change 必须实现）

| # | 范围项 | 关联 Proposal | 关联复用 |
|---|--------|--------------|----------|
| 1 | **模块 A**：队列接入标准文档 `docs/standards/queue-integration.md`（仿 module-integration.md v1.2，5 段必含）| C1 / D1 | module-integration v1.2 §1-§9 范式 |
| 2 | **模块 A**：5 emoji + 4 批量按钮 + 乐观更新 + 11 actions + 7 invariants 标准化写入标准文档 | C1 | 16 spec §1 范围 + §4 INV-001~007 |
| 3 | **模块 B**：`GenericTask<TaskKind, TaskPayload>` 联合类型（4 Kind: task / model / asset / diagnostic）| C2 | 16 domain-models §1.1 + 09 capability='model-download' 派生 |
| 4 | **模块 B**：`useTaskPlatformStore` 17 actions（11 原有 + 6 新增）跨 4 module | C2 | 16 useQueueStore 8 actions 抽象 |
| 5 | **模块 B**：32 SSE 事件名（8 task.* + 8 model.* + 8 asset.* + 8 diagnostic.*）| C3 | 16 events.md 5 事件扩展 |
| 6 | **模块 B**：`BottomPanelQueueView` → `TaskPlatformView` 多模块路由器（按 module 分组 / 切换器 / 统一混合 3 视图）| C4 | 16 BottomPanelQueueView 单视图扩展 |
| 7 | **模块 B**：`useTaskPlatformSortStore` 扩展为 `{module, sortBy, filter, groupBy}` + persist 命名空间 `amh-task-platform` | C5 | 16 useQueueSortStore 持久化模式 |
| 8 | **模块 B**：6 视图状态派生（per-module loading/empty/error/ready + 整体 loading/empty/error/ready）| C2/C4 | 16 deriveQueueViewState 4 状态扩展 |
| 9 | **模块 C**：09-model-management 模型下载任务接入（任务列表 + 进度条 + 速度/ETA）| C6 | 09 proposal §2.1 c7 ecosystem + tasks 8.1.1 |
| 10 | **模块 C**：18-diagnostic 数据采集任务接入（异步事件桥接 21 SSE）| C7 | 18 closure-checklist P0-2 emit_diagnostic_issue + §1.1 GET /api/diagnostics/issues |
| 11 | **模块 C**：接入迁移报告（Before/After 对比 + 数据流图）| D6 | 16 design §2.1 数据流图范式 |

### 1.2 OUT OF SCOPE（21 change 不实现 — N/A 预声明见 §8）

| # | 排除项 | 原因 / 处理方 |
|---|--------|---------------|
| 1 | **05 后端实现**（NG-1）| 21 走 mock-first 模式，05 Accept 后切真实端点 |
| 2 | **16 批次 B 4 任务** | 保持 [BLOCKED-05]；21 不解锁 16 阻塞 |
| 3 | **12/15/02/03/07/10/13/14/19/20 等归档 change 改造** | 已 Accept 不动；21 仅消费 |
| 4 | **V2 视频转码 / AI 推理模块** | 待 09 + 18 接入验证后立项 |
| 5 | **跨模块批量操作**（NG-5）| 暂停 task + 取消 model-download 是不同语义 |
| 6 | **新依赖引入**（NG-3）| 保持 React 19 + Zustand 5 + shadcn/ui + EventSource |
| 7 | **持久化 key 冲突** | 命名空间 `amh-task-platform-{module}` 隔离 |
| 8 | **多用户协作** | 纯本地桌面端 |
| 9 | **移动端适配** | 仅 Tauri 桌面端（min 1024×768）|
| 10 | **i18n / 多语言** | 中文硬编码（与 16 一致策略）|

---

## 2. BDD 场景（按模块分组，≥ 3 BDD per 模块）

### 2.1 模块 A: 队列接入标准（标准文档 + 5 段必含）

#### A-S1: 接入标准文档包含 5 段必含章节

```
GIVEN 21 已进入 Contract 阶段
  AND docs/standards/queue-integration.md 尚未创建
WHEN  contract-writer 产出 queue-integration.md
THEN  SHALL 包含 5 段必含章节:
  - §1 核心设计模式（5 emoji + 4 批量按钮 + 乐观更新 + 11 actions 模板）
  - §2 数据模型（GenericTask<TaskKind, TaskPayload> 联合类型）
  - §3 状态机（5 状态 + 2 边界态 + canTransition 守卫）
  - §4 SSE 事件（命名空间 task.* / model.* / asset.* / diagnostic.* + 8 事件 × 4 module = 32）
  - §5 UI 组件（TaskPlatformView + 3 视图模式 + 4 状态派生）
AND   SHALL ≥ 400 行（与 module-integration v1.2 量级对齐）
AND   SHALL 含 1 个完整接入示例（引用 09 模型下载）
AND   SHALL 与 module-integration.md v1.2 §3 注册清单风格一致
```

#### A-S2: 5 emoji + 4 批量按钮 + 乐观更新 + 11 actions + 7 invariants 标准化

```
GIVEN queue-integration.md 已产出
WHEN  后续 task 类模块（如 22 V2 视频转码）按此标准接入
THEN  SHALL 复用 5 emoji 视觉：🔄 running / ⏳ pending / ✅ completed / ❌ failed / ⏸ paused / 🚫 cancelled / ⟳ cancelling
AND   SHALL 复用 4 批量按钮：暂停全部 / 取消全部 / 重试失败项 / 🗑 清除已完成
AND   SHALL 复用乐观更新模式：snapshot + rollback on failure
AND   SHALL 复用 11 actions 模板：upsertTask / removeTask / optimisticUpdate / rollbackUpdate / batchUpdate / setStatus / fetchTasks / cancelTask / retryTask / pauseTask / clearCompleted
AND   SHALL 复用 7 invariants 模板：INV-001 排序持久化 / INV-002 SSE < 16ms / INV-003 乐观更新一致性 / INV-004 空数据严格判定 / INV-005 切 Tab 关闭 SSE / INV-006 状态机合法 / INV-007 视图状态派生互斥
```

#### A-S3: 接入示例（09/18）作为标准可用性验证

```
GIVEN queue-integration.md §1-§5 已定义标准
  AND 09 + 18 已按此标准接入
WHEN  新模块（如 V2 视频转码）需按标准接入
THEN  SHALL 09 + 18 接入代码作为参考实现（不被新模块强制复制）
AND   SHALL 接入验证报告（模块 C 产出）证明标准可执行性
AND   SHALL 任何新接入模块的 TaskPlatformView 渲染时间 ≤ 200ms（INV-002 性能预算复用）
```

#### A-S4: 接入标准与 module-integration v1.2 集成

```
GIVEN queue-integration.md 已产出
  AND module-integration.md v1.2 §3 注册清单风格已存在
WHEN  21 接入标准与现有 module-integration v1.2 对齐
THEN  SHALL 引用 module-integration.md v1.2 §1 接入等级（任务类模块默认 B 级）
AND   SHALL 引用 module-integration.md v1.2 §4 ModuleConfigContribution 协议（如需设置项贡献）
AND   SHALL 引用 module-integration.md v1.2 §7 响应式 + 紧凑 UI 条款（工具栏图标优先 + 行高 ≤ 40px）
AND   SHALL 不重复 module-integration v1.2 内容（仅引用）
```

### 2.2 模块 B: 16 升级为多模块队列基座

#### B-S1: GenericTask<TaskKind, TaskPayload> 联合类型支持 4 Kind

```
GIVEN useTaskPlatformStore 已升级
  AND 16 useQueueStore 8 actions 保留
WHEN  GenericTask 联合类型定义
THEN  SHALL TaskKind = 'task' | 'model' | 'asset' | 'diagnostic'
AND   SHALL TaskPayload 为各 module 差异化字段:
  - 'task'  → TaskPayload (id / name / status / progress / createdAt 等 16 §6.1 Task 字段)
  - 'model' → ModelDownloadPayload (modelId / size / speed / ETA / checksum / targetPath)
  - 'asset' → AssetProcessPayload (assetId / operation / fileCount)
  - 'diagnostic' → DiagnosticCollectPayload (issueId / level / source / description)
AND   SHALL 编译时通过 TS 联合类型穷尽性检查（exhaustive switch）
AND   SHALL 跨 module 共享 5 状态 + 2 边界态（INV-006 复用）
```

#### B-S2: useTaskPlatformStore 17 actions（11 原有 + 6 新增）跨 4 module

```
GIVEN 21 useTaskPlatformStore 已升级
WHEN  actions 数量与功能定义
THEN  SHALL 保留 16 11 actions:
  - upsertTask / removeTask / optimisticUpdate / rollbackUpdate / batchUpdate
  - setStatus / fetchTasks / cancelTask / retryTask / pauseTask / clearCompleted
AND   SHALL 新增 6 actions（跨 module 适配）:
  - upsertModelDownload（09 model-download 写入）/
  - upsertDiagnosticCollect（18 diagnostic-collect 写入）/
  - cancelByModule（按 module 取消任务）/
  - pauseByModule（按 module 暂停任务）/
  - clearCompletedByModule（按 module 清除）/
  - setModuleFilter（视图模式切换：'grouped' | 'switcher' | 'mixed'）
AND   SHALL 17 actions 全部支持 genericTask: GenericTask 联合类型
AND   SHALL snapshot 模式 + rollback 模式跨 module 复用（INV-003 复用）
```

#### B-S3: 32 SSE 事件名兼容（8 task.* + 8 model.* + 8 asset.* + 8 diagnostic.*）

```
GIVEN 21 SSE 事件命名空间已定义
WHEN  事件名扩展
THEN  SHALL 32 事件 = 4 module × 8 事件:
  - task.*: task.created / task.progress / task.status / task.completed / task.failed / task.cancelled / task.paused / task.batch-update（16 8 事件）
  - model.*: model.download-started / model.download-progress / model.download-completed / model.download-failed / model.download-paused / model.download-resumed / model.download-batch / model.verify-checksum
  - asset.*: asset.scan-started / asset.scan-progress / asset.scan-completed / asset.scan-failed / asset.thumbnail-progress / asset.hash-completed / asset.batch / asset.verify
  - diagnostic.*: diagnostic.collect-started / diagnostic.collect-progress / diagnostic.collect-completed / diagnostic.collect-failed / diagnostic.export-started / diagnostic.export-progress / diagnostic.export-completed / diagnostic.batch
AND   SHALL 同时监听 camelCase + snake_case 双格式（与 16 api-contracts §2.2 兼容）
AND   SHALL 命名空间冲突检测：mock EventSource 测试覆盖 32 事件
AND   SHALL 0 hardcoded URL（INV-008 跨模块命名空间隔离）
```

#### B-S4: BottomPanelQueueView 升级为 TaskPlatformView 多模块路由器（3 视图模式）

```
GIVEN 21 BottomPanelContent 已集成
WHEN  BottomPanelQueueView 升级为 TaskPlatformView
THEN  SHALL 3 视图模式（setModuleFilter 控制）:
  - 'grouped'（默认）：按 module 分组显示（4 个分组，每个分组按 sortBy 排序）
  - 'switcher'：单 module 视图（顶部切换器选择 module，渲染该 module 全部任务）
  - 'mixed'：统一混合（全部 task 平铺，按 sortBy 排序，emoji 旁显示 module tag）
AND   SHALL 视图模式持久化（useTaskPlatformSortStore.viewMode）
AND   SHALL 视图模式切换不触发 SSE 重连（仅切换 filter）
AND   SHALL 与 16 单视图完全向后兼容（'grouped' 模式 = 16 默认视图）
```

#### B-S5: useTaskPlatformSortStore 扩展为 {module, sortBy, filter, groupBy} + persist 命名空间

```
GIVEN 21 useTaskPlatformSortStore 已扩展
WHEN  状态结构定义
THEN  SHALL state 扩展为:
  - module: 'all' | 'task' | 'model' | 'asset' | 'diagnostic'（视图模式 = 'switcher' 时有效）
  - sortBy: 'createdAt-desc' | 'createdAt-asc' | 'priority-desc' | 'status'（与 16 一致）
  - filter: { status?: TaskStatus[], module?: TaskKind }
  - groupBy: 'module' | 'status' | 'none'（视图模式 = 'grouped' 时有效）
AND   SHALL persist key = 'amh-task-platform' version=2（与 16 'amh-queue-filter' 兼容迁移）
AND   SHALL 非法值 console.warn 降级为默认值（INV-001 复用）
AND   SHALL version=1 → version=2 迁移：旧 'amh-queue-filter' 数据自动升级（v1 → v2 migrate 函数）
```

#### B-S6: 6 视图状态派生（per-module + 整体）

```
GIVEN 21 deriveTaskPlatformViewState 已实现
WHEN  视图状态派生
THEN  SHALL 6 状态（per-module + 整体）:
  - per-module: loading / empty / error / ready（4 module 各一组 = 4 × 4 = 16 状态）
  - 整体: loading / empty / error / ready（4 状态，per-module 状态聚合）
AND   SHALL 整体状态 = per-module 状态聚合函数（ANY loading → 整体 loading / ALL empty → 整体 empty / ANY error → 整体 error / 否则 ready）
AND   SHALL 整体状态互斥（INV-007 复用 16）
AND   SHALL per-module 状态互斥（4 module 各自独立）
```

#### B-S7: 跨模块状态机兼容（5 状态 + 2 边界态 跨 module 复用）

```
GIVEN 21 状态机已定义
WHEN  canTransition 守卫
THEN  SHALL 复用 5 状态 + 2 边界态: pending / running / paused / completed / failed / cancelled / cancelling
AND   SHALL 跨 module 状态机合法转换一致（pending → running → completed / failed / cancelled）
AND   SHALL canTransition(from, to) 拒绝非法转换（如 running → pending 拒绝）
AND   SHALL 状态机一致性与 16 validation-rules §2.1 矩阵对齐
```

### 2.3 模块 C: 09 + 18 接入示例

#### C-S1: 09-model-management 模型下载任务接入

```
GIVEN 09 c7 ecosystem + 21 多模块基座已就绪
WHEN  09 模型下载任务接入 21
THEN  SHALL ModelDownloadTask 派生自 GenericTask<'model', ModelDownloadPayload>:
  - id, name, status, progress, createdAt（共享字段）
  - modelId, size (bytes), speed (bytes/s), ETA (seconds), checksum (BLAKE3), targetPath（差异化）
AND   SHALL POST /api/v1/models/civitai/download（09 c7 端点）提交后：
  - upsertModelDownload(task) → useTaskPlatformStore
  - SSE 监听 model.download-* 事件
  - TaskPlatformView 'model' module 渲染下载进度 + 速度 + ETA
AND   SHALL 速度显示：人类可读格式（"2.5 MB/s"）+ ETA 显示（"剩余 2 分钟"）
AND   SHALL download-completed → 09 INSERT models + model:index_changed 事件触发（09 已规划）
```

#### C-S2: 18-diagnostic 数据采集任务接入

```
GIVEN 18 emit_diagnostic_issue + 21 多模块基座已就绪
WHEN  18 诊断采集任务接入 21
THEN  SHALL DiagnosticCollectTask 派生自 GenericTask<'diagnostic', DiagnosticCollectPayload>:
  - id, name, status, progress, createdAt（共享字段）
  - issueId, level ('error' | 'warning' | 'info'), source ('api' | 'react' | 'scanner' | 'plugin' | 'manual' | 'unhandledrejection'), description, contextJson（差异化）
AND   SHALL 18 emit_diagnostic_issue(level, source, description) 调用时：
  - 同步 upsertDiagnosticCollect(task) → useTaskPlatformStore（不依赖 SSE，emit 同步触发）
  - TaskPlatformView 'diagnostic' module 渲染诊断事件
AND   SHALL export-completed 事件触发时显示 "📦 诊断包导出完成"（C4 export ZIP）
AND   SHALL 与 15-bottom-panel-problems 共存（不替代，15 是问题 Tab；21 是队列 Tab 的诊断事件流）
```

#### C-S3: 接入迁移报告（Before/After 对比）

```
GIVEN 09 + 18 接入完成
WHEN  迁移报告产出
THEN  SHALL 包含 4 段:
  - Before: 16 单一 task 类型 + 09 独立下载对话框 + 18 独立 emit（无队列视图）
  - After: 21 多模块队列 + 09 下载进度进队列 + 18 诊断事件进队列
  - 数据流图：09 POST /api/v1/models/civitai/download → 21 SSE model.download-* → TaskPlatformView
  - 数据流图：18 emit_diagnostic_issue → 21 同步 upsertDiagnosticCollect → TaskPlatformView
AND   SHALL 含量化对比：单一 store → 17 actions / 32 SSE 事件 / 3 视图模式 / 4 module 命名空间
AND   SHALL 路径: docs/specs/changes/21-queue-platform/reports/c-migration-report.md
```

---

## 3. Invariants（不变量，≥ 10）

| ID | 描述 | 复用来源 | 验证 |
|----|------|---------|------|
| **INV-001** | 排序持久化（useTaskPlatformSortStore + Zustand persist `amh-task-platform` v2）| 16 INV-001 扩展 | localStorage 单元测试 + v1→v2 迁移测试 |
| **INV-002** | SSE P95 < 500ms（100 任务并发）| 16 INV-002 复用 | 性能测试（mock EventSource 32 事件）|
| **INV-003** | 乐观更新（snapshot + rollback）| 16 INV-003 复用 | useTaskPlatformActions 单元测试 |
| **INV-004** | 空数据严格判定（per-module + 整体 4 状态互斥）| 16 INV-004 扩展 | deriveTaskPlatformViewState 单元测试（6 状态）|
| **INV-005** | 切 Tab 关闭 SSE（useTaskPlatformSse cleanup）| 16 INV-005 复用 | 卸载测试 + 32 事件订阅生命周期 |
| **INV-006** | 状态机合法转换（5 状态 + 2 边界态 跨 module 复用）| 16 INV-006 扩展 | canTransition 单元测试（4 module 共享矩阵）|
| **INV-007** | 视图状态派生唯一性（3 视图模式 + 6 状态）| 16 INV-007 扩展 | deriveTaskPlatformViewState 单元测试（per-module + 整体）|
| **INV-008** | 跨模块命名空间隔离（module 字段强类型）| 21 新增 | TS 编译时穷尽性检查（exhaustive switch）|
| **INV-009** | 持久化 key 命名空间 `amh-task-platform-{module}` 唯一性 | 21 新增（吸收 16 INV-001 命名空间风险）| grep 验证 + 单元测试 |
| **INV-010** | SSE 事件按 module 命名空间（task_* / model_* / asset_* / diag_*）| 21 新增 | mock EventSource 32 事件订阅测试 |
| **INV-011**（建议）| TaskKind 判别联合（switch 必须 exhaustive）| 21 新增 | TypeScript strict + noFallthroughCasesInSwitch |
| **INV-012**（建议）| GenericTask 序列化兼容 localStorage（无循环引用）| 21 新增 | serialize / deserialize 单元测试 |

---

## 4. E2E 场景（≥ 4）

| ID | 描述 | 前置 | 关联 Spec |
|----|------|------|----------|
| **E2E-001** | 用户提交 09 模型下载 → Queue Tab 显示进度 → 完成 → 结果查看 | 09 mock Provider + 21 mock SSE 事件源 | C-S1 + B-S1 + B-S3 |
| **E2E-002** | 18 触发诊断事件 → Queue Tab 出现 diagnostic 任务 → 实时更新 | 18 emit API + 21 同步 upsertDiagnosticCollect | C-S2 + B-S2 |
| **E2E-003** | 跨模块切换器（task / model / asset / diagnostic / 全部）| 多模块数据就绪 + 3 视图模式 | B-S4 + B-S6 |
| **E2E-004** | 批量操作（暂停全部 task + 重试全部 failed model）| 多状态任务 + 4 module 混合数据 | B-S2 + B-S7 |
| **E2E-005**（可选）| 持久化迁移 v1→v2（旧 16 'amh-queue-filter' → 新 21 'amh-task-platform'）| 16 localStorage 数据 + 21 启动 | B-S5 + INV-001 + INV-009 |
| **E2E-006**（可选）| StatusBar「📋 N 项」升级（跨 module 计数 + 一键展开到混合视图）| 多 module 任务就绪 + StatusBar 改造 | B-S4 + 11 协调 |

---

## 5. UI / UX 约束

> 严格遵循 [module-integration v1.2 §7 响应式 + 紧凑 UI 条款](../../../standards/module-integration.md) + 16 prototype 图 4。

### 5.1 5 emoji 统一（跨 module 复用）

| 状态 | emoji | 含义 | 跨 module 一致性 |
|------|-------|------|:---------------:|
| `pending` | ⏳ | 等待中 | ✅ |
| `running` | 🔄 | 进行中 | ✅ |
| `paused` | ⏸ | 已暂停 | ✅ |
| `completed` | ✅ | 已完成 | ✅ |
| `failed` | ❌ | 失败 | ✅ |
| `cancelled` | 🚫 | 已取消 | ✅ |
| `cancelling`（过渡）| ⟳ | 取消中 | ✅ |

### 5.2 4 批量按钮（跨 module 一致，语义按 module 解释）

| 按钮 | 启用条件 | module 差异化 |
|------|---------|---------------|
| 暂停全部 | N=running > 0 | task 暂停 / model 暂停下载 / asset 暂停扫描 / diagnostic 暂停采集 |
| 取消全部 | N=active > 0 | 同上但 NG（21 spec §1.2 #5 不实现跨模块批量取消，**单 module 复用**）|
| 重试失败项 | N=failed > 0 | 各 module 独立触发 retry 端点 |
| 🗑 清除已完成 | N=completed > 0 | 各 module 独立清理 |

### 5.3 3 视图模式（TaskPlatformView 路由器）

| 模式 | 描述 | 持久化 |
|------|------|--------|
| `grouped`（默认）| 4 个分组（task / model / asset / diagnostic），各分组按 sortBy 排序 | useTaskPlatformSortStore.viewMode='grouped' |
| `switcher` | 顶部切换器选择 module，渲染该 module 全部任务 | useTaskPlatformSortStore.module |
| `mixed` | 全部 task 平铺，按 sortBy 排序，emoji 旁显示 module tag | useTaskPlatformSortStore.viewMode='mixed' |

### 5.4 BottomPanel Queue Tab 升级

- 容器：复用 10-app-shell `BottomPanelContent` + `panelStore.setActiveBottomPanelTab('queue')`（16 已 Accept）
- 视图组件：`<BottomPanelQueueView />`（16）→ `<TaskPlatformView />`（21）
- Tab 标题：「队列」保持（与 10/11/12/15 一致，**不改为「队列平台」**）
- 5 Tab 并列：logs / terminal / output / problems / queue（保持顺序，11 协调已锁）

### 5.5 StatusBar 联动

- 文案：16「📋 3 任务」→ 21「📋 5 项」（跨 module 计数，量级跨 4 module）
- 点击：保持 16 联动模式（toggleBottomPanel + setActiveBottomPanelTab('queue')，复用 11 S3 模式）
- 视图模式：默认 'grouped'，用户切到 'mixed' 后再点 StatusBar → 恢复 'mixed'（持久化）

### 5.6 视觉一致性约束

- 字体 / 行高 / 边框：与 16 prototypes/queue-view.md §7 完全一致（text-xs / h-7 / border-b border-border/30）
- 进度条：shadcn/ui `<Progress value={...} className="h-1.5" />`
- 状态 emoji 颜色：Tailwind token，不写 hex
- module tag：viewBox 12×12 + Lucide 图标（task:ListTodo / model:Boxes / asset:FolderOpen / diagnostic:Activity）

---

## 6. 非功能需求

### 6.1 性能门

| 指标 | 阈值 | 测量方法 |
|------|------|---------|
| L1 编译门 | `tsc --noEmit` 0 error | CI |
| L3 性能门 SSE P95 | < 500ms（100 任务并发 + 32 事件订阅）| 性能测试 |
| 首次渲染 | < 200ms（200 任务数据）| 性能测试 |
| 视图切换 | < 16ms（1 帧，grouped ↔ switcher ↔ mixed）| 性能测试 |
| 状态切换 | < 16ms（1 帧）| 性能测试 |
| 包体积增量 | < 50KB gzip（21 增量：多 module base + 标准文档无需打包）| vite build 报告 |

### 6.2 测试门

| 指标 | 阈值 |
|------|------|
| 单元测试覆盖率 | ≥ 80% |
| 集成测试 | mock fetch + mock EventSource 覆盖 32 事件 |
| E2E | ≥ 4（E2E-001~004）|
| vitest 通过率 | ≥ 95%（预存失败 ≤ 5%）|
| 性能测试 | SSE P95 + 视图切换 |

### 6.3 安全门

- 0 hardcoded 端口
- 0 XSS 漏洞
- 0 注入漏洞
- 0 密钥泄露
- persist key 命名空间规范（INV-009 验证）
- 客户端校验 enum（status / module / sortBy）
- 错误信息脱敏
- 乐观更新原子性（snapshot + rollback）

### 6.4 视觉门

- 3 视图模式截图（grouped / switcher / mixed）
- 视觉验收（与 16 prototype 图 4 像素级一致 + module tag 一致性）
- 4 状态截图（默认 / 加载中 / 空数据 / 错误）

---

## 7. Out of Scope（与 §1.2 + §8 N/A 预声明对齐）

见 §1.2（10 项 OUT OF SCOPE）。

---

## 8. N/A 预声明（强制 — 后续阶段验证）

| 类别 | 预声明 | 后续阶段 |
|------|--------|---------|
| 05 后端 | 不实现 05 后端，21 SSE 事件前端映射完整（mock EventSource）| Implement / Review |
| 16 批次 B | 16 批次 B 4 任务保持 [BLOCKED-05]，21 不解锁 | 16 后续阶段 |
| 12/15/18/19/20 | 不修改已 Accept 归档 change | 全阶段 |
| 02/03/07/10 | 不修改已 Accept 归档 change | 全阶段 |
| 跨模块批量操作 | NG-5 不实现（语义差异）| 全阶段 |
| 新依赖 | 保持 React 19 + Zustand 5 + shadcn/ui + EventSource | 全阶段 |
| V2 视频转码 / AI 推理 | 21 不实现 V2+ 模块（待 09+18 接入验证后立项）| 立项阶段 |
| 移动端适配 | 仅 Tauri 桌面端（min 1024×768）| 全阶段 |
| i18n / 多语言 | 中文硬编码（与 16 一致策略）| 全阶段 |
| 多用户协作 | 纯本地桌面端 | 全阶段 |
| 队列任务优先级持久化 | 仅 sortBy 持久化，priority 来自后端 | 全阶段 |
| 任务依赖图 | NG-3 16 阶段已声明不涉及，21 延续 | 全阶段 |
| 跨 change 强类型桥接 | 09 / 18 通过 TaskKind 判别联合，不重写 | Contract / Plan |
| 队列平台版本迁移 | V1 起步，V2 后续 | V2 立项 |

---

## 9. 验收门禁（机械判定）

```
[ ] L1 编译门：tsc --noEmit 0 error
[ ] L2 测试门：vitest run 通过率 ≥ 95%
[ ] L3 性能门：SSE P95 < 500ms（32 事件 100 任务并发 mock）
[ ] L4 安全门：0 hardcoded 端口 / 0 XSS / 0 注入 / 0 密钥泄露 / persist key 命名空间规范
[ ] L5 视觉门：3 视图模式截图 + 4 状态截图 + 视觉验收

[ ] BDD 场景 ≥ 3 per 模块（A-S1~4 / B-S1~7 / C-S1~3）= 14 BDD
[ ] Invariants ≥ 10（INV-001~010 强制，INV-011~012 建议）
[ ] E2E 场景 ≥ 4（E2E-001~004 强制，E2E-005~006 可选）
[ ] DELTA ONLY 验证：spec.md 不重复 16/11/09/18 已定义内容（仅引用路径）
[ ] 7 维度 Reviewer 评分 ≥ 4.0
[ ] 单维度 ≥ 3.0
[ ] 安全 ≥ 4.0
[ ] DRIFT 0 严重
[ ] 25/25 验收清单全过
```

---

## 10. 风险与缓解

| # | 风险 | 等级 | 缓解 |
|---|------|:---:|------|
| R-1 | 16 重构破坏 05 后端契约 | 🟡 中 | 16 批次 B 4 任务保持 [BLOCKED-05]；21 mock 模式不依赖 05；queueApi 内部 fetch URL 集中管理 |
| R-2 | 多模块 SSE 命名空间冲突 | 🟡 中 | module 前缀（task_* / model_* / asset_* / diag_*）+ 通用 task.* 桥接；mock EventSource 测试覆盖 32 事件 |
| R-3 | 09 + 18 接入工作量大 | 🟡 中 | 范围限定为接入示例（不重写 09 + 18 业务逻辑）；09 Plan 已完成 + 18 已 Accept，标准化接入 1.5-2.5 天可控 |
| R-4 | 21 拖延其他 change 进度 | 🟢 低 | 21 可与 09 Implement 并行（前端 mock 模式，09 实施时不阻塞）|
| R-5 | 状态机无法覆盖新场景 | 🟢 低 | GenericTask 联合类型 + module-specific 字段 + canTransition 守卫 |
| R-6 | 持久化 key 冲突 | 🟢 低 | 命名空间 `amh-task-platform-{module}` + version=2 迁移；INV-009 验证 |
| R-7 | 性能（混合视图 200 任务 + 50 下载 + 100 诊断）| 🟡 中 | 视图过滤 + 虚拟滚动（参考 12-logs react-virtuoso 10K ≥ 55 FPS 模式；spec OOS §5 明确 ≤ 200 用原生 table）|
| R-8 | 视图模式切换 SSE 重连 | 🟢 低 | 视图模式仅切换 filter，不触发 SSE 重连；useTaskPlatformSse 仅按 active=true 订阅（INV-005 复用）|
| R-9 | 18 同步 emit 阻塞主线程 | 🟢 低 | 18 emit 已 Accept，21 仅消费不修改 18 实现；upsertDiagnosticCollect 走 store batch update |
| R-10 | 9 / 18 接入破坏向后兼容 | 🟡 中 | 09 / 18 已有 11 / 15 协调规范；21 接入为**消费方扩展**，不修改 09 / 18 API；16 'grouped' 模式完全向后兼容 |

---

## 11. 复用与前置引用（DELTA ONLY 关键路径汇总）

> 本 spec 不重复以下内容，仅引用路径供下游 contract-writer / planner 查阅。

### 11.1 16 已沉淀的可复用模式（核心复用 80%）

| 复用项 | 路径 | 复用方式 |
|--------|------|---------|
| 5 状态机 + 2 边界态 | [16 spec §6.1](../../../archive/done/16-bottom-panel-queue/specs/queue-view/spec.md) | canTransition 守卫复用 |
| 11 actions + 7 invariants | [16 domain-models §2](../../../archive/done/16-bottom-panel-queue/contracts/domain-models.md) | useTaskPlatformStore 17 actions 扩展 |
| 5 视图状态派生 | [16 design D7](../../../archive/done/16-bottom-panel-queue/design.md) | deriveTaskPlatformViewState 6 状态扩展 |
| 乐观更新 snapshot + rollback | [16 design D5](../../../archive/done/16-bottom-panel-queue/design.md) | INV-003 复用 |
| Zustand persist 模式 | [16 domain-models §3](../../../archive/done/16-bottom-panel-queue/contracts/domain-models.md) | useTaskPlatformSortStore 扩展 |
| 4 状态原型图 | [16 prototypes/queue-view.md](../../../archive/done/16-bottom-panel-queue/prototypes/queue-view.md) 图 A-E | TaskPlatformView 复用 |
| 8 SSE 事件 camelCase + snake_case 双解析 | [16 events.md §1](../../../archive/done/16-bottom-panel-queue/contracts/events.md) | 32 事件复用 |
| StatusBar 联动模式 | [16 spec S5](../../../archive/done/16-bottom-panel-queue/specs/queue-view/spec.md) | 复用 11 S3 模式 |
| 5 P0 闭环定义 | [16 closure-checklist.md §1](../../../archive/16-bottom-panel-queue/closure-checklist.md) | 21 closure 派生 |
| 10 风险登记 | [16 design §6](../../../archive/done/16-bottom-panel-queue/design.md) | 21 风险评估参考 |

### 11.2 11 协调规范（BottomPanel 5-Tab 共享）

| 规范 | 路径 | 21 应用 |
|------|------|--------|
| BottomPanelTab = 'queue' | [10-app-shell §5](../../../archive/done/10-app-shell/) | 复用（11 协调已锁）|
| 5 Tab 共享 UI 规范 | [11 state-card §1-2](../11-bottom-panel-shared/.state-card.md) | emoji 规范 + 空状态文案 + Zustand persist key 命名 |
| TabDataSource<T> 抽象 | [11 state-card §3](../11-bottom-panel-shared/.state-card.md) | 21 提供 taskPlatformDataSource: TabDataSource<GenericTask> |
| StatusBar 联动模式 | [15 archive](../../../archive/done/15-bottom-panel-problems/) | 复用 toggleBottomPanel + setActiveBottomPanelTab |

### 11.3 09 / 18 接入基线

| 项 | 路径 | 21 接入点 |
|----|------|----------|
| 09 模型下载字段 | [09 proposal §2.1 c7](../09-model-management/proposal.md) | ModelDownloadPayload (modelId / size / speed / ETA / checksum) |
| 09 下载端点 | [09 api-contracts §7.1](../09-model-management/contracts/api-contracts.md) | POST /api/v1/models/civitai/download |
| 09 下载任务派生 | [09 tasks §8.1.1-8](../09-model-management/tasks.md) | capability='model-download' + INSERT aigc_tasks |
| 18 emit 公共 API | [18 closure-checklist P0-2](../../../archive/done/18-diagnostic-issues-api/closure-checklist.md) | emit_diagnostic_issue() → 21 同步 upsertDiagnosticCollect |
| 18 列表端点 | [18 §1.1](../../../archive/done/18-diagnostic-issues-api/) | GET /api/diagnostics/issues |
| 18 复数 URL | [18 19 M1 迁移](../../../archive/done/18-diagnostic-issues-api/closure-checklist.md) | /api/diagnostics/* (非 /api/v1/*) |

### 11.4 module-integration v1.2（接入标准模板）

| 段 | 路径 | 21 queue-integration.md 对应段 |
|----|------|-------------------------------|
| §1 接入等级 | [module-integration v1.2 §1](../../../standards/module-integration.md) | §1 任务类模块默认 B 级（最低等级）|
| §2 ModuleDef 命名 | [module-integration v1.2 §2](../../../standards/module-integration.md) | §5 视图组件命名（TaskPlatformView）|
| §3 注册清单 | [module-integration v1.2 §3](../../../standards/module-integration.md) | 不重复（21 不注册新模块）|
| §4 ModuleConfigContribution | [module-integration v1.2 §4](../../../standards/module-integration.md) | 如需设置项贡献，引用 §4 |
| §5 接入状态跟踪 | [module-integration v1.2 §5](../../../standards/module-integration.md) | 21 不新增模块（接入标准，不注册）|
| §6 验证清单 | [module-integration v1.2 §6](../../../standards/module-integration.md) | 21 验证清单派生 |
| §7 响应式 + 紧凑 UI | [module-integration v1.2 §7](../../../standards/module-integration.md) | 5.6 视觉一致性约束引用 |
| §8 禁止行为 | [module-integration v1.2 §8](../../../standards/module-integration.md) | 21 不注册新模块，不涉及 §8 禁止项 |
| §9 V8 治理 | [module-integration v1.2 §9](../../../standards/module-integration.md) | 21 按 V8 11 phase 流水线执行 |

### 11.5 复用比例（量化）

| 维度 | 21 复用 16 / 11 / 09 / 18 / module-integration 比例 |
|------|--------------------------------------------------:|
| 数据模型 | 80%（GenericTask 在 16 Task 基础上扩展）|
| 状态机 | 100%（5 状态 + 2 边界态复用）|
| SSE 事件 | 25%（16 8 事件 × 1 module → 21 8 × 4 module = 32）|
| 视图状态派生 | 67%（16 4 状态 → 21 6 状态）|
| 持久化 | 80%（useQueueSortStore → useTaskPlatformSortStore）|
| 接入标准 | 100%（module-integration v1.2 范式复用）|
| StatusBar 联动 | 100%（11 S3 + 15 archive 复用）|
| **综合** | **~78%（量化复用 21 change 工作量大幅降低）**|

---

## 12. 变更记录

| 日期 | 版本 | 变更 | 作者 |
|------|------|------|------|
| 2026-07-13 | 1.0 | 初稿 — 12 段（10 段 + 复用引用段 + 复用比例量化）+ 14 BDD 场景（4+7+3）+ 12 INV（10 强制 + 2 建议）+ 6 E2E（4 强制 + 2 可选）+ 78% 复用量化 | spec-writer (V9.3 委派) |

---

> **移交下游**: fullstack-contract-writer（产出 `docs/standards/queue-integration.md` 5 段必含 + `contracts/domain-models.md` + `contracts/events.md` 32 事件 + `contracts/validation-rules.md` 4 module 状态机 + contract test 骨架）。
> **🛑 实施必须等用户审批 Spec + 09 Plan/Implement 进度 + 18 Accept 状态确认**。
