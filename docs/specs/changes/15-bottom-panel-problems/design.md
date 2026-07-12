# Design: 15-bottom-panel-problems

> **Change**: 15-bottom-panel-problems | **阶段**: design (Phase 5)
> **日期**: 2026-07-12 | **角色**: 前端消费方 (React 19 + Zustand + React Query)
> **输入**: [proposal.md](proposal.md) + [spec.md](specs/problems-view/spec.md) + [contracts/](./contracts/) (4 件套) + 18/10/11/07/02 归档
> **产出**: design.md（本文件）+ [tasks.md](tasks.md) + (实施后) closure-checklist.md
> **类型**: ADDITIVE 增量 — 替换 BottomPanel 「问题」Tab 占位组件，零后端/零 schema 变更
> **父变更**: 10-app-shell ✅ Accept（BottomPanel 容器） · 18-diagnostic-issues-api ✅ Accept（4 端点已实现）
> **协调 change**: 11-bottom-panel-shared（UI 规范） · 07-diagnostic-feedback ✅ 归档（FeedbackIncident 数据模型参考）

---

## 0. 文档状态说明

### 0.1 State-card 漂移说明

> ⚠️ **.state-card.md L49 漂移已识别**

15 .state-card.md L49 当前标注：`contracts/ | ⏳ | 待 contract-writer`。
**实际状态**: contracts/ 4 件套 + contract-tests/ 3 文件 + README 已于 2026-07-09 完成，与 18 权威源对齐（含 2026-07-11 M1 迁移 URL 复数化同步）。

**本 plan 不修 state-card**（plan 阶段不修状态卡，留给 doc-updater 阶段 5.5 DOC SYNC #1 一次性修正）。
建议下一阶段委派 doc-updater 时**优先**更新 .state-card.md L49 为 ✅ + 推进到 design 阶段。

### 0.2 GitNexus Impact 段（实施前必做）

| 查询 | 命令 | 结果 | 风险等级 |
|------|------|------|----------|
| `BottomPanelProblemsView` (新符号) | `impact({target: "BottomPanelProblemsView", direction: "upstream", repo: "AIMediaHubDesktop"})` | 0 命中（符号尚未存在） | 🟢 LOW（新增）|
| `BottomPanelContent` (目标修改点) | 同上 | direct=0, processes=0, modules=0 | 🟢 LOW（叶子组件，无上游调用者）|
| `StatusBar` (联动修改点) | 同上 | direct=0, processes=0, modules=0 | 🟢 LOW（叶子组件，无上游调用者）|
| `panelStore.setActiveBottomPanelTab` (复用 API) | `query({query: "panelStore setActiveBottomPanelTab"})` | 6 命中（10-app-shell 既有 6 调用方）| 🟢 LOW（强类型 API，零修改风险）|
| `layoutStore.toggleBottomPanel` (复用 API) | 同上 | 既有 StatusBar 已用，无冲突 | 🟢 LOW（既有 API）|

**风险总结**: 🟢 **LOW** — 本 change 是**纯前端 + 零后端 + 零 schema + 零共享 API 破坏**。唯一修改点：
1. `BottomPanelContent.tsx` 1 行替换（`<ProblemsPlaceholder />` → `<BottomPanelProblemsView />`）+ 移除本地 `ProblemsPlaceholder` 函数
2. `StatusBar.tsx` 增量新增「🔴 N 个问题」按钮 + 联动 onClick 处理器（不修改现有逻辑）
3. 8 个新文件（详见 §5 D1 组件结构）

**关键受影响文件**:
1. `src/components/layout/BottomPanelContent.tsx`（修改 1 行）
2. `src/components/layout/StatusBar.tsx`（增量新增按钮）
3. `src/components/bottom-panel/BottomPanelProblemsView.tsx`（新增容器）
4. `src/components/bottom-panel/problems/{ProblemsTable, ProblemRow, ProblemsFilter, ProblemsToolbar, ProblemsSkeleton, ProblemsEmptyState, ProblemsErrorState}.tsx`（新增 7 个子组件）
5. `src/stores/problemsFilterStore.ts`（新增 Zustand + persist）
6. `src/hooks/useProblemsData.ts`（新增 React Query hook）
7. `src/api/diagnostic.ts`（新增 4 端点类型化封装）
8. `src/types/diagnostic.ts`（新增 DiagnosticIssue TS 类型镜像）
9. `src/types/diagnostic-events.ts`（新增 ProblemsFilterChangeEvent 类型）
10. `src/utils/diagnostic-validation.ts`（新增校验工具）
11. `src/__tests__/msw/handlers/diagnostic.ts`（新增 MSW handler）
12. `src/__tests__/contracts/{api-contracts, problemsFilterStore, useProblemsData, events, validation}.test.ts`（新增 5 个 contract test）

---

## 1. 文档索引查询结果

> 按照 V7 Planner [MUST] 要求，设计前执行 doc-map-manager 查询。

| 查询主题 | 命令 | 结果 | 设计影响 |
|----------|------|------|----------|
| `BottomPanel` 全文索引 | `query-index.py --lookup "BottomPanel"` | 10-app-shell/prototypes/bottom-panel.md + 10 contracts/ | 容器已就位，仅替换占位 |
| `panelStore` 全文索引 | `query-index.py --lookup "panelStore"` | 10 panelStore.ts + 10 contracts/api-contracts.md | 复用 `setActiveBottomPanelTab` API |
| `layoutStore` 全文索引 | `query-index.py --lookup "layoutStore"` | 10 layoutStore.ts + 10 contracts | 复用 `toggleBottomPanel` API |
| `ProblemsPlaceholder` 全文索引 | `query-index.py --lookup "ProblemsPlaceholder"` | 1 命中：src/components/layout/BottomPanelContent.tsx:41-47 | 唯一替换点 |
| `FeedbackIncident` 全文索引 | `query-index.py --lookup "FeedbackIncident"` | 1 命中：07-diagnostic-feedback/contracts/domain-models.md | 07 数据模型参考，不复用（同义但不同名）|
| `diagnostic` 全文索引 | `query-index.py --lookup "diagnostic"` | 7 命中（07 归档 + 18 归档 + 10 原型）| 18 已就位，本 change 消费方 |
| `Zustand persist` 全文索引 | `query-index.py --lookup "Zustand persist"` | 11 命中（10 多个 store 已用）| 复用现有模式 |
| `@tanstack/react-query` 全文索引 | `query-index.py --lookup "react-query"` | 02-asset-management 集成 | 复用现有集成，不引入新依赖 |
| `MSW` 全文索引 | `query-index.py --lookup "MSW"` | 02-asset-management 集成 + 测试目录 | 复用现有 MSW handlers 目录 |
| `sonner` 全文索引 | `query-index.py --lookup "sonner"` | 07-diagnostic-feedback 集成 | 复用现有 toast |

> **结论**: 本 change 全部复用既有模式（Zustand persist / React Query / MSW / sonner），零新依赖，零新模块，零共享 API 破坏。

---

## 2. 方案对比（D1-D8）

> 每个 D 章节必含：**现状**（已 Accept 复用资源）→ **方案 A**（✅ 推荐）→ **方案 B** → **理由** → **影响范围**

