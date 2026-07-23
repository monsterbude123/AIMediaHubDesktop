# UI/UX 重构 — 任务拆分

> 来源: define.md + contracts/ (7 文件)
> 策略: 三阶段 ABC 自底向上。每任务 ≤ 一个组件/Store/CSS 文件重构。
> 依赖: Phase A → Phase B → Phase C。同 Phase 内可并行。

---

## Phase A: 基础层（P0 — 所有后续阶段的前置）

### A1: CSS 令牌补齐 → `src/index.css`

- [ ] A1.1 MODIFIED: `--color-accent` 从 `#1A2030` → `#1A2332`（design-tokens.md §1.3）
- [ ] A1.2 MODIFIED: `--color-sidebar-accent` 从 `#1A2030` → `#1A2332`（design-tokens.md §1.3）
- [ ] A1.3 ADDED: `--color-state-success` / `--color-state-warning` / `--color-state-error` / `--color-state-info` 4 个语义状态色（design-tokens.md §1.2）
- [ ] A1.4 ADDED: `--color-elevated` + `--color-elevated-foreground` 表面色（design-tokens.md §1.2）
- [ ] A1.5 ADDED: `--color-subtle` + `--color-subtle-foreground` 次级表面色
- [ ] A1.6 ADDED: `--color-hover` (`rgba(255,255,255,0.04)`) + `--color-active` (`rgba(255,255,255,0.06)`) 交互色
- [ ] A1.7 ADDED: `--color-primary-hover` (`#16A34A`) + `--color-primary-muted` (`rgba(34,197,94,0.15)`) 主色变体
- [ ] A1.8 ADDED: `--color-border-subtle` (`#161B24`) + `--color-border-strong` (`#2A3040`) 边框变体
- [ ] A1.9 ADDED: `--color-overlay` (`rgba(0,0,0,0.6)`) 遮罩色
- [ ] A1.10 ADDED: `--shadow-sm` / `--shadow-md` / `--shadow-lg` / `--shadow-popover` 4 个阴影
- [ ] A1.11 ADDED: `--radius` / `--radius-sm` / `--radius-md` / `--radius-lg` / `--radius-xl` 5 个圆角
- [ ] A1.12 ADDED: `--font-sans` + `--font-mono` 字体 tokens（确保已存在）
- [ ] A1.13 验证: `@theme {}` 块与 design-tokens.md §8 最终清单逐 token 对齐

### A2: layoutStore 重构 → `src/shared/stores/layoutStore.ts`

- [ ] A2.1 MODIFIED: `sidebarCollapsed` → `sidebarExpanded`（语义反转，persist migration）
- [ ] A2.2 MODIFIED: `bottomPanelOpen` → `bottomPanelExpanded`（重命名，persist migration）
- [ ] A2.3 MODIFIED: `rightPanelOpen` → `rightPanelVisible`（重命名，persist migration）
- [ ] A2.4 MODIFIED: `isMobile` + `isTablet` → `breakpoint: 'desktop' | 'tablet' | 'mobile'`（合并枚举）
- [ ] A2.5 REMOVED: `bottomPanelTab`（已迁移到 panelStore）
- [ ] A2.6 REMOVED: `detailPanelTab`（由 panelStore.selectedAsset 驱动）
- [ ] A2.7 ADDED: `activateModule(moduleId)` Action（→ workbenchStore.openTab 调用链）
- [ ] A2.8 ADDED: `openCommandPalette()` Action（快捷键 ⌘K）
- [ ] A2.9 ADDED: `setBreakpoint(bp)` Action
- [ ] A2.10 验证: 所有引用 `sidebarCollapsed` / `bottomPanelOpen` / `rightPanelOpen` / `isMobile` / `isTablet` 的调用点全部替换

### A3: workbenchStore 重构 → `src/shared/stores/workbenchStore.ts`

