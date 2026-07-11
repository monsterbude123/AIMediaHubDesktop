# Spec: 00-base-prepare — 项目最小初始化

> **变更编号**: 00  
> **阶段**: spec  
> **日期**: 2026-07-05  
> **状态**: 待审批  
> **父文档**: [proposal.md](../proposal.md)

---

## 1. 概述

本 spec 定义 `00-base-prepare` 变更的精确范围、验收场景、不变性约束和 E2E 验证清单。此变更的目标是**让 `cargo tauri dev` 能启动并在桌面窗口中看到 AppShell 布局骨架**。

---

## 2. 原型 (Prototypes)

### 2.1 AppShell 布局 — 默认状态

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

### 2.2 首页占位 (HomePage)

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

### 2.3 子页面占位 (以 AssetsPage 为例)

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

### 2.4 组件树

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

---

## 3. BDD 场景

### 场景 1: 首次启动 — 看到 AppShell 布局

```
Given 用户已完成 npm install
  And 用户已执行 npm create tauri-app 并配置了 Vite + Tailwind + shadcn/ui
When 用户执行 npm run dev
Then 浏览器打开 http://localhost:1420
  And 页面显示 AppShell 布局:
    - 顶部 TitleBar（44px 高度，含导航标签：首页/资产/AI服务/任务/标签/插件）
    - 左侧 Sidebar（260px 宽度，含导航菜单项，当前路由高亮）
    - 中央主内容区（flex-1，渲染当前路由对应页面）
    - 底部 StatusBar（28px 高度，含"就绪"文本）
  And 默认路由 "/" 显示 HomePage（含"欢迎使用 AIGC Media Hub"文案 + shadcn Button）
  And 页面无控制台错误
```

### 场景 2: 路由切换 — 侧边栏 + 内容区联动

```
Given 用户在首页 (/) 
  And Sidebar 中"首页"菜单项高亮
When 用户点击 Sidebar 中的"资产"菜单项
Then URL 变为 /assets
  And Sidebar 中"资产"菜单项高亮，"首页"取消高亮
  And 主内容区显示 AssetsPage（含"资产管理"标题 + shadcn Card 占位卡片）
When 用户点击 TitleBar 中的"AI服务"标签
Then URL 变为 /ai-services
  And 主内容区显示 AIServicesPage 占位内容
When 用户依次点击"任务"、"标签"、"插件"
Then 每次路由正确切换，对应页面占位内容正确显示
```

### 场景 3: Tauri 桌面窗口 — 与浏览器一致

```
Given 用户已完成 npm install
  And Rust 工具链已安装（rustc、cargo）
  And Tauri 系统依赖已满足（Windows: WebView2）
When 用户执行 cargo tauri dev
Then Tauri 桌面窗口打开
  And 窗口中显示与 npm run dev 浏览器相同的 AppShell 布局
  And 窗口标题为 "AIGC Media Hub"
  And 窗口尺寸约为 1280x800（Tauri 默认）
  And 路由切换在桌面窗口中同样正常工作
```

### 场景 4: shadcn/ui 组件渲染验证

```
Given 用户在 HomePage (/)
When 页面加载完成
Then 页面中至少包含一个 shadcn Button 组件（"开始使用"）
  And Button 具有正确的 Tailwind 样式（背景色、圆角、hover 效果）
  And 页面中包含至少一个 shadcn Card 组件（在子页面占位中）
  And Card 具有正确的边框和阴影样式
```

### 场景 5: 构建检查零错误

```
Given 项目代码已完整提交
When 用户执行 cargo check
Then 输出 "Checking aigc-media-hub" 且零 error
When 用户执行 npx tsc --noEmit
Then 零 TypeScript 错误输出
When 用户执行 npm run build
Then Vite 构建成功，dist/ 目录生成
```

---

## 4. 不变量 (Invariants)

### I1: 零 Rust 业务代码

```
此变更中 src-tauri/src/ 目录下的 Rust 代码仅限 Tauri 模板默认生成的内容：
- main.rs: Tauri 入口（#[tauri::command] 默认示例）
- lib.rs: Tauri 插件注册（默认空）

禁止添加任何 Axum 路由、SQLx 连接池、config.rs、错误处理模块。
违反此不变量 = spec 漂移 → 拒绝合并。
```

**验证方式**: `find src-tauri/src -name "*.rs" | xargs wc -l` 总行数应 < 100 行（Tauri 模板默认 ~50 行）。

### I2: 无数据获取逻辑

```
前端代码中不包含任何 HTTP 请求（fetch/axios）、EventSource、Zustand store 实际数据逻辑。
Zustand 可以安装但 store 文件最多包含空壳（create() 返回初始状态）。
违反此不变量 = spec 漂移 → 拒绝合并。
```

