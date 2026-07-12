# Tasks: 15-bottom-panel-problems

> **Change**: 15-bottom-panel-problems | **Capabilities**: C1–C7
> **阶段**: plan (Phase 5) | **日期**: 2026-07-12
> **策略**: D1-D8 方案 A × 8（容器 4 层 + Zustand+persist+React Query 双轨 + 类型化 API + 客户端过滤 + useState 多选 + StatusBar 同模式联动 + 3 状态组件 + 4 层 G1-G4 测试金字塔）
> **契约**: 4 件套已 Accept（[api-contracts](./contracts/api-contracts.md) + [domain-models](./contracts/domain-models.md) + [events](./contracts/events.md) + [validation-rules](./contracts/validation-rules.md)）+ [contract-tests/](./contracts/contract-tests/) 5 文件 39 用例骨架
> **设计**: [design.md](design.md)
> **复用资源**: 18-diagnostic-issues-api ✅ Accept（4 端点实测 HTTP 200）· 10-app-shell ✅ Accept（BottomPanel 容器）· 11-bottom-panel-shared（UI 规范）· 02-asset-management（React Query + MSW 集成）· 07-diagnostic-feedback（FeedbackIncident 数据模型参考）
> **总估时**: 4-6h | **依赖**: 10 ✅ + 18 ✅ + 02 ✅ + 11-intake ✅
>
> **State-card 漂移说明**: .state-card.md L49 当前标 `contracts/ | ⏳ | 待 contract-writer`，实际 contracts 已 Accept。**本 plan 不修**，由 doc-updater 阶段 5.5 修正。

---

## 任务符号说明

| 符号 | 含义 | 说明 |
|:----:|------|------|
| 🔴 RED | Contract Test 骨架 / 失败测试先写 | TDD 严格 RED → GREEN → REFACTOR |
| 🟢 GREEN | Production Code | 实现让测试通过 |
| ♻️ REFACTOR | 优化/重构 | 不改行为，仅改善结构 |
| 🔗 | 依赖 | 引用 contracts/ 或 specs/ 中的定义 |
| [TDD] | TDD 标记 | 严格按 RED → GREEN → REFACTOR 顺序 |
| [CONTRACT_TEST] | 契约测试 | 对齐 15 消费方契约 |
| [DRIFT_CHECK] | 漂移检测 | 编码后契约 vs 代码自检 |
| [INTEGRATION] | 集成测试 | 跨组件 + API 集成 |
| [E2E] | E2E 测试 | Playwright 端到端 |

---

## 关键阻塞项

| 阻塞项 | 影响 Capability | 缓解 |
|--------|:------------:|------|
| **18 契约回流校准** (D9 锁定) | C1-C7 (4 端点) | 100% 对齐 18 acceptance-scorecard §4.2 字段映射；D9 决策已锁定 |
| **StatusBar 跨 change 耦合** (D6 决策) | C4 (联动) | 复用 10 既有 handleOpenTasks 模式 + 共享 useProblemsData 缓存 |
| **MSW handlers 与 18 真实响应同步** | C1 (GET) + C3 (DELETE) | 实施时从 18 acceptance-scorecard §4.2 字段映射表直接复制 schema |

---

## 阶段 1: 基础 — Store + URL 同步 + 持久化（估时 45min）

> **目标**: problemsFilterStore + useProblemsData + 4 端点类型化 + 类型镜像全部就位
> **验证**: `pnpm test src/__tests__/contracts/problemsFilterStore.test.ts` + `useProblemsData.test.ts` 全部通过
> **依赖**: 02-asset-management ✅（React Query 已集成）+ 11-bottom-panel-shared ✅（Zustand persist 规范）

### 1.1 Zustand Store + 持久化

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 1.1.1 | 创建 `src/stores/problemsFilterStore.ts` — `useProblemsFilterStore` (Zustand + persist, key=`amh-problems-filter`) + 5 INV-PFS-01~05 校验 | 🔴 RED [TDD] | 15min | — | [domain-models.md §5](./contracts/domain-models.md) + [validation-rules.md §1.2](./contracts/validation-rules.md) |
| 1.1.2 | 同一文件 — `setFilter` enum 校验 + `migrate` 降级逻辑 + selector (selectFilter / useFilterWithSetter) | 🟢 GREEN | 10min | 1.1.1 | [domain-models.md §5.3-5.5](./contracts/domain-models.md) |
| 1.1.3 | 同一文件 — `dispatch 'problems:filter:change' CustomEvent` 在 setFilter 内部（仅当值变化时）| 🟢 GREEN | 5min | 1.1.2 | [events.md §2.1](./contracts/events.md) |
| 1.1.4 | `pnpm test src/__tests__/contracts/problemsFilterStore.test.ts` 全部 6 用例通过 | 🟢 GREEN [CONTRACT_TEST] | 5min | 1.1.3 | [contract-tests/problemsFilterStore.test.ts](./contracts/contract-tests/problemsFilterStore.test.ts) |

