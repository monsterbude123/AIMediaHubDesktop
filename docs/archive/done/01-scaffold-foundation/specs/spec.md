# Spec: 01-scaffold-foundation — 项目脚手架

> **变更编号**: 01  
> **阶段**: spec  
> **日期**: 2026-07-06  
> **依赖**: 00-base-prepare（Tauri 项目骨架 + 前端构建管线）  
> **输入**: [proposal.md](../proposal.md) · [ARCHITECTURE.md](../../../../ARCHITECTURE.md) · [adr.md](../../../../adr.md) · [schema.sql](../../../../contracts/schema.sql) · [manifest-schema.json](../../../../contracts/manifest-schema.json)

---

## 1. 变更概述

在 00-base-prepare 提供的 Tauri v2 项目骨架（`src-tauri/src/main.rs` + `lib.rs`）基础上，添加 Rust 后端骨架（Axum HTTP 框架、SQLx 连接池、figment 配置、tracing 日志、AppError 统一错误处理）、全部 11 张核心表 migration、前端 `@shared/` 共享模块（api-client、types、events、Zustand stores 基础）、以及插件体系骨架（PluginRegistry + API + 前端动态路由占位）。

---

## 2. 目录结构目标

### 2.1 整体变更对比

```
AIGCMediaDesktop/                        (00-base-prepare 已创建)
├── src/
│   ├── App.tsx                          (00: AppShell 布局)
│   ├── main.tsx                         (00: React 入口)
│   │
│   │  ★── 以下为 01 新增 ──────────────
│   ├── shared/                          ★ 前端共享模块
│   │   ├── api-client.ts                ★ HTTP 客户端封装
│   │   ├── events.ts                    ★ 事件总线
│   │   ├── stores/                      ★ Zustand stores
│   │   │   ├── layoutStore.ts           ★ 布局几何状态
│   │   │   └── pluginStore.ts           ★ 插件状态管理
│   │   ├── hooks/                       ★ 共享 Hooks（初始占位）
│   │   │   ├── usePlugin.ts             ★ 插件自管理 Hook
│   │   │   └── useHealth.ts             ★ Health check Hook
│   │   └── types/                       ★ 类型定义
│   │       ├── common.ts                ★ ApiResponse, Pagination
│   │       ├── plugin.ts                ★ PluginManifest, PluginInfo
│   │       └── index.ts                 ★ 统一导出
│   │
│   ├── components/                      (00: shadcn/ui 组件已存在)
│   │   │  ★── 以下为 01 新增/扩展 ─────
│   │   ├── layout/
│   │   │   └── Sidebar.tsx              ★ 扩展：支持插件动态菜单项
│   │   └── plugins/
│   │       ├── PluginManager.tsx        ★ 插件管理页面
│   │       └── PluginOutlet.tsx         ★ 插件路由出口（含 ErrorBoundary）
│   │
│   ├── pages/
│   │   ├── Home.tsx                     (00: 首页占位)
│   │   ├── PluginsPage.tsx             ★ 插件管理页面路由
│   │   └── PluginPage.tsx              ★ 插件动态路由页面
│   │
│   └── plugins/                         ★ 插件目录（Phase 1: 项目内）
│       └── .gitkeep
│
├── src-tauri/
│   ├── Cargo.toml                       (00: Tauri 默认 + ★ 01 扩展依赖)
│   │
│   ├── src/
│   │   ├── main.rs                      (00: Tauri 模板，★ 01 扩展)
│   │   ├── lib.rs                       (00: Tauri 模板，★ 01 扩展)
│   │   │
│   │   │  ★── 以下全部为 01 新增 ─────
│   │   ├── config.rs                    ★ figment 四层配置
│   │   ├── api/
│   │   │   ├── mod.rs                   ★ API 路由注册
│   │   │   ├── health.rs               ★ GET /api/v1/health
│   │   │   └── plugins.rs              ★ 插件管理 API
│   │   ├── db/
│   │   │   ├── mod.rs
│   │   │   ├── pool.rs                 ★ SQLx 连接池
│   │   │   └── migrations/             ★ 全部 11 张表
│   │   │       ├── 001_assets.sql
│   │   │       ├── 002_aigc_meta.sql
│   │   │       ├── 003_ai_service_configs.sql
│   │   │       ├── 004_ai_service_keys.sql
│   │   │       ├── 005_tag_categories.sql
│   │   │       ├── 006_tags.sql
│   │   │       ├── 007_asset_tags.sql
│   │   │       ├── 008_aigc_tasks.sql
│   │   │       ├── 009_pool_configs.sql
│   │   │       ├── 010_plugin_registry.sql
│   │   │       ├── 011_storage_mounts.sql
│   │   │       └── 012_system_settings.sql
│   │   ├── models/
│   │   │   ├── mod.rs
│   │   │   └── common.rs               ★ ApiResponse<T>, Pagination
│   │   ├── services/
│   │   │   ├── mod.rs
│   │   │   └── plugin_registry.rs      ★ 插件扫描/注册/启用/禁用
│   │   ├── utils/
│   │   │   ├── mod.rs
│   │   │   ├── error.rs                ★ AppError 枚举
│   │   │   └── tracing_init.rs         ★ tracing 初始化
│   │   └── middleware/
│   │       └── mod.rs                   ★ 中间件注册（预留）
│   │
│   └── tauri.conf.json                  (00: Tauri 配置)
```

### 2.2 与 00-base-prepare 的边界