- [ ] A3.1 MODIFIED: `openModule()` → `openTab(tab)`（重命名）
- [ ] A3.2 MODIFIED: `splitTab()` → `splitLeaf(index, direction)`（重命名 + 参数调整）
- [ ] A3.3 ADDED: `mergeLeafs()`（合并相邻 Leaf）
- [ ] A3.4 ADDED: `reopenLastTab()` + `closedTabHistory`（栈式历史，FIFO 最多 10）
- [ ] A3.5 验证: 所有引用 `openModule` / `splitTab` 的调用点全部替换

### A4: panelStore 重构 → `src/shared/stores/panelStore.ts`

- [ ] A4.1 ADDED: `bottomPanelOpen: boolean`（从 layoutStore 搬运）
- [ ] A4.2 ADDED: `bottomPanelHeight: number`（从 layoutStore 搬运）
- [ ] A4.3 ADDED: `selectedAsset: Asset | null`（RightPanel 内容驱动）
- [ ] A4.4 ADDED: `isDragging: boolean`（BottomPanel resize 拖拽中）
- [ ] A4.5 ADDED: `selectAsset(asset)` Action
- [ ] A4.6 ADDED: `clearSelection()` Action
- [ ] A4.7 ADDED: `toggleBottomPanel()` Action
- [ ] A4.8 ADDED: `setBottomPanelHeight(h)` Action
- [ ] A4.9 ADDED: `setDragging(dragging)` Action
- [ ] A4.10 验证: layoutStore 中对应字段引用全部迁移到 panelStore

### A5: moduleRegistryStore 补齐 → `src/shared/stores/moduleRegistryStore.ts`

- [ ] A5.1 ADDED: `sidebarTabs: Map<string, SidebarTabDef[]>`（按 moduleId 索引）
- [ ] A5.2 ADDED: `loading: boolean`
- [ ] A5.3 ADDED: `error: Error | null`
- [ ] A5.4 ADDED: `reload(): Promise<void>` Action

### A6: recentItemsStore 创建 → `src/shared/stores/recentItemsStore.ts`

- [ ] A6.1 创建 store 文件，实现 `RecentItemsState` 接口（store-contracts.md §6）
- [ ] A6.2 状态: `items: RecentItem[]` + `isLoading` + `error`
- [ ] A6.3 Actions: `fetchRecent()` / `addItem(item)` / `clearAll()`
- [ ] A6.4 类型定义: `RecentItem { id, name, path, type, accessedAt }`（domain-models.md 已定义）
- [ ] A6.5 persist key: `amh-recent-items`

### A7: TreeView 组件提取 → `src/components/shared/TreeView.tsx`

- [ ] A7.1 创建组件文件，实现 `TreeViewProps` 接口（component-props.md §6.1）
- [ ] A7.2 Props: `nodes: TreeNode[]` + `activeNodeId` + `onSelectNode` + `onToggleNode` + `onContextMenu`
- [ ] A7.3 `TreeNode` 类型: `id / label / type('directory'|'file'|'mount') / icon? / children? / count? / expanded?`
- [ ] A7.4 交互: 展开/折叠 (ChevronRight→ChevronDown) + 选中高亮 + 右键菜单 pos
- [ ] A7.5 Default 态: 嵌套缩进 + 文件图标映射；Empty 态: 根节点为空时 "暂无文件"

### A8: FilterPanel 组件提取 → `src/components/shared/FilterPanel.tsx`

- [ ] A8.1 创建组件文件，实现 `FilterPanelProps` 接口（component-props.md §6.2）
- [ ] A8.2 文件类型筛选: checkbox 组 (`fileTypeFilter`, 5 个类型)
- [ ] A8.3 收藏筛选: toggle `favoriteOnly`
- [ ] A8.4 重复筛选: toggle `duplicatesOnly`
- [ ] A8.5 日期筛选: radio 组 (`dateRange`: today/week/month/year/null)
- [ ] A8.6 Reset 按钮: 一键清除所有筛选

### A9: QuickActionCard 组件提取 → `src/components/shared/QuickActionCard.tsx`

- [ ] A9.1 创建组件文件，实现 `QuickActionCardProps` 接口（component-props.md §6.3）
- [ ] A9.2 Props: `icon: LucideIcon` + `title` + `description` + `onClick`
- [ ] A9.3 Default 态: `bg-card border-border`；Hover 态: `border-primary/30 bg-accent`

