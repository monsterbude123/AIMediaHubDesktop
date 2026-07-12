# v3.0 基础框架脚手架 & MVP 实施路线图

> **版本**: v3.0.0-alpha.23  
> **日期**: 2026-07-09  
> **同步状态**: 依赖清单与 [ARCHITECTURE.md](ARCHITECTURE.md) 对齐，数据库定义见 [contracts/schema.sql](contracts/schema.sql)，质量体系见 [test-plan/quality-gating.md](test-plan/quality-gating.md)  
> **最新变更**: DOC SYNC #4（10-app-shell C15 增量批次 — Workbench 布局 4 个回归 Bug 修复的 spec/contract/closure 文档补写）。阶段 1b 标记更新为「C15 增量批次 — 文档/Contract/闭环补写完成 — 2026-07-09」，新增 1b.14 C15 任务表 + 4 个核心术语（`WorkbenchTabBar.leafScope` / `SplitResizeHandle.containerSizeRef` / `FlexContainerHint` / `GlobalTabBarCondition`）+ 4 个 INV-LAYOUT-01~04。

---

## 0. 依赖清单 — Cargo.toml

```toml
[dependencies]
# 核心
tauri = { version = "2", features = ["protocol-asset"] }
axum = { version = "0.8", features = ["macros"] }
tokio = { version = "1", features = ["full"] }
tower = "0.5"
tower-http = { version = "0.6", features = ["cors", "trace", "timeout", "limit", "compression-gzip"] }

# 数据库
sqlx = { version = "0.8", features = ["runtime-tokio", "sqlite", "chrono", "migrate"] }

# 序列化
serde = { version = "1", features = ["derive"] }
serde_json = "1"

# 日志 & 可观测性
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter", "json"] }
tracing-appender = "0.2"

# 配置管理
figment = { version = "0.10", features = ["json", "toml", "env"] }

# 错误处理
thiserror = "2"

# 工具
uuid = { version = "1", features = ["v4"] }
chrono = { version = "0.4", features = ["serde"] }
async-trait = "0.1"

# 加密 (API Key)
aes-gcm = "0.10"
base64 = "0.22"
rand = "0.8"
zeroize = { version = "1", features = ["derive"] }

# 文件扫描
walkdir = "2"

# 图片处理 (缩略图)
image = "0.25"

# HTTP 客户端 (调用外部 AI API)
reqwest = { version = "0.12", features = ["json", "stream", "socks"] }

# SHA256
sha2 = "0.10"

# SSE stream
async-stream = "0.3"
futures = "0.3"
tokio-stream = "0.1"

# 缓存
moka = { version = "0.12", features = ["future"] }

# 崩溃报告
human-panic = "2"

# Tauri 插件
tauri-plugin-dialog = "2"
tauri-plugin-fs = "2"
tauri-plugin-shell = "2"
tauri-plugin-updater = "2"
tauri-plugin-store = "2"
```

### React 前端依赖

```json
{
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "react-router-dom": "^7.0.0",
    "zustand": "^5.0.0",
    "@tanstack/react-query": "^5.0.0",
    "tailwindcss": "^4.0.0",
    "lucide-react": "^0.400.0"
  },
  "devDependencies": {
    "typescript": "^5.5.0",
    "vite": "^6.0.0",
    "@vitejs/plugin-react": "^4.0.0",
    "vitest": "^2.0.0",
    "@testing-library/react": "^16.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0"
  }
}
```

---

## 1. 新仓库初始化

```bash
# 创建 Tauri + React 项目
npm create tauri-app@latest aigc-media-hub -- --template react-ts
cd aigc-media-hub

# 安装前端依赖
npm install react-router-dom zustand @tanstack/react-query
npm install -D tailwindcss @tailwindcss/vite
npm install -D vitest @testing-library/react @testing-library/jest-dom jsdom
npm install lucide-react

# 初始化 shadcn/ui
npx shadcn@latest init
npx shadcn@latest add button card dialog input label select separator sheet skeleton table tabs textarea toast tooltip

# Rust 依赖 — 复制上方 Cargo.toml 到 src-tauri/Cargo.toml
```

---

## 2. MVP 实施路线图（详细任务拆解）

### 阶段 0: 项目脚手架 (3-5天)

