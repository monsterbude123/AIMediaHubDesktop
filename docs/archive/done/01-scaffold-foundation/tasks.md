# Tasks: 01-scaffold-foundation — 项目脚手架

> **变更编号**: 01  
> **阶段**: plan → tasks  
> **日期**: 2026-07-06  
> **设计文档**: [design.md](design.md)  
> **契约文档**: [contracts/](contracts/)  
> **TDD 流程**: 先写契约测试 → 确认失败 → 实现 → 测试通过

---

## 任务总览

```
Phase 1: 基础设施层 (T1-T4)         ← 无 API 依赖，可并行
Phase 2: 数据库层 (T5-T6)           ← 依赖 T1-T4
Phase 3: 服务与 API 层 (T7-T10)     ← 依赖 T5-T6
Phase 4: 前端共享模块 (T11-T15)     ← 依赖 T7-T10 后端可用
Phase 5: 前端组件 (T16-T19)         ← 依赖 T11-T15
Phase 6: 集成联调 (T20-T22)         ← 依赖所有
```

| 预估总工时 | 约 3-4 天（单人全职） |
|------------|----------------------|
| 并行度 | Phase 1 可 2-3 任务并行；Phase 3 可 T8/T9/T10 并行 |

---

## Phase 1: 基础设施层

### T1: 实现 AppError 枚举 + 单元测试

| 属性 | 内容 |
|------|------|
| **对应契约** | domain-models.md §2 AppError 四级分类 |
| **测试骨架** | contract-test-skeleton.md §2.2 (4 个测试) |
| **产出文件** | `src-tauri/src/utils/error.rs` |
| **预估时间** | 1h |
| **依赖** | 无（仅依赖 thiserror + axum + serde_json） |
| **验证方式** | `cargo test error` — 4 个测试全通过 |
| **关键实现** | Critical/Error/Warning/Info 枚举变体 + IntoResponse（含 request_id 生成） |

**子任务**:
- [ ] 1.1 写 4 个单元测试（`#[test]`）：Critical→500 / Error→指定状态码 / Warning→200+warning / Info→500 不暴露详情
- [ ] 1.2 实现 AppError 枚举（4 变体 + thiserror derive + IntoResponse）
- [ ] 1.3 `cargo test error` 全绿

---

### T2: 实现 ApiResponse\<T\> + 序列化测试

| 属性 | 内容 |
|------|------|
| **对应契约** | domain-models.md §3 ApiResponse\<T\> |
| **测试骨架** | contract-test-skeleton.md §2.3 (3 个测试) |
| **产出文件** | `src-tauri/src/models/common.rs` |
| **预估时间** | 0.5h |
| **依赖** | 无 |
| **验证方式** | `cargo test common` — 3 个测试全通过 |
| **关键实现** | ApiResponse\<T\> + ApiErrorDetail + ApiWarningDetail + Pagination + `ok()` / `ok_paginated()` |

**子任务**:
- [ ] 2.1 写 3 个序列化测试：ok / paginated / roundtrip
- [ ] 2.2 实现 ApiResponse\<T\> + 辅助类型 + 构造方法
- [ ] 2.3 实现 Pagination（含默认值函数）
- [ ] 2.4 `cargo test common` 全绿

---

### T3: 实现 AppConfig + figment 四层配置

| 属性 | 内容 |
|------|------|
| **对应契约** | domain-models.md §8 AppConfig |
| **测试骨架** | 需自写（环境变量覆盖 + config.toml 解析） |
| **产出文件** | `src-tauri/src/config.rs` |
| **预估时间** | 1h |
| **依赖** | T2（ApiResponse 不直接依赖，但同属基础设施） |
| **验证方式** | `cargo test config` — 环境变量覆盖测试通过 |
| **关键实现** | figment 四层合并（default → config.toml → env → cli）；ServerConfig/DatabaseConfig/LoggingConfig/PluginConfig |

**子任务**:
- [ ] 3.1 写单元测试：默认值 / config.toml 覆盖 / 环境变量覆盖（`APP_SERVER__PORT`）
- [ ] 3.2 实现 AppConfig + 子结构体 + 所有默认值函数
- [ ] 3.3 实现 `AppConfig::load()` — figment 四层合并
- [ ] 3.4 在项目根目录创建默认 `config.toml`
- [ ] 3.5 `cargo test config` 全绿

---

### T4: 实现 tracing_init

| 属性 | 内容 |
|------|------|
| **对应契约** | spec.md §3 场景 1（日志输出验证） |
| **测试骨架** | 无（手动验证） |
| **产出文件** | `src-tauri/src/utils/tracing_init.rs` |
| **预估时间** | 0.5h |
| **依赖** | T1（同 utils/ 目录，可并行） |
| **验证方式** | `RUST_LOG=debug cargo run` 输出结构化日志到 stdout + `logs/` 文件 |
| **关键实现** | tracing-subscriber (env-filter) + tracing-appender (文件滚动) |

