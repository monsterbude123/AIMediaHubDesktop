# UI/UX 重构 — 验收清单

> 基于 define.md §Closure 6 条标准扩展为 4 维度逐项打勾清单。
> 引用已有文件用路径，不复制内容。

---

## 维度 1: 契约一致性

### 1.1 Store 契约 — vs `docs/specs/contracts/store-contracts.md`

- [ ] 1.1.1 layoutStore: `sidebarExpanded` 存在且语义为展开（非 collapsed）→ §1.1
- [ ] 1.1.2 layoutStore: `bottomPanelExpanded` 存在（非 `bottomPanelOpen`）→ §1.1
- [ ] 1.1.3 layoutStore: `rightPanelVisible` 存在（非 `rightPanelOpen`）→ §1.1
- [ ] 1.1.4 layoutStore: `breakpoint` 枚举 `'desktop'|'tablet'|'mobile'` 存在（非 isMobile/isTablet）→ §1.1
- [ ] 1.1.5 layoutStore: `bottomPanelTab` / `detailPanelTab` 已移除 → §1.1
- [ ] 1.1.6 layoutStore: `activateModule()` / `openCommandPalette()` / `setBreakpoint()` 三个 Action 存在 → §1.1
- [ ] 1.1.7 layoutStore: persist key `amh-layout` → migration 版本递增
- [ ] 1.1.8 workbenchStore: `openTab()` 存在（非 `openModule()`）→ §2
- [ ] 1.1.9 workbenchStore: `splitLeaf()` 存在（非 `splitTab()`）→ §2
- [ ] 1.1.10 workbenchStore: `mergeLeafs()` 存在 → §2
- [ ] 1.1.11 workbenchStore: `reopenLastTab()` + `closedTabHistory` 存在 → §2.1
- [ ] 1.1.12 panelStore: `bottomPanelOpen` / `bottomPanelHeight` 存在 → §3.1
- [ ] 1.1.13 panelStore: `selectedAsset: Asset | null` + `selectAsset()` / `clearSelection()` 存在 → §3.1
- [ ] 1.1.14 panelStore: `isDragging` + `setDragging()` 存在 → §3.1
- [ ] 1.1.15 panelStore: `toggleBottomPanel()` / `setBottomPanelHeight()` 存在 → §3.1
- [ ] 1.1.16 moduleRegistryStore: `sidebarTabs` / `loading` / `error` / `reload()` 存在 → §4.1
- [ ] 1.1.17 recentItemsStore: 文件存在，接口与 §6 一致 → §6
- [ ] 1.1.18 problemsFilterStore: 扩展后接口与 §7.4 一致 → §7.4
- [ ] 1.1.19 Store 通信规则: `activateModule → openTab` 调用链 / layoutStore↔panelStore CustomEvent / Zustand selector 精确订阅 → §8

### 1.2 Component Props 契约 — vs `docs/specs/contracts/component-props.md`