| 目录/文件 | 归属 | 说明 |
|-----------|------|------|
| `src-tauri/src/main.rs` | 00 创建 / 01 扩展 | 01 在其中添加 Axum 启动 + tracing 初始化 + DB 连接池 |
| `src-tauri/src/lib.rs` | 00 创建 / 01 扩展 | 01 在其中注册 Tauri commands（如有）+ 暴露 AppState |
| `src-tauri/Cargo.toml` | 00 创建 / 01 扩展 | 01 添加 axum/sqlx/figment/tracing/thiserror 等依赖 |
| `src/App.tsx` | 00 创建 / 01 扩展 | 01 添加插件动态路由 + PluginContext Provider |
| `src/components/layout/Sidebar.tsx` | 00 创建 / 01 扩展 | 01 添加插件菜单项（从 pluginStore 读取） |
| `src/shared/` | **01 全部创建** | 全新目录 |
| `src/plugins/` | **01 全部创建** | 全新目录（含 .gitkeep） |
| `src-tauri/src/api/` | **01 全部创建** | 全新目录 |
| `src-tauri/src/db/` | **01 全部创建** | 全新目录 |
| `src-tauri/src/models/` | **01 全部创建** | 全新目录 |
| `src-tauri/src/services/` | **01 全部创建** | 全新目录 |
| `src-tauri/src/utils/` | **01 全部创建** | 全新目录 |
| `src-tauri/src/middleware/` | **01 全部创建** | 全新目录 |

---

## 3. BDD 场景

### 场景 1: 后端启动 & Health Check

**Given** 项目已通过 `cargo tauri dev` 启动  
**And** Rust 后端 Axum 服务器监听在 `127.0.0.1:18080`  
**When** 前端或 curl 发送 `GET http://127.0.0.1:18080/api/v1/health`  
**Then** HTTP 响应状态码为 `200`  
**And** 响应体 JSON 为：
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "version": "3.0.0-alpha",
    "db_connected": true
  },
  "request_id": "<uuid>"
}
```
**And** 日志输出包含 `INFO` 级别 span：`GET /api/v1/health 200`

**验收标准**:
- `curl http://127.0.0.1:18080/api/v1/health` 返回正确 JSON
- `cargo check` 零 errors
- 日志文件 `logs/app.log.YYYY-MM-DD` 包含结构化日志条目

---

### 场景 2: 数据库 Migration — 全部 11 张核心表创建

**Given** 应用首次启动（SQLite 数据库文件不存在）  
**When** `main.rs` 调用 `sqlx::migrate!("src-tauri/src/db/migrations").run(&pool).await`  
**Then** 数据库文件 `app_data.db` 在指定路径创建  
**And** 以下 12 张表全部存在（11 张核心表 + system_settings）：

| 表名 | 主键 | 关键约束 |
|------|------|----------|
| `assets` | `id` INTEGER AUTOINCREMENT | `file_type` CHECK, `mount_id` FK |
| `aigc_meta` | `id` INTEGER AUTOINCREMENT | `asset_id` UNIQUE FK CASCADE |
| `ai_service_configs` | `id` TEXT | `enabled` DEFAULT 1 |
| `ai_service_keys` | `id` TEXT | `service_id` FK CASCADE |
| `tag_categories` | `key` TEXT | `scope` CHECK, `app_id` FK |
| `tags` | `id` INTEGER AUTOINCREMENT | `category_key` FK, UNIQUE(category_key, name, scope) |
| `asset_tags` | `id` INTEGER AUTOINCREMENT | UNIQUE(asset_id, tag_id) |
| `aigc_tasks` | `id` TEXT | `status` CHECK, `capability` CHECK |
| `pool_configs` | `id` TEXT | `pool_key` UNIQUE |
| `plugin_registry` | `id` TEXT | — |
| `storage_mounts` | `id` TEXT | `mount_type` CHECK |
| `system_settings` | `key` TEXT | — |

**And** 所有索引已创建（见 [schema.sql](../../../../contracts/schema.sql)）  
**And** SQLite 日志模式为 WAL（`PRAGMA journal_mode=WAL`）

**验收标准**:
- `cargo test` 包含 migration 集成测试，验证所有表存在
- 再次启动不会重复创建表（幂等）
- 手动删除某表后重启 → migration 不会自动修复（SQLx 行为），需要手动回滚

---

### 场景 3: 插件注册流程 — 从发现到侧边栏菜单

**Given** 应用已启动，数据库已迁移  
**And** `src/plugins/demo-plugin/` 目录存在，包含有效的 `manifest.json`：
```json
{
  "id": "demo-plugin",
  "name": "Demo 插件",
  "version": "1.0.0",
  "platform_version": ">=3.0.0",
  "entry": "index.tsx",
  "permissions": ["assets:read", "tasks:create"],
  "tag_dimensions": [
    { "key": "demo_type", "name": "Demo 类型", "parent": null,
      "preset_values": ["类型A", "类型B"] }
  ],
  "ui_contributions": {
    "sidebar_menu": { "label": "Demo 插件", "icon": "box", "order": 10 },
    "routes": ["/plugins/demo-plugin/*"]
  }
}
```
**When** PluginRegistry 扫描 `src/plugins/` 目录  
**Then** `plugin_registry` 表中新增一行：
- `id` = `"demo-plugin"`
- `enabled` = `0`（默认禁用，需用户手动启用）
- `manifest_json` = manifest.json 完整内容
- `version` = `"1.0.0"`

**When** 用户通过 `POST /api/v1/plugins/demo-plugin/enable` 启用插件  
**Then** `plugin_registry.enabled` 更新为 `1`  
**And** `tag_categories` 表新增一行：
- `key` = `"demo_type"`
- `scope` = `"app"`
- `app_id` = `"demo-plugin"`
**And** `tags` 表新增两行（preset_values）：
- `(category_key="demo_type", name="类型A", scope="app")`
- `(category_key="demo_type", name="类型B", scope="app")`
**And** 前端 `pluginStore` 收到更新通知  
**And** 侧边栏菜单新增 "Demo 插件" 条目（图标: `box`，排序: 10）  
**And** React Router 注册路由 `/plugins/demo-plugin/*`

