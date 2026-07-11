# Proposal: 00-base-prepare — 项目最小初始化

> **变更编号**: 00  
> **阶段**: intake → proposal  
> **日期**: 2026-07-05  
> **来源**: [scaffold-roadmap.md §1 新仓库初始化](../../../scaffold-roadmap.md)  
> **父变更**: 无（项目第一个变更）  
> **子变更**: [01-scaffold-foundation](../01-scaffold-foundation/proposal.md)

---

## Why（为什么要做）

AIGC Media Hub v3 是一个从零开始的 Tauri v2 + Rust + React 项目。在编写任何业务代码之前，必须先有一个能跑起来的项目骨架。

`01-scaffold-foundation` 原计划覆盖"后端脚手架+全量 migration+插件体系+前端骨架"，范围过大（预估 3-5 天），导致 **proposal 被搁置、spec 无法推进**。因此将其拆分为两步：

| 步骤 | 内容 | 时间 |
|------|------|------|
| **00-base-prepare** (本次) | Tauri 项目创建 + 前端骨架 + 基础布局可见 | 0.5-1 天 |
| **01-scaffold-foundation** (后续) | Rust 后端脚手架 + migration + @shared/ + 插件体系 | 2-4 天 |

**核心目标**: 让 `cargo tauri dev` 能启动，浏览器/窗口中能看到界面骨架。这是一次**快速验证**——确认 Tauri + React + Vite + Tailwind + shadcn/ui 的技术栈组合可正常工作，为后续 Rust 后端开发扫清障碍。

---

## What（做什么）

### 范围内 (In Scope)

| 编号 | 能力 | 描述 | 参考 |
|------|------|------|------|
| P1 | Tauri 项目创建 | `npm create tauri-app@latest` 生成 Tauri v2 + React-TS 模板 | [scaffold-roadmap.md §1 L109-112](../../../scaffold-roadmap.md) |
| P2 | 前端依赖安装 | react-router-dom、zustand、@tanstack/react-query、lucide-react | [scaffold-roadmap.md §0 依赖清单 L80-102](../../../scaffold-roadmap.md) |
| P3 | Tailwind CSS v4 配置 | `@tailwindcss/vite` 插件 + 全局 CSS 入口 | [ADR-021](../../adr.md) |
| P4 | shadcn/ui 初始化 | `shadcn init` + 添加基础组件（button、card、dialog、input、label、separator、sheet、skeleton、table、tabs、textarea、toast、tooltip） | [ADR-006](../../adr.md) |
| P5 | Vite 配置验证 | `npm run dev` 可启动前端 | — |
| P6 | 最小前端骨架 | `App.tsx` 含 React Router 路由骨架 + AppShell 布局（侧边栏占位 + 主内容区 + 状态栏占位） | [ARCHITECTURE.md §3 UI 布局](../../../ARCHITECTURE.md) |
| P7 | 项目目录结构 | `src-tauri/`（Tauri 模板默认）+ `src/` 前端基础目录 | [CONTRIBUTING.md §1 项目结构](../../../CONTRIBUTING.md) |
| P8 | Tauri 集成验证 | `cargo tauri dev` 能启动桌面窗口并显示页面 | — |

### 明确排除 (Non-Goals)

| 排除项 | 原因 | 将在哪个 Change 做 |
|--------|------|-------------------|
| Rust 后端代码（Axum 路由） | 无后端逻辑，仅 Tauri 默认模板 | `01-scaffold-foundation` |
| 数据库连接池（SQLx） | 不需要数据库 | `01-scaffold-foundation` |
| 数据库 migration | 无数据库表 | `01-scaffold-foundation` |
| 任何 API 端点（含 health check） | 无 Axum 路由 | `01-scaffold-foundation` |
| 插件体系（PluginRegistry） | 需要 Rust 后端 + 数据库 | `01-scaffold-foundation` |
| @shared/ 共享模块 | 需要后端 API 就绪 | `01-scaffold-foundation` |
| 前端数据获取/Zustand store 实际逻辑 | 无后端 API 可调 | `01-scaffold-foundation` |
| 5 Store 拆分实现 | 只有布局占位，无实际状态逻辑 | `01-scaffold-foundation` |
| 设计 Token（OKLCH） | 留到 UI 正式开发时统一配置 | `02-asset-management` 或独立 UI change |
| E2E 测试 | 无业务功能可测 | `06-mvp-integration` |
| TypeScript strict 验证 | 此步骤仅生成模板，不写复杂 TS | `01-scaffold-foundation` |

---

## 影响面

| 影响维度 | 说明 |
|----------|------|
| 项目根目录 | 创建 `package.json`、`tsconfig.json`、`vite.config.ts`、`index.html` 等前端工程文件 |
| `src-tauri/` | Tauri 默认模板生成（`Cargo.toml`、`main.rs`、`lib.rs`），不做修改 |
| `src/` | 创建 React 前端骨架：`App.tsx`、`main.tsx`、`index.css`、路由 + 布局组件 |
| 数据库 | **不涉及** |
| 构建 | Vite 6 + Tauri v2 构建管线 |