- [ ] 1.2.1 DesktopShell: Props 接口与 §1.1 一致（18 个字段 + 8 个 Callback）→ §1.1
- [ ] 1.2.2 TitleBar: 接受 `version` + `onSearchFocus`，不读 Store → §1.2
- [ ] 1.2.3 ActivityBar: 接受 `modules` + `activeModuleId` + `breakpoint` + `onActivate`，不读 Store → §1.3
- [ ] 1.2.4 ActivityBarIcon: 接受 `icon` + `label` + `moduleId` + `isActive` + `onClick` → §1.4
- [ ] 1.2.5 Sidebar: 接受 `moduleId` + `sidebarTabs` + `width` + `onResize`，不读 Store → §1.5
- [ ] 1.2.6 SidebarTabButton: 接受 `tab: SidebarTabDef` + `isActive` + `onClick` → §1.6
- [ ] 1.2.7 WorkbenchTabBar: 接受 `tabs` + `activeTabId` + `onSelectTab` + `onCloseTab` + `onNewTab` → §2.1
- [ ] 1.2.8 Tab: 接受 `tab: TabWithLeaf` + `isActive` + `onSelect` + `onClose` → §2.2
- [ ] 1.2.9 WorkbenchArea: 接受 `splitRoot` + `allTabs` + `activeLeafId` + `moduleComponents` + 4 callbacks → §2.3
- [ ] 1.2.10 RightPanel: 接受 `asset` + `visible` + `width` + `onClose` + `onResize` → §3
- [ ] 1.2.11 BottomPanel: 接受 `expanded` + `height` + `activeTab` + 3 callbacks → §4
- [ ] 1.2.12 StatusBar: 接受 `connectionStatus` + `mountPoints` + `version` → §5
- [ ] 1.2.13 TreeView: 接受 `nodes` + `activeNodeId` + `onSelectNode` + `onToggleNode` + `onContextMenu` → §6.1
- [ ] 1.2.14 FilterPanel: 接受 `fileTypeFilter` + `favoriteOnly` + `duplicatesOnly` + `dateRange` + 4 setter callbacks → §6.2
- [ ] 1.2.15 QuickActionCard: 接受 `icon` + `title` + `description` + `onClick` → §6.3
- [ ] 1.2.16 RecentItemsList: 接受 `items` + `isLoading` + `onItemClick` → §6.4
- [ ] 1.2.17 数据来源总映射: 组件→Store 映射与 §7 表一致 → §7

### 1.3 CSS 令牌契约 — vs `docs/specs/contracts/design-tokens.md`

- [ ] 1.3.1 `--color-accent` = `#1A2332`（非 `#1A2030`）→ §1.3
- [ ] 1.3.2 `--color-sidebar-accent` = `#1A2332`（非 `#1A2030`）→ §1.3
- [ ] 1.3.3 4 个语义状态色 `--color-state-*` 全部定义 → §1.2
- [ ] 1.3.4 `--color-elevated` + `--color-elevated-foreground` → §1.2
- [ ] 1.3.5 `--color-subtle` + `--color-subtle-foreground` → §1.2
- [ ] 1.3.6 `--color-hover` + `--color-active` → §1.2
- [ ] 1.3.7 `--color-primary-hover` + `--color-primary-muted` → §1.2
- [ ] 1.3.8 `--color-border-subtle` + `--color-border-strong` → §1.2
- [ ] 1.3.9 `--color-overlay` → §1.2
- [ ] 1.3.10 `--shadow-sm/md/lg/popover` 4 个 → §6
- [ ] 1.3.11 `--radius` / `--radius-sm/md/lg/xl` 5 个 → §5
- [ ] 1.3.12 `--font-sans` / `--font-mono` → §3
- [ ] 1.3.13 Tailwind token 映射表 22 个逐一验证（§2）
- [ ] 1.3.14 `@theme {}` 块与 §8 最终清单对齐

---

## 维度 2: 交互状态覆盖（35 格矩阵）

> 来源: `docs/specs/contracts/interaction-states.md` §1

### 2.1 01-app-shell（5 态 × 5 检查点）

- [ ] 2.1.1 Default: ActivityBar 图标 `text-muted-foreground` / Sidebar `w-64` / RightPanel 可见 / BottomPanel `h-36`
- [ ] 2.1.2 Hover: 图标 `bg-hover` / ResizeHandle `bg-primary` / Tab `text-foreground`
- [ ] 2.1.3 Active: 图标 `text-primary` + 左竖条 / Tab `border-t-2 border-primary` / NavLink `bg-sidebar-accent`
- [ ] 2.1.4 Empty: Welcome 页面 → TriangleAlert + "暂无可用模块"
- [ ] 2.1.5 Error: 模块加载失败 → Tab 红色 + alert-triangle 图标

### 2.2 00-foundation（5 态 × 3 检查点）

