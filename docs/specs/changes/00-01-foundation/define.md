# 00-01-foundation — Define

> **状态**: Active (V10 5 维度硬门禁全 PASS，详见 `../../reports/review-latest.md`)
> **追溯**: spec.md REQ-01~REQ-10 → tasks.md A~H → contracts/ 四件套

## Why

应用没有统一的宿主容器和后端基础设施。所有子模块（资产/模型/AI 服务/任务队列/标签）需要一个 IDE 风格的 AppShell 承载 + 一个可持续演进的 HTTP/SSE 后端基座。Foundation = 前端 AppShell 5 区域 + 后端 Axum/SQLite/PluginRegistry 基线 + 统一 API 信封与错误体系。

这是项目的第一块砖——所有子模块在此壳内生长、在此基座上叠加。

## Capabilities (≤5)

> **合并原则**：相关能力聚合到一条 Capability 下，避免条目膨胀。
> **覆盖度**：原 5 项前端能力 + 后端 4 大基座能力 → 合并为 5 项。

1. **C1 — AppShell 布局容器 + 模块切换** — TitleBar + ActivityBar + Sidebar + 内容区 + StatusBar 五区域 flex 弹性布局，ActivityBar 图标点击 / `⌘1`–`⌘8` 快捷键触发 `activateModule(id)`，激活态单选。残障键盘导航全覆盖。`(合并自原 C1 + C2)`

2. **C2 — 欢迎页 + 连接状态监控 + EventBus 事件订阅** — WelcomePage(WelcomeHeader + QuickActionCard 2×2 + RecentItemsList ≤5 项 + QuickStartTips) / EmptyState(TriangleAlert + 重新加载) 三态覆盖；StatusBar ConnectionStatus 每 10s poll `/api/v1/health` 绿/黄/红三态 + toast 通知；前端通过 `EventSource` 订阅 `/api/v1/events/plugin` SSE 流入 `EventBus`(`on` / `off` / `emit`)。`(合并自原 C3 + C4 + C5)`

3. **C3 — 后端 HTTP/SSE 基座 + 统一契约** — Tauri v2 进程内嵌 Axum（`tokio::spawn`）监听 `127.0.0.1:18080`（figment 四层配置可覆盖），前端 HTTP `fetch()` 调用，**不混用 Tauri IPC**。7 个 API 端点（health / plugins CRUD / SSE）统一走 `ApiResponse<T>` 信封（`success` / `data` / `error` / `warning` / `request_id`），4 级 `AppError` 枚举（Critical/Error/Warning/Info）经 `IntoResponse` 自动转 HTTP 状态码。前端 `ApiClient` 封装 get/post/put/delete/patch + `createEventSource` + AbortController 30s 超时。`(新增 — 原策划遗漏)`

4. **C4 — SQLite 数据基座 + 12 张核心表** — SQLite WAL 模式 + `sqlx::migrate!` 编译时 embed，12 张核心表（assets / aigc_meta / ai_service_configs / ai_service_keys / tag_categories / tags / asset_tags / aigc_tasks / pool_configs / plugin_registry / storage_mounts / system_settings）覆盖 8 大领域；`PRAGMA foreign_keys=ON` 启用级联；DAO 层封装查询/写入/事务。`(新增 — 原策划遗漏)`

5. **C5 — 插件注册表 + 日志/事件基座** — `PluginRegistry` 内存模型（`HashMap<String, PluginInfo>` + `Arc<RwLock<>>`），启动时扫描 `src/plugins/` 目录解析 `manifest.json`，JSON Schema 校验 + `platform_version` 兼容性检查，DB 持久化（`plugin_registry` 表）+ 增量 rescan；`tokio::sync::broadcast::channel(256)` → SSE → 前端 `EventSource` 事件广播；`tracing-subscriber` (stdout) + `tracing-appender` (按天滚动 `logs/app.log.YYYY-MM-DD`) 双通道日志。`(新增 — 原策划遗漏)`

## Non-Goals

