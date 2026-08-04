---
layer: fact
---

# 项目基础建设 — 设计提示词

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `welcome.html` | 欢迎 — AIGC Media Hub | 启动欢迎页 — AppShell 宿主容器、空状态、最近列表、快捷键提示 |

---

## 1. 页面描述

AIGC Media Hub 启动欢迎页（Welcome View）。采用 IDE 风格的 AppShell 布局（TitleBar + ActivityBar + Sidebar + 内容区 + StatusBar），在无激活模块内容时展示快速操作入口、最近打开列表和快捷键提示。当 `moduleRegistry` 为空时回退到错误态。属于项目基础建设范畴，是所有子模块的宿主容器。

---

## 2. 布局骨架

```
┌──────────────────────────────────────────────────────┐
│ TitleBar   h-11 (44px)    Layers图标 + "AIGC Media   │
│                            Hub" + 搜索框(含⌘K徽标)    │
├──────┬───────┬───────────────────────────────────────┤
│      │       │                                       │
│ ActB │ Side- │       Welcome 内容区                   │
│ w-12 │ bar   │       flex-1, max-w-2xl mx-auto       │
│      │ w-64  │       overflow-y-auto                 │
│ 8图标 │ 导航   │                                       │
│ (首页  │ 链接   │  ┌ 页头: 产品名(2xl bold)           │
│  高亮) │ 列表   │  │      + 副标题(muted) + v0.9.0徽标│
│      │       │  │                                     │
│      │       │  ├ 快速操作: 2×2 grid                  │
│      │       │  │ 每卡片: Lucide绿色图标+标题+描述     │
│      │       │  │                                     │
│      │       │  ├ 最近打开: 5行列表                   │
│      │       │  │ 每行: file图标+文件名+路径+时间     │
│      │       │  │                                     │
│      │       │  └ 快速开始: 3条快捷键提示              │
│      │       │                                       │
├──────┴───────┴───────────────────────────────────────┤
│ StatusBar  h-7 (28px)    绿点+"就绪" | "本地" "UTF-8"│
└──────────────────────────────────────────────────────┘
```

### 区域明细表

| 区域 | Tailwind 类 | 尺寸 | 背景色 | 边框 |
|------|------------|------|--------|------|
| TitleBar | `h-11 shrink-0 flex items-center px-4 gap-3` | 44px | `bg-card` | `border-b border-border` |
| ActivityBar | `w-12 shrink-0 flex flex-col items-center py-3 gap-1` | 48px | `bg-card` | `border-r border-border` |
| Sidebar | `w-64 shrink-0 flex flex-col` | 260px | `bg-sidebar` | `border-r border-border` |
| Welcome 内容区 | `flex-1 min-h-0 overflow-y-auto` | 弹性 | `bg-background` | 无 |
| Welcome 内容容器 | `pt-16 pb-12 px-8 max-w-2xl mx-auto` | max 672px 居中 | — | — |
| StatusBar | `h-7 shrink-0 flex items-center px-4 gap-4` | 28px | `bg-card` | `border-t border-border` |

> 无 BottomPanel。密集模式（dense）：所有间距基于 8px 网格（4/8/12/16/24/32/48）。

---

## 3. 核心组件清单