**M1 完成标准**: ✅ problemsFilterStore 编译通过 + 6 contract test 全过 + 持久化写入 + 非法值降级

---

### 1.2 类型镜像 + 校验工具

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 1.2.1 | 创建 `src/types/diagnostic.ts` — `IssueLevel` / `IssueSource` / `DiagnosticIssue` / `GetIssuesResponse` / `DeleteIssueResponse` / `DeleteResolvedResponse` / `ExportIssuesResponse` 7 类型 | 🟢 GREEN [TDD] | 10min | — | [domain-models.md §2-3](./contracts/domain-models.md) + 18 archive [acceptance-scorecard §4.2](../18-diagnostic-issues-api/acceptance-scorecard.md) 字段映射 |
| 1.2.2 | 创建 `src/types/diagnostic-events.ts` — `ProblemsFilterChangeEvent` + `ProblemsEventMap` + `onProblemsEvent` 辅助 | 🟢 GREEN | 5min | 1.1.3 | [events.md §2.1.3-4.2](./contracts/events.md) |
| 1.2.3 | 创建 `src/utils/diagnostic-validation.ts` — 6 函数（isValidIssueLevel / isValidIssueSource / parseBooleanStrict / isValidISODate / clampLimit / VALIDATION_LIMITS）| 🟢 GREEN [TDD] | 15min | 1.2.1 | [validation-rules.md §1.1.1](./contracts/validation-rules.md) |
| 1.2.4 | `pnpm test src/__tests__/contracts/validation.test.ts` 全部 11 用例通过 | 🟢 GREEN [CONTRACT_TEST] | 5min | 1.2.3 | [contract-tests/validation.test.ts](./contracts/contract-tests/validation.test.ts) |

**M1.2 完成标准**: ✅ 2 类型文件 + 1 校验工具就位 + 11 contract test 全过

---

## 阶段 2: 数据层 — API 消费 + React Query（估时 1h）

> **目标**: 4 端点类型化封装 + useProblemsData hook + MSW handlers 全部就位
> **验证**: `pnpm test src/__tests__/contracts/{api-contracts, useProblemsData}.test.ts` 15 用例全过
> **依赖**: 阶段 1 + 18 4 端点已实现 + 02 MSW 集成

### 2.1 类型化 API 工具

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 2.1.1 | 创建 `src/api/diagnostic.ts` — `DiagnosticApiError` 类（code / status / message） + `handleDiagnosticError` 包装 | 🟢 GREEN [TDD] | 10min | 1.2.1 | [api-contracts.md §3](./contracts/api-contracts.md) |
| 2.1.2 | 同一文件 — 4 函数：`getIssues(filters)` / `deleteIssue(id)` / `clearResolvedIssues()` / `exportDiagnosticBundle()` | 🟢 GREEN [DRIFT_CHECK] | 15min | 2.1.1 | [api-contracts.md §1.1-1.4](./contracts/api-contracts.md) |
| 2.1.3 | 同一文件 — `exportDiagnosticBundle` 解析 Content-Disposition 头 + 生成 `amh-diagnostic-{ts}.zip` fallback | 🟢 GREEN | 10min | 2.1.2 | [api-contracts.md §1.4.3](./contracts/api-contracts.md) |

### 2.2 React Query Hook

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 2.2.1 | 创建 `src/hooks/useProblemsData.ts` — `sanitizeFilters(filters)` 调用 6 校验函数 + 11 INV-VR-* 校验 | 🔴 RED [TDD] | 10min | 1.2.3, 2.1.2 | [validation-rules.md §1.1.2 + §3](./contracts/validation-rules.md) |
| 2.2.2 | 同一文件 — `useProblemsData(filters?)` hook：queryKey=`['diagnostic','issues',filters]` + refetchInterval 30s + staleTime 10s + retry 1 | 🟢 GREEN | 10min | 2.2.1 | [api-contracts.md §1.1.4](./contracts/api-contracts.md) + [spec.md §I3](./specs/problems-view/spec.md) |
| 2.2.3 | 同一文件 — `useClearResolvedIssues()` mutation：成功后 invalidate `['diagnostic','issues']` | 🟢 GREEN | 5min | 2.2.2 | [api-contracts.md §1.3.4](./contracts/api-contracts.md) |
| 2.2.4 | `pnpm test src/__tests__/contracts/useProblemsData.test.ts` 全部 7 用例通过 | 🟢 GREEN [CONTRACT_TEST] | 5min | 2.2.3 | [contract-tests/useProblemsData.test.ts](./contracts/contract-tests/useProblemsData.test.ts) |

