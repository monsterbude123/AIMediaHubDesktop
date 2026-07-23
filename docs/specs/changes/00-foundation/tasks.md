# 00-foundation — Tasks

> Contract: component-props.md §1,§5,§6 | interaction-states.md §1 00-foundation 行 | store-contracts.md §1,§4,§5,§6 | design-tokens.md §1.2,§1.3,§8

## A. CSS 令牌扩展

- [x] A.1 `src/index.css` — 新增 8 个状态/表面/交互色令牌（`--color-state-*`, `--color-elevated`, `--color-subtle`, `--color-hover`, `--color-active`, `--color-primary-muted`, `--color-border-subtle`, `--color-overlay`），修正 `--color-accent: #1A2332`、`--color-sidebar-accent: #1A2332`。来源: design-tokens.md §1.2,§1.3,§8
- [x] A.2 `src/index.css` — 新增 `--shadow-*` / `--radius-*` 变量声明（4 阴影 + 5 圆角）。来源: design-tokens.md §5,§6

## B. Store 层

- [x] B.1 `src/shared/stores/layoutStore.ts` — 重命名字段 `sidebarCollapsed→sidebarExpanded`(取反)、`bottomPanelOpen→bottomPanelExpanded`、`rightPanelOpen→rightPanelVisible`、`remove bottomPanelTab/detailPanelTab`。合并 `isMobile+isTablet→breakpoint: 'desktop'|'tablet'|'mobile'`。新增 Action: `activateModule(id)`, `openCommandPalette()`, `setBreakpoint()`, `toggleSidebar()`, `toggleBottomPanel()`, `toggleRightPanel()`。来源: store-contracts.md §1
- [x] B.2 `src/shared/stores/moduleRegistryStore.ts` — 新增字段 `loading: boolean`, `error: Error|null`, `sidebarTabs: Map<string,SidebarTabDef[]>`, 新增 Action `reload()`, `setLoading()`, `setError()`。来源: store-contracts.md §4
- [x] B.3 `src/shared/stores/recentItemsStore.ts` — 全新创建。字段: `items: RecentItem[]`, `isLoading: boolean`, `error: Error|null`。Action: `fetchRecent()`, `addItem(item)`, `clearAll()`。来源: store-contracts.md §6
- [x] B.4 `src/shared/types/recentItem.ts` — 全新创建 `RecentItem` 类型（id/name/path/type/accessedAt）。来源: domain-models.md (store-contracts §6)

## C. Module Registry 常量

- [x] C.1 `src/shared/constants/nav-items.ts` — 新增 HOME_NAV_ITEMS 常量（7 项导航链接：首页/资产管理/AI 服务/任务队列/标签管理/插件管理/模型管理）。来源: prototypes/ui-ux-logic.md §3.1
- [x] C.2 `src/shared/constants/quick-actions.ts` — 新增 QUICK_ACTION_CARDS 常量（4 张快速操作卡片：浏览资产/模型管理/AI 服务/任务队列）。来源: prototypes/design-prompt.md §3 核心组件清单 "快速操作卡片数据源"

## D. 组件拆解 — 00-foundation 组件

### D.1 ActivityBar 系

- [x] D.1.1 `src/components/00-foundation/ActivityBarIcon.tsx` — 新建独立组件。Props: icon/label/moduleId/isActive/onClick。视觉: 40×40px rounded-lg, default text-muted-foreground, hover bg-hover, active 左侧 2px primary 竖条+bg-accent+text-primary。来源: component-props.md §1.4, prototypes/ui-ux-logic.md §1 ActivityBarIcon
- [x] D.1.2 `src/components/layout/ActivityBar.tsx` — MODIFIED: 替换内联图标渲染为 ActivityBarIcon 组件，Props 驱动（modules/activeModuleId/breakpoint/onActivate）。来源: component-props.md §1.3

### D.2 Sidebar 系

- [x] D.2.1 `src/components/00-foundation/NavLink.tsx` — 新建独立组件。Props: icon/label/href/isActive/onClick/badge。视觉: icon w-4 h-4 + label text-sm，default text-sidebar-foreground, hover bg-hover, active bg-sidebar-accent+icon text-primary+label text-foreground。来源: component-props.md §6 (原型要求), prototypes/ui-ux-logic.md §1 NavLink
- [x] D.2.2 `src/components/layout/Sidebar.tsx` — MODIFIED: Props 接口新增 `navItems`、`activeNavId`、`onNavClick`。来源: component-props.md §1.5

### D.3 Welcome 系

