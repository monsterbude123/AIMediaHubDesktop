---
layer: fact
---

# 21 — 队列平台（多模块基座）

> **版本**: v1.0.0
> **日期**: 2026-07-13
> **状态**: ✅ **Accept 4.04/5.00 CONDITIONAL PASS**（2026-07-13，22 [NOW] 任务 100% + 178/178 单元测试 + 0 硬门禁触发 + 16 章节 DRIFT 100% 对齐）
> **项目级标准**: [standards/queue-integration.md](../standards/queue-integration.md)（947 行 / 9 段 / 5 段必含）
> **归档位置**: [archive/done/21-queue-platform/](../archive/done/21-queue-platform/)
> **父变更**: 03-06-bottom-panel-queue ✅ Accept（78% 复用基线）· 11-bottom-panel-shared ✅ Intake（BottomPanel 5-Tab 协调）
> **消费方**: 03-02-model-management（21 接入示例：ModelDownloadPayload）· 00-03-diagnostic-issues-api（21 接入示例：DiagnosticCollectPayload）· 02-asset-management（upsertAssetProcess）
> **关联**: [spec.md](../archive/done/21-queue-platform/specs/queue-platform/spec.md) · [design.md](../archive/done/21-queue-platform/design.md) · [closure-checklist.md](../archive/done/21-queue-platform/closure-checklist.md) · [acceptance-scorecard-2026-07-13.md](../archive/done/21-queue-platform/acceptance-scorecard-2026-07-13.md) · [queue-integration.md](../standards/queue-integration.md)

---

## §0 摘要

- **功能**: 队列平台（多模块基座）— GenericTask 联合类型（4 Kind 判别）+ 32 SSE 事件命名空间 + 17 actions + 3 视图模式 + 09/18/02 接入示例
- **职责**: 4 module（task / model / asset / diagnostic）共享 store + 差异化 Payload + 跨 module 隔离 + EVENT_ALIAS 桥接（camelCase ↔ snake_case）+ 持久化 v1→v2 迁移
- **状态**: 📦 **Phase 9 Archive（Accept ✅ 4.04/5.00, 2026-07-13）**（22/22 [NOW] 任务 100% + 178 单元测试全绿 + tsc 0 + 12 INV + 16 章节 DRIFT 100% 对齐 + 0 硬门禁触发 + 1 P1 + 5 P2/P3 已知遗留）
- **DoD**: 22 任务完成 + 178 测试 + 4 module × 8 SSE 事件 = 32 + 17 actions + 12 INV + 09/18/02 接入示例
- **复用**: 16 沉淀 5 emoji + 4 批量按钮 + 11 actions + 乐观更新 + Zustand 双 store + persist v1→v2 迁移（78% 复用率）

> **何时读**: 接入新任务类模块 / 写 SSE 多 module 路由 / 写跨 module 批量 / 写持久化迁移 / 写乐观更新
> **不读**: 写资产管理 CRUD / 标签维度 / 诊断问题面板（这些模块与队列平台独立）| [返回 INDEX](../INDEX.md)

---

## §1 能力清单

