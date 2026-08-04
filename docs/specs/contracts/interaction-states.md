---
layer: fact
---

# Interaction States Contract — 交互状态表

> Phase 3: UI/UX 重构 | 来源: prototypes/ 全模块交互表 + 边界处理  
> 格式: ADDED / MODIFIED / REMOVED | 变更走 ADDITIVE/BREAKING 流程

---

## 1. 全局 5 态覆盖矩阵

> 7 模块 × 5 状态 = 35 格

| 模块 | 默认 (Default) | 悬停 (Hover) | 激活 (Active) | 空态 (Empty) | 错误 (Error) |
|------|:---:|:---:|:---:|:---:|:---:|
| **00-02-app-shell** | ActivityBar 图标 `text-muted-foreground`、Sidebar `w-64` 展开、RightPanel 可见、BottomPanel `h-36` 展开 | 图标 `bg-hover`、ResizeHandle hover `bg-primary`、Tab hover `text-foreground` | 图标 `text-primary` + 左竖条、Tab `border-t-2 border-primary`、NavLink `bg-sidebar-accent` | Welcome 页面空态：模块注册表空 → TriangleAlert + "暂无可用模块" | 模块加载失败 → Tab 红色 + alert-triangle 图标 |
| **00-01-foundation** | Welcome 内容完整（页头+快速操作卡片+最近打开+快速开始） | QuickActionCard hover: `border-primary/30` + `bg-accent` | NavLink active: `bg-sidebar-accent` | 无最近打开 → 整块隐藏；无模块 → EmptyState | 模块注册表超时(>10s) → EmptyState + "重新加载" 按钮 |
| **00-03-diagnostic** | HealthGrid 6 张卡片 green dot、MetricCard 4 列、ToolButton 可用 | 卡片 hover 浅背景、ToolButton hover 亮色 | 选中卡片 → RightPanel 加载问题详情 | 无诊断问题 → "暂无诊断问题" 居中 | API 503 → "无法加载日志" + 重试按钮 |
| **03-asset** | Gallery 网格 5 列、AssetCard 默认 `bg-card border-border` | 卡片 hover overlay `opacity-100`、列表行 hover `bg-accent` | 卡片选中 `border-primary ring-1`、行选中 `bg-elevated ring-1` | 7 种空态（见 §3）→ 居中图标+文案+CTA | 缩略图失败 → 占位图标；API 超时 → "加载超时" + 重试 |
| **04-model** | ModelGrid 4 列、ModelCard 默认、Sidebar TypeTree 展开 | 卡片 hover overlay + 详情按钮、ImportDropZone DragOver: `border-primary` | 卡片选中 → RightPanel 加载详情、NavLink active | 无模型 → 扫描按钮 + ImportDropZone 居中放大 | 扫描失败 → 跳过文件 + StatGrid.failed +1；下载失败 → 重试 3 次 |
| **05-queue** | TaskList 分组（进行中/排队中/已完成/失败）、TaskCard 按状态渲染 | 卡片 hover 浅背景、StatusBar ViewSwitcher hover | 选中任务 → 绿色左边框 + RightPanel 加载详情 | 无活动任务 → "暂无活动任务" 居中 | SSE 断连 → SseReconnectBanner 黄色滑入 + 3 次自动重连 |
| **03-06-bottom-panel** | BottomTab 5 个（logs/terminal/output/problems/queue）、LogList 虚拟滚动 | Tab hover 亮色、LogRow hover `bg-[#1E2430]/50`、DragHandle hover `bg-[#22C55E]` | Tab active: `border-b-2 border-primary`、LogRow selected: `bg-accent/20 border-l-2 border-accent` | 日志空: "暂无日志记录" 居中；任务空: "暂无活动任务" | SSE 断连 → 4 变体横幅（黄色/蓝色/绿色/红色） |

---

## 2. 关键交互路径（12 条 → Store Action → 视觉变化）

