# Frontend Codemap — AIGC Media Hub v3

> **生成时间**: 2026-07-12（DOC SYNC #2 增量更新：15-bottom-panel-problems Review APPROVE 4.34/5.0 → 从 §2 Plan 段迁移至 §1.8 已实现段 + Store/Hook/Component/Type/Util/MSW 索引全部追加）  
> **数据源**: docs/specs/changes/ + src/ (镜像)  
> **维护规则**: 每次新 change 进入 Plan 阶段 → 同步追加该 change 的模块索引

---

## 0. 总览

| 维度 | 数量 |
|------|------|
| 活跃模块（已 Implement） | 8 (+1: 15-bottom-panel-problems, 2026-07-12 Review APPROVE 4.34/5.0) |
| 活跃模块（Plan 完成） | 2 (-1: 15 移至已实现) |
| 组件数 | 76+ (+9: 15 ProblemsView + 7 子组件 + 1 StatusBar 增量) |
| Store (Zustand 5) | 9 (+1: problemsFilterStore 实施完成) |
| Hook | 15 (+1: useProblemsData 实施完成) |
| 类型文件 | 8 (+1: diagnostic-events.ts 镜像) |
| 测试文件 | 30+ (+5: 15 problems 集成 + store + hook + validation + MSW) |

---

## 1. 已实现模块（🟢 Implement 完成）

### 1.1 01-scaffold-foundation (v3.0.0-alpha.10)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/shared/api-client.ts` | ApiClient 门面 — fetch 封装 (get/post/put/patch/delete) + EventSource + onApiError 回调 | `apiClient` |
| `src/shared/events.ts` | EventBus — SSE → CustomEvent 分发 + EventSourceManager 单例 | `eventBus` |
| `src/shared/types/common.ts` | ApiResponse\<T\> 泛型 | — |
| `src/shared/types/plugin.ts` | PluginInfo / PluginManifest / ToggleRequest | — |
| `src/shared/types/index.ts` | 类型统一导出 | — |
| `src/shared/stores/layoutStore.ts` | Zustand 5 — 布局几何状态 + 响应式断点 | `useLayoutStore` |
| `src/shared/stores/pluginStore.ts` | Zustand 5 — 插件列表 + 菜单项 + actions | `usePluginStore` |
| `src/shared/hooks/useHealth.ts` | React Hook — GET /api/v1/health 轮询 | `useHealth()` |
| `src/shared/hooks/usePlugin.ts` | React Hook — 封装插件管理 API | `usePlugin()` |
| `src/components/plugins/PluginManager.tsx` | 插件管理面板 | — |
| `src/components/plugins/PluginOutlet.tsx` | 动态路由出口 + ErrorBoundary | — |

### 1.2 02-asset-management (v3.0.0-alpha.17, 4.71/5.0 A级)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/shared/types/asset.ts` | Asset / AssetDetail / AigcMeta / StorageMount / AssetFilter | — |
| `src/shared/stores/assetStore.ts` | Zustand 5 — 资产列表 + 选中 + 筛选 | `useAssetStore` |
| `src/shared/hooks/useAssets.ts` | React Hook — 资产列表 + 筛选 | `useAssets(filter)` |
| `src/shared/hooks/useAssetDetail.ts` | React Hook — 资产详情 | `useAssetDetail(id)` |
| `src/shared/hooks/useScanProgress.ts` | React Hook — SSE 扫描进度 | `useScanProgress()` |
| `src/components/assets/` | 16 组件 (AssetGrid/List/Card/Lightbox/Toolbar/...) | — |
| `src/shared/sse-bridge.ts` | SSE EventSource 桥接 (扫描进度/事件流，自动重连) | `getSseBridge()` |

### 1.3 03-default-asset-mount (v3.0.0-alpha.17, 4.43/5.0 B级)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/components/assets/MountCard.tsx` | 增强 `is_default` badge + 条件隐藏删除按钮 | — |
| `src/shared/types/asset.ts` | 追加 `is_default: boolean` | — |