| 组件名 | 职责 | 变体 | 视觉关键点 |
|-------|------|------|-----------|
| `AppShell` | 全局布局容器 | 默认 | `h-screen overflow-hidden flex flex-col` |
| `TitleBar` | 应用标题 + 搜索入口 | 默认 | layers 图标(primary) + "AIGC Media Hub"(text-sm font-semibold) + 搜索按钮(含 ⌘K badge) |
| `ActivityBar` | 模块切换图标栏 | 默认 / active | 8 个图标按钮（home/folder/bot/list-todo/tags/puzzle/settings），home 高亮 |
| `ActivityBarIcon` | 单个模块图标按钮 | 默认 / hover / active | 40×40px，`rounded-lg`。active: 左侧 2px primary 竖条 + accent 背景 + primary 色 |
| `Sidebar` | 左侧导航抽屉 | 展开 / 折叠 | 顶部"导航"标题 + chevron-left 折叠按钮 + 7 项导航链接 |
| `NavLink` | 侧边栏导航项 | 默认 / hover / active | icon(w-4 h-4) + label(text-sm) + active: sidebar-accent 背景 + primary 色图标 |
| `WelcomeHeader` | 欢迎页页头 | 默认 | 产品名(2xl bold) + 副标题(text-sm muted) + v0.9.0 徽标(primary-muted 底色, primary 前景) |
| `QuickActionCard` | 快速操作卡片 | 默认 / hover | 2×2 grid。每张: p-4, Lucide 绿色图标(w-5 h-5) + 标题(text-sm font-medium) + 描述(text-xs muted) |
| `RecentItemsList` | 最近打开列表 | 默认 / empty(隐藏) | 标题(text-sm font-medium) + 5 行列表 |
| `RecentItem` | 单个最近打开项 | 默认 / hover | 文件类型图标(w-4, muted) + 文件名(text-sm) + 路径(text-xs monospace muted) + 时间(text-xs) |
| `QuickStartTips` | 快速开始提示 | 默认 | 标题(text-sm font-medium) + 3 条提示(text-xs muted, primary 色图标 w-3.5) |
| `StatusBar` | 底部状态栏 | connected / degraded / disconnected | 绿点/黄点/红点 + 状态文字(text-[11px] muted) + "本地" + "UTF-8" |
| `EmptyState` | 无模块注册错误态 | 仅错误时渲染 | TriangleAlert 48px + "暂无可用模块" + 描述 + "重新加载"按钮 |

### 快速操作卡片数据源

卡片数据来自 `module-registry.tsx`（参考 `docs/standards/module-integration.md` §2 ModuleDef 注册规范），每张卡片对应一个已注册模块：

| 卡片 | icon | 标题 | 描述 |
|------|------|------|------|
| 浏览资产 | `folder-open` | 浏览资产 | 浏览和管理本地媒资文件 |
| 模型管理 | `cpu` | 模型管理 | 管理 AI 模型和配置文件 |
| AI 服务 | `bot` | AI 服务 | 配置 AI 服务网关和 Provider |
| 任务队列 | `list-todo` | 任务队列 | 查看 AIGC 任务执行状态 |

---

## 4. 颜色和排版规范

### 4.1 设计令牌（全局 CSS 变量）

| 令牌 | 值 | 用途 |
|------|-----|------|
| `--aigc-primary` | `#22C55E` | 品牌主色、图标、激活指示器 |
| `--aigc-background` | `#0B0E14` | 主背景 |
| `--aigc-card` | `#11151C` | TitleBar / ActivityBar / 卡片 / StatusBar 背景 |
| `--aigc-elevated` | `#191E28` | 浮层（Popover, Dialog） |
| `--aigc-foreground` | `#E2E8F0` | 前景文字 |
| `--aigc-muted-foreground` | `#7C8495` | 弱化文字 |
| `--aigc-subtle-foreground` | `#A0A8B8` | 次级文字 |
| `--aigc-border` | `#1E2430` | 边框 |
| `--aigc-border-subtle` | `#161B24` | 细分隔线 |
| `--aigc-sidebar` | `#0F1218` | 侧边栏背景 |
| `--aigc-sidebar-accent` | `#1A2030` | 侧边栏激活项背景 |
| `--aigc-accent` | `#1A2030` | 交互 hover/active 背景 |
| `--aigc-muted` | `#161B24` | 输入框/弱化区背景 |
| `--aigc-hover` | `rgba(255,255,255,0.04)` | 列表项 hover |
| `--aigc-primary-muted` | `rgba(34,197,94,0.15)` | 版本徽标背景 |
| `--aigc-state-success` | `#22C55E` | 连接正常 |
| `--aigc-state-warning` | `#F59E0B` | 连接降级 |
| `--aigc-state-error` | `#EF4444` | 连接断开 |
| `--aigc-state-info` | `#3B82F6` | 未读 blue-dot |