> ✅ **阶段 0a 已完成** (00-base-prepare, 2026-07-06): 项目最小初始化 — Tauri v2 壳 + React 前端骨架 + shadcn/ui 组件封装 + AppShell 布局。  
> 📦 产出: 26 个 .tsx 文件，6 个占位页面（Home/Assets/AIServices/Tasks/Tags/Plugins），Tailwind v4 深色主题，Fira Code/Sans 字体，`@base-ui/react` UI 原语。  
> 🟢 **阶段 0b 已完成** (01-scaffold-foundation, 2026-07-06): Rust 后端骨架 + 全量 migration + 插件体系骨架。全流水线完成（contract → plan → code → review → doc-sync），Review 4.580/5 CONDITIONAL PASS。  
> 📦 产出: Rust 29 文件（config/db/migrations/models/services/api/utils）+ 前端 18 文件（shared/types/api-client/events/stores/hooks + components/plugins）。tsc 0 errors + vitest 34/34 通过。  
> 🟢 **阶段 0c 已完成** (07-diagnostic-feedback, 2026-07-06): 诊断反馈系统。全流水线完成（proposal → spec → contract → design → code → review → doc-sync），Review 8.875/10 APPROVED。E2E 验收通过（Chrome DevTools MCP 验证 5 场景，3 个问题已修复）。  
> 📦 产出: `src/support/feedback.ts` + `feedbackNotifier.ts` + `src/components/ErrorBoundary.tsx` + `src/pages/DiagnosticTestPage.tsx` + `src/pages/NotFoundPage.tsx` + `src-tauri/src/utils/error.rs` 增强 + `src/shared/api-client.ts` 增强（onApiError 注入）+ `.codebuddy/agents/bug-triage.md`。tsc 0 errors + vitest 62/62 通过 + cargo test 21/21 通过。

#### 0.1 后端基础骨架 🟢 已完成

| # | 任务 | 输出 | 验证 |
|---|------|------|------|
| 0.1.1 | 创建 Rust crate 目录结构 (api/db/services/models/utils/middleware) | 目录树 | `cargo check` 通过 |
| 0.1.2 | 实现 `config.rs` — 使用 figment 四层配置合并 | `AppConfig` 结构体 | 单元测试：环境变量覆盖 |
| 0.1.3 | 实现 `db/pool.rs` — SQLx SQLite 连接池 (WAL 模式) | `SqlitePool` | `sqlx::migrate!` 执行成功 |
| 0.1.4 | 实现 `db/migrations/` — **全部 11 张核心表**（见 [contracts/schema.sql](contracts/schema.sql) 权威定义） | SQL 文件 | `cargo test` 验证表结构 |
| 0.1.5 | 实现 `utils/error.rs` — AppError 枚举 (四级分类 + 错误码 + IntoResponse) | 统一错误处理 | 单元测试：HTTP 响应码 |
| 0.1.6 | 实现 `utils/tracing_init.rs` — tracing-subscriber + tracing-appender | 日志系统 | `RUST_LOG=debug cargo run` 输出日志 |
| 0.1.7 | 实现 `routes/health.rs` — `GET /api/v1/health` | JSON `{ status: "ok" }` | `curl localhost:18080/api/v1/health` |
| 0.1.8 | 实现 `models/common.rs` — ApiResponse<T>, Pagination | 通用响应类型 | 序列化测试 |

#### 0.2 前端基础骨架 🟢 已完成

| 0.2.1 | ✅ 配置 Vite + Tailwind + shadcn/ui | 前端基础设施 | `npm run dev` |
| 0.2.2 | 实现 `src/shared/api-client.ts` — HTTP 封装 | API 客户端 | 调用后端 health check |
| 0.2.3 | 实现 `src/shared/types/` — 与后端 DTO 对齐的类型 | 类型定义 | TS 编译通过 |
| 0.2.4 | ✅ 实现 `App.tsx` — 路由骨架 + AppShell | 可导航页面 | 页面切换正常 |
| 0.2.5 | 实现 Zustand stores 基础 | 状态管理 | TS 检查通过 |
| 0.2.6 | 实现 `src/shared/events.ts` — CustomEvent 事件总线 | 插件事件通知 | 事件订阅/发布测试 |

#### 0.3 插件体系骨架（必须 Phase 0！反馈 P0-2）🟢 已完成

| 0.3.1 | 创建 `plugin_registry` 表 + migration | 数据库 | cargo test |
| 0.3.2 | 实现 `PluginRegistry` (Rust 后端) — 扫描 + 解析 manifest | 插件发现 | 单元测试：解析 manifest |
| 0.3.3 | 实现 PluginRegistry API (`/api/v1/plugins`) | HTTP API | curl 测试 |
| 0.3.4 | ✅ 前端：路由占位 `/plugins` + 侧边栏插件菜单（PluginsPage 占位） | UI | 显示固定菜单 |
| 0.3.5 | 实现 `src/plugins/` 扫描 + manifest 解析 + 启用/禁用 | 完整生命周期 | 放入 demo 插件 → 侧边栏出现菜单 |

#### 0.4 诊断反馈系统 🟢 已完成

| # | 任务 | 输出 | 验证 |
|---|------|------|------|
| 0.4.1 | 实现 `src/support/feedback.ts` — 环形缓冲 + 去重 Map + 诊断包 build/serialize | 纯数据层 | vitest 8 tests |
| 0.4.2 | 实现 `src/support/feedbackNotifier.ts` — 三类归一化 + reportApiError/reportReactError/reportUnhandledRejection + installGlobalErrorCapture | 行为层 | vitest 8 tests |
| 0.4.3 | 实现 `src/components/ErrorBoundary.tsx` — React Class Component ErrorBoundary + ErrorFallback + GlobalErrorFallback | 视图层 | vitest 7 tests |
| 0.4.4 | 增强 `src/shared/api-client.ts` — `onApiError` 回调注入 + catch 块调用 | 解耦注入 | 契约测试 4 tests |
| 0.4.5 | 增强 `src-tauri/src/utils/error.rs` — `handle_json_rejection()` → 422 + field details | 后端增强 | cargo test 3 tests |
| 0.4.6 | 集成 `src/main.tsx` — 全局 ErrorBoundary + installGlobalErrorCapture + onApiError 注入 | 启动集成 | tsc 0 errors |

