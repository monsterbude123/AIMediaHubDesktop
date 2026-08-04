---
layer: fact
---

# 项目基础建设 — UI/UX 交互逻辑

> **视觉源**: [`aigc-desktop-ui.design/pages/welcome.html`](../../../../../aigc-desktop-ui.design/pages/welcome.html)（标题: 欢迎 — AIGC Media Hub）

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `welcome.html` | 欢迎 — AIGC Media Hub | 启动欢迎页 — AppShell 宿主容器、空状态、最近列表、快捷键提示 |

## 1. 组件树

```
<AppShell>                                    ← h-screen overflow-hidden flex flex-col
├── <TitleBar>                                ← h-11 shrink-0 flex items-center px-4 gap-3 bg-card border-b border-border
│   ├── <LayersIcon />                        ← w-5 h-5 text-primary
│   ├── <AppTitle />                          ← "AIGC Media Hub" text-sm font-semibold text-foreground
│   └── <CommandPaletteTrigger />             ← flex items-center gap-2 px-3 py-1 rounded-md text-xs bg-muted text-muted-foreground
│       ├── <SearchIcon />                    ← w-3.5 h-3.5
│       ├── <span>"搜索..."</span>
│       └── <KbdBadge />                      ← px-1 py-0.5 rounded text-[10px] bg-subtle "⌘K"
│
├── <main>                                    ← flex-1 flex min-h-0
│   ├── <ActivityBar>                         ← w-12 shrink-0 flex flex-col items-center py-3 gap-1 bg-card border-r border-border
│   │   ├── <ActivityBarIcon /> ×7            ← home/folder/bot/list-todo/tags/puzzle, 40×40px rounded-lg
│   │   │   ├── 默认: text-muted-foreground
│   │   │   ├── hover: bg-hover
│   │   │   └── active: 左侧2px primary竖条 + bg-accent + text-primary
│   │   ├── <Spacer />                        ← flex-1
│   │   └── <SettingsIcon />                  ← 底部 settings, 同上交互
│   │
│   ├── <Sidebar>                             ← w-64 shrink-0 flex flex-col bg-sidebar border-r border-border
│   │   ├── <SidebarHeader />                 ← h-10 flex items-center justify-between px-4 border-b border-border-subtle
│   │   │   ├── <span>"导航"</span>           ← text-xs font-medium uppercase tracking-wider text-muted-foreground
│   │   │   └── <ChevronLeftIcon />           ← w-4 h-4 text-muted-foreground, 点击→collapseSidebar()
│   │   └── <SidebarNav />                    ← flex-1 overflow-y-auto py-2 px-2
│   │       └── <NavLink /> ×7                ← 首页/资产管理/AI服务/任务队列/标签管理/插件管理/模型管理
│   │           ├── icon: w-4 h-4             ← 默认: text-sidebar-foreground, active: text-primary
│   │           ├── label: text-sm            ← 默认: text-sidebar-foreground, active: text-foreground
│   │           ├── 默认: px-3 py-2 rounded-md transition-colors
│   │           ├── hover: bg-hover
│   │           └── active: bg-sidebar-accent
│   │
│   └── <WelcomeContent>                      ← flex-1 min-h-0 overflow-y-auto bg-background
│       └── <div>                             ← pt-16 pb-12 px-8 max-w-2xl mx-auto
│           │
│           ├── <WelcomeHeader />             ← flex items-start gap-3 mb-8
│           │   ├── <h1>"AIGC Media Hub"</h1> ← text-2xl font-bold text-foreground
│           │   ├── <p>副标题</p>             ← text-sm text-muted-foreground
│           │   └── <VersionBadge />          ← px-2 py-0.5 rounded-full text-[10px] font-medium, bg-primary-muted text-primary
│           │
│           ├── <QuickActionCards>            ← grid grid-cols-2 gap-3 mb-10
│           │   └── <QuickActionCard /> ×4    ← p-4 rounded-lg cursor-pointer bg-card border border-border
│           │       ├── icon: w-5 h-5 mb-3 text-primary
│           │       ├── title: text-sm font-medium mb-1 text-foreground
│           │       ├── desc: text-xs text-muted-foreground
│           │       └── hover: border-primary/30 + bg-accent, transition-colors duration-200
│           │
│           ├── <RecentItems>                 ← mb-10
│           │   ├── <h2>"最近打开"</h2>       ← text-sm font-medium text-foreground mb-3
│           │   └── <RecentItem /> ×5         ← flex items-center gap-3 py-2 px-2 rounded-md transition-colors
│           │       ├── file-icon: w-4 h-4 shrink-0 text-muted-foreground
│           │       ├── name: text-sm truncate text-foreground
│           │       ├── path: text-xs truncate text-muted-foreground font-mono
│           │       ├── time: text-xs shrink-0 ml-auto whitespace-nowrap text-muted-foreground
│           │       └── hover: bg-hover
│           │
│           └── <QuickStartTips>              ←
│               ├── <h2>"快速开始"</h2>       ← text-sm font-medium text-foreground mb-3
│               └── <Tip /> ×3                ← flex items-center gap-2 text-xs text-muted-foreground
│                   ├── icon: w-3.5 h-3.5 shrink-0 text-primary
│                   └── text: "按⌘K打开命令面板" / "拖拽标签页可分屏" / "右键文件可打开属性面板"
│
└── <StatusBar>                               ← h-7 shrink-0 flex items-center px-4 gap-4 bg-card border-t border-border
    ├── <ConnectionStatus />                  ← flex items-center gap-1.5
    │   ├── dot: w-2 h-2 rounded-full         ← connected: bg-state-success / degraded: bg-state-warning / disconnected: bg-state-error
    │   └── label: text-[11px] text-muted-foreground ← "就绪" / "降级" / "离线"
    ├── <Spacer />                            ← flex-1
    ├── <span>"本地"</span>                   ← text-[11px] text-muted-foreground
    └── <span>"UTF-8"</span>                  ← text-[11px] text-muted-foreground
```