### 2.1 D1: 组件分层架构

#### 现状

10-app-shell 已 Accept 的 BottomPanel 容器（`src/components/layout/BottomPanel.tsx` + `BottomPanelTabBar.tsx` + `BottomPanelContent.tsx`）就位，`BottomPanelContent.tsx:41-47` 存在 `ProblemsPlaceholder` 函数（占位）。12-bottom-panel-logs 已实施 `LogsView` 容器（`src/components/bottom-panel/logs/`）作为参考模式。

#### 方案 A: 容器-列表-行-工具栏 4 层（✅ 推荐）

**设计**:
```
BottomPanelProblemsView (容器, 订阅 store + 协调 3 状态)
├── ProblemsToolbar (工具栏, 多选 + 批量操作)
├── ProblemsFilter (过滤器下拉, 持久化联动)
├── ProblemsTable (列表, 渲染 ProblemRow[])
│   └── ProblemRow (单行, emoji + 描述 + 来源 + 时间 + checkbox)
└── 状态组件: ProblemsSkeleton (加载) | ProblemsEmptyState (空) | ProblemsErrorState (错误)
```

**优势**:
- **沿用 12-logs 模式**: 12 实施的 `LogsView` 容器 + 子组件分层已被 10 接受，本方案风格一致
- **职责清晰**: 容器 = 状态协调；列表 = 行迭代；行 = 单一渲染；工具栏 = 批量操作
- **测试粒度细**: 5 个组件 + 1 个容器可独立 vitest 单元测试
- **复用底层**: 8 个组件均可单独复用（如 ProblemRow 未来可被 DetailPanel 复用）
- **文件大小可控**: 12-logs 经验显示每组件 50-150 行，8 个文件均 < 400 行（ADR-008）

**劣势**:
- **文件数较多**: 8 个新文件（vs 1 个大文件）
- **容器协调稍重**: 容器需管理 loading/error/empty/data 4 状态切换

**复杂度**: 中 | **风险**: 🟢 LOW（沿用 12 成熟模式）

---

#### 方案 B: 单文件大组件

**设计**:
- 1 个 `ProblemsView.tsx`（~600 行）内含全部逻辑

**优势**:
- **文件数少**: 1 个新文件
- **简单粗暴**: 无组件间 props 传递

**劣势**:
- **违反 ADR-008**: 400 行硬上限
- **测试粒度粗**: 只能测整个组件，无法测单个 ProblemRow
- **不可复用**: 任何子组件都无法独立复用
- **同 12 风格不一致**: 10-app-shell 接受的分层模式被破坏
- **props drilling**: 容器内 all-in-one，useState/useEffect 混在一起

**复杂度**: 低 | **风险**: 🟡 MEDIUM（违反 ADR-008 + 测试困难）

---

#### 决策：选择方案 A

**理由**:
1. 12-logs 已建立容器-子组件分层模式，10 接受，15 沿用降低一致性风险
2. ADR-008 400 行硬上限 → 单文件方案 B 不可行
3. 8 个组件各有独立测试，便于 reviewer 7 维度逐项打勾
4. 多选状态（`selectedIds: Set<string>`）仅在容器 + 工具栏 + 列表 3 处需要，最适合容器层

**影响范围**: 新增 8 个组件文件（详见 §5）+ 1 个容器 + 1 个测试目录

---

### 2.2 D2: 状态管理架构

#### 现状

- 10-app-shell 已就位 `panelStore`（BottomPanelTab 联合类型 + setActiveBottomPanelTab）+ `layoutStore`（bottomPanelOpen / bottomPanelHeight / toggleBottomPanel）
- 11-bottom-panel-shared intake 已确立 Zustand persist key 规范（`amh-<domain>-<slice>` 命名）
- 02-asset-management 已集成 `@tanstack/react-query` 5
- 07-diagnostic-feedback 已有 `feedback.ts` (前端 ring buffer 20 + 共享去重) — **不直接复用**（07 是临时 ring buffer，15 是持久化后端拉取）

#### 方案 A: problemsFilterStore (Zustand + persist) + useProblemsData (React Query) 双轨（✅ 推荐）

**设计**:
```
持久化层 (跨会话):
  useProblemsFilterStore (Zustand + persist, key='amh-problems-filter')
    ├── filter: 'all' | 'error' | 'warning' | 'info'
    ├── setFilter(value)  [enum 校验, INV-PFS-01]
    └── reset()

临时层 (组件实例):
  BottomPanelProblemsView 内部 useState:
    └── selectedIds: Set<string>  [多选状态, 不持久化]

数据层 (服务端同步):
  useProblemsData() (React Query, refetchInterval 30s)
    └── queryKey: ['diagnostic', 'issues']
    └── 返回: { issues, total, unresolved } + isLoading + error
```

**优势**:
- **filter 持久化 + selectedIds 不持久化**: 持久化范围最小化（仅用户偏好），避免跨会话选中残留陈旧 ID
- **React Query 自动重试 + 缓存**: 与 02-asset-management 复用同一 QueryClient 实例
- **Zustand persist 与 10 既有 store 风格一致**: panelStore/layoutStore 已有大量案例
- **Key 命名遵循 11 规范**: `amh-problems-filter` (kebab-case，无 dot)
- **setFilter enum 校验**: 防止外部直接 setState 注入非法值（INV-PFS-01）

**劣势**:
- **3 套状态管理**: 持久化 store + 组件 useState + React Query，对新人不友好
- **setFilter 同步事件**: 需 dispatch CustomEvent 给列表订阅（events.md §2.1）

**复杂度**: 中 | **风险**: 🟢 LOW（沿用 10 + 02 成熟模式）

---

#### 方案 B: 全部入单个 Zustand store

**设计**:
- 1 个 `problemsStore` 含 filter + selectedIds + issues data + loading

**优势**:
- **单一 store 统一管理**

**劣势**:
- **React Query 数据入 Zustand 违反 YAGNI**: React Query 已提供缓存/重试/loading 状态
- **持久化粒度失控**: 若 partialize 不慎，会持久化 issues 临时数据
- **不与 02 一致**: 02 已确立「React Query 持数据 + Zustand 持 UI 偏好」分界

**复杂度**: 低 | **风险**: 🟡 MEDIUM（破坏既有分界 + 持久化风险）

---

#### 决策：选择方案 A

**理由**:
1. 11-bottom-panel-shared 规范明确「持久化 = 用户偏好」，非数据
2. 02-asset-management 已确立「React Query = 数据 / Zustand = UI 偏好」分界
3. INV-PFS-01/02/03/04/05 5 个 invariant 要求严格 setFilter 校验 → 必须用 Zustand action
4. selectedIds 生命周期 = 单次 BottomPanel 打开期间，跨会话无意义 → 不入 persist

**影响范围**: 新增 `src/stores/problemsFilterStore.ts` + `src/hooks/useProblemsData.ts` 2 个文件

---

### 2.3 D3: API 消费架构

#### 现状