---

### 阶段 1: 资产管理 🟢 已完成 (5-7天)

> ✅ **阶段 1 已完成** (02-asset-management, 2026-07-06): 全流水线完成（contract → plan → code → review → doc-sync）。  
> 📦 产出: 后端 10 模块（models 4 + services 3 目录 + api 2 + scanner/thumbnail）+ 前端 16 组件 + 6 共享模块。  
> ✅ 241 tests pass（122 Rust + 23 contract + 119 frontend），0 failures，TypeScript 0 errors。  
> 🟢 DOC SYNC #2 完成（module doc 与 contracts + 代码完全对齐）。

| # | 任务 | 验证 | 状态 |
|---|------|------|:----:|
| 1.1 | `storage_mounts` + `assets` + `aigc_meta` 表 migration | `sqlx::migrate!` | 🟢 |
| 1.2 | 实现 `models/asset.rs` — AssetRow, AssetSummary, AssetDetail, AssetFileType | 序列化测试 | 🟢 |
| 1.3 | 实现 `services/storage/` — Storage trait + LocalStorage | 单元测试 | 🟢 |
| 1.4 | 实现 `services/scanner/metadata/png.rs` — PNG AIGC 元数据提取 | ComfyUI 生成图测试 | 🟢 |
| 1.5 | 实现 `services/scanner/metadata/video.rs` — 视频元数据 (ffprobe) | MP4 测试 | 🟢 |
| 1.6 | 实现 `services/scanner/metadata/audio.rs` — 音频元数据 (ffprobe) | MP3 测试 | 🟢 |
| 1.7 | 实现 `services/scanner/thumbnail.rs` — 缩略图生成 | 批量图片测试 | 🟢 |
| 1.8 | 实现 `services/scanner/mod.rs` — ScannerService (walkdir + 三级跳过 + 批量事务) | 1000文件扫描 | 🟢 |
| 1.9 | 实现 `api/assets.rs` + `api/storage_mounts.rs` — 11 REST 端点 + SSE | curl 测试 | 🟢 |
| 1.10 | 前端: 16 组件 (Gallery/Lightbox/Search/Filter/Favorites/Batch/...) | 组件测试 119 pass | 🟢 |
| 1.11 | 前端: 状态管理 (assetStore + useAssets/useAssetDetail/useScanProgress) | tsc 0 errors | 🟢 |

### 阶段 1a: 默认资产目录 ✅ 已完成 (0.5-1天) — ADDITIVE 03

> ✅ **阶段 1a 已完成** (03-default-asset-mount, 2026-07-06): 全流水线完成（proposal → spec → contracts → design → tasks → code → review）。  
> 📦 产出: 9 文件（2 新增 migration + 7 修改）。策略：方案 A（内联迁移 — 最小侵入），对 02 C1 StorageMount 做 ADDITIVE 增量。  
> ✅ Review 4.43/5.0 B级。52 后端 tests + 45 前端 tests pass。

| # | 任务 | 验证 | 状态 |
|---|------|------|:----:|
| 1a.1 | `migration 012` — `ALTER TABLE storage_mounts ADD COLUMN is_default` + `CREATE UNIQUE INDEX base_path` | `sqlx::migrate!` | 🟢 |
| 1a.2 | `migration 013` — 补充迁移（幂等创建默认挂载点数据） | `sqlx::migrate!` | 🟢 |
| 1a.3 | `models/storage_mount.rs` — Row/Detail 追加 `is_default: bool` | 序列化测试 | 🟢 |
| 1a.4 | `config.rs` — `AppConfig::default_assets_dir()` 读取 `DEFAULT_ASSETS_DIR` 环境变量 | 单元测试（有值/空值/未设置） | 🟢 |
| 1a.5 | `lib.rs` — `init_default_mount()` 启动钩子（步骤 4.5，幂等创建） | contract test（4 个 init 场景） | 🟢 |
| 1a.6 | `api/storage_mounts.rs` — `delete_mount` 加 `is_default` 检查 → 403 | contract test（6 个 CRUD 场景） | 🟢 |
| 1a.7 | 前端 `types/asset.ts` — `StorageMountDetail` 追加 `is_default: boolean` | tsc 0 errors | 🟢 |
| 1a.8 | 前端 `MountCard.tsx` — `is_default` badge + 条件隐藏删除按钮 | vitest 组件测试（2 个新测试） | 🟢 |