---

## 2. 交互状态表

### 2.1 全局状态

| 状态 | 触发条件 | Welcome 内容区 | ActivityBar | Sidebar | StatusBar |
|------|---------|---------------|-------------|---------|-----------|
| **正常** | 应用启动完成，moduleRegistry 有 ≥1 模块 | 渲染页头 + 快速操作卡片 + 最近打开 + 快速开始 | 全部图标可见，home 高亮 | 展开，首页项 active | 绿点 + "就绪" |
| **加载中** | 应用初始化，`React.Suspense` pending | 居中 spinner (`animate-spin`) | 骨架占位（8 个 40×40 `animate-pulse`） | 骨架占位（7 行 `animate-pulse`） | 绿点 + "就绪"（无数据依赖） |
| **无模块** | `moduleRegistry` 返回空数组或加载失败 | 替换为 EmptyState（TriangleAlert + "暂无可用模块" + "重新加载"按钮） | 全部图标可见，home 高亮（仍可点击） | 展开（固定导航项仍显示） | 状态不变 |
| **连接降级** | `GET /api/v1/health` 超时/失败 | 内容不变（离线缓存模式） | 不变 | 不变 | 黄点 + "降级" |
| **连接断开** | 持续 health check 失败 | 内容不变（离线缓存模式） | 不变 | 不变 | 红点 + "离线" + toast |

### 2.2 组件级状态

