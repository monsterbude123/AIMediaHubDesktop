---
layer: fact
---

# Component Props Contract — 组件 Props 接口契约

> Phase 3: UI/UX 重构 | 来源: prototypes/ 全模块组件树  
> 格式: ADDED / MODIFIED / REMOVED | 变更走 ADDITIVE/BREAKING 流程

---

## 核心原则

所有核心布局组件 **必须接受显式 Props**（纯展示组件），数据由父组件 `DesktopShell` 从 Store 取出后通过 Props 注入。

> 反模式：子组件禁止直接 import/读 Store，详见 `../../standards/component-patterns.md` §1.1

---

## 1. App Shell 级组件

### 1.1 DesktopShell（MODIFIED）

```typescript
/**
 * 数据来源: layoutStore + workbenchStore + moduleRegistryStore
 * 变更: MODIFIED — 原代码直接读 Store，现要求显式 Props
 */
interface DesktopShellProps {
  // ── from layoutStore ──
  breakpoint: 'desktop' | 'tablet' | 'mobile';
  sidebarExpanded: boolean;
  sidebarWidth: number;
  rightPanelVisible: boolean;
  rightPanelWidth: number;
  bottomPanelExpanded: boolean;
  bottomPanelHeight: number;

  // ── from workbenchStore ──
  splitRoot: SplitNode | null;
  allTabs: TabWithLeaf[];
  activeLeafId: string | null;
  draggingTab: WorkbenchState['draggingTab'];
  dropZone: WorkbenchState['dropZone'];

  // ── from moduleRegistryStore ──
  modules: ModuleDef[];
  sidebarTabs: Map<string, SidebarTabDef[]>;

  // ── from appConfigStore ──
  version: string;

  // ── Callbacks ──
  onActivateModule: (id: string) => void;
  onToggleSidebar: () => void;
  onSetSidebarWidth: (w: number) => void;
  onToggleRightPanel: () => void;
  onSetRightPanelWidth: (w: number) => void;
  onToggleBottomPanel: () => void;
  onSetBottomPanelHeight: (h: number) => void;
}
```

### 1.2 TitleBar（MODIFIED）

```typescript
interface TitleBarProps {
  version: string;              // from appConfigStore
  onSearchFocus: () => void;    // → openCommandPalette
}
```

### 1.3 ActivityBar（MODIFIED）

```typescript
interface ActivityBarProps {
  modules: ModuleDef[];           // from moduleRegistryStore
  activeModuleId: string | null;  // from layoutStore
  breakpoint: 'desktop' | 'tablet' | 'mobile';  // from layoutStore
  onActivate: (id: string) => void;
}
```

### 1.4 ActivityBarIcon（MODIFIED — 原内联在其他组件中）

```typescript
/**
 * 变更: ADDED — 抽取为独立组件。原型要求 8 图标。
 */
interface ActivityBarIconProps {
  icon: LucideIcon;
  label: string;
  moduleId: string;
  isActive: boolean;
  onClick: (moduleId: string) => void;
}
```

### 1.5 Sidebar（MODIFIED）

```typescript
interface SidebarProps {
  moduleId: string | null;              // from layoutStore (activeModuleId)
  sidebarTabs: SidebarTabDef[];         // from moduleRegistryStore
  width: number;                         // from layoutStore
  onResize: (w: number) => void;
}

interface SidebarTabDef {
  id: string;       // kebab-case
  label: string;    // ≤ 5 字
  icon: string;     // Lucide 图标名
  component: React.LazyComponent;
}
```

### 1.6 SidebarTabButton（ADDED — 原内联在其他组件中）

```typescript
interface SidebarTabButtonProps {
  tab: SidebarTabDef;
  isActive: boolean;
  onClick: (tabId: string) => void;
}
```

### 1.7 SidebarHeader / SidebarContent / SidebarNav（UNCHANGED）

纯结构组件，无独立 Props（由 SidebarProps 派生）。

---

## 2. Workbench 组件

### 2.1 WorkbenchTabBar（MODIFIED）

```typescript
interface WorkbenchTabBarProps {
  tabs: TabWithLeaf[];             // from workbenchStore (all tabs with leafId)
  activeTabId: string | null;      // from workbenchStore
  onSelectTab: (leafId: string, tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;            // → openCommandPalette
}
```

### 2.2 Tab（ADDED — 原内联在其他组件中）

```typescript
interface TabProps {
  tab: TabWithLeaf;
  isActive: boolean;
  onSelect: (leafId: string, tabId: string) => void;
  onClose: (tabId: string) => void;
}
```

### 2.3 WorkbenchArea（MODIFIED）

```typescript
interface WorkbenchAreaProps {
  splitRoot: SplitNode | null;    // from workbenchStore
  allTabs: TabWithLeaf[];         // from workbenchStore
  activeLeafId: string | null;    // from workbenchStore
  moduleComponents: Map<string, React.LazyComponent>;  // from moduleRegistryStore
  onSetActiveTab: (leafId: string, tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onSplitTab: (tabId: string, targetLeafId: string, zone: DropZone) => void;
  onMoveTab: (tabId: string, targetLeafId: string, index?: number) => void;
  onSetSplitSizes: (splitId: string, sizes: number[]) => void;
}
```

