---
layer: process
---

# Prototype: AppShell 布局（00-base-prepare + 01-scaffold-foundation）

> **变更**: 00-base-prepare (已交付) + 01-scaffold-foundation (已完成) | **阶段**: ✅ 已交付 | **日期**: 2026-07-06

---

## 0. 01-scaffold-foundation 扩展（2026-07-06）

> **Review**: 4.580/5 CONDITIONAL PASS | **tsc**: 0 errors | **vitest**: 34/34 通过

### 0.1 Sidebar 动态插件菜单

```
┌──────────────┐
│ Sidebar      │
│ (w-64,260px) │
│              │
│ 🏠 首页      │  ← 00 固定菜单
│ 📦 资产      │
│ 🤖 AI服务    │
│ 📋 任务      │
│ 🏷 标签      │
│ 🔌 插件管理  │
│ ─────────── │  ← SidebarSeparator (01 新增)
│ 📦 demo插件  │  ← 动态插件菜单 (01 新增)
│              │     · 从 pluginStore.selectSidebarMenuItems() 读取
│              │     · 按 manifest.ui_contributions.sidebar_menu.order 排序
│              │     · 图标通过名称映射 lucide-react 组件
│ ─────────── │
│ ⚙ 设置      │  ← 00 固定菜单
└──────────────┘
```

### 0.2 PluginManager 页面

```
┌──────────────────────────────────────────────────────────────────┐
│ 🔌 插件管理                                                       │
│                                                                   │
│  🔍 [搜索插件...] (shadcn <Input>)           [🔄 重新扫描] (Button)│
│                                                                   │
│ ┌───────────────────────────────────────────────────────────────┐ │
│ │ 名称         │ 版本    │ 状态   │ 权限      │ 操作            │ │
│ │ (shadcn      │         │        │           │                 │ │
│ │  <Table>)    │         │        │           │                 │ │
│ │──────────────│─────────│────────│───────────│─────────────────│ │
│ │ demo-plugin  │ 1.0.0   │ 🟢 启用 │ assets:r  │ [Switch 开关]   │ │
│ │              │         │        │ tasks:cr  │ (shadcn Switch) │ │
│ └───────────────────────────────────────────────────────────────┘ │
│                                                                   │
│ 🟢 已连接 │ 插件 1 │ 已启用 1 │ 已禁用 0 │ 错误 0                │
└──────────────────────────────────────────────────────────────────┘
```

**对应源码**: `src/components/plugins/PluginManager.tsx` + `src/pages/PluginsPage.tsx`

### 0.3 PluginPage (动态路由出口)

```
┌──────────────────────────────────────────────────────────────────┐
│ /plugins/demo-plugin                                              │
│                                                                   │
│ ┌──────────────────────────────────────────────────────────────┐ │
│ │ <PluginOutlet> (ErrorBoundary + Suspense 包裹)                │ │
│ │                                                               │ │
│ │  插件名称: demo-plugin                                        │ │
│ │  版本: 1.0.0                                                  │ │
│ │  状态: 🟢 已启用                                              │ │
│ │                                                               │ │
│ │  ┌──────────────────────────────────┐                        │ │
│ │  │  插件组件加载区域 (React.lazy     │                        │ │
│ │  │  动态加载留到后续 change)         │                        │ │
│ │  └──────────────────────────────────┘                        │ │
│ └──────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
```

**对应源码**: `src/components/plugins/PluginOutlet.tsx` + `src/pages/PluginPage.tsx`

---

## 1. AppShell 默认状态

```
┌──────────────────────────────────────────────────────────────────┐
│ TitleBar (h-11, 44px)                              [─] [□] [×]   │
│ [🏠 首页] [📦 资产] [🤖 AI服务] [📋 任务] [🏷 标签] [🔌 插件]      │
├────────────┬─────────────────────────────────────────────────────┤
│ Sidebar    │  Main Content Area                                  │
│ (w-64,     │                                                     │
│  260px)    │  ┌───────────────────────────────────────────────┐  │
│            │  │                                               │  │
│ 导航菜单    │  │          <Outlet /> — 路由内容渲染区域         │  │
│            │  │                                               │  │
│ · 🏠 首页  │  │  当前页面内容（根据路由切换）                    │  │
│ · 📦 资产  │  │                                               │  │
│ · 🤖 AI服务│  │                                               │  │
│ · 📋 任务  │  │                                               │  │
│ · 🏷 标签  │  │                                               │  │
│ · 🔌 插件  │  │                                               │  │
│            │  │                                               │  │
│            │  └───────────────────────────────────────────────┘  │
├────────────┴─────────────────────────────────────────────────────┤
│ StatusBar (h-7, 28px)  🟢 就绪  │  AIGC Media Hub v3             │
└──────────────────────────────────────────────────────────────────┘
```