| # | Capability | 实现位置 | 状态 |
|:-:|-----------|---------|:--:|
| **C1** | GenericTask 联合类型（4 Kind 判别：task/model/asset/diagnostic） | `src/shared/queue/types.ts:15` | ✅ |
| **C2** | 32 SSE 事件命名空间（4 module × 8 + EVENT_ALIAS 桥接） | `src/shared/queue/eventAliases.ts:14-143` | ✅ |
| **C3** | useTaskPlatformStore 17 actions（11 沿用 + 6 跨 module） | `src/stores/taskPlatformStore.ts:36-60` | ✅ |
| **C4** | useTaskPlatformSortStore v2 + migrate 函数（v1→v2 持久化迁移） | `src/stores/taskPlatformSortStore.ts:82-95` | ✅ |
| **C5** | TaskPlatformView 3 视图模式（grouped/switcher/mixed，切换无 SSE 重连） | `src/shared/queue/viewState.ts` | ✅ |
| **C6** | 6 视图状态派生（per-module × 4 + 整体 × 4） | `src/shared/queue/viewState.ts` + `viewState.test.ts` | ✅ |
| **C7** | 12 不变式（INV-001~INV-012，10 强制 + 2 建议） | `src/shared/queue/invariants.ts:16-19` | ✅ |
| **C8** | 09 接入示例：ModelDownloadPayload + useModelDownloadQueue | `src/hooks/useModelDownloadQueue.ts` | ✅ |
| **C9** | 18 接入示例：DiagnosticCollectPayload + useDiagnosticCollectQueue | `src/hooks/useDiagnosticCollectQueue.ts` | ✅ |
| **C10** | 02 接入示例：upsertAssetProcess（AssetProcessPayload） | `src/stores/taskPlatformStore.ts:389-414` | ✅ |

---

## §2 架构图（多模块基座 + 双 store + SSE 命名空间）