- [x] D.3.1 `src/components/00-foundation/WelcomeHeader.tsx` — 新建。Props: version。渲染: h1 "AIGC Media Hub" 2xl bold + 副标题 text-sm muted + VersionBadge。来源: prototypes/design-prompt.md §3, prototypes/ui-ux-logic.md §1 WelcomeHeader
- [x] D.3.2 `src/components/00-foundation/QuickActionCard.tsx` — 新建。Props: icon/title/description/onClick。视觉: p-4 rounded-lg bg-card border border-border, hover border-primary/30+bg-accent, icon text-primary w-5 h-5。来源: component-props.md §6.3, prototypes/ui-ux-logic.md §1 QuickActionCard
- [x] D.3.3 `src/components/00-foundation/RecentItemsList.tsx` — 新建。Props: items/isLoading/onItemClick。items 为空时整块隐藏；isLoading 时 5 行骨架占位。来源: component-props.md §6.4, prototypes/ui-ux-logic.md §1 RecentItems
- [x] D.3.4 `src/components/00-foundation/RecentItem.tsx` — 新建。Props: item/onClick。视觉: flex 行 layout, file-icon w-4 h-4 muted + name text-sm truncate + path text-xs monospace muted + time text-xs。来源: prototypes/design-prompt.md §3 RecentItem, prototypes/ui-ux-logic.md §1 RecentItem
- [x] D.3.5 `src/components/00-foundation/QuickStartTips.tsx` — 新建。渲染: 标题 + 3 条快捷键提示（⌘K 命令面板/拖拽分屏/右键属性）。来源: prototypes/design-prompt.md §3 QuickStartTips, prototypes/ui-ux-logic.md §1 QuickStartTips

### D.4 状态/错误组件

- [x] D.4.1 `src/components/00-foundation/EmptyState.tsx` — 新建（module registry 错误态）。Props: onRetry。渲染: TriangleAlert 48px muted + "暂无可用模块" lg + 描述 text-sm + "重新加载" outline 按钮。来源: prototypes/design-prompt.md §3 EmptyState, prototypes/ui-ux-logic.md §2.6 错误态
- [x] D.4.2 `src/components/00-foundation/ConnectionStatus.tsx` — 新建。Props: status('connected'|'degraded'|'disconnected')。视觉: w-2 h-2 rounded-full 色点 + text-[11px] 文字("就绪"/"降级"/"离线")。来源: component-props.md §5 StatusBarProps.connectionStatus, prototypes/ui-ux-logic.md §1 ConnectionStatus

### D.5 Welcome 容器组装

- [x] D.5.1 `src/components/00-foundation/WelcomeContent.tsx` — 新建。Props: modules/version/recentItems/recentLoading/registryLoading/registryError/onQuickAction/onRecentClick/onRetry。逻辑: registryError → EmptyState；正常 → WelcomeHeader + QuickActionCard grid + RecentItemsList + QuickStartTips。来源: prototypes/ui-ux-logic.md §1 WelcomeContent, §2

## E. 布局级组件 MODIFIED

- [x] E.1 `src/components/layout/TitleBar.tsx` — MODIFIED: Props 调整为 `version` + `onSearchFocus`。新增 CommandPaletteTrigger（bg-muted text-muted-foreground，含搜索图标+KbdBadge "⌘K"）。来源: component-props.md §1.2, prototypes/design-prompt.md §3 TitleBar
- [x] E.2 `src/components/layout/StatusBar.tsx` — MODIFIED: 替换内联连接状态为 ConnectionStatus 组件，Props: connectionStatus/mountPoints/version。来源: component-props.md §5
- [x] E.3 `src/components/layout/DesktopShell.tsx` — MODIFIED: 全部 Store 读取集中在此，Props 注入子组件；内容区无 activeModule 时渲染 WelcomeContent。来源: component-props.md §1.1

## F. 测试

- [x] F.1 `src/components/00-foundation/__tests__/ActivityBarIcon.test.tsx` — 3 态测试(default/hover/active)
- [x] F.2 `src/components/00-foundation/__tests__/NavLink.test.tsx` — 3 态测试(default/hover/active)
- [x] F.3 `src/components/00-foundation/__tests__/QuickActionCard.test.tsx` — 渲染 + onClick + hover 态
- [x] F.4 `src/components/00-foundation/__tests__/RecentItemsList.test.tsx` — 正常列表 + 空列表隐藏 + loading 骨架
- [x] F.5 `src/components/00-foundation/__tests__/WelcomeHeader.test.tsx` — 渲染版本号 + 徽标
- [x] F.6 `src/components/00-foundation/__tests__/EmptyState.test.tsx` — 渲染 TriangleAlert + 重新加载按钮点击
- [x] F.7 `src/components/00-foundation/__tests__/ConnectionStatus.test.tsx` — connected/degraded/disconnected 三态
- [x] F.8 `src/components/00-foundation/__tests__/WelcomeContent.test.tsx` — 正常渲染 + registryError → EmptyState + loading→skeleton
- [x] F.9 `src/shared/stores/__tests__/recentItemsStore.test.ts` — fetchRecent/addItem/clearAll
- [x] F.10 `src/shared/stores/__tests__/layoutStore.test.ts` — 重命名字段兼容 + activateModule + breakpoint 枚举
- [x] F.11 Contract test: 所有 00-foundation 组件 Props 传入合法值不抛异常