### 1.4 07-diagnostic-feedback (v3.0.0-alpha.16, 8.875/10)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/support/feedback.ts` | FeedbackIncident / FeedbackBundle + 环形缓冲 (FIFO max 20) + 去重 Map (max 50, 3s 窗口) | `buildFeedbackBundle()` |
| `src/support/feedbackNotifier.ts` | 错误归一化 (网络/超时/HTTP 三类) + reportApiError/... + installGlobalErrorCapture + toast | `installGlobalErrorCapture()` |
| `src/components/ErrorBoundary.tsx` | React ErrorBoundary + ErrorFallback + GlobalErrorFallback + "复制诊断"按钮 | — |
| `src/pages/DiagnosticTestPage.tsx` | 7 场景测试页 (网络不可达/超时/HTTP 500/422/React 错误/unhandledrejection/去重) | — |
| `src/pages/NotFoundPage.tsx` | 404 页面 | — |
| `src/components/layout/Sidebar.tsx` | 增强"诊断"菜单项 | — |

### 1.5 10-app-shell (v3.0.0-alpha.19, 4.70/5.0 A级, C15 增量)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/shared/types/workbench.ts` | Workbench 领域模型 (ModuleDef/Tab/SplitNode/DropZone 等 6 大类型) | — |
| `src/shared/types/workbench-events.ts` | Workbench CustomEvent 类型 | — |
| `src/shared/stores/workbenchStore.ts` | Zustand 5 — Tab/分屏树/DnD 状态 (~625 行) | `useWorkbenchStore` |
| `src/shared/stores/panelStore.ts` | Zustand 5 — 面板内 Tab 切换 | `usePanelStore` |
| `src/shared/stores/moduleRegistryStore.ts` | Zustand 5 — 模块注册表 (Map-based) | `useModuleRegistryStore` |
| `src/shared/hooks/useResponsive.ts` | matchMedia 响应式断点 | `useResponsive()` |
| `src/shared/hooks/useDragTab.ts` | Tab 拖拽逻辑 | `useDragTab()` |
| `src/shared/hooks/useWorkbenchShortcuts.ts` | Workbench 快捷键 | `useWorkbenchShortcuts()` |
| `src/shared/utils/dropZone.ts` | 九宫格落点计算 (computeDropZone + normalizeZone) | `computeDropZone()` |
| `src/components/layout/DesktopShell.tsx` | 7 分区容器 (TitleBar/ActivityBar/Sidebar/TabBar/WorkbenchArea/RightPanel/BottomPanel/StatusBar) | — |
| `src/components/layout/BottomPanel.tsx` | BottomPanel 容器 + BottomPanelTabBar + Content | — |

### 1.6 12-bottom-panel-logs (v3.0.0-alpha.24, 2026-07-10 DOC SYNC #2, 4.43/5.0 APPROVE)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/components/bottom-panel/LogsView.tsx` | 虚拟滚动 (react-virtuoso 10K ≥ 55 FPS) + 级别/源过滤 + 搜索 + SSE 重连横幅 | `LogsView` |
| `src/components/bottom-panel/logs/LogToolbar.tsx` | 工具栏: 级别 + 源 + 搜索 + 复制 + 导出 + 清空 + 自动滚动开关 | — |
| `src/components/bottom-panel/logs/SseReconnectBanner.tsx` | 重连状态横幅 (4 变体: 首次断开/重连中/失败/恢复) | — |
| `src/components/bottom-panel/logs/useLogStream.ts` | React Hook — 复用 sse-bridge 订阅 + 自动重连 + 状态机 (connecting/open/reconnecting) | `useLogStream()` |
| `src/shared/stores/logFilterStore.ts` | Zustand 5 — 过滤参数 (level/source/textQuery) + 选择范围 + 自动滚动开关 | `useLogFilterStore` |
| `src/shared/api-client.ts` | 扩展 `logsApi` 4 方法: get / stream / delete / export | `logsApi` |
| `src/shared/types/logs.ts` | LogEntry / LogLevel / LogSource / GetLogsParams 类型镜像 | — |
| `src/components/bottom-panel/logs/__tests__/` | 8 React 测试文件 (LogFilterBar / useLogStream / SseReconnectBanner / LogToolbar / api-client.logs / store / validation / LogEntry 渲染) | — |

