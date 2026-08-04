---
layer: fact
---

# 应用外壳 — UI/UX 交互逻辑 v2.0

> **视觉源**: [`aigc-desktop-ui.design/pages/workbench.html`](../../../../../aigc-desktop-ui.design/pages/workbench.html)（标题: 工作台 — AIGC Media Hub）+ 同目录 `sidebar-states.html` / `split-screen.html` / `command-palette.html`
> **变更摘要**: 适配翡翠绿色系 Tailwind token，ActivityBar 扩展 8 图标，Sidebar 双 Tab 结构，BottomPanel 纳入 Workbench，新增键盘快捷键 + 响应式断点契约，Store 拆分至 4 个领域。

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `workbench.html` | 工作台 — AIGC Media Hub | IDE Workbench 主视图 — TitleBar/ActivityBar/Sidebar/Center/RightPanel/BottomPanel/StatusBar 七区域 |
| 辅助 | `sidebar-states.html` | 侧栏状态 — AIGC Media Hub | Sidebar 折叠/展开/双 Tab 切换状态集 |
| 辅助 | `split-screen.html` | 分屏拖拽 — AIGC Media Hub | 四向分屏布局 — 拖拽分割线、递归 SplitNode |
| 辅助 | `command-palette.html` | 命令面板 — AIGC Media Hub | 全局命令面板 — 模糊搜索、键盘导航、最近命令 |

---

## 组件树（含 Tailwind class）

