# Store Contracts — Zustand Store 契约

> Phase 3: UI/UX 重构 | 来源: prototypes/ 全模块 §数据流  
> 格式: ADDED / MODIFIED / REMOVED | 变更走 ADDITIVE/BREAKING 流程  
> 现有 16 个 Store | 原型要求 13 个 | delta = 3

---

## 1. layoutStore（MODIFIED）

| 项目 | 现状 | 原型要求 | 变更 |
|------|------|---------|------|
| 文件 | `src/shared/stores/layoutStore.ts` | — | — |
| `sidebarCollapsed` | ✅ `boolean` | 要求 `sidebarExpanded: boolean` | **MODIFIED** — 语义反转 |
| `bottomPanelOpen` | ✅ `boolean` | 要求 `bottomPanelExpanded: boolean` | **MODIFIED** — 重命名（语义更明确） |
| `rightPanelOpen` | ✅ `boolean` | 要求 `rightPanelVisible: boolean` | **MODIFIED** — 重命名 |
| `bottomPanelTab` | ✅ `'tasks'\|'progress'\|'logs'\|'output'` | 已迁移到 panelStore | **MODIFIED** — 移除（panelStore 已接管） |
| `detailPanelTab` | ✅ `'properties'\|'tags'\|'ai_meta'` | 原型无此字段 | **REMOVED** — 由 panelStore 的 `selectedAsset` 驱动 |
| `sidebarWidth` | ✅ `number` | ✅ — 保留 | — |
| `rightPanelWidth` | ✅ `number` | ✅ — 保留 | — |
| `bottomPanelHeight` | ✅ `number` | ✅ — 保留 | — |
| `isMobile` / `isTablet` | ✅ `boolean` | 要求 `breakpoint: 'desktop'\|'tablet'\|'mobile'` | **MODIFIED** — 合并为 `breakpoint` 枚举 |
| `setBreakpoint()` | ❌ | ✅ 要求 | **ADDED** |
| `openCommandPalette()` | ❌ | ✅ 要求（快捷键 ⌘K） | **ADDED** |
| `activateModule(id)` | ❌ | ✅ 要求（ActivityBar 点击 → 激活模块 + 打开 Tab） | **ADDED** |
| `toggleSidebar()` | ✅ | ✅ — 保留 | — |
| `toggleBottomPanel()` | ✅ | ✅ — 保留 | — |
| `setSidebarWidth(w)` | ✅ | ✅ — 保留 | — |
| `setRightPanelWidth(w)` | ✅ | ✅ — 保留 | — |
| `setBottomPanelHeight(h)` | ✅ | ✅ — 保留 | — |
| `toggleRightPanel()` | ✅ | ✅ — 保留 | — |
| persist key | `amh-layout` | — | — |

### 1.1 MODIFIED 清单

```typescript
// layoutStore 目标接口
interface LayoutState {
  // ── MODIFIED（重命名/语义反转）──
  sidebarExpanded: boolean;          // 原 sidebarCollapsed（取反）
  bottomPanelExpanded: boolean;      // 原 bottomPanelOpen
  rightPanelVisible: boolean;        // 原 rightPanelOpen

  // ── 保留 ──
  sidebarWidth: number;
  rightPanelWidth: number;
  bottomPanelHeight: number;

  // ── MODIFIED（合并枚举）──
  breakpoint: 'desktop' | 'tablet' | 'mobile';  // 原 isMobile + isTablet

  // ── REMOVED ──
  // bottomPanelTab → panelStore
  // detailPanelTab → panelStore

  // ── ADDED ──
  activateModule: (moduleId: string) => void;
  openCommandPalette: () => void;

  // ── 保留 Actions ──
  toggleSidebar: () => void;
  setSidebarWidth: (w: number) => void;
  setRightPanelWidth: (w: number) => void;
  toggleRightPanel: () => void;
  toggleBottomPanel: () => void;
  setBottomPanelHeight: (h: number) => void;
  setBreakpoint: (bp: 'desktop' | 'tablet' | 'mobile') => void;
}
```