```
┌──────────────────────────────────────────────────────────────────────────────┐
│              AIGC Media Hub v3 — 队列平台（多模块基座）                    │
│                                                                              │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │  4 module 共享 useTaskPlatformStore + 17 actions                      │   │
│  │  ┌────────┐  ┌────────┐  ┌────────┐  ┌────────┐                  │   │
│  │  │ task   │  │ model  │  │ asset  │  │diagnos │  ← 4 Kind 判别     │   │
│  │  │ module │  │ module │  │ module │  │ module │    GenericTask     │   │
│  │  └───┬────┘  └───┬────┘  └───┬────┘  └───┬────┘    联合类型       │   │
│  │      └───────────┴───────────┴───────────┘                          │   │
│  │                       ↓                                              │   │
│  │  ┌────────────────────────────────────────────────────┐             │   │
│  │  │  useTaskPlatformStore (17 actions)                  │             │   │
│  │  │  - 11 沿用（fetchTasks/upsertTask/batchUpdate/...）│             │   │
│  │  │  - 6 跨 module（getTasksByModule/batchCancel/...） │             │   │
│  │  └────────────┬───────────────────────────────────────┘             │   │
│  │               ↓                                                      │   │
│  │  ┌────────────────────────────────────────────────────┐             │   │
│  │  │  useTaskPlatformSortStore v2 (persist)              │             │   │
│  │  │  - 命名空间: amh-task-platform (v2)                 │             │   │
│  │  │  - migrate v1 (amh-queue-filter) → v2              │             │   │
│  │  └────────────────────────────────────────────────────┘             │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                       ↑                                                      │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │  useTaskPlatformSse 钩子（64 监听 + EVENT_ALIAS 桥接）              │   │
│  │  - 4 module × 16 = 64 listener                                       │   │
│  │  - camelCase (前端) ↔ snake_case (后端) 双向桥接                    │   │
│  │  - INV-002 SSE 重连退避 + INV-004 事件去重                           │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                       ↑                                                      │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │  32 SSE 事件命名空间（4 module × 8）                                  │   │
│  │  - task.* 8 事件 (task:created/updated/progress/done/... )           │   │
│  │  - model.* 8 事件 (model:download-progress/install/...)              │   │
│  │  - asset.* 8 事件 (asset:scan/process/thumbnail/...)                │   │
│  │  - diagnostic.* 8 事件 (diagnostic:collect/issue/...)               │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
│  接入示例（消费方扩展，0 修改原 API）:                                       │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐           │
│  │ 09-model-mgmt   │  │ 18-diagnostic   │  │ 02-asset-mgmt   │           │
│  │ useModelDlQueue │  │ useDiagCollectQ │  │ upsertAssetProc │           │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘           │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## §3 复用基线（78% 复用 16 archive）

| 维度 | 16 沉淀 | 21 复用/扩展 | 复用率 |
|------|---------|------------|:----:|
| **5 emoji 状态视觉** | 7 emoji（🔄/⏳/✅/❌/⏸/🚫/⟳）| 100% 复用 + 4 module 视觉 | ✅ 100% |
| **4 批量按钮** | 暂停/取消/重试/清除 | 100% 复用 | ✅ 100% |
| **11 actions** | 基础 CRUD + 乐观更新 | 100% 复用 | ✅ 100% |
| **乐观更新** | snapshot + rollback | 100% 复用 | ✅ 100% |
| **Zustand 双 store** | 业务态 + 偏好态 | 100% 复用 + 持久化 v2 | ✅ 100% |
| **persist 命名空间** | amh-queue-filter v1 | 100% 复用 + migrate v1→v2 | ✅ 100% |
| **SSE 模式** | 8 事件 + 7 lifecycle | 扩展 32 事件（4 module）+ 64 listener | 🆕 +300% |
| **7 状态机** | 5 状态 + canTransition | 100% 复用 + +cancelling 边界态 | ✅ 100% |
| **UI 容器** | BottomPanelQueueView | 100% 复用（不重画） | ✅ 100% |
| **跨 module 隔离** | — | 🆕 新增（INV-008 handleTaskUpsert expectedModule 检查）| 🆕 |
| **GenericTask 联合类型** | — | 🆕 新增（4 Kind 判别 + 4 Payload）| 🆕 |
| **3 视图模式** | — | 🆕 新增（grouped/switcher/mixed）| 🆕 |

**综合复用率**: 78%（5 emoji + 4 批量按钮 + 11 actions + 乐观更新 + SSE + Zustand 双 store + persist 命名空间全部继承；新增 4 module × 8 事件 + 3 视图模式 + 联合类型）

---

## §4 INV 清单（12 个不变式）

| # | 不变式 | 实现位置 | 强制? |
|:-:|--------|---------|:----:|
| **INV-001** | GenericTask 4 Kind exhaustive 编译 | `src/shared/queue/types.ts` | 🟢 强制 |
| **INV-002** | SSE 重连退避（指数退避 + jitter） | `src/hooks/useTaskPlatformSse.ts` | 🟢 强制 |
| **INV-003** | 乐观更新 snapshot + rollback | `src/stores/taskPlatformStore.ts:201-211` | 🟢 强制 |
| **INV-004** | SSE 事件去重（同 task.id + 同状态） | `src/hooks/useTaskPlatformSse.ts` | 🟢 强制 |
| **INV-005** | 视图过滤 P95 < 500ms 性能预算 | `src/shared/queue/viewState.ts` | 🟢 强制 |
| **INV-006** | 状态机 canTransition 守卫 | `src/shared/types/taskStateMachine.ts` | 🟢 强制 |
| **INV-007** | 3 视图模式可切换无 SSE 重连 | `src/hooks/useTaskPlatformSse.ts:337` | 🟢 强制 |
| **INV-008** | 4 状态组件 empty/skeleton/error/ready 互斥 | `src/shared/queue/viewState.ts` | 🟢 强制 |
| **INV-009** | 持久化命名空间 `amh-task-platform` v2 + migrate | `src/stores/taskPlatformSortStore.ts:120+` | 🟢 强制 |
| **INV-010** | 4 module 命名空间互斥（INV-008 跨 module 隔离） | `src/hooks/useTaskPlatformSse.ts:134-140` | 🟢 强制 |
| **INV-011** | 09 API 不修改（消费方扩展） | grep 验证 09 archive | 🟢 建议 |
| **INV-012** | model.* SSE 正确路由到 21 store | `src/hooks/useTaskPlatformSse.ts` | 🟢 建议 |

---

## §5 已知遗留（6 工单 V1）

| # | 工单 | 严重度 | 影响 | V1 修复建议 |
|---|------|:-----:|------|-----------|
| **V1-1** | 重写 21 合同测试骨架（`queueApi` → `taskPlatformApi`，`eventNamespaces` → `eventAliases`）| 🔴 P1 | 41 合同测试失败 | 委派 contract-writer 重写 3 文件 |
| **V1-2** | 修复 vite alias（vitest.config.ts 加 `docs/` 映射）| 🟡 P2 | 1 套件错误 | 委派 implementer 修 vitest.config |
| **V1-3** | 项目级 `.eslintrc` + lint script | 🟡 P2 | 跨 change | 跨 change implementer |
| **V1-4** | 6 E2E 测试（playwright 3 视图模式 + 状态机 + 跨 module 批量）| 🟢 P3 | V1 OPTIONAL | 委派 implementer |
| **V1-5** | 1000 task 渲染 + SSE 高频事件压测 | 🟢 P3 | V1 OPTIONAL | 委派 implementer |
| **V1-6** | 视觉验收（3 视图模式截图 + 跨浏览器兼容）| 🟢 P3 | V1 OPTIONAL | 委派 implementer |

> **0 阻塞 Accept** — 6 项均为非阻塞遗留（1 P1 + 2 P2 + 3 P3）。

---

## §6 接入指引（新增模块如何接入）

### 6.1 4 步接入流程

```
新增任务类模块接入队列平台
  │
  ├── 步骤 1: 定义 Payload 接口
  │     └── src/shared/queue/payloads/{yourModule}.ts
  │          - 继承 TaskPayload 基类
  │          - 添加 moduleKind 判别字段
  │
  ├── 步骤 2: 注册 SSE 事件命名空间
  │     └── src/shared/queue/eventAliases.ts
  │          - 添加 {yourModule}.* 8 事件（camelCase + snake_case）
  │          - 注册 EVENT_ALIAS 桥接
  │
  ├── 步骤 3: 实现模块专属 upsert 入口
  │     └── src/stores/taskPlatformStore.ts:389-414 范式
  │          - upsertYourModuleTask(task)
  │          - validate (sanitizeGenericTask)
  │
  └── 步骤 4: 暴露 hook（可选）
        └── src/hooks/useYourModuleQueue.ts
             - 订阅 useTaskPlatformStore.filterByModule('yourModule')
             - 暴露 useYourModuleQueue() hook 给 UI
