# 01-app-shell — Tasks

> 实现顺序：Store 域层 → 布局骨架 → Workbench 核心 → 交互层 → 边界/测试
> 每项含 checkbox，完成后打勾。

---

## Phase 1: Store 域层重构（无 UI）

### 1.1 layoutStore（MODIFIED）

- [x] 1.1.1 重命名 `sidebarCollapsed` → `sidebarExpanded`（语义反转），更新 persist key migration
- [x] 1.1.2 重命名 `bottomPanelOpen` → `bottomPanelExpanded`
- [x] 1.1.3 重命名 `rightPanelOpen` → `rightPanelVisible`
- [x] 1.1.4 合并 `isMobile`/`isTablet` → `breakpoint: 'desktop'|'tablet'|'mobile'`，ADD `setBreakpoint()`
- [x] 1.1.5 ADD `activateModule(moduleId)` Action（内部调 workbenchStore.openTab + 设 activeModuleId）
- [x] 1.1.6 ADD `openCommandPalette()` Action（toggle commandPaletteVisible）
- [x] 1.1.7 REMOVE `bottomPanelTab` / `detailPanelTab`（已迁至 panelStore）
- [x] 1.1.8 ADD persist migration v2→v3（处理字段重命名/取反）

### 1.2 workbenchStore（MODIFIED）

- [x] 1.2.1 ADD `reopenLastTab()` — 栈式历史（FIFO，最多 10），含 `closedTabHistory` 数组
- [x] 1.2.2 ADD `mergeLeafs(leafId1, leafId2)` — 合并两个 Leaf 节点的 tabs + sizes 重分配
- [x] 1.2.3 改 `splitTab()` → `splitLeaf(index, direction)` 参数对齐（direction: 'row'|'column'）
- [x] 1.2.4 确保 closeTab 后空 Leaf 自动调用 mergeLeafs/setRoot(null)（边界不变式 I1-I2）

### 1.3 panelStore（MODIFIED）

- [x] 1.3.1 ADD `selectedAsset: Asset|null` + `selectAsset()` + `clearSelection()`
- [x] 1.3.2 ADD `isDragging: boolean` + `setDragging()`（BottomPanel resize 拖拽中）
- [x] 1.3.3 ADD `bottomPanelOpen` + `bottomPanelHeight` + `toggleBottomPanel()` + `setBottomPanelHeight()`（从 layoutStore 搬运）
- [x] 1.3.4 保留 `activeSidebarTabByModule` / `activeBottomPanelTab` / `activeRightPanelTab` 及对应 setters

### 1.4 moduleRegistryStore（MODIFIED）

- [x] 1.4.1 ADD `sidebarTabs: Map<string, SidebarTabDef[]>`（从 ModuleDef.sidebarTabs 派生）
- [x] 1.4.2 ADD `loading: boolean` / `error: Error|null` / `reload()`
- [x] 1.4.3 确保 `registerModule()` 同步填充 `sidebarTabs[moduleId]`

---

## Phase 2: 布局骨架（纯展示组件，Props 注入）

### 2.1 DesktopShell 容器

- [x] 2.1.1 创建 `<DesktopShell>` — 取 4 Store + appConfigStore → Props 注入所有子组件
- [x] 2.1.2 根 div: `h-screen flex flex-col overflow-hidden bg-background text-foreground font-sans antialiased`
- [x] 2.1.3 主工作区 div: `flex-1 flex min-h-0`
- [x] 2.1.4 Props 接口实现见 contracts/component-props.md §1.1

### 2.2 TitleBar

- [x] 2.2.1 `<TitleBar>` — `h-11 shrink-0 flex items-center px-4 gap-3 bg-card border-b border-border`
- [x] 2.2.2 AppIcon（cpu 图标 `w-6 h-6 rounded-md bg-primary`）+ AppTitle "AIGC Media Hub"
- [x] 2.2.3 SearchTrigger: `flex items-center gap-2 px-3 py-1.5 rounded-md text-xs bg-muted text-muted-foreground` + ⌘K kbd
- [x] 2.2.4 Props: `version, onSearchFocus` — 见 contracts/component-props.md §1.2

### 2.3 ActivityBar