**验收标准**:
- 放入 demo 插件目录 → 重启应用 → `GET /api/v1/plugins` 返回该插件（enabled=false）
- `POST /api/v1/plugins/demo-plugin/enable` → 侧边栏出现菜单
- `POST /api/v1/plugins/demo-plugin/disable` → 侧边栏菜单消失，但数据保留
- 标签维度和预置值正确写入数据库

---

## 4. Invariants（不变量）

### Invariant 1: 零侵入 — 不修改 Tauri 默认模板的核心结构

**约束**: 01 在 00 创建的 Tauri 模板基础上**扩展**，不重写 `main.rs` / `lib.rs`。

**检查点**:
- `main.rs` 保留 Tauri 默认的 `tauri::Builder` 结构，新增 Axum server 在独立 Tokio task 中启动
- `lib.rs` 保留 Tauri 默认的 `run()` 函数签名，新增 `AppState` 类型导出
- 删除 `main.rs` 或 `lib.rs` 中任何 Tauri 模板原有的 `#[cfg(test)]` 或注释即视为违规

**验证方法**: 对比 00 产出的 `main.rs` / `lib.rs`（Git diff），确认只有新增代码，无删除或重写。

---

### Invariant 2: Migration 与 schema.sql 1:1 一致

**约束**: `src-tauri/src/db/migrations/` 中的 SQL 文件必须与 [contracts/schema.sql](../../../../contracts/schema.sql) 完全一致。schema.sql 是权威来源。

**检查点**:
- 12 个 migration 文件的 DDL 与 schema.sql 中对应表定义逐字一致
- 索引定义完全匹配
- FOREIGN KEY 约束完全匹配（含 ON DELETE 行为）
- 任何 schema.sql 的变更必须先更新 migration 文件，反之不可

**验证方法**: 自动化 diff 脚本（未来 CI），或手动 `diff <(cat migrations/*.sql | grep -v '^--') <(cat contracts/schema.sql | grep -v '^--')`

---

### Invariant 3: 测试铁律 — 前端测试 + Rust 集成测试非空

**约束**: 每个前端共享模块（api-client / events / stores）和每个 Rust API handler 必须有对应的非空测试文件，不可仅有骨架占位。

**检查点**:
- **前端**：`src/shared/__tests__/` 下至少存在以下非空测试文件（每个 ≥ 3 个可执行的 test case）：
  - `api-client.contract.test.ts` — ApiClient 契约测试
  - `events.contract.test.ts` — EventBus 契约测试
  - `pluginStore.contract.test.ts` — Zustand store 契约测试
- **Rust 集成测试**：`src-tauri/tests/` 下至少存在以下独立测试文件（每个 ≥ 3 个可执行的 test case）：
  - `health_contract_test.rs` — Health API 集成测试
  - `plugin_api_contract_test.rs` — Plugin API 集成测试
  - `migration_contract_test.rs` — Migration 契约测试
- 所有 `#[ignore]` / `test.skip()` 标记必须在 DoD 前全部移除
- 执行 `cargo test` 和 `npx vitest run` 必须全绿

**量化门禁**:
- 前端测试文件 ≥ **8 个**（含 ApiClient 9 个 test case + EventBus 6 个 + pluginStore 4 个 + layoutStore 2 个 + useHealth 2 个 + usePlugin 2 个 + PluginManager 渲染 2 个 + Sidebar 渲染 2 个）
- Rust 集成测试文件 ≥ **5 个**（health_contract_test + plugin_api_contract_test + migration_contract_test + pool_contract_test + error_contract_test）

**验证方法**: `npx vitest run --reporter=verbose` 统计通过数；`cargo test --test '*'` 统计集成测试文件数。

---

### Invariant 4: 零硬编码 — 端口/地址/密钥必须可配置

**约束**: 所有网络地址、端口号、数据库路径、日志路径等运行时参数必须通过 `AppConfig` 读取，禁止在代码中硬编码。

**检查点**:
- Axum 监听地址必须来自 `AppConfig.server.host` 和 `AppConfig.server.port`，不得出现 `127.0.0.1:18080` 字面量
- 数据库路径必须来自 `AppConfig.database.path`
- 日志目录必须来自 `AppConfig.logging.dir`
- 插件扫描目录必须来自 `AppConfig.plugins.dir`
- `config.toml` 和环境变量 `APP_SERVER__PORT` 可覆盖端口

**验证方法**: `grep -rn "18080\|127.0.0.1:18080" src-tauri/src/` 在 lib.rs / main.rs 中应无匹配（仅 config.rs 的默认值函数中允许出现）。

---

## 5. ASCII 原型

### 5.0 设计系统与组件规范

> 本节定义 01-scaffold-foundation 前端 UI 的设计系统基础。所有页面和组件应遵循以下规范。

#### 5.0.1 主题策略：Dark Mode (OLED) + 浅色模式

| 维度 | 值 |
|------|-----|
| 默认主题 | **Dark Mode (OLED)** — 深黑背景 `#020617`，高对比度 |
| 实现方案 | Tailwind `dark:` variant + shadcn `next-themes`（`ThemeProvider`） |
| 切换方式 | 用户通过设置面板切换 dark/light/system |
| 设计 Token | 见下方 |

**设计 Token（核心）**：