> **关键决策**: D1 is_default 是数据库字段（非 env 推断）；D2 幂等创建 `INSERT OR IGNORE`；D3 双重保护（后端 403 + 前端隐藏按钮）；D5 允许编辑默认挂载点（仅禁止删除）；D6 `DEFAULT_ASSETS_DIR` 不参与 figment。

### 阶段 1b: Workbench App Shell 框架 🟢 增量归档完成 (6-8天) — 10-app-shell

> 🟢 **阶段 1b 增量归档完成** (10-app-shell, 2026-07-07): 原始实现 2026-07-06 完成（215/216 测试通过，TSC 0 errors）。  
> 📦 **原始产出**: 23 个组件 + 4 Store（workbenchStore ~625 行核心逻辑）+ 3 hooks + 3 类型文件 + 2 utils + 14 测试文件 + 📘 [模块接入标准 v1.2](standards/module-integration.md)（A/B/C 三级标准 + ModuleDef 注册规范 + 验证清单）。  
> 📦 **增量 C11/C12/C13 产出 (2026-07-07)**: 1 个 SettingsPage 模块（id: 'system-settings'）+ 3 个组件（SettingItem 5 控件 / CategoryNav 5 分类 / SearchBar）+ 1 个 useAppConfigStore（第 5 Store）+ 1 个 useModuleConfig Hook + 11 个 E_CONFIG_* 错误码 + 6 个测试文件（SettingItem 7 / SettingsPage 11 / appConfig.persist 7 / useAppConfigStore 6 / useModuleConfig 3 / E2E scenarios 4 → 合计 38 个测试）。  
> 🔗 **下游**: `02-asset-management` 待接入 Workbench（`AssetsPage` → `AssetsModuleView`、`AssetSidebar` → Sidebar 抽屉、`Gallery` → `ModuleViewRenderer`）。  
> 🎯 **成果**: VS Code/Trae 风格 Workbench 容器（ActivityBar → Sidebar → TabBar → WorkbenchArea → RightPanel / BottomPanel）+ AppConfig 中心（useAppConfigStore + 系统设置页 + ModuleConfigContribution 协议），多模块并行、拖拽分屏、响应式 3 断点。  
> 📈 **测试**: 258/258 passed（原始 215/216 + 增量 38 个）+ TSC 0 errors + 7 维度复评 4.857/5.0 A 级 APPROVED。

| # | 任务 | 验证 | 状态 |
|---|------|------|:----:|
| 1b.1 | 类型系统 + 4 Store（moduleRegistry/workbench/panel/layoutStore 扩展） | Zustand 单元测试 | 🟢 |
| 1b.2 | 核心布局组件（ActivityBar + Sidebar 重构 + ResizeHandle + WorkbenchTabBar） | 组件测试 | 🟢 |
| 1b.3 | 分屏系统（SplitRoot + TabPane + ModuleViewRenderer + SplitNode 递归操作） | Invariant 测试 | 🟢 |
| 1b.4 | 拖拽系统（九宫格几何计算 + DropZoneOverlay + DnD 集成） | DnD 流程测试 | 🟢 |
| 1b.5 | 面板组件（BottomPanel + RightPanel + StatusBar 扩展） | 组件测试 | 🟢 |
| 1b.6 | 响应式（useResponsive + MobileShell + 移动端汉堡菜单） | 断点切换测试 | 🟢 |
| 1b.7 | 集成收尾（TitleBar 重构 + 路由调整 + localStorage 持久化 + 快捷键 + 组件测试 ≥ 40 + E2E 3 场景） | tsc 0 errors + 测试全绿 | 🟢 |
| **1b.8** | **C11 增量：Tab 拖拽 useDragTab 集成 + activeTabId 响应式**（WorkbenchTabBar / TabPane / workbenchStore 拖拽 + 高亮反馈）| DnD 流程测试 + 9 宫格几何 | 🟢 |
| **1b.9** | **C12 增量：useAppConfigStore（persist → `aigc-app-config-v1`）+ diagnostic 模块注册 + `ui.diagnosticModuleEnabled` 配置开关** | Zustand 单元测试 + 11 个 E_CONFIG_* 错误码 | 🟢 |
| **1b.10** | **C13 增量：系统设置页 UI（SettingsPage/SettingItem/CategoryNav/SearchBar，5 分类 + 5 控件）** | 组件测试 7 + 集成测试 11 | 🟢 |
| **1b.11** | **T29 增量：持久化集成 + 跨 tab storage 事件同步**（4 边界：正常 / null / 非法 JSON / 不匹配 key）| 集成测试 7（appConfig.persist.test.ts）| 🟢 |
| **1b.12** | **T30 增量：E2E 4 场景**（DnD 分屏 / 诊断 toggle / 主题切换 / sidebarWidth 持久化，降级 vitest 集成测试，路径 `src/__tests__/e2e/scenarios.test.tsx`）| vitest 集成测试 4 | 🟢 |
| **1b.13** | **C14 增量：Tab 拖拽吸附 vscode 化**（DropOverlay Portal 组件 + SplitPreview 实时预览 + DragGhost 自定义 div + 25%/75% 阈值参数化）| 42 contract test, 328 全量 test, TSC 0 errors, 0 严重 DRIFT | 🟢 |
| **1b.14** | **C15 增量：Workbench 布局 4 个回归 Bug 修复**（TabPane per-leaf TabBar 恢复 + SplitResizeHandle 拖动无抖动 + 嵌套 split wrapper 强制 flex 容器 + mousedown 容器锁定硬编码兜底移除）| 4 INV-LAYOUT-01~04 + 6 V-LAYOUT-01~06 + c15-layout-contract.test.tsx + spec/contract/closure 补写 | 🟡 |