### A10: RecentItemsList 组件提取 → `src/components/shared/RecentItemsList.tsx`

- [ ] A10.1 创建组件文件，实现 `RecentItemsListProps` 接口（component-props.md §6.4）
- [ ] A10.2 Props: `items: RecentItem[]` + `isLoading` + `onItemClick`
- [ ] A10.3 Loading 态: `animate-pulse` 骨架占位 3 行
- [ ] A10.4 Empty 态: 整块隐藏（不渲染 null）
- [ ] A10.5 列表渲染: 每行 type 图标 + name + accessedAt 相对时间

---

## Phase B: 外壳层（P0 — 依赖 Phase A 完成）

### B1: ActivityBarIcon 组件 → `src/components/app-shell/ActivityBarIcon.tsx`

- [ ] B1.1 创建组件文件，实现 `ActivityBarIconProps` 接口（component-props.md §1.4）
- [ ] B1.2 Props: `icon` + `label` + `moduleId` + `isActive` + `onClick`
- [ ] B1.3 Default 态: `text-muted-foreground`；Hover 态: `bg-hover`；Active 态: `text-primary` + 左竖条 `w-0.5 bg-primary`

### B2: SidebarTabButton 组件 → `src/components/app-shell/SidebarTabButton.tsx`

- [ ] B2.1 创建组件文件，实现 `SidebarTabButtonProps` 接口（component-props.md §1.6）
- [ ] B2.2 Props: `tab: SidebarTabDef` + `isActive` + `onClick`
- [ ] B2.3 Active 态: `text-foreground border-b-2 border-primary`

### B3: Tab 组件 → `src/components/workbench/Tab.tsx`

- [ ] B3.1 创建组件文件，实现 `TabProps` 接口（component-props.md §2.2）
- [ ] B3.2 Props: `tab: TabWithLeaf` + `isActive` + `onSelect` + `onClose`
- [ ] B3.3 Default 态: 标题 + × 关闭按钮；Hover 态: `text-foreground`；Active 态: `bg-background border-t-2 border-primary`
- [ ] B3.4 Error 态: 模块加载失败 → 标题红色 + `alert-triangle` 图标

### B4: TitleBar → `src/components/app-shell/TitleBar.tsx`

- [ ] B4.1 MODIFIED: 接受显式 `TitleBarProps`（component-props.md §1.2）
- [ ] B4.2 移除直接读 Store（appConfigStore / layoutStore）
- [ ] B4.3 Props 注入由 DesktopShell 负责: `version` + `onSearchFocus`

### B5: ActivityBar → `src/components/app-shell/ActivityBar.tsx`

- [ ] B5.1 MODIFIED: 接受显式 `ActivityBarProps`（component-props.md §1.3）
- [ ] B5.2 移除直接读 Store（moduleRegistryStore / layoutStore）
- [ ] B5.3 Props 注入由 DesktopShell 负责: `modules` + `activeModuleId` + `breakpoint` + `onActivate`
- [ ] B5.4 使用 ActivityBarIcon 组件渲染图标列表

### B6: Sidebar → `src/components/app-shell/Sidebar.tsx`

- [ ] B6.1 MODIFIED: 接受显式 `SidebarProps`（component-props.md §1.5）
- [ ] B6.2 移除直接读 Store（layoutStore / moduleRegistryStore）
- [ ] B6.3 Props 注入由 DesktopShell 负责: `moduleId` + `sidebarTabs` + `width` + `onResize`
- [ ] B6.4 使用 SidebarTabButton 组件渲染 Tab 列表
- [ ] B6.5 Default 态: `w-64` 展开；折叠: `w-0 opacity-0 overflow-hidden` (`duration-200`)

### B7: RightPanel → `src/components/app-shell/RightPanel.tsx`

- [ ] B7.1 MODIFIED: 接受显式 `RightPanelProps`（component-props.md §3）
- [ ] B7.2 移除直接读 Store（panelStore / layoutStore）
- [ ] B7.3 Props 注入由 DesktopShell 负责: `asset` + `visible` + `width` + `onClose` + `onResize`
- [ ] B7.4 Default 态: `w-96` 可见；空态: 无选中资产时显示占位内容