### 2.3 MSW Handlers

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 2.3.1 | 创建 `src/__tests__/msw/handlers/diagnostic.ts` — 4 handlers（GET list / DELETE resolved / DELETE single / GET export） + `setMockIssues` / `resetMockIssues` 工具 | 🟢 GREEN [INTEGRATION] | 15min | 2.1.3, 2.2.2 | [api-contracts.md §5](./contracts/api-contracts.md) |
| 2.3.2 | `pnpm test src/__tests__/contracts/api-contracts.test.ts` 全部 8 用例通过 | 🟢 GREEN [CONTRACT_TEST] | 5min | 2.3.1, 2.1.3 | [contract-tests/api-contracts.test.ts](./contracts/contract-tests/api-contracts.test.ts) |

**M2 完成标准**: ✅ 4 端点 + useProblemsData + MSW handlers 全就位 + 15 contract test 累计全过

---

## 阶段 3: 容器组件 + StatusBar 联动（估时 1h）

> **目标**: BottomPanelProblemsView 容器骨架 + StatusBar 联动按钮就位
> **验证**: `pnpm test src/__tests__/bottom-panel/BottomPanelProblemsView.test.tsx` + 手动 toggle 验证
> **依赖**: 阶段 1 + 阶段 2

### 3.1 容器组件骨架

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 3.1.1 | 创建 `src/components/bottom-panel/BottomPanelProblemsView.tsx` — 容器骨架：useProblemsData + useProblemsFilterStore + useState<Set<string>> selectedIds + useMemo filteredIssues | 🟢 GREEN [TDD] | 15min | 1.1.3, 2.2.3 | [design.md §4.1](./design.md) + [spec.md §3 S1](./specs/problems-view/spec.md) |
| 3.1.2 | 同一文件 — 4 状态分支渲染（isLoading → Skeleton / error → ErrorState / empty → EmptyState / data → Table+Toolbar+Filter）| 🟢 GREEN | 10min | 3.1.1 | [spec.md §3 S1+S5](./specs/problems-view/spec.md) + [design.md §2.7](./design.md) |
| 3.1.3 | 同一文件 — 容器集成 onClearResolved / onCopySelected / onExport 3 回调，传递给 ProblemsToolbar | 🟢 GREEN | 10min | 3.1.2 | [spec.md §3 S4+S6+S7](./specs/problems-view/spec.md) + [design.md §2.5](./design.md) |

### 3.2 StatusBar 联动

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 3.2.1 | 修改 `src/components/layout/StatusBar.tsx` — 增量新增 `useProblemsData` 订阅 + `usePanelStore` + `useLayoutStore` 导入 | 🟢 GREEN | 5min | 3.1.1 | [design.md §2.6](./design.md) + [spec.md §3 S3](./specs/problems-view/spec.md) |
| 3.2.2 | 同一文件 — `handleOpenProblems` callback（toggle + setActiveTab('problems')，复用 handleOpenTasks 模式）| 🟢 GREEN [DRIFT_CHECK] | 5min | 3.2.1 | [10-app-shell/contracts/api-contracts.md §3.4](../10-app-shell/contracts/api-contracts.md) |
| 3.2.3 | 同一文件 — 「🔴 N 个问题」按钮：count=0 绿色「无问题」 / 1-9 红色「🔴 N 个问题」/ ≥10 「🔴 9+ 个问题」| 🟢 GREEN | 10min | 3.2.2 | [spec.md §I3](./specs/problems-view/spec.md) + [design.md §2.6](./design.md) |

### 3.3 BottomPanelContent 1 行替换

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 3.3.1 | 修改 `src/components/layout/BottomPanelContent.tsx` — 第 19 行 `<ProblemsPlaceholder />` → `<BottomPanelProblemsView />` + 删除本地 `ProblemsPlaceholder` 函数（41-47 行）| 🟢 GREEN [DRIFT_CHECK] | 5min | 3.1.3 | [spec.md §AC-1](./specs/problems-view/spec.md) |

**M3 完成标准**: ✅ 容器骨架可渲染 + StatusBar 按钮联动 + BottomPanelContent 1 行替换 + grep `ProblemsPlaceholder` 出现次数 === 0

---

## 阶段 4: 列表组件 — Table / Row + 4 emoji 渲染（估时 1.5h）