---

## 2. workbenchStore（MODIFIED）

| 项目 | 现状 | 原型要求 | 变更 |
|------|------|---------|------|
| 文件 | `src/shared/stores/workbenchStore.ts` | — | — |
| `root: SplitNode` | ✅ 分屏树根 | ✅ — 保留 | — |
| `activeLeafId` | ✅ | ✅ — 保留 | — |
| `draggingTab` | ✅ | ✅ — 保留 | — |
| `dropZone` | ✅ | ✅ — 保留 | — |
| `leafStates` | ✅ | ✅ — 保留 | — |
| `collapsedLeafIds` | ✅ | ✅ — 保留 | — |
| `collapsedLeafSnapshots` | ✅ | ✅ — 保留 | — |
| `openModule()` | ✅ | 要求 `openTab(tab)` | **MODIFIED** — 重命名 |
| `closeTab()` | ✅ | ✅ — 保留 | — |
| `setActiveTab()` | ✅ | ✅ — 保留 | — |
| `moveTab()` | ✅ | ✅ — 保留 | — |
| `splitTab()` | ✅ | 要求 `splitLeaf(index, direction)` | **MODIFIED** — 重命名+参数调整 |
| `mergeLeafs()` | ❌ 无 | ✅ 要求 | **ADDED** |
| `setSizes()` | ✅ (setSplitSizes) | ✅ — 保留 | — |
| `collapseToSingleLeaf()` | ✅ | 原型无此字段 | **MODIFIED** — 内部保留但非 API |
| `toggleLeafCollapse()` | ✅ | 原型要求 `toggleLeafCollapse(leafId)` | — (OK) |
| `reopenLastTab()` | ❌ | ✅ 要求（快捷键 ⌘⇧T） | **ADDED** |
| persist key | `amh-workbench` | — | — |

### 2.1 ADDED: `reopenLastTab()`

```typescript
// 栈式历史：最近关闭的 Tab（FIFO，最多 10 个）
reopenLastTab: () => void;
closedTabHistory: Array<{ tab: Tab; leafId: string; index: number }>;
```

---

## 3. panelStore（MODIFIED）

| 项目 | 现状 | 原型要求 | 变更 |
|------|------|---------|------|
| 文件 | `src/shared/stores/panelStore.ts` | — | — |
| `activeSidebarTabByModule` | ✅ `Record<string,string>` | 要求 `local state` 移到组件内部 | **MODIFIED** — 保持 Store 但路径澄清 |
| `activeBottomPanelTab` | ✅ | ✅ — 保留 | — |
| `activeRightPanelTab` | ✅ `RightPanelTab` | 要求 `selectedAsset: Asset\|null` 驱动 | **MODIFIED** — RightPanel 内容由 asset 决定 |
| 面板折叠/展开 | ❌（在 layoutStore） | 要求 `bottomPanelOpen` / `bottomPanelExpanded` | **ADDED** — 从 layoutStore 搬运 |
| `isDragging` | ❌ | ✅ 要求 BottomPanel resize 拖拽中 | **ADDED** |
| `selectedAsset` | ❌ | ✅ 要求 | **ADDED** |
| `selectAsset()` | ❌ | ✅ 要求 | **ADDED** |
| `clearSelection()` | ❌ | ✅ 要求 | **ADDED** |
| persist key | `amh-panel` | — | — |

### 3.1 MODIFIED 清单

