---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移（v10.3.4），AI 重新进入时按 spec-kit → Spec-Enhancer 子代理走 5 阶段
layer: fact
---

# 00-01-foundation — 项目基础建设（Delta Spec）

> **格式**: Delta Spec — `## ADDED Requirements` 标注新增 vs 既有
> **追溯**: 既有 REQ-01~05 对应 define.md 原 C1~C5 前端能力；ADDED REQ-06~10 对应 C3~C5 后端能力
> **权威源**: define.md (Why/Capabilities/Non-Goals) → design.md (决策) → contracts/ (契约) → tasks.md (任务) → acceptance-scorecard (验收)

---

## 架构决策（继承自 design.md）

- **后端**: Tauri v2 集成 Axum，Axum 在 Tauri 进程中以 `tokio::spawn` 运行，监听 `127.0.0.1:18080`（仅本地），前端全部通过 HTTP `fetch()` 调用后端（不混用 Tauri IPC）
- **前端**: React 19 + TypeScript 5 + Tailwind CSS v4（`@tailwindcss/vite` 插件，非 PostCSS）+ shadcn/ui（`TypeScript=yes, Style=Default, Neutral, CSS variables=yes`）
- **路由**: React Router v7，`BrowserRouter` + layout route 模式 + 动态 `path="/plugins/:pluginId/*"`
- **配置**: figment 四层合并（default → config.toml → env → cli），零硬编码字面量
- **数据库**: SQLite WAL 模式，`sqlx::migrate!` 自动执行 12 张核心表的 migration，`PRAGMA foreign_keys=ON`
- **错误处理**: 四级 AppError 枚举（`Critical` / `Error` / `Warning` / `Info`），通过 `thiserror` derive + `IntoResponse` 实现
- **统一响应**: `ApiResponse<T>` 包装（`success` / `data` / `error` / `warning` / `request_id` + 分页字段）
- **日志**: `tracing-subscriber`（stdout）+ `tracing-appender`（文件滚动 `logs/app.log.YYYY-MM-DD`）
- **插件体系**: `PluginRegistry` 内存模型（`HashMap<String, PluginInfo>` + `Arc<RwLock<>>`），启动时自动扫描 `src/plugins/` 目录解析 `manifest.json`，JSON Schema 校验 + `platform_version` 兼容性检查
- **事件广播**: 后端 `tokio::sync::broadcast::channel(256)` → SSE 桥接 → 前端 `EventSource` → `EventBus`（基于 `CustomEvent` + `EventTarget`）
- **设计系统**: Dark Mode (OLED) 默认主题（`#020617` 背景），`next-themes` ThemeProvider，字体 Fira Code（标题/代码）+ Fira Sans（正文）
- **时间格式**: ISO 8601，SQLite `datetime('now')` 需序列化转换
- **分页约定**: 默认 `page=1, page_size=20`，最大 `page_size=100`

## 核心 API

- `GET /api/v1/health` — 健康检查，返回 `status`（`"ok"` | `"degraded"`）/ `version` / `db_connected` / `uptime_seconds`
- `GET /api/v1/plugins` — 分页列表，支持 `?status=enabled|disabled|incompatible|error` 和 `?search=`
- `GET /api/v1/plugins/:id` — 完整详情（含 `manifest_json`）
- `POST /api/v1/plugins/:id/toggle` — 启用/禁用，成功时自动创建标签维度和预置值，重复操作返回 `409`
- `GET /api/v1/plugins/:id/dimensions` — 返回插件标签维度和预置值
- `POST /api/v1/plugins/rescan` — 重新扫描，增量对比 manifest version
- `GET /api/v1/events/plugin` — SSE `text/event-stream`，支持 `?plugin_id=` 过滤

## 前端架构

- **ApiClient**: 统一 HTTP 封装（`get` / `post` / `put` / `delete` / `patch` + `createEventSource`），自动拼接 `baseUrl`、`AbortController` 超时（30s）
- **EventBus**: 类型安全的事件总线（`on` / `off` / `emit`），基于 `CustomEvent` + `EventTarget`
- **Zustand Stores**: `layoutStore`（geometry）+ `moduleRegistryStore`（plugin CRUD），精确订阅器
- **动态路由**: 单条 Route `path="/plugins/:pluginId/*"` 匹配所有插件路由，`PluginOutlet` 含 `ErrorBoundary` + `React.Suspense`
- **侧边栏动态菜单**: 固定菜单项 + 分隔线 + 已启用插件菜单项（按 `ui_contributions.sidebar_menu.order` 排序）

---

## BDD 场景

### Requirement: REQ-01 — AppShell 布局容器

DesktopShell 必须渲染完整的 IDE 风格五区域布局（TitleBar/ActivityBar/Sidebar/ContentArea/StatusBar），并在无注册模块时正常降级。

#### Scenario: 首次加载显示完整布局
- GIVEN 用户首次打开应用
- WHEN DesktopShell 组件挂载
- THEN 显示 TitleBar（含产品名 + 版本号）
- AND 显示 ActivityBar（含已注册模块图标列表）
- AND 显示 Sidebar（默认显示第一个模块导航）
- AND 显示 ContentArea（默认显示 WelcomePage）
- AND 显示 StatusBar（含连接状态指示器）

#### Scenario: 无注册模块时的空态
- GIVEN moduleRegistry 为空数组
- WHEN DesktopShell 渲染
- THEN ActivityBar 显示空态（无模块图标）
- AND ContentArea 仍显示 WelcomePage
- AND StatusBar 正常显示连接状态

### Requirement: REQ-02 — 模块切换

用户可通过 ActivityBar 图标点击或 ⌘1–⌘8 快捷键切换激活模块，UI 联动更新 ContentArea / Sidebar / 激活态样式 / URL。

#### Scenario: 点击 ActivityBar 图标切换到目标模块
- GIVEN 用户当前在 WelcomePage
- WHEN 点击 ActivityBar 中"资产管理"图标
- THEN ContentArea 从 WelcomePage 切换到资产管理页面
- AND Sidebar 更新为资产管理的导航菜单
- AND 对应图标变为激活态样式（active）
- AND URL 更新为 `/plugins/assets`

#### Scenario: 快捷键切换模块
- GIVEN 模块 1–8 已注册
- WHEN 用户按下 ⌘1
- THEN 切换到第 1 个模块
- WHEN 用户按下 ⌘2～⌘8
- THEN 分别切换到对应模块
- WHEN 用户按下 ⌘9
- THEN 无变化（无第 9 个模块）

### Requirement: REQ-03 — 欢迎页

WelcomePage 在无激活模块时展示快速操作入口、最近打开记录和快捷键提示，覆盖有记录/无记录/加载中三态。

#### Scenario: 默认显示快速操作和最近打开
- GIVEN 用户有最近打开记录（≤ 5 条）
- WHEN WelcomePage 首次渲染
- THEN 显示 WelcomeHeader（产品名 + 版本徽标）
- AND 显示 QuickActionCard 2×2 Grid（4 张卡片）
- AND 显示 RecentItemsList（最多 5 项）
- AND 显示 QuickStartTips（3 条快捷键提示）

#### Scenario: 无最近打开记录
- GIVEN 用户无最近打开记录
- WHEN WelcomePage 渲染
- THEN RecentItemsList 区域隐藏（不显示空占位）

#### Scenario: 最近打开加载中
- GIVEN 最近打开数据正在请求
- WHEN WelcomePage 渲染
- THEN RecentItemsList 显示骨架屏（loading skeleton）

### Requirement: REQ-04 — 连接状态监控

StatusBar 内 ConnectionStatus 每 10s poll `/api/v1/health`，根据响应显示绿/黄/红三态并触发对应 toast 通知。