#### 1b.13 C14 Tab 拖拽吸附 vscode 化（增量 — 2026-07-07）
- DropOverlay Portal 组件
- SplitPreview 实时预览
- DragGhost 自定义 div
- 42 contract test, 328 全量 test, TSC 0 errors
- 0 严重 DRIFT
- 完成日期: 2026-07-07

#### 1b.14 C15 Workbench 布局 4 个回归 Bug 修复（增量 — 2026-07-09）

> **触发原因**：C14 复评通过后用户浏览器验证新发现 4 个回归问题（Tab 双行显示 / 拖动分屏中间线抖动 / 二次分屏变黑 / 分屏后 tab 没有 per-pane 分组）。
> **范围决策**：4 个回归 bug 一律按「最小修复 + 现有契约兼容」原则，禁止借机重构或扩展。
> **状态**：实现已落到 working tree（4 个 src 文件修改 + 2 个 __tests__/），本批次仅补文档 + Contract + 闭环 + State Card。

- **C15-1 TabPane per-leaf TabBar 恢复**（修 Bug 1 双行 + Bug 4 per-pane 分组）
  - `TabPane.tsx` 内部 `import WorkbenchTabBar` 通过 `leafScope={{ leafId, tabs }}` 渲染该 Leaf 的 tabs
  - `DesktopShell.tsx` 在 `root.type === 'leaf'` 时挂载顶部 global TabBar，split 模式隐藏
  - 关键类型：`WorkbenchTabBar.leafScope?: WorkbenchTabBarScope`（optional prop，向后兼容）
  - 验证：`INV-LAYOUT-03`（per-leaf 渲染）+ `INV-LAYOUT-04`（global 条件挂载）
- **C15-2 SplitResizeHandle 拖动无抖动**（修 Bug 2 中间线抖动 + 衍生硬编码兜底）
  - mousedown 用 `e.currentTarget.parentElement` 锁定 split 容器并缓存 `clientWidth/Height` 到 `containerSizeRef`
  - mousemove 期间 RAF 直接读 ref 不读 DOM（无 reflow）
  - 拖拽期间不归一化 sizes；mouseup 才统一归一化
  - 删除 `ev.target.closest('.flex')?.clientWidth ?? 800` 硬编码 fallback
  - 关键类型：`SplitResizeHandle.containerSizeRef: { width: number; height: number }`
  - 验证：`INV-LAYOUT-02` + 事件 `split:resize:start/move/end` 可观测
- **C15-3 嵌套 split wrapper 强制 flex 容器**（修 Bug 3 二次分屏黑屏）
  - `SplitRoot.tsx` 渲染 Split 时 child wrapper 强制 `flex flex-col overflow-hidden`
  - 关键类型：`FlexContainerClassName = 'flex flex-col overflow-hidden'`（`FlexContainerHint` 别名）
  - 验证：`INV-LAYOUT-01` + 视觉验收
- **C15-4 GlobalTabBarCondition 条件渲染契约**
  - `defaultGlobalTabBarCondition: GlobalTabBarMountCondition = (rootType) => rootType === 'leaf'`
  - 验证：`INV-LAYOUT-04` + 视觉验收
- **测试新增**：`c15-layout-contract.test.tsx`（含 `defaultGlobalTabBarCondition` + `GlobalTabBarCondition` 契约测试）
- **文档补写**：`spec.md §17-§18` + `contracts/{domain-models,api-contracts,events,validation-rules}.md §C15.1-§C15.6` + `closure-checklist.md P0-11~P0-14` + `design.md §C15` + `ARCHITECTURE.md §3.0d` + `modules/10-app-shell.md §15`
- **完成日期**: 2026-07-09（spec/contract/closure 文档补写完成，实现已 OK，待 reviewer 复评 + 主上下文 commit）

> **关键决策**: 方案 A 原生 HTML5 DnD + 递归 SplitNode 树（零外部依赖）；**5 Store 严格隔离**（layoutStore / workbenchStore / panelStore / moduleRegistryStore / useAppConfigStore）；模块注册协议 `ModuleDef` 供业务模块接入；移动端禁用分屏和拖拽；`useAppConfigStore` 持用户配置意图（主题/业务模块开关/Workbench 几何配置/业务模块贡献项），与 `layoutStore` 持运行时几何状态分离。