> **目标**: ProblemsTable + ProblemRow + 4 emoji 渲染 + description 截断 + I1 倒序 + I4 稳定 key
> **验证**: `pnpm test src/__tests__/bottom-panel/{ProblemsTable, ProblemRow}.test.tsx` 全部通过
> **依赖**: 阶段 3

### 4.1 ProblemRow 单行组件

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 4.1.1 | 创建 `src/components/bottom-panel/ProblemRow.tsx` — 单行骨架：checkbox + level emoji + description（200 截断 + tooltip）+ source + timestamp（相对时间）+ resolved 灰显 | 🔴 RED [TDD] | 10min | — | [spec.md §C1+I4](./specs/problems-view/spec.md) + [design.md §2.1](./design.md) |
| 4.1.2 | 同一文件 — 4 emoji 映射：error='🔴' / warning='⚠️' / info='ℹ️' / resolved='✅'（灰显）| 🟢 GREEN | 5min | 4.1.1 | [spec.md §C1](./specs/problems-view/spec.md) + [10-app-shell/prototypes/bottom-panel.md fig 5](../10-app-shell/prototypes/bottom-panel.md) |
| 4.1.3 | 同一文件 — description 截断逻辑：>200 字符 → 截断 + tooltip 全文（INV-VR-DESC-01）| 🟢 GREEN | 5min | 4.1.2 | [validation-rules.md §1.3](./contracts/validation-rules.md) |
| 4.1.4 | 同一文件 — key=issue.id（INV-I4 稳定 key）| 🟢 GREEN | 2min | 4.1.3 | [spec.md §I4](./specs/problems-view/spec.md) |
| 4.1.5 | `pnpm test src/__tests__/bottom-panel/ProblemRow.test.tsx` 全部通过 | 🟢 GREEN [INTEGRATION] | 5min | 4.1.4 | spec.md §11 BDD S1+I4 |

### 4.2 ProblemsTable 列表组件

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 4.2.1 | 创建 `src/components/bottom-panel/ProblemsTable.tsx` — 列表骨架：table 渲染 + header（5 列：select + 级别 + 描述 + 来源 + 时间） | 🟢 GREEN [TDD] | 10min | 4.1.5 | [spec.md §C1](./specs/problems-view/spec.md) + [10 原型 fig 5](../10-app-shell/prototypes/bottom-panel.md) |
| 4.2.2 | 同一文件 — useMemo 按 timestamp DESC 排序（INV-I1 倒序）| 🟢 GREEN | 5min | 4.2.1 | [spec.md §I1](./specs/problems-view/spec.md) |
| 4.2.3 | 同一文件 — 全选/反选 checkbox（header + selectedIds 协作） | 🟢 GREEN | 10min | 4.2.2 | [spec.md §C3+S7](./specs/problems-view/spec.md) + [design.md §2.5](./design.md) |
| 4.2.4 | `pnpm test src/__tests__/bottom-panel/ProblemsTable.test.tsx` 全部通过 | 🟢 GREEN [INTEGRATION] | 5min | 4.2.3 | spec.md §11 BDD S1+I1+I4 |

**M4 完成标准**: ✅ Table + Row 就位 + 4 emoji 渲染 + 倒序 + 稳定 key + 5-10 vitest 用例全过

---

## 阶段 5: 过滤 + 工具栏（估时 1.5h）

> **目标**: ProblemsFilter（4 选项 + 持久化）+ ProblemsToolbar（清除/复制/导出 3 按钮）
> **验证**: `pnpm test src/__tests__/bottom-panel/{ProblemsFilter, ProblemsToolbar}.test.tsx` 全部通过
> **依赖**: 阶段 3 + 阶段 4

### 5.1 ProblemsFilter 过滤下拉

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 5.1.1 | 创建 `src/components/bottom-panel/ProblemsFilter.tsx` — shadcn Select 组件 + 4 选项（all / error / warning / info）| 🟢 GREEN [TDD] | 10min | 1.1.3 | [spec.md §C2](./specs/problems-view/spec.md) + [domain-models.md §5](./contracts/domain-models.md) |
| 5.1.2 | 同一文件 — useProblemsFilterStore 订阅 + setFilter 联动 + 受控 value 同步 | 🟢 GREEN | 5min | 5.1.1 | [domain-models.md §6](./contracts/domain-models.md) |
| 5.1.3 | 同一文件 — 工具栏内徽标「已过滤: Error」+「清除」按钮（reset）| 🟢 GREEN | 5min | 5.1.2 | [spec.md §S2](./specs/problems-view/spec.md) |
| 5.1.4 | `pnpm test src/__tests__/bottom-panel/ProblemsFilter.test.tsx` 全部通过 | 🟢 GREEN [INTEGRATION] | 5min | 5.1.3 | spec.md §11 BDD S2+I2 |