**验证方式**: `grep -r "fetch\|axios\|EventSource\|useQuery\|useMutation" src/` 结果为空。

### I3: 每个页面仅占位

```
所有页面组件（HomePage、AssetsPage、AIServicesPage、TasksPage、TagsPage、PluginsPage）
仅包含：标题文字 + 简短描述 + 最多一个 shadcn Card/Button。
不包含：表单、列表、表格、搜索框、任何交互逻辑。
违反此不变量 = spec 漂移 → 拒绝合并。
```

**验证方式**: 每个页面组件 < 30 行 JSX。

### I4: 项目根目录干净

```
项目根目录仅包含标准工程文件：
- package.json、tsconfig.json、tsconfig.node.json
- vite.config.ts
- index.html
- .gitignore
- src/ 目录
- src-tauri/ 目录
- node_modules/ (gitignored)

不额外创建 docs/ 变更、scripts/、config/ 等目录（已存在则不动）。
```

---

## 5. 目录结构目标

```
AIGCMediaDesktop/                        ← 项目根（已存在）
├── package.json                         ← P1 创建
├── tsconfig.json                        ← P1 创建
├── tsconfig.node.json                   ← P1 创建
├── vite.config.ts                       ← P1 创建 + P3 配置 Tailwind
├── index.html                           ← P1 创建
├── .gitignore                           ← P1 创建（合并已有）
│
├── src/                                 ← P1 创建 + P6 扩展
│   ├── main.tsx                         ← React 入口
│   ├── App.tsx                          ← RouterProvider 配置
│   ├── index.css                        ← Tailwind @import + 全局样式
│   ├── components/
│   │   └── layout/
│   │       ├── AppShell.tsx             ← 顶层布局
│   │       ├── Sidebar.tsx              ← 侧边栏导航
│   │       ├── TitleBar.tsx             ← 顶栏
│   │       └── StatusBar.tsx            ← 底栏
│   └── pages/
│       ├── HomePage.tsx                 ← 首页占位
│       ├── AssetsPage.tsx               ← 资产页占位
│       ├── AIServicesPage.tsx           ← AI 服务页占位
│       ├── TasksPage.tsx                ← 任务页占位
│       ├── TagsPage.tsx                 ← 标签页占位
│       └── PluginsPage.tsx              ← 插件页占位
│
├── src-tauri/                           ← P1 创建（Tauri 模板默认）
│   ├── Cargo.toml                       ← 默认依赖（tauri + serde + serde_json）
│   ├── tauri.conf.json                  ← Tauri 配置
│   ├── build.rs                         ← Tauri 构建脚本
│   ├── icons/                           ← 应用图标
│   └── src/
│       ├── main.rs                      ← Tauri 入口（默认，不做修改）
│       └── lib.rs                       ← Tauri 插件注册（默认）
│
├── components.json                      ← P4 shadcn/ui 配置
└── docs/                                ← 已存在，不动
```

---

## 6. E2E 验证清单

> 注：此阶段不要求自动化 E2E 测试（无 Playwright），以下为**手动验证清单**。

| # | 验证项 | 步骤 | 预期结果 |
|---|--------|------|----------|
| E1 | `npm install` | 在项目根执行 | 零 error，node_modules/ 生成 |
| E2 | `npm run dev` | 启动 Vite dev server | 浏览器打开 → 看到 AppShell 布局 |
| E3 | 路由切换 | 点击 Sidebar 各菜单项 | URL 变化 + 页面内容正确切换 + 菜单高亮跟随 |
| E4 | shadcn 组件 | 检查 HomePage 的 Button、子页面的 Card | 组件有正确的 Tailwind 样式 |
| E5 | `cargo tauri dev` | 启动 Tauri 桌面模式 | 桌面窗口打开 → 显示与浏览器一致的布局 |
| E6 | `cargo check` | Rust 编译检查 | 零 error |
| E7 | `npx tsc --noEmit` | TypeScript 类型检查 | 零 error |
| E8 | `npm run build` | Vite 生产构建 | dist/ 生成，无构建错误 |

---

## 7. 边界情况

| 情况 | 预期行为 |
|------|----------|
| 用户直接访问未定义路由（如 `/unknown`） | 可显示默认 404 占位或重定向到 `/`（不做复杂 404 页面） |
| 浏览器窗口缩放到极小宽度 | 布局不崩溃，Sidebar 可保持最小宽度或隐藏（不做响应式断点，固定桌面布局即可） |
| `cargo tauri dev` 首次启动慢 | 正常（首次编译 Rust 依赖），等待完成即可 |
| shadcn init 交互提示 | 按默认选项回答（TypeScript: yes, style: default, base color: neutral, CSS variables: yes） |

---

## 8. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-05 | 初始 spec 创建 |
