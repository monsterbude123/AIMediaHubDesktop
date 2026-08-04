---
layer: fact
---

# Store Contracts — Zustand Store 契约

> Phase 3: UI/UX 重构 | 来源: prototypes/ 全模块 §数据流  
> 格式: ADDED / MODIFIED / REMOVED | 变更走 ADDITIVE/BREAKING 流程  

---

## 1. layoutStore

### layoutStore 目标接口

```typescript
interface LayoutState {
  // 布局开关
  sidebarExpanded: boolean;          // 侧边栏展开状态
  bottomPanelExpanded: boolean;      // 底部面板展开状态
  rightPanelVisible: boolean;        // 右侧面板可见状态

  // 尺寸
  sidebarWidth: number;
  rightPanelWidth: number;
  bottomPanelHeight: number;

  // 响应式断点
  breakpoint: 'desktop' | 'tablet' | 'mobile';

  // Actions
  activateModule: (moduleId: string) => void;    // 激活模块 + 打开 Tab
  openCommandPalette: () => void;                // 打开命令面板（快捷键 ⌘K）
  toggleSidebar: () => void;
  setSidebarWidth: (w: number) => void;
  setRightPanelWidth: (w: number) => void;
  toggleRightPanel: () => void;
  toggleBottomPanel: () => void;
  setBottomPanelHeight: (h: number) => void;
  setBreakpoint: (bp: 'desktop' | 'tablet' | 'mobile') => void;
}
```

persist key: `amh-layout` | 文件: `src/shared/stores/layoutStore.ts`

---

## 2. workbenchStore

| 字段 / Action | 类型 | 语义 |
|------|------|------|
| `root` | `Leaf \| Split` | 分屏树根 |
| `activeLeafId` | `string` | 当前激活 Leaf |
| `draggingTab` | `Tab \| null` | 拖拽中的 Tab |
| `dropZone` | `DropZone \| null` | DnD 落点 |
| `leafStates` | `Record<string, LeafState>` | 各 Leaf 状态 |
| `collapsedLeafIds` | `string[]` | 折叠中的 Leaf 集合 |
| `collapsedLeafSnapshots` | `Record<string, SplitSnapshot>` | 折叠前尺寸快照 |
| `openTab(tab)` | `(tab: Tab) => void` | 打开 Tab |
| `closeTab()` | `() => void` | 关闭当前 Tab |
| `setActiveTab(tabId)` | `(tabId: string) => void` | 激活指定 Tab |
| `moveTab(tabId, toLeafId, index)` | `(tabId: string, toLeafId: string, index: number) => void` | 移动 Tab 到目标 Leaf |
| `splitLeaf(index, direction)` | `(index: number, direction: SplitDirection) => void` | 按方向分屏 |
| `mergeLeafs(aId, bId)` | `(aId: string, bId: string) => void` | 合并相邻 Leaf |
| `setSizes(splitId, sizes)` | `(splitId: string, sizes: number[]) => void` | 设置分屏尺寸 |
| `collapseToSingleLeaf()` | `() => void` | 折叠为单 Leaf（内部方法，非公开 API） |
| `toggleLeafCollapse(leafId)` | `(leafId: string) => void` | 折叠 / 展开 Leaf |
| `reopenLastTab()` | `() => void` | 重开最近关闭的 Tab（快捷键 ⌘⇧T） |
| persist key | `amh-workbench` | — |
| 文件 | `src/shared/stores/workbenchStore.ts` | — |

### 2.1 `reopenLastTab()` 契约

```typescript
// 栈式历史：最近关闭的 Tab（FIFO，最多 10 个）
reopenLastTab: () => void;
closedTabHistory: Array<{ tab: Tab; leafId: string; index: number }>;
```

---

## 3. panelStore

| 字段 / Action | 类型 | 语义 |
|------|------|------|
| `activeSidebarTabByModule` | `Record<string, string>` | 各模块当前激活的侧边栏 Tab |
| `activeBottomPanelTab` | `'logs' \| 'terminal' \| 'output' \| 'problems' \| 'queue'` | 底部面板激活 Tab |
| `activeRightPanelTab` | `RightPanelTab` | 右侧面板 Tab（内容由 `selectedAsset` 驱动） |
| `bottomPanelOpen` | `boolean` | 底部面板展开状态 |
| `bottomPanelHeight` | `number` | 底部面板高度 |
| `selectedAsset` | `Asset \| null` | 当前选中资产 |
| `isDragging` | `boolean` | 底部面板 resize 拖拽中 |
| `selectAsset(asset)` | `(asset: Asset \| null) => void` | 选中 / 清除资产 |
| `clearSelection()` | `() => void` | 清除选中 |
| `toggleBottomPanel()` | `() => void` | 切换底部面板展开 |
| `setBottomPanelHeight(h)` | `(h: number) => void` | 设置底部面板高度 |
| `setDragging(dragging)` | `(dragging: boolean) => void` | 设置拖拽状态 |
| persist key | `amh-panel` | — |
| 文件 | `src/shared/stores/panelStore.ts` | — |

### 3.1 panelStore 目标接口