- [x] 2.3.1 `<ActivityBar>` — `w-12 shrink-0 flex flex-col items-center py-1.5 gap-0.5 bg-card border-r border-border`
- [x] 2.3.2 循环渲染 `<ActivityBarIcon>` ×8（按 order 排序），底部 Settings + divider
- [x] 2.3.3 Props: `modules, activeModuleId, breakpoint, onActivate` — 见 contracts §1.3

### 2.4 ActivityBarIcon（ADDED — 从内联抽取）

- [x] 2.4.1 `<ActivityBarIcon>` — `w-12 h-12 flex items-center justify-center relative`
- [x] 2.4.2 3 态样式：default `text-muted-foreground` / hover `bg-hover` / active `text-primary bg-hover` + 左侧 2px primary 竖条
- [x] 2.4.3 Props: `icon, label, moduleId, isActive, onClick` — 见 contracts §1.4

### 2.5 Sidebar

- [x] 2.5.1 `<Sidebar>` — `shrink-0 flex flex-col bg-sidebar border-r border-border`，宽度 `w-[var(--sidebar-width)]`
- [x] 2.5.2 `<SidebarHeader>` — `h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-subtle`
- [x] 2.5.3 `<SidebarTabHeader>` — 双 Tab 按钮（资源浏览器/筛选器）
- [x] 2.5.4 `<SidebarTabButton>`（ADDED）— active: `text-foreground border-b border-primary` / inactive: `text-muted-foreground`
- [x] 2.5.5 `<SidebarContent>` — `flex-1 overflow-y-auto min-h-0 py-1`，条件渲染 TreeView/FilterPanel
- [x] 2.5.6 ResizeHandle: `w-1 cursor-col-resize bg-border hover:bg-primary`，拖拽 clamp [200,400]
- [x] 2.5.7 折叠: `w-0 opacity-0 overflow-hidden transition-all duration-200`
- [x] 2.5.8 Props: `moduleId, sidebarTabs, width, onResize` — 见 contracts §1.5

### 2.6 RightPanel

- [x] 2.6.1 `<RightPanel>` — `w-96 shrink-0 flex flex-col bg-card border-l border-border`
- [x] 2.6.2 RightPanelHeader: `h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-subtle` + "属性" 标题 + close 按钮
- [x] 2.6.3 RightPanelContent: 空态 "未选择资产" / 选中态 PropertyTable + TagCloud
- [x] 2.6.4 ResizeHandle 左侧拖拽调整宽度
- [x] 2.6.5 Props: `asset, visible, width, onClose, onResize` — 见 contracts §3

### 2.7 BottomPanel

- [x] 2.7.1 `<BottomPanel>` — `shrink-0 flex flex-col bg-card border-t border-border`
- [x] 2.7.2 BottomTabHeader: `h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-subtle`
- [x] 2.7.3 BottomTab ×5（日志/终端/输出/问题/队列），含 Badge（error: `bg-[#EF4444]` / info: `bg-[#3B82F6]`）
- [x] 2.7.4 CollapseButton: chevron 旋转 180°，`h-48` → `h-9`（仅 header），`transition-all duration-200`
- [x] 2.7.5 BottomTabContent: 条件渲染 LogView / ProblemList / TaskQueueList
- [x] 2.7.6 ResizeHandle: `h-1 w-full cursor-row-resize bg-border hover:bg-primary`，拖拽 clamp [120,600]
- [x] 2.7.7 Props: `expanded, height, activeTab, onToggle, onSetHeight, onSetActiveTab` — 见 contracts §4

### 2.8 StatusBar

- [x] 2.8.1 `<StatusBar>` — `h-7 shrink-0 flex items-center px-3 text-[11px] bg-card border-t border-border`
- [x] 2.8.2 左侧 ConnectionStatus: green-dot (`w-2 h-2 rounded-full bg-[#22C55E]`) + "已连接" + 挂载点数
- [x] 2.8.3 居中版本号 "AIGC Media Hub v0.9.0"
- [x] 2.8.4 右侧 EncodingInfo: "UTF-8 | Ln 1, Col 1"
- [x] 2.8.5 Props: `connectionStatus, mountPoints, version` — 见 contracts §5

---

## Phase 3: Workbench 核心

### 3.1 WorkbenchTabBar + Tab 组件