**契约来源**: `docs/archive/done/12-bottom-panel-logs/contracts/api-contracts.md` — 2026-07-10 Phase 9 Archive 迁移自 `docs/specs/changes/12-bottom-panel-logs/`
**复用模式**: 09 已有 sse-bridge (10 秒断线检测 + 自动重连) + 10-app-shell 的 BottomPanel 容器 + panelStore.activeBottomPanelTab  
**关键不变量**: INV-LOGS-01 虚拟滚动 10K ≥ 55 FPS / INV-LOGS-02 SSE 4 事件 (log/clear/error/heartbeat) / INV-LOGS-03 422 错误码 6 个 (422001-422006)

### 1.7 18-diagnostic-issues-api (v3.0.0-alpha.24, 2026-07-10 DOC SYNC #2, 4.43/5.0 APPROVE)

> **提供方**: 15 ProblemsView 消费的 4 端点契约（后端实现见 [backend.md](backend.md) §1.7）

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/shared/types/diagnostic.ts` | DiagnosticIssue / DiagnosticLevel / DiagnosticSource / ListIssuesParams（镜像后端 schema） | — |
| `src/shared/api-client.ts` | 扩展 `diagnosticApi` 4 方法: list / resolve / delete / exportZip | `diagnosticApi` |

**消费方契约零回流**: 100% 字面引用 `/api/diagnostic/issues*`（15 ProblemsView 实施时直接复用，无需修改）  
**15 集成路径**: `src/components/bottom-panel/ProblemsView.tsx` → `diagnosticApi.list()` / `.delete()` / `.exportZip()`

### 1.8 15-bottom-panel-problems (v3.0.0-alpha.25, 2026-07-12 DOC SYNC #2, 4.34/5.0 APPROVE)

> **消费方契约已锁**: 100% 字面引用 `/api/diagnostics/*`（18 提供方 Accept 4.43/5.0, 2026-07-10）
> **Plan 完成**: design.md D1-D8 方案 A × 8 + D9-D12 决策 + tasks.md 7 阶段 45 任务 + 100% 契约引用覆盖（2026-07-12）
> **实施完成**: 9 组件 + 5 supporting + 2 MSW handler + 1 状态卡联动，commit 7267306 修复 2 DRIFT，192/192 tests + 0 typecheck（2026-07-12）
> **Review APPROVE**: 7 维度量化评分 4.34/5.0（2 P1 finding 不阻断：F1 spec 漂移 + F2 覆盖 gap，3 视觉证据存档）

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/components/bottom-panel/BottomPanelProblemsView.tsx` | 容器 — 协调 4 状态 (loading/error/empty/data) + selectedIds + filter 联动 | `BottomPanelProblemsView` |
| `src/components/bottom-panel/ProblemsTable.tsx` | 列表 — 4 列 (select + 级别 + 描述 + 来源 + 时间) + useMemo 倒序 (I1) | `ProblemsTable` |
| `src/components/bottom-panel/ProblemRow.tsx` | 单行 — 4 emoji 渲染 (🔴/⚠️/ℹ️/✅) + description 200 字符截断 + Tooltip + 复选框 | `ProblemRow` |
| `src/components/bottom-panel/ProblemsFilter.tsx` | 过滤下拉 — 4 选项 (all/error/warning/info) + role="radio" + aria-checked | `ProblemsFilter` |
| `src/components/bottom-panel/ProblemsToolbar.tsx` | 工具栏 — 3 按钮 (复制/导出/清除) + 「已选 N 项」+ serializeToMarkdown | `ProblemsToolbar` |
| `src/components/bottom-panel/ProblemsSkeleton.tsx` | 加载 — 5 行 shimmer | `ProblemsSkeleton` |
| `src/components/bottom-panel/ProblemsEmptyState.tsx` | 空态 — 「✅ 未检测到问题」+ 副文案 | `ProblemsEmptyState` |
| `src/components/bottom-panel/ProblemsErrorState.tsx` | 错误 — 「⚠️ 加载问题失败」+ 重试按钮 | `ProblemsErrorState` |
| `src/stores/problemsFilterStore.ts` | Zustand 5 + persist, key=`amh-problems-filter`, 5 INV-PFS-01~05 校验 | `useProblemsFilterStore` |
| `src/hooks/useProblemsData.ts` | React Query 封装 (30s refetchInterval) + sanitizeFilters 11 INV-VR-* 校验 | `useProblemsData` |
| `src/api/diagnostic.ts` | 4 端点类型化封装 (getIssues/deleteIssue/clearResolvedIssues/exportDiagnosticBundle) + DiagnosticApiError + handleDiagnosticError | 4 端点函数 |
| `src/types/diagnostic.ts` | DiagnosticIssue 镜像 + 4 响应类型 (GetIssues/DeleteIssue/DeleteResolved/ApiResponse 包装) | — |
| `src/types/diagnostic-events.ts` | ProblemsFilterChangeEvent 类型 + onProblemsEvent 安全订阅辅助 | — |
| `src/utils/diagnostic-validation.ts` | 6 校验函数 (isValidIssueLevel/isValidIssueSource/parseBooleanStrict/isValidISODate/clampLimit) + VALIDATION_LIMITS | — |
| `src/components/layout/StatusBar.tsx` | 增量 — 「🔴 N 个问题」按钮 + handleOpenProblems 联动 (F1 P1 偏差：二次点击折叠) | `StatusBar` |
| `src/components/layout/BottomPanelContent.tsx` | 1 行替换 — `<ProblemsPlaceholder />` → `<BottomPanelProblemsView />` | — |
| `src/__tests__/msw/handlers/diagnostic.ts` | MSW handlers — GET list / DELETE resolved / GET export / DELETE single (4 端点 wrap ApiResponse) | — |
| `src/__tests__/msw/handlers/__tests__/diagnostic.test.ts` | MSW handler test — 15 tests (4 端点 happy + error 路径) | — |
| `src/stores/__tests__/problemsFilterStore.test.ts` | Store test — 12 tests (持久化 + migrate + setFilter 校验) | — |
| `src/hooks/__tests__/useProblemsData.test.ts` | Hook test — sanitize + filter 集成 | — |
| `src/utils/__tests__/diagnostic-validation.test.ts` | Validation test — 6 函数 + 边界 | — |
| `src/components/bottom-panel/__tests__/BottomPanelProblemsView.test.tsx` | 容器集成 test — 9 tests (4 状态分支) | — |
| `src/components/bottom-panel/__tests__/ProblemsTable.test.tsx` | Table test — 11 tests (排序/选中/全选) | — |
| `src/components/bottom-panel/__tests__/ProblemRow.test.tsx` | Row test — 14 tests (emoji/截断/checkbox) | — |
| `src/components/bottom-panel/__tests__/ProblemsFilter.test.tsx` | Filter test — 11 tests (4 选项/aria) | — |
| `src/components/bottom-panel/__tests__/ProblemsToolbar.test.tsx` | Toolbar test — 22 tests (复制/导出/清除) | — |
| `src/components/bottom-panel/__tests__/states/ProblemsErrorState.test.tsx` | ErrorState test — 3 tests | — |
| `src/components/bottom-panel/__tests__/states/ProblemsEmptyState.test.tsx` | EmptyState test — 3 tests | — |
| `src/components/bottom-panel/__tests__/states/ProblemsSkeleton.test.tsx` | Skeleton test — 3 tests | — |
| `e2e/e2e-15-problems-view.spec.ts` | E2E test — 3 tests (E1 启动 + E2 联动 + E5 持久化) + 3 视觉证据 | — |

**契约来源**: `docs/specs/changes/15-bottom-panel-problems/contracts/` — 4 件套 (api-contracts + domain-models + events + validation-rules) + 4 contract-test 文件 (api-contracts.test.ts + problemsFilterStore.test.ts + validation.test.ts + README.md)，2026-07-09 Accept  
**复用模式**: 12 已有 react-query 集成模式 + 10-app-shell 的 panelStore 强类型 `setActiveBottomPanelTab` + 18 已有 `diagnosticsApiClient` (复用 baseUrl = /api) + 12 既有 `useLogStream` 30s 轮询 + 02 已有 Problems 视觉规范 (复用 10 原型图 5)  
**关键不变量**: 
- **INV-15-PFS-01~05**: 持久化 key=`amh-problems-filter` + 非法值降级 + setFilter enum 校验
- **INV-15-VR-* (11)**: sanitizeFilters (level/source/resolved/from/to/limit) 客户端校验
- **INV-15-01**: 列表倒序 (ProblemsTable L24-30 useMemo)
- **INV-15-02**: 稳定 key=issue.id (无 index 兜底)
- **INV-15-03**: StatusBar 计数同步 (30s refetchInterval)
- **设计 D7 三件套**: Skeleton (5 行) + EmptyState (✅ + 副文案) + ErrorState (⚠️ + 重试)

**关键数据**: 7 维度 4.34/5.0 APPROVE（192/192 scoped tests + 0 typecheck + bottom-panel 90.26% 覆盖率 + 2 P1 finding 不阻断）  
**已修复 DRIFT (commit 7267306)**: (1) clearResolvedIssues type/runtime 漂移 → wrapped.data ?? { deleted: 0 }; (2) ProblemRow Tooltip asChild → render prop; (3) api-contracts.test.ts response 结构断言 body.issues → body.data.issues  
**已知 P1 finding (Reviewer)**: 
- **F1**: StatusBar 二次点击折叠 spec 漂移 (handleOpenProblems 仅在折叠时 toggle) — 下轮 PR 1 行修复
- **F2**: `src/api/diagnostic.ts` 覆盖率 0% (集成测试 mock useProblemsData 跳过 4 函数) — 下轮 8 unit test 补
- **F3 [P3]**: 1000 条列表滚动帧率 + 100KB ZIP 下载未压测 — V2 性能加固

**模块文档**: `docs/modules/15-bottom-panel-problems.md` (DOC SYNC #2 新建)

---

## 2. 计划中模块（📐 Plan 完成，待 Implement）

### 2.1 09-model-management (v3.0.0-alpha.21, 35 task / 7 capability)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/pages/ModelsPage.tsx` | B 级 Workbench 模块入口 (icon=Boxes, order=60), 懒加载 | — |
| `src/components/models/` | 12 UI 组件 (ModelCard/ModelDetail/FilterBar/ScannerDialog/TagPicker/DependencyList/RecommendPanel/ArchiveDialog/DiskUsagePanel/DownloadDialog/JSONViewer/OrphanList) | — |

### 2.2 16-bottom-panel-queue (v3.0.0-alpha, Contract 完成, 等 05 Accept)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/components/bottom-panel/QueueView.tsx` | 任务队列列表 + 实时进度 + 取消 + 筛选 | `QueueView` |
| `src/components/bottom-panel/queue/queueFilterStore.ts` | Zustand 5 — 过滤参数 (status/pool/source) | — |
| `src/components/bottom-panel/queue/__tests__/fetchTasks.contract.test.ts` | 8 契约 test | — |

---

## 3. Zustand Stores 索引（8 个）

| Store | 路径 | 状态 | Change |
|-------|------|------|--------|
| `useLayoutStore` | `src/shared/stores/layoutStore.ts` | 侧边栏折叠/展开 + 响应式断点 | 01 + 10 |
| `usePluginStore` | `src/shared/stores/pluginStore.ts` | 插件列表 + 菜单项 + actions | 01 |
| `useAssetStore` | `src/shared/stores/assetStore.ts` | 资产列表 + 选中 + 筛选 | 02 |
| `useWorkbenchStore` | `src/shared/stores/workbenchStore.ts` | Tab/分屏树/DnD (~625 行) | 10 |
| `usePanelStore` | `src/shared/stores/panelStore.ts` | 各面板内 Tab 切换 | 10 |
| `useModuleRegistryStore` | `src/shared/stores/moduleRegistryStore.ts` | 模块注册表 (Map-based) | 10 |
| `useLogFilterStore` | `src/shared/stores/logFilterStore.ts` | 日志过滤参数 (level/source/text) | **12** ⭐ |
| `useProblemsFilterStore` | `src/components/bottom-panel/problems/problemsFilterStore.ts` | 问题过滤参数 (level/source/resolved) | **15** ⭐ |

---

## 4. React Hooks 索引（13 个）

| Hook | 路径 | 用途 | Change |
|------|------|------|--------|
| `useHealth` | `useHealth.ts` | GET /api/v1/health 轮询 | 01 |
| `usePlugin` | `usePlugin.ts` | 插件管理 API | 01 |
| `useAssets` | `useAssets.ts` | 资产列表 + 筛选 | 02 |
| `useAssetDetail` | `useAssetDetail.ts` | 资产详情 | 02 |
| `useScanProgress` | `useScanProgress.ts` | SSE 扫描进度 | 02 |
| `useResponsive` | `useResponsive.ts` | matchMedia 响应式 | 10 |
| `useDragTab` | `useDragTab.ts` | Tab 拖拽 | 10 |
| `useWorkbenchShortcuts` | `useWorkbenchShortcuts.ts` | 快捷键 | 10 |
| `useLogStream` | `useLogStream.ts` | SSE 日志流 + 重连 | **12** ⭐ |

---

## 5. 路由表（src/App.tsx）

| Path | Component | Change | 懒加载 |
|------|-----------|--------|:------:|
| `/` | `WorkbenchPage` (10) | 10 | ❌ |
| `/assets` | `AssetsPage` → `AssetsModuleView` Tab | 02+10 | ❌ |
| `/plugins` | `PluginPage` | 01 | ✅ |
| `/diagnostic-test` | `DiagnosticTestPage` | 07 | ❌ |
| `/models` | `ModelsPage` | 09 | ✅ |
| `/404` | `NotFoundPage` | 07 | ❌ |

---

## 6. 全局 SSE 拓扑

```
/api/v1/events/plugin          → useEventBus → dispatchEvent (CustomEvent)
  ├─ task:*                    → useTaskProgress
  ├─ asset:*                   → useAssets invalidate
  ├─ plugin:*                  → usePlugin refetch
  └─ scan:completed            → useAssets invalidate

/api/v1/assets/scan/stream    → useScanProgress (02)
/api/v1/tasks/:id/events      → useTaskProgress (03)
/api/v1/models/scan/stream    → useModelScanner (09 - plan)
/api/logs/stream               → useLogStream (12 - ✅ Implement, 4.43/5.0 APPROVE)
```

**复用**: `src/shared/sse-bridge.ts` 统一 EventSource 管理 + 自动重连（10 秒断线检测）  
**12 SSE 事件**: 4 事件类型 (log/clear/error/heartbeat) + Accept 头强制 + BROADCAST_LAGGED → LogErrorEvent

---

## 7. ApiClient 端点封装

| 命名空间 | 端点数 | Change |
|----------|:------:|--------|
| `healthApi` | 1 | 01 |
| `pluginsApi` | 6 | 01 |
| `assetsApi` | 6 | 02 |
| `storageMountsApi` | 7 | 02+03 |
| `tasksApi` | 5 | 03 |
| `modelsApi` | 13+ | 09 (plan) |
| `logsApi` | 4 | **12** ⭐ |
| `diagnosticApi` | 4 | **18** ⭐ |

---

## 8. 维护规则

```bash
# 1. 新 change 进入 Plan → 在 §2 追加模块索引
# 2. 新 change 完成 Implement → 从 §2 移到 §1 + 更新状态
# 3. 新 Store → 在 §3 追加
# 4. 新 Hook → 在 §4 追加
# 5. 新 ApiClient 命名空间 → 在 §7 追加
```

**禁止行为**:
- ❌ 业务模块直接调 fetch (必须用 ApiClient)
- ❌ 业务模块直接 new EventSource (必须用 sse-bridge)
- ❌ 跨 store 直接 mutate (必须通过 action)

---

## 9. 相关文件

- `docs/ARCHITECTURE.md` — 架构全景
- `docs/modules/05-shared-module.md` — 共享模块规范
- `docs/specs/changes/*/proposal.md` — 各 change 的能力
- `docs/CODEMAPS/backend.md` — 后端 codemap（镜像）