### 阶段 1c: 模型管理 📐 Plan 完成 (14-19天) — 09-model-management

> 📐 **阶段 1c Plan 完成** (09-model-management, 2026-07-06): proposal + spec + contract + design + tasks 全部产出。  
> 📦 产出: 8 张新表 DDL（models/capabilities/quality_scores/recommendations/dependencies/model_tags/scan_history/schema_version）+ 35 task 按 7 capability 拆分。  
> 🔗 **依赖**: 04-tag-system（复用 tags 主表）、03-task-queue（扩展 Capability::ModelDownload）、01-asset-management（复用 Storage trait）。  
> 🎯 **目标**: v3.0 的"本地 AI 模型资产中心"，对标魔搭社区本地化体验。Workbench B 级接入（icon=Boxes, order=60）。

| # | 任务 | 验证 | 状态 |
|---|------|------|:----:|
| 1c.1 | c1 Data Layer — 8 张表 migration + 域模型 + 04 兼容性检查 + 路由注册 | `sqlx::migrate!` + cargo check | 📐 |
| 1c.2 | c2 Scanner — BLAKE3/SHA256 双路径 + 三级跳过 + SSE 进度 + 孤儿检测 | 集成测试：mock 文件系统 | 📐 |
| 1c.3 | c3 Detail View — 列表 API (14 params) + 详情 CRUD + 前端 ModelsPage + FilterBar + ModelDetail | 契约测试 + vitest | 📐 |
| 1c.4 | c4 Organization — 5 张子表 CRUD + 标签复用 + 依赖图 + 反向查询 + TagPicker/DependencyList | 契约测试 + vitest | 📐 |
| 1c.5 | c5 Recommend — 4 步 JOIN + moka 缓存 + RecommendPanel 前端 | 单元测试 + vitest | 📐 |
| 1c.6 | c6 Cold Storage — 同盘/跨盘归档 + 磁盘使用 + ArchiveDialog/DiskUsagePanel | 契约测试 + vitest | 📐 |
| 1c.7 | c7 Ecosystem — 03 Capability::ModelDownload 扩展 + Civitai 下载 + DownloadDialog | 契约测试 + vitest | 📐 |

> **关键决策**: D1 ModelService 门面聚合 7 子 service；D2 ScannerService 内部管理取消令牌；D3 moka sync cache 推荐查询；D4 标签复用 04-tag-system；D5 下载复用 03-task-queue；D6 单文件 migration；D7 力导向依赖图延后 Phase 3；D8 Phase 1 即实现 rightPanelComponent。详见 [design.md](specs/changes/09-model-management/design.md) §2。

### 阶段 2: AI 服务配置 (3-4天)

| # | 任务 | 验证 |
|---|------|------|
| 2.1 | `ai_service_configs` + `ai_service_keys` 表 migration | migration |
| 2.2 | 实现 `services/ai/openai_client.rs` — OpenAICompatibleClient（**唯一的 Adapter**） | 集成测试：调 OpenAI |
| 2.3 | 实现 `services/ai/service_manager.rs` — 多服务管理 + failover | 集成测试：双服务故障转移 |
| 2.4 | 实现 `utils/crypto.rs` — API Key 加解密 (AES-256-GCM) | 往返测试 |
| 2.5 | 实现多 Key 轮询 (Arc<AtomicUsize> + failover) | 集成测试 |
| 2.6 | 实现 `api/ai_services/` — CRUD + validate + refresh-models | curl 测试 |
| 2.7 | 前端: ServiceList + ServiceForm + KeyManager | 组件测试 |

> **只实现 OpenAICompatibleClient。** 所有 AI 服务通过 OpenAI 兼容端点统一接入。新增服务只需一条数据库 INSERT。

### 阶段 3: AIGC 任务队列 (5-7天)

| # | 任务 | 验证 |
|---|------|------|
| 3.1 | `aigc_tasks` + `pool_configs` 表 migration | migration |
| 3.2 | 实现任务队列引擎 (SQLite 持久化) | 单元测试 |
| 3.3 | 实现池调度 (含防饥饿 — aging/priority boost) | 单元测试 |
| 3.4 | 实现 Worker 执行器 + Provider 调用 | 集成测试 |
| 3.5 | 实现 SSE 进度推送 (broadcast channel → Axum SSE) | curl -N 测试 |
| 3.6 | 实现启动恢复 — 查询 processing 任务 → 重置为 pending | 模拟崩溃→重启 |
| 3.7 | 实现 中断/恢复 (cancel_rx watch channel) | 集成测试 |
| 3.8 | 实现 `api/aigc/` — CRUD + stream | curl 测试 |
| 3.9 | 前端: TaskList + TaskForm + QueueStatus | 组件测试 |

### 阶段 4: 标签系统 (3-4天)