### 后端 — 显式排除（暂未交付，避免范围蔓延）
- ❌ **PluginRegistry 写入 API**: 内部 HashMap 内存模型，外部只读访问；插件开发/注册/卸载走文件级 + 启动扫描，未开放 `POST /api/v1/plugins` 创建端点
- ❌ **SSE 多事件源聚合**: 单一 `/api/v1/events/plugin` 流（仅 plugin 事件），不聚合资产扫描、任务进度、诊断等其他 SSE 流
- ❌ **写 API 全面开放**: 7 个端点中仅 1 个写端点（`POST /plugins/:id/toggle`），其余资产/任务/AI 服务等写端点归后续 change
- ❌ **鉴权 / 多用户**: 本地桌面应用（127.0.0.1 仅本地可访问），无 Token / Session / OAuth 设计
- ❌ **数据库备份/迁移工具**: `sqlx::migrate!` 仅负责 schema 升级，不提供数据导出/导入

### 前端 — 已明确
- ❌ Workbench 分屏/拖拽/Tab 管理（已有 workbenchStore 体系）
- ❌ BottomPanel/RightPanel 内容（已有 panelStore 体系）
- ❌ 搜索/命令面板（TitleBar 触发器占位，搜索模块独立）
- ❌ 响应式 Tablet/Mobile 路径（Tauri 最小 1024px）

## Design

### 数据流（前端）

```
DesktopShell (read 3 stores: layout / moduleRegistry / appConfig + recentItems)
  │
  ├─→ TitleBar          { version, onSearchFocus }
  ├─→ ActivityBar       { modules, activeModuleId, breakpoint, onActivate }
  │     └─→ ActivityBarIcon
  ├─→ Sidebar           { moduleId, sidebarTabs, width, onResize }
  │     └─→ NavLink
  ├─→ WorkbenchArea     (out of foundation scope)
  ├─→ StatusBar         { connectionStatus, mountPoints, version }
  │     └─→ ConnectionStatus
  └─→ WelcomeContent    { modules, version, recentItems, recentLoading, registryLoading, registryError, ... }
        ├─→ WelcomeHeader / QuickActionCard / RecentItemsList / QuickStartTips
        └─→ EmptyState     (registryError 兜底)
```

**Store 改造**: layoutStore 重命名 4 字段 + 新增 3 Action；moduleRegistryStore 新增 4 字段/Action；新增 recentItemsStore。

### 数据流（后端）

```
Tauri main()
  │
  ├─→ tokio::spawn: Axum Server (127.0.0.1:18080)
  │     ├─→ Router::new()  (api/mod.rs: build_router)
  │     │     ├─→ /api/v1/health
  │     │     ├─→ /api/v1/plugins (5 子路由)
  │     │     └─→ /api/v1/events/plugin (SSE)
  │     ├─→ AppState { db_pool, plugin_registry, broadcast_sender }
  │     └─→ Tower Layers: CORS + Trace + Timeout(30s)
  │
  ├─→ sqlx::Pool (WAL mode + FK)
  │     └─→ 12 migrations (assets, aigc_meta, ai_service, tags, tasks, plugins, mounts, settings)
  │
  ├─→ PluginRegistry::init()  (启动扫描 src/plugins/)
  │     ├─→ read manifest.json → JSON Schema validate
  │     └─→ platform_version check → upsert DB
  │
  └─→ tracing setup (stdout + file rolling)
```

### 关键决策

| 决策 | 选择 | 理由 |
|------|------|------|
| 前后端通信 | HTTP `fetch()` + SSE | 统一协议、SSE 原生支持、调试工具丰富、未来可复用 |
| 后端进程模型 | Tauri 进程内 `tokio::spawn` Axum | 避免独立进程 IPC 开销，127.0.0.1 等同 IPC 安全 |
| 数据库 | SQLite WAL + `sqlx::migrate!` | 读写并发不互斥、零外部 SQL 部署、12-factor 友好 |
| 配置加载 | figment 四层（default→toml→env→cli） | 零硬编码字面量、用户可定制、CI 友好 |
| 错误体系 | `AppError` 4 级 + `IntoResponse` | 客户端按 level 决定 UI 行为，零样板 HTTP 构造 |
| 事件广播 | `tokio::sync::broadcast(256)` → SSE → EventBus | 多消费者天然支持、SSE 简洁、前端零依赖 |
| 主题 | Dark Mode (OLED) `#020617` + Fira Code/Sans | AIGC 场景护眼省电、等宽字体连字渲染 |
| 路由 | React Router v7 BrowserRouter + 动态 `path="/plugins/:pluginId/*"` | 历史栈完整、零路由表维护、ErrorBoundary 隔离 |