| Token | Dark (默认) | Light | Tailwind Class |
|-------|------------|-------|-----------------|
| 背景主色 | `#020617` | `#FFFFFF` | `bg-slate-950` / `bg-white` |
| 卡片/面板背景 | `#0F172A` | `#F8FAFC` | `bg-slate-900` / `bg-slate-50` |
| 边框 | `#1E293B` | `#E2E8F0` | `border-slate-800` / `border-slate-200` |
| 正文 | `#F8FAFC` | `#0F172A` | `text-slate-50` / `text-slate-900` |
| 次要文本 | `#94A3B8` | `#64748B` | `text-slate-400` / `text-slate-500` |
| CTA / 主操作 | `#22C55E` | `#16A34A` | `text-green-500` / `text-green-600` |
| 主色 (Primary) | `#0F172A` | `#3B82F6` | `bg-slate-900` / `bg-blue-500` |
| 错误/危险 | `#EF4444` | `#DC2626` | `text-red-500` / `text-red-600` |
| 微光晕效果 | `text-shadow: 0 0 8px rgba(34,197,94,0.4)` | 无（dark only） | Tailwind 自定义 utility |

**实现要点**：
- `next-themes` 的 `<ThemeProvider>` 包裹在 `App.tsx` 根层级
- 组件中使用 `dark:` variant 处理双主题样式，无需硬编码颜色
- `tailwind.config` 中扩展 `colors` 和自定义 `textShadow` utility
- 用户偏好存储在 `localStorage`（`next-themes` 默认行为），后续可迁移到 `system_settings` 表

#### 5.0.2 字体规范

| 用途 | 字体 | CSS Font Family | Tailwind 配置 |
|------|------|-----------------|---------------|
| 标题 (h1-h6) | **Fira Code** | `'Fira Code', monospace` | `fontFamily.mono` |
| 正文 / UI 文案 | **Fira Sans** | `'Fira Sans', sans-serif` | `fontFamily.sans` |
| 代码块 / 行内代码 | **Fira Code** | `'Fira Code', monospace` | `fontFamily.mono` |

**Tailwind 配置示例**：
```js
// tailwind.config.js
theme: {
  extend: {
    fontFamily: {
      sans: ['Fira Sans', 'sans-serif'],
      mono: ['Fira Code', 'monospace'],
    },
  },
}
```

**加载方式**：通过 Google Fonts 或 `@fontsource` npm 包（`@fontsource/fira-code` + `@fontsource/fira-sans`）在 `main.tsx` 中引入。

#### 5.0.3 空态占位统一标准

所有占位页面（Home、PluginsPage、PluginPage 等）在无数据时应遵循统一空态模式：

```
┌──────────────────────────────────────────────────────┐
│                                                      │
│                    [插画/图标]                         │
│                                                      │
│                 暂无 [资源类型]                        │
│                                                      │
│            [引导性描述文案，告知用户如何获取数据]        │
│                                                      │
│               [CTA 按钮 — 引导操作]                    │
│                                                      │
└──────────────────────────────────────────────────────┘
```

**组件要求**：
- 使用 shadcn `<Card>` 作为容器，居中展示
- 标题使用 `<h3>` + Fira Code 字体
- 描述文案使用 `<p>` + Fira Sans + `text-slate-400`
- CTA 按钮使用 shadcn `<Button>`（`variant="default"` 或 `variant="outline"`）
- 图标使用 `lucide-react` 对应图标（如 `PackageOpen`、`Plug`、`FolderOpen`）

**各页面空态示例**：

| 页面 | 标题 | 描述 | CTA |
|------|------|------|-----|
| Home (`/`) | 欢迎使用 AIGC Media Hub | 选择一个功能模块开始使用，或从侧边栏导航到插件 | [快速入门] |
| PluginManager (无插件) | 暂无插件 | 将插件目录放入 `src/plugins/` 后点击扫描 | [🔄 扫描插件] |
| PluginPage (未启用) | 插件未启用 | 请在插件管理中启用该插件后访问 | [前往插件管理] |
| PluginPage (无内容) | 暂无内容 | 该插件尚未产生任何内容 | — |

#### 5.0.4 shadcn/ui 组件约定

本 spec 中所有 UI 组件均基于 shadcn/ui（React 19 + Tailwind 4），已在 00-base-prepare 中初始化。关键组件映射：

| UI 元素 | shadcn 组件 | 备注 |
|---------|------------|------|
| 侧边栏 | `<Sidebar>` + `<SidebarProvider>` + `<SidebarTrigger>` + `<SidebarContent>` + `<SidebarMenu>` + `<SidebarMenuItem>` | shadcn sidebar block |
| 数据表格 | `<Table>` + `<TableHeader>` + `<TableBody>` + `<TableRow>` + `<TableCell>` | — |
| 开关 | `<Switch>` | `checked` + `onCheckedChange` |
| 按钮 | `<Button>` | `variant` 支持 default/outline/ghost/destructive |
| 卡片 | `<Card>` + `<CardHeader>` + `<CardContent>` | 用于空态占位、详情面板 |
| 输入框 | `<Input>` | 搜索框等 |

### 5.1 插件管理页面 — PluginManager