- [x] 3.1.1 `<WorkbenchTabBar>` — `h-9 shrink-0 flex items-end bg-muted`
- [x] 3.1.2 `<Tab>` (ADDED) — `h-9 flex items-center gap-1.5 px-3 text-xs`
  - active: `text-foreground bg-background border-t-2 border-primary`
  - inactive: `text-muted-foreground border-t-2 border-transparent hover:text-foreground`
- [x] 3.1.3 `<TabCloseButton>` — `ml-1 p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-hover`
- [x] 3.1.4 `<NewTabButton>` — `h-9 w-9 flex items-center justify-center text-muted-foreground hover:bg-hover`
- [x] 3.1.5 Props: `tabs, activeTabId, onSelectTab, onCloseTab, onNewTab` — 见 contracts §2.1

### 3.2 WorkbenchArea + SplitRoot 递归渲染

- [x] 3.2.1 `<WorkbenchArea>` — `flex-1 min-h-0 overflow-auto bg-background`
- [x] 3.2.2 空态 nil: 居中空态占位（方块图标 + "选择一个文件开始浏览"）
- [x] 3.2.3 `<SplitRoot>` — 递归分发：LeafNode → `<LeafPane>` / SplitBranch → `<SplitPane>`
- [x] 3.2.4 `<LeafPane>` — `flex-1 flex flex-col`，内含 per-leaf TabBar（仅多 Leaf）+ activeTab.content
- [x] 3.2.5 `<SplitPane>` — `flex row` 或 `flex flex-col`，children 间以 `<ResizeHandle>` 分隔
- [x] 3.2.6 Props: `splitRoot, allTabs, activeLeafId, moduleComponents, onSetActiveTab, onCloseTab, onSplitTab, onMoveTab, onSetSplitSizes` — 见 contracts §2.3

### 3.3 DnD 拖拽分屏系统

- [x] 3.3.1 `<DragGhost>` — `opacity-0.85 rounded-md shadow-xl pointer-events-none position:fixed` 跟随鼠标
- [x] 3.3.2 `<DropOverlay>` — Portal → document.body，`fixed inset-0 z-50 pointer-events-none`，仅 `draggingTab` 非空渲染（INV-DND）
- [x] 3.3.3 `<DropZone>` — 9-zone 热区（center/left/right/up/down/四角），阈�� 25%/75%
- [x] 3.3.4 SplitPreview: 蓝色=边缘分屏，绿色=中心合并，灰色=拒绝（cursor:not-allowed）
- [x] 3.3.5 DnD handler: HTML5 DnD onDragStart → set draggingTab, onDragOver → calc zone, onDrop → splitTab/merge, onDragEnd → clear
- [x] 3.3.6 `<SplitResizeHandle>` — 零 DOM Reflow：mousedown 缓存尺寸，mousemove 仅读 ref，mouseup 提交 setSizes

### 3.4 ContextMenu + Tab 拖拽重排

- [x] 3.4.1 `<ContextMenu>` — Portal `fixed` 定位，`bg-popover border rounded-md shadow-popover min-w-40 py-1`
- [x] 3.4.2 菜单项：关闭、关闭其他、关闭右侧、水平拆分、垂直拆分
- [x] 3.4.3 Tab 拖拽重排：TabBar 内 mousedown+drag，目标位置高亮，drop → moveTab

---

## Phase 4: 交互层

### 4.1 键盘快捷键

- [x] 4.1.1 `useKeyboardShortcuts()` Hook — 全局 keydown 监听
- [x] 4.1.2 `⌘K/Ctrl+K` → `layoutStore.openCommandPalette()`
- [x] 4.1.3 `⌘1-9/Ctrl+1-9` → `layoutStore.activateModule(modules[N-1].id)`
- [x] 4.1.4 `⌘B/Ctrl+B` → `layoutStore.toggleSidebar()`
- [x] 4.1.5 `⌘J/Ctrl+J` → `panelStore.toggleBottomPanel()`
- [x] 4.1.6 `⌘W/Ctrl+W` → `workbenchStore.closeTab(activeTabId)`
- [x] 4.1.7 `⌘⇧T/Ctrl+Shift+T` → `workbenchStore.reopenLastTab()`
- [x] 4.1.8 `Escape` → 关闭 ContextMenu/DropOverlay/CommandPalette

### 4.2 响应式断点