**子任务**:
- [ ] 4.1 实现 `tracing_init::init()` — stdout layer + file layer
- [ ] 4.2 日志文件格式：`logs/app.log.YYYY-MM-DD`
- [ ] 4.3 验证：启动应用 → `logs/` 目录有日志文件 → 包含 `INFO` span

---

## Phase 2: 数据库层

### T5: 创建全部 12 个 Migration 文件

| 属性 | 内容 |
|------|------|
| **对应契约** | schema.sql（权威来源）· Invariant 2（1:1 一致） |
| **测试骨架** | contract-test-skeleton.md §4 (3 个测试：表存在 / WAL / FK) |
| **产出文件** | `src-tauri/src/db/migrations/001_assets.sql` ~ `012_system_settings.sql` |
| **预估时间** | 1h |
| **依赖** | T1（AppError 用于 migration 失败报错） |
| **验证方式** | `cargo test migration` — 12 张表存在 + WAL 模式 + FK 启用 |
| **关键实现** | 从 schema.sql 逐表复制 DDL → 12 个独立 SQL 文件 |

**子任务**:
- [ ] 5.1 创建 `db/migrations/` 目录
- [ ] 5.2 复制 12 张表 DDL 到 12 个 SQL 文件（按 schema.sql 顺序）
- [ ] 5.3 验证 Invariant 2：diff schema.sql ↔ migrations/*.sql
- [ ] 5.4 写 migration 集成测试（`tests/migration_contract_test.rs`）：12 表存在 + 幂等 + WAL + FK
- [ ] 5.5 `cargo test migration` 全绿

---

### T6: 实现 SQLx 连接池 + WAL 模式

| 属性 | 内容 |
|------|------|
| **对应契约** | domain-models.md §7 AppState（含 pool 字段） |
| **测试骨架** | 集成测试（WAL 验证） |
| **产出文件** | `src-tauri/src/db/pool.rs` + `src-tauri/src/db/mod.rs` |
| **预估时间** | 0.5h |
| **依赖** | T3（config.db.path） + T5（migration 文件就绪） |
| **验证方式** | `cargo test pool` — WAL + FK pragma 验证 |
| **关键实现** | `SqlitePool::connect()` + `PRAGMA journal_mode=WAL` + `PRAGMA foreign_keys=ON` |

**子任务**:
- [ ] 6.1 实现 `create_pool(path: &str) -> Result<SqlitePool, AppError>`
- [ ] 6.2 连接后执行 PRAGMA journal_mode=WAL
- [ ] 6.3 连接后执行 PRAGMA foreign_keys=ON
- [ ] 6.4 写集成测试：WAL 验证 + FK 验证
- [ ] 6.5 `cargo test pool` 全绿

---

## Phase 3: 服务与 API 层

### T7: 实现 PluginRegistry 服务

| 属性 | 内容 |
|------|------|
| **对应契约** | domain-models.md §5 Plugin 模型 · api-contracts.md §2.2-§2.6 |
| **测试骨架** | contract-test-skeleton.md §2.5 (11 个测试：CRUD + toggle + dimensions + rescan + 分页 + 搜索 + 404/409) |
| **产出文件** | `src-tauri/src/services/plugin_registry.rs` + `src-tauri/src/services/mod.rs` |
| **预估时间** | 3h |
| **依赖** | T5（plugin_registry 表） + T6（pool） + T1（AppError 501xxx） |
| **验证方式** | `cargo test plugin` — 11 个集成测试全通过 |
| **关键实现** | scan（目录遍历+manifest解析+JSON Schema校验+platform_version兼容性检查） / enable（DB更新+标签维度创建+broadcast事件） / disable（DB更新+broadcast事件） / rescan（增量对比version） |

**子任务**:
- [ ] 7.1 实现 `PluginRegistry` 结构体（pool + HashMap 缓存）
- [ ] 7.2 实现 `scan()` — 遍历 `src/plugins/` → 读 manifest.json → JSON Schema 校验 → INSERT/UPDATE
- [ ] 7.3 实现 platform_version 兼容性检查（semver crate）
- [ ] 7.4 实现 `enable()` — DB 更新 + tag_categories/tags 创建 + broadcast
- [ ] 7.5 实现 `disable()` — DB 更新 + broadcast（不删数据）
- [ ] 7.6 实现 `rescan()` — 增量对比 version → 返回 RescanResult
- [ ] 7.7 实现 `list()` / `get()` / `get_dimensions()` 查询方法
- [ ] 7.8 写 11 个集成测试（`tests/plugin_api_contract_test.rs`）
- [ ] 7.9 `cargo test plugin` 全绿

---

### T8: 实现 Health API

| 属性 | 内容 |
|------|------|
| **对应契约** | api-contracts.md §2.1 · domain-models.md §6 HealthCheckResponse |
| **测试骨架** | contract-test-skeleton.md §2.4 (2 个测试：ok + degraded) |
| **产出文件** | `src-tauri/src/api/health.rs` + `src-tauri/src/api/mod.rs` |
| **预估时间** | 0.5h |
| **依赖** | T2（ApiResponse） + T6（pool） |
| **验证方式** | `cargo test health` — 2 个集成测试全通过 |
| **关键实现** | `GET /api/v1/health` → `SELECT 1` 验证 DB → 返回 HealthCheckResponse |

**子任务**:
- [ ] 8.1 实现 `health_check(State(state): State<AppState>)` handler
- [ ] 8.2 DB 可用 → status="ok", db_connected=true
- [ ] 8.3 DB 不可用 → status="degraded", db_connected=false（不抛错）
- [ ] 8.4 写 2 个集成测试（`tests/health_contract_test.rs`）：ok + degraded
- [ ] 8.4b 移除 `tests/health_contract_test.rs` 中的 `#[ignore]` 标记（2 个测试均解除忽略）
- [ ] 8.5 `cargo test health` 全绿

---

### T9: 实现 Plugin API（6 端点）

| 属性 | 内容 |
|------|------|
| **对应契约** | api-contracts.md §2.2-§2.6 (5 REST + 1 SSE 骨架) |
| **测试骨架** | contract-test-skeleton.md §2.5 (已含在 T7 测试中) |
| **产出文件** | `src-tauri/src/api/plugins.rs` + `src-tauri/src/api/events.rs` |
| **预估时间** | 1.5h |
| **依赖** | T7（PluginRegistry） + T8（api/mod.rs 路由注册） |
| **验证方式** | `cargo test plugin_api` — 全部集成测试通过（与 T7 共享测试文件） |
| **关键实现** | 6 个 handler：list_plugins / get_plugin / toggle_plugin / get_plugin_dimensions / rescan_plugins / plugin_events（SSE 骨架） |

**子任务**:
- [ ] 9.1 实现 `list_plugins()` — 分页 + status 过滤 + search 模糊搜索
- [ ] 9.2 实现 `get_plugin()` — 路径参数 `:id` → PluginDetail，**manifest_json 必须为完整 JSON 对象（非 null）**
- [ ] 9.3 实现 `toggle_plugin()` — JSON body `{ enabled: bool }` → 调用 PluginRegistry
- [ ] 9.4 实现 `get_plugin_dimensions()` — 查询 tag_categories + tags
- [ ] 9.5 实现 `rescan_plugins()` — 调用 PluginRegistry::rescan
- [ ] 9.6 实现 `plugin_events()` — SSE 骨架（heartbeat 每 30s，事件类型定义）
- [ ] 9.7 在 `api/mod.rs` 构建 Axum Router（含 Tower layers）
- [ ] 9.8 移除 `tests/plugin_api_contract_test.rs` 中全部 11 个 `#[ignore]` 标记
- [ ] 9.9 `cargo test plugin_api` 全绿

---

### T10: 扩展 main.rs + lib.rs（Tauri 集成）

| 属性 | 内容 |
|------|------|
| **对应契约** | spec.md §6.1 Axum 与 Tauri 共存策略 · Invariant 1（零侵入） |
| **测试骨架** | 手动验证（E2E-01: 启动 → health check） |
| **产出文件** | `src-tauri/src/main.rs`（扩展） + `src-tauri/src/lib.rs`（扩展） |
| **预估时间** | 1h |
| **依赖** | T4（tracing） + T3（config） + T6（pool） + T5（migrations） + T7（plugin registry） + T8/T9（router） |
| **验证方式** | `cargo tauri dev` → `curl http://127.0.0.1:18080/api/v1/health` 返回 200 |
| **关键实现** | 启动流程 1-9（见 design.md §2.1）；不删除 00 的任何代码 |

**子任务**:
- [ ] 10.1 扩展 `Cargo.toml` — 添加 axum/sqlx/figment/tracing/thiserror/tower-http/uuid/chrono 等依赖
- [ ] 10.2 扩展 `main.rs` — setup hook 中添加步骤 1-8（见 design.md §2.1）
- [ ] 10.2b **验证零硬编码**：Axum 监听地址使用 `AppConfig.server.host` + `AppConfig.server.port`，不硬编码 `127.0.0.1:18080`
- [ ] 10.3 扩展 `lib.rs` — 导出 AppState / AppConfig
- [ ] 10.4 验证 Invariant 1：git diff 确认只有新增代码，无删除/重写
- [ ] 10.4b 验证 Invariant 4：`grep -rn "18080" src-tauri/src/main.rs src-tauri/src/lib.rs` 无硬编码匹配（仅 config.rs 默认值函数允许）
- [ ] 10.5 手动验证 E2E-01：`cargo tauri dev` → health check 返回 200

---

## Phase 4: 前端共享模块

### T11: 实现前端类型定义 + 字体配置

| 属性 | 内容 |
|------|------|
| **对应契约** | frontend-contracts.md §6 types/ · spec.md §5.0.2 字体规范 |
| **测试骨架** | 无（TS 编译验证 + 手动验证字体渲染） |
| **产出文件** | `src/shared/types/common.ts` + `plugin.ts` + `index.ts` + `tailwind.config` 扩展 |
| **预估时间** | 1h |
| **依赖** | 无 |
| **验证方式** | `tsc --noEmit` 零 errors + 浏览器 DevTools 确认字体加载 |
| **关键实现** | ApiResponse\<T\> / ApiErrorDetail / ApiWarningDetail / HealthCheckResponse / Pagination / PluginInfo / PluginDetail / PluginTagDimension / PluginUIContributions / PluginPermission / RescanResult / ApiRequestError |

**子任务**:
- [ ] 11.0 安装字体源：`npm install @fontsource/fira-code @fontsource/fira-sans`
- [ ] 11.0b 配置 Tailwind fontFamily（spec §5.0.2）：`sans: ['Fira Sans', 'sans-serif']` + `mono: ['Fira Code', 'monospace']`
- [ ] 11.1 创建 `src/shared/types/common.ts` — 与 domain-models.md §3/§6 1:1 对齐
- [ ] 11.2 创建 `src/shared/types/plugin.ts` — 与 domain-models.md §5 1:1 对齐
- [ ] 11.3 创建 `src/shared/types/index.ts` — barrel 统一导出
- [ ] 11.4 配置 `@shared/` path alias（如 00 未配置则补充）
- [ ] 11.5 `tsc --noEmit` 零 errors

---

### T12: 实现 ApiClient

| 属性 | 内容 |
|------|------|
| **对应契约** | frontend-contracts.md §2 ApiClient |
| **测试骨架** | contract-test-skeleton.md §3.2 (9 个测试) |
| **产出文件** | `src/shared/api-client.ts` |
| **预估时间** | 1.5h |
| **依赖** | T11（types） |
| **验证方式** | `npx vitest run src/shared/__tests__/api-client` — 9 个测试全通过 |
| **关键实现** | fetch 封装 + baseUrl 拼接 + query params + X-Plugin-ID header + AbortController 超时 + ApiRequestError + 模块级单例 |

**子任务**:
- [ ] 12.1 创建 `src/shared/__tests__/api-client.contract.test.ts` — 9 个契约测试（mock fetch）：GET health / GET plugins / query params / POST toggle / 404 错误 / 网络错误 / 超时 / X-Plugin-ID header / request_id
- [ ] 12.1b 移除所有 `test.skip()` 标记，9 个测试全部可执行
- [ ] 12.2 实现 ApiClient 类：get/post/put/delete/patch + createEventSource
- [ ] 12.3 实现 pluginContext 管理（setPluginContext / getPluginId）
- [ ] 12.4 实现错误处理：HTTP ≥ 400 → ApiRequestError（含 code/severity/requestId）
- [ ] 12.5 实现超时（AbortController 30s 默认）
- [ ] 12.6 导出模块级单例 `apiClient`
- [ ] 12.7 `npx vitest run src/shared/__tests__/api-client` 全绿（9/9 通过）

---

### T13: 实现 EventBus

| 属性 | 内容 |
|------|------|
| **对应契约** | frontend-contracts.md §3 EventBus |
| **测试骨架** | contract-test-skeleton.md §3.3 (5 个测试) |
| **产出文件** | `src/shared/events.ts` |
| **预估时间** | 1h |
| **依赖** | T11（types 中的事件类型） |
| **验证方式** | `npx vitest run src/shared/__tests__/events` — 5 个测试全通过 |
| **关键实现** | EventTarget + CustomEvent 底层；类型安全 on/off/emit；错误隔离 |

**子任务**:
- [ ] 13.1 创建 `src/shared/__tests__/events.contract.test.ts` — 6 个契约测试：on+emit / 取消订阅 / off / 多次订阅 / 错误隔离 / 事件类型隔离
- [ ] 13.1b 移除所有 `test.skip()` 标记，6 个测试全部可执行
- [ ] 13.2 实现 EventPayloads 类型（plugin:enabled / plugin:disabled）
- [ ] 13.3 实现 EventBus 类：on（返回取消函数）/ off / emit
- [ ] 13.4 实现错误隔离（单个 handler 抛异常不阻塞其他 handler）
- [ ] 13.5 导出全局单例 `eventBus`
- [ ] 13.6 `npx vitest run src/shared/__tests__/events` 全绿（6/6 通过）

---

### T14: 实现 Zustand Stores

| 属性 | 内容 |
|------|------|
| **对应契约** | frontend-contracts.md §4 layoutStore + pluginStore |
| **测试骨架** | contract-test-skeleton.md §5 (4 个测试) |
| **产出文件** | `src/shared/stores/layoutStore.ts` + `pluginStore.ts` |
| **预估时间** | 1h |
| **依赖** | T11（PluginInfo 类型） |
| **验证方式** | `npx vitest run src/shared/__tests__/pluginStore` — 4 个测试全通过 |
| **关键实现** | layoutStore（sidebar/bottomPanel/detailPanel 状态） + pluginStore（plugins/enabledPlugins/selectors） |

**子任务**:
- [ ] 14.1 创建 `src/shared/__tests__/pluginStore.contract.test.ts` — 4 个契约测试：setPlugins / updatePlugin / selectEnabledPlugins / selectSidebarMenuItems
- [ ] 14.1b 创建 `src/shared/__tests__/layoutStore.contract.test.ts` — ≥ 2 个契约测试：toggle sidebar / toggle bottomPanel
- [ ] 14.1c 移除所有 `test.skip()` 标记，两个测试文件全部可执行
- [ ] 14.2 实现 `layoutStore.ts` — sidebarCollapsed / bottomPanelOpen / bottomPanelTab / detailPanelTab + actions
- [ ] 14.3 实现 `pluginStore.ts` — plugins / loading / error + setPlugins / updatePlugin / selectors
- [ ] 14.4 实现 `selectEnabledPlugins` 和 `selectSidebarMenuItems` selectors
- [ ] 14.5 `npx vitest run src/shared/__tests__/pluginStore src/shared/__tests__/layoutStore` 全绿（≥ 6/6 通过）

---

### T15: 实现 Hooks

| 属性 | 内容 |
|------|------|
| **对应契约** | frontend-contracts.md §5 useHealth + usePlugin |
| **测试骨架** | 手动验证（依赖后端运行） |
| **产出文件** | `src/shared/hooks/useHealth.ts` + `usePlugin.ts` |
| **预估时间** | 1h |
| **依赖** | T12（apiClient） + T14（pluginStore） |
| **验证方式** | 手动验证（后端启动后 → useHealth 返回正确数据） |
| **关键实现** | useHealth（自动 fetch + 30s 轮询） / usePlugin（fetch 详情 + toggle + rescan） |

**子任务**:
- [ ] 15.0 创建 `src/shared/__tests__/useHealth.contract.test.ts` — ≥ 2 个测试（mock apiClient：loading → success / loading → error）
- [ ] 15.0b 创建 `src/shared/__tests__/usePlugin.contract.test.ts` — ≥ 2 个测试（mock apiClient：fetch 详情 / toggle 启用）
- [ ] 15.1 实现 `useHealth.ts` — 挂载时 fetch + 30s 轮询 + loading/error/refetch
- [ ] 15.2 实现 `usePlugin.ts` — fetch 详情 + toggle 启用/禁用 + rescan 重新扫描
- [ ] 15.3 `npx vitest run src/shared/__tests__/useHealth src/shared/__tests__/usePlugin` 全绿
- [ ] 15.4 `tsc --noEmit` 零 errors

---

## Phase 5: 前端组件

### T16: 实现 PluginManager 页面

| 属性 | 内容 |
|------|------|
| **对应契约** | frontend-contracts.md §7.2 · spec.md §5.1 ASCII 原型 · spec.md §5.0.3 空态标准 · spec.md §5.0.4 shadcn 约定 |
| **测试骨架** | 手动验证 |
| **产出文件** | `src/components/plugins/PluginManager.tsx` + `src/pages/PluginsPage.tsx` |
| **预估时间** | 2h |
| **依赖** | T14（pluginStore） + T15（usePlugin） |
| **验证方式** | 手动验证：后端启动 → 访问 `/plugins` → 显示插件列表 + 搜索 + 启用/禁用 + 详情面板 + 空态占位 |
| **关键实现** | 搜索框 + 插件表格（名称/版本/状态/权限/操作）+ 详情面板 + 重新扫描按钮 + 状态栏；无插件时显示空态（spec §5.0.3：Card + "暂无插件" + "将插件目录放入 `src/plugins/` 后点击扫描" + [🔄 扫描插件] CTA） |

**子任务**:
- [ ] 16.0 引入 shadcn `<Switch>` 组件（如 00 未安装则 `npx shadcn@latest add switch`）
- [ ] 16.0b 引入 shadcn `<Table>` 组件（如 00 未安装则 `npx shadcn@latest add table`）
- [ ] 16.0c 创建 `src/components/plugins/__tests__/PluginManager.test.tsx` — ≥ 2 个测试：正常渲染（含 mock pluginStore） / 空态渲染（无插件时显示空态占位）
- [ ] 16.1 创建 `PluginsPage.tsx` — 页面路由入口
- [ ] 16.2 实现搜索框（shadcn `<Input>`，前端模糊过滤 id/name）
- [ ] 16.3 实现插件表格（shadcn `<Table>` / `<TableHeader>` / `<TableBody>` / `<TableRow>` / `<TableCell>`：名称/版本/状态/权限/操作）
- [ ] 16.4 实现启用/禁用开关（shadcn `<Switch>`：`checked` + `onCheckedChange`，调用 `POST /api/v1/plugins/:id/toggle`）
- [ ] 16.5 实现详情面板（shadcn `<Card>` + `<CardHeader>` + `<CardContent>`：点击展开 → 显示 manifest 完整信息）
- [ ] 16.6 实现重新扫描按钮（shadcn `<Button>`：`POST /api/v1/plugins/rescan`）
- [ ] 16.7 实现状态栏（已连接 | 插件 N | 已启用 M | 已禁用 K | 错误 E）
- [ ] 16.8 实现空态占位（无插件时：shadcn `<Card>` + lucide-react `<PackageOpen />` + 标题 + 描述 + CTA，遵循 spec §5.0.3）
- [ ] 16.9 手动验证 E2E-03：demo 插件 → 显示在列表中 → 启用 → 状态更新
- [ ] 16.10 `npx vitest run src/components/plugins/__tests__/PluginManager` 全绿

---

### T17: 实现 PluginOutlet + PluginPage

| 属性 | 内容 |
|------|------|
| **对应契约** | frontend-contracts.md §7.3 · spec.md §5.2 侧边栏动态菜单 |
| **测试骨架** | 手动验证 |
| **产出文件** | `src/components/plugins/PluginOutlet.tsx` + `src/pages/PluginPage.tsx` |
| **预估时间** | 1h |
| **依赖** | T14（pluginStore） |
| **验证方式** | 手动验证：启用插件后 → 侧边栏出现菜单 → 点击 → 导航到 `/plugins/:id` |
| **关键实现** | ErrorBoundary + Suspense + 插件信息展示（占位，实际插件组件加载留到后续 change） |

**子任务**:
- [ ] 17.1 实现 `PluginErrorBoundary` 组件 — 插件崩溃不阻塞整个应用
- [ ] 17.2 实现 `PluginOutlet` — Suspense + ErrorBoundary 包裹
- [ ] 17.3 实现 `PluginPage` — 根据 `:pluginId` 从 pluginStore 获取信息
- [ ] 17.4 显示插件基本信息（名称/版本/状态）+ 占位内容"插件组件加载区域"
- [ ] 17.5 手动验证：启用插件 → 点击侧边栏 → 导航正确

---

### T18: 扩展 Sidebar（动态插件菜单）

| 属性 | 内容 |
|------|------|
| **对应契约** | frontend-contracts.md §7.1 · spec.md §5.2 ASCII 原型 · spec.md §5.0.4 shadcn 约定 |
| **测试骨架** | 手动验证 |
| **产出文件** | `src/components/layout/Sidebar.tsx`（扩展 00 的已有 shadcn Sidebar block 组件） |
| **预估时间** | 1h |
| **依赖** | T14（pluginStore.selectSidebarMenuItems） |
| **验证方式** | 手动验证 E2E-03/E2E-05：启用插件 → 菜单出现；禁用 → 菜单消失 |
| **关键实现** | 基于 00 的 shadcn `<Sidebar>` block（`<SidebarProvider>` + `<SidebarContent>` + `<SidebarMenu>`），读取 selectSidebarMenuItems → 在固定菜单和设置之间插入 `<SidebarSeparator />` + 动态 `<SidebarMenuItem>`；图标通过名称映射 lucide-react 组件（如 icon:"box" → `<Box />`） |

**子任务**:
- [ ] 18.0 创建 `src/components/layout/__tests__/Sidebar.test.tsx` — ≥ 2 个测试：固定菜单渲染 / 动态插件菜单渲染（mock pluginStore）
- [ ] 18.1 从 pluginStore 读取 `selectSidebarMenuItems()`
- [ ] 18.2 在"插件管理"和"设置"之间插入 `<SidebarSeparator />` + 动态 `<SidebarMenuItem>` 列表
- [ ] 18.3 菜单项使用 `lucide-react` 图标（按 manifest 中的 icon 名称映射，如 icon:"box" → `<Box />`，icon:"video" → `<Video />`）
- [ ] 18.4 菜单项按 manifest.ui_contributions.sidebar_menu.order 排序
- [ ] 18.5 菜单项使用 React Router `<NavLink>` 导航到 `/plugins/:pluginId`
- [ ] 18.6 手动验证：启用插件 → 菜单出现 → 禁用 → 菜单消失
- [ ] 18.7 `npx vitest run src/components/layout/__tests__/Sidebar` 全绿

---

### T19: 扩展 App.tsx（主题 + 字体 + 路由 + PluginContext）

| 属性 | 内容 |
|------|------|
| **对应契约** | spec.md §2.1 目录结构 · spec.md §5.0.1 主题策略 · spec.md §5.0.2 字体规范 |
| **测试骨架** | 手动验证 |
| **产出文件** | `src/App.tsx`（扩展 00 的已有组件） + `src/main.tsx`（扩展字体引入） |
| **预估时间** | 1h |
| **依赖** | T11（字体配置） + T16（PluginsPage） + T17（PluginPage） + T18（Sidebar） |
| **验证方式** | 手动验证：页面导航正常 + `/plugins` 可访问 + `/plugins/:id` 可访问 + 主题切换正常 + 字体渲染正确 |
| **关键实现** | `<ThemeProvider>` 包裹 App + 字体 CSS 引入 + PluginContext Provider + 新增 Routes |

**子任务**:
- [ ] 19.0 用 `<ThemeProvider>` 包裹 App（next-themes）：`enableSystem` + `defaultTheme="dark"`（spec §5.0.1）
- [ ] 19.0b 在 `main.tsx` 中引入字体 CSS（`@fontsource/fira-code` + `@fontsource/fira-sans`，spec §5.0.2）
- [ ] 19.1 创建 PluginContext（React Context：提供当前 pluginId）
- [ ] 19.2 在 App.tsx 中添加 Route：`/plugins` → PluginsPage
- [ ] 19.3 在 App.tsx 中添加 Route：`/plugins/:pluginId/*` → PluginPage
- [ ] 19.4 用 PluginContext.Provider 包裹路由
- [ ] 19.5 手动验证：`npm run dev`（或 `cargo tauri dev`）→ 页面正常渲染 + 深色主题默认 + 字体正确

---

## Phase 6: 集成联调

### T20: 创建 Demo 插件

| 属性 | 内容 |
|------|------|
| **对应契约** | spec.md §3 场景 3（demo-plugin） |
| **测试骨架** | 手动验证（E2E-03/E2E-04） |
| **产出文件** | `src/plugins/demo-plugin/manifest.json` + `.gitkeep` |
| **预估时间** | 0.5h |
| **依赖** | T9（Plugin API 可用） + T7（PluginRegistry 可扫描） |
| **验证方式** | 放入 demo 插件 → 重启 → `GET /api/v1/plugins` 返回该插件 |
| **关键实现** | 创建符合 manifest-schema.json 的 demo manifest |

**子任务**:
- [ ] 20.1 创建 `src/plugins/.gitkeep`
- [ ] 20.2 创建 `src/plugins/demo-plugin/manifest.json`（按 spec.md §3 场景 3 的示例）
- [ ] 20.3 验证 E2E-03：重启应用 → `GET /api/v1/plugins` 包含 demo-plugin（enabled=false）

---

### T21: 全链路 E2E 验证

| 属性 | 内容 |
|------|------|
| **对应契约** | spec.md §9 E2E 测试清单（6 个用例） |
| **测试骨架** | 手动执行 |
| **预估时间** | 1h |
| **依赖** | T1-T20 全部完成 |
| **验证方式** | 6 个 E2E 全通过 |

**子任务**:
- [ ] 21.1 E2E-01：`cargo tauri dev` → `curl /api/v1/health` → 200 + `{ status: "ok" }`
- [ ] 21.2 E2E-02：首次启动 → 12 张表全部存在 → 再次启动幂等
- [ ] 21.3 E2E-03：demo 插件 → 启用 → 侧边栏出现菜单
- [ ] 21.4 E2E-04：启用后 → `tag_categories` + `tags` 表新增数据
- [ ] 21.5 E2E-05：禁用插件 → 侧边栏菜单消失 → 数据保留
- [ ] 21.6 E2E-06：前端 ApiClient 调 health → 返回正确类型

---

### T22: 去 ignore + 全量测试

| 属性 | 内容 |
|------|------|
| **对应契约** | contract-test-skeleton.md 全部测试 |
| **预估时间** | 0.5h |
| **依赖** | T1-T21 全部完成 |
| **验证方式** | `cargo test` 全绿 + `npx vitest run` 全绿 |

**子任务**:
- [ ] 22.1 移除所有 `#[ignore]` 标记（T1-T9 实现完成后自然移除）→ 目标：≥ 5 个 Rust 集成测试文件全量运行
- [ ] 22.2 移除所有 `test.skip()` 标记（T12-T15 实现完成后自然移除）→ 目标：≥ 8 个前端测试文件全量运行
- [ ] 22.3 `cargo test` 全绿（含 G1 单元 + G2 集成 + G5 契约），**集成测试文件 ≥ 5 个独立文件**（health_contract_test + plugin_api_contract_test + migration_contract_test + pool_contract_test + error_contract_test）
- [ ] 22.4 `npx vitest run` 全绿（G3 前端测试），**前端测试文件 ≥ 8 个**（api-client + events + pluginStore + layoutStore + useHealth + usePlugin + PluginManager + Sidebar）
- [ ] 22.5 `cargo check` + `tsc --noEmit` 零 errors
- [ ] 22.6 验证 Invariant 4：`grep -rn "127.0.0.1:18080" src-tauri/src/main.rs src-tauri/src/lib.rs` 无匹配
- [ ] 22.7 验证 manifest_json 非 null：`GET /api/v1/plugins/demo-plugin` 返回的 `manifest_json` 为完整 JSON 对象

---

## 依赖关系图

```
Phase 1 (基础设施):
  T1 (AppError) ────┐
  T2 (ApiResponse) ─┤
  T3 (AppConfig) ───┤
  T4 (tracing) ─────┘
        │
Phase 2 (数据库):
  T5 (migrations) ──┐
  T6 (pool) ────────┘
        │
Phase 3 (服务/API):
  T7 (PluginRegistry) ──┐
  T8 (Health API) ──────┤
  T9 (Plugin API) ──────┤
  T10 (main/lib 集成) ──┘
        │
Phase 4 (前端共享):
  T11 (types) ──────────┐
  T12 (ApiClient) ──────┤
  T13 (EventBus) ───────┤
  T14 (stores) ─────────┤
  T15 (hooks) ──────────┘
        │
Phase 5 (前端组件):
  T16 (PluginManager) ──┐
  T17 (PluginOutlet) ───┤
  T18 (Sidebar 扩展) ───┤
  T19 (App.tsx 扩展) ───┘
        │
Phase 6 (集成):
  T20 (Demo 插件) ──────┐
  T21 (E2E 验证) ───────┤
  T22 (去 ignore + 全量) ┘
```

## 并行策略

| 阶段 | 可并行任务 | 说明 |
|------|-----------|------|
| Phase 1 | T1 ∥ T2 ∥ T3 ∥ T4 | 四个任务无相互依赖 |
| Phase 2 | T5 → T6 | T6 依赖 T5 的 migration 文件 |
| Phase 3 | T8 ∥ (T7 → T9) | T8 可独立；T9 依赖 T7 |
| Phase 4 | T11 ∥ T13 | 类型和事件总线可并行；T12 依赖 T11；T14 依赖 T11；T15 依赖 T12+T14 |
| Phase 5 | T16 ∥ T17 | 可并行开发，T18/T19 需等待 T16/T17 |
| Phase 6 | 顺序 | E2E 需全量完成后执行 |

## 验证清单（DoD 前检查）

- [ ] `cargo check` 零 errors
- [ ] `tsc --noEmit` 零 errors
- [ ] `cargo test` 全绿（G1 单元 + G2 集成 + G5 契约），**Rust 集成测试文件 ≥ 5 个**
- [ ] `npx vitest run` 全绿（G3 前端测试），**前端测试文件 ≥ 8 个**
- [ ] `sqlx::migrate!` 全部 12 张表创建成功
- [ ] Invariant 2：migrations/ 与 schema.sql 1:1 一致
- [ ] Invariant 1：main.rs / lib.rs 仅新增代码，无删除/重写
- [ ] Invariant 3：所有 `#[ignore]` / `test.skip()` 已移除，测试全量运行
- [ ] Invariant 4：Axum 监听地址来自 AppConfig，`main.rs` / `lib.rs` 无硬编码 `127.0.0.1:18080`
- [ ] `GET /api/v1/health` 返回 `{ status: "ok", version: "...", db_connected: true }`
- [ ] `RUST_LOG=debug cargo tauri dev` 日志正常输出到 stdout + 文件
- [ ] demo 插件放入 `src/plugins/` → 启用 → 侧边栏出现对应菜单
- [ ] `GET /api/v1/plugins/:id` 返回的 `manifest_json` 为完整 JSON 对象（非 null）
- [ ] 所有 6 个 E2E 场景手动验证通过
- [ ] `.state-card.md` 更新为 plan ✅