| # | 交互 | 触发 | Store Action | 视觉变化 | 时长 |
|---|------|------|-------------|---------|------|
| 1 | **打开模块** | 点击 ActivityBar 图标 | `layoutStore.activateModule(id)` → `workbenchStore.openTab(tab)` | ActivityBar 图标 active（`text-primary` + 左竖条），TabBar 新增 Tab，Sidebar 切换内容 | 即时 + 模块懒加载 |
| 2 | **关闭 Tab** | 点击 Tab × | `workbenchStore.closeTab(tabId)` | Tab 消失，相邻 Tab 激活；Leaf 无 Tab → 合并/清空 | 即时 |
| 3 | **切换 Tab** | 点击 inactive Tab | `workbenchStore.setActiveTab(leafId, tabId)` | 旧 Tab → inactive，新 Tab → `bg-background border-t-2 border-primary` | 即时 |
| 4 | **切换 Sidebar Tab** | 点击浏览器/筛选器 | 组件本地 state `activeSidebarTab` | active: `text-foreground border-b border-primary` | 即时 |
| 5 | **切换 BottomPanel Tab** | 点击底部 Tab | `panelStore.setActiveBottomTab(tab)` | active: `text-foreground font-medium` | 即时 |
| 6 | **折叠 BottomPanel** | 点击 ▼ 按钮 | `panelStore.toggleBottomPanel()` | `h-36` → `h-9`，chevron 旋转 180° | `duration-200` |
| 7 | **折叠 Sidebar** | 拖拽 ResizeHandle 至边界 | `layoutStore.toggleSidebar()` | `w-64` → `w-0 opacity-0 overflow-hidden` | `duration-200` |
| 8 | **拖拽调整面板** | mousedown ResizeHandle + 拖拽 | `layoutStore.setSidebarWidth(clamped)` / `panelStore.setBottomHeight(clamped)` | 宽度/高度实时跟随鼠标 | 实时 |
| 9 | **选中资产/任务** | 点击 TreeView/Card | `panelStore.selectAsset(asset)` / `queueStore.setSelectedTaskId(id)` | RightPanel 空态 → 属性面板 | 即时 |
| 10 | **Tab 拖拽重排** | Tab mousedown + 拖拽 (TabBar 内) | `workbenchStore.moveTab(...)` | DragGhost 跟随，目标位置高亮 | 实时 |
| 11 | **Tab 拖拽分屏** | Tab mousedown + 拖拽到 CenterArea | `workbenchStore.splitTab(...)` | DropOverlay 9 区热区高亮，drop → 分屏 | 实时 |
| 12 | **右键菜单** | Tab 上右键 | 本地 state `contextMenu: {pos, tab}` | Portal `fixed` 定位，`bg-popover border rounded-md shadow-popover` | 即时 |

---

## 3. 全局键盘快捷键（7 个）

| 快捷键 | 作用域 | 动作 | 对应 Store Action |
|--------|--------|------|------------------|
| `⌘K` / `Ctrl+K` | 全局 | 打开命令面板 | `layoutStore.openCommandPalette()` |
| `⌘1`–`⌘9` | 全局 | 切换到第 N 个 ActivityBar 模块 | `layoutStore.activateModule(modules[N-1].id)` |
| `⌘B` / `Ctrl+B` | 全局 | 切换 Sidebar 显示/隐藏 | `layoutStore.toggleSidebar()` |
| `⌘J` / `Ctrl+J` | 全局 | 切换 BottomPanel 折叠/展开 | `panelStore.toggleBottomPanel()` |
| `⌘W` / `Ctrl+W` | 全局 | 关闭当前 active Tab | `workbenchStore.closeTab(activeTabId)` |
| `⌘⇧T` / `Ctrl+Shift+T` | 全局 | 重新打开最近关闭的 Tab | `workbenchStore.reopenLastTab()` |
| `Escape` | 全局 | 关闭浮层（ContextMenu/DropOverlay/搜索框） | 各组件本地 state |

---

## 4. 模块专用快捷键

### 4.1 资产管理（03-asset）

| 快捷键 | 行为 | 前提 |
|--------|------|------|
| `Ctrl+K` | 聚焦搜索框 | 任何状态 |
| `Ctrl+A` | 全选 (批量模式) | `batchMode = true` |
| `Escape` | 退出批量模式 / 关闭 Lightbox | `batchMode = true` 或 Lightbox 打开 |

### 4.2 诊断（00-03-diagnostic）

| 快捷键 | 行为 |
|--------|------|
| `Ctrl+R` | 运行连接检测 |
| `Ctrl+Shift+E` | 导出诊断报告 |
| `Escape` | 关闭问题详情 |

### 4.3 底部面板（03-06-bottom-panel）

| 快捷键 | 行为 |
|--------|------|
| `Ctrl+Shift+L` | 展开面板 + 切到日志 Tab |
| `Ctrl+Shift+P` | 展开面板 + 切到问题 Tab |
| `↑/↓` | LogList 移动选中行 |
| `Enter` | 复制选中行到剪贴板 |