- [ ] 2.2.1 Default: Welcome 内容完整（页头+快速操作+最近打开+快速开始）
- [ ] 2.2.2 Hover: QuickActionCard `border-primary/30 bg-accent`
- [ ] 2.2.3 Active: NavLink `bg-sidebar-accent`
- [ ] 2.2.4 Empty: 无最近打开 → 整块隐藏；无模块 → EmptyState
- [ ] 2.2.5 Error: 模块注册表超时(>10s) → EmptyState + "重新加载" 按钮

### 2.3 02-diagnostic（5 态 × 4 检查点）

- [ ] 2.3.1 Default: HealthGrid 6 张 green dot / MetricCard 4 列 / ToolButton 可用
- [ ] 2.3.2 Hover: 卡片浅背景 / ToolButton 亮色
- [ ] 2.3.3 Active: 选中卡片 → RightPanel 加载问题详情
- [ ] 2.3.4 Empty: "暂无诊断问题" 居中
- [ ] 2.3.5 Error: API 503 → "无法加载诊断数据" + 重试按钮

### 2.4 03-asset（5 态 × 9 检查点）

- [ ] 2.4.1 Default: Gallery 5 列网格 / AssetCard `bg-card border-border`
- [ ] 2.4.2 Hover: 卡片 overlay `opacity-100` / 列表行 `bg-accent`
- [ ] 2.4.3 Active: 卡片 `border-primary ring-1` / 行 `bg-elevated ring-1`
- [ ] 2.4.4 Empty #1: 无资产 → `FolderOpen` + "暂无可关联资产" + "创建挂载点"
- [ ] 2.4.5 Empty #2: 搜索无匹配 → `SearchX` + "未找到匹配资产" + "清除搜索"
- [ ] 2.4.6 Empty #3: 筛选无结果 → "当前筛选条件下无匹配资产" + "清除筛选"
- [ ] 2.4.7 Error: 缩略图失败 → 占位图标 / API 超时 → "加载超时" + 重试
- [ ] 2.4.8 Empty #4: 有挂载点未扫描 → `ScanSearch` + "扫描"
- [ ] 2.4.9 7 种空态覆盖: 按 interaction-states.md §7 表逐项对应

### 2.5 04-model（5 态 × 5 检查点）

- [ ] 2.5.1 Default: ModelGrid 4 列 / ModelCard 默认 / Sidebar TypeTree 展开
- [ ] 2.5.2 Hover: 卡片 overlay + 详情按钮 / ImportDropZone dragOver `border-primary`
- [ ] 2.5.3 Active: 卡片选中 → RightPanel 加载详情 / NavLink active
- [ ] 2.5.4 Empty: 无模型 → 扫描按钮 + ImportDropZone 居中放大
- [ ] 2.5.5 Error: 扫描失败 → StatGrid.failed +1 / 下载失败 → 重试 3 次

### 2.6 05-queue（5 态 × 3 检查点）

- [ ] 2.6.1 Default: TaskList 分组（进行中/排队中/已完成/失败）
- [ ] 2.6.2 Hover: 卡片浅背景 / StatusBar ViewSwitcher hover
- [ ] 2.6.3 Active: 选中任务 → 绿色左边框 + RightPanel 加载详情
- [ ] 2.6.4 Empty: "暂无活动任务" 居中
- [ ] 2.6.5 Error: SSE 断连 → SseReconnectBanner 黄色滑入 + 3 次自动重连

### 2.7 06-bottom-panel（5 态 × 4 检查点）

- [ ] 2.7.1 Default: BottomTab 5 个 / LogList 虚拟滚动
- [ ] 2.7.2 Hover: Tab 亮色 / LogRow `bg-[#1E2430]/50` / DragHandle `bg-[#22C55E]`
- [ ] 2.7.3 Active: Tab `border-b-2 border-primary` / LogRow `bg-accent/20 border-l-2 border-accent`
- [ ] 2.7.4 Empty: 日志空 → "暂无日志记录" / 任务空 → "暂无活动任务"
- [ ] 2.7.5 Error: SSE 断连 → 4 变体横幅（黄/蓝/绿/红）