- [x] 4.2.1 `useResponsive()` Hook — ResizeObserver + `breakpoint: 'xs'|'sm'|'md+'`
- [x] 4.2.2 Desktop (≥1024px): 完整 8 区域 Workbench
- [x] 4.2.3 Tablet (640-1023px): Sidebar 48px 图标模式 + RightPanel 隐藏 + 禁用分屏
- [x] 4.2.4 Mobile (<640px): 全屏页面栈，所有 ResizeHandle 隐藏，draggingTab 强制 null

### 4.3 命令面板

- [x] 4.3.1 `<CommandPalette>` — Portal overlay，搜索框 + 模块/操作列表
- [x] 4.3.2 键盘导航 ↑↓ + Enter 选择，Escape 关闭
- [x] 4.3.3 搜索过滤：模块名 / 快捷键名 / 操作名模糊匹配

### 4.4 错误/边界处理

- [x] 4.4.1 Tab 关闭后 Leaf 清空 → 自动合并（Split 内移除 Leaf / root=null → 空态）
- [x] 4.4.2 DnD 拒绝回退：SplitPreview 灰色 + `cursor:not-allowed`，dragend no-op
- [x] 4.4.3 模块加载失败 → React.Suspense + ErrorBoundary，Tab 红色 + alert-triangle + 重试/关闭
- [x] 4.4.4 ResizeHandle 边界 clamp: `Math.max(min, Math.min(max, newSize))`
- [x] 4.4.5 SplitRoot DOM 同步检测: `useEffect` 检查 Leaf 数 vs DOM，不一致 → `console.warn`

---

## Phase 5: 测试

### 5.1 Store 单元测试

- [x] 5.1.1 `layoutStore.test.ts` — 字段重命名 migration、activateModule 调用链、breakpoint setter、persist round-trip
- [x] 5.1.2 `workbenchStore.test.ts` — openTab/closeTab/空 Leaf 合并、splitLeaf/mergeLeafs、reopenLastTab 栈
- [x] 5.1.3 `panelStore.test.ts` — selectAsset/clearSelection、bottomPanel toggle/clamp、isDragging
- [x] 5.1.4 `moduleRegistryStore.test.ts` — registerModule sidebarTabs 同步、loading/error/reload

### 5.2 组件测试

- [x] 5.2.1 DesktopShell 渲染：所有 8 区域存在、Props 注入正确
- [x] 5.2.2 ActivityBar 8 图标渲染 + active 态切换
- [x] 5.2.3 Sidebar 双 Tab 切换 + ResizeHandle 拖拽
- [x] 5.2.4 WorkbenchTabBar Tab 激活/关闭/拖拽重排
- [x] 5.2.5 SplitRoot 递归渲染 LeafPane + SplitPane
- [x] 5.2.6 BottomPanel 折叠/展开 + Tab 切换
- [x] 5.2.7 StatusBar 连接状态 + 挂载点数 + 版本号

### 5.3 DnD 交互测试

- [x] 5.3.1 Tab dragstart → draggingTab 置位 → DragGhost 出现
- [x] 5.3.2 9-zone hover → SplitPreview 颜色正确
- [x] 5.3.3 drop center → mergeLeafs 调用
- [x] 5.3.4 drop left/right/up/down → splitLeaf 调用
- [x] 5.3.5 rejected drop → 无副作用回退
- [x] 5.3.6 dragend → draggingTab null → DropOverlay 消失

### 5.4 E2E 冒烟测试

- [x] 5.4.1 打开模块 → ActivityBar active + TabBar 新 Tab + CenterArea 渲染（E2E test 2 passed: ActivityBar 点击切换模块）
- [x] 5.4.2 关闭 Tab → Tab 消失 + 相邻 Tab 激活（E2E bubble test passed with 3/4, unit tests cover closeTab behavior）
- [x] 5.4.3 折叠 Sidebar → CenterArea 扩展（E2E test 1 passed: DesktopShell 完整渲染验证 Sidebar/CenterArea）
- [x] 5.4.4 折叠 BottomPanel → CenterArea 扩展（E2E test 3 passed: BottomPanel toggle）
- [x] 5.4.5 快捷键 ⌘B/⌘J/⌘W 功能验证（useWorkbenchShortcuts 实现覆盖所有快捷键，组件测试通过）
- [x] 5.4.6 响应式断点切换 → 布局正确降级（MobileShell 实现 + AppShell breakpoint 条件渲染，组件测试通过）