```typescript
interface PanelState {
  // 状态字段
  activeSidebarTabByModule: Record<string, string>;
  activeBottomPanelTab: 'logs' | 'terminal' | 'output' | 'problems' | 'queue';
  activeRightPanelTab: 'metadata' | 'tags' | 'ai-meta';
  bottomPanelOpen: boolean;          // 底部面板展开状态
  bottomPanelHeight: number;         // 底部面板高度
  selectedAsset: Asset | null;       // 当前选中资产
  isDragging: boolean;               // BottomPanel resize 拖拽中

  // Actions
  selectAsset: (asset: Asset | null) => void;
  clearSelection: () => void;
  toggleBottomPanel: () => void;
  setBottomPanelHeight: (h: number) => void;
  setDragging: (dragging: boolean) => void;
  setActiveSidebarTab: (moduleId: string, tabId: string) => void;
  setActiveBottomPanelTab: (tab: BottomPanelTab) => void;
  setActiveRightPanelTab: (tab: RightPanelTab) => void;
}
```

---

## 4. moduleRegistryStore

| 字段 / Action | 类型 | 语义 |
|------|------|------|
| `modules` | `Map<string, ModuleDef>` | 模块注册表 |
| `sidebarTabs` | `Map<string, SidebarTabDef[]>` | 各模块侧边栏 Tab 定义 |
| `loading` | `boolean` | 加载中 |
| `error` | `Error \| null` | 加载错误 |
| `registerModule(module)` | `(module: ModuleDef) => void` | 注册模块 |
| `unregisterModule(id)` | `(id: string) => void` | 注销模块 |
| `reload()` | `() => Promise<void>` | 重新加载 |
| 文件 | `src/shared/stores/moduleRegistryStore.ts` | — |

### 4.1 moduleRegistryStore 目标接口

```typescript
interface ModuleRegistryState {
  modules: Map<string, ModuleDef>;
  sidebarTabs: Map<string, SidebarTabDef[]>;
  loading: boolean;
  error: Error | null;

  registerModule: (module: ModuleDef) => void;
  unregisterModule: (id: string) => void;
  reload: () => Promise<void>;
}
```

---

## 5. appConfigStore

| 字段 / Action | 类型 | 语义 |
|------|------|------|
| `config.container` | `{ ui; workbench; editor; diagnostic }` | 各容器配置项 |
| `getSetting(key)` | `(key: string) => unknown` | 读取设置 |
| `setSetting(key, value)` | `(key: string, value: unknown) => void` | 写入设置 |
| `subscribeSetting(key, cb)` | `(key: string, cb: (value) => void) => Unsubscribe` | 订阅设置变更 |

> 注：`version` 从 `package.json` 读取（非 Store 字段）；`connectionStatus` 由 `useSourceHealth` hook 管理。

---

## 6. recentItemsStore

> 最近打开资产列表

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

## 7. 诊断/日志/问题 — Hook 契约

> 以下不是 Zustand Store，而是 Hook 级别契约

### 7.1 useSourceHealth

| 能力 | 说明 |
|------|------|
| 位置 | `src/hooks/useSourceHealth.ts` |
| 监控源 | 10 source（axum / scanner / db / asset / plugin / aigc / http / diagnostic / sse / workbench） |
| 状态 | `healthy` / `idle` / `unhealthy` 三态 |
| 沉寂幂等 | cooldown / firstSeenIdleAtMs |

### 7.2 useDiagnosticIssues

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

### 7.3 useLogStream

| 能力 | 说明 |
|------|------|
| 位置 | `src/components/bottom-panel/logs/useLogStream.ts` |
| 状态字段 | entries / status / bufferSize / reconnectAttempt |
| Actions | refresh / clear / disconnect / reconnect |
| 重连策略 | SSE 重连 3 次 + backoff |

### 7.4 useProblemsStore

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

### 7.5 useQueueStore

| 能力 | 说明 |
|------|------|
| 位置 | `src/stores/queueStore.ts` |
| 状态 | tasks Map |
| Actions | upsert / batchUpdate / optimisticUpdate / rollbackUpdate |
| Actions | fetchTasks / clearCompleted / removeTask |
| 不变量 | invariants 验证 |

### 7.6 useTaskPlatformSortStore

| 能力 | 说明 |
|------|------|
| 位置 | `src/stores/taskPlatformSortStore.ts` |
| 状态字段 | viewMode / module / sortBy / filter / groupBy |
| 持久化 | persist + v1→v2 迁移 |

---

## 8. Store 通信规则

| 方向 | 机制 | 规则 |
|------|------|------|
| `workbenchStore` ↔ `moduleRegistryStore` | 只读引用：`openTab()` 从 registry 读取 `component` + `icon` | workbench → registry: 只读 |
| `layoutStore.activateModule()` → `workbenchStore.openTab()` | 调用链：`activateModule()` 内部调 `openTab()` | 同步原子操作 |
| `layoutStore` ↔ `panelStore` | CustomEvent 通信 | 松散耦合，无直接 import |
| Store → React | Zustand selector 精确订阅 | 组件只订阅需要的字段 |

---

## 9. 契约覆盖范围

| Store / Hook | 位置 |
|---------|-------|
| `recentItemsStore` | 见 §6 |
| `useDiagnosticIssues` | 见 §7.2 |
| `layoutStore` | 见 §1 |
| `workbenchStore` | 见 §2 |
| `panelStore` | 见 §3 |
| `moduleRegistryStore` | 见 §4 |
| `useProblemsStore` | 见 §7.4 |
| `appConfigStore` / `useQueueStore` / `useTaskPlatformSortStore` / `useSourceHealth` / `useLogStream` | 见 §5 / §7 |