### 2.4 SplitRoot / LeafPane / SplitPane（UNCHANGED）

递归组件，Props 由 WorkbenchArea 派生，无需独立契约。

---

## 3. RightPanel（MODIFIED）

```typescript
interface RightPanelProps {
  asset: Asset | null;            // from panelStore (selectedAsset)
  visible: boolean;               // from layoutStore (rightPanelVisible)
  width: number;                   // from layoutStore
  onClose: () => void;            // → panelStore.clearSelection()
  onResize: (w: number) => void;
}
```

---

## 4. BottomPanel（MODIFIED）

```typescript
interface BottomPanelProps {
  expanded: boolean;              // from panelStore
  height: number;                  // from panelStore
  activeTab: 'logs' | 'terminal' | 'output' | 'problems' | 'queue';  // from panelStore
  onToggle: () => void;
  onSetHeight: (h: number) => void;
  onSetActiveTab: (tab: string) => void;
}
```

---

## 5. StatusBar（MODIFIED）

```typescript
interface StatusBarProps {
  connectionStatus: 'connected' | 'degraded' | 'disconnected';  // from health store
  mountPoints: number;             // from assetStore
  version: string;                 // from appConfigStore
}
```

---

## 6. ADDED 组件 — 原型要求但代码无独立文件

### 6.1 TreeView

```typescript
interface TreeViewProps {
  nodes: TreeNode[];
  activeNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onToggleNode: (nodeId: string, expanded: boolean) => void;
  onContextMenu: (nodeId: string, pos: { x: number; y: number }) => void;
}

interface TreeNode {
  id: string;
  label: string;
  type: 'directory' | 'file' | 'mount';
  icon?: string;
  children?: TreeNode[];
  count?: number;
  expanded?: boolean;
}
```

### 6.2 FilterPanel

```typescript
interface FilterPanelProps {
  fileTypeFilter: string[];
  favoriteOnly: boolean;
  duplicatesOnly: boolean;
  dateRange: 'today' | 'week' | 'month' | 'year' | null;
  onSetFileTypeFilter: (types: string[]) => void;
  onSetFavoriteOnly: (value: boolean) => void;
  onSetDuplicatesOnly: (value: boolean) => void;
  onSetDateRange: (range: string | null) => void;
}
```

### 6.3 QuickActionCard

```typescript
interface QuickActionCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
}
```

### 6.4 RecentItemsList

```typescript
interface RecentItemsListProps {
  items: RecentItem[];
  isLoading: boolean;
  onItemClick: (item: RecentItem) => void;
}
```

---

## 7. 数据来源总映射

| 组件 | Props 来源 |
|------|-----------|
| DesktopShell | layoutStore + workbenchStore + moduleRegistryStore + appConfigStore |
| ActivityBar | moduleRegistryStore + layoutStore |
| ActivityBarIcon | 由 ActivityBar 传入 |
| Sidebar | moduleRegistryStore + layoutStore |
| SidebarTabButton | 由 Sidebar 传入 |
| WorkbenchTabBar | workbenchStore |
| Tab | 由 WorkbenchTabBar 传入 |
| WorkbenchArea | workbenchStore + moduleRegistryStore |
| RightPanel | panelStore + layoutStore |
| BottomPanel | panelStore |
| StatusBar | health store + assetStore + appConfigStore |
| TreeView | 由 Sidebar/SidebarContent 传入 |
| FilterPanel | 由 Sidebar (筛选器 Tab) 传入 |
| QuickActionCard | 由 WelcomeContent 传入 |
| RecentItemsList | 由 WelcomeContent 传入 (from recentItemsStore) |

---

## 8. 变更摘要

| 变更类型 | 组件 | 说明 |
|---------|------|------|
| **ADDED** | `TreeView` | 原型要求独立组件 |
| **ADDED** | `FilterPanel` | 原型要求独立组件 |
| **ADDED** | `QuickActionCard` | 原型要求独立组件 |
| **ADDED** | `RecentItemsList` | 原型要求独立组件 |
| **ADDED** | `ActivityBarIcon` | 从内联抽取 |
| **ADDED** | `SidebarTabButton` | 从内联抽取 |
| **ADDED** | `Tab` | 从内联抽取 |
| **MODIFIED** | `DesktopShell` | 新增显式 Props 接口（原直接读 Store） |
| **MODIFIED** | `ActivityBar` | 新增显式 Props |
| **MODIFIED** | `Sidebar` | 新增显式 Props |
| **MODIFIED** | `WorkbenchTabBar` | 新增显式 Props |
| **MODIFIED** | `WorkbenchArea` | 新增显式 Props |
| **MODIFIED** | `RightPanel` | 新增显式 Props |
| **MODIFIED** | `BottomPanel` | 新增显式 Props |
| **MODIFIED** | `StatusBar` | 新增显式 Props |
| **MODIFIED** | `TitleBar` | Props 调整 |     -->