18-diagnostic-issues-api ✅ Accept，4 端点（GET list / DELETE resolved / GET export / DELETE single）已实现并实测 HTTP 200。18 acceptance-scorecard 4.43/5.0 验证 31/31 测试通过。15 消费方契约 `contracts/api-contracts.md` 已与 18 字面一致（含 2026-07-11 M1 迁移后复数 URL）。

#### 方案 A: 类型化 API 工具 + React Query hook 分层（✅ 推荐）

**设计**:
```
src/api/diagnostic.ts          [类型化封装, 4 函数]
  ├── getIssues(filters) → GetIssuesResponse
  ├── deleteIssue(id) → DeleteIssueResponse      [V2 预留, proposal 未列]
  ├── clearResolvedIssues() → DeleteResolvedResponse
  └── exportDiagnosticBundle() → { filename, blob }

src/hooks/useProblemsData.ts   [React Query 封装, 1 hook]
  ├── useProblemsData(filters) → { data, isLoading, error, refetch }
  ├── sanitizeFilters(filters) → URLSearchParams  [校验, INV-VR-*]
  └── exportMutation: useMutation(exportDiagnosticBundle)
  └── clearMutation: useMutation(clearResolvedIssues) + invalidate
```

**优势**:
- **类型安全**: 4 端点签名 + 响应类型来自 `src/types/diagnostic.ts` 镜像
- **测试简单**: `src/api/diagnostic.ts` 4 函数可独立 mock + 测；hook 测 queryFn 即可
- **sanitizeFilters 集中**: 11 个 INV-VR-* invariant 集中在一处校验
- **复用 18 权威契约**: 字段类型 100% 对齐 18 acceptance-scorecard §4.2 字段映射
- **mutation 触发 invalidate**: DELETE 成功后自动 refetch，符合 18 archive 模式

**劣势**:
- **文件数 +1**: 多一层（hooks + api）vs 直接在 hook 内 fetch

**复杂度**: 中 | **风险**: 🟢 LOW（沿用 18 契约 + 02 React Query 模式）

---

#### 方案 B: 全部塞进 hook

**设计**:
- `useProblemsData` 内直接 fetch，无单独 `src/api/diagnostic.ts`

**优势**:
- **文件数少**

**劣势**:
- **DELETE / GET export 难复用**: 多选「导出选中」/「删除单个」等场景需另外写函数
- **sanitizeFilters 散落**: 校验逻辑无集中位置，INV-VR-* 难追踪
- **导出 blob 处理不在 hook**: 浏览器下载逻辑需在组件中实现，混关注点

**复杂度**: 低 | **风险**: 🟡 MEDIUM（删除/导出逻辑散落 + 难扩展）

---

#### 决策：选择方案 A

**理由**:
1. 18 acceptance-scorecard §4.2 已建立字段映射自检 → 类型化封装便于对齐
2. `src/api/diagnostic.ts` 4 函数可被 14/16/17 等其他 change 复用（统一出口）
3. mutation invalidate 模式（DELETE → refetch list）在 02 已成熟
4. INV-VR-* 11 个 invariant 集中校验，便于 reviewer 7 维度 PASS

**影响范围**: 新增 2 个文件（`src/api/diagnostic.ts` + `src/hooks/useProblemsData.ts`），不修改 18 端任何代码

---

### 2.4 D4: 数据流时序

#### 现状

- 02-asset-management 集成 React Query 5，QueryClient 在 root 注入
- 18 4 端点均已实现并实测可用
- spec §3 S1-S7 定义完整 BDD 场景

#### 方案 A: 单向数据流（顶部 fetch + 派生过滤）（✅ 推荐）

**设计**:
```
ErrorBoundary (路由级, 已有)
  └── BottomPanelContent (10 已有)
      └── BottomPanelProblemsView (mount 时)
          ├── useProblemsData() 一次性 fetch all issues (refetchInterval 30s)
          ├── useProblemsFilterStore → filter
          ├── useMemo(() => filteredIssues, [issues, filter])  → 客户端过滤
          ├── ProblemsTable (filteredIssues)
          └── 状态分支:
              ├── isLoading && !data → <ProblemsSkeleton />
              ├── !isLoading && data && data.issues.length === 0 → <ProblemsEmptyState />
              ├── error → <ProblemsErrorState />
              └── 正常 → <ProblemsTable />
```

**优势**:
- **单一数据源**: 顶部 fetch → 派生过滤 → 列表消费，无状态碎片化
- **客户端过滤 vs 服务端过滤**: 15 spec §0.2 OOS-3 明确「filter 仅前端」→ 4 端点 GET list 不带 filter（与 18 端 filter 参数不一致；15 不调用 18 的 `?level=` 参数）
- **30s 轮询**: 满足 INV-I3 计数同步
- **React Query 自动 loading/error**: 无需 useState 手动管理
- **filteredIssues 用 useMemo**: 避免每次渲染重新计算

**劣势**:
- **每次 refetch 都重新过滤**: 1000 条数据下 O(N) — 量级 < 1000（proposal 声明）→ 接受

**复杂度**: 低 | **风险**: 🟢 LOW

---

#### 方案 B: 服务端过滤（每次切换 filter 调 1 次 18）

**设计**:
- 切 filter → useProblemsData 重新 queryFn → 18 端 `?level=error` 过滤

**优势**:
- **服务端过滤性能好**（数据量大时）

**劣势**:
- **18 端 filter 是单值**: spec §1.1.2 明确 `level` 是单值，前端 4 选 1 每次都需新请求
- **UX 闪烁**: 切换 filter 期间显示 skeleton（spec S2 明确「不闪烁」）
- **spec §0.2 OOS-3**: 「问题优先级排序（默认时间倒序即可）」→ filter 仅前端
- **额外网络往返**: 4 选 1 切换浪费 4 次请求

**复杂度**: 中 | **风险**: 🟡 MEDIUM（spec 违背 + UX 闪烁）

---

#### 决策：选择方案 A

**理由**:
1. spec §3 S2 明确「不闪烁」→ 必须客户端过滤
2. spec OOS-3 明确服务端 filter 不在 scope
3. 数据量级 < 1000（proposal 声明 + I1 验证）→ 客户端过滤 O(N) 可接受
4. 18 端 `?level=` 参数是 18 设计给 02 等其他消费方用，15 契约 §1.1.2 标注「前端用 store filter 处理多选」

**影响范围**: 容器组件 1 个 useMemo + 1 个 fetch hook

---

### 2.5 D5: 多选 + 批量操作

#### 现状

- spec §3 S4/S7 定义批量清除 + 复制选中 BDD
- proposal C3 明确「批量操作工具栏」
- StatusBar 已有 handleOpenTasks 模式（toggle + openModule 联动）

#### 方案 A: 容器层 useState + 工具栏 + 列表 3 处协作（✅ 推荐）

**设计**:
```
BottomPanelProblemsView 内部:
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

ProblemRow props:
  - issue: DiagnosticIssue
  - selected: boolean
  - onToggle: (id: string) => void

ProblemsToolbar props:
  - issues: DiagnosticIssue[] (全量)
  - selectedIds: Set<string>
  - onClearResolved: () => void  → clearResolvedIssues mutation
  - onCopySelected: () => void  → serializeSelectedToMarkdown + clipboard
  - onExport: () => void         → exportDiagnosticBundle mutation

行为:
  - 勾选/取消 → setSelectedIds (immutable Set)
  - 「全选」/「反选」 工具栏内按钮
  - 「清除已解决」 → 弹 sonner confirm → clearResolvedIssues
  - 「复制选中」 → 序列化 selectedIds → navigator.clipboard.writeText
  - 「导出诊断包」 → 全量 export（不依赖 selectedIds，按 spec S6）
```