> **组件映射**: 表格使用 shadcn `<Table>` / `<TableHeader>` / `<TableBody>` / `<TableRow>` / `<TableCell>`；操作列使用 shadcn `<Switch>`（`checked` + `onCheckedChange`）；搜索框使用 shadcn `<Input>`；按钮使用 shadcn `<Button>`。

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ [🏠资产] [🤖AI服务] [📋任务] [🏷标签] [🔌插件] [⚙设置]                         │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌─ 插件管理 ──────────────────────────────────────────────────────────────┐ │
│  │                                                                         │ │
│  │  ┌──────────────────────────────────────────────────────────────────┐  │ │
│  │  │ 🔍 搜索插件...                                    [🔄 重新扫描]   │  │ │
│  │  └──────────────────────────────────────────────────────────────────┘  │ │
│  │                                                                         │ │
│  │  ┌─ [shadcn <Table>] ────────────────────────────────────────────────┐  │ │
│  │  │ 插件名称          │ 版本   │ 状态     │ 权限              │ 操作  │  │ │
│  │  ├──────────────────────────────────────────────────────────────────┤  │ │
│  │  │ 📦 Demo 插件       │ 1.0.0  │ ⬤ 已启用 │ assets:read       │ ⬤──  │  │ │
│  │  │ demo-plugin        │        │          │ tasks:create      │ 禁用 │  │ │
│  │  │                    │        │          │                   │[shadcn│  │ │
│  │  │                    │        │          │                   │<Switch>│ │ │
│  │  ├──────────────────────────────────────────────────────────────────┤  │ │
│  │  │ 📦 剧本创作台       │ 1.0.0  │ ◉ 已禁用 │ assets:read       │ ◉──  │  │ │
│  │  │ drama-bench        │        │          │ tasks:create      │ 启用 │  │ │
│  │  │                    │        │          │ tags:read/write   │[shadcn│  │ │
│  │  │                    │        │          │                   │<Switch>│ │ │
│  │  ├──────────────────────────────────────────────────────────────────┤  │ │
│  │  │ 📦 视频编辑器       │ 0.9.0  │ ⬤ 已启用 │ assets:read/write │ ⬤──  │  │ │
│  │  │ video-editor       │        │          │ tasks:create      │ 禁用 │  │ │
│  │  │                    │        │          │ tags:read         │[shadcn│  │ │
│  │  │                    │        │          │                   │<Switch>│ │ │
│  │  ├──────────────────────────────────────────────────────────────────┤  │ │
│  │  │ 📦 无限画布         │ 2.1.0  │ ⚠ 错误   │ assets:read       │ ⚠──  │  │ │
│  │  │ infinite-canvas    │        │ manifest │ tasks:create      │ 详情 │  │ │
│  │  │                    │        │ 解析失败  │                   │[shadcn│  │ │
│  │  │                    │        │          │                   │<Button>│ │ │
│  │  └──────────────────────────────────────────────────────────────────┘  │ │
│  │                                                                         │ │
│  │  ┌─ Demo 插件 · 详情 ─────────────────────────────────────────────────┐ │ │
│  │  │                                                                    │ │ │
│  │  │  描述: 用于验证插件系统的 Demo 插件                                 │ │ │
│  │  │  平台要求: >=3.0.0                                                 │ │ │
│  │  │  入口: index.tsx                                                   │ │ │
│  │  │  数据目录: ~/.aigc-media-hub/plugins/demo-plugin/                   │ │ │
│  │  │                                                                    │ │ │
│  │  │  标签维度:                                                         │ │ │
│  │  │    · demo_type (Demo 类型): 类型A, 类型B                           │ │ │
│  │  │                                                                    │ │ │
│  │  │  UI 贡献:                                                          │ │ │
│  │  │    · 侧边栏菜单: "Demo 插件" (icon: box, order: 10)               │ │ │
│  │  │    · 路由: /plugins/demo-plugin/*                                  │ │ │
│  │  │                                                                    │ │ │
│  │  │  安装时间: 2026-07-06 14:30:00                                     │ │ │
│  │  │  更新时间: 2026-07-06 14:30:00                                     │ │ │
│  │  │                                                                    │ │ │
│  │  │  [启用] [禁用] [重置插件数据...]  ← [shadcn <Button>]              │ │ │
│  │  └────────────────────────────────────────────────────────────────────┘ │ │
│  │                                                                         │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
│                                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│ 🟢 已连接 │ 插件 4 │ 已启用 2 │ 已禁用 1 │ 错误 1                             │
└──────────────────────────────────────────────────────────────────────────────┘
```

**交互说明**:

| 操作 | 触发方式 | 预期行为 | shadcn 组件 |
|------|----------|----------|-------------|
| 搜索 | 输入框键入 | 前端过滤，按 id/name 模糊匹配 | `<Input>` |
| 重新扫描 | 点击按钮 | `POST /api/v1/plugins/rescan` → 重新扫描 `src/plugins/` → 刷新列表 | `<Button>` |
| 启用/禁用 | 点击行内开关 | `POST /api/v1/plugins/:id/enable` 或 `/disable` → 更新状态 → 侧边栏实时更新 | **`<Switch>`**（`checked` + `onCheckedChange`） |
| 查看详情 | 点击行 | 下方详情面板展开，显示 manifest 完整信息 | `<TableRow>` onClick |
| 重置数据 | 详情面板按钮 | 二次确认弹窗 → 清空数据目录 + 删除 scope=app:{id} 标签 | `<Button variant="destructive">` |

---

### 5.2 侧边栏动态菜单 — 插件启用后

> **组件映射**: 使用 shadcn `<Sidebar>` block（`<SidebarProvider>` + `<SidebarTrigger>` + `<SidebarContent>` + `<SidebarMenu>` + `<SidebarMenuItem>`）。00-base-prepare 已创建基础 Sidebar 组件，01 在其基础上扩展动态插件菜单项。

```
┌────────────────────┐
│  [shadcn <Sidebar>] │  ← 外层 <SidebarProvider> 包裹 AppShell
│                    │
│  🏠 资产浏览       │  ← 平台固定菜单（00 已创建）
│  🤖 AI 服务        │     → shadcn <SidebarMenuItem>
│  📋 任务队列       │
│  🏷 标签管理       │
│  🔌 插件管理       │
│ ────────────────── │  ← 分隔线 (<SidebarSeparator>)
│  📦 Demo 插件      │  ← ★ 01 新增：动态插件菜单
│  📦 视频编辑器     │  ← ★ 从 pluginStore.enabledPlugins 渲染
│ ────────────────── │     每个插件 → <SidebarMenuItem>
│  ⚙ 设置           │  ← 平台固定菜单
│                    │
│  [<SidebarTrigger>]│  ← 折叠/展开触发器
└────────────────────┘

行为：
  - 分隔线以上：平台固定菜单（始终显示），通过 <SidebarMenu> 渲染
  - 分隔线以下：已启用插件的菜单项，按 manifest.ui_contributions.sidebar_menu.order 排序
  - 每个插件菜单项 = <SidebarMenuItem> + lucide-react 图标 + NavLink
  - 点击插件菜单 → React Router 导航到 /plugins/{id}
  - 插件禁用 → pluginStore 更新 → <SidebarMenu> 重新渲染，菜单项即时移除
  - <SidebarTrigger> 控制折叠/展开，默认展开
```

**数据流**:
```
PluginRegistry::enable(id)
  → DB: UPDATE plugin_registry SET enabled=1
  → broadcast channel: PluginEnabled { plugin_id }
  → 前端 pluginStore: addEnabledPlugin(plugin)
  → [shadcn <Sidebar>] 订阅 pluginStore → <SidebarMenu> 重新渲染菜单列表
```

---

## 6. 关键实现决策

### 6.1 Axum 与 Tauri 共存策略

```
main.rs 启动流程:

1. Tauri Builder 初始化
2. 在 setup hook 中:
   a. tracing_init::init() — 初始化日志系统
   b. AppConfig::load() — figment 四层配置
   c. SqlitePool::connect() — 数据库连接池 + WAL 模式
   d. sqlx::migrate!() — 执行 migration
   e. PluginRegistry::new(pool) — 扫描插件
   f. 构建 Axum Router（health + plugins 路由）
   g. tokio::spawn 启动 Axum server (监听 127.0.0.1:18080)
   h. 将 AppState 注入 Tauri 状态管理
3. Tauri 窗口创建 + 前端加载
```

**关键约束**: Axum 与 Tauri 共享同一个 Tokio 运行时（ADR-002），零额外开销。Axum 绑定 `127.0.0.1`（仅本地），不对外暴露。

### 6.2 依赖版本锁定

参见 [scaffold-roadmap.md §0 依赖清单](../../../../scaffold-roadmap.md)：

| Crate | 版本 | 关键 feature |
|-------|------|-------------|
| axum | 0.8 | macros |
| sqlx | 0.8 | runtime-tokio, sqlite, migrate |
| figment | 0.10 | json, toml, env |
| tracing-subscriber | 0.3 | env-filter, json |
| thiserror | 2 | — |
| tower-http | 0.6 | cors, trace, timeout, limit |

### 6.3 前端依赖版本

| Package | 版本 | 来源 |
|---------|------|------|
| react | ^19.0.0 | 00 已安装 |
| react-router-dom | ^7.0.0 | 00 已安装 |
| zustand | ^5.0.0 | 00 已安装 |
| @tanstack/react-query | ^5.0.0 | 00 已安装 |
| lucide-react | ^0.400.0 | 00 已安装 |

> 01 不新增前端 npm 依赖。所有前端能力基于 00 已有的依赖实现。

---

## 7. 数据流图

### 7.1 应用启动全流程

```
                    ┌──────────────────────────────────┐
                    │        cargo tauri dev            │
                    └──────────────┬───────────────────┘
                                   │
                    ┌──────────────▼───────────────────┐
                    │  Tauri Builder::default()         │
                    │    .setup(|app| { ... })          │
                    └──────────────┬───────────────────┘
                                   │
            ┌──────────────────────┼──────────────────────┐
            ▼                      ▼                      ▼
   ┌────────────────┐   ┌────────────────┐   ┌────────────────────┐
   │ tracing_init() │   │ AppConfig::load│   │ SqlitePool::connect│
   │ (日志系统)      │   │ (figment 4层)  │   │ (SQLite WAL 模式)  │
   └────────────────┘   └────────────────┘   └────────┬───────────┘
                                                      │
                                           ┌──────────▼───────────┐
                                           │ sqlx::migrate!()      │
                                           │ (12 个 migration 文件) │
                                           └──────────┬───────────┘
                                                      │
                                           ┌──────────▼───────────┐
                                           │ PluginRegistry::scan()│
                                           │ → INSERT/UPDATE       │
                                           │   plugin_registry     │
                                           └──────────┬───────────┘
                                                      │
                         ┌────────────────────────────┼──────────────────────┐
                         ▼                            ▼                      ▼
              ┌──────────────────┐        ┌──────────────────┐   ┌──────────────────┐
              │ Axum Router 构建  │        │ AppState 注入     │   │ Tauri 窗口创建    │
              │ /api/v1/health   │        │ Tauri manage()    │   │ 前端 SPA 加载     │
              │ /api/v1/plugins  │        └──────────────────┘   └──────────────────┘
              └────────┬─────────┘
                       │
              ┌────────▼─────────┐
              │ tokio::spawn     │
              │ axum::serve()    │
              │ 127.0.0.1:18080  │
              └──────────────────┘
```

### 7.2 插件启用 → 前端更新

```
POST /api/v1/plugins/:id/enable
    │
    ▼
PluginRegistry::enable(id)
    │
    ├── DB: UPDATE plugin_registry SET enabled=1
    ├── DB: INSERT tag_categories (manifest.tag_dimensions)
    ├── DB: INSERT tags (preset_values)
    │
    └── broadcast::send(PluginEnabled { plugin_id })
            │
            ▼
    ┌───────────────────────────────┐
    │ pluginStore (Zustand)         │
    │  ├── enabledPlugins 更新      │
    │  └── 触发订阅组件重渲染       │
    └───────────┬───────────────────┘
                │
    ┌───────────┼───────────────┐
    ▼           ▼               ▼
 [shadcn     PluginPage     Router
 <Sidebar>]  路由可用      动态注册
 新增菜单
 (<SidebarMenuItem>)
```

---

## 8. 错误码定义

### 8.1 AppError 四级分类

| 级别 | 说明 | HTTP 映射 |
|------|------|-----------|
| `Critical` | 系统级故障（DB 断开、文件系统不可写） | 500 |
| `Error` | 业务错误（资源不存在、权限不足） | 400/403/404 |
| `Warning` | 可恢复警告（重试建议、降级） | 200 + warning 字段 |
| `Info` | 调试信息（仅日志，不返回客户端） | 不暴露 |

### 8.2 01 涉及的错误码

| 错误码 | 级别 | HTTP | 场景 |
|--------|------|------|------|
| 100001 | Error | 500 | 数据库连接失败 |
| 100002 | Error | 500 | Migration 执行失败 |
| 100003 | Critical | 500 | 配置文件加载失败 |
| 501001 | Error | 404 | 插件目录不存在或无 manifest |
| 501002 | Error | 403 | 插件未启用 |
| 501003 | Error | 400 | manifest JSON Schema 校验失败 |
| 501005 | Error | 400 | platform_version 不兼容 |
| 501006 | Error | 409 | 重复启用/禁用 |

---

## 9. E2E 测试清单

| 编号 | 测试场景 | 验证点 |
|------|----------|--------|
| E2E-01 | 应用启动 → health check | `curl /api/v1/health` 返回 200 + `{ status: "ok" }` |
| E2E-02 | 首次启动 → 数据库迁移 | 12 张表全部存在；再次启动幂等 |
| E2E-03 | 插件扫描 → 启用 → 侧边栏菜单 | demo 插件放入 `src/plugins/` → 重启 → `POST enable` → 侧边栏出现菜单项 |
| E2E-04 | 插件启用 → 标签维度创建 | 检查 `tag_categories` 和 `tags` 表新增数据，scope 正确 |
| E2E-05 | 插件禁用 → 侧边栏移除 | `POST disable` → 菜单项消失，数据保留 |
| E2E-06 | 前端 api-client 调用 health | `@shared/api-client` 的 `get('/api/v1/health')` 返回正确类型 |

---

## 10. 边界情况与降级策略

| 场景 | 处理方式 |
|------|----------|
| `src/plugins/` 目录不存在 | 创建空目录，PluginRegistry 返回空列表，不报错 |
| manifest.json 格式错误 | 跳过该插件，记录 WARNING 日志，不阻塞启动 |
| manifest.platform_version 不兼容 | 跳过该插件，`GET /api/v1/plugins` 返回 status="incompatible" |
| 数据库文件损坏 | `sqlx::migrate!` 失败 → 应用启动失败 → 提示用户检查/备份 |
| 端口 18080 被占用 | Axum 监听地址来自 `AppConfig.server.host:port`（默认 `127.0.0.1:18080`）→ 用户可通过 `config.toml` 或环境变量 `APP_SERVER__PORT` 修改端口；代码中不硬编码地址字面量（Invariant 4） |
| 插件目录被手动删除（运行时） | PluginRegistry 不实时监控文件系统；下次 rescan 或重启时清理 |
| 前端 api-client 调后端失败 | 返回 ApiRequestError，含 requestId 用于日志关联 |

---

## 11. 完成标准（DoD）

1. `cargo check` + `tsc --noEmit` 零 errors
2. `sqlx::migrate!` 全部 12 张表创建成功，与 schema.sql 1:1 一致
3. `GET /api/v1/health` 返回 `{ "status": "ok", "version": "...", "db_connected": true }`
4. `RUST_LOG=debug cargo tauri dev` 日志正常输出到 stdout + 文件
5. demo 插件放入 `src/plugins/` → 启用 → 侧边栏出现对应菜单
6. 不修改 00 创建的 `main.rs` / `lib.rs` 核心结构（仅新增代码）
7. 所有 BDD 场景可手动验证通过
8. `docs/specs/changes/01-scaffold-foundation/.state-card.md` 状态更新为 spec ✅

### 11.1 测试覆盖率门禁（V9.3 铁律 12/13）

9. **前端测试 ≥ 8 个非空测试文件**，每个至少含 2 个可执行 test case：
   - `src/shared/__tests__/api-client.contract.test.ts` — ≥ 3 test cases（GET/POST/错误处理/超时/X-Plugin-ID）
   - `src/shared/__tests__/events.contract.test.ts` — ≥ 3 test cases（on/emit/off/错误隔离）
   - `src/shared/__tests__/pluginStore.contract.test.ts` — ≥ 2 test cases（setPlugins/updatePlugin/selectors）
   - `src/shared/__tests__/layoutStore.contract.test.ts` — ≥ 2 test cases（toggle sidebar/bottomPanel）
   - `src/shared/__tests__/useHealth.contract.test.ts` — ≥ 2 test cases（loading/success/error）
   - `src/shared/__tests__/usePlugin.contract.test.ts` — ≥ 2 test cases（fetch/toggle）
   - `src/components/plugins/__tests__/PluginManager.test.tsx` — ≥ 2 test cases（渲染/空态）
   - `src/components/layout/__tests__/Sidebar.test.tsx` — ≥ 2 test cases（固定菜单渲染/动态插件菜单）

10. **Rust 集成测试 ≥ 5 个独立文件**，每个至少含 2 个可执行 test case：
    - `tests/health_contract_test.rs` — ≥ 2 test cases（ok + degraded）
    - `tests/plugin_api_contract_test.rs` — ≥ 5 test cases（CRUD + toggle + dimensions + 404/409）
    - `tests/migration_contract_test.rs` — ≥ 3 test cases（12 表存在 + WAL + FK）
    - `tests/pool_contract_test.rs` — ≥ 2 test cases（WAL 验证 + FK 验证）
    - `tests/error_contract_test.rs` — ≥ 4 test cases（Critical→500 / Error→指定状态码 / Warning→200 / Info→500）

11. 所有 `#[ignore]` 和 `test.skip()` 标记已移除，`cargo test` 和 `npx vitest run` 全绿

### 11.2 零硬编码门禁（V9.3 铁律 14）

12. Axum 监听地址来自 `AppConfig.server.host:port`，`lib.rs` / `main.rs` 中不出现硬编码的 `127.0.0.1:18080`
13. 数据库路径来自 `AppConfig.database.path`
14. 日志目录来自 `AppConfig.logging.dir`

### 11.3 PluginRegistry 契约门禁

15. `GET /api/v1/plugins/:id` 返回的 `PluginDetail.manifest_json` 必须为完整 JSON 对象（不可为 `null`）
16. `PluginRegistry.get(id)` 方法必须从 `plugin_registry` 表读取 `manifest_json` 列并解析为 `serde_json::Value`，不可返回 `null`

---

## 12. Out of Scope（供 Reviewer N/A 预声明验证）

> 本节明确列出本阶段不适用的检查项。Reviewer 在评估时可据此标记为 **N/A（不适用）**。

| 编号 | 检查项 | 排除理由 | 将在哪个 Change 做 |
|------|--------|----------|-------------------|
| OOS-01 | E2E 测试（Playwright/Cypress） | 待模块功能就绪后统一建立 | `06-mvp-integration` |
| OOS-02 | 性能基准测试（criterion） | Phase 0 只搭骨架，无性能敏感路径 | `06-mvp-integration` |
| OOS-03 | iframe 沙箱隔离 | Phase 3 预留方案，01 无实际插件组件加载 | 后续 change |
| OOS-04 | 插件组件的 React.lazy 动态加载 | 01 仅路由占位 + PluginPage 信息展示，不加载插件组件 | `03-ai-services` 或后续 |
| OOS-05 | 标签系统的完整 CRUD API | 01 仅创建 tag_categories + tags 表，API 由后续 change 提供 | `05-tag-system` |
| OOS-06 | 资产管理的扫描/元数据/缩略图 | 01 仅创建 assets 表 | `02-asset-management` |
| OOS-07 | AI 服务端点管理 / Key 轮询 | 01 仅创建 ai_service_configs + ai_service_keys 表 | `03-ai-services` |
| OOS-08 | AIGC 任务队列状态机 / SSE 事件流 | 01 仅创建 aigc_tasks 表 + SSE 路由骨架 | `04-task-queue` |
| OOS-09 | 用户认证 / 权限中间件 | 桌面单用户应用，Phase 0 无认证需求 | 后续（如需要） |
| OOS-10 | CI/CD 流水线配置 | 本地开发阶段，CI 配置待项目稳定后添加 | `06-mvp-integration` |
| OOS-11 | config.toml 的完整文档化（所有字段说明） | 01 仅提供默认 config.toml 和代码默认值 | `06-mvp-integration` |
| OOS-12 | 前端 visual regression 测试 | 视觉回归测试需 UI 稳定后 | `06-mvp-integration` |
| OOS-13 | 数据库备份/恢复 | Phase 0 数据量极小，暂无需求 | `06-mvp-integration` |
| OOS-14 | 国际化 (i18n) | Phase 0 仅中文 UI | 后续（如需要） |
| OOS-15 | 插件热加载（文件系统监听） | 01 仅支持手动 rescan / 重启扫描 | `03-ai-services` 或后续 |

> **使用方式**: Reviewer 在对 01-scaffold-foundation 进行 review 时，上述 OOS 项无需检查，直接标记 N/A。若发现未列出的缺失项，应与 spec author 协商是否需要补充到本表或纳入 scope。

---

## 13. 参考文档索引

| 文档 | 涉及内容 |
|------|----------|
| [ARCHITECTURE.md §1](../../../../ARCHITECTURE.md) | 总体架构 + 插件体系设计 |
| [ARCHITECTURE.md §2.1](../../../../ARCHITECTURE.md) | 前端 UI 布局 + Sidebar |
| [ARCHITECTURE.md §4.2](../../../../ARCHITECTURE.md) | @shared/ 共享模块设计 |
| [adr.md](../../../../adr.md) | ADR-001~004, ADR-008, ADR-010~011, ADR-015~016 |
| [contracts/schema.sql](../../../../contracts/schema.sql) | 12 张表 DDL 权威来源 |
| [contracts/manifest-schema.json](../../../../contracts/manifest-schema.json) | 插件 manifest JSON Schema |
| [modules/00-plugin-system.md](../../../../modules/00-plugin-system.md) | 插件系统完整设计 |
| [modules/05-shared-module.md](../../../../modules/05-shared-module.md) | @shared/ 共享模块设计 |
| [scaffold-roadmap.md §0.1-§0.3](../../../../scaffold-roadmap.md) | 详细任务拆解 + 依赖清单 |
| [00-base-prepare](../00-base-prepare/) | 前置 change：Tauri 项目骨架 |