---

## 5. 响应式断点契约

| 断点 | 宽度 | 模式 | ActivityBar | Sidebar | RightPanel | BottomPanel | 分屏 |
|------|------|------|:---:|:---:|:---:|:---:|:---:|
| **Desktop** (`md+`) | ≥ 1024px | 完整 8 区域 Workbench | w-12 | w-64 | w-96 | h-36 | ✅ |
| **Tablet** (`sm`) | 640–1023px | 紧凑 | w-12 (仅图标) | 折叠(图标模式) | 隐藏 | 显示(可折叠) | ❌ |
| **Mobile** (`xs`) | < 640px | 全屏页面栈 | 底部 TabBar | 隐藏 | 隐藏 | 隐藏 | ❌ |

> **Tauri 窗口最小宽度**: 1024px → 主流程仅走 Desktop 路径。

### 5.1 紧凑 UI 默认约束（所有断点强制）

| 约束 | 值 |
|------|-----|
| 列表行高 | ≤ 40px |
| 卡片内边距 | ≤ 12px |
| 表格行高 | ≤ 36px |
| 工具栏按钮 | 图标 + tooltip 优先 |
| 字号范围 | 11px–14px（正文），16px+ 仅标题 |
| 可点击元素 | ≥ 32px |

---

## 6. 边��状态（25 条）

### 6.1 应用外壳

| 场景 | 行为 |
|------|------|
| Tab 关闭后 Leaf 清空 | 自动合并 Leaf；若唯一 Leaf → `splitRoot = null`，显示空态 |
| 拖拽分屏被拒绝 | SplitPreview 灰色 + `cursor:not-allowed`，dragend 不执行 |
| 模块加载失败 | Tab 标题红色 + alert-triangle 图标 + 错误消息 + 重试/关闭按钮 |
| ResizeHandle 边界 clamp | `Math.max(min, Math.min(max, newSize))` |
| 响应式断点切换 | layoutStore.setBreakpoint() → Tablet: sidebar=48, rightPanel=隐藏; Mobile: 全屏页面栈 |
| SplitRoot 与 DOM 不同步 | `useEffect` 检测 Leaf 数 vs DOM，不一致 → `console.warn` |

### 6.2 资产管理

| 场景 | 行为 |
|------|------|
| 画廊数据超时 | "加载超时" + 重试按钮 |
| 搜索无匹配 | 空态："未找到与'{keyword}'匹配的资产" + "清除搜索" |
| 筛选无结果 | "当前筛选条件下无匹配资产" + "清除筛选" |
| 资产 > 10000 | 虚拟滚动 + 分页 100 条/页 |
| 缩略图失败 | 按类型占位图标 |
| 网络断开 | 连接灯灰 + toast + 写操作 disabled |

### 6.3 诊断/日志

| 场景 | 行为 |
|------|------|
| API 不可达 | 卡片 gray dot + "未知" + toast error |
| SSE 断连 | 黄色 banner + 3 次 backoff 自动重连（1s/2s/4s）→ 失败 → 红色 banner |
| 日志 buffer 满(10000) | shift 最旧，virtuoso 不受影响 |
| 过滤无匹配 | "(无匹配日志)" 占位 |
| 面板高度异常 | localStorage 值 clamp 到 [120, 600] |

---

## 7. 空状态矩阵（7 模块共性）

| # | 场景 | 模块 | 图标 | CTA |
|---|------|------|------|-----|
| 1 | 无资产（首次使用） | 03-asset | `FolderOpen` 64px | "添加挂载点" primary |
| 2 | 有挂载点未扫描 | 03-asset | `ScanSearch` 64px | "扫描" primary |
| 3 | 搜索无结果 | 03-asset | `SearchX` 64px | "清除搜索" link |
| 4 | 无模块注册 | 00-01-foundation | `TriangleAlert` 48px | "重新加载" outline |
| 5 | 无最近打开 | 00-01-foundation | 组件隐藏 | — |
| 6 | 无诊断问题 | 00-03-diagnostic | `FileText` | 无操作 |
| 7 | 无活动任务 | 05-queue | `Clock` | — |
| 8 | 日志为空 | 03-06-bottom-panel | — | "暂无日志记录" |
| 9 | 模型为空（首次） | 04-model | scanner + ImportDropZone | 扫描/拖拽 |