| # | 任务 | 验证 |
|---|------|------|
| 4.1 | `tag_categories` + `tags` + `asset_tags` 表 migration | migration |
| 4.2 | 实现标签 CRUD + scope 隔离 + 维度树 | 单元测试 |
| 4.3 | 实现 `api/tags/` — CRUD + 按维度筛选 | curl 测试 |
| 4.4 | 实现自动标签规则 (模型名/工具来源) | 扫描时自动打标签 |
| 4.5 | 前端: TagSelector + 标签筛选面板 | 组件测试 |

### 阶段 5: MVP 整合 (3-4天)

| # | 任务 | 验证 |
|---|------|------|
| 5.1 | E2E: 扫描→配置 AI→提交任务→产出入库→标签筛选 | Playwright |
| 5.2 | Tauri 打包 Windows (.msi) | 安装/启动/功能验证 |
| 5.3 | Tauri 打包 macOS (.dmg) | 安装/启动/功能验证 |
| 5.4 | 性能基准: 扫描 1000 文件 <5s, 内存 <200MB | metrics |
| 5.5 | 文档同步: 更新模块文档 + 变更记录 | doc review |
| 5.6 | lint + test 全覆盖 | CI green |

---

## 3. 开发环境启动

```bash
# 1. 安装依赖
npm install

# 2. 启动开发模式 (Rust 后端 + React 前端 + HMR)
cargo tauri dev

# 3. 单独测试后端
cargo test

# 4. 构建生产包
cargo tauri build

# 5. 运行数据库 migration
cargo run --bin migrate

# 迁移前自动备份: 复制 app_data.db → app_data.db.backup-{timestamp}
# 迁移失败 → 自动还原备份 → 记录错误日志
# 开发环境: 提供了 `cargo run --bin migrate-revert` 用于回滚最近的迁移
```
> `sqlx::migrate!` 只支持正向迁移。手动回滚流程: 1) 关闭应用 2) 替换回备份文件 3) 重启。生产发布前必须做迁移测试。

---

## 4. 关键技术链路说明（反馈 P1 补全）

### 4.1 Rust → 浏览器 CustomEvent 桥接

```
Rust 后端事件 (broadcast channel)
  → SSE endpoint (/api/v1/events/plugin)
  → 前端 EventSource 接收
  → 解析事件 → 包含 plugin_id + event_type
  → dispatch CustomEvent 到对应插件的 EventTarget
```

插件的 `events.ts` 订阅 SSE 并转译为 CustomEvent：
```typescript
// src/shared/events.ts 核心逻辑
const es = new EventSource('/api/v1/events/plugin');
es.onmessage = (msg) => {
  const { pluginId, event, data } = JSON.parse(msg.data);
  window.dispatchEvent(new CustomEvent(event, { detail: { pluginId, ...data } }));
};
```

### 4.2 插件编译与加载

Phase 1 方案：插件与平台**共用同一个 Vite 构建**。插件代码在 `src/plugins/{id}/index.tsx`，通过 React.lazy 动态导入。

隔离说明：Phase 1 的隔离是**基于约定的**（通过 @shared/ 调用、通过 events 订阅），不是沙箱级别的。文档明确标注此边界。

Phase 3 预留 iframe 隔离方案。

### 4.3 启动恢复策略

```
平台启动:
  → 查询 status='processing' 的任务
  → 分为两类:
      A. 有 abortSignalId → AI Provider 端可能还在执行
      B. 无 abortSignalId → 进程崩溃，AI Provider 端状态未知
  → 策略:
      A 类: 尝试 abort → 标记 failed (reason="shutdown_incomplete")
      B 类: 标记 failed (reason="recovery_unknown")
  → 不自动重新执行 → 由用户手动 resume
```

### 4.4 api-client 统一方案

只保留 `src/shared/api-client.ts` 一个版本。平台 UI 自身也使用 `@shared/api-client`（不传 `X-Plugin-ID` 或传 null）。

scaffold-roadmap 中旧的 `src/lib/api-client.ts` 删除。

---