---

## 完成标准

1. `npm install` 零错误完成
2. `npm run dev` 浏览器中可看到 AppShell 布局（侧边栏 + 主内容区 + 状态栏占位）
3. `cargo tauri dev` 桌面窗口中可看到相同的 AppShell 布局
4. 路由 `/` → 首页占位、`/assets` → 资产页占位、`/ai-services` → AI 服务页占位、`/tasks` → 任务页占位、`/tags` → 标签页占位、`/plugins` → 插件页占位，均能正常切换
5. shadcn/ui 组件（button、card）在页面中可正常渲染
6. Tailwind CSS 样式生效（可通过 utility class 验证）
7. `cargo check` 通过（Tauri 模板默认 Rust 代码）
8. `tsc --noEmit` 通过（模板默认 + 骨架代码）

---

## 技术细节

### P1: Tauri 项目创建

```bash
npm create tauri-app@latest aigc-media-hub -- --template react-ts
```

注意：命令中项目名 `aigc-media-hub`，但实际目录是 `AIGCMediaDesktop`。需要在**当前目录**内执行，或创建后移动文件。推荐方案：

**方案 A（推荐）**: 在临时目录创建 → 移动文件到当前目录 → 删除临时目录  
**方案 B**: 手动创建 `package.json` + `src-tauri/Cargo.toml` 等文件（更可控但更繁琐）

### P2-P5: 依赖安装与配置

```bash
# 前端依赖
npm install react-router-dom zustand @tanstack/react-query lucide-react
npm install -D tailwindcss @tailwindcss/vite
npm install -D vitest @testing-library/react @testing-library/jest-dom jsdom

# shadcn/ui 初始化 + 组件
npx shadcn@latest init
npx shadcn@latest add button card dialog input label separator sheet skeleton table tabs textarea toast tooltip
```

### P6: AppShell 布局

参考 [ARCHITECTURE.md §3 UI 布局](../../../ARCHITECTURE.md) 的 7 分区方案，此步骤仅实现最小骨架：

```
┌──────────────────────────────────────────────────┐
│ TitleBar (44px)      [资产] [AI服务] [任务] ...    │
├──────────┬───────────────────────────────────────┤
│ Sidebar  │  Main Content Area                    │
│ (260px)  │                                       │
│          │  <Outlet /> — 路由内容渲染区域          │
│ 导航菜单  │                                       │
│ · 资产   │                                       │
│ · AI服务 │                                       │
│ · 任务   │                                       │
│ · 标签   │                                       │
│ · 插件   │                                       │
├──────────┴───────────────────────────────────────┤
│ StatusBar (28px)   🟢 就绪                         │
└──────────────────────────────────────────────────┘
```

组件结构：
```
src/
├── main.tsx                  ← ReactDOM.createRoot
├── App.tsx                   ← RouterProvider
├── index.css                 ← Tailwind 入口
├── components/
│   └── layout/
│       ├── AppShell.tsx      ← 顶层布局容器
│       ├── Sidebar.tsx       ← 侧边栏导航（占位）
│       ├── TitleBar.tsx      ← 顶栏（占位）
│       └── StatusBar.tsx     ← 底栏（占位）
└── pages/
    ├── HomePage.tsx          ← 首页占位
    ├── AssetsPage.tsx        ← 资产页占位
    ├── AIServicesPage.tsx    ← AI 服务页占位
    ├── TasksPage.tsx         ← 任务页占位
    ├── TagsPage.tsx          ← 标签页占位
    └── PluginsPage.tsx       ← 插件页占位
```

**原则**: 所有页面仅渲染标题文字 + 占位内容，不实现任何业务逻辑。Sidebar 使用静态 `<a>` 标签（或 `<Link>`），不做动态菜单。

---

## 风险

| 风险 | 可能性 | 影响 | 缓解 |
|------|--------|------|------|
| `npm create tauri-app` 在已有目录中失败 | 中 | 阻塞 P1 | 方案 A：临时目录创建后迁移 |
| shadcn/ui 与 Tailwind v4 兼容问题 | 低 | P4 受阻 | 锁定 shadcn 最新版，参考官方文档 |
| Tauri v2 环境依赖缺失（Rust、WebView2） | 低 | P8 受阻 | 按 Tauri 官方文档预检环境 |
| Windows WebView2 未安装 | 低 | P8 受阻 | Tauri 自动下载安装 |

---

## 参考文档

| 文档 | 用途 |
|------|------|
| [ARCHITECTURE.md §3 UI 布局](../../../ARCHITECTURE.md) | AppShell 布局参考 |
| [scaffold-roadmap.md §1 新仓库初始化](../../../scaffold-roadmap.md) | 初始化命令 + 依赖清单 |
| [prd.md §4 技术选型](../../../prd.md) | 技术栈确认 |
| [adr.md ADR-001~006](../../adr.md) | Tauri/Axum/SQLx/Vite/shadcn 决策 |
| [CONTRIBUTING.md §1 项目结构](../../../CONTRIBUTING.md) | 目标目录结构 |