**优势**:
- **selectedIds 不持久化**: 跨会话无意义（spec I1 不变式 + 11 intake 规范）
- **immutable Set**: 避免直接 mutate 触发 React 渲染
- **immutable toggle 性能**: Set.has() O(1)，新 Set 引用触发 re-render
- **复制 Markdown 复用 07 风格**: spec S7 明确「与 07 serializeBundleToText 风格一致」
- **导出是全量**: spec S6 明确「不依赖选中」，与清空/复制行为不同

**劣势**:
- **3 组件 props 传递**: 容器 → 工具栏/列表/行
- **多选 + 过滤组合状态**: 过滤后已选中的 ID 可能不在 filteredIssues 中 → 工具栏徽标显示「已选 N 项（过滤后 K 项）」

**复杂度**: 中 | **风险**: 🟢 LOW

---

#### 方案 B: 全部入 Zustand problemsStore

**设计**:
- selectedIds + filter + issues 全部入单个 store

**优势**:
- **单一 store**

**劣势**:
- **违反 D2 决策**（Zustand 仅持 UI 偏好，不持数据）
- **持久化风险**: partialize 必须小心排除 selectedIds + issues
- **跨实例残留**: 多个 BottomPanelProblemsView 实例（理论上）会共享 selectedIds

**复杂度**: 低 | **风险**: 🟡 MEDIUM

---

#### 决策：选择方案 A

**理由**:
1. 11 intake 规范 + D2 决策「Zustand 持 UI 偏好，React Query 持数据」
2. selectedIds 是临时 UI 状态（容器实例级），不入 persist
3. 容器层 useState 是 React 官方推荐临时状态位置
4. immutable Set 模式已在 02 等其他 change 验证

**影响范围**: 容器 1 useState + 工具栏 3 props + 列表 2 props

---

### 2.6 D6: StatusBar 联动

#### 现状

- 10-app-shell StatusBar 已有 `handleOpenTasks` 模式（toggle + openModule 联动）
- spec §3 S3 BDD 明确「点击 🔴 N 个问题 → 展开 + 切到 problems Tab」
- panelStore 已有 `setActiveBottomPanelTab(tab: BottomPanelTab)` API

#### 方案 A: 新增诊断计数按钮（与 handleOpenTasks 同模式）（✅ 推荐）

**设计**:
```typescript
// StatusBar.tsx 增量
import { useProblemsData } from '@/hooks/useProblemsData';
import { usePanelStore } from '@shared/stores/panelStore';
import { useLayoutStore } from '@shared/stores/layoutStore';

export default function StatusBar() {
  // ... 既有
  const { data } = useProblemsData();  // 订阅 unresolved 计数
  const setActiveTab = usePanelStore((s) => s.setActiveBottomPanelTab);
  const bottomPanelOpen = useLayoutStore((s) => s.bottomPanelOpen);
  const toggleBottomPanel = useLayoutStore((s) => s.toggleBottomPanel);

  const handleOpenProblems = useCallback(() => {
    if (!bottomPanelOpen) toggleBottomPanel();    // 展开
    setActiveTab('problems');                      // 切 Tab
    // 再次点击：toggleBottomPanel 会折叠（spec S3 第二次点击场景）
  }, [bottomPanelOpen, toggleBottomPanel, setActiveTab]);

  // 渲染（左侧新增）
  <button
    onClick={handleOpenProblems}
    className="flex items-center gap-1 hover:text-foreground"
    title="打开问题面板"
  >
    {unresolvedCount === 0 ? (
      <>
        <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
        <span>无问题</span>
      </>
    ) : (
      <>
        <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
        <span>🔴 {unresolvedCount >= 10 ? '9+' : unresolvedCount} 个问题</span>
      </>
    )}
  </button>
```

**优势**:
- **复用 handleOpenTasks 模式**: toggle + setTab 已在 StatusBar 验证
- **订阅 useProblemsData**: 复用容器同 hook 实例，共享 React Query 缓存
- **count === 0 显示绿色**: spec I3 明确
- **count >= 10 显示 9+**: spec I3 明确「避免过宽」
- **不修改既有逻辑**: 仅在 StatusBar 左侧「任务计数」前新增按钮

**劣势**:
- **StatusBar 耦合 useProblemsData**: 跨 change 模块依赖（但已在 spec §1.0 接受）

**复杂度**: 低 | **风险**: 🟢 LOW

---

#### 方案 B: 独立 `<DiagnosticBadge>` 子组件

**设计**:
- StatusBar 引入新组件 `<DiagnosticBadge />`

**优势**:
- **组件解耦**

**劣势**:
- **多此一举**: 单个按钮不值得抽组件
- **与 handleOpenTasks 风格不一致**: 既有模式是内联
- **额外 import 链**: 跨目录耦合更复杂

**复杂度**: 低 | **风险**: 🟢 LOW（无明显收益）

---

#### 决策：选择方案 A

**理由**:
1. 既有 handleOpenTasks 模式（toggle + openModule）已在 10 接受
2. 1 个按钮不值得抽组件（YAGNI）
3. 复用 useProblemsData 共享 React Query 缓存
4. 计数显示规则（绿/红/9+）已在 spec I3 锁定

**影响范围**: StatusBar.tsx 增量 ~25 行（不修改既有 87 行）

---

### 2.7 D7: 空数据 + 加载 + 错误状态

#### 现状

- 10-app-shell `ProblemsPlaceholder` 显示「⚠ 未检测到问题」文案（与 spec I3「✅」不同，spec 已纠正）
- 02-asset-management 已有 Skeleton + EmptyState + ErrorState 模式
- spec §3 S5 BDD 明确空数据状态文案

#### 方案 A: 3 个独立状态组件（✅ 推荐）

**设计**:
```
容器状态分支:
  if (isLoading && !data)           → <ProblemsSkeleton />  (5 行 shimmer)
  if (error)                         → <ProblemsErrorState error={error} />
  if (data && data.issues.length === 0)
                                      → <ProblemsEmptyState />
  else                                → <ProblemsTable issues={filteredIssues} />

ProblemsSkeleton: 5 行 shimmer（与 12-logs Skeleton 风格一致）
ProblemsEmptyState:
  - 主文案: "✅ 未检测到问题"
  - 副文案: "应用运行正常"
  - 工具栏「清除已解决」/「导出诊断包」disabled
ProblemsErrorState:
  - 主文案: "⚠️ 加载问题失败"
  - 副文案: error.message
  - 「重试」按钮 → useProblemsData.refetch
```

**优势**:
- **沿用 02-asset-management 模式**: Skeleton + EmptyState + ErrorState 三件套
- **文案遵循 spec I3 + 11 规范**: 状态 emoji（✅/⚠️/🔴）+ 中文 + 副文案
- **错误状态可重试**: 不静默失败（spec AC-10）
- **空态禁用工具栏**: 防误操作（spec S5）

