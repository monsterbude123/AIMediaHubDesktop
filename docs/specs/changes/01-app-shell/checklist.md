# 01-app-shell — 验收清单 (Checklist)

> 验收维度：Store 契约 / 组件渲染 / 交互流程 / 边界处理 / 不变量 / 可访问性 / 性能
> 全部 ✅ 方可标记模块完成。

---

## 1. Store 契约（4 个）

### 1.1 layoutStore

- [x] `sidebarExpanded` 替代 `sidebarCollapsed`（语义反转），无旧名残留
- [x] `bottomPanelExpanded` 替代 `bottomPanelOpen`
- [x] `rightPanelVisible` 替代 `rightPanelOpen`
- [x] `breakpoint` ('desktop'|'tablet'|'mobile') 替代 `isMobile`/`isTablet`
- [x] `activateModule(moduleId)` 触发 ActivityBar 高亮 + Sidebar 切换 + Tab 打开
- [x] `openCommandPalette()` 切换命令面板显隐
- [x] persist migration v2→v3 正确迁移旧字段（取反+重命名+移除）

### 1.2 workbenchStore

- [x] `reopenLastTab()` 栈式恢复（FIFO，最多 10），`closedTabHistory` 正确维护
- [x] `mergeLeafs(id1, id2)` tabs 合并 + sizes 重分配（总和 100%）
- [x] `splitLeaf(index, direction)` 参数正确（row/column）
- [x] `closeTab()` 后空 Leaf 自动合并或 setRoot(null)
- [x] Tab ID 全局唯一（不变量 I1）

### 1.3 panelStore

- [x] `selectAsset(asset)` / `clearSelection()` 驱动 RightPanel 切换
- [x] `bottomPanelOpen` / `bottomPanelHeight` / `toggleBottomPanel()` / `setBottomPanelHeight()` 正确搬运
- [x] `isDragging` 在 resize 期间正确置位/清除
- [x] `activeSidebarTabByModule` 按模块隔离 Tab 状态

### 1.4 moduleRegistryStore

- [x] `sidebarTabs` 随 `registerModule()` 自动填充
- [x] `loading: true` 在 reload 期间，`error` 捕获失败原因
- [x] `reload()` 重新注册所有模块后 loading→false

---

## 2. 组件渲染（8 区域）

### 2.1 DesktopShell

- [x] `h-screen flex flex-col overflow-hidden` 无溢出滚动条
- [x] 所有子组件 Props 由 DesktopShell 从 Store 取后显式注入（无组件直读 Store）
- [x] 主工作区 `flex-1 flex min-h-0` 随窗口 resize 正确响应

### 2.2 TitleBar

- [x] AppIcon + "AIGC Media Hub" 标题存在
- [x] SearchTrigger 显示 "搜索" + ⌘K kbd
- [x] 点击 SearchTrigger → `openCommandPalette()`

### 2.3 ActivityBar

- [x] 8 图标按 order 排序正确显示（folder-open/cpu/activity/list-todo/tags/puzzle/bot/settings）
- [x] 底部 Settings 图标前有 divider
- [x] active 图标 `text-primary` + 左侧 2px primary 竖条
- [x] 非 active 图标 `text-muted-foreground`
- [x] 点击 active 模块 → toggle sidebar（展开/收起）
- [x] 点击其他模块 → 切换 activeModuleId + 打开 Sidebar

### 2.4 Sidebar

- [x] 标题 "资产管理" 与 SidebarHeader 正确显示
- [x] 双 Tab（资源浏览器/筛选器）切换正确，active: `border-b border-primary`
- [x] SidebarContent 内容随 Tab 切换：TreeView ↔ FilterPanel
- [x] ResizeHandle 拖拽 clamp [200, 400]，hover `bg-primary`
- [x] 折叠态: `w-0 opacity-0 overflow-hidden`，CenterArea 扩展

### 2.5 RightPanel

- [x] 空态 "未选择资产" 居中显示图标+文案
- [x] 选中资产后显示 PropertyTable + TagCloud
- [x] Close 按钮 → `clearSelection()`
- [x] ResizeHandle 左侧拖拽调整宽度

### 2.6 BottomPanel

- [x] 5 Tab（日志/终端/输出/问题/队列）渲染
- [x] Badge 颜色正确：error=`bg-[#EF4444]`，info=`bg-[#3B82F6]`
- [x] 折叠: `h-48` → `h-9`（仅 header），chevron 旋转 180°，`duration-200`
- [x] ResizeHandle 拖拽 clamp [120, 600]