### 2.8 关键交互路径（12 条）— vs interaction-states.md §2

- [ ] 2.8.1 打开模块: ActivityBar 点击 → 图标 active + Tab 新增 + Sidebar 切换
- [ ] 2.8.2 关闭 Tab: Tab × → Tab 消失 + 相邻 Tab 激活 / Leaf 合并
- [ ] 2.8.3 切换 Tab: 点击 inactive → 旧 inactive + 新 `bg-background border-t-2 border-primary`
- [ ] 2.8.4 切换 Sidebar Tab: 本地 state → `text-foreground border-b border-primary`
- [ ] 2.8.5 切换 BottomPanel Tab: `panelStore.setActiveBottomTab()` → `text-foreground font-medium`
- [ ] 2.8.6 折叠 BottomPanel: `h-36 → h-9`, chevron 旋转 180°, `duration-200`
- [ ] 2.8.7 折叠 Sidebar: `w-64 → w-0 opacity-0 overflow-hidden`, `duration-200`
- [ ] 2.8.8 拖拽调整面板: ResizeHandle → 实时跟随鼠标 clamp
- [ ] 2.8.9 选中资产/任务: `panelStore.selectAsset()` → RightPanel 空态→属性面板
- [ ] 2.8.10 Tab 拖拽重排: `workbenchStore.moveTab()` → DragGhost 跟随
- [ ] 2.8.11 Tab 拖拽分屏: `workbenchStore.splitTab()` → DropOverlay 9 区热区高亮
- [ ] 2.8.12 右键菜单: Portal `fixed` + `bg-popover border rounded-md shadow-popover`

### 2.9 边界状态（25 条）— vs interaction-states.md §6

- [ ] 2.9.1 app-shell 6 条: Tab 关闭清空 Leaf / 拖拽被拒 / 模块加载失败 / ResizeHandle clamp / 断点切换 / SplitRoot vs DOM 同步
- [ ] 2.9.2 asset 6 条: 超时 / 搜索无匹配 / 筛选无结果 / >10000 虚拟滚动 / 缩略图失败 / 网络断开
- [ ] 2.9.3 diagnostic 5 条: API 不可达 / SSE 断连 / buffer 满 / 过滤无匹配 / 面板高度异常
- [ ] 2.9.4 全局键盘快捷键 7 个逐一验证 vs interaction-states.md §3

---

## 维度 3: 构建质量

### 3.1 构建

- [ ] 3.1.1 `npm run build` 零 error
- [ ] 3.1.2 `npm run build` 零 warning
- [ ] 3.1.3 TypeScript `tsc --noEmit` 零 error（含 strict mode）
- [ ] 3.1.4 Vite dev build HMR 正常（无 white screen）

### 3.2 Lint

- [ ] 3.2.1 `npm run lint` 零 error
- [ ] 3.2.2 `npm run lint` 零 warning
- [ ] 3.2.3 ESLint 规则: 无不安全 any / 无未使用变量 / 无缺失 import

### 3.3 测试

- [ ] 3.3.1 单元测试: 被重构 Store 的全量测试通过（layoutStore / workbenchStore / panelStore / moduleRegistryStore / recentItemsStore）
- [ ] 3.3.2 单元测试: 新增组件（TreeView / FilterPanel / QuickActionCard / RecentItemsList / ActivityBarIcon / SidebarTabButton / Tab）有渲染测试
- [ ] 3.3.3 Props 契约测试: DesktopShell 等 MODIFIED 组件 Props 注入后渲染不报错
- [ ] 3.3.4 覆盖率: `coverage > 80%`（与 define.md Closure #4 隐含一致）
- [ ] 3.3.5 无 skipped 测试 / 无 `.only` / 无 console.error 干扰

### 3.4 运行时