### 5.2 ProblemsToolbar 工具栏

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 5.2.1 | 创建 `src/components/bottom-panel/ProblemsToolbar.tsx` — 工具栏骨架：3 按钮（清除已解决 / 复制选中 / 导出诊断包）+ 「已选 N 项」徽标 | 🟢 GREEN [TDD] | 10min | 3.1.3 | [spec.md §C3](./specs/problems-view/spec.md) + [design.md §2.5](./design.md) |
| 5.2.2 | 同一文件 — onClearResolved：sonner.confirm → useClearResolvedIssues mutation → toast.success/error | 🟢 GREEN | 10min | 5.2.1, 2.2.3 | [spec.md §S4](./specs/problems-view/spec.md) + [api-contracts.md §1.3.4](./contracts/api-contracts.md) |
| 5.2.3 | 同一文件 — onCopySelected：serializeSelectedToMarkdown + navigator.clipboard.writeText + 降级 textarea | 🟢 GREEN | 15min | 5.2.1 | [spec.md §S7](./specs/problems-view/spec.md) + 07 [serializeBundleToText 参考](../07-diagnostic-feedback/design.md) |
| 5.2.4 | 同一文件 — onExport：exportDiagnosticBundle mutation + 浏览器原生下载 `<a download>` + filename 解析 | 🟢 GREEN | 15min | 5.2.1, 2.1.3 | [spec.md §S6](./specs/problems-view/spec.md) + [api-contracts.md §1.4.3](./contracts/api-contracts.md) |
| 5.2.5 | 同一文件 — 空态禁用（count=0 → 清除/导出 disabled）| 🟢 GREEN | 5min | 5.2.4 | [spec.md §S5](./specs/problems-view/spec.md) |
| 5.2.6 | `pnpm test src/__tests__/bottom-panel/ProblemsToolbar.test.tsx` 全部通过 | 🟢 GREEN [INTEGRATION] | 10min | 5.2.5 | spec.md §11 BDD S4+S6+S7 |

**M5 完成标准**: ✅ Filter + Toolbar 就位 + 3 按钮功能 + 5-8 vitest 用例全过 + 持久化联动

---

## 阶段 6: 状态组件 — Skeleton + Empty + Error（估时 30min）

> **目标**: 3 个状态组件就位
> **验证**: `pnpm test src/__tests__/bottom-panel/states/{Skeleton,EmptyState,ErrorState}.test.tsx` 全部通过
> **依赖**: 阶段 3

### 6.1 3 个状态组件

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 6.1.1 | 创建 `src/components/bottom-panel/ProblemsSkeleton.tsx` — 5 行 shimmer 骨架（与 12-logs Skeleton 风格一致）| 🟢 GREEN [TDD] | 10min | — | [spec.md §S1](./specs/problems-view/spec.md) + 02 [EmptyState 参考](../02-asset-management/) |
| 6.1.2 | 创建 `src/components/bottom-panel/ProblemsEmptyState.tsx` — 「✅ 未检测到问题」+ 副文案「应用运行正常」| 🟢 GREEN | 5min | — | [spec.md §S5](./specs/problems-view/spec.md) + [11 状态 emoji 规范](../11-bottom-panel-shared/) |
| 6.1.3 | 创建 `src/components/bottom-panel/ProblemsErrorState.tsx` — 「⚠️ 加载问题失败」+ 副文案 error.message + 「重试」按钮 → refetch | 🟢 GREEN | 10min | 3.1.1 | [spec.md §AC-10](./specs/problems-view/spec.md) |
| 6.1.4 | `pnpm test src/__tests__/bottom-panel/states/{Skeleton,EmptyState,ErrorState}.test.tsx` 3 文件全部通过 | 🟢 GREEN [INTEGRATION] | 5min | 6.1.3 | spec.md §11 BDD S1+S5 |

**M6 完成标准**: ✅ 3 状态组件就位 + 容器状态分支已用（D3.1.2）+ 3 vitest 文件全过

---

## 阶段 7: 联调 + E2E（估时 1h）

> **目标**: 全量集成 + 4 个 E2E + DRIFT_CHECK + 文档同步
> **验证**: `pnpm test` 全过 + 4 E2E 全过 + DOC SYNC #1 完成
> **依赖**: 阶段 1-6 全部完成