**对应源码**: `src/components/layout/AppShell.tsx`

---

## 2. 首页占位 (HomePage)

```
┌──────────────────────────────────────────────────────────────────┐
│ TitleBar (h-11)                                                   │
├────────────┬─────────────────────────────────────────────────────┤
│ Sidebar    │  ┌───────────────────────────────────────────────┐  │
│            │  │                                               │  │
│ 导航菜单    │  │     📦 AIGC Media Hub v3                     │  │
│            │  │                                               │  │
│ · 🏠 首页  │  │     欢迎使用 AIGC Media Hub                    │  │
│   (active) │  │                                               │  │
│ · 📦 资产  │  │     项目初始化成功！                           │  │
│ · 🤖 AI服务│  │                                               │  │
│ · 📋 任务  │  │     [开始使用] 按钮 (shadcn Button)            │  │
│ · 🏷 标签  │  │                                               │  │
│ · 🔌 插件  │  │                                               │  │
│            │  └───────────────────────────────────────────────┘  │
├────────────┴─────────────────────────────────────────────────────┤
│ StatusBar (h-7)  🟢 就绪                                         │
└──────────────────────────────────────────────────────────────────┘
```

**对应源码**: `src/pages/HomePage.tsx`

---

## 3. 子页面占位（以 AssetsPage 为例）

```
┌──────────────────────────────────────────────────────────────────┐
│ TitleBar (h-11)                                                   │
├────────────┬─────────────────────────────────────────────────────┤
│ Sidebar    │  ┌───────────────────────────────────────────────┐  │
│            │  │                                               │  │
│ 导航菜单    │  │     📦 资产管理                               │  │
│            │  │                                               │  │
│ · 🏠 首页  │  │     资产浏览功能将在后续版本中实现              │  │
│ · 📦 资产  │  │                                               │  │
│   (active) │  │     ┌──────────────────────────────┐         │  │
│ · 🤖 AI服务│  │     │ 此页面为占位，功能待开发      │         │  │
│ · 📋 任务  │  │     │ (shadcn Card 组件)           │         │  │
│ · 🏷 标签  │  │     └──────────────────────────────┘         │  │
│ · 🔌 插件  │  │                                               │  │
│            │  └───────────────────────────────────────────────┘  │
├────────────┴─────────────────────────────────────────────────────┤
│ StatusBar (h-7)  🟢 就绪                                         │
└──────────────────────────────────────────────────────────────────┘
```

**对应源码**: `src/pages/AssetsPage.tsx`, `AIServicesPage.tsx`, `TasksPage.tsx`, `TagsPage.tsx`, `PluginsPage.tsx`（结构相同）

---

## 4. 组件树

```
<App>
  <BrowserRouter>
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/assets" element={<AssetsPage />} />
        <Route path="/ai-services" element={<AIServicesPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/tags" element={<TagsPage />} />
        <Route path="/plugins" element={<PluginsPage />} />
      </Route>
    </Routes>
  </BrowserRouter>
</App>

<AppShell>
  <div className="flex flex-col h-screen">
    <TitleBar />                          ← 顶栏导航
    <div className="flex flex-1 overflow-hidden">
      <Sidebar />                         ← 侧边栏
      <main className="flex-1 overflow-auto">
        <Outlet />                        ← 路由内容
      </main>
    </div>
    <StatusBar />                         ← 底栏
  </div>
</AppShell>
```

**对应源码**: `src/App.tsx` + `src/components/layout/AppShell.tsx`

---

## 5. 设计 Token（实际交付值）

> **主题引擎**: Tailwind 4 CSS-first configuration (`src/index.css` `@theme` 块)，所有颜色通过主题令牌（CSS 变量）引用，禁止使用原始 Tailwind 调色板类名（如 `slate-*`）。