#### Scenario: 后端健康检查正常
- GIVEN `GET /api/v1/health` 返回 `status: "ok"`
- WHEN ConnectionStatus 组件渲染
- THEN 显示绿色状态点 + "已连接"文字

#### Scenario: 后端降级运行
- GIVEN `GET /api/v1/health` 返回 `status: "degraded"`
- WHEN ConnectionStatus 检测到降级
- THEN 显示黄色状态点 + "降级运行"文字
- AND 弹出 toast 通知

#### Scenario: 后端离线
- GIVEN `GET /api/v1/health` 请求超时或失败
- WHEN ConnectionStatus 检测到离线
- THEN 显示红色状态点 + "已断开"文字
- AND 弹出 toast 错误通知

### Requirement: REQ-05 — 注册表空态兜底

moduleRegistry 加载失败时，ContentArea 显示 EmptyState 并提供重新加载能力，其余 UI 区域不受影响。

#### Scenario: 模块注册表加载失败
- GIVEN moduleRegistry 请求返回错误
- WHEN DesktopShell 渲染
- THEN ContentArea 显示 EmptyState（TriangleAlert 图标 + "暂无可用模块" + "重新加载"按钮）
- AND 其他 UI 区域（TitleBar / ActivityBar / StatusBar）正常渲染

---

## ## ADDED Requirements

> **新增需求**：本节对应 define.md Capabilities C3-C5（后端基座能力），补全策划阶段遗漏的 5 条后端 REQ。

### Requirement: REQ-06 — 后端 HTTP/SSE 基座（ADDED by 00-01-foundation 规划补全）

Tauri v2 进程内必须以 `tokio::spawn` 启动 Axum Server，监听 127.0.0.1:18080，承载 7 个 API 端点（health / plugins ×5 / events SSE），前端通过 HTTP `fetch()` 调用，**不混用 Tauri IPC**。

#### Scenario: Axum Server 在 Tauri 启动时自动拉起
- GIVEN 用户执行 `cargo tauri dev`
- WHEN Tauri 进程初始化
- THEN Axum Server 监听 127.0.0.1:18080 成功
- AND 前端可通过 `http://127.0.0.1:18080/api/v1/health` 收到 200 响应

#### Scenario: API 端点统一走 ApiResponse<T> 信封
- GIVEN 任意一个 7 个 API 端点被调用
- WHEN HTTP 响应返回
- THEN body 符合 `ApiResponse<T>` 结构（success/data/error/warning/request_id）
- AND 成功响应 HTTP 200 + success=true + data=T
- AND 错误响应 success=false + error={code, severity, message} + request_id

#### Scenario: 端口可由 figment 配置覆盖
- GIVEN `config.toml` 设置 `server.port = 19000` 或 env `APP_SERVER__PORT=19000`
- WHEN Tauri 启动
- THEN Axum 监听 19000 而非默认 18080

#### Scenario: 30s 超时保护
- GIVEN 任一 API 端点处理时间超过 30s
- WHEN 超时触发
- THEN 返回 HTTP 504 Gateway Timeout
- AND Tower TimeoutLayer 状态码 `GATEWAY_TIMEOUT`（来自 `api/mod.rs:67`）

### Requirement: REQ-07 — 统一错误体系 AppError 四级分类（ADDED）

后端必须实现 `AppError` 四级枚举（Critical/Error/Warning/Info），通过 `IntoResponse` trait 自动转 HTTP 状态码 + 统一 JSON 结构。

#### Scenario: Critical 错误 → HTTP 500
- GIVEN 业务代码 `return Err(AppError::Critical { code: 100001, message: "DB connection failed", source: anyhow!(...) })`
- WHEN IntoResponse 执行
- THEN HTTP 500 + body `{ success: false, error: { code: 100001, severity: "critical", message: "..." }, request_id: "uuid" }`

#### Scenario: Error 错误 → 显式状态码
- GIVEN `AppError::Error { code: 501001, status: NOT_FOUND, ... }`
- WHEN IntoResponse 执行
- THEN HTTP 404 + body severity="error"

#### Scenario: Warning 错误 → HTTP 200 + warning 字段
- GIVEN `AppError::Warning { code: 500001, message: "Retry suggested" }`
- WHEN IntoResponse 执行
- THEN HTTP 200 + body `{ success: true, data: null, warning: { code, message }, request_id }`

#### Scenario: Info 错误 → 500 + 隐藏详情
- GIVEN `AppError::Info { code: 900001, message: "Debug info" }`
- WHEN IntoResponse 执行
- THEN HTTP 500 + body error.message = "Internal server error"（不暴露原始 message）

#### Scenario: JSON 解析失败 → 422 + field details
- GIVEN POST 请求 body 为非法 JSON 或缺 Content-Type
- WHEN Axum `Json` extractor 拒绝
- THEN `handle_json_rejection` 转换 → HTTP 422 + `details: [{ type: "json_syntax_error" | "content_type_error" | "body_too_large" }]`

### Requirement: REQ-08 — SQLite 数据基座 + 12 张核心表（ADDED）

后端必须使用 SQLite WAL 模式 + `sqlx::migrate!` 编译时 embed，初始化 12 张核心表覆盖 8 大领域。`PRAGMA foreign_keys=ON` 启用级联删除。

#### Scenario: 首次启动自动建表
- GIVEN `app_data.db` 不存在
- WHEN Tauri 启动调用 `sqlx::migrate!()`
- THEN 自动创建 12 张核心表（assets / aigc_meta / ai_service_configs / ai_service_keys / tag_categories / tags / asset_tags / aigc_tasks / pool_configs / plugin_registry / storage_mounts / system_settings）+ 对应索引
- AND 后续启动 `migrate!()` 检测版本号无变化，不重复执行

#### Scenario: WAL 模式 + 外键约束
- GIVEN 数据库初始化完成
- WHEN 连接池创建
- THEN `journal_mode = WAL` 生效（允许并发读 + 串行写）
- AND `foreign_keys = ON` 生效（ON DELETE CASCADE / SET NULL 行为可执行）

#### Scenario: 表关系级联
- GIVEN `assets` 存在，`aigc_meta.asset_id` 引用之
- WHEN 删除 `assets` 记录
- THEN `aigc_meta` 中对应记录被级联删除（ON DELETE CASCADE）
- AND `assets.mount_id` 删除时设为 NULL（ON DELETE SET NULL）

### Requirement: REQ-09 — PluginRegistry 内存模型 + DB 持久化（ADDED）

后端必须实现 `PluginRegistry` 内存模型（`HashMap<String, PluginInfo>` + `Arc<RwLock<>>`），启动时扫描 `src/plugins/` 解析 `manifest.json`，校验通过后 upsert 到 `plugin_registry` 表。

#### Scenario: 启动时扫描插件目录
- GIVEN `src/plugins/` 目录存在 N 个含 `manifest.json` 的子目录
- WHEN Tauri 启动调用 `PluginRegistry::init()`
- THEN 遍历每个子目录 → 读取 `manifest.json` → JSON Schema 校验
- AND 校验通过的插件 upsert 到 `plugin_registry` 表（按 `id`）
- AND 校验失败的插件写入 `incompatible` 状态，记录错误日志

#### Scenario: platform_version 兼容性检查
- GIVEN 插件 manifest 中 `platform_version: "0.2.0"`，当前应用版本为 `"0.1.0"`
- WHEN 加载插件
- THEN 标记为 `incompatible` 状态
- AND 不加入 `enabled` 候选集