```

### 6.2 必须遵守的 5 段必含（来自 [queue-integration.md §1-§5](../standards/queue-integration.md)）

1. **5 emoji 视觉**（`statusEmoji.ts`）— 复用 7 emoji（反模式：禁止自定义状态色，详见 [queue-integration.md §8.1](../standards/queue-integration.md)）
2. **4 批量按钮**（`batchActions.ts`）— 暂停/取消/重试/清除
3. **乐观更新**（`optimisticUpdate` + `rollbackUpdate`）— snapshot 模式
4. **SSE 命名空间**（`eventAliases.ts`）— 4 module × 8 = 32 事件
5. **持久化 v1→v2 迁移**（`migrate.ts`）— 命名空间 `amh-task-platform`

### 6.3 禁止行为

> 反模式清单详见 [queue-integration.md §8.1](../standards/queue-integration.md)（禁止自定义状态 emoji、跨 module 批量操作等）

- ❌ 禁止修改 09/18/02 原 API（21 是消费方扩展，零修改）
- ❌ 禁止直接操作 taskPlatformStore（必须走 actions）
- ❌ 禁止跨 module 跨 store 共享状态（必须经 INV-008 严格隔离，详见 [queue-integration.md §8.1](../standards/queue-integration.md)）

---

> **实施质量**: ⭐⭐⭐⭐ (4/5) | **归档日期**: 2026-07-13 | **归档人**: doc-updater (V9.3 委派) | **下一步**: V1 阶段按 §5 修复 6 工单
