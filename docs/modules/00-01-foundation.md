---
layer: fact
---

# 模块 00-01: Foundation 项目基础建设

> **版本**: v3.0.0-alpha.28  
> **依赖**: 无（项目基石，第一批建设）  
> **被依赖**: 00-02-app-shell、00-03-diagnostic、00-04-system-settings、00-05-task-queue（所有基石层后续模块）；所有平台层/编排层/应用层模块  
> **实施状态**: 🟢 已完成 + V10 Archived — **V10.3.7 6/6 维度硬门禁全 PASS**（2026-07-28），commit dbe2a3e。AppShell 布局容器 + 后端基础设施 + 7 API + 11 前端组件 + 3 Store。

## §0 摘要

- **功能**: 项目基石 — AppShell 布局容器（TitleBar/ActivityBar/Sidebar/ContentArea/StatusBar）+ 后端基础设施（Axum HTTP 服务、SQLite 数据库、插件注册表、配置管理、错误处理、日志、事件广播）
- **职责**: 提供所有子模块运行的宿主环境；定义统一错误模型（AppError 四级）+ 统一响应格式（ApiResponse）；为前端提供模块切换机制与欢迎页
- **状态**: 🟢 Review 完成（92/100, 5 维度覆盖，1 FAIL + 4 WARN → 已回流修复）
- **DoD**: 11/11 组件 Props Contract 通过 + 44/44 前端测试 + 14/14 Rust 测试通过 + 0 clippy warning（Foundation API）+ 0 tsc error（Foundation）

> **何时读**: 理解 AppShell 布局体系 / 后端 API 架构 / 错误处理模式 / 配置加载流程
> **不读**: 具体业务模块逻辑（资产管理/AI 服务/任务队列/标签系统）

---

## 1. 职责边界

**做什么**:
- 提供 IDE 风格五区域布局（TitleBar / ActivityBar / Sidebar / ContentArea / StatusBar）
- 提供模块切换机制（ActivityBar 图标点击 + ⌘1–⌘8 快捷键）
- 提供欢迎页（快速操作卡片 2×2 Grid / 最近打开 / 快捷键提示）
- 提供连接状态监控（10s poll `/api/v1/health` → 绿/黄/红三态 + toast）
- 提供注册表空态兜底（EmptyState + "重新加载"按钮）
- 后端 7 API 端点（health / plugins CRUD / SSE events）
- Axum HTTP 服务（127.0.0.1:18080，内嵌 Tauri 进程）+ tokio::spawn 运行
- SQLite WAL 模式 + sqlx::migrate! 自动建表
- figment 四层配置合并（default → config.toml → env → cli）
- AppError 四级枚举（Critical/Error/Warning/Info）+ ApiResponse<T> 统一响应
- PluginRegistry 内存模型（Arc<RwLock<HashMap>>）+ 启动扫描 + JSON Schema 校验
- 事件广播（broadcast::channel → SSE → EventBus CustomEvent）

**不做什么**:
- 不做 Workbench 分屏/拖拽/Tab 管理（00-02-app-shell 模块职责）
- 不做 BottomPanel/RightPanel 内容（00-02-app-shell 模块职责）
- 不做搜索/命令面板完整实现（仅触发器占位）
- 不做响应式 Tablet/Mobile 路径
- 不做具体业务功能（资产管理/AI 服务/任务队列/标签系统）

---

## 2. 架构关键决策

| 决策 | 技术选型 | 理由 |
|------|---------|------|
| HTTP 而非 Tauri IPC | Axum + HTTP fetch() | SSE 原生支持、DevTools 调试、未来 Web 端可复用 |
| 数据库 | SQLite WAL + sqlx::migrate! | 读写并发不互斥、migration 编译到二进制杜绝漂移 |
| 配置 | figment 四层合并 | 出厂默认值 → 用户自定义 → 环境变量 → CLI 参数 |
| 错误处理 | AppError 四级 + IntoResponse | 客户端按 level 决定 UI 行为、消除样板代码 |
| 响应格式 | ApiResponse<T> 统一包装 | 前端 ApiClient 基于固定结构、request_id 关联日志 |
| 日志 | tracing-subscriber + tracing-appender | stdout 开发调试 + 文件按天滚动保留 30 天 |
| 插件注册 | HashMap + Arc<RwLock<>> + manifest 扫描 | 内存模型性能最高、启动时扫描 manifest.json |
| 事件广播 | broadcast::channel(256) → SSE → EventBus | tokio 内置 channel、SSE text/event-stream + 30s heartbeat |

---

## 3. 组件清单（11 个）

| 组件 | 文件 | Props |
|------|------|-------|
| ActivityBarIcon | `src/components/00-01-foundation/ActivityBarIcon.tsx` | icon, label, moduleId, isActive, onClick |
| NavLink | `src/components/00-01-foundation/NavLink.tsx` | icon, label, href, isActive, onClick, badge? |
| WelcomeHeader | `src/components/00-01-foundation/WelcomeHeader.tsx` | version |
| QuickActionCard | `src/components/00-01-foundation/QuickActionCard.tsx` | icon, title, description, onClick |
| RecentItemsList | `src/components/00-01-foundation/RecentItemsList.tsx` | items, isLoading, onItemClick |
| RecentItem | `src/components/00-01-foundation/RecentItem.tsx` | item: RecentItem, onClick |
| QuickStartTips | `src/components/00-01-foundation/QuickStartTips.tsx` | 无（纯静态） |
| EmptyState | `src/components/00-01-foundation/EmptyState.tsx` | onRetry |
| ConnectionStatus | `src/components/00-01-foundation/ConnectionStatus.tsx` | status: 'connected'\|'degraded'\|'disconnected' |
| WelcomeContent | `src/components/00-01-foundation/WelcomeContent.tsx` | modules, version, recentItems, recentLoading, registryLoading, registryError, onQuickAction, onRecentClick, onRetry |