**劣势**:
- **3 个额外组件文件**: 容器代码多 3 状态分支

**复杂度**: 低 | **风险**: 🟢 LOW

---

#### 方案 B: 1 个大组件内联 3 状态

**优势**:
- **文件数少**

**劣势**:
- **违反 ADR-008 + D1 决策**
- **测试粒度粗**
- **复用困难**: 未来其他模块也想用 EmptyState 风格

**复杂度**: 低 | **风险**: 🟡 MEDIUM

---

#### 决策：选择方案 A

**理由**:
1. 02-asset-management 三件套模式已成熟
2. 8 个组件中有 3 个是状态组件，文件名清晰（vs 1 个文件 3 状态混在一起）
3. 测试粒度细，3 个组件各自 vitest

**影响范围**: 新增 3 个状态组件文件

---

### 2.8 D8: 测试策略

#### 现状

- 02-asset-management 集成 vitest + RTL + MSW
- 15 contracts/contract-tests/ 已有 5 个文件 39 用例骨架（4 文件 + 1 README）
- spec §11.1/§11.2 给出 BDD + Invariant 矩阵
- 12-bottom-panel-logs（假设，类似模式）已建 e2e 目录

#### 方案 A: 4 层测试金字塔（✅ 推荐）

**设计**:
```
G1 单元测试 (vitest, 60% 覆盖):
  - problemsFilterStore.test.ts (6 用例, INV-PFS-01~05)
  - validation.test.ts (11 用例, INV-VR-*)
  - diagnostic-validation.test.ts (5 用例)
  - diagnostic-api.test.ts (4 端点 happy + error, MSW mock)

G2 集成测试 (vitest + RTL + MSW, 25%):
  - BottomPanelProblemsView.test.tsx (loading/error/empty/data 4 状态)
  - ProblemsTable.test.tsx (5 行渲染 + 排序验证)
  - ProblemRow.test.tsx (emoji 渲染 + description 截断)
  - ProblemsFilter.test.tsx (下拉切换 + 持久化)
  - ProblemsToolbar.test.tsx (清除/复制/导出 3 按钮)
  - StatusBar-联动.test.tsx (handleOpenProblems 单元)

G3 组件测试 (vitest + RTL, 10%):
  - ProblemsSkeleton.test.tsx
  - ProblemsEmptyState.test.tsx
  - ProblemsErrorState.test.tsx

G4 E2E (Playwright, 5%):
  - 15-bottom-panel-problems/e2e-{E1, E2, E3, E4}.spec.ts
  - E1 启动应用 → 模拟 issue → BottomPanel 切到 problems → 看到问题
  - E2 StatusBar 联动完整路径（折叠→展开→折叠）
  - E3 过滤 + 批量清除 + 导出全流程
  - E4 持久化 + 刷新恢复
```

**优势**:
- **G1-G4 比例符合 ADR-024 测试金字塔**（60% / 25% / 10% / 5%）
- **复用 02 vitest + RTL + MSW 模式**: 已有成熟配置
- **E4 持久化单独测**: F5 刷新场景需真实 localStorage，Playwright 适配
- **39 contract test 骨架** 全部已有 → 实施时仅补 `expect()` 断言

**劣势**:
- **测试文件数较多**: G1 (4) + G2 (6) + G3 (3) + G4 (4) = 17 文件
- **G4 E2E 启动开销**: Playwright 启动应用 + dev service

**复杂度**: 中 | **风险**: 🟢 LOW

---

#### 方案 B: 仅组件测试 + E2E（无 G1 单元）

**设计**:
- 跳过 G1 单元测试，靠 G2 组件测试覆盖

**优势**:
- **测试文件少**

**劣势**:
- **违反 ADR-024 测试金字塔**: 单元测试应占 60%
- **边界用例难覆盖**: setFilter('hacker') 等需 G1 spy console.warn，组件测试难定位
- **DRIFT 风险**: G1 是契约 vs 代码自检主战场（15 contracts/validation.test.ts 11 用例）

**复杂度**: 低 | **风险**: 🟡 MEDIUM（违反 ADR-024）

---

#### 决策：选择方案 A

**理由**:
1. ADR-024 测试金字塔 G0-G7 是项目硬性要求
2. 15 contracts/contract-tests/ 已建 39 用例骨架 → G1 工作量已大幅降低（仅补断言）
3. 11 个 INV-VR-* 校验规则 + 5 个 INV-PFS-* store 规则必须 G1 单元测
4. E2E 仅覆盖 S1-S7 主路径，细节靠 G1/G2

**影响范围**: 17 个测试文件（4 + 6 + 3 + 4）

---

## 3. 推荐方案总览

| 子系统 | 决策 | 核心理由 |
|--------|------|----------|
| 组件分层 | **D1 方案 A**: 容器-列表-行-工具栏 4 层 + 3 状态组件 | 沿用 12-logs 模式 + ADR-008 + 测试粒度 |
| 状态管理 | **D2 方案 A**: problemsFilterStore (Zustand persist) + useProblemsData (React Query) + selectedIds (useState) | 11 规范 + 02 分界 + 持久化最小化 |
| API 消费 | **D3 方案 A**: 类型化 `src/api/diagnostic.ts` 4 函数 + `useProblemsData` hook | 18 契约对齐 + 可复用 + sanitizeFilters 集中 |
| 数据流 | **D4 方案 A**: 顶部 fetch + 客户端过滤 useMemo | spec S2 不闪烁 + OOS-3 服务端 filter 不在 scope |
| 多选 + 批量 | **D5 方案 A**: 容器 useState + 工具栏/列表协作 | 11 规范 + 临时 UI 状态不入 store |
| StatusBar 联动 | **D6 方案 A**: 新增按钮 + handleOpenProblems (同 handleOpenTasks 模式) | 10 既有模式 + YAGNI + spec I3 计数规则 |
| 空/加载/错误 | **D7 方案 A**: 3 独立状态组件 | 02 三件套 + 测试粒度 + 文案遵循 spec/11 规范 |
| 测试策略 | **D8 方案 A**: 4 层测试金字塔 G1-G4 | ADR-024 + 39 骨架 + 11 INV 必 G1 |

---

## 4. 架构设计说明

### 4.1 整体架构