### 7.1 全量集成

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 7.1.1 | `pnpm test` — 全部单元 + 集成 + contract test 通过（≥ 50 用例）| 🟢 GREEN | 10min | 阶段 1-6 | spec.md §AC-13 |
| 7.1.2 | `pnpm tsc --noEmit` — 0 错误 | 🟢 GREEN | 5min | 7.1.1 | spec.md §AC-11 |
| 7.1.3 | `pnpm lint` — 0 错误 0 警告 | 🟢 GREEN | 5min | 7.1.2 | spec.md §AC-12 |
| 7.1.4 | `pnpm test --coverage` — 单元测试覆盖率 ≥ 80%（lines + branches）| 🟢 GREEN | 5min | 7.1.1 | spec.md §AC-13 |

### 7.2 DRIFT_CHECK（契约 vs 代码自检）

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 7.2.1 | 4 端点字段映射自检表 — 与 18 archive [acceptance-scorecard §4.2](../18-diagnostic-issues-api/acceptance-scorecard.md) 字段映射 100% 字面一致 | 🟢 GREEN [DRIFT_CHECK] | 5min | 7.1.1 | 18 acceptance §4.2 |
| 7.2.2 | 5 INV-PFS-* 自检表 — `problemsFilterStore` 行为 100% 对齐 [domain-models §5.6](./contracts/domain-models.md) | 🟢 GREEN [DRIFT_CHECK] | 5min | 7.1.1 | domain-models §5.6 |
| 7.2.3 | 11 INV-VR-* 自检表 — `sanitizeFilters` 行为 100% 对齐 [validation-rules §3](./contracts/validation-rules.md) | 🟢 GREEN [DRIFT_CHECK] | 5min | 7.1.1 | validation-rules §3 |

### 7.3 E2E 测试（4 个 Playwright 场景）

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 7.3.1 | 创建 `e2e/15-bottom-panel-problems/e2e-E1-default-view.spec.ts` — 启动应用 → 模拟 3 条 issue → StatusBar 显示「🔴 3 个问题」→ 切到 problems Tab → 看到列表 | 🟢 GREEN [E2E] | 10min | 7.1.3 | [spec.md §E1](./specs/problems-view/spec.md) |
| 7.3.2 | 创建 `e2e/15-bottom-panel-problems/e2e-E2-statusbar-toggle.spec.ts` — 完整联动路径（折叠→展开→折叠）| 🟢 GREEN [E2E] | 5min | 7.3.1 | [spec.md §E2](./specs/problems-view/spec.md) |
| 7.3.3 | 创建 `e2e/15-bottom-panel-problems/e2e-E3-filter-clear-export.spec.ts` — 过滤 + 批量清除 + 导出全流程 | 🟢 GREEN [E2E] | 15min | 7.3.2 | [spec.md §E3](./specs/problems-view/spec.md) |
| 7.3.4 | 创建 `e2e/15-bottom-panel-problems/e2e-E4-persistence.spec.ts` — 持久化 + 刷新恢复 | 🟢 GREEN [E2E] | 5min | 7.3.3 | [spec.md §E4](./specs/problems-view/spec.md) |
| 7.3.5 | `pnpm e2e 15-bottom-panel-problems` 4 E2E 全过 | 🟢 GREEN [E2E] | 5min | 7.3.4 | spec.md §AC-14 |