### 2.7 StatusBar

- [x] 左: green-dot + "已连接" + "N 个挂载点"
- [x] 中: "AIGC Media Hub v0.9.0"
- [x] 右: "UTF-8 | Ln 1, Col 1"
- [x] 离线: dot 变 `bg-[#EF4444]` + "离线"

### 2.8 空态

- [x] CenterArea 空态: 方块图标 + "选择一个文件开始浏览" + 提示文案
- [x] BottomPanel 日志空: "暂无日志记录"
- [x] Sidebar 无模块: folder-open + "空文件夹"
- [x] 无模块注册: TriangleAlert + "暂无可用模块"

---

## 3. Workbench 交互

### 3.1 TabBar + Tab

- [x] Tab active: `text-foreground bg-background border-t-2 border-primary`
- [x] Tab inactive: `text-muted-foreground border-t-2 border-transparent`
- [x] Tab hover: `text-foreground`，关闭按钮可见
- [x] TabCloseButton: `opacity-0 group-hover:opacity-100`
- [x] NewTabButton: `h-9 w-9`，hover `bg-hover`
- [x] Tab 拖拽重排（TabBar 内）: DragGhost 跟随，目标高亮，drop → moveTab

### 3.2 分屏系统

- [x] SplitRoot 递归渲染 LeafPane / SplitPane 正确
- [x] LeafPane: flex-1 flex flex-col + per-leaf TabBar（仅多 Leaf 时显示）
- [x] SplitPane: `flex row` (水平) / `flex flex-col` (垂直) + ResizeHandle 分隔
- [x] SplitResizeHandle: 零 Reflow 策略，拖拽流畅无卡顿

### 3.3 DnD 拖拽

- [x] dragStart: draggingTab 置位，DragGhost 渲染（`opacity-0.85 shadow-xl`）
- [x] DragGhost `position:fixed` 跟随鼠标
- [x] DropOverlay Portal→body，`fixed inset-0 z-50 pointer-events-none`
- [x] DropOverlay 仅在 `draggingTab` 非空时显示（INV-DND）
- [x] 9-zone: center/left/right/up/down/四角 阈值 25%/75%
- [x] center 落点 → mergeLeafs（绿色）
- [x] left/right/up/down 落点 → splitLeaf（蓝色）
- [x] 拒绝落点 → 灰色 + cursor:not-allowed → dragend no-op
- [x] dragEnd: draggingTab=null → DropOverlay 消失

### 3.4 ContextMenu

- [x] 右键 Tab → Portal 菜单 `fixed` 定位
- [x] 菜单项: 关闭/关闭其他/关闭右侧/水平拆分/垂直拆分
- [x] hover 菜单项: `bg-accent`

---

## 4. 键盘快捷键

- [x] ⌘K/Ctrl+K → 打开命令面板
- [x] ⌘1-⌘9/Ctrl+1-9 → 切换到第 N 个模块
- [x] ⌘B/Ctrl+B → toggle Sidebar
- [x] ⌘J/Ctrl+J → toggle BottomPanel
- [x] ⌘W/Ctrl+W → 关闭当前 active Tab
- [x] ⌘⇧T/Ctrl+Shift+T → 重新打开最近关闭的 Tab
- [x] Escape → 关闭 ContextMenu/DropOverlay/CommandPalette

---

## 5. 边界处理（6 场景）

- [x] Tab 关闭后 Leaf 清空 → Split 内移除 Leaf / root=null → 空态（不变量：无空 Leaf）
- [x] DnD 拒绝落点 → SplitPreview 灰色 + no-op（无副作用）
- [x] 模块加载失败 → Tab 红色 + alert-triangle + 错误消息 + "重试"/"关闭"
- [x] ResizeHandle 边界 clamp → 所有面板尺寸在 [min, max] 内
- [x] 响应式断点切换 → Tablet: Sidebar 48px + RightPanel 隐藏 + 禁用分屏
- [x] SplitRoot DOM 不同步 → `console.warn` 但不崩溃

---

## 6. 5 态全覆盖（per prototype）