```
<DesktopShell>                              ← h-screen flex flex-col overflow-hidden bg-background text-foreground font-sans antialiased
├── <TitleBar>                              ← h-11 shrink-0 flex items-center px-4 gap-3 bg-card border-b border-border
│   ├── <AppIcon />                         ← w-6 h-6 rounded-md bg-primary flex items-center justify-center
│   │   └── <CpuIcon />                     ← w-3.5 h-3.5 text-primary-foreground
│   ├── <AppTitle />                        ← text-sm font-medium truncate text-foreground "AIGC Media Hub"
│   ├── <div className="flex-1" />
│   └── <SearchTrigger>                     ← flex items-center gap-2 px-3 py-1.5 rounded-md text-xs bg-muted text-muted-foreground
│       ├── <SearchIcon />                  ← w-3.5 h-3.5
│       ├── <span>"搜索"</span>
│       └── <kbd>                           ← px-1.5 py-0.5 rounded text-[10px] bg-[#1E2430] text-muted-foreground border border-border "⌘K"
│
├── <div className="flex-1 flex min-h-0">   ← 主工作区
│   ├── <ActivityBar>                       ← w-12 shrink-0 flex flex-col items-center py-1.5 gap-0.5 bg-card border-r border-border
│   │   ├── <ActivityBarIcon /> ×8          ← w-12 h-12 flex items-center justify-center relative transition-colors duration-150
│   │   │   │  default: text-muted-foreground
│   │   │   │  hover:   bg-[rgba(255,255,255,0.04)]
│   │   │   │  active:  text-primary bg-[rgba(255,255,255,0.04)] + absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-primary
│   │   │   └── 图标: folder-open / bot / list-todo / tags / puzzle / cpu / activity / settings
│   │   ├── <div className="flex-1" />
│   │   └── <ActivityBarDivider />          ← w-8 my-1 h-px bg-border（settings 上方）
│   │
│   ├── <Sidebar>                           ← w-64 shrink-0 flex flex-col bg-sidebar border-r border-border
│   │   ├── <SidebarHeader>                 ← h-9 shrink-0 flex items-center justify-between px-3 border-b border-[#161B24]
│   │   │   ├── <span>"资产管理"</span>      ← text-xs font-semibold uppercase tracking-wider text-muted-foreground
│   │   │   └── <ChevronToggle />           ← p-0.5 rounded text-muted-foreground hover:bg-[rgba(255,255,255,0.04)]
│   │   ├── <SidebarTabHeader>              ← flex shrink-0 border-b border-[#161B24]
│   │   │   ├── <SidebarTabButton active>   ← flex-1 h-8 text-xs font-medium text-foreground border-b border-primary
│   │   │   └── <SidebarTabButton inactive> ← flex-1 h-8 text-xs text-muted-foreground hover:text-foreground
│   │   ├── <SidebarContent>                ← flex-1 overflow-y-auto min-h-0 py-1
│   │   │   └── { activeTab === 'explorer' ? <TreeView /> : <FilterPanel /> }
│   │   └── <ResizeHandle />                ← w-1 cursor-col-resize bg-border hover:bg-primary transition-colors duration-150
│   │
│   ├── <CenterColumn>                      ← flex-1 flex flex-col min-w-0 min-h-0
│   │   ├── <WorkbenchTabBar>               ← h-9 shrink-0 flex items-end bg-muted
│   │   │   ├── <Tab /> ×N                  ← h-9 flex items-center gap-1.5 px-3 text-xs
│   │   │   │   active:   text-foreground bg-background border-t-2 border-primary
│   │   │   │   inactive: text-muted-foreground border-t-2 border-transparent hover:text-foreground
│   │   │   │   └── <TabCloseButton />      ← ml-1 p-0.5 rounded text-muted-foreground hover:bg-[rgba(255,255,255,0.04)] opacity-0 group-hover:opacity-100
│   │   │   └── <NewTabButton />            ← h-9 w-9 flex items-center justify-center text-muted-foreground hover:bg-[rgba(255,255,255,0.04)]
│   │   │
│   │   └── <WorkbenchArea>                 ← flex-1 min-h-0 overflow-auto bg-background
│   │       ├── {empty} → 空态占位
│   │       ├── {single} → 单 Leaf 渲染 activeTab.component
│   │       └── {split}  → <SplitRoot node={splitRoot} />  ← 递归分屏树
│   │           ├── <LeafPane>              ← flex-1 flex flex-col
│   │           │   ├── <LeafTabBar />      ← per-leaf TabBar（仅在多 Leaf 时显示）
│   │           │   └── <TabContent />      ← flex-1 渲染 activeTab.component
│   │           └── <SplitPane>             ← flex row | flex flex-col
│   │               ├── <SplitRoot /> ×N    ← 子节点递归
│   │               └── <ResizeHandle />    ← w-1 (垂直) | h-1 (水平)
│   │
│   └── <RightPanel>                        ← w-96 shrink-0 flex flex-col bg-card border-l border-border
│       ├── <RightPanelHeader>              ← h-9 shrink-0 flex items-center justify-between px-3 border-b border-[#161B24]
│       │   ├── <span>"属性"</span>          ← text-xs font-semibold uppercase tracking-wider text-muted-foreground
│       │   └── <div className="flex items-center gap-1">
│       │       ├── <MaximizeButton />      ← 宽屏展示按钮
│       │       └── <CloseButton />         ← p-0.5 rounded text-muted-foreground hover:bg-[rgba(255,255,255,0.04)]
│       ├── <RightPanelContent>             ← flex-1 overflow-y-auto min-h-0 p-3
│       │   ├── {empty} → 空态
│       │   └── {selected} → 文件图标 + 名称 + <PropertyTable /> + <TagCloud />
│       └── <ResizeHandle />               ← w-1 cursor-col-resize（左侧拖拽调整宽度）
│
├── <BottomPanel>                           ← shrink-0 flex flex-col bg-card border-t border-border
│   ├── <BottomTabHeader>                   ← h-9 shrink-0 flex items-center justify-between px-3 border-b border-[#161B24]
│   │   ├── <BottomTab /> ×3               ← text-xs
│   │   │   active:   font-medium text-foreground
│   │   │   inactive: text-muted-foreground
│   │   │   └── <BottomTabBadge />          ← ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] text-white
│   │   │       error: bg-[#EF4444] | info: bg-[#3B82F6]
│   │   └── <CollapseButton />             ← p-0.5 rounded text-muted-foreground hover:bg-[rgba(255,255,255,0.04)]
│   ├── <BottomTabContent>                  ← flex-1 overflow-y-auto min-h-0 px-3 py-1.5 font-mono text-xs
│   │   ├── 'logs'    → <LogView />
│   │   ├── 'problems'→ <ProblemList />
│   │   └── 'tasks'   → <TaskQueueList />
│   └── <ResizeHandle />                    ← h-1 w-full cursor-row-resize bg-border hover:bg-primary
│
└── <StatusBar>                             ← h-7 shrink-0 flex items-center px-3 text-[11px] bg-card border-t border-border
    ├── <ConnectionStatus>                  ← flex items-center gap-1.5
    │   ├── <div />                         ← w-2 h-2 rounded-full bg-[#22C55E]
    │   ├── <span>"已连接"</span>            ← text-[#A0A8B8]
    │   ├── <span>"|"</span>                ← text-border
    │   └── <span>"3 个挂载点"</span>       ← text-[#A0A8B8]
    ├── <div className="flex-1 flex justify-center">
    │   └── <span>"AIGC Media Hub v0.9.0"</span> ← text-muted-foreground
    └── <EncodingInfo>                      ← flex items-center gap-3 ml-auto
        ├── <span>"UTF-8"</span>            ← text-[#A0A8B8]
        ├── <span>"|"</span>                ← text-border
        └── <span>"Ln 1, Col 1"</span>     ← text-[#A0A8B8]
```