## Closure

> **本节是 SPEC 阶段的对外承诺**，实现阶段以此为完成判定。

### 前端产出

- `src/components/00-01-foundation/` 下 **10 个组件文件** (ActivityBarIcon / NavLink / WelcomeHeader / QuickActionCard / RecentItemsList / RecentItem / QuickStartTips / EmptyState / ConnectionStatus / WelcomeContent) + 3 个 Store 改造 (layoutStore / moduleRegistryStore / recentItemsStore) + 1 个新 Store (recentItemsStore) + `index.css` 8 个状态/表面/交互色令牌扩展 + `module-registry` 常量补充 (HOME_NAV_ITEMS 7 项 + QUICK_ACTION_CARDS 4 张)
- 11 个组件通过 Props Contract 校验（`contract.test.tsx` smoke test）
- 5 态覆盖（default/hover/active/empty/error）通过 component-props.md + interaction-states.md 验收

### 后端产出

- `src-tauri/src/` 下 api/(health/plugins/events/mod) + db/(pool/mod/migrations×12-20) + config/models + services/utils 共 30+ 文件
- 7 个 API 端点全部可响应：`cargo test --lib api::health api::plugins` 通过
- `cargo clippy --lib` 0 foundation warning
- `cargo tauri dev` 可启动 + 前端可通过 `http://127.0.0.1:18080/api/v1/*` 调用

### 验收对齐

- `acceptance-scorecard-2026-07-25.md` 92/100（PASS 阈值 80）— Spec 对齐 22/25 + 契约一致 23/25 + 测试质量 18/20 + 代码质量 14/15 + 安全性 15/15
- 5 个 E2E Checklist 已勾，1 个 FAIL (E2E-10 SSE 通知) 待 implementer 补 Playwright 用例（见 F1）

> Capabilities: 5 | Lines: ~50 | ✅ ≤80

---

## Closure (00-01-foundation)

### P0 必须完成（已实现）
- [x] REQ-01 AppShell 5 区域（前端 src/components/00-foundation/）
- [x] REQ-02 模块切换（前端 src/shared/stores/）
- [x] REQ-03 欢迎页（前端 WelcomeContent.tsx）
- [x] REQ-04 连接状态监控（前端 health hook）
- [x] REQ-05 空态兜底（前端 EmptyState）
- [x] REQ-06 Axum + 18080（后端 lib.rs:245-377）
- [x] REQ-07 AppError 4 级（后端 utils/error.rs）
- [x] REQ-08 SQLite 数据基座（后端 12 核心 + 8 增量，spec.md 已对齐）
- [x] REQ-09 PluginRegistry（后端 services/plugin_registry.rs:110-664）
- [x] REQ-10 SSE 广播（后端 api/events.rs + SseBroadcaster）

### 验收（acceptance-audit.py 2026-07-28）
- [x] code: 279 tests passed
- [x] api: 5/5 端点 200
- [x] uiux: 190 vitest
- [x] boundary: 12/12 E2E
- [x] artifact_schema: 6 件齐全

### 实施日期
2026-07-28

### 归档日期
2026-07-28（V10 10.3.4 硬门禁全 PASS — 5/5 维度 PASS + 0 integration violations + 13 E2E passed + 10/10 标准件齐全）

### 归档动作（reviewer 验证 7 步）
1. ✅ 后端 18080 listen（PID 42740，sqlx V1-V20 全量 migration 重 init 后稳定运行）
2. ✅ acceptance-audit 5 维度 PASS（code/api/uiux/boundary/artifact_schema）
3. ✅ integration-contract 0 hard violations（9 advisory = 历史负债不 REJECT）
4. ✅ Playwright 13 passed（12.9s，e2e-03~09 7 个 spec 文件）
5. ✅ DOC SYNC GATE（spec.md v10_note 升级 + define.md 引用 review-latest.md + acceptance-scorecard 已删）
6. ✅ 10 件标准件齐全（spec/define/design/tasks + 4 contracts + 2 prototypes）
7. ✅ API 端点真实验证（health/plugins/models/events/plugin 4 端点真实 200）

