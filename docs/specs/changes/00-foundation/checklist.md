# 00-foundation — 验收清单

> 来源: spec.md + contracts/ + prototypes/ui-ux-logic.md §2 交互状态表

## 1. 组件存在性 (11 个)

- [ ] 1.1 `ActivityBarIcon` — `src/components/00-foundation/ActivityBarIcon.tsx` 存在且非空
- [ ] 1.2 `NavLink` — `src/components/00-foundation/NavLink.tsx` 存在且非空
- [ ] 1.3 `WelcomeHeader` — `src/components/00-foundation/WelcomeHeader.tsx` 存在且非空
- [ ] 1.4 `QuickActionCard` — `src/components/00-foundation/QuickActionCard.tsx` 存在且非空
- [ ] 1.5 `RecentItemsList` — `src/components/00-foundation/RecentItemsList.tsx` 存在且非空
- [ ] 1.6 `RecentItem` — `src/components/00-foundation/RecentItem.tsx` 存在且非空
- [ ] 1.7 `QuickStartTips` — `src/components/00-foundation/QuickStartTips.tsx` 存在且非空
- [ ] 1.8 `EmptyState` — `src/components/00-foundation/EmptyState.tsx` 存在且非空
- [ ] 1.9 `ConnectionStatus` — `src/components/00-foundation/ConnectionStatus.tsx` 存在且非空
- [ ] 1.10 `WelcomeContent` — `src/components/00-foundation/WelcomeContent.tsx` 存在且非空
- [ ] 1.11 `recentItemsStore` — `src/shared/stores/recentItemsStore.ts` 存在且非空

## 2. Props Contract 校验

- [ ] 2.1 `ActivityBarIcon` Props = component-props.md §1.4 签名（icon/label/moduleId/isActive/onClick）
- [ ] 2.2 `QuickActionCard` Props = component-props.md §6.3 签名（icon/title/description/onClick）
- [ ] 2.3 `RecentItemsList` Props = component-props.md §6.4 签名（items/isLoading/onItemClick）
- [ ] 2.4 `ActivityBar` Props = component-props.md §1.3 签名（modules/activeModuleId/breakpoint/onActivate）
- [ ] 2.5 `Sidebar` Props = component-props.md §1.5 签名（moduleId/sidebarTabs/width/onResize）
- [ ] 2.6 `TitleBar` Props = component-props.md §1.2 签名（version/onSearchFocus）
- [ ] 2.7 `StatusBar` Props = component-props.md §5 签名（connectionStatus/mountPoints/version）
- [ ] 2.8 `DesktopShell` Props = component-props.md §1.1 完整签名（18 字段 + 8 callbacks）
- [ ] 2.9 所有组件均为纯展示 → 组件文件内无 `use(layoutStore)` / `use(moduleRegistryStore)` 等直接 Store 引用

## 3. 5 态覆盖 — interaction-states.md §1 00-foundation 行

- [ ] 3.1 **默认态**: Welcome 内容完整（页头 + 4 卡片 + 最近打开列表 + 快速开始），ActivityBar home 高亮
- [ ] 3.2 **悬停态**: ActivityBarIcon/NavLink hover bg-hover、QuickActionCard hover border-primary/30+bg-accent、RecentItem hover bg-hover
- [ ] 3.3 **激活态**: NavLink active bg-sidebar-accent+icon text-primary、ActivityBarIcon active 左 2px primary 竖条
- [ ] 3.4 **空态**: 无最近打开 → RecentItemsList 整块隐藏；无模块 → EmptyState 渲染
- [ ] 3.5 **错误态**: 模块注册表超时(>10s) → EmptyState + "重新加载"按钮；reload() 可调用且视觉变化

## 4. 连接状态 — StatusBar 三态

- [ ] 4.1 `connected` → 绿点(bg-state-success) + "就绪"
- [ ] 4.2 `degraded` → 黄点(bg-state-warning) + "降级"
- [ ] 4.3 `disconnected` → 红点(bg-state-error) + "离线" + toast 通知

## 5. Store 层

- [ ] 5.1 `layoutStore.sidebarExpanded` 存在（原 `sidebarCollapsed` 语义取反）
- [ ] 5.2 `layoutStore.bottomPanelExpanded` 存在（原 `bottomPanelOpen`）
- [ ] 5.3 `layoutStore.rightPanelVisible` 存在（原 `rightPanelOpen`）
- [ ] 5.4 `layoutStore.breakpoint` 枚举存在（`'desktop'|'tablet'|'mobile'`，原 isMobile/isTablet 移除）
- [ ] 5.5 `layoutStore.activateModule(id)` 存在且可调用
- [ ] 5.6 `layoutStore.openCommandPalette()` 存在且可调用
- [ ] 5.7 `moduleRegistryStore.loading` / `moduleRegistryStore.error` 字段存在
- [ ] 5.8 `moduleRegistryStore.reload()` Action 存在
- [ ] 5.9 `recentItemsStore` 完整创建（items/isLoading/error + fetchRecent/addItem/clearAll）

## 6. CSS 令牌 — design-tokens.md §1.2,§1.3,§8

- [ ] 6.1 `--color-state-success` / `--color-state-warning` / `--color-state-error` / `--color-state-info` 4 个新增
- [ ] 6.2 `--color-elevated` / `--color-elevated-foreground` 新增
- [ ] 6.3 `--color-subtle` / `--color-subtle-foreground` 新增
- [ ] 6.4 `--color-hover: rgba(255,255,255,0.04)` 新增
- [ ] 6.5 `--color-accent: #1A2332` 修正（原 #1A2030）
- [ ] 6.6 `--color-sidebar-accent: #1A2332` 修正（原 #1A2030）
- [ ] 6.7 `--color-primary-muted: rgba(34,197,94,0.15)` 新增
- [ ] 6.8 `--color-overlay: rgba(0,0,0,0.6)` 新增
- [ ] 6.9 `--shadow-sm/md/lg/popover` 4 阴影 + `--radius-sm/md/lg/xl` 4 圆角 新增

## 7. 模块注册表常量

- [ ] 7.1 `HOME_NAV_ITEMS` 7 项完整（首页/资产管理/AI 服务/任务队列/标签管理/插件管理/模型管理）
- [ ] 7.2 `QUICK_ACTION_CARDS` 4 项完整（浏览资产/模型管理/AI 服务/任务队列），每项含 icon/title/description

## 8. 键盘快捷键

- [ ] 8.1 `⌘K` / `Ctrl+K` → 触发 `openCommandPalette()`（TitleBar 搜索按钮可点击）
- [ ] 8.2 `⌘B` / `Ctrl+B` → 触发 `toggleSidebar()`
- [ ] 8.3 `⌘1`–`⌘8` → 触发 `activateModule(modules[N-1].id)`

## 9. Tauri 端可运行

- [ ] 9.1 `cargo tauri dev` 启动无报错
- [ ] 9.2 Welcome 页完整渲染（4 张快速操作卡片 + 最近打开区域 + 快速开始提示）
- [ ] 9.3 ActivityBar 图标点击可切换模块（至少 home/asset 互切正常）

## 10. 测试

- [ ] 10.1 `npm run test` 全部通过，无 skip/fail
- [ ] 10.2 tasks.md §F 中 11 个测试文件全部存在
