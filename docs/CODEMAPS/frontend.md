# Frontend Codemap — AIGC Media Hub v3

> **生成时间**: 2026-07-10（DOC SYNC #2 更新：12-logs + 18-diagnostic 移至已实现）  
> **数据源**: docs/specs/changes/ + src/ (镜像)  
> **维护规则**: 每次新 change 进入 Plan 阶段 → 同步追加该 change 的模块索引

---

## 0. 总览

| 维度 | 数量 |
|------|------|
| 活跃模块（已 Implement） | 7 (+2: 12-logs + 18-diagnostic) |
| 活跃模块（Plan 完成） | 3 (09, 15, 16) |
| 组件数 | 67+ (+7: 12-logs LogsView/LogToolbar/SseReconnectBanner/...) |
| Store (Zustand 5) | 8 |
| Hook | 14 (+1: useLogStream 实施完成) |
| 类型文件 | 7 (+1: logs.ts 镜像) |
| 测试文件 | 25+ (+7: 12 logs 单测 + 15 problems contract test) |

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

---

## 2. 计划中模块（📐 Plan 完成，待 Implement）

### 2.1 09-model-management (v3.0.0-alpha.21, 35 task / 7 capability)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/pages/ModelsPage.tsx` | B 级 Workbench 模块入口 (icon=Boxes, order=60), 懒加载 | — |
| `src/components/models/` | 12 UI 组件 (ModelCard/ModelDetail/FilterBar/ScannerDialog/TagPicker/DependencyList/RecommendPanel/ArchiveDialog/DiskUsagePanel/DownloadDialog/JSONViewer/OrphanList) | — |

### 2.2 15-bottom-panel-problems (v3.0.0-alpha, Contract 完成, 等 18 Accept)

> **消费方契约已锁**: 100% 字面引用 `/api/diagnostic/issues*`（18 提供方）
> **18 已 Accept** (4.43/5.0 APPROVE, 2026-07-10) — 15 可启 Plan / Implement 阶段

| 路径 | 职责 | 入口 |
|------|------|------|
| `src/components/bottom-panel/ProblemsView.tsx` | 问题列表 (按 level/source 分组) + 过滤 + resolve + 详情 | `ProblemsView` |
| `src/components/bottom-panel/problems/ProblemsFilterBar.tsx` | 过滤栏: level + source + resolved 开关 | — |
| `src/components/bottom-panel/problems/ProblemItem.tsx` | 单条问题 (含 context_json 折叠 + resolve 按钮) | — |
| `src/components/bottom-panel/problems/ProblemDetail.tsx` | 详情侧栏 (context_json 格式化 + stack trace) | — |
| `src/components/bottom-panel/problems/problemsFilterStore.ts` | Zustand 5 — 过滤参数 | `useProblemsFilterStore` |
| `src/shared/api-client.ts` | `diagnosticApi` 4 方法: list / resolve / delete / exportZip | `diagnosticApi` |
| `src/shared/types/diagnostic.ts` | DiagnosticIssue / DiagnosticLevel / DiagnosticSource / ListIssuesParams | — |
| `src/components/bottom-panel/problems/__tests__/api-contracts.test.ts` | 9 契约 test 用例 (与 18 字面契约比对) | — |
| `src/components/bottom-panel/problems/__tests__/problemsFilterStore.test.ts` | 8 store test 用例 | — |
| `src/components/bottom-panel/problems/__tests__/validation.test.ts` | 6 validation test 用例 | — |

### 2.3 16-bottom-panel-queue (v3.0.0-alpha, Contract 完成, 等 05 Accept)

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