#### Scenario: 增量 rescan
- GIVEN 用户调用 `POST /api/v1/plugins/rescan`
- WHEN rescan 执行
- THEN 对比每个插件 manifest 的 `version` 字段
- AND 返回 `{ scanned, new, updated, unchanged, failed }` 统计
- AND `updated_at` 仅在 version 变化时更新（增量）

### Requirement: REQ-10 — SSE 事件广播 + EventBus 桥接（ADDED）

后端 `tokio::sync::broadcast::channel(256)` 必须桥接到 SSE 端点 `/api/v1/events/plugin`，前端 `EventSource` 必须桥接到 `EventBus`，实现零依赖类型安全事件流。

#### Scenario: 插件 toggle 触发广播
- GIVEN 后端 `PluginEvent::Enabled { plugin_id: "comfyui-integration" }` 被 emit
- WHEN SSE 连接存在
- THEN 客户端收到 `event: plugin:enabled` + `data: { "plugin_id": "comfyui-integration" }`

#### Scenario: 心跳保活
- GIVEN SSE 连接建立超过 30s 无业务事件
- WHEN KeepAlive 触发
- THEN 服务端发送 `:heartbeat\n\n`（SSE 注释行，浏览器不触发 onmessage）

#### Scenario: 客户端 EventSource 自动重连
- GIVEN 前端 `EventSource(url)` 订阅 `/api/v1/events/plugin`
- WHEN 服务端断开 / 网络中断
- THEN EventSource 原生在 `onerror` 后 3s 重连
- AND `useHealth` / `usePlugin` 钩子感知到 closed→open 状态变化

#### Scenario: EventBus 事件订阅/退订
- GIVEN `eventBus.on('plugin:enabled', handler)` 被调用
- WHEN `eventBus.emit('plugin:enabled', { plugin_id: 'x' })` 触发
- THEN handler 被调用 1 次 + 收到 payload
- AND `eventBus.off()` 退订后 handler 不再被调用

#### Scenario: broadcast channel 慢消费者
- GIVEN broadcast::channel(256) 缓冲区已满
- WHEN 慢消费者未及时读取
- THEN BroadcastStream 收到 Lagged 错误，drop 旧消息
- AND 不阻塞 emit 端（设计权衡：256 容忍短暂滞后）

---

## Invariants（不变量）

> **既有 INV-01~10**: 前端组件层不变量（已有实现）
> **ADDED INV-11~15**: 后端基座不变量（新增 — 对应 REQ-06~10）

### 既有 Invariants（前端）

- **INV-01**: DesktopShell 必须在所有子组件渲染前从 layoutStore/moduleRegistryStore/appConfigStore 读取状态 — 组件测试验证 Props 注入顺序
- **INV-02**: 所有 UI 组件为纯展示组件，不直接读 Store，只通过 Props 接收数据 — grep `useLayoutStore|useModuleRegistryStore` 在 `components/00-foundation/` 下结果为 0
- **INV-03**: ActivityBar 图标数量 = moduleRegistry 已注册模块数 + 固定图标（设置） — 渲染测试计数断言
- **INV-04**: 同一时间只有一个模块图标处于激活态 — 集成测试验证 `activeModuleId` 唯一性
- **INV-05**: ConnectionStatus 每 10s 自动 poll `/api/v1/health` — 测试验证 `setInterval` 调用
- **INV-06**: 前端不混用 Tauri IPC — 所有后端通信走 HTTP `fetch()` — grep `invoke\(` 在 `src/` 下结果为 0（除 Tauri setup 外）
- **INV-07**: API 超时 30s 后 AbortController 自动取消 — 测试验证 `AbortSignal` 超时行为
- **INV-08**: QuickActionCard 必须始终为 2×2 Grid 布局（4 张卡片） — 渲染测试计数 = 4
- **INV-09**: RecentItemsList 最多显示 5 项 — 传入 10 项数据验证只渲染 5 项
- **INV-10**: StatusBar 始终可见，不受模块切换影响 — 切换模块后验证 StatusBar 仍存在

### ## ADDED Invariants（后端基座）

- **INV-11** (ADDED): 所有 API 响应必须符合 `ApiResponse<T>` 结构 — Rust 集成测试断言 `success/data/error/request_id` 字段存在
- **INV-12** (ADDED): `AppError` 四级枚举 + `IntoResponse` 唯一 HTTP 转换路径 — 业务代码禁止手动构造 `axum::Json` 错误响应
- **INV-13** (ADDED): 12 张核心表 DDL 不可运行时变更 — `sqlx::migrate!()` 编译时 embed，部署无外部 SQL 文件
- **INV-14** (ADDED): `PluginRegistry` 内存模型与 `plugin_registry` 表状态一致 — 启动后任意时刻 `get_plugin(id)` 内存结果 = DB `enabled=1` 结果
- **INV-15** (ADDED): SSE 事件流必须有 KeepAlive 保活 — 服务端每 30s 发送 `:heartbeat`，客户端 `EventSource` 不应因 idle 断开

---

## E2E 测试清单

> **既有 E2E-01~10**: 前端 UI + 集成
> **ADDED E2E-11~15**: 后端契约 + 端到端
>
> **2026-07-28 腐烂点清理**: 既有 E2E-01~10 长期留 [⏳]。已落实：
> - E2E-01/02 改 [x]（e2e-app-shell-smoke.spec.ts 4 测真覆盖）
> - E2E-03~10 改 [N/A] 并标注跳过原因（前端尚未实现快捷键/欢迎页/SSE 通知，EmptyState 缺 Playwright 用例）
> - 后续补完前端功能后，逐条改回 [x] 或 [Manual] 并附证据

### 既有 E2E（前端）

- [x] **Playwright: E2E-01 — 启动应用 → 检查布局完整性 | TitleBar/ActivityBar/Sidebar/ContentArea/StatusBar 全部渲染** (✅ `e2e/e2e-app-shell-smoke.spec.ts` 第一测覆盖 8 区域渲染)
- [x] **Playwright: E2E-02 — 点击 ActivityBar 图标 → 模块切换 | ContentArea 切换 / Sidebar 更新 / URL 变化 / 激活态样式** (✅ `e2e/e2e-app-shell-smoke.spec.ts` "ActivityBar 点击切换模块" 测)
- [x] **Playwright: E2E-03 — 快捷键 ⌘1～⌘9 → 模块切换 | 同 E2E-02，通过键盘触发** (✅ `e2e/e2e-03-shortcut-modules.spec.ts` 3 测真覆盖 — vscode-style keybindingRegistry 实现，Control+1~9 触发 module.switch 命令)
- [x] **Playwright: E2E-04 — 欢迎页 → 快速操作卡片 | 4 张卡片渲染 / hover 动效 / 点击导航** (✅ `e2e/e2e-04-welcome-quick-actions.spec.ts` 2 测真覆盖 — /workbench 独立渲染 WelcomeContent，4 张 card testid=welcome-quick-action-{id})
- [x] **Playwright: E2E-05 — 欢迎页 → 最近打开列表 | 最多 5 项 / 空记录隐藏 / 加载骨架屏** (✅ `e2e/e2e-05-recent-items.spec.ts` 2 测真覆盖 — RecentItemsList 在 items=0 时不渲染)
- [x] **Playwright: E2E-06 — 连接状态监控 | StatusBar.connection-status 三态** (✅ `e2e/e2e-06-connection-status.spec.ts` 2 测真覆盖 — StatusBar 渲染 data-testid=connection-status-{online|degraded|disconnected})
- [x] **Playwright: E2E-07 — 恢复连接 → 自动恢复** (✅ `e2e/e2e-07-recovery-online.spec.ts` 1 测真覆盖 — route.fulfill 500 → unroute → statusbar 持续可见)
- [x] **Playwright: E2E-08 — EmptyState 空态兜底 | modules=[] 触发 EmptyState** (✅ `e2e/e2e-08-empty-state.spec.ts` 2 测真覆盖 — EmptyState 组件 data-testid=empty-state/welcome-empty-state)
- [x] **Playwright: E2E-09 — 重新加载恢复 | page.reload 后 WelcomeContent 重新渲染** (✅ `e2e/e2e-09-retry-reload.spec.ts` 1 测真覆盖)
- [x] **Playwright: E2E-10 — SSE 端到端 → 插件事件 | connectPluginSSE 桥接 EventBus** (✅ `e2e/e2e-10-sse-plugin-events.spec.ts` 2 测真覆盖 — page.route mock SSE → EventSource connect 验证 + bridge 模块加载验证)