> 全部组件为纯展示，不直接读 Store，仅通过 Props 接收数据。grep `use(layoutStore|moduleRegistryStore)` → 0 hits。

**布局级组件 MODIFIED**（非新建）:
- `TitleBar` — Props 调整为 version + onSearchFocus，新增 CommandPaletteTrigger
- `StatusBar` — 内联连接状态替换为 ConnectionStatus 组件
- `Sidebar` — Props 接口新增 navItems/activeNavId/onNavClick
- `ActivityBar` — 替换内联图标渲染为 ActivityBarIcon 组件
- `DesktopShell` — 全部 Store 读取集中于此，无 activeModule 时渲染 WelcomeContent

---

## 4. API 端点（7 个）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/health` | 健康检查 → `{status, version, db_connected, uptime_seconds}` |
| GET | `/api/v1/plugins` | 分页列表，支持 `?status=` 和 `?search=` |
| GET | `/api/v1/plugins/:id` | 完整详情（含 manifest_json） |
| POST | `/api/v1/plugins/:id/toggle` | 启用/禁用，重复返回 409 |
| GET | `/api/v1/plugins/:id/dimensions` | 标签维度与预置值 |
| POST | `/api/v1/plugins/rescan` | 重新扫描，增量对比 |
| GET | `/api/v1/events/plugin` | SSE text/event-stream，支持 `?plugin_id=` 过滤 |

---

## 5. Store 清单（3 个）

| Store | 文件 | 关键字段 / Actions |
|-------|------|--------------------|
| layoutStore | `src/shared/stores/layoutStore.ts` | sidebarExpanded / bottomPanelExpanded / rightPanelVisible / breakpoint: 'desktop'\|'tablet'\|'mobile' / activeModuleId / commandPaletteOpen; activateModule / openCommandPalette / setBreakpoint / toggleSidebar / toggleBottomPanel / toggleRightPanel |
| moduleRegistryStore | `src/shared/stores/moduleRegistryStore.ts` | modules: Map / activeModuleId / loading / error / sidebarTabs: Map; registerModule / activateModule / reload / setLoading / setError |
| recentItemsStore | `src/shared/stores/recentItemsStore.ts` | items: RecentItem[] / isLoading: boolean / error: Error\|null; fetchRecent / addItem(去重+头部追加) / clearAll |

---

## 6. CSS 令牌扩展

在 `src/index.css` `@theme` 块新增：
- **状态色**: `--color-state-success/warning/error/info`（4 个）
- **表面变体**: `--color-elevated` / `--color-subtle`
- **交互色**: `--color-hover` / `--color-active` / `--color-primary-muted`
- **边框**: `--color-border-subtle`
- **遮罩**: `--color-overlay`
- **修正**: `--color-accent: #1A2332` / `--color-sidebar-accent: #1A2332`
- **阴影**: `--shadow-sm/md/lg/popover`（4 个）
- **圆角**: `--radius-sm/md/lg/xl`（4 个）

---

## 7. 常量（2 个）

| 常量 | 文件 | 内容 |
|------|------|------|
| HOME_NAV_ITEMS | `src/shared/constants/nav-items.ts` | 7 项导航链接（首页/资产管理/AI 服务/任务队列/标签管理/插件管理/模型管理） |
| QUICK_ACTION_CARDS | `src/shared/constants/quick-actions.ts` | 4 张快速操作卡片（浏览资产/模型管理/AI 服务/任务队列） |

---

## 8. 后端核心文件

| 模块 | 文件 | 说明 |
|------|------|------|
| Axum 路由 | `src-tauri/src/api/mod.rs` | 7 端点注册 + TimeoutLayer 30s + CorsLayer |
| 健康检查 | `src-tauri/src/api/health.rs` | 119L |
| 插件 API | `src-tauri/src/api/plugins.rs` | 86L |
| SSE 事件 | `src-tauri/src/api/events.rs` | 44L |
| DB 连接池 | `src-tauri/src/db/pool.rs` | WAL + FK + 连接池 |
| 配置管理 | `src-tauri/src/config.rs` | figment 四层合并 339L |
| 错误模型 | `src-tauri/src/utils/error.rs` | AppError + ApiResponse |
| 迁移脚本 | `src-tauri/src/db/migrations/` | 20 个 SQL migration |

---

## 9. 验收状态

| 维度 | 得分 | 说明 |
|------|:---:|------|
| Spec 对齐 | 22/25 | E2E Checklist 已标记 ⏳（10 个场景骨架就绪，执行待 Playwright 环境） |
| 契约一致 | 23/25 | API/Store/Component Props 全部匹配；test-skeleton.md 独立契约测试文件待拆分 |
| 测试质量 | 18/20 | 44 前端 + 14 Rust 全通过；WelcomeContent 独立测试待补充 |
| 代码质量 | 14/15 | 0 TODO/FIXME/HACK；uptime_seconds 为 ponytail 标记 |
| 安全性 | 15/15 | 参数化查询 100%、输入校验完整、无密钥泄露 |
| **总计** | **92/100** | 🟢 PASS（补审 2026-07-25） |

> 计分卡详情：[acceptance-scorecard-2026-07-25.md](../specs/changes/00-01-foundation/acceptance-scorecard-2026-07-25.md)