---

## 交互状态表

| 交互 | 触发 | Store Action | 视觉变化 | 时长 |
|------|------|-------------|---------|------|
| **打开模块** | 点击 ActivityBar 图标 | `layoutStore.activateModule(id)` + `workbenchStore.openTab(tab)` | ActivityBar 图标 active（`text-primary` + 左竖条），TabBar 新增 Tab，Sidebar 切换内容，CenterArea 渲染模块 | 即时 + 模块懒加载 |
| **关闭 Tab** | 点击 Tab x 按钮 | `workbenchStore.closeTab(tabId)` | Tab 消失，相邻 Tab 激活；若 Leaf 无 Tab → 合并/清空 | 即时 |
| **切换 Tab** | 点击 inactive Tab | `workbenchStore.setActiveTab(leafIndex, tabId)` | 旧 Tab 恢复 inactive 样式，新 Tab 显示 `bg-background border-t-2 border-primary` | 即时 |
| **切换 Sidebar Tab** | 点击 "资源浏览器"/"筛选器" | 组件本地 state `activeSidebarTab` | active: `text-foreground border-b border-primary`，inactive: `text-muted-foreground` | 即时 |
| **切换 BottomPanel Tab** | 点击底部 Tab | `panelStore.setActiveBottomTab(tab)` | active: `text-foreground font-medium`，内容区切换为对应组件 | 即时 |
| **折叠 BottomPanel** | 点击 chevron 按钮 | `panelStore.toggleBottomPanel()` | `h-48` → `h-9`（仅 header），chevron 旋转 180°，CenterArea 自动扩展 | `duration-200` |
| **折叠 Sidebar** | 拖拽 ResizeHandle 至边界或双击 | `layoutStore.toggleSidebar()` | `w-64` → `w-0 opacity-0 overflow-hidden`，CenterArea 自动扩展 | `duration-200` |
| **拖拽调整 Sidebar 宽度** | mousedown ResizeHandle + 拖拽 | `layoutStore.setSidebarWidth(clamped)` | Sidebar 宽度实时跟随鼠标，`clamp(200, value, 400)` | 实时 |
| **拖拽调整 BottomPanel 高度** | mousedown ResizeHandle + 拖拽 | `panelStore.setBottomHeight(clamped)` | BottomPanel 高度实时跟随鼠标，`clamp(120, value, 600)` | 实时 |
| **选中资产** | 点击 TreeView 文件/卡片 | `panelStore.selectAsset(asset)` | RightPanel 空态 → 属性面板（文件图标 + PropertyTable + TagCloud） | 即时 |
| **Tab 拖拽重排** | Tab 上 mousedown + 拖拽（TabBar 内） | `workbenchStore.moveTab(...)` 或本地重排 | DragGhost 跟随鼠标，目标位置高亮 | 实时 |
| **Tab 拖拽分屏** | Tab 上 mousedown + 拖拽到 CenterArea | `workbenchStore.splitLeaf(...)` | DropOverlay 覆盖层 + 9 区热区高亮（绿/蓝/灰），drop → 分屏 Split 节点 | 实时 |
| **右键菜单** | Tab 上右键 | 本地 state `contextMenu: {pos, tab}` | Portal `fixed` 定位菜单，`bg-popover border rounded-md shadow-popover` | 即时 |

---

## 数据流（Store → Props → 组件）