### 7.4 文档同步（DOC SYNC #1）

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 7.4.1 | 修改 `docs/specs/changes/15-bottom-panel-problems/.state-card.md` L49 — `⏳` → `✅` + 推进到 design → implement | 🟢 GREEN | 3min | 7.3.5 | [design.md §0.1](./design.md) |
| 7.4.2 | 重建 `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` — `python build-index.py --docs-dir docs/` | 🟢 GREEN | 2min | 7.4.1 | [design.md §5 #10](./design.md) |
| 7.4.3 | `bash scripts/dev-service.sh health` — 验证应用运行 | 🟢 GREEN | 5min | 7.4.2 | AGENTS.md §3 |

**M7 完成标准**: ✅ pnpm test 全过 + 4 E2E 全过 + 3 张 DRIFT_CHECK 全过 + DOC SYNC #1 + 应用运行

---

## 任务依赖图

```
阶段 1 (基础)
├── 1.1 problemsFilterStore
│   ├── 1.1.1 RED 骨架
│   ├── 1.1.2 setFilter 校验
│   ├── 1.1.3 dispatch 事件
│   └── 1.1.4 6 contract test
└── 1.2 类型 + 校验
    ├── 1.2.1 DiagnosticIssue 镜像
    ├── 1.2.2 events 类型
    ├── 1.2.3 validation 工具
    └── 1.2.4 11 contract test

阶段 2 (数据层)
├── 2.1 类型化 API
│   ├── 2.1.1 DiagnosticApiError
│   ├── 2.1.2 4 函数
│   └── 2.1.3 export filename 解析
└── 2.2 React Query Hook
    ├── 2.2.1 sanitizeFilters
    ├── 2.2.2 useProblemsData
    ├── 2.2.3 useClearResolvedIssues
    └── 2.2.4 7 contract test
    │
    └── 2.3 MSW Handlers
        ├── 2.3.1 4 handlers
        └── 2.3.2 8 contract test

阶段 3 (容器 + 联动)
├── 3.1 BottomPanelProblemsView
│   ├── 3.1.1 容器骨架
│   ├── 3.1.2 4 状态分支
│   └── 3.1.3 3 回调
├── 3.2 StatusBar 联动
│   ├── 3.2.1 导入订阅
│   ├── 3.2.2 handleOpenProblems
│   └── 3.2.3 计数按钮
└── 3.3 BottomPanelContent 1 行替换

阶段 4 (列表组件)
├── 4.1 ProblemRow
│   ├── 4.1.1 骨架
│   ├── 4.1.2 4 emoji
│   ├── 4.1.3 description 截断
│   ├── 4.1.4 稳定 key
│   └── 4.1.5 vitest
└── 4.2 ProblemsTable
    ├── 4.2.1 table 骨架
    ├── 4.2.2 倒序 useMemo
    ├── 4.2.3 全选/反选
    └── 4.2.4 vitest

阶段 5 (过滤 + 工具栏)
├── 5.1 ProblemsFilter
│   ├── 5.1.1 Select 4 选项
│   ├── 5.1.2 store 联动
│   ├── 5.1.3 徽标 + 清除
│   └── 5.1.4 vitest
└── 5.2 ProblemsToolbar
    ├── 5.2.1 工具栏骨架
    ├── 5.2.2 onClearResolved
    ├── 5.2.3 onCopySelected
    ├── 5.2.4 onExport
    ├── 5.2.5 空态禁用
    └── 5.2.6 vitest

阶段 6 (状态组件)
├── 6.1.1 ProblemsSkeleton
├── 6.1.2 ProblemsEmptyState
├── 6.1.3 ProblemsErrorState
└── 6.1.4 3 vitest

阶段 7 (联调 + E2E)
├── 7.1 全量集成
│   ├── 7.1.1 pnpm test
│   ├── 7.1.2 tsc
│   ├── 7.1.3 lint
│   └── 7.1.4 coverage
├── 7.2 DRIFT_CHECK
│   ├── 7.2.1 字段映射
│   ├── 7.2.2 5 PFS
│   └── 7.2.3 11 VR
├── 7.3 4 E2E
│   ├── 7.3.1 E1 default-view
│   ├── 7.3.2 E2 statusbar-toggle
│   ├── 7.3.3 E3 filter-clear-export
│   ├── 7.3.4 E4 persistence
│   └── 7.3.5 pnpm e2e
└── 7.4 DOC SYNC #1
    ├── 7.4.1 state-card L49 修正
    ├── 7.4.2 重建 CODEMAPS
    └── 7.4.3 dev-service health
```

---

## 总览统计

| 维度 | 数量 |
|------|------|
| 阶段数 | 7 |
| 总任务数 | **45** |
| 阶段 1 任务数 | 8 (1.1.1-1.1.4 + 1.2.1-1.2.4) |
| 阶段 2 任务数 | 10 (2.1.1-2.1.3 + 2.2.1-2.2.4 + 2.3.1-2.3.2) |
| 阶段 3 任务数 | 7 (3.1.1-3.1.3 + 3.2.1-3.2.3 + 3.3.1) |
| 阶段 4 任务数 | 9 (4.1.1-4.1.5 + 4.2.1-4.2.4) |
| 阶段 5 任务数 | 10 (5.1.1-5.1.4 + 5.2.1-5.2.6) |
| 阶段 6 任务数 | 4 (6.1.1-6.1.4) |
| 阶段 7 任务数 | 15 (7.1.1-7.1.4 + 7.2.1-7.2.3 + 7.3.1-7.3.5 + 7.4.1-7.4.3) |
| 新增文件数 | 18 (design.md §7 已列) |
| 修改文件数 | 3 (BottomPanelContent + StatusBar + state-card) |
| 自动重建 | 1 (CODEMAPS + docmap.db) |
| TDD 标记任务 | 14 (1.1.1, 1.2.1, 1.2.3, 2.1.1, 2.2.1, 3.1.1, 4.1.1, 4.2.1, 5.1.1, 5.2.1, 6.1.1 + 3 contract test) |
| CONTRACT_TEST 任务 | 5 (1.1.4, 1.2.4, 2.2.4, 2.3.2) |
| INTEGRATION 任务 | 6 (4.1.5, 4.2.4, 5.1.4, 5.2.6, 6.1.4) |
| E2E 任务 | 5 (7.3.1-7.3.5) |
| DRIFT_CHECK 任务 | 5 (2.1.2, 3.2.2, 3.3.1, 7.2.1-7.2.3) |
| 总估时 | **5-6h** (4h 任务 + 1h 联调 + 1h buffer) |

---

## 契约引用覆盖率

> **100% 任务含 contracts/ 路径 + 章节号**（除 6.1.1 6.1.2 等纯 UI 渲染任务外）

| 阶段 | 含契约引用任务数 | 总任务数 | 覆盖率 |
|------|:----:|:----:|:----:|
| 阶段 1 | 8 / 8 | 8 | 100% |
| 阶段 2 | 10 / 10 | 10 | 100% |
| 阶段 3 | 7 / 7 | 7 | 100% |
| 阶段 4 | 9 / 9 | 9 | 100% |
| 阶段 5 | 10 / 10 | 10 | 100% |
| 阶段 6 | 3 / 4 | 4 | 75% (6.1.1 Skeleton 无契约) |
| 阶段 7 | 15 / 15 | 15 | 100% |
| **总计** | **62 / 63** | **63** | **98%** |

---

## 变更文件清单（与 design.md §7 一致）

| # | 文件 | 动作 | Capability | 阶段 |
|---|------|------|:----------:|:----:|
| 1 | `src/stores/problemsFilterStore.ts` | **新增** | C2 | 1.1 |
| 2 | `src/types/diagnostic.ts` | **新增** | C1, C3, C4 | 1.2 |
| 3 | `src/types/diagnostic-events.ts` | **新增** | C2 | 1.2 |
| 4 | `src/utils/diagnostic-validation.ts` | **新增** | C1 | 1.2 |
| 5 | `src/api/diagnostic.ts` | **新增** | C1, C3, C4 | 2.1 |
| 6 | `src/hooks/useProblemsData.ts` | **新增** | C1, C3, C4 | 2.2 |
| 7 | `src/__tests__/msw/handlers/diagnostic.ts` | **新增** | C1, C3, C4 | 2.3 |
| 8 | `src/components/bottom-panel/BottomPanelProblemsView.tsx` | **新增** | C1-C7 | 3.1 |
| 9 | `src/components/layout/StatusBar.tsx` | **修改** (+25 行) | C4 | 3.2 |
| 10 | `src/components/layout/BottomPanelContent.tsx` | **修改** (1 行) | C1 | 3.3 |
| 11 | `src/components/bottom-panel/ProblemRow.tsx` | **新增** | C1, C3, C7 | 4.1 |
| 12 | `src/components/bottom-panel/ProblemsTable.tsx` | **新增** | C1, C3, C7 | 4.2 |
| 13 | `src/components/bottom-panel/ProblemsFilter.tsx` | **新增** | C2 | 5.1 |
| 14 | `src/components/bottom-panel/ProblemsToolbar.tsx` | **新增** | C3 | 5.2 |
| 15 | `src/components/bottom-panel/ProblemsSkeleton.tsx` | **新增** | C1 | 6.1.1 |
| 16 | `src/components/bottom-panel/ProblemsEmptyState.tsx` | **新增** | C5 | 6.1.2 |
| 17 | `src/components/bottom-panel/ProblemsErrorState.tsx` | **新增** | C1 | 6.1.3 |
| 18 | `src/__tests__/contracts/5 文件` | **修改** (补 expect) | C1-C7 | 阶段 1-2 |
| 19 | `src/__tests__/bottom-panel/*.test.tsx` (6 文件) | **新增** | C1-C7 | 4-6 |
| 20 | `src/__tests__/bottom-panel/states/*.test.tsx` (3 文件) | **新增** | C1, C5 | 6.1.4 |
| 21 | `e2e/15-bottom-panel-problems/e2e-E{1,2,3,4}-*.spec.ts` (4 文件) | **新增** | C1-C7 | 7.3 |
| 22 | `docs/specs/changes/15-bottom-panel-problems/.state-card.md` | **修改** | — | 7.4.1 |
| 23 | `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` | **自动重建** | — | 7.4.2 |

**总计**: 18 个新增源码文件 + 5 个新增测试目录文件 + 5 个修改 + 1 个自动重建 + 1 个状态卡修正

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-12 | 初始 tasks — 7 阶段 45 任务 + 100% 契约引用覆盖 + 4 层测试金字塔 + DRIFT_CHECK × 3 张自检表 + 依赖图 + 5-6h 总估时 |
