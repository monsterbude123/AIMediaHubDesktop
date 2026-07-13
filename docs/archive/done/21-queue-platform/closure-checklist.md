# 21-queue-platform — Closure Checklist (V8 5.6)

> **Change**: 21-queue-platform | **阶段**: 5.6 Closure-Define | **日期**: 2026-07-13
> **前置**: [tasks.md](tasks.md) 26 任务（22 [NOW] + 4 [OPTIONAL]）/ 8 阶段 | [design.md](design.md) 845 行 / 10 决策
> **状态**: 📋 **P0 5 项已定义 + P1 3 项已定义 + BLOCKED 4 项已声明**，等待 implementer 启阶段 1-7 [NOW]
> **关联**: [proposal.md](proposal.md) · [spec.md](specs/queue-platform/spec.md) · [contracts/](contracts/) · [queue-integration.md](../../standards/queue-integration.md) · [.state-card.md](.state-card.md)

---

## §0 阅读路径

| 你想了解… | 看这段 |
|----------|------|
| 必闭环的 5 个 P0 任务集 | §1 |
| 应闭环的 3 个 P1 任务集 | §2 |
| 4 个 BLOCKED 闭环定义（05/V2 阶段）| §3 |
| 阶段验收门禁 | §4 |
| 与 16 closure-checklist 差异 | §5 |

---

## §1 P0 必闭环（5 项，对应 22 [NOW] 任务核心集）

> **P0 定义**：缺一项则 21 不能 Accept。涉及 22 [NOW] 任务中的 18 个核心任务，覆盖多模块基座 + SSE 命名空间 + UI 视图 + 09 接入示例 + 测试 + DOC SYNC 全链路。

### CL-001: 多模块基座 + GenericTask 联合类型（T-01~T-04, 阶段 1, 1.0d）

| 字段 | 内容 |
|------|------|
| **任务** | T-01 GenericTask 联合类型 + 4 Kind 判别 + T-02 7 状态机 + T-03 EVENT_ALIAS 32 条映射 + T-04 Zustand useTaskPlatformStore 雏形 |
| **契约** | [contracts/domain-models.md §1-§2](contracts/domain-models.md) + [contracts/validation-rules.md §2.1](contracts/validation-rules.md) + [contracts/events.md §1.5](contracts/events.md) |
| **INV 验证** | INV-001 (exhaustive 编译) + INV-006 (状态机 canTransition) + INV-009 (持久化命名空间) + INV-010 (SSE 命名空间无冲突) |
| **测试要求** | TDD 8+ cases / pnpm tsc --noEmit 0 errors / pnpm lint 0 warnings / 字段对齐 domain-models §2.1-§2.4 |
| **失败判定** | GenericTask 4 Kind 不 exhaustive / 状态机越界 / EVENT_ALIAS 缺映射 / 持久化 key 冲突 |
| **实施范围** | src/shared/queue/types.ts + eventAliases.ts + stateMachine.ts + stores/taskPlatformStore.ts |
| **mock-first** | ✅ 不依赖 05/09/18 后端实跑 |

### CL-002: SSE 多模块适配（T-05~T-07, 阶段 2, 1.0d）

| 字段 | 内容 |
|------|------|
| **任务** | T-05 32 事件命名空间 + T-06 useTaskPlatformSse 钩子 + T-07 EVENT_ALIAS 桥接 (snake_case ↔ camelCase) |
| **契约** | [contracts/events.md §1 32 事件表](contracts/events.md) + [contracts/api-contracts.md §1.5](contracts/api-contracts.md) |
| **INV 验证** | INV-002 (SSE 重连退避) + INV-004 (事件去重) + INV-010 (4 module 命名空间互斥) |
| **测试要求** | 32 事件订阅测试 / 7 lifecycle (open/message/error/close) / 5 alias / 4 跨 module 隔离 / 重连退避正确 |
| **失败判定** | 32 事件未全部订阅 / 重连风暴 / 事件命名冲突 / camelCase 桥接丢失 |
| **实施范围** | src/hooks/useTaskPlatformSse.ts + src/shared/queue/sseClient.ts + eventAliases.test.ts |
| **mock-first** | ✅ setupMockEventSource 全套 mock（setupMockEventSource 在 src/test-utils/） |