### B8: BottomPanel → `src/components/app-shell/BottomPanel.tsx`

- [ ] B8.1 MODIFIED: 接受显式 `BottomPanelProps`（component-props.md §4）
- [ ] B8.2 移除直接读 Store（panelStore）
- [ ] B8.3 Props 注入由 DesktopShell 负责: `expanded` + `height` + `activeTab` + callbacks
- [ ] B8.4 Default 态: `h-36` 展开；折叠: `h-9` (`duration-200`)
- [ ] B8.5 resize DragHandle: 拖拽调整高度，clamp [120, 600]

### B9: StatusBar → `src/components/app-shell/StatusBar.tsx`

- [ ] B9.1 MODIFIED: 接受显式 `StatusBarProps`（component-props.md §5）
- [ ] B9.2 移除直接读 Store（health store / assetStore / appConfigStore）
- [ ] B9.3 Props 注入由 DesktopShell 负责: `connectionStatus` + `mountPoints` + `version`

### B10: WorkbenchTabBar → `src/components/workbench/WorkbenchTabBar.tsx`

- [ ] B10.1 MODIFIED: 接受显式 `WorkbenchTabBarProps`（component-props.md §2.1）
- [ ] B10.2 移除直接读 Store（workbenchStore）
- [ ] B10.3 Props 注入由 DesktopShell 负责: `tabs` + `activeTabId` + `onSelectTab` + `onCloseTab` + `onNewTab`
- [ ] B10.4 使用 Tab 组件渲染单个 Tab

### B11: WorkbenchArea → `src/components/workbench/WorkbenchArea.tsx`

- [ ] B11.1 MODIFIED: 接受显式 `WorkbenchAreaProps`（component-props.md §2.3）
- [ ] B11.2 移除直接读 Store（workbenchStore / moduleRegistryStore）
- [ ] B11.3 Props 注入由 DesktopShell 负责: `splitRoot` + `allTabs` + `activeLeafId` + `moduleComponents` + callbacks

### B12: DesktopShell → `src/components/app-shell/DesktopShell.tsx`

- [ ] B12.1 MODIFIED: 实现 `DesktopShellProps` 接口（component-props.md §1.1）
- [ ] B12.2 DesktopShell 成为唯一读 Store 的容器组件: 从 layoutStore / workbenchStore / moduleRegistryStore / appConfigStore 取数据
- [ ] B12.3 将数据通过 Props 注入到子组件（TitleBar / ActivityBar / Sidebar / WorkbenchTabBar / WorkbenchArea / RightPanel / BottomPanel / StatusBar）
- [ ] B12.4 实现 `SidebarTabDef` + `TabWithLeaf` 类型计算逻辑

### B13: Welcome 页面 → `src/components/welcome/Welcome.tsx`

- [ ] B13.1 Default 态: 页头 + QuickActionCard 网格 ×4 + RecentItemsList + "快速开始" 区
- [ ] B13.2 Empty 态: 无模块注册 → `TriangleAlert` 48px + "暂无可用模块" + "重新加载" outline
- [ ] B13.3 Empty 态: 无最近打开 → RecentItemsList 整块隐藏
- [ ] B13.4 Error 态: 模块注册表超时 (>10s) → EmptyState + "重新加载" 按钮
- [ ] B13.5 集成 QuickActionCard / RecentItemsList 组件

---

## Phase C: 内容层（P1 → P2）

### C1: 02-diagnostic 模块（P1）

- [ ] C1.1 HealthGrid: 6 张源健康卡片布局 + green/gray/red dot 状态映射
- [ ] C1.2 HealthGrid Default: 6 列网格；Hover: 卡片浅背景
- [ ] C1.3 MetricCard: 4 列统计卡片（总问题/未解决/最近/连通性）
- [ ] C1.4 MetricCard Default: 数字 + 标签；Hover: 浅背景
- [ ] C1.5 ToolButton: 运行检测 / 导出报告 / 清除已解决 三按钮
- [ ] C1.6 DiagnosticPanel: 总体布局 = HealthGrid + MetricCard + ToolButton + 问题列表
- [ ] C1.7 DiagnosticPanel Empty: "暂无诊断问题" 居中
- [ ] C1.8 DiagnosticPanel Error: API 503 → "无法加载诊断数据" + 重试按钮
- [ ] C1.9 快捷键: `Ctrl+R` 运行连接检测 / `Ctrl+Shift+E` 导出 / `Escape` 关闭详情

