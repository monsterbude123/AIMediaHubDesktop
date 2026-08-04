---
layer: fact
---

# 队列平台接入标准 v1.0

> **项目级标准**: 本文件从 [03-05-queue-platform Contract 阶段](file:///d:/workspace/ai-dev/AIGCMediaDesktop/docs/archive/done/21-queue-platform/) 提炼（2026-07-13）— 所有「任务类模块」接入队列平台的事实唯一源
> **目的**: 任务类模块（涉及 pending/running/paused/completed/failed/cancelled 状态、需要进度更新、需要乐观更新、需要批量操作的异步任务）按统一模式接入项目队列平台，防止不同模块各自实现导致的 UI 不一致、SSE 冲突、状态机漂移。
> **适用范围**: 后续所有接入 BottomPanel 队列 Tab 的模块（03-02 模型下载、01-03 资产处理、00-03 诊断采集、V2+ 视频转码/AI 推理…）
> **创建日期**: 2026-07-13（基于 03-06-bottom-panel-queue 批次 A 全闭环 + 03-05-queue-platform Contract 阶段）
> **战略定位**: 16 沉淀的 5 emoji + 4 批量按钮 + 乐观更新 + SSE 兼容 + 双 store 拆分的项目级标准化
> **事实来源**: 03-06-bottom-panel-queue 批次 A 4.27/5.0 APPROVE（[archive](file:///d:/workspace/ai-dev/AIGCMediaDesktop/docs/archive/done/16-bottom-panel-queue/)）+ 03-05-queue-platform Contract 阶段产出

---

## §0 阅读路径

| 你想了解… | 看这段 |
|----------|------|
| 队列平台整体设计模式与组件拆分 | §1 |
| GenericTask 联合类型 + 4 Kind 字段差异 | §2 |
| 5 状态机 + 2 边界态 + canTransition 守卫 | §3 |
| 32 SSE 事件命名空间 + camelCase/snake_case 兼容 | §4 |
| TaskPlatformView 组件 + 3 视图模式 + 状态派生 | §5 |
| 09/18 接入示例（Before/After 对比） | §6 |
| 后续模块接入清单 + 验证项 | §7 |
| 禁止行为 + 后续演进 | §8 |

---

## §1 核心设计模式

> **5 大设计模式统一**: 5 emoji + 4 批量按钮 + 乐观更新 + Zustand 双 store 拆分 + persist 命名空间规范。后续任务类模块必须按此模式接入，禁止另起炉灶。

### 1.1 5 emoji 状态视觉统一（跨 4 module 复用）

| 状态 | emoji | Tailwind 颜色 token | 含义 | 跨 module 一致性 |
|------|-------|---------------------|------|:---------------:|
| `pending` | ⏳ | `text-muted-foreground` | 等待中 | ✅ |
| `running` | 🔄 | `text-blue-500` | 进行中 | ✅ |
| `paused` | ⏸ | `text-yellow-500` | 已暂停 | ✅ |
| `completed` | ✅ | `text-green-500` | 已完成 | ✅ |
| `failed` | ❌ | `text-red-500` | 失败 | ✅ |
| `cancelled` | 🚫 | `text-muted-foreground` | 已取消 | ✅ |
| `cancelling`（过渡）| ⟳ | `text-orange-500 animate-spin` | 取消中 | ✅ |

**强制规则**：

**实现参考**：

### 1.2 4 批量按钮（跨 module 复用，语义按 module 解释）

| 按钮 | 启用条件 | 跨 module 语义 |
|------|---------|---------------|
| ⏸ 暂停全部 | `running.length > 0` | task 暂停 / model 暂停下载 / asset 暂停扫描 / diagnostic 暂停采集 |
| 🚫 取消全部 | `pending + running + paused.length > 0` | 同上（**单 module 内**启用，跨 module 不混用）|
| 🔄 重试失败项 | `failed.length > 0` | 各 module 独立触发 retry 端点 |
| 🗑 清除已完成 | `completed + cancelled.length > 0` | 各 module 独立清理 |

**强制规则**：

### 1.3 乐观更新（snapshot + rollback，跨 module 复用）

**强制规则**：

### 1.4 Zustand 双 store 拆分（数据 vs 偏好，跨 module 复用）

| Store | 职责 | 持久化 | 大小约束 |
|-------|------|:------:|---------|
| `useTaskPlatformStore` | 任务数据 + 操作 actions | ❌（数据权威源是后端）| `tasks.size ≤ 200`（spec §2.5）|
| `useTaskPlatformSortStore` | 排序/过滤/分组/视图模式 + setter | ✅（Zustand persist `amh-task-platform` v2）| 单条 JSON ≤ 5KB |

**强制规则**：

### 1.5 persist 命名空间规范

**强制规则**：

## §2 数据模型（GenericTask<TaskKind, TaskPayload> 联合类型）

> **设计目标**: 用 TypeScript 判别联合（discriminated union）实现「4 module 共享 store + 差异化 payload」的目标，编译时通过 exhaustive switch 强制类型安全。

### 2.1 TaskKind 联合类型（4 Kind 枚举）

**强制规则**：

### 2.2 BaseTask 通用字段（4 Kind 共享）

### 2.6 持久化字段

### 2.7 字段差异表（4 Kind 对照）

| 字段 | task | model | asset | diagnostic |
|------|:----:|:-----:|:-----:|:----------:|
| `id` | ✅ | ✅ | ✅ | ✅ |
| `name` | ✅ | ✅ | ✅ | ✅ |
| `status` | ✅ | ✅ | ✅ | ✅ |
| `progress` | ✅ | ✅ | ✅ | ✅ |
| `createdAt` | ✅ | ✅ | ✅ | ✅ |
| `priority` | ✅ | ✅ | ✅ | ✅ |
| `errorMessage` | ✅ | ✅ | ✅ | ✅ |
| `payload.name` | ✅ | — | — | — |
| `payload.model` | ✅ | — | — | — |
| `payload.modelId` | — | ✅ | — | — |
| `payload.size` | — | ✅ | — | — |
| `payload.downloaded` | — | ✅ | — | — |
| `payload.speed` | — | ✅ | — | — |
| `payload.eta` | — | ✅ | — | — |
| `payload.checksum` | — | ✅ | — | — |
| `payload.targetPath` | — | ✅ | — | — |
| `payload.filePath` | — | — | ✅ | — |
| `payload.totalBytes` | — | — | ✅ | — |
| `payload.processedBytes` | — | — | ✅ | — |
| `payload.chunkIndex` | — | — | ✅ | — |
| `payload.totalChunks` | — | — | ✅ | — |
| `payload.issueId` | — | — | — | ✅ |
| `payload.level` | — | — | — | ✅ |
| `payload.source` | — | — | — | ✅ |
| `payload.contextJson` | — | — | — | ✅ |

---

## §3 状态机（5 状态 + 2 边界态 + canTransition 守卫）

> **5 状态 + 2 边界态 = 7 状态，跨 4 module 复用同一矩阵**。`cancelling` 是 21 新增的边界态（处理 API 调用期间的过渡态）。

### 3.1 7 状态语义

| 状态 | 含义 | 进入条件 | 离开条件 |
|------|------|---------|---------|
| `pending` ⏳ | 等待中 | 任务创建（API POST）| API 接受 → running；用户取消 → cancelled |
| `running` 🔄 | 进行中 | pending → running（SSE 推送）| 自然完成 → completed；失败 → failed；用户取消 → cancelling；用户暂停 → paused |
| `paused` ⏸ | 已暂停 | running → paused（用户操作）| 用户恢复 → running；用户取消 → cancelled |
| `completed` ✅ | 已完成 | 任务自然完成 | 终态 |
| `failed` ❌ | 失败 | 任务异常失败 | 用户重试 → pending |
| `cancelled` 🚫 | 已取消 | 用户取消 + SSE 确认 | 终态 |
| `cancelling` ⟳ | 取消中 | 用户点击取消（立即）| SSE 确认 → cancelled |

### 3.2 合法转换矩阵（跨 module 复用）

| From \ To | pending | running | paused | completed | failed | cancelled | cancelling |
|-----------|:------:|:------:|:------:|:---------:|:-----:|:--------:|:----------:|
| **pending** | — | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **running** | ❌ | — | ✅ | ✅ | ✅ | ✅ | ✅ |
| **paused** | ✅ | ✅ | — | ❌ | ❌ | ✅ | ❌ |
| **completed** | ❌ | ❌ | ❌ | — | ❌ | ❌ | ❌ |
| **failed** | ✅ | ❌ | ❌ | ❌ | — | ❌ | ❌ |
| **cancelled** | ❌ | ❌ | ❌ | ❌ | ❌ | — | ❌ |
| **cancelling** | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | — |

**21 相对 16 的差异**：
- 新增 `cancelling` 列（pending/running → cancelling → cancelled）
- `paused → cancelling` ❌（21 不允许：paused 状态直接 cancelled，无需 cancelling 过渡）

## §4 SSE 事件（32 事件命名空间 + camelCase/snake_case 兼容）

> **32 事件 = 4 module × 8 事件**。每个 module 沿用 16 8 事件模式：`created` / `progress` / `status` / `completed` / `failed` / `cancelled` / `paused` / `batch-update`。

### 4.1 8 事件类型（每 module 复用）

| # | 事件类型 | 触发时机 | Payload 关键字段 |
|---|---------|---------|----------------|
| 1 | `created` | 任务创建（API POST 后）| taskId, status='pending', name, model, priority, createdAt |
| 2 | `progress` | 进度更新（Worker 推送）| taskId, progress (0-100) |
| 3 | `status` | 通用状态变更 | taskId, status |
| 4 | `completed` | 任务成功完成 | taskId, status='completed', resultAssetId?, completedAt |
| 5 | `failed` | 任务失败 | taskId, status='failed', errorMessage, completedAt |
| 6 | `cancelled` | 任务已取消 | taskId, status='cancelled' |
| 7 | `paused` | 任务已暂停（21 扩展）| taskId, status='paused' |
| 8 | `batch-update` | 批量更新（多任务）| tasks: Task[] |

### 4.2 32 事件命名空间（4 module × 8 事件）

| module | 8 事件 | 命名空间前缀 |
|--------|-------|------------|
| **task** | `task.created` / `task.progress` / `task.status` / `task.completed` / `task.failed` / `task.cancelled` / `task.paused` / `task.batch-update` | `task.` |
| **model** | `model.created` / `model.progress` / `model.status` / `model.completed` / `model.failed` / `model.cancelled` / `model.paused` / `model.batch-update` | `model.` |
| **asset** | `asset.created` / `asset.progress` / `asset.status` / `asset.completed` / `asset.failed` / `asset.cancelled` / `asset.paused` / `asset.batch-update` | `asset.` |
| **diagnostic** | `diagnostic.created` / `diagnostic.progress` / `diagnostic.status` / `diagnostic.completed` / `diagnostic.failed` / `diagnostic.cancelled` / `diagnostic.paused` / `diagnostic.batch-update` | `diagnostic.` |

### 4.3 camelCase + snake_case 兼容

> 与 [16 events.md §2.2](../archive/done/16-bottom-panel-queue/contracts/events.md) 兼容：后端可推送 snake_case（如 `task_created`），前端 EventSource listener 同时监听两种格式。

**强制规则**：

## §5 UI 组件（TaskPlatformView + 3 视图模式 + 状态派生）

> **核心组件**: `<TaskPlatformView />`（替代 16 `<BottomPanelQueueView />`），3 视图模式（grouped/switcher/mixed），5 emoji + 4 批量按钮复用。

### 5.2 3 视图模式

| 模式 | 描述 | 启用条件 | 持久化字段 |
|------|------|---------|----------|
| **`grouped`**（默认）| 按 module 分组显示（4 个分组，每个分组按 sortBy 排序）| 默认 | `useTaskPlatformSortStore.viewMode='grouped'` |
| **`switcher`** | 顶部 module 切换器选择 module，渲染该 module 全部任务 | 顶部 `<ModuleSwitcher />` 选择 | `useTaskPlatformSortStore.module` |
| **`mixed`** | 全部 task 平铺，按 sortBy 排序，emoji 旁显示 module tag | 用户主动切换 | `useTaskPlatformSortStore.viewMode='mixed'` |

**强制规则**：

### 5.4 4 批量按钮启用规则

### 5.7 视觉一致性约束

| 项 | 规范 | 强制 |
|---|------|:----:|
| 字体 | `text-xs` (12px) / `text-sm` (14px) | ✅ |
| 行高 | `h-7` (28px) / 列表行高 ≤ 40px | ✅ |
| 边框 | `border-b border-border/30` | ✅ |
| 进度条 | shadcn/ui `<Progress value={...} className="h-1.5" />` | ✅ |
| 状态 emoji 颜色 | Tailwind token（不写 hex）| ✅ |
| module tag | `viewBox 12×12` + Lucide 图标 | ✅ |

---

## §6 接入示例（09 模型下载 + 18 诊断采集）

> **验证标准可执行性**: 09 + 18 已按 21 接入标准实施，作为后续 task 类模块的参考实现。

**09 模型下载接入**（Before → After）：原本 `useModelDownloadStore` 独立维护 downloads 列表、不出现在 BottomPanel Queue Tab；接入 21 后改为 `useTaskPlatformStore.upsertTask({ moduleKind: 'model', payload: { modelId, size, downloaded, speed, eta, checksum, targetPath } })`，下载进度走 32 事件命名空间的 `model.progress` / `model.completed` / `model.failed`，复用 4 批量按钮（暂停全部下载 / 取消全部 / 重试失败 / 清除已完成）。

**18 诊断采集接入**（Before → After）：原本 SQLite `diagnostic_issues` 表持久化但无前端队列显示；接入 21 后 18 emit 同步触发 `useTaskPlatformStore.upsertTask({ moduleKind: 'diagnostic', status: 'completed', payload: { issueId, level, source, contextJson } })`，瞬时完成的诊断事件在 Queue Tab 可见，与 15 Problems Tab 共存（不替代）。

**完整迁移报告**: `docs/archive/done/21-queue-platform/reports/c-migration-report.md`（V1 阶段产出，placeholder）

## §7 接入清单 + 验证项

> **后续 task 类模块接入时必查清单**（V8 §6 验证清单模式）。

### 7.1 接入清单（10 项必查）

模块路径在 `src/modules/{name}/`；扩展 `TaskKind` 联合类型；定义差异化 Payload 接口；17 actions 复用（upsertTask / batchUpdate / optimisticUpdate / rollbackUpdate / setSseConnected / clearCompleted / removeTask / reset / fetchTasks / cancelTask / retryTask / pauseTask + 6 新增）；32 SSE 事件命名空间扩展（`{kind}.created / .progress / .status / .completed / .failed / .cancelled / .paused / .batch-update`）；5 emoji + 4 批量按钮完全沿用；persist key 用 `amh-task-platform-{kind}`；视图模式持久化兼容；3 视图模式（grouped/switcher/mixed）；6 视图状态派生（per-module loading/empty/error/ready + 整体聚合）。

### 7.2 验证清单（实施后必查）

tsc --noEmit 0 error（联合类型 exhaustive 通过）；vitest 通过率 ≥ 95%；mock EventSource 32 事件订阅测试覆盖；5 状态机 canTransition 跨 module 测试；乐观更新 snapshot + rollback 测试；persist v1→v2 迁移测试；视图模式切换不触发 SSE 重连；切 Tab 关闭 SSE（INV-005）；P95 < 500ms 性能测试（100 任务 + 32 事件）；视觉验收（3 视图 + 4 状态 + module tag 一致性）。

### 7.3 接入路径示例

后续 task 类模块（如 V2 视频转码）接入步骤：

---

## §8 禁止行为 + 后续演进

### 8.1 禁止行为清单

| 禁止 | 替代 | 原因 |
|------|------|------|
| 跨 module 批量操作（暂停 task + 取消 model-download）| 各 module 独立操作 | NG-5 语义不同 |
| 单一格式 SSE 事件（仅 camelCase 或仅 snake_case）| 双格式兼容 | 16 已有兼容层 |
| 引入新依赖（如 redux-saga / rxjs）| 用现有 Zustand + EventSource | NG-3 |
| 任务数据 persist 到 localStorage | 仅偏好 persist | 11 协调规范 |
| 修改 5 emoji 视觉 | 完全沿用 | 跨 module 一致性 |
| module-specific 状态机 | 跨 module 共享 7 状态 | INV-006 复用 |
| 视图模式影响 SSE 订阅状态 | 仅切换 filter | INV-005 复用 |
| 命名空间冲突（如 `task.*` 推到 `model.*`）| moduleKind 判别 | INV-008 + INV-010 |
| 单一 localStorage key（如 `queueFilter`）| 命名空间 `amh-task-platform-{kind}` | INV-009 |
| 视图派生引入第 5 状态 | 4 状态互斥 | INV-007 复用 |

## §9 验收门禁（机械判定）

| 门禁 | 判定标准 | 阻断级别 |
|------|----------|:--------:|
| 5 emoji 一致性 | 所有任务类模块的 status badge 用 `STATUS_EMOJI` token | 🔴 阻断 |
| 4 批量按钮顺序 | 暂停 → 取消 → 重试 → 清除（固定） | 🔴 阻断 |
| Zustand 双 store 拆分 | `useTaskPlatformStore`（不持久化）+ `useTaskPlatformSortStore`（持久化）| 🔴 阻断 |
| persist 命名空间 | 所有 key 以 `amh-task-platform-` 前缀 | 🔴 阻断 |
| canTransition 守卫 | 跨 module 状态机非法转换抛出错误 | 🔴 阻断 |
| 乐观更新失败回滚 | snapshot 在 optimisticUpdate 前保存；API 失败必 rollback | 🔴 阻断 |
| 32 事件命名空间 | `{kind}.{event}` 格式（camelCase + snake_case 双兼容） | 🔴 阻断 |
| 视图派生 4 状态互斥 | loading / empty / error / ready 互斥（INV-007）| 🟡 推荐 |
| tsc 0 error | 联合类型 exhaustive switch 全覆盖 | 🔴 阻断 |
| vitest ≥ 95% 通过 | 32 事件 mock + canTransition + snapshot 测试 | 🔴 阻断 |

---

## §10 变更记录

| 日期 | 版本 | 变更 | 作者 |
|------|------|------|------|
| 2026-07-13 | 1.0 | 初稿 — 10 段（§0-§9 + 变更记录）+ 5 段必含（设计模式/数据模型/状态机/SSE/UI）+ 09/18 接入示例 + 接入清单 10 项 + 验证清单 10 项 + 禁止清单 10 项 | contract-writer (V9.3 委派) |