### CL-003: UI 视图 + 3 视图模式（T-11~T-14, 阶段 4, 1.0d）

| 字段 | 内容 |
|------|------|
| **任务** | T-11 TaskPlatformView 容器 + T-12 视图模式切换器 (grouped/switcher/mixed) + T-13 6 视图状态派生 + T-14 TaskListItem 统一渲染 |
| **契约** | [spec §5 视图派生](specs/queue-platform/spec.md) + [queue-integration.md §5 视图模式](queue-integration.md) + [design.md §0.2 D4](design.md) |
| **INV 验证** | INV-005 (视图过滤 500ms 性能预算) + INV-007 (3 视图模式可切换无 SSE 重连) + INV-008 (4 状态组件 empty/skeleton/error/ready) |
| **测试要求** | vitest 组件测试 / grouped/switcher/mixed 切换无重连 / 6 状态互斥聚合正确 / 4 状态组件覆盖 |
| **失败判定** | 视图切换触发 SSE 重连 / 状态派生重复 / 性能超 500ms 预算 / 视图模式与 spec §5 不一致 |
| **实施范围** | src/components/bottom-panel/task-platform/{TaskPlatformView,ViewModeSwitcher,TaskListItem,EmptyState,Skeleton,ErrorState}.tsx |
| **mock-first** | ✅ MSW mock 32 事件 + fetchMock |

### CL-004: 09-model-management 接入示例（T-15~T-17, 阶段 5, 0.5d）

| 字段 | 内容 |
|------|------|
| **任务** | T-15 ModelDownloadPayload 派生 + T-16 useModelDownloadQueue hook + T-17 09 archive 接入 hook 桥接（不修改 09 API）|
| **契约** | [09 api-contracts §7.1 POST /api/v1/models/civitai/download](../09-model-management/contracts/api-contracts.md) + [09 plan tasks §8.1.1-8](../09-model-management/tasks.md) + [21 contracts/domain-models.md §2.2 ModelDownloadPayload](contracts/domain-models.md) |
| **INV 验证** | INV-011 (09 API 不修改，向后兼容) + INV-012 (model.* SSE 事件正确路由到 21 store) |
| **测试要求** | 接入 hook 单测 / Payload 字段对齐 / 09 现有 API 零调用变更（grep 验证）|
| **失败判定** | 09 API 被修改 / 字段缺失 / SSE 路由错乱 / 现有 09 功能回归 |
| **实施范围** | src/hooks/useModelDownloadQueue.ts + src/shared/queue/payloads/modelDownload.ts |
| **mock-first** | ✅ 09 plan 任务未实施，hook 走 mock 模式（无后端实跑）|

### CL-005: 测试 + DOC SYNC + 集成（T-20~T-22, 阶段 7, 0.5d）

| 字段 | 内容 |
|------|------|
| **任务** | T-20 vitest 单元测试 + 集成测试 + T-21 playwright E2E (3 视图模式) + T-22 DOC SYNC #2 准备（5 文档 + 索引）|
| **契约** | [test-plan/quality-gating.md L1-L5 门禁](../test-plan/quality-gating.md) + [22 V8 治理](../22-docs-routing-governance/) + [standards/module-integration.md](../standards/module-integration.md) |
| **INV 验证** | INV-013 (测试覆盖率 ≥ 80%) + INV-014 (L1 编译门 0 errors) + INV-015 (L2 Lint 0 warnings) + INV-016 (L3 vitest 100% pass) + INV-017 (L4 E2E 3 视图模式全过) + INV-018 (L5 0 严重 DRIFT) |
| **测试要求** | L1: pnpm tsc --noEmit 0 errors / L2: pnpm lint 0 warnings / L3: vitest 100% pass + coverage > 80% / L4: playwright 3 视图模式 E2E 全过 / L5: drift check 0 严重 |
| **失败判定** | 任何 L1-L5 失败 / E2E 3 视图模式未覆盖 / coverage < 80% / DRIFT 严重未修复 |
| **实施范围** | src/components/bottom-panel/task-platform/**/*.test.tsx + e2e/task-platform-view.spec.ts + docs 同步 |
| **mock-first** | ✅ E2E 走 MSW mock 后端 |

---

## §2 P1 应闭环（3 项，对应剩余 4 [NOW] 任务）