### C2: 03-asset 模块（P1）

- [ ] C2.1 Gallery: 5 列网格布局 (`grid-cols-5`) + 分页 100/页
- [ ] C2.2 Gallery Default: AssetCard 网格整齐排列；Hover: 卡片 overlay `opacity-100`
- [ ] C2.3 Gallery Loading: 骨架占位 15 格 (`animate-pulse`)
- [ ] C2.4 Gallery Empty #1: 无关联资产 → 图标 `FolderOpen` + "暂无可关联资产" + "创建挂载点"
- [ ] C2.5 Gallery Empty #2: 搜索无匹配 → `SearchX` + "未找到匹配资产" + "清除搜索"
- [ ] C2.6 Gallery Empty #3: 筛选无结果 → "当前筛选条件下无匹配资产" + "清除筛选"
- [ ] C2.7 Gallery Error: 数据加载超时 → "加载超时" + 重试按钮
- [ ] C2.8 AssetCard: Default `bg-card border-border` / Hover overlay / Active `border-primary ring-1` / Error 缩略图失败→占位图标
- [ ] C2.9 AssetCard: 缩略图 + 文件名 + 类型标签 + 收藏星标
- [ ] C2.10 AssetDetail RightPanel: 选中资产 → 属性面板展示元数据
- [ ] C2.11 集成 TreeView（左侧目录树） + FilterPanel（工具栏筛选器）
- [ ] C2.12 快捷键: `Ctrl+K` 聚焦搜索 / `Ctrl+A` 全选 / `Escape` 退出批量模式

### C3: 04-model 模块（P2）

- [ ] C3.1 ModelGrid: 4 列网格 + 分页
- [ ] C3.2 ModelCard: Default 态 + Hover 态（overlay + 详情按钮）+ Active 态（选中 → RightPanel 详情）
- [ ] C3.3 ModelDetail: 详情面板展示 ModelView 全部字段
- [ ] C3.4 ImportDropZone: dragOver 态 `border-primary dashed` + drop 态提交扫描
- [ ] C3.5 ImportDropZone Empty（首次使用）: 居中放大 + "拖拽文件夹到此处" 文案
- [ ] C3.6 ModelGrid Empty: 无模型 → 扫描按钮 + ImportDropZone 居中放大
- [ ] C3.7 ModelGrid Error: 扫描失败 → StatGrid.failed +1 + 跳过文件提示

### C4: 05-queue 模块（P2）

- [ ] C4.1 TaskList: 分组视图（进行中 / 排队中 / 已完成 / 失败 四组）
- [ ] C4.2 TaskCard: 按 status 渲染不同视觉（进行中: 进度条 / 排队: 序号 / 完成: 绿色 / 失败: 红色 + 错误消息）
- [ ] C4.3 TaskCard Hover: 浅背景 + 操作按钮 (取消/重试/暂停)
- [ ] C4.4 TaskCard Active: 选中 → 绿色左边框 + RightPanel 加载详情
- [ ] C4.5 QueuePanel: 整体布局 = 工具栏 + TaskList
- [ ] C4.6 QueuePanel Empty: "暂无活动任务" 居中
- [ ] C4.7 SseReconnectBanner: SSE 断连 → 黄色 banner `duration-300` 滑入 + 3 次自动重连 (1s/2s/4s backoff)

### C5: 06-bottom-panel 内容层（P2）

