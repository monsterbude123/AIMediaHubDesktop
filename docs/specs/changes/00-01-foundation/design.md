---
layer: fact
---

# 00-01-foundation — 设计决策

## Axum + HTTP 而非 Tauri IPC

**决策**: 前端全部通过 HTTP `fetch()` 调用后端 Axum（`127.0.0.1:18080`），不混用 Tauri IPC。

**理由**:
- 统一通信协议：HTTP 是前端最熟悉的范式，调试工具丰富（浏览器 DevTools），无需 Tauri 专用 invoke 封装
- SSE 原生支持：Axum 天然支持 SSE 流式推送，Tauri IPC 无等价能力
- 端口绑定：127.0.0.1 仅本地可访问，安全性等同于 IPC
- 未来扩展：若后续需要 Web 端部署，HTTP 栈可直接复用

## SQLite + WAL + sqlx::migrate!

**决策**: SQLite WAL 模式 + Rust 编译时 embed migration。

**理由**:
- WAL 模式：读写并发不互斥，适合频繁读取（媒体库浏览）+ 间歇写入（任务创建）的场景
- `sqlx::migrate!`：migration 编译到二进制中，部署无需外部 SQL 文件，杜绝版本漂移
- 12 张核心表固定 DDL：不开放运行时 DDL，保证 schema 一致性和可迁移性

## figment 四层配置

**决策**: `default → config.toml → env → cli` 优先级递增。

**理由**:
- default 提供合理出厂值，config.toml 供用户持久化自定义
- env 覆盖适合容器/CI 场景（12-factor），cli 最高优适合临时调试
- 零硬编码：所有可配置值（端口、日志路径、db 路径等）均从 figment 读取，代码中无字面量

## AppError 四级枚举

**决策**: `Critical` / `Error` / `Warning` / `Info` 四级错误码 + `IntoResponse` 自动转 HTTP 状态码。

**理由**:
- 客户端只需判断 level 即可决定 UI 行为（Critical → 阻断弹窗，Warning → toast，Info → 静默）
- `thiserror` + `IntoResponse` 消除手动构造 HTTP response 的样板代码
- 日志/tracing 在 `IntoResponse` 执行前完成记录，保证错误可追溯

## ApiResponse<T> 统一包装

**决策**: 所有 API 响应走 `ApiResponse<T>`（`success` / `data` / `error` / `warning` / `request_id`）。

**理由**:
- 前端 ApiClient 基于固定结构解析，减少分支逻辑
- `request_id` 用于关联前后端日志，加速问题定位
- `warning` 字段支持非致命提示（如"插件部分功能不可用"）

## tracing 双通道日志

**决策**: `tracing-subscriber` 输出 stdout + `tracing-appender` 按天滚动写文件。

**理由**:
- stdout 用于开发调试（`cargo tauri dev` 终端可见）
- 文件滚动保留 30 天历史，用于用户反馈时回溯
- `tracing` 生态的 Span/Event 体系天然支持结构化日志和火焰图

## PluginRegistry 内存模型 + 扫描式加载

**决策**: `HashMap<String, PluginInfo>` + `Arc<RwLock<>>`，启动时扫描 `src/plugins/`。

**理由**:
- 插件数量有限（预计 10-20），全量内存模型性能最优
- JSON Schema 校验在加载时完成，运行时无需重复校验
- `platform_version` 兼容性检查在加载时淘汰不兼容插件，不影响已启用插件运行

## broadcast channel → SSE → EventBus

**决策**: 后端单一 `broadcast::channel(256)` → SSE → 前端 `EventSource` → `EventBus`。

**理由**:
- `broadcast` 天然支持多消费者，`256` 缓冲区容忍短暂消费滞后
- SSE 比 WebSocket 更适合"服务端推送、客户端只读"的场景，实现更简洁
- 前端 `EventBus` 基于 `CustomEvent` + `EventTarget`，零依赖，订阅/退订模式成熟

## Dark Mode (OLED) 默认主题

**决策**: 默认深色主题，背景色 `#020617`（OLED 级纯黑），`next-themes` 管理。

**理由**:
- AIGC 媒体处理场景：深色背景减少视觉疲劳，OLED 黑色像素不发光省电
- `next-themes` 支持系统偏好跟随 + 手动切换 + SSR 防闪烁
- Fira Code 等宽字体在深色背景下连字渲染效果更佳

## React Router v7 BrowserRouter + 动态插件路由

**决策**: `BrowserRouter` + `path="/plugins/:pluginId/*"` 单条动态路由。

**理由**:
- 浏览器历史记录栈完整（hash 路由无此能力）
- 单条动态路由匹配所有插件，避免每次新增插件重新构建路由表
- `PluginOutlet` 内置 `ErrorBoundary` 隔离插件崩溃，不影响主应用