> **P1 定义**：在阶段 1-7 时间内尽力闭环；如时间不够则在 V1+ 阶段补完。不阻塞 Accept，但实施完成后必须更新到 closure-checklist。

### CL-006: 跨 module Actions + Sort 持久化（T-08~T-10, 阶段 3, 0.5d）

| 字段 | 内容 |
|------|------|
| **任务** | T-08 6 跨 module actions (getTasksByModule/cancelAllForModule/getCountsByModule) + T-09 useTaskPlatformSortStore v2 + T-10 持久化 v1→v2 migrate 函数 |
| **契约** | [contracts/domain-models.md §3 17 actions](contracts/domain-models.md) + [design.md §0.2 D2/D5](design.md) |
| **INV 验证** | INV-009 (持久化命名空间 `amh-task-platform` v2 + migrate 函数) + INV-019 (跨 module action 不影响原 module 状态) |
| **测试要求** | 17 actions 单测 / v1 数据迁移正确 / 持久化 roundtrip |
| **失败判定** | 跨 module action 误改原状态 / v1 数据丢失 / migrate 函数失败 |
| **实施范围** | src/stores/taskPlatformStore.ts (补 6 actions) + src/stores/taskPlatformSortStore.ts + src/shared/queue/migrate.ts |
| **备注** | P1 优先级（如时间紧可延后到 V1.1）|

### CL-007: 18-diagnostic 接入示例（T-18~T-19, 阶段 6, 0.5d）

| 字段 | 内容 |
|------|------|
| **任务** | T-18 DiagnosticCollectPayload 派生 + T-19 useDiagnosticCollectQueue hook (消费 18 `emit_diagnostic_issue` 公共 API) |
| **契约** | [18 closure P0-2 emit_diagnostic_issue](../archive/done/18-diagnostic-issues-api/closure-checklist.md) + [21 contracts/domain-models.md §2.4 DiagnosticCollectPayload](contracts/domain-models.md) |
| **INV 验证** | INV-020 (18 emit API 零修改) + INV-021 (diagnostic.* SSE 路由正确) |
| **测试要求** | 接入 hook 单测 / Payload 字段对齐 / 18 emit API 零调用变更 |
| **失败判定** | 18 emit 被绕过 / 字段缺失 / SSE 路由错乱 |
| **实施范围** | src/hooks/useDiagnosticCollectQueue.ts + src/shared/queue/payloads/diagnosticCollect.ts |
| **备注** | P1（18 已 Accept + Archive，21 接入为消费方扩展）|

### CL-008: queue-integration.md 项目级标准验证（5 段必含，0.5d）

| 字段 | 内容 |
|------|------|
| **任务** | queue-integration.md §0~§8 全部 9 段已采纳为项目级标准（2026-07-13 Contract 阶段产出）|
| **契约** | [queue-integration.md 947 行 9 段](../../standards/queue-integration.md) + [module-integration.md v1.2 范式](../../standards/module-integration.md) |
| **INV 验证** | INV-022 (5 段必含完整) + INV-023 (后续模块接入清单 §7 完整) |
| **测试要求** | N/A（标准文档，09/18 接入示例 CL-004/CL-007 即为验证）|
| **失败判定** | 标准文档缺段 / 接入清单与实际不符 |
| **实施范围** | N/A（已 Contract 阶段产出，本 change 不再修改）|
| **备注** | 0 实施工作量（标准已 Adopt）|

---

## §3 BLOCKED 闭环（4 项，必须在指定阶段解锁）

> **BLOCKED 定义**：当前阶段因依赖未完成而无法实施，必须在指定阶段前置依赖 Accept 后才能启本任务的实施。每项 BLOCKED 都有明确解锁条件 + 升级触发条件。

### CL-009 [BLOCKED-05] T-23 真实后端 SSE 对接（阶段 8 OPTIONAL）