| 组件 | 状态 | 视觉行为 |
|------|------|---------|
| `ActivityBarIcon` | 默认 | `text-muted-foreground`, `bg-transparent` |
| | hover | `bg-hover` (rgba(255,255,255,0.04)), `transition-colors duration-150` |
| | active | 左侧 2px primary 竖条 (`absolute left-0 top-2 bottom-2`), `bg-accent`, `text-primary` |
| `ActivityBarIcon` (settings) | 始终底部 | `flex-1` spacer + 1px divider 上方 |
| `NavLink` | 默认 | `text-sidebar-foreground`, `bg-transparent` |
| | hover | `bg-hover`, `transition-colors duration-150` |
| | active | `bg-sidebar-accent`, icon `text-primary`, label `text-foreground` |
| `QuickActionCard` | 默认 | `bg-card`, `border border-border` |
| | hover | `border-primary/30` (rgba(34,197,94,0.3)), `bg-accent`, `transition-colors duration-200` |
| `RecentItem` | 默认 | `bg-transparent` |
| | hover | `bg-hover`, `transition-colors duration-150` |
| `RecentItemsList` | 列表为空 | 整块隐藏（`{items.length > 0 && <RecentItems />}`），不渲染 |
| `EmptyState` | 模块注册表空 | 居中显示：TriangleAlert(48px, muted) + "暂无可用模块"(lg, foreground) + 描述(sm, muted) + outline 按钮 |
| `CommandPaletteTrigger` | 默认 | `bg-muted`, `text-muted-foreground`, `text-xs` |
| | 搜索加载中 | search 图标替换为 `animate-spin` loader |
| `Sidebar` | 折叠 | `w-0 overflow-hidden`，仅 ActivityBar 可见；折叠按钮图标变为 `chevron-right` |
| `Sidebar` | 展开 | `w-64`，折叠按钮图标 `chevron-left` |

### 2.3 边界情况 (Edge Cases)

| 场景 | 处理 |
|------|------|
| 模块注册表有 5 个模块但快速操作卡片只定义 4 张 | 以快速操作卡片映射为准，不在映射中的模块不展示卡片（通过 Sidebar 导航访问） |
| 最近打开列表数据异步返回，初始渲染时为空 | 展示 5 行骨架占位（`animate-pulse bg-muted h-6 rounded`），数据到达后替换 |
| 用户拖拽 Sidebar 宽度 < 200px | 自动折叠为图标模式（w-12），等同点击折叠按钮 |
| 窗口宽度 < 1024px（Tauri 最小宽度） | 走 `md+` 路径（桌面端标准模式），不做响应式降级 |
| 窗口宽度 < 640px（Web 端兜底） | Sidebar 折叠为 48px 仅图标，ActivityBar 移至底部 TabBar |
| 命令面板打开时点击快速操作卡片 | 命令面板先关闭，再执行卡片路由跳转 |
| 模块注册表加载超时（> 10s） | 触发 EmptyState，显示 "重新加载" 按钮 |

---

## 3. 数据流

### 3.1 Store → Props → 组件

```
layoutStore (Zustand)
├── activeModuleId: string           → ActivityBar (判定哪个图标 active)
├── sidebarExpanded: boolean         → Sidebar (展开/折叠)
├── sidebarWidth: number             → Sidebar (宽度 px, clamp [200, 400])
├── breakpoint: 'desktop'|'tablet'|'mobile'  → AppShell (响应式布局切换)
│
appConfigStore (Zustand)
├── version: string                  → WelcomeHeader (版本徽标)
├── connectionStatus: enum           → StatusBar (绿/黄/红点 + 文字)
│
moduleRegistryStore (Zustand)
├── modules: ModuleDef[]             → QuickActionCards (动态生成卡片)
├── loading: boolean                 → WelcomeContent (正常/EmptyState 切换)
├── error: Error | null              → WelcomeContent (EmptyState 渲染)
│
recentItemsStore (Zustand / React Query)
├── items: RecentItem[]              → RecentItems (列表数据)
├── isLoading: boolean               → RecentItems (骨架占位 vs 真实列表)
│
pluginStore (Zustand)
└── plugins: PluginInfo[]            → Sidebar (动态菜单项, 插件菜单分隔线)
```

### 3.2 关键数据映射