### Store 架构（4 个 Zustand Store）

```
┌─────────────────────────────────────────────────────────────┐
│                    layoutStore                               │
│  sidebarExpanded, sidebarWidth, activeModuleId, breakpoint,  │
│  rightPanelVisible, rightPanelWidth                         │
│  Actions: activateModule(), toggleSidebar(),                 │
│           setSidebarWidth(), setBreakpoint(),                │
│           toggleRightPanel(), setRightPanelWidth()           │
├─────────────────────────────────────────────────────────────┤
│                   workbenchStore                             │
│  splitRoot: SplitNode | null,  allTabs: Map<id, Tab>,       │
│  draggingTab: Tab | null                                     │
│  Actions: openTab(), closeTab(), setActiveTab(),             │
│           moveTab(), splitLeaf(), mergeLeafs(), setSizes()   │
├─────────────────────────────────────────────────────────────┤
│                    panelStore                                │
│  bottomPanelExpanded, bottomPanelHeight, activeBottomTab,    │
│  rightPanelActive, selectedAsset: Asset | null               │
│  Actions: toggleBottomPanel(), setBottomHeight(),            │
│           setActiveBottomTab(), selectAsset(), clearSelection│
├─────────────────────────────────────────────────────────────┤
│                 moduleRegistryStore                          │
│  modules: ModuleDef[],  sidebarTabs: Map<id, SidebarTabDef[]>│
│  Actions: registerModule(), unregisterModule(), getModule()  │
└─────────────────────────────────────────────────────────────┘
```

### 数据流向图

```
moduleRegistryStore.modules
  │
  ├──→ ActivityBar
  │     ├── 读取 modules[].id, icon, name, order
  │     └── 读取 layoutStore.activeModuleId → 判定 active 状态
  │
  ├──→ Sidebar
  │     ├── 读取 layoutStore.activeModuleId
  │     ├── 读取 moduleRegistryStore.sidebarTabs[moduleId]
  │     └── 本地 state: activeSidebarTab ∈ sidebarTabs
  │
  ├──→ WorkbenchTabBar
  │     ├── 读取 workbenchStore.allTabs → 渲染 Tab 列表
  │     └── 读取 workbenchStore.splitRoot.activeLeafId → 高亮 active Tab
  │
  ├──→ CenterArea / WorkbenchArea
  │     ├── 读取 workbenchStore.splitRoot → 递归渲染 SplitNode 树
  │     ├── LeafPane: 读取 leaf.tabs[activeTabId].component → 渲染
  │     └── 空态: splitRoot === null → 显示空态占位
  │
  ├──→ RightPanel
  │     ├── 读取 panelStore.selectedAsset → 空态/属性面板
  │     └── 读取 layoutStore.rightPanelVisible → 显隐
  │
  ├──→ BottomPanel
  │     ├── 读取 panelStore.bottomPanelExpanded → 折叠/展开
  │     ├── 读取 panelStore.bottomPanelHeight → 高度
  │     └── 读取 panelStore.activeBottomTab → 日志/问题/任务队列
  │
  └──→ StatusBar
        └── 独立渲染（无 Store 依赖，或读 healthStore.connectionStatus）
```

### Store 间通信规则

| 方向 | 机制 | 规则 |
|------|------|------|
| `workbenchStore` ↔ `moduleRegistryStore` | 只读引用：`openTab()` 从 registry 读取 `component` + `icon` | workbench → registry: 只读 |
| `layoutStore.activeModuleId` → `workbenchStore.openTab()` | 调用链：`activateModule()` 内部调 `openTab()` | 同步原子操作 |
| `layoutStore` ↔ `panelStore` | CustomEvent 通信 | 松散耦合，无直接 import |
| Store → React | Zustand selector 精确订阅 | 组件只订阅需要的字段，避免全量 re-render |

### 关键 Props 传递