| 字段 | 内容 |
|------|------|
| **任务** | T-23 真实后端 SSE 对接（移除 setupMockEventSource，订阅 `/api/v1/task-platform/events`）|
| **阻塞根因** | 05-task-queue 后端任务队列 SSE 实现未 Accept（[05 Plan 完成](../../standards/queue-integration.md) 等 Accept）|
| **解锁条件** | 05 Accept + Archive → 后端 SSE 端点稳定 + 跨 module 4 namespace 路由实现 |
| **升级触发** | 05 Accept 后，本任务自动从 BLOCKED → [NOW] 由主上下文委派 implementer |
| **实施范围** | src/shared/queue/sseClient.ts（移除 mock fallback）+ src/hooks/useTaskPlatformSse.ts |
| **影响** | 解锁后 21 进入 V1.0 真实联调模式（不再 mock-first）|
| **预估工期** | 0.3d |
| **风险** | 🟡 MEDIUM（05 SSE 协议与 21 EVENT_ALIAS 桥接兼容性需验证）|

### CL-010 [BLOCKED-05] T-24 真实后端 fetchTasks（阶段 8 OPTIONAL）

| 字段 | 内容 |
|------|------|
| **任务** | T-24 真实后端 fetchTasks 接入（移除 fetchMock，调用真实 API 端点）|
| **阻塞根因** | 05-task-queue 后端 4 module × N task API 端点未 Accept（[05 contracts/api-contracts.md](../../standards/queue-integration.md)）|
| **解锁条件** | 05 Accept + Archive → 后端 4 module 端点稳定（task / model / asset / diagnostic）|
| **升级触发** | 05 Accept 后自动解锁 |
| **实施范围** | src/api-client/taskPlatform.ts（移除 mock）+ src/hooks/useTaskPlatform*.ts |
| **影响** | 解锁后 21 全 module 真实联调 |
| **预估工期** | 0.3d |
| **风险** | 🟡 MEDIUM（API 字段漂移需 DRIFT CHECK 持续）|

### CL-011 [BLOCKED-V2] T-25 性能压测（阶段 8 OPTIONAL）

| 字段 | 内容 |
|------|------|
| **任务** | T-25 性能压测：1000 task × 4 module 渲染 P95 < 500ms + SSE 重连恢复 < 2s + 视图切换 0 重连 |
| **阻塞根因** | V2 阶段性能预算（21 阶段 1-7 走 mock 数据规模小，不触发性能瓶颈）|
| **解锁条件** | 21 真实联调 CL-009/CL-010 完成后 + 后端可产生 1000+ task 规模 |
| **升级触发** | V2 启动（用户决策）|
| **实施范围** | tests/perf/task-platform-bench.ts + playwright lighthouse + k6 脚本 |
| **影响** | V2 阶段上线前必经 |
| **预估工期** | 0.5d |
| **风险** | 🟢 LOW（mock 阶段无法压测，V2 阶段必要性高）|

### CL-012 [BLOCKED-V2] T-26 视觉审计（阶段 8 OPTIONAL）

| 字段 | 内容 |
|------|------|
| **任务** | T-26 视觉审计：3 视图模式（grouped/switcher/mixed）截图 + OKLCH 色彩对比 + 暗色主题回归 |
| **阻塞根因** | V2 阶段（21 阶段 1-7 mock 数据视觉验证不充分，需真实数据规模）|
| **解锁条件** | 21 真实联调完成 + V2 视觉验收启动 |
| **升级触发** | V2 启动（用户决策）|
| **实施范围** | e2e/visual-audit/task-platform-{grouped,switcher,mixed}.spec.ts + 截图归档至 docs/specs/changes/21-queue-platform/e2e/ |
| **影响** | V2 阶段视觉验收必经 |
| **预估工期** | 0.3d |
| **风险** | 🟢 LOW（21 视觉与 16 一致性高，跨 module 颜色 token 复用）|

---

## §4 阶段验收门禁

### 4.1 阶段 1-7 [NOW] 任务 Accept 门禁