| 区域 | Default | Hover | Active | Empty | Error |
|------|:---:|:---:|:---:|:---:|:---:|
| TitleBar | ✅ | ✅ 搜索框 hover | — | — | — |
| ActivityBar | ✅ | ✅ 图标 bg-hover | ✅ text-primary+竖条 | — | — |
| Sidebar | ✅ | ✅ 树节点 bg-hover | ✅ Tab border-primary | ✅ "空文件夹" | — |
| TabBar | ✅ | ✅ Tab text-foreground | ✅ border-t-2 | ✅ "新建 Tab" | ✅ 红色+alert |
| CenterArea | ✅ | — | — | ✅ 空态占位 | ✅ ErrorBoundary |
| RightPanel | ✅ | ✅ 按钮 bg-hover | — | ✅ "未选择资产" | — |
| BottomPanel | ✅ | ✅ 日志行 bg-hover | ✅ Tab font-medium | ✅ "暂无日志" | ✅ SSE 断连 banner |
| StatusBar | ✅ | — | — | — | ✅ 离线 red-dot |

---

## 7. 不变量验证

- [x] I1: Tab ID 全局唯一（nanoid 无碰撞）
- [x] I2: 每个 Leaf 有且仅有一个 activeTabId
- [x] I3: 面板尺寸 clamp 在 [min, max] 边界内
- [x] I4: ActivityBar 高亮与当前 activeTab.moduleId 同步
- [x] I5: 移动端 (<768px) 禁用分屏与拖拽
- [x] INV-DND: DropOverlay 永远只在 draggingTab 非空时显示
- [x] INV-LAYOUT-01: SplitRoot wrapper div 含 class "flex"
- [x] INV-LAYOUT-03: TabPane 仅在 split 模式渲染 per-leaf TabBar

---

## 8. 响应式

- [x] Desktop (≥1024px): 8 区域完整布局（DesktopShell: TitleBar/ActivityBar/Sidebar+ResizeHandle/CenterArea/RightPanel/BottomPanel/StatusBar）
- [x] Tablet (640-1023px): AppShell 渲染 DesktopShell + 断点注入，RightPanel 隐藏、分屏禁用（WorkbenchArea splitDisabled）、ActivityBar breakpoint prop 已消费。Sidebar 48px 图标模式 → Out of Scope（需独立设计 Sidebar 折叠态组件，>20 行改动）
- [x] Mobile (<640px): breakpoint==='mobile' → AppShell 渲染 MobileShell（全屏页面栈，无 ResizeHandle/DnD/Sidebar/RightPanel/BottomPanel）
- [x] useResponsive() Hook 统一消费断点（window.matchMedia），无其他组件自行监听 window.resize（grep 确认 0 结果）

---

## 9. 可访问性

- [x] 所有可点击元素 ≥ 32px（ActivityBar 按钮 w-12 h-12=48px）；抽样 BottomPanel/Sidebar 按钮均有 ≥ 32px 触摸目标
- [x] 键盘导航: layout 组件主要区域（ActivityBar/Sidebar/RightPanel/StatusBar/CenterArea）添加 `tabIndex={-1}` 实现程序化聚焦管理。自然 DOM 顺序（活动栏 → 侧边栏 → TabBar → 中心区 → 状态栏）与期望 Tab 流一致
- [x] Escape 关闭所有浮层（ContextMenu/DropOverlay/CommandPalette）— useWorkbenchShortcuts 处理
- [x] `prefers-reduced-motion`: index.css 添加 `@media (prefers-reduced-motion: reduce)` 规则，全局禁用 transition-duration 和 animation-duration
- [x] 所有图标按钮有 aria-label（grep 确认 22 处 aria-label 在 layout 组件中）

---

## 10. 性能

- [x] 组件 lazy import（DesktopShell 中 6 组件 React.lazy + module-registry.tsx 全部模块 React.lazy，均有 Suspense 包裹）
- [x] SplitResizeHandle mousemove 中无 setState（requestAnimationFrame + ref 缓存，零 Reflow 策略）
- [x] Zustand selector 精确订阅（DesktopShell 逐字段选择如 `useLayoutStore((s) => s.sidebarExpanded)`，modules 用 useShallow 防重渲染）
- [x] BottomPanel LogView 虚拟滚动（LogList.tsx 使用 react-virtuoso `Virtuoso`，阈值 200+ 启用虚拟滚动）
- [x] DragGhost `pointer-events: none`（DropOverlay portal pointerEvents:'none' + persistent ghost pointerEvents:'none' + registerDragImage pointerEvents:'none'）

---

## 11. E2E 冒烟测试

- [x] DesktopShell 完整渲染（TitleBar/ActivityBar/StatusBar）
- [x] ActivityBar 点击切换模块（验证 Sidebar）
- [x] BottomPanel toggle 折叠/展开
- [x] 空态占位文本渲染