### 4.2 排版

| 属性 | 值 |
|------|-----|
| 正文字体 | Inter, -apple-system, sans-serif |
| 等宽字体 | JetBrains Mono, Fira Code, monospace |
| 圆角 | sm=4px / md=6px / lg=8px / xl=12px |
| 字号基线 | TitleBar 14px / Sidebar 14px / 大标题 24px(2xl) / StatusBar 11px |
| 阴影 | 仅浮动层适用：`shadow-sm`/`shadow-md`/`shadow-lg`/`shadow-popover` |

---

## 5. 关键交互状态

### 5.1 默认态 (Normal)
- AppShell 完整渲染，Sidebar 展开，ActivityBar 所有图标可见
- 首页导航项 active（sidebar-accent 背景 + primary 色 home 图标）
- WelcomeContent 显示页头 + 快速操作卡片(2×2) + 最近打开(5 行) + 快速开始(3 条)
- StatusBar 绿点 + "就绪"

### 5.2 悬停态 (Hover)
| 元素 | 行为 | 过渡 |
|------|------|------|
| ActivityBar 图标 | `background: var(--aigc-hover)` | `transition-colors duration-150` |
| Sidebar 导航项(非 active) | `background: var(--aigc-hover)` | `transition-colors duration-150` |
| 快速操作卡片 | `border-color: rgba(34,197,94,0.3)` + `background: var(--aigc-accent)` | `transition-colors duration-200` |
| 最近打开列表项 | `background: var(--aigc-hover)` | `transition-colors duration-150` |

### 5.3 激活态 (Active)
| 元素 | 行为 |
|------|------|
| ActivityBar 当前模块图标 | 左侧 2px primary 竖条 + accent 背景 + primary 色 |
| Sidebar 当前导航项 | sidebar-accent 背景 + primary 色图标 + foreground 色文字 |
| 版本徽标 v0.9.0 | primary-muted 底色 + primary 前景 |

### 5.4 加载态 (Loading)
- 应用启动阶段：居中旋转 spinner（lucide `loader` 图标 + `animate-spin`），包裹在 `React.Suspense` fallback
- 侧边栏插件菜单加载中：骨架占位（`animate-pulse bg-muted h-5 rounded`）
- 最近打开数据加载中：列表区域显示 5 行骨架占位

### 5.5 空态 (Empty)
- **无最近打开记录**：最近打开整块区域隐藏（不渲染），而非显示"无记录"
- **Sidebar 导航项无未读**：blue-dot 隐藏
- **搜索输入无内容**：显示 placeholder "搜索..." + ⌘K badge

### 5.6 错误态 (Error — 无可用模块)
当 `moduleRegistry` 为空或加载失败时，WelcomeContent 替换为错误态：

```
┌──────────────────────────────────────────┐
│                                          │
│              ⚠ (TriangleAlert 48px)      │
│                                          │
│              暂无可用模块                 │
│      模块注册表为空，请检查应用配置        │
│                                          │
│              [ 重新加载 ]                 │
│                                          │
└──────────────────────────────────────────┘
```

- 图标：`TriangleAlert`，w-12 h-12，`text-muted-foreground`
- 标题：`text-lg font-medium text-foreground`
- 描述：`text-sm text-muted-foreground`
- 按钮：`variant="outline"`，点击触发 `moduleRegistry.reload()`
- 其他区域（ActivityBar/Sidebar/StatusBar）正常渲染

### 5.7 连接降级 (Degraded)
- 触发：`GET /api/v1/health` 超时/失败
- StatusBar：黄点 + "降级"
- 前端仍可浏览（离线缓存模式），每 10s 重试

### 5.8 连接断开 (Disconnected)
- StatusBar：红点 + "离线"
- toast 通知 "服务连接失败"