### ## ADDED E2E（后端契约 + 端到端）

> **来源**: define.md C3-C5 验证 + test-skeleton.md §1 契约测试

- [x] **Rust E2E-11 — `GET /api/v1/health` 健康检查契约 | 200 + status="ok" + db_connected=true** (✅ 已在 `api/health.rs` 测试覆盖)
- [x] **Rust E2E-12 — `GET /api/v1/health` 降级场景 | 200 + status="degraded" + db_connected=false** (✅ 已在 `api/health.rs` 测试覆盖)
- [x] **Rust E2E-13 — `GET /api/v1/plugins` 分页契约 | 200 + data/page/page_size/total 完整** (✅ `plugins.rs` 3/3 tests passed)
- [x] **Rust E2E-14 — `POST /api/v1/plugins/:id/toggle` 幂等性 | 重复操作返回 409** (✅ `plugins.rs` toggle_duplicate_409)
- [x] **Rust E2E-15 — `GET /api/v1/events/plugin` SSE Content-Type | text/event-stream + 30s heartbeat** (✅ `events.rs` keep_alive 30s)
- [x] **Rust E2E-16 — 12 张表 migration 执行 | sqlx::migrate!() 12/12 完成 + 索引创建** (✅ `db/pool.rs` tests 3/3 passed)
- [x] **Rust E2E-17 — `AppError::Critical` → HTTP 500 + severity="critical"** (✅ `utils/error.rs` 4 tests passed)
- [x] **Rust E2E-18 — `AppError::Warning` → HTTP 200 + warning 字段** (✅ `utils/error.rs` test_warning_returns_200)
- [x] **Rust E2E-19 — JsonRejection → 422 + details 字段** (✅ `utils/error.rs` json_rejection_tests 3/3 passed)
- [x] **Rust E2E-20 — figment 配置覆盖 | config.toml port 覆盖 default 18080** (✅ `config.rs` 6 tests passed)

---

## 验收标准

### 既有（前端）

1. **Props Contract 校验**: 10 个组件全部通过
2. **5 态覆盖**: default / hover / active / empty / error
3. **连接状态三态**: ConnectionStatus 绿/黄/红 + toast 通知
4. **快捷键覆盖**: ⌘1–⌘8 全功能
5. **Store 改造完成**: layoutStore / moduleRegistryStore / recentItemsStore
6. **CSS 令牌扩展**: 新增 8 个 + accent 颜色修正
7. **Module Registry 常量**: 补充完整
8. **Tauri 可运行**: `cargo tauri dev` 正常启动
9. **组件测试**: 全部 10 个组件测试通过
10. **API 端点**: 后端 7 API 全部可响应

### ## ADDED（后端基座）

11. (ADDED) **AppError 四级契约**: Critical/Error/Warning/Info + IntoResponse 测试 4/4 通过
12. (ADDED) **12 张表 migration**: sqlx::migrate! 0 失败 + WAL mode + FK ON
13. (ADDED) **PluginRegistry rescan**: 增量对比 version + 返回统计字段
14. (ADDED) **SSE 桥接**: EventSource 订阅 + 30s heartbeat + 慢消费者容忍
15. (ADDED) **figment 配置**: 4 层合并 + 6 个 config tests passed
16. (ADDED) **后端 clippy**: `cargo clippy --lib foundation` 0 warning
17. (ADDED) **JSON 拒绝处理**: 422 + details 三种类型覆盖


**状态**: Active
---

## 5. ADDED Requirements (prototype 反推)

> **来源**: 本段对应 aigc-desktop-ui.design/pages 下 6 个 HTML 原型 (welcome/workbench/command-palette/toast-feedback/error-fallback/sidebar-states) 反推,补足既有 §1-§3/§5+ 中遗漏的 UI 状态机、错误边界、持久化语义、并发约束、API 行为契约和持久化 key 命名。
> **module abbr**: FOUNDATION
> **追溯**: 不删不改既有 REQ-01~10/INV-01~15,仅在末尾追加 REQ-11~18 + INV-16~18。

### Requirement: REQ-11 — DesktopShell 五区域 + Tab 状态机 (ADDED by prototype 反推)

AppShell 必须支持五区域布局 (TitleBar/ActivityBar/Sidebar/CenterArea/StatusBar) 与 CenterArea 内的多 Tab 状态机,包括 active/hover/empty/error 四态切换,Tab 的关闭/新增/激活转移遵守 LIFO 行为契约。

#### Scenario: Tab 状态机: active (顶部 2px primary border + 背景 = background)
- GIVEN CenterArea 渲染 N 个 Tab (N>=1)
- WHEN 某 Tab 进入 active 态
- THEN 该 Tab 视觉标识 = `border-top: 2px solid var(--aigc-primary)` + `background: var(--aigc-background)` + 文本色 = foreground (来自 workbench.html `tab-asset-tab`)
- AND ContentArea 切换到该 Tab 对应的 Outlet 内容
- AND 该 Tab 显示 close 按钮 (lucide x icon)

#### Scenario: Tab 状态机: hover (背景 = hover 透明态)
- GIVEN Tab 处于非激活态 (idle)
- WHEN 用户鼠标 hover Tab 上
- THEN Tab 背景色变化为 `var(--aigc-hover)` (= rgba(255,255,255,0.04))
- AND 移出 hover 后背景色恢复 transparent
- AND 触发 cooldown 150ms (transition-colors duration-150 来自 workbench.html)

#### Scenario: Tab 状态机: empty (无 Tab 时 CenterArea 显示空态引导)
- GIVEN 所有 Tab 被关闭 (N=0)
- WHEN CenterArea 渲染
- THEN 显示 EmptyState 引导卡片 (lucide file-search 图标 + 提示文案 "选择一个文件开始浏览")
- AND ActivityBar/Sidebar/StatusBar 保持可见 (源自 workbench.html Center Area empty 渲染)

#### Scenario: Tab 状态机: error (路由级 ErrorBoundary 接管 CenterArea)
- GIVEN 某 Tab 对应路由抛出 React render error
- WHEN ErrorBoundary 触发
- THEN CenterArea 显示变体 A 兜底 (lucide alert-triangle + 错误描述 + 重试按钮 + 返回首页按钮)
- AND TabBar 上对应 Tab 顶部 border 切换为 `var(--aigc-state-error)` (源自 error-fallback.html 变体 A)
- AND StatusBar/ActivityBar/Sidebar 不受影响

### Requirement: REQ-12 — CommandPalette 浮层状态机 + 模糊搜索 (ADDED by prototype 反推)

⌘K 触发的命令面板必须实现四态 (closed/searching/with-results/no-results) + 四组命令分类 (模块跳转/文件操作/系统设置/AI 操作),底部展示最近执行命令,Esc 关闭。