```typescript
interface PanelState {
  // ── 保留 ──
  activeSidebarTabByModule: Record<string, string>;
  activeBottomPanelTab: 'logs' | 'terminal' | 'output' | 'problems' | 'queue';
  activeRightPanelTab: 'metadata' | 'tags' | 'ai-meta';

  // ── ADDED ──
  bottomPanelOpen: boolean;          // 从 layoutStore.bottomPanelOpen 搬运
  bottomPanelHeight: number;         // 从 layoutStore 搬运
  selectedAsset: Asset | null;
  isDragging: boolean;               // BottomPanel resize

  // ── ADDED Actions ──
  selectAsset: (asset: Asset | null) => void;
  clearSelection: () => void;
  toggleBottomPanel: () => void;
  setBottomPanelHeight: (h: number) => void;
  setDragging: (dragging: boolean) => void;

  // ── 保留 Actions ──
  setActiveSidebarTab: (moduleId: string, tabId: string) => void;
  setActiveBottomPanelTab: (tab: BottomPanelTab) => void;
  setActiveRightPanelTab: (tab: RightPanelTab) => void;
}
```

---

## 4. moduleRegistryStore（MODIFIED）

| 项目 | 现状 | 原型要求 | 变更 |
|------|------|---------|------|
| 文件 | `src/shared/stores/moduleRegistryStore.ts` | — | — |
| `modules: Map<string, ModuleDef>` | ✅ | ✅ — 保留 | — |
| `sidebarTabs` | ❌ | ✅ 要求 `sidebarTabs: Map<id, SidebarTabDef[]>` | **ADDED** |
| `loading` | ❌ | ✅ 要求 | **ADDED** |
| `error` | ❌ | ✅ 要求 | **ADDED** |
| `reload()` | ❌ | ✅ 要求 | **ADDED** |
| `registerModule()` | ✅ | ✅ — 保留 | — |
| `unregisterModule()` | ✅ | ✅ — 保留 | — |

### 4.1 MODIFIED 清单

```typescript
interface ModuleRegistryState {
  modules: Map<string, ModuleDef>;
  sidebarTabs: Map<string, SidebarTabDef[]>;  // ADDED
  loading: boolean;                             // ADDED
  error: Error | null;                          // ADDED

  registerModule: (module: ModuleDef) => void;
  unregisterModule: (id: string) => void;
  reload: () => Promise<void>;                  // ADDED
}
```

---

## 5. appConfigStore（UNCHANGED — 原型确认完备）

| 项目 | 现状 | 评估 |
|------|------|------|
| `config.container` | ✅ (ui/workbench/editor/diagnostic) | 原型要求的 `appConfigStore.version` / `connectionStatus` 需确认: `version` 从 `package.json` 读取 → 非 Store 字段；`connectionStatus` 由 `useSourceHealth` hook 管理 |
| `getSetting / setSetting` | ✅ | 完备 |
| `subscribeSetting` | ✅ | 完备 |

---

## 6. recentItemsStore（ADDED）

> 原型要求：00-01-foundation §3.1 `recentItemsStore` — 最近打开资产列表

```typescript
interface RecentItemsState {
  items: RecentItem[];
  isLoading: boolean;
  error: Error | null;

  fetchRecent: () => Promise<void>;
  addItem: (item: RecentItem) => void;
  clearAll: () => void;
}

interface RecentItem {
  id: string;
  name: string;
  path: string;
  type: 'asset' | 'model' | 'task';
  accessedAt: string;       // ISO 8601
}
```

---

## 7. 诊断/日志/问题 — Hook 契约（ADDED）

> 以下不是 Zustand Store，而是 Hook 级别契约，原型要求独立接口

### 7.1 useSourceHealth

| 现状 | 位置 | 评估 |
|------|------|------|
| `useSourceHealth()` | `src/hooks/useSourceHealth.ts` | ✅ 已实现，完备 |
| 10 source 监控 | ✅ | — |
| healthy/idle/unhealthy 三态 | ✅ | — |
| cooldown / firstSeenIdleAtMs 幂等 | ✅ | — |

### 7.2 useDiagnosticIssues（ADDED — 原型 00-03-diagnostic 要求）