```typescript
// ActivityBar
<ActivityBar
  modules={modules}                          // from moduleRegistryStore
  activeModuleId={activeModuleId}            // from layoutStore
  onActivate={(id) => layoutStore.activateModule(id)}
/>

// Sidebar
<Sidebar
  moduleId={activeModuleId}                  // from layoutStore
  sidebarTabs={sidebarTabs[moduleId]}        // from moduleRegistryStore
  width={sidebarWidth}                       // from layoutStore
  onResize={(w) => layoutStore.setSidebarWidth(w)}
/>

// WorkbenchTabBar
<WorkbenchTabBar
  tabs={activeLeaf.tabs}                     // from workbenchStore
  activeTabId={activeLeaf.activeTabId}       // from workbenchStore
  onSelectTab={(id) => workbenchStore.setActiveTab(leafIndex, id)}
  onCloseTab={(id) => workbenchStore.closeTab(id)}
  onNewTab={() => /* 打开命令面板 */}
/>

// RightPanel
<RightPanel
  asset={selectedAsset}                      // from panelStore
  visible={rightPanelVisible}                // from layoutStore
  onClose={() => panelStore.clearSelection()}
/>

// BottomPanel
<BottomPanel
  expanded={bottomPanelExpanded}             // from panelStore
  height={bottomPanelHeight}                 // from panelStore
  activeTab={activeBottomTab}                // from panelStore
  onToggle={() => panelStore.toggleBottomPanel()}
  onResize={(h) => panelStore.setBottomHeight(h)}
/>

// StatusBar
<StatusBar
  connectionStatus={connectionStatus}        // from healthStore
  mountPoints={mountPoints}                  // from assetStore
  version={APP_VERSION}
/>
```

---

## 键盘快捷键