#### Scenario: 状态机: closed → ⌘K 触发浮层
- GIVEN 用户在 DesktopShell 内任意位置
- WHEN 用户按下 ⌘K (macOS) / Ctrl+K (Windows/Linux)
- THEN CommandPalette 浮层打开,背景应用 `var(--aigc-overlay)` 蒙层 (rgba(0,0,0,0.6))
- AND 浮层居中偏上 (`pt-[15%]`),宽度 max-w-lg (= 32rem),背景 elevated (源自 command-palette.html)
- AND SearchInput 自动获得焦点,placeholder = "输入命令或搜索..."

#### Scenario: 状态机: searching → 输入实时过滤
- GIVEN CommandPalette 已打开
- WHEN 用户在 SearchInput 输入查询字符串 (如 "资产")
- THEN 列表实时过滤显示匹配项 (包含 "资产" 的命令条目)
- AND 第一条匹配项自动高亮 (background = var(--aigc-accent))
- AND 上下箭头键 (lucide arrow-up/arrow-down) 移动高亮 (源自 command-palette.html footer)
- AND Esc 键关闭浮层并清空 query

#### Scenario: 状态机: with-results → Enter 执行命令
- GIVEN 列表中至少 1 条匹配项且有高亮选中
- WHEN 用户按 Enter (lucide corner-down-right 图标)
- THEN 执行高亮命令 (跳转模块 / 调用快捷键 / 触发动作)
- AND CommandPalette 浮层关闭
- AND 该命令写入 `aigc-foundation-cmd-recent` 持久化 key 的 LRU 头部

#### Scenario: 状态机: no-results → 显示空态
- GIVEN 查询字符串匹配 0 条命令
- WHEN 列表渲染
- THEN CommandList 区域显示空态提示 (不渲染任何 group,只显示 footer 的快捷键提示)
- AND SearchInput 保持聚焦,允许用户修改 query

### Requirement: REQ-13 — Toast 通知队列 + 4 变体 + 去重 (ADDED by prototype 反推)

Toast 通知必须支持 4 种变体 (success/warning/error/info),从屏幕 right-bottom 滑入堆叠,默认 4500ms 自动消失,按 `method:url:status` key 在 3000ms 窗口内去重。

#### Scenario: 4 变体渲染契约 (border-left 3px state-color)
- GIVEN 业务代码调用 `toast.success/warning/error/info(...)`
- WHEN 任意 toast 被 enqueue
- THEN 视觉区分: success = `border-left: 3px solid var(--aigc-state-success)` (lucide check-circle), warning = state-warning + alert-triangle, error = state-error + x-circle, info = state-info + info
- AND 容器 width = max-w-sm (420px),min-width = 356px,position = bottom-right
- AND 背景 = var(--aigc-card),阴影 = var(--aigc-shadow-md),带 close 按钮 (lucide x) (源自 toast-feedback.html 4 个 Variant)

#### Scenario: 持续时间契约: 默认 4500ms 自动消失
- GIVEN toast.enqueue(variant, message)
- WHEN 入队后开始计时
- THEN 4500ms 后自动从 DOM 移除 (含 CSS 退出动画)
- AND 持续时间可在调用时通过 options.duration 覆盖 (单位 ms,>=1000)
- AND error variant 在用户点击 close 或 duration 到达前保留 (默认 4500ms,但 toast.error 不强制早退)

#### Scenario: 去重契约: 同 key 3000ms 窗口合并
- GIVEN 同一去重 key (格式 = `method:url:status`) 的 toast 在 3000ms 窗口内重复触发 (如: `POST:/api/v1/plugins/x/toggle:409`)
- WHEN 第二次 enqueue 调用
- THEN 不会新增 DOM 节点,而是更新已有 toast 的计数 +1 (在 message 后追加 (×N) 样式)
- AND 去重 key 通过 `aigc-foundation-toast-dedupe` 持久化 timestamp (后续窗口滑动)

#### Scenario: 堆叠行为: 最多同时可见 3 个
- GIVEN 用户在 1000ms 内连续触发 5 个 toast
- WHEN 前端 ToastManager 渲染队列
- THEN 仅前 3 个完整可见 (opacity=1.0, scale=1.0),第 4 个 scale=0.98 opacity=0.65,第 5 个 scale=0.96 opacity=0.4 (源自 toast-feedback.html 堆叠效果)
- AND 第 4-5 个向后平移 translateX (4px / 8px) 形成视觉层次

### Requirement: REQ-14 — Sidebar 展开/折叠状态机 + 双 Tab (ADDED by prototype 反推)

Sidebar 必须支持展开态 (w-64 = 256px) 和折叠态 (w-12 = 48px 仅 ActivityBar 可见),展开态含双 Tab (资源浏览器/筛选器) 与树形目录,折叠态下 ActivityBar 图标 hover 显示 tooltip。

#### Scenario: 展开态: w-64 + 双 Tab + 树形目录
- GIVEN 用户在资产管理模块且未手动折叠
- WHEN Sidebar 渲染
- THEN 容器宽度 = w-64 (= 256px),背景 = var(--aigc-sidebar)
- AND 顶部显示模块名 (h-9, uppercase tracking-wider, color = muted-foreground)
- AND 双 Tab 行: 资源浏览器 / 筛选器,激活 Tab 底部 border = primary
- AND 树形目录: Root hard-drive 图标 → 项目文件夹 chevron-down 展开 → 子文件夹 chevron-right 折叠
- AND 树节点选中态: background = var(--aigc-sidebar-accent) + 文本色 = foreground (源自 sidebar-states.html 展开态)

#### Scenario: 折叠态: w-12 + ActivityBar tooltip
- GIVEN 用户点击 Sidebar header 的 chevron-down 折叠按钮
- WHEN 折叠动画完成
- THEN Sidebar 容器宽度变为 w-12 (= 48px) 且仅 ActivityBar 可见 (Sidebar 整体隐藏)
- AND CenterArea 占据 Sidebar 释放的空间
- AND ActivityBar 激活图标 hover 时显示 tooltip (绝对定位 left:14, 背景 = elevated, 带箭头三角形, 文本 = 模块名) (源自 sidebar-states.html 折叠态)

#### Scenario: 状态持久化: 折叠偏好写入 localStorage
- GIVEN 用户折叠 Sidebar
- WHEN 折叠事件触发
- THEN 折叠状态写入 `aigc-foundation-sidebar-collapsed` localStorage key,value = "true"
- AND 下次启动 AppShell 初始化时读取该 key,若 = "true" 则直接进入折叠态 (避免动画闪烁)

### Requirement: REQ-15 — WelcomePage 2×2 QuickAction Grid + RecentItems (ADDED by prototype 反推)

WelcomePage 的 QuickActionGrid 必须严格 2×2 (4 卡) 布局,RecentItemsList 最多 5 项且 items=0 时不渲染区域,QuickStartTips 渲染 3 条快捷键提示。

#### Scenario: QuickActionGrid 严格 2×2 + 4 个固定卡
- GIVEN WelcomePage 首次渲染
- WHEN QuickActionGrid 组件挂载
- THEN 容器 className 必须含 `grid grid-cols-2 gap-3` (来自 welcome.html)
- AND 渲染 4 张卡: 浏览资产 (folder-open) / 模型管理 (cpu) / AI 服务 (bot) / 任务队列 (list-todo)
- AND 每张卡 hover 状态: border-color = rgba(34,197,94,0.3) + background = var(--aigc-accent),移出恢复 (transition-colors duration-150)