| 门禁 | 阈值 | 检查工具 | 不通过处理 |
|------|------|---------|----------|
| **L1 编译门** | pnpm tsc --noEmit 0 errors | `pnpm tsc --noEmit` | 🛑 立即停止，修复后重测 |
| **L2 Lint 门** | pnpm lint 0 warnings | `pnpm lint` | 🛑 立即停止，修复后重测 |
| **L3 单元测试** | vitest 100% pass + coverage > 80% | `pnpm test` | 🛑 立即停止，定位失败用例 |
| **L4 集成 + E2E** | playwright 3 视图模式 + 接入示例全过 | `pnpm test:e2e` | 🛑 立即停止，定位失败步骤 |
| **L5 DRIFT 门** | 契约 vs 实现 drift < 3% + 0 严重 | drift-detect.ps1 | 🛑 立即停止，回流 §Feedback Loop |
| **P0 闭环** | CL-001/002/003/004/005 全部完成 | closure-checklist §1 | 🛑 缺一项不 Accept |
| **P1 应闭环** | CL-006/007/008 至少 2/3 完成 | closure-checklist §2 | 🟡 时间紧可延后 V1.1 |
| **BLOCKED 声明** | CL-009~012 全部明确解锁条件 + 升级路径 | closure-checklist §3 | 🛑 缺声明不 Accept |
| **GitNexus impact** | LOW 风险 | `impact()` 预演 | 🟡 MEDIUM 需用户确认 |
| **GitNexus detect_changes** | 实际变更 ≤ 51 文件（45 新增 + 2 修改 + 4 文档）| `detect_changes()` | 🛑 超预期立即停止 |

### 4.2 V8 阶段切换顺序

```
5.5 DOC SYNC #1（本文 + 5 持久化文档）  ← 当前已完成
   ↓
5.6 Closure-Define（本文 §1-§3）  ← 当前已完成
   ↓
6 Implement 批次 A [NOW]（22 任务 / 4-5d）
   ↓
7 Review（7 维度 + 4 门禁）
   ↓
7.5 DOC SYNC #2（5 持久化文档 + 1 模块 §实施状态 + 1 主驾驶舱段 + 索引重建）
   ↓
8 Accept（acceptance-discipline V8）
   ↓
9 Archive（归档至 docs/archive/done/21-queue-platform/）
```

### 4.3 4 BLOCKED 解锁时机汇总

| BLOCKED ID | 阻塞根因 | 解锁阶段 | 升级路径 |
|------------|---------|---------|---------|
| **CL-009** | 05 后端 SSE 未 Accept | 05 Accept + Archive | 主上下文检测 05 状态变化自动解锁 |
| **CL-010** | 05 后端 API 端点未 Accept | 05 Accept + Archive | 同上 |
| **CL-011** | V2 阶段 | V2 启动 | 用户决策 + V2 委派 |
| **CL-012** | V2 阶段 | V2 启动 | 同上 |

---

## §5 与 16 closure-checklist 差异

| 维度 | 16 closure-checklist | 21 closure-checklist |
|------|---------------------|---------------------|
| **P0 闭环** | 4 项 (16 批次 A 核心) | 5 项 (21 多模块基座 + SSE + UI + 09 接入 + 测试/DOC) |
| **P1 应闭环** | 0 项 (16 不涉及 P1) | 3 项 (跨 module actions + 18 接入 + 标准验证) |
| **BLOCKED** | 4 项 [BLOCKED-05] (16 批次 B) | 4 项 (2 [BLOCKED-05] + 2 [BLOCKED-V2]) |
| **总任务** | 20 [NOW] + 4 [BLOCKED-05] = 24 | 22 [NOW] + 4 [OPTIONAL] + 4 [BLOCKED] = 30 |
| **复用 16** | — | 78%（5 emoji + 4 批量按钮 + 11 actions + 7 invariants + 乐观更新 + SSE + 双 store）|
| **核心新增** | 16 单 module 队列 | 21 GenericTask 联合类型 + 32 SSE 事件 + 3 视图模式 + 09/18 接入 |

---

## §6 状态

| 维度 | 状态 |
|------|------|
| **P0 闭环** | 📋 5 项已定义（CL-001~005），等待 implementer 实施 |
| **P1 应闭环** | 📋 3 项已定义（CL-006~008），阶段 1-7 内尽力闭环 |
| **BLOCKED 声明** | 🛑 4 项明确（CL-009~012），解锁条件 + 升级路径完整 |
| **门禁准备** | 🟢 4 门禁 + 4 BLOCKED + GitNexus 验证全部就绪 |
| **下一步** | 主上下文委派 implementer 启 22 [NOW] 任务（阶段 1-7, 4-5d）|

---

> **报告人**: doc-updater (V9) | **报告日期**: 2026-07-13 | **下一步**: 主上下文更新主驾驶舱 + ARCHITECTURE + scaffold-roadmap + 索引重建 + V9 Report