```typescript
interface UseDiagnosticIssuesReturn {
  issues: DiagnosticIssue[];
  total: number;
  unresolved: number;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;

  refresh: () => Promise<void>;
  retryConnectivity: (source: string) => Promise<void>;
  dismissIssue: (issueId: string) => Promise<void>;
}

function useDiagnosticIssues(options?: {
  resolved?: boolean;
  source?: string;
}): UseDiagnosticIssuesReturn;
```

### 7.3 useLogStream（UNCHANGED — 完备）

| 现状 | 位置 | 评估 |
|------|------|------|
| `useLogStream()` | `src/components/bottom-panel/logs/useLogStream.ts` | ✅ 已实现 |
| entries / status / bufferSize / reconnectAttempt | ✅ | — |
| refresh / clear / disconnect / reconnect | ✅ | — |
| SSE 重连 3 次 + backoff | ✅ | — |

### 7.4 useProblemsStore（MODIFIED — 原型 03-06-bottom-panel 要求）

```typescript
interface ProblemsState {
  problems: Problem[];
  selectedProblemIds: Set<string>;
  exportStatus: 'idle' | 'collecting' | 'zipping' | 'done' | 'error';

  setProblems: (problems: Problem[]) => void;
  toggleSelect: (id: string) => void;
  selectAll: () => void;
  clearSelection: () => void;
  setExportStatus: (status: ProblemsState['exportStatus']) => void;
}
```

> 现状：`src/stores/problemsFilterStore.ts` 只有 `filter` 字段，缺失以上。**MODIFIED** 扩展。

### 7.5 useQueueStore（UNCHANGED — 完备）

| 现状 | 位置 | 评估 |
|------|------|------|
| `useQueueStore` | `src/stores/queueStore.ts` | ✅ 已实现 |
| tasks Map + upsert/batchUpdate/optimisticUpdate/rollbackUpdate | ✅ | — |
| fetchTasks / clearCompleted / removeTask | ✅ | — |
| invariants 验证 | ✅ | — |

### 7.6 useTaskPlatformSortStore（UNCHANGED — 完备）

| 现状 | 位置 | 评估 |
|------|------|------|
| `useTaskPlatformSortStore` | `src/stores/taskPlatformSortStore.ts` | ✅ 已实现 |
| viewMode / module / sortBy / filter / groupBy | ✅ | 原型 03-05-queue-platform 要求全部覆盖 |
| persist + v1→v2 迁移 | ✅ | — |

---

## 8. Store 通信规则（不变 — 来自 prototypes/00-02-app-shell §Store 间通信规则）

| 方向 | 机制 | 规则 |
|------|------|------|
| `workbenchStore` ↔ `moduleRegistryStore` | 只读引用：`openTab()` 从 registry 读取 `component` + `icon` | workbench → registry: 只读 |
| `layoutStore.activateModule()` → `workbenchStore.openTab()` | 调用链：`activateModule()` 内部调 `openTab()` | 同步原子操作 |
| `layoutStore` ↔ `panelStore` | CustomEvent 通信 | 松散耦合，无直接 import |
| Store → React | Zustand selector 精确订阅 | 组件只订阅需要的字段 |

---

## 9. 变更摘要

| 变更类型 | Store | 数量 |
|---------|-------|------|
| **ADDED** | `recentItemsStore` (全新) | 1 |
| **ADDED** | `useDiagnosticIssues` (全新 Hook) | 1 |
| **MODIFIED** | `layoutStore` — 重命名 4 字段 + 新增 3 Action | 1 |
| **MODIFIED** | `workbenchStore` — 新增 `reopenLastTab` / `mergeLeafs` | 1 |
| **MODIFIED** | `panelStore` — 新增 7 字段/Action | 1 |
| **MODIFIED** | `moduleRegistryStore` — 新增 3 字段 | 1 |
| **MODIFIED** | `problemsFilterStore` → 扩展为 `useProblemsStore` | 1 |
| **UNCHANGED** | `appConfigStore` / `useQueueStore` / `useTaskPlatformSortStore` / `useSourceHealth` / `useLogStream` | 5 |