```
┌──────────────────────────────────────────────────────────────────┐
│                    Frontend (React 19)                            │
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐    │
│  │  BottomPanelContent (10 既有, 修改 1 行)                   │    │
│  │  activeTab='problems' → <BottomPanelProblemsView />         │    │
│  └──────────────────────┬───────────────────────────────────┘    │
│                         │ mount                                    │
│                         ▼                                          │
│  ┌──────────────────────────────────────────────────────────┐    │
│  │  BottomPanelProblemsView (容器, 协调 4 状态)              │    │
│  │  ─────────────────────────────────────────────────────    │    │
│  │  useProblemsData() → { data, isLoading, error, refetch } │    │
│  │  useProblemsFilterStore → filter + setFilter              │    │
│  │  useState<Set<string>> → selectedIds (临时)               │    │
│  │  useMemo(filteredIssues, [issues, filter])                 │    │
│  │                                                             │    │
│  │  状态分支:                                                  │    │
│  │    isLoading → <ProblemsSkeleton />                         │    │
│  │    error    → <ProblemsErrorState />                        │    │
│  │    data empty → <ProblemsEmptyState />                     │    │
│  │    else     → <ProblemsTable issues={filtered} />           │    │
│  └────────┬────────────┬────────────┬────────────┬────────────┘    │
│           │            │            │            │                    │
│           ▼            ▼            ▼            ▼                    │
│  ┌─────────────┐ ┌───────────┐ ┌──────────┐ ┌──────────────┐         │
│  │ Problems    │ │ Problems  │ │ Problems │ │ Problems     │         │
│  │ Toolbar     │ │ Filter    │ │ Table    │ │ Skeleton/    │         │
│  │ (3 按钮)    │ │ (4 选项)  │ │ (5 行)   │ │ Empty/Error  │         │
│  └─────────────┘ └───────────┘ └──────────┘ └──────────────┘         │
│                          │                                          │
│  ┌───────────────────────┴──────────────────────────────────┐    │
│  │  src/hooks/useProblemsData.ts (React Query 封装)         │    │
│  │  src/api/diagnostic.ts (4 端点类型化函数)                  │    │
│  │  src/utils/diagnostic-validation.ts (11 INV-VR-* 校验)    │    │
│  │  src/stores/problemsFilterStore.ts (Zustand + persist)    │    │
│  │  src/types/diagnostic.ts (DiagnosticIssue 镜像)            │    │
│  └──────────────────────┬───────────────────────────────────┘    │
│                         │ HTTP                                     │
└─────────────────────────┼─────────────────────────────────────────┘
                          ▼
┌──────────────────────────────────────────────────────────────────┐
│           [18-diagnostic-issues-api ✅ Accept] 4 端点              │
│  GET /api/diagnostics/issues                                       │
│  DELETE /api/diagnostics/issues?resolved=true                      │
│  GET /api/diagnostics/export                                       │
│  DELETE /api/diagnostics/issues/{id}  (V2 预留)                    │
└──────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────┐
│  StatusBar 增量新增 (src/components/layout/StatusBar.tsx)        │
│  ────────────────────────────────────────────────────────────── │
│  + useProblemsData() → unresolved 计数                            │
│  + handleOpenProblems = () => { toggle + setActiveTab('problems') }│
│  + <button>🔴 N 个问题</button>  (左侧「任务计数」前新增)         │
│  + count === 0 → 绿色「无问题」                                   │
│  + count >= 10 → 「9+ 个问题」                                    │
└──────────────────────────────────────────────────────────────────┘
```

### 4.2 文件结构

```
src/
├── components/
│   ├── bottom-panel/                    [新增目录]
│   │   ├── BottomPanelProblemsView.tsx   [容器, ~120 行]
│   │   ├── ProblemsTable.tsx             [列表, ~80 行]
│   │   ├── ProblemRow.tsx                [单行, ~100 行]
│   │   ├── ProblemsFilter.tsx            [过滤下拉, ~60 行]
│   │   ├── ProblemsToolbar.tsx           [工具栏, ~150 行]
│   │   ├── ProblemsSkeleton.tsx          [加载, ~30 行]
│   │   ├── ProblemsEmptyState.tsx        [空态, ~40 行]
│   │   └── ProblemsErrorState.tsx        [错误, ~50 行]
│   └── layout/
│       ├── BottomPanelContent.tsx        [修改 1 行: <ProblemsPlaceholder /> → <BottomPanelProblemsView />]
│       └── StatusBar.tsx                 [增量 +25 行: 新增 handleOpenProblems + 计数按钮]
├── stores/
│   └── problemsFilterStore.ts            [Zustand + persist, ~80 行]
├── hooks/
│   └── useProblemsData.ts                [React Query hook, ~70 行]
├── api/
│   └── diagnostic.ts                     [4 端点类型化封装, ~80 行]
├── types/
│   ├── diagnostic.ts                     [DiagnosticIssue + 响应类型, ~60 行]
│   └── diagnostic-events.ts              [ProblemsFilterChangeEvent, ~30 行]
├── utils/
│   └── diagnostic-validation.ts          [6 校验函数, ~70 行]
├── shared/
│   ├── api-client.ts                     [复用, 不修改]
│   └── stores/
│       ├── panelStore.ts                 [复用, 不修改]
│       └── layoutStore.ts                [复用, 不修改]
└── __tests__/
    ├── contracts/                        [复用 5 骨架, 仅补断言]
    │   ├── api-contracts.test.ts
    │   ├── problemsFilterStore.test.ts
    │   ├── useProblemsData.test.ts
    │   ├── events.test.ts
    │   └── validation.test.ts
    ├── msw/handlers/
    │   └── diagnostic.ts                 [MSW handler, ~80 行]
    └── bottom-panel/                     [新增 G2/G3 测试]
        ├── BottomPanelProblemsView.test.tsx
        ├── ProblemsTable.test.tsx
        ├── ProblemRow.test.tsx
        ├── ProblemsFilter.test.tsx
        ├── ProblemsToolbar.test.tsx
        └── states/{Skeleton,EmptyState,ErrorState}.test.tsx

e2e/
└── 15-bottom-panel-problems/
    ├── e2e-E1-default-view.spec.ts
    ├── e2e-E2-statusbar-toggle.spec.ts
    ├── e2e-E3-filter-clear-export.spec.ts
    └── e2e-E4-persistence.spec.ts
```

### 4.3 数据流时序