| 数据 | 来源 | 去向 | 备注 |
|------|------|------|------|
| 模块图标/标题/描述 | `moduleRegistryStore.modules` | `QuickActionCard` ×4 | 从 module-registry.tsx 的 `ModuleDef` 提取 `icon`, `name`, `description` |
| 最近打开列表 | `recentItemsStore.items` | `RecentItem` ×5 | 暂为 mock，预留 `useQuery` 接入 API |
| 连接状态 | `appConfigStore.connectionStatus` | `StatusBar` | 每 10s poll `GET /api/v1/health` |
| 侧边栏导航项 | `HOME_NAV_ITEMS` 常量 + `pluginStore` | `NavLink` ×7 | 固定 7 项，插件动态追加 |

### 3.3 事件通信

| 方向 | 机制 |
|------|------|
| Store → 组件 | Zustand `useXxxStore(selector)` 精确订阅 |
| 后端 SSE → 前端 | `EventSource` → `EventBus.emit()` → 组件 `addEventListener` |
| 快速操作卡片点击 → 路由导航 | `onClick={() => navigate('/assets')}` 或对应路由 |
| 命令面板 → 路由导航 | `CommandPalette` item 选中 → `navigate()` + 关闭面板 |
| ErrorBoundary 捕获 → 用户 | 崩溃区域显示回退 UI（`bg-card border border-border rounded-lg p-4 m-4 text-sm text-muted-foreground`），含"重试"按钮 |

---

## 4. 键盘快捷键

| 快捷键 | 作用域 | 行为 |
|--------|--------|------|
| `⌘K` / `Ctrl+K` | 全局 | 打开命令面板（`CommandPalette` overlay） |
| `Esc` | 命令面板打开时 | 关闭命令面板 |
| `Enter` | 命令面板选中项时 | 执行选中命令 + 关闭面板 |
| `↑` / `↓` | 命令面板打开时 | 上下移动命令列表高亮项 |
| `⌘1`–`⌘8` | 全局（预留） | 快速切换到对应 ActivityBar 模块（1=首页, 2=资产, …） |

---

## 5. 响应式断点

| 断点 | 宽度 | 模式 | ActivityBar | Sidebar | Welcome 内容 | 快速操作卡片 |
|------|------|------|-------------|---------|-------------|-------------|
| `md+` (Desktop) | ≥ 1024px | 标准 | w-12, 左侧 | w-64, 展开 | max-w-2xl 居中 | 2 列 grid |
| `sm` (Tablet) | 640–1023px | 紧凑 | w-12, 左侧 | w-12, 仅图标, 文字隐藏 | max-w-xl 居中 | 2 列 grid |
| `xs` (Mobile) | < 640px | 全屏栈 | 底部 TabBar | 隐藏(汉堡菜单唤出) | w-full px-4 | 1 列 grid |

> **Tauri 窗口**最小宽度 1024px → 主流程仅走 `md+` 路径。`sm/xs` 路径为 Web 端兜底（参考 `docs/standards/module-integration.md` §7.1）。

### 5.1 紧凑 UI 规范（所有断点强制）

参考 `docs/standards/module-integration.md` §7.2：
- 工具栏按钮：图标 + tooltip 优先，纯文字标签仅 hover/focus 显示
- 卡片内边距 ≤ 12px（QuickActionCard `p-4` = 16px 可放宽至标题区域）
- 字号：12-14px（caption/body），16px+ 仅限标题
- 列表行高 ≤ 40px（RecentItem `py-2` ≈ 36px 总高，符合）
- 所有可点击元素 ≥ 32px（ActivityBarIcon 40px / NavLink ≥ 32px / QuickActionCard ≥ 44px）

### 5.2 无障碍

- 所有图标按钮含 `title` 属性（tooltip 文字）
- 命令面板支持全键盘操作（↑↓←→ Enter Esc）
- `prefers-reduced-motion` 时禁用 `transition-*` 动画
- 焦点环：`focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`