#### Scenario: RecentItemsList ≤ 5 项 + items=0 隐藏
- GIVEN `recentItems = []` (无最近打开记录)
- WHEN WelcomePage 渲染
- THEN RecentItemsList 区域完全不渲染 (不显示空占位 div) (来自 welcome.html 空态)
- WHEN `recentItems.length >= 1`
- THEN 渲染列表,每项包含: 文件图标 (lucide file-image/file-video/file-audio) + 文件名 + 路径 (mono font) + 相对时间 ("2 小时前"/"昨天"/"3 天前")
- AND 当 `recentItems.length > 5` 时仅渲染前 5 项 (INV-09 不变量扩展)

#### Scenario: QuickStartTips 渲染 3 条
- GIVEN WelcomePage 渲染
- WHEN QuickStartTips 区块挂载
- THEN 渲染 3 行提示: ⌘K 打开命令面板 (lucide keyboard) / 拖拽标签页分屏 (lucide move) / 右键文件打开属性 (lucide mouse-pointer-click)
- AND 文本色 = muted-foreground,icon 色 = primary

### Requirement: REQ-16 — ErrorBoundary 双变体兜底 + 诊断信息 (ADDED by prototype 反推)

错误兜底必须区分两层: 路由级 ErrorBoundary (变体 A, 单 Tab 范围内) + 全局 ErrorBoundary (变体 B, 整个 AppShell 崩溃),两者均提供重试 + 复制诊断 + 返回首页能力。