- [ ] 3.4.1 Runtime error 0: 无 Uncaught Error / 无白屏
- [ ] 3.4.2 Console 无红色: React 无 key warning / 无 prop-type warning
- [ ] 3.4.3 SSE 连接: 启动后 log/scan/task SSE 三流均 `open` 状态
- [ ] 3.4.4 persist migration: layoutStore persist 旧 key → 新 key 无损迁移验证

---

## 维度 4: 视觉保真

> 对照 `aigc-desktop-ui.design/` 下 26 个 HTML Design 页面。

### 4.1 布局保真

- [ ] 4.1.1 桌面完整布局: TitleBar(H=32px) + ActivityBar(W=48px) + Sidebar(W=256px) + Workbench + RightPanel(W=384px) + BottomPanel(H=144px) + StatusBar(H=24px)
- [ ] 4.1.2 面板折叠/展开动画: `duration-200` 平滑过渡，无跳变
- [ ] 4.1.3 ResizeHandle: 拖拽响应实时，clamp 生效
- [ ] 4.1.4 响应式 Tablet: Sidebar 折叠 + ActivityBar 图标模式 + RightPanel 隐藏
- [ ] 4.1.5 分屏布局: SplitNode 递归渲染，分屏线可拖拽

### 4.2 色彩保真

- [ ] 4.2.1 背景: `--color-background = #0B0E14`（全局最深）
- [ ] 4.2.2 主色: `--color-primary = #22C55E`（翡翠绿，按钮/选中/聚焦）
- [ ] 4.2.3 侧栏: `--color-sidebar = #0F1218`（比主背景略亮）
- [ ] 4.2.4 hover 背景: `rgba(255,255,255,0.04)`（不可见但可感的微弱发白）
- [ ] 4.2.5 状态色: success=#22C55E / warning=#F59E0B / error=#EF4444 / info=#3B82F6（4 种全部对应正确）

### 4.3 排版保真

- [ ] 4.3.1 正文字号 11px–14px（`text-xs` ~ `text-sm`）
- [ ] 4.3.2 标题字号 16px+（`text-base` ~ `text-2xl`）
- [ ] 4.3.3 元数据字号 10px–11px
- [ ] 4.3.4 代码字号 11px–12px
- [ ] 4.3.5 字体: Inter（sans） + JetBrains Mono（mono）

### 4.4 间距与组件保真

- [ ] 4.4.1 列表行高 ≤ 40px
- [ ] 4.4.2 卡片内边距 ≤ 12px
- [ ] 4.4.3 表格行高 ≤ 36px
- [ ] 4.4.4 图标按钮 28px–36px（≥ 32px 可点击）
- [ ] 4.4.5 Panel clamp: Sidebar [200,400] / BottomPanel [120,600] / RightPanel [200,400]

### 4.5 动效与无障碍

- [ ] 4.5.1 颜色过渡: `duration-150`
- [ ] 4.5.2 面板折叠: `duration-200`
- [ ] 4.5.3 SSE banner: `duration-300` 滑入/淡出
- [ ] 4.5.4 Loading: `animate-spin` spinner / `animate-pulse` skeleton
- [ ] 4.5.5 `prefers-reduced-motion` 禁用 transition-*（无障碍偏好）

---

## 验收门禁

> 以下全 ✅ 方可视为 Phase 全部完成。

- [ ] **Gate 1 — 契约一致性**: 维度 1 全部 ✅（19 Store + 17 Props + 14 CSS = 50 项）
- [ ] **Gate 2 — 交互覆盖**: 维度 2 全部 ✅（网格 35 格 + 12 路径 + 25 边界 = 72 项）
- [ ] **Gate 3 — 构建质量**: 维度 3 全部 ✅（build 0 + lint 0 + test pass + runtime 0）
- [ ] **Gate 4 — 视觉保真**: 维度 4 全部 ✅（26 Design 页面对照无偏差 > 容忍阈值）
- [ ] **Gate 5 — 文档同步**: ARCHITECTURE.md / modules/* / DOCSMAP.md 已更新