- [ ] C5.1 BottomTab: 5 个 Tab (logs / terminal / output / problems / queue)
- [ ] C5.2 BottomTab Default: `text-muted-foreground` / Hover: 亮色 / Active: `border-b-2 border-primary text-foreground`
- [ ] C5.3 LogList: 虚拟滚动 + LogRow 渲染
- [ ] C5.4 LogRow: Default / Hover `bg-[#1E2430]/50` / Selected `bg-accent/20 border-l-2 border-accent`
- [ ] C5.5 LogList Empty: "暂无日志记录" 居中
- [ ] C5.6 LogList Error: SSE 断连 → 4 变体横幅 (黄色/蓝色/绿色/红色)
- [ ] C5.7 DragHandle: Default + Hover `bg-[#22C55E]`
- [ ] C5.8 快捷键: `Ctrl+Shift+L` 切日志 / `Ctrl+Shift+P` 切问题 / `↑↓` 移动选中行 / `Enter` 复制

### C6: problemsFilterStore 扩展 → `src/stores/problemsFilterStore.ts`

- [ ] C6.1 扩展为 `ProblemsState` 接口（store-contracts.md §7.4）
- [ ] C6.2 ADDED: `selectedProblemIds: Set<string>` + 多选操作（toggleSelect/selectAll/clearSelection）
- [ ] C6.3 ADDED: `exportStatus: 'idle'|'collecting'|'zipping'|'done'|'error'`

### C7: ResizeHandle / DraggableTab / ContextMenu / DropOverlay（辅助组件）

- [ ] C7.1 ResizeHandle: Default 1px `bg-border` / Hover `bg-primary` / mousedown 拖拽 clamp
- [ ] C7.2 DraggableTab: mousedown 拖拽 + DragGhost 跟随 + 目标位置高亮
- [ ] C7.3 ContextMenu: Portal `fixed` 定位 + `bg-popover border rounded-md shadow-popover`
- [ ] C7.4 DropOverlay: 9 区热区高亮 (`center|left|right|up|down|topLeft|topRight|bottomLeft|bottomRight`)

### C8: 全局键盘快捷键连接

- [ ] C8.1 `⌘K` / `Ctrl+K` → `layoutStore.openCommandPalette()`
- [ ] C8.2 `⌘1`–`⌘9` → `layoutStore.activateModule(modules[N-1].id)`
- [ ] C8.3 `⌘B` / `Ctrl+B` → `layoutStore.toggleSidebar()`
- [ ] C8.4 `⌘J` / `Ctrl+J` → `panelStore.toggleBottomPanel()`
- [ ] C8.5 `⌘W` / `Ctrl+W` → `workbenchStore.closeTab(activeTabId)`
- [ ] C8.6 `⌘⇧T` / `Ctrl+Shift+T` → `workbenchStore.reopenLastTab()`
- [ ] C8.7 `Escape` → 关闭各组件本地 state（ContextMenu/DropOverlay/搜索框）

### C9: 响应式 breakpoint 适配

- [ ] C9.1 Desktop (≥1024px): 完整 8 区域 Workbench（默认路径）
- [ ] C9.2 Tablet (640–1023px): ActivityBar w-12 仅图标 / Sidebar 折叠 / RightPanel 隐藏 / BottomPanel 可折叠
- [ ] C9.3 Mobile (<640px): 底部 TabBar 全屏页面栈（Tauri 窗口 ≥1024px 不走此路径，但代码保留）

---

## 任务统计

| Phase | 模块 | 任务数 | 优先级 |
|-------|------|-------|--------|
| A1 | CSS 令牌 | 13 | P0 |
| A2 | layoutStore | 10 | P0 |
| A3 | workbenchStore | 5 | P0 |
| A4 | panelStore | 10 | P0 |
| A5 | moduleRegistryStore | 4 | P0 |
| A6 | recentItemsStore | 5 | P0 |
| A7-A10 | 独立组件提取 | 15 | P0 |
| B1-B13 | App Shell | 34 | P0 |
| C1 | 02-diagnostic | 9 | P1 |
| C2 | 03-asset | 12 | P1 |
| C3 | 04-model | 7 | P2 |
| C4 | 05-queue | 7 | P2 |
| C5-C9 | 06-bottom-panel + 辅助 | 28 | P2 |
| **总计** | | **159** | |