## 变更记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-07-12 | v3.0.0-alpha.24 | V8 技能版本同步（[ADR-028](adr.md#adr-028)「fullstack4TraeV7 → V8 升级治理（一次切换策略，V7 DEPRECATED）」）：本路线图自 V8 起由 [docs/standards/module-integration.md](standards/module-integration.md) §8 V8 治理条款统一管理。V8 阶段表 11 phase（Cockpit/Intake/Proposal/Spec/Prototype/Contract/Plan/DOC SYNC #1/Closure-Define/Implement/Review/DOC SYNC #2/Accept）覆盖全栈流水线，业务 6 阶段不变（阶段 0a/b/c + 1/1a/1b/1c + 2/3/4/5）。 |
| 2026-07-09 | v3.0.0-alpha.23 | DOC SYNC #4（10-app-shell C15 增量批次 — Workbench 布局 4 个回归 Bug 修复）：阶段 1b 新增 1b.14 C15 任务表（4 个核心术语 + 4 个 INV-LAYOUT-01~04 + 6 个 V-LAYOUT-01~06 + c15-layout-contract.test.tsx + spec/contract/closure 补写）。状态标记为 🟡 文档/Contract/闭环补写完成（实现已落到 working tree，等待 reviewer 复评 + 主上下文 commit）。版本号 alpha.22 → alpha.23 |
| 2026-07-07 | v3.0.0-alpha.22 | DOC SYNC #3（10-app-shell 增量批次 C11/C12/C13 知识回流）：阶段 1b 标记为「🟢 增量归档完成」+ 新增 T26~T30 增量任务表（1b.8~1b.12）+ 关键决策追加 5 Store 隔离 + useAppConfigStore 与 layoutStore 职责切分。版本号 alpha.21 → alpha.22 |
| 2026-07-06 | v3.0.0-alpha.21 | DOC SYNC #1（09-model-management Plan 后知识回流）：新增阶段 1c 模型管理（7 任务组 / 35 task / ~14-19 天），状态标记为 📐 Plan 完成。8 项关键决策摘要。依赖清单无新增（复用 Storage/BLAKE3/moka/reqwest 等现有依赖） |
| 2026-07-06 | v3.0.0-alpha.19 | DOC SYNC #2（10-app-shell Implement 后同步）：阶段 1b 标记为 🟢 已完成；任务表全部 📐→🟢；产出更新为 23 组件 + 4 Store + 3 hooks + 3 类型 + 2 utils + 14 测试文件；版本号 alpha.18 → alpha.19 |
| 2026-07-06 | v3.0.0-alpha.18 | DOC SYNC #1（10-app-shell Contract + Plan 后知识回流）：新增阶段 1b Workbench App Shell 框架（25 任务 / 7 Phase / ~59h），状态标记为 📐 Plan Ready；标注与 02-asset-management 的前置依赖关系；版本号 alpha.17 → alpha.18 |
| 2026-07-06 | v3.0.0-alpha.17 | DOC SYNC #2（02-asset-management + 03-default-asset-mount 双 Review APPROVED）：阶段 1a 全部 🟡→🟢 已完成（含 migration 013 补充）。产出更新为 9 文件（2 migrations + 7 修改）。Review 数据补全（02: 4.71/5.0 A级, 03: 4.43/5.0 B级）。测试数据更新（03: 52 后端 + 45 前端）。版本号从 alpha.15 → alpha.17 |
| 2026-07-06 | v3.0.0-alpha.15 | 07-diagnostic-feedback DOC SYNC #2（E2E 验收后）：阶段 0c 产出说明更新（新增 DiagnosticTestPage + NotFoundPage + bug-triage agent）；E2E 验证结果标注（5 场景通过，3 问题修复） |
| 2026-07-06 | v3.0.0-alpha.14 | 03-default-asset-mount DOC SYNC #1：阶段 1a 新增 03 子任务表（7 项任务，全部 🟡 待实现）+ 关键决策摘要。阶段 1a 状态更新为 📐 Plan APPROVED。产出说明更新 |
| 2026-07-06 | v3.0.0-alpha.13 | 02-asset-management DOC SYNC #2：阶段 1 标记为 🟢 已完成；§2 任务表全部标记 🟢 并更新为实际实现细节（11 REST endpoints + SSE + 16 前端组件 + 6 共享模块）。产出说明更新（241 tests, 0 failures, tsc 0 errors） |
| 2026-07-06 | v3.0.0-alpha.12 | 07-diagnostic-feedback DOC SYNC：阶段 0c 标记为 🟢 已完成；新增 §0.4 诊断反馈系统任务表（6 项任务，全部 🟢）；阶段 0 产出说明新增 0c（3 文件新增 + 2 文件增强，vitest 62/62 + cargo test 21/21） |
| 2026-07-06 | v3.0.0-alpha.11 | 01-scaffold-foundation DOC SYNC #3：Review 4.580/5 CONDITIONAL PASS 知识回流；tsc 0 errors + vitest 34/34 门禁数据确认；阶段 0b 产出更新为全流水线完成 |
| 2026-07-06 | v3.0.0-alpha.9 | 01-scaffold-foundation DOC SYNC #2：阶段 0.1/0.2/0.3 全部标记为 🟢 已完成；阶段 0b 产出更新为 Rust 29 + FE 18 files |
| 2026-07-06 | v3.0.0-alpha.8 | 01-scaffold-foundation DOC SYNC #1：阶段 0.1/0.2/0.3 标记为 🟡 已规划待实现；阶段 0b 状态更新为 plan → implement 切换点；spec/contracts/design/tasks 均已 approved |
| 2026-07-06 | v3.0.0-alpha.7 | 00-base-prepare 完成：标记 0.2.1/0.2.4/0.3.4 已完成，补全阶段 0a 产出说明 |
| 2026-06-13 | v3.0.0-alpha.5 | 全面重写：同步 architecture-quality-review 依赖版本；插件体系纳入 Phase 0；修正文档索引；config.rs 使用 figment；main.rs 包含 PluginRegistry + tracing；补全关键技术链路说明 |
| 2026-06-13 | v3.0.0-alpha | 初始版本 |