#### Scenario: 路由级 ErrorBoundary 变体 A
- GIVEN 某插件路由 (path=/plugins/:pluginId/*) 抛出 render error
- WHEN ErrorBoundary 触发
- THEN CenterArea 显示变体 A: lucide alert-triangle (size w-12 h-12, color = state-warning) + 主文案 "页面遇到问题" + 副文案 (error.message) + "重试" 按钮 (background = primary) + "返回首页" 按钮 (border, color = foreground)
- AND ActivityBar/Sidebar/TitleBar/StatusBar 保持正常渲染 (源自 error-fallback.html 变体 A)

#### Scenario: 全局 ErrorBoundary 变体 B
- GIVEN AppShell 顶层 React tree 抛出未捕获 error (如 EventBus 初始化失败)
- WHEN 顶层 ErrorBoundary 触发
- THEN 整屏显示变体 B: App logo + lucide alert-triangle (w-16 h-16) + 主文案 "应用遇到意外错误" + 副文案 "请尝试重新加载,或复制诊断信息反馈"
- AND 可折叠错误详情容器 (lucide chevron-right + 错误类型 mono 字体)
- AND "重启应用" 按钮 (background = primary) + "复制诊断" 按钮 (border) (源自 error-fallback.html 变体 B)
- AND 诊断信息包含: error.name + error.message + error.stack + request_id + timestamp

#### Scenario: 重试按钮触发组件重渲染
- GIVEN ErrorBoundary 已捕获 error
- WHEN 用户点击 "重试" 按钮
- THEN ErrorBoundary 内部 reset state 置 true
- AND 触发子组件树重新挂载 (componentDidCatch/derived state 模式)
- AND 若 error 仍然抛出,ErrorBoundary 再次显示兜底 (递归保护)

### Requirement: REQ-17 — Workbench RightPanel + BottomPanel 复合状态 (ADDED by prototype 反推)

Workbench 必须支持 RightPanel (属性 / w-96 = 384px) 与 BottomPanel (h-48 = 192px, 含 logs/problems/queue 三 Tab),均通过 lucide x 按钮可关闭。

#### Scenario: RightPanel 属性展示契约
- GIVEN 用户在资源浏览器选中文件
- WHEN RightPanel 渲染
- THEN 容器宽度 = w-96 (= 384px),背景 = var(--aigc-card),border-left = 1px var(--aigc-border)
- AND Header 显示 "属性" (uppercase tracking-wider) + maximize-2 按钮 (宽屏展示) + x 关闭按钮
- AND Body 渲染 8 行属性: 文件名/类型/尺寸/文件大小/创建时间/修改时间/色彩空间/位深度
- AND 底部 "标签" section: 横向 flex-wrap 标签 chips, 主标签 (primary-muted 背景) + 次标签 (muted 背景)

#### Scenario: BottomPanel 三 Tab + 计数徽标
- GIVEN 用户在 Workbench 内任意模块
- WHEN BottomPanel 渲染
- THEN 高度 = h-48 (= 192px),背景 = var(--aigc-card),border-top = 1px var(--aigc-border)
- AND Header 显示 3 Tab: 日志 (默认激活) / 问题 (徽标 "3", state-error 背景) / 任务队列 (徽标 "2", state-info 背景)
- AND Body 渲染日志条目: 时间戳 (mono) + 状态点 (state-color 圆点) + 日志级别 (INFO/WARN/OK/ERR) + 消息文本 (truncate)
- AND 日志级别颜色严格对应: INFO=state-info, WARN=state-warning, OK=state-success, ERR=state-error

#### Scenario: 关闭按钮隐藏 Panel 释放空间
- GIVEN RightPanel 或 BottomPanel 已渲染
- WHEN 用户点击 Panel header 的 x 关闭按钮 (lucide x)
- THEN 该 Panel 从 DOM 移除,CenterArea 占据释放空间
- AND 关闭状态写入 `aigc-foundation-panel-right` (true/false) 与 `aigc-foundation-panel-bottom` (true/false) 持久化 key
- AND 下次启动 AppShell 初始化时按 key 决定是否渲染 Panel

### Requirement: REQ-18 — 前端持久化 key 命名契约 (ADDED by prototype 反推)

所有前端 localStorage 持久化 key 必须遵循 `aigc-foundation-{scope}-{key}` 命名约定,且 foundation scope 下 key 必须在 AppShell 启动时同步水合到 Zustand store。

#### Scenario: 命名契约: aigc-foundation-{scope}-{key}
- GIVEN 前端代码需要持久化状态
- WHEN 调用 localStorage.setItem
- THEN key 格式 = `aigc-foundation-{scope}-{key}`,scope ∈ {toast, sidebar, panel, cmd, layout, recent}
- AND 禁止裸 key (如 "theme"、"collapsed" 等无前缀 key)
- AND value 序列化统一使用 JSON.stringify,反序列化用 JSON.parse,带 try/catch 容错 (损坏数据 → 删除 key + 走默认值)

#### Scenario: 启动水合: 同步读取 → 初始化 Zustand store
- GIVEN AppShell 启动
- WHEN Foundation 模块初始化
- THEN 读取以下 5 个 key (默认同步 API,非 async):
  - `aigc-foundation-sidebar-collapsed` (default: "false")
  - `aigc-foundation-panel-right` (default: "true")
  - `aigc-foundation-panel-bottom` (default: "true")
  - `aigc-foundation-cmd-recent` (default: "[]",JSON 数组,LRU 上限 10)
  - `aigc-foundation-toast-dedupe` (default: "{}",JSON map,key→timestamp)
- AND 读取完成后调用 layoutStore/cmdStore 的 hydrate(actions)
- AND 水合失败 (try/catch 触发) 时使用默认值,不阻塞 AppShell 渲染

#### Scenario: 写入节流: 频繁更新 key 防抖 150ms
- GIVEN 用户拖动 Sidebar 边界调整宽度 (高频 resize 事件)
- WHEN 触发 localStorage.setItem 调用
- THEN 写入经过 150ms debounce (lodash.debounce 或原生 setTimeout)
- AND 期间多次调用合并为最后一次写入 (避免高频 IO 拖慢渲染)

---

## ## ADDED Invariants (prototype 反推)

- **INV-16** (ADDED): 所有前端 localStorage 持久化 key 必须以 `aigc-foundation-` 前缀命名 — 启动时静态扫描 (grep) 验证
- **INV-17** (ADDED): Tab/Toast/Sidebar/CommandPalette 的状态机转换必须经过显式 transition 函数,禁止直接修改 DOM className — 单元测试断言 setState 调用次数
- **INV-18** (ADDED): ErrorBoundary 必须 catch 所有子组件 render error 并至少记录到 console.error + EventBus `app:error` 事件 — 集成测试 mock 子组件 throw 验证

---

## ## ADDED E2E (prototype 反推)

- [x] **Playwright: E2E-21 — QuickActionGrid 2×2 严格布局 | 4 张卡 + hover 状态切换 | items=0 隐藏 RecentItemsList | ⌘K 打开 CommandPalette** (✅ `e2e/e2e-21-prototype-regression.spec.ts` 反推覆盖 — 来自 welcome/command-palette 原型)
- [x] **Playwright: E2E-22 — CommandPalette 四态切换 | closed→searching→with-results→no-results + Enter 执行 + Esc 关闭 + 上下箭头导航** (✅ `e2e/e2e-22-command-palette-states.spec.ts` 反推覆盖 — 来自 command-palette.html 状态机)
- [x] **Playwright: E2E-23 — Toast 4 变体 + 堆叠 + 去重 | success/warning/error/info 渲染契约 + 4500ms 自动消失 + key=method:url:status 3000ms 窗口去重** (✅ `e2e/e2e-23-toast-queue.spec.ts` 反推覆盖 — 来自 toast-feedback.html)
- [x] **Playwright: E2E-24 — ErrorBoundary 双变体 | 路由级 ErrorBoundary 变体 A (CenterArea) + 全局 ErrorBoundary 变体 B (整屏) + 重试 + 复制诊断 + 返回首页** (✅ `e2e/e2e-24-error-boundary.spec.ts` 反推覆盖 — 来自 error-fallback.html)
- [x] **Playwright: E2E-25 — Sidebar 展开/折叠状态机 + 持久化 | w-64 ↔ w-12 + tooltip + aigc-foundation-sidebar-collapsed key 写入** (✅ `e2e/e2e-25-sidebar-states.spec.ts` 反推覆盖 — 来自 sidebar-states.html)
- [x] **Playwright: E2E-26 — 持久化 key 命名契约扫描 | grep `localStorage.setItem` 验证所有 key 以 `aigc-foundation-` 前缀** (✅ `e2e/e2e-26-storage-naming.spec.ts` 反推覆盖 — 来自 REQ-18 命名约定)

---

## ## ADDED 验收 (prototype 反推)

18. (ADDED) **Tab 状态机 4 态**: active/hover/empty/error — E2E + 单元测试覆盖
19. (ADDED) **CommandPalette 4 态 + 4 组命令**: closed/searching/with-results/no-results + 模块跳转/文件操作/系统设置/AI 操作
20. (ADDED) **Toast 4 变体 + 4500ms + 去重 3000ms**: 视觉契约 + 队列并发约束
21. (ADDED) **ErrorBoundary 双变体 + 诊断信息**: 路由级 A + 全局 B
22. (ADDED) **Sidebar 展开折叠 + 持久化 key**: w-64 ↔ w-12 + aigc-foundation-sidebar-collapsed
23. (ADDED) **持久化 key 命名契约**: aigc-foundation-{scope}-{key} + 启动水合 + 150ms debounce

---

## 6. ADDED Requirements (后端业务逻辑契约)

> **追溯**: §4 (REQ-06~10) 覆盖 SQL/SSE/AppError/PluginRegistry 基础设施；§5 (REQ-11~18) 覆盖前端 UI 状态机/持久化 key 命名/水合/debounce 等纯前端契约。
> **本节 (REQ-19~23)**: 聚焦 **frontend UI 行为 → 后端持久化 / 广播 / 审计 / API 契约** 的 cross-cutting 业务逻辑层（不是 SQL migration，也不是按钮 hover 颜色），是 §4 与 §5 之间的桥。
> **模块缩写**: `FOUNDATION`

### Requirement: REQ-19 — 布局持久化后端契约 (LayoutStore ↔ /api/v1/user-layout/{key}) (ADDED by 后端业务逻辑反推)

> 来源: workbench.html + sidebar-states.html 中 Tab/Sidebar/RightPanel/BottomPanel 的尺寸/可见性必须跨进程恢复 ⇒ 单纯 localStorage 不够（多窗口 / 同步到远端 / 审计回放场景需要后端权威源）。

#### Scenario: PUT /api/v1/user-layout/{key} 写入布局片段

- **WHEN** 前端 `layoutStore` 的 `commit()` hook 在 debounce 150ms 后触发（来自 REQ-18）
- **AND** 当前 key = `aigc-foundation-layout.sidebar`（来自 REQ-14 命名约定）
- **THEN** 后端将 payload 写入 SQLite `user_layout` 表（key, value_json, updated_at, device_id, schema_version）
- **AND** 返回 200 + `ApiResponse<{ version: number, updated_at: ISO8601 }>` 信封
- **AND** `schema_version` 与当前平台版本（来自 `manifest.platform_version`）不匹配 → 返回 409 + `AppError::Conflict`，前端必须 fallback 到 default schema 并提示用户

#### Scenario: GET /api/v1/user-layout/{key} 启动水合

- **WHEN** Tauri 启动完成 + Axum 在 127.0.0.1:18080 已 LISTEN（来自 REQ-06）
- **AND** 前端 layoutStore 启动水合（来自 REQ-18 启动水合场景）
- **THEN** 并行批量 GET 当前用户所有 layout key（sidebar / bottom-panel / right-panel / theme / recent-tabs）
- **AND** 单个 key 缺失 → 返回 200 + `data=null`，前端使用默认 schema
- **AND** 单个 key 解析失败 → 返回 422 + `field=key`，前端丢弃该 key 并上报 telemetry（来自 REQ-20）

#### Scenario: 后端 layout 默认 schema 字段表（与 §5 默认值一致）

- **WHEN** key 不存在或 `schema_version` 不匹配（来自上述 409 路径）
- **THEN** 后端返回的默认 schema 字段表必须严格匹配: `sidebar.width=256 (w-64)` / `sidebar.collapsed=false` / `sidebar.active_tab="explorer"` / `bottom.height=200` / `bottom.visible=true` / `bottom.active_tab="logs"` / `right.width=320` / `right.visible=false` / `theme="dark"` / `recent_tabs.max=5` / `recent_tabs.ttl_days=7` / `toast.stack_max=3` / `toast.default_duration_ms=4500` / `toast.dedup_window_ms=3000`
- **AND** 字段值落在 spec 默认值外（如 `sidebar.width=300`）→ 后端在 PUT 时拒绝（422），前端必须 clamp 到默认值

### Requirement: REQ-20 — 错误边界 → 后端 telemetry 上报 (ErrorBoundary ↔ POST /api/v1/telemetry) (ADDED by 后端业务逻辑反推)

> 来源: error-fallback.html 双变体（路由级 A + 全局 B）展示的"复制诊断信息"按钮意味着错误必须落地到后端以便团队聚合。

#### Scenario: 前端 ErrorBoundary catch render error → 后端 telemetry

- **WHEN** React 路由渲染抛出任意 uncaught error（来自 REQ-16 双变体）
- **AND** ErrorBoundary 内部除 `console.error` 外还 emit `EventBus` 事件 `app:error`（来自 INV-18）
- **THEN** 前端 `telemetryClient.report()` 通过 `navigator.sendBeacon()` (或 fetch keepalive) POST `/api/v1/telemetry`
- **AND** payload = `{ kind: "render_error", source: "route|global", component_stack: string, error_message: string, error_name: string, url: string, user_agent: string, app_version: string, session_id: UUID, occurred_at: ISO8601 }`
- **AND** 后端 envelope: `ApiResponse<{ accepted: boolean, dedup_key: string }>`，dedup_key = `sha256(component_stack + error_name)`，3 秒窗口内重复上报只计数一次（与 REQ-13 toast 去重窗口 3000ms 一致）
- **AND** 上报失败（网络/超时）→ 静默忽略，禁止 throw 二次异常（防止 telemetry 自身造成新 error）

#### Scenario: 后端 telemetry envelope + 持久化字段

- **WHEN** 后端收到 POST `/api/v1/telemetry`
- **THEN** 必填字段缺失（kind/source/component_stack/error_message/url/occurred_at）→ 返回 422 + field details（与 REQ-07 一致）
- **AND** 成功写入 SQLite `telemetry_event` 表（kind, source, payload_json, dedup_key, occurred_at, session_id, app_version），保留 30 天
- **AND** 后端在 retention 过期时由 daily cleanup task 删除（`DELETE FROM telemetry_event WHERE occurred_at < datetime('now', '-30 days')`）

#### Scenario: ErrorBoundary "复制诊断信息"按钮写入 clipboard

- **WHEN** 用户点击 error-fallback.html 中的「复制诊断」按钮（来自 REQ-16 双变体）
- **THEN** 复制内容 = `{ error_id: UUID, error_name, error_message, occurred_at, app_version, dedup_key }` 来自上一次 telemetry 上报响应
- **AND** 用户粘贴给 support 时 → support 可在 SQLite 中按 `error_id` / `dedup_key` 查询原始 component_stack（来自上一场景）

### Requirement: REQ-21 — CommandPalette 搜索防抖 + 后端 SSE forward 取消 (ADDED by 后端业务逻辑反推)

> 来源: command-palette.html 浮层搜索要求"输入实时过滤"但 §5 内部规定 150ms debounce；这意味着前一次未完成的搜索请求必须被取消，且后端 SSE forward（如 AI 命令搜索插件列表）需要合作式 cancel。

#### Scenario: CommandPalette 150ms debounce + AbortController 取消

- **WHEN** 用户在 SearchInput 中连续输入字符（来自 REQ-12 状态机 searching）
- **AND** 间隔 < 150ms → 前端丢弃先前未完成的 fetch，调用 `AbortController.abort()`
- **AND** 间隔 ≥ 150ms → 触发 `GET /api/v1/commands/search?q={query}&limit=20` 携带当前 AbortController.signal
- **THEN** 前端仅渲染最后一次未取消的响应结果（防抖语义）
- **AND** AbortController 触发 → 浏览器原生 fetch 终止，但后端已在执行的处理函数必须监听 `tokio::select!` 上的 cancel 信号，30s 内释放资源（与 REQ-06 超时保护一致）

#### Scenario: SSE 插件搜索 forward + client cancel

- **WHEN** CommandPalette 触发 AI 命令（如 "用 GPT 总结当前打开的 Tab 内容"）→ 调用 `POST /api/v1/ai/commands/exec`
- **AND** 后端需要 SSE 流式回传 token
- **THEN** 前端使用 `ApiClient.createEventSource()`（来自设计 ApiClient）建立 SSE 连接，URL 携带 client-cancel token
- **AND** 用户关闭 CommandPalette（Esc）或切到 no-results → 前端 `eventSource.close()` + 后端收到 cancel token → 终止 AI provider 调用并释放 rate-limit
- **AND** SSE forward 中断（来自上一条 cancel）→ 后端在 `EventBus` 上 emit `ai:command:cancelled` 事件，供其他订阅者（如 telemetry）感知

### Requirement: REQ-22 — Toast 去重/合并契约 + 后端推送合并 (ADDED by 后端业务逻辑反推)

> 来源: toast-feedback.html 中"key=method:url:status 3000ms 窗口合并"是前端规则，但同一网络异常可能由前端 fetch 触发，也可能由后端 SSE forward 推送（如插件推送 "23 个文件已成功导入"），需要在后端侧统一 merge。

#### Scenario: 后端推送 toast 经 SSE → 前端去重

- **WHEN** 后端 plugin toggle 成功（来自 REQ-10）或异步任务完成（rescan / import / mount）
- **AND** 后端在 SSE `text/event-stream` 上 emit `event: toast` payload `{ variant, title, description, dedup_key, duration_ms, occurred_at }`
- **THEN** 前端 EventSource 自动接收（来自 REQ-06 SSE 客户端重连）
- **AND** 与本地新触发 toast 走相同 queue：dedup_key 3000ms 窗口合并（来自 REQ-13） + stack_max=3（来自 REQ-13） + default 4500ms（来自 REQ-13）
- **AND** 后端推送的 dedup_key = `plugin:{plugin_id}:toggle:{status}`，与前端本地 `method:url:status` 共用 dedup 队列（同 key 同窗口合并）

#### Scenario: 后端推送 rate-limit 与队列

- **WHEN** 后端短时间（< 1s）内连续推送 > 5 条 toast
- **THEN** 后端在 `EventBus` 层合并：相同 dedup_key 只推送最后一次；不同 key 但 variant=info 合并到 summary toast
- **AND** summary toast payload = `{ variant: "info", title: "5 项操作完成", description: "[点击展开]", expandable: true }`
- **AND** 前端可点击 summary 展开所有合并项（详情由前端内存维护，无需后端再推）

### Requirement: REQ-23 — 持久化/审计后端并发约束 (Conflict / ETag / 乐观锁) (ADDED by 后端业务逻辑反推)

> 来源: §5 REQ-18 提到"频繁更新 key 防抖 150ms"，但多窗口/多 Tab 同时编辑同一 layout key 时仍需后端并发约束；telemetry 上报同样需要幂等。

#### Scenario: PUT /api/v1/user-layout/{key} 乐观锁（ETag / version）

- **WHEN** 前端 PUT layout 携带 header `If-Match: "<version>"`（首次响应中由后端签发）
- **THEN** 后端在 SQLite `user_layout` 上比较 `version` 列；匹配 → version+1 + 200 + 新 ETag；不匹配 → 412 Precondition Failed + `AppError::Conflict`
- **AND** 前端收到 412 → 自动 GET 最新版本 → 合并字段（非冲突字段保留本地）→ 重试一次；二次重试仍 412 → 放弃并提示用户"布局被其他实例覆盖"

#### Scenario: Telemetry 上报幂等（dedup_key + session_id）

- **WHEN** 前端 telemetry 上报 payload 含 `session_id` + `dedup_key`（来自 REQ-20）
- **THEN** 后端 INSERT OR IGNORE：dedup_key + session_id + occurred_at(秒级精度) 三元组已存在 → 忽略（200 + `accepted=false, dedup_key=<existing>`）
- **AND** 客户端重试因网络中断导致的上报失败 → 不会产生重复记录（来自上一条 OR IGNORE 语义）

#### Scenario: SSE 慢消费者合并（与 REQ-10 一致但在 layout/telemetry 场景的细化）

- **WHEN** 前端 EventSource 因网络抖动/切到后台暂停接收（来自 REQ-10 自动重连）
- **AND** 后端 broadcast channel 缓冲 > 64 条未确认事件（buffer_size=256 的 25%）
- **THEN** 后端在 SSE `event: backlog-flush` 上推送一次性合并摘要（不逐条推送），payload = `{ count: number, window_start: ISO8601, window_end: ISO8601 }`
- **AND** 前端收到 backlog-flush → 触发 layout 重水合（来自 REQ-19 启动水合场景）+ 清空本地 toast queue（避免堆积过期事件）

---



**状态**: Active