| CSS 变量 | 对应 Tailwind 类名 | Hex 值 | 用途 |
|----------|-------------------|--------|------|
| `--color-background` | `bg-background` | `#020617` | 全局深色背景 |
| `--color-foreground` | `text-foreground` | `#F8FAFC` | 前景文字 |
| `--color-card` | `bg-card` | `#0F172A` | 卡片/容器背景 (Sidebar/Card) |
| `--color-card-foreground` | `text-card-foreground` | `#F8FAFC` | 卡片内文字 |
| `--color-primary` | `text-primary` / `bg-primary` | `#22C55E` | 主色调 (CTA/活跃态) |
| `--color-primary-foreground` | `text-primary-foreground` | `#020617` | 主色上文字 |
| `--color-muted` | `bg-muted` | `#1E293B` | 次级容器/减弱背景 |
| `--color-muted-foreground` | `text-muted-foreground` | `#94A3B8` | 次要/弱化文字 |
| `--color-accent` | `bg-accent` | `#1E293B` | hover 高亮背景 |
| `--color-accent-foreground` | `text-accent-foreground` | `#F8FAFC` | hover 高亮文字 |
| `--color-border` | `border-border` | `#1E293B` | 边框 |
| `--color-destructive` | `text-destructive` / `bg-destructive` | `#EF4444` | 错误/危险 |
| `--color-ring` | `ring-ring` | `#22C55E` | focus ring |
| `--color-sidebar` | `bg-sidebar` | `#0F172A` | 侧边栏背景 |
| `--color-sidebar-foreground` | `text-sidebar-foreground` | `#94A3B8` | 侧边栏文字 |
| `--color-sidebar-accent` | `bg-sidebar-accent` | `#1E293B` | 侧边栏 hover |
| `--color-sidebar-border` | `border-sidebar-border` | `#1E293B` | 侧边栏边框 |
| 字体 (sans) | `--font-sans` | Fira Sans | 正文 |
| 字体 (mono) | `--font-mono` | Fira Code | 代码/数据展示 |
| UI 原语 | `@base-ui/react` | — | 非 Radix UI |
| 图标 | `lucide-react` | — | 导航/状态图标 |

### 颜色对照速查（禁止使用 → 应使用）

| ❌ 禁止使用 | ✅ 应使用主题令牌 | 说明 |
|------------|------------------|------|
| `bg-slate-950` | `bg-background` | 全局背景 |
| `bg-slate-900` | `bg-card` | 卡片/容器 |
| `bg-slate-800` | `bg-muted` / `bg-accent` | 次级容器/hover背景 |
| `border-slate-800` / `border-slate-700` | `border-border` | 边框 |
| `text-slate-200` | `text-foreground/80` | 高亮文字 |
| `text-slate-300` | `text-foreground/70` | 半透前景 |
| `text-slate-400` / `text-slate-500` / `text-slate-600` | `text-muted-foreground` | 次要/弱化文字 |
| `text-slate-100` | `text-foreground` | 前景文字 |
| `green-500` (颜色值) | `text-primary` / `bg-primary` | 主色调 |
| `border-green-500/50` | `border-primary/50` | hover 边框高亮 |

---

## 6. 源码 ↔ 原型对照

| 原型区域 | 源码文件 | 状态 |
|---------|---------|:---:|
| AppShell 布局 | `src/components/layout/AppShell.tsx` | ✅ |
| TitleBar | `src/components/layout/TitleBar.tsx` | ✅ |
| Sidebar | `src/components/layout/Sidebar.tsx` | ✅ |
| StatusBar | `src/components/layout/StatusBar.tsx` | ✅ |
| HomePage | `src/pages/HomePage.tsx` | ✅ |
| AssetsPage | `src/pages/AssetsPage.tsx` | ✅ |
| AIServicesPage | `src/pages/AIServicesPage.tsx` | ✅ |
| TasksPage | `src/pages/TasksPage.tsx` | ✅ |
| TagsPage | `src/pages/TagsPage.tsx` | ✅ |
| PluginsPage | `src/pages/PluginsPage.tsx` | ✅ |
| NotFoundPage | `src/pages/NotFoundPage.tsx` | ✅ |