```
[App boot]
  │
  ├─ root 注入 <QueryClientProvider> (02 已有)
  │
  ├─ <StatusBar /> mount
  │   └─ useProblemsData() 订阅 ['diagnostic', 'issues']
  │       └─ GET /api/diagnostics/issues (首次)
  │       └─ 返回 { issues, total, unresolved }
  │       └─ 渲染「🔴 N 个问题」(unresolved > 0) 或「🟢 无问题」(=== 0)
  │
  └─ <BottomPanelContent activeTab='problems' /> mount (用户展开 + 切 Tab 后)
      └─ <BottomPanelProblemsView /> mount
          ├─ useProblemsData() 复用 cache (无新请求)
          ├─ useProblemsFilterStore.getState() → filter
          ├─ useMemo filteredIssues = filter(issues, filter)
          ├─ selectedIds = new Set()
          │
          ├─ if isLoading && !data → <ProblemsSkeleton />
          ├─ if error → <ProblemsErrorState error />
          ├─ if issues.length === 0 → <ProblemsEmptyState />
          └─ else → <ProblemsToolbar /> + <ProblemsFilter /> + <ProblemsTable />

[用户操作]
  │
  ├─ 过滤切换
  │   └─ <ProblemsFilter onChange(value) />
  │       └─ useProblemsFilterStore.setFilter(value)
  │           ├─ enum 校验 (INV-PFS-01)
  │           ├─ setState({ filter: value })
  │           └─ persist 写入 localStorage('amh-problems-filter')
  │       └─ dispatch 'problems:filter:change' CustomEvent
  │   └─ useMemo 重算 filteredIssues
  │   └─ <ProblemsTable /> 重渲染
  │
  ├─ 勾选行
  │   └─ <ProblemRow onToggle(id) />
  │       └─ setSelectedIds(prev => new Set(prev).add(id))
  │   └─ <ProblemsToolbar /> 徽标更新「已选 N 项」
  │
  ├─ 清除已解决
  │   └─ <ProblemsToolbar onClearResolved />
  │       └─ sonner.confirm "确认清除 2 条已解决问题？"
  │       └─ 用户确认 → clearResolvedIssues() mutation
  │           └─ DELETE /api/diagnostics/issues?resolved=true
  │           └─ success → invalidate ['diagnostic', 'issues']
  │           └─ useProblemsData refetch → 新列表
  │           └─ sonner.toast.success "已清除 2 条问题"
  │
  ├─ 复制选中
  │   └─ <ProblemsToolbar onCopySelected />
  │       └─ serializeSelectedToMarkdown(selectedIds, issues)
  │       └─ navigator.clipboard.writeText(md)
  │       └─ sonner.toast.success "已复制 N 条问题到剪贴板"
  │
  └─ 导出诊断包
      └─ <ProblemsToolbar onExport />
          └─ exportDiagnosticBundle() mutation
              └─ GET /api/diagnostics/export → Blob
              └─ 浏览器原生下载 a.click() → 文件保存
              └─ sonner.toast.success "诊断包已下载"

[StatusBar 联动]
  │
  └─ 用户点击 <StatusBar>「🔴 3 个问题」按钮
      └─ handleOpenProblems()
          ├─ if !bottomPanelOpen → toggleBottomPanel() (展开)
          └─ setActiveBottomPanelTab('problems') (切 Tab)
      └─ BottomPanelContent 重渲染 → activeTab='problems'
      └─ <BottomPanelProblemsView /> mount → 拉数据
  │
  └─ 用户再次点击
      └─ handleOpenProblems()
          ├─ if bottomPanelOpen → toggleBottomPanel() (折叠)
          └─ setActiveBottomPanelTab('problems') 保持 (spec S3 第二次)
```

---

## 5. 文档影响清单

> **V7 要求**: 必须覆盖 modules/ + ARCHITECTURE.md + contracts/。模块列表通过 query-index.py --lookup 验证（§1）。

| # | 文档 | 影响 | 操作 | 优先级 |
|---|------|------|------|:------:|
| 1 | `docs/contracts/api-contracts.md` (15) | **无变更**（已 Accept）| N/A | — |
| 2 | `docs/contracts/domain-models.md` (15) | **无变更**（已 Accept）| N/A | — |
| 3 | `docs/contracts/events.md` (15) | **无变更**（已 Accept）| N/A | — |
| 4 | `docs/contracts/validation-rules.md` (15) | **无变更**（已 Accept）| N/A | — |
| 5 | `docs/contracts/contract-tests/*.test.ts` (15) | **无变更**（已建骨架）| 实施时补 expect 断言 | 🟡 阶段 7 |
| 6 | `docs/ARCHITECTURE.md` | **无变更**（15 是 BottomPanel 5 Tab 之一，不新增模块）| N/A | — |
| 7 | `docs/modules/` | **无变更**（不新增模块文档，15 是 10 BottomPanel 增量）| N/A | — |
| 8 | `docs/adr.md` | **无变更**（D1-D8 属 change 级别，非架构级）| N/A | — |
| 9 | `docs/specs/changes/15-bottom-panel-problems/.state-card.md` L49 | 漂移修正：`⏳` → `✅` | DOC SYNC #1 修正 | 🔴 必须 |
| 10 | `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` | 自动重建（build-index.py）| DOC SYNC #1 自动 | 🔴 必须 |
| 11 | `e2e/15-bottom-panel-problems/` | 新建 4 个 E2E 文件 | 实施时建 | 🟡 阶段 7 |

**模块覆盖确认**（通过 query-index.py --lookup 验证）:

| modules/ 文件 | 本次变更影响 | 确认 |
|---------------|-------------|:--:|
| `00-plugin-system.md` | 无 | ✅ |
| `01-asset-management.md` | 无 | ✅ |
| `02-ai-services.md` | 无 | ✅ |
| `03-task-queue.md` | 无 | ✅ |
| `04-tag-system.md` | 无 | ✅ |
| `05-shared-module.md` | 无 | ✅ |
| `06-aigc-capabilities.md` | 无 | ✅ |
| `07-comfyui-integration.md` | 无 | ✅ |
| `08-diagnostic.md` | 无（属 18 模块，15 是 18 消费方） | ✅ |

---

## 6. 关键决策记录

| # | 决策 | 理由 | 来源 |
|---|------|------|------|
| D1 | 容器-列表-行-工具栏 4 层 + 3 状态组件 | 沿用 12-logs + ADR-008 + 测试粒度 | §2.1 |
| D2 | problemsFilterStore (Zustand persist) + useProblemsData (React Query) + selectedIds (useState) 三轨 | 11 规范 + 02 分界 + 持久化最小化 | §2.2 |
| D3 | 类型化 `src/api/diagnostic.ts` + `useProblemsData` hook 分层 | 18 契约对齐 + 可复用 + sanitizeFilters 集中 | §2.3 |
| D4 | 顶部 fetch + 客户端 useMemo 过滤 | spec S2 不闪烁 + OOS-3 | §2.4 |
| D5 | 容器 useState 多选 + 工具栏/列表协作 | 11 规范 + 临时 UI 状态不入 store | §2.5 |
| D6 | StatusBar 新增按钮 + handleOpenProblems 同 handleOpenTasks 模式 | 10 既有模式 + YAGNI + spec I3 计数规则 | §2.6 |
| D7 | 3 独立状态组件 (Skeleton/Empty/Error) | 02 三件套 + 测试粒度 + 文案遵循 spec | §2.7 |
| D8 | 4 层测试金字塔 G1-G4 | ADR-024 + 39 骨架 + 11 INV 必 G1 | §2.8 |
| D9 | 不修改 18 契约（消费方 100% 对齐）| 18 已 Accept + 18 acceptance-scorecard 4.43/5.0 验证 | §0 + §2.3 |
| D10 | 不修改 10-app-shell 容器（仅修改 1 行 + 增量按钮）| 10 已 Accept + 最小侵入 | §2.1 + §2.6 |
| D11 | 不复用 07 旧 FeedbackIncident 数据模型 | 18 全新 `DiagnosticIssue` 已定义，07 是临时 ring buffer | spec §7.1 + §0.2 |
| D12 | 不复用 12 之外的旧 contracts | 18 4 端点是本 change 唯一 API 依赖 | §2.3 |

---

## 7. 文件产出清单