| 快捷键 | 作用域 | 动作 | 对应 Store Action |
|--------|--------|------|------------------|
| `⌘K` / `Ctrl+K` | 全局 | 打开命令面板（搜索模块/操作） | `layoutStore.openCommandPalette()` |
| `⌘1`–`⌘9` | 全局 | 切换到第 N 个 ActivityBar 模块 | `layoutStore.activateModule(modules[N-1].id)` |
| `⌘B` / `Ctrl+B` | 全局 | 切换 Sidebar 显示/隐藏 | `layoutStore.toggleSidebar()` |
| `⌘J` / `Ctrl+J` | 全局 | 切换 BottomPanel 折叠/展开 | `panelStore.toggleBottomPanel()` |
| `⌘W` / `Ctrl+W` | 全局 | 关闭当前 active Tab | `workbenchStore.closeTab(activeTabId)` |
| `⌘⇧T` / `Ctrl+Shift+T` | 全局 | 重新打开最近关闭的 Tab | `workbenchStore.reopenLastTab()` |
| `⌘⇧\` / `Ctrl+Shift+\` | 全局 | 拆分当前 Leaf 到右侧 | `workbenchStore.splitLeaf(index, 'row')` |
| `⌘⇧_` / `Ctrl+Shift+_` | 全局 | 拆分当前 Leaf 到下方 | `workbenchStore.splitLeaf(index, 'column')` |
| `⌘⌥→` / `Ctrl+Alt+→` | Workbench | 切换到右侧 Tab | `workbenchStore.setActiveTab(leafIndex, nextTabId)` |
| `⌘⌥←` / `Ctrl+Alt+←` | Workbench | 切换到左侧 Tab | `workbenchStore.setActiveTab(leafIndex, prevTabId)` |
| `Escape` | 全局 | 关闭浮层（ContextMenu/DropOverlay/搜索框） | 各组件本地 state |
| `F11` | 全局 | 切换全屏模式 | Tauri window API |

---

## 响应式断点

| 断点 | 宽度 | 布局行为 | Sidebar | RightPanel | BottomPanel | 分屏 |
|------|------|---------|:-------:|:----------:|:-----------:|:----:|
| **Desktop** (`md+`) | ≥ 1024px | 完整 8 区域 Workbench | `w-64` 完整 | `w-96` 显示 | `h-48` 显示 | ✅ |
| **Tablet** (`sm`) | 640–1023px | Sidebar 缩为图标模式，RightPanel 隐藏 | `w-12` 仅图标 | 隐藏 | 显示 | ❌ |
| **Mobile** (`xs`) | < 640px | 全屏页面栈（一次一个区域） | 隐藏（底部 TabBar 替代） | 隐藏 | 隐藏 | ❌ |

> **Tauri 窗口**最小宽度 1024px → 主流程仅走 Desktop 路径。Tablet/Mobile 为 web 端兜底预留。

### 紧凑 UI 默认约束（Desktop 也遵守）

遵循 `docs/standards/module-integration.md` §7.2：

| 约束 | 值 |
|------|-----|
| 列表行高 | ≤ 40px |
| 卡片内边距 | ≤ 12px |
| 表格行高 | ≤ 36px |
| 工具栏按钮 | 图标 + tooltip 优先 |
| 字号范围 | 11px–14px（正文），16px+ 仅标题 |

### 响应式 Hook 契约

```typescript
// src/shared/hooks/useResponsive.ts
function useResponsive(): {
  breakpoint: 'xs' | 'sm' | 'md+';
  isDesktop: boolean;   // ≥ 1024px
  isTablet: boolean;    // 640–1023px
  isMobile: boolean;    // < 640px
}
```

所有模块组件**必须**通过 `useResponsive()` 消费断点，**禁止**自行监听 `window.resize`。

---

## 错误与边界处理

### 1. Tab 关闭后 Leaf 清空 → 自动合并

- **触发**: `closeTab(tabId)` 后 `leaf.tabs.length === 0`
- **处理**:
  1. 若 leaf 在 Split 内 → 移除该 Leaf，兄弟 Leaf 占据全部空间，`sizes` 重新分配
  2. 若 leaf 为 `splitRoot`（唯一 Leaf）→ `splitRoot = null`，CenterArea 显示空态
- **不变式**: 不留下空 Leaf 节点

### 2. 拖拽分屏被拒绝 → 无副作用回退

- **触发**: DropZone 判定 rejected（Leaf 宽<300px | 高<200px | depth≥4）
- **处理**: SplitPreview 显示灰色 + `cursor: not-allowed`，`dragend` 不执行任何操作
- **用户感知**: Tab 回到原位置，无状态变更

### 3. 模块加载失败 → Tab 错误态

- **触发**: 模块 `React.lazy(() => import(...))` rejected
- **处理**: React.Suspense → ErrorBoundary fallback；Tab 标题 `text-[#EF4444]` + `alert-triangle` 图标；CenterArea 显示 "模块加载失败: {msg}" + "重试"/"关闭"
- **恢复**: 点击 "重试" → 重新 `import()`

### 4. ResizeHandle 边界 clamp

- **触发**: 拖拽计算值超出 `[min, max]`
- **处理**: `Math.max(min, Math.min(max, newSize))`
- **不变式**: 所有面板尺寸在合法范围内

### 5. 响应式断点切换 → 安全降级

- **触发**: `resizeObserver` 检测宽度 < 1024px
- **处理**:
  1. `layoutStore.setBreakpoint('tablet' | 'mobile')`
  2. Tablet: `sidebarWidth = 48`，RightPanel visible = false，drop no-op
  3. Mobile: 全屏页面栈，所有 ResizeHandle 隐藏，`draggingTab` 强制 null

### 6. SplitRoot 与 DOM 不同步 → 强制 reconcile

- **处理**: `workbenchStore` 每次 `splitRoot` 更新触发 React key 变更强制重挂载
- **检测**: `useEffect` 内检查 Leaf 数量 vs DOM Leaf 数量，不一致 → `console.warn`

---

## 模块接入清单（`docs/standards/module-integration.md` §2）

每个模块在 `module-registry.tsx` 注册时需满足：

| 字段 | 要求 |
|------|------|
| `id` | 小写 kebab-case（`assets`, `models`, `tasks`...） |
| `name` | 中文短名称 ≤ 6 字 |
| `icon` | Lucide 图标名（PascalCase），必须在 Lucide 中存在 |
| `order` | 10 的倍数（预留插入空间） |
| `component` | `React.lazy(() => import(...))` 懒加载（C 级除外） |
| `sidebarTabs` | A 级至少 1 个，组件自包含（从全局 Store 获取数据） |
| `rightPanelComponent` | A 级必须提供 |

### ActivityBar 图标序列

```
order: 10 → folder-open  (资产管理)
order: 20 → cpu          (模型管理)
order: 30 → activity     (诊断)
order: 40 → list-todo    (任务队列)
order: 50 → tags         (标签管理)
order: 60 → puzzle       (插件管理)
order: 70 → bot          (AI 服务)
order: 80 → settings     (设置)
```
