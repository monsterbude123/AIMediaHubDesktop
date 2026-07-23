# 00-foundation — 项目基础建设

## 架构决策

- **后端**: Tauri v2 集成 Axum，Axum 在 Tauri 进程中以 `tokio::spawn` 运行，监听 `127.0.0.1:18080`（仅本地），前端全部通过 HTTP `fetch()` 调用后端（不混用 Tauri IPC）
- **前端**: React 19 + TypeScript 5 + Tailwind CSS v4（`@tailwindcss/vite` 插件，非 PostCSS）+ shadcn/ui（`TypeScript=yes, Style=Default, Neutral, CSS variables=yes`）
- **路由**: React Router v7，`BrowserRouter` + layout route 模式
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
- **Zustand Stores**: `layoutStore`（geometry）+ `pluginStore`（plugin CRUD），精确订阅器
- **动态路由**: 单条 Route `path="/plugins/:pluginId/*"` 匹配所有插件路由，`PluginOutlet` 含 `ErrorBoundary` + `React.Suspense`
- **侧边栏动态菜单**: 固定菜单项 + 分隔线 + 已启用插件菜单项（按 `ui_contributions.sidebar_menu.order` 排序）