| 文件 | 语言 | 操作 | 职责 |
|------|------|------|------|
| `src/components/bottom-panel/BottomPanelProblemsView.tsx` | TSX | **新增** | 容器：协调 4 状态 + selectedIds + filter |
| `src/components/bottom-panel/ProblemsTable.tsx` | TSX | **新增** | 列表：渲染 ProblemRow[] |
| `src/components/bottom-panel/ProblemRow.tsx` | TSX | **新增** | 单行：emoji + 描述 + 来源 + 时间 + checkbox |
| `src/components/bottom-panel/ProblemsFilter.tsx` | TSX | **新增** | 过滤下拉（4 选项）|
| `src/components/bottom-panel/ProblemsToolbar.tsx` | TSX | **新增** | 工具栏：清除/复制/导出 3 按钮 |
| `src/components/bottom-panel/ProblemsSkeleton.tsx` | TSX | **新增** | 加载状态（5 行 shimmer）|
| `src/components/bottom-panel/ProblemsEmptyState.tsx` | TSX | **新增** | 空态（✅ + 副文案）|
| `src/components/bottom-panel/ProblemsErrorState.tsx` | TSX | **新增** | 错误态（重试按钮）|
| `src/stores/problemsFilterStore.ts` | TS | **新增** | Zustand + persist, key=`amh-problems-filter` |
| `src/hooks/useProblemsData.ts` | TS | **新增** | React Query 封装 + sanitizeFilters |
| `src/api/diagnostic.ts` | TS | **新增** | 4 端点类型化封装 + DiagnosticApiError |
| `src/types/diagnostic.ts` | TS | **新增** | DiagnosticIssue + 响应类型镜像 |
| `src/types/diagnostic-events.ts` | TS | **新增** | ProblemsFilterChangeEvent 类型 |
| `src/utils/diagnostic-validation.ts` | TS | **新增** | 6 校验函数 + VALIDATION_LIMITS |
| `src/components/layout/BottomPanelContent.tsx` | TSX | **修改** | 1 行：`<ProblemsPlaceholder />` → `<BottomPanelProblemsView />` + 移除本地 `ProblemsPlaceholder` 函数 |
| `src/components/layout/StatusBar.tsx` | TSX | **修改** | 增量 +25 行：新增 handleOpenProblems + 计数按钮 |
| `src/__tests__/msw/handlers/diagnostic.ts` | TS | **新增** | MSW handlers（GET list / DELETE resolved / GET export / DELETE single）|
| `src/__tests__/contracts/{api-contracts, problemsFilterStore, useProblemsData, events, validation}.test.ts` | TS | **修改** | 5 文件已建骨架，**实施时**补 expect 断言（不在本 plan 范围）|
| `src/__tests__/bottom-panel/*.test.tsx` | TSX | **新增** | G2 集成测试 6 文件 |
| `src/__tests__/bottom-panel/states/*.test.tsx` | TSX | **新增** | G3 状态组件测试 3 文件 |
| `e2e/15-bottom-panel-problems/e2e-E{1,2,3,4}-*.spec.ts` | TS | **新增** | G4 E2E 4 文件 |
| `docs/specs/changes/15-bottom-panel-problems/.state-card.md` | MD | **修改** | 状态推进：spec → design → implement |
| `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` | MD/SQLite | **自动重建** | build-index.py |

**总计**: 18 个新文件 + 3 个修改文件 + 1 个自动重建

> ⚠️ **文件大小红线检查** (ADR-008: 400 行硬上限):
> - `BottomPanelProblemsView.tsx` 估 120 行 ✅
> - `ProblemsTable.tsx` 估 80 行 ✅
> - `ProblemRow.tsx` 估 100 行 ✅
> - `ProblemsFilter.tsx` 估 60 行 ✅
> - `ProblemsToolbar.tsx` 估 150 行 ✅
> - `ProblemsEmptyState.tsx` 估 40 行 ✅
> - `ProblemsErrorState.tsx` 估 50 行 ✅
> - `ProblemsSkeleton.tsx` 估 30 行 ✅
> - `problemsFilterStore.ts` 估 80 行 ✅
> - `useProblemsData.ts` 估 70 行 ✅
> - `api/diagnostic.ts` 估 80 行 ✅
> - `types/diagnostic.ts` 估 60 行 ✅
> - `types/diagnostic-events.ts` 估 30 行 ✅
> - `utils/diagnostic-validation.ts` 估 70 行 ✅
> - `msw/handlers/diagnostic.ts` 估 80 行 ✅

---

## 8. 技术风险与缓解

| 风险 | 概率 | 影响 | 缓解 |
|------|:----:|:----:|------|
| StatusBar 联动动画抖动 | 🟢 低 | 🟢 低 | 复用 layoutStore.toggleBottomPanel 既有 200ms ease-out（10 BDD S6）|
| 列表 1000+ 条卡顿 | 🟢 低 | 🟢 低 | proposal 已声明量级 < 1000；V2 接 12 虚拟滚动 |
| Zustand persist SSR 兼容 | 🟢 低 | 🟢 低 | Tauri WebView 无 SSR 场景 |
| MSW mock 失同步（API 变更）| 🟡 中 | 🟡 中 | 集成测试用 MSW handlers，contract 变化时 MSW 一并更新 |
| 复选框 + 过滤组合状态复杂 | 🟢 低 | 🟢 低 | useState 本地维护 selectedIds，不入 store |
| 导出 ZIP 大文件阻塞 UI | 🟡 中 | 🟡 中 | 用 `<a download>` + 浏览器原生下载，不在主线程解析 |
| setFilter 非法值绕过校验 | 🟢 低 | 🟡 中 | INV-PFS-01 + INV-PFS-02 + G1 单元测试覆盖 |
| localStorage 注入非法值不降级 | 🟢 低 | 🟡 中 | INV-PFS-04 + migrate fallback + G1 单元测试 |
| StatusBar 订阅 useProblemsData 导致 30s 全局 refetch | 🟡 中 | 🟡 低 | React Query 自动去重，共享 cache 实例，0 额外请求 |
| 18 契约 Accept 后字段变化需回流 | 🟢 极低 | 🔴 高 | 100% 对齐 18 acceptance-scorecard §4.2 字段映射（D9 锁定）|

---

## 9. ADR 引用

| ADR | 相关性 | 本次如何处理 |
|-----|--------|-------------|
| ADR-005 (REST 设计) | 4 端点遵循 REST 约定 | ✅ 不修改 18 端 |
| ADR-008 (400 行文件上限) | 估 18 文件均 ≤ 400 行 | ✅ §7 文件大小检查 |
| ADR-009 (TypeScript strict) | 全部新文件 strict 模式 | ✅ 不修改 strict 配置 |
| ADR-020 (Store 分层) | layoutStore / panelStore / workbenchStore / moduleRegistryStore 隔离 | ✅ 新增 problemsFilterStore 独立 slice |
| ADR-024 (测试金字塔) | G0-G7 层级 | ✅ D8 4 层 G1-G4 |
| ADR-025 (契约前置) | 15 契约已 Accept | ✅ 消费方 100% 对齐 18 |

**新 ADR 建议**: 无。本次 D1-D8 + D9-D12 决策属 change 级别（10 + 18 已有 ADR），不构成架构级选型。

---

## 10. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-12 | 初始 design — 8 方案对比 (D1-D8) + 推荐方案 + 架构图 + 文件结构 + 数据流时序 + 文档影响清单 + 12 个 D-prefix 决策 + 18 新文件 + 3 修改文件 |
