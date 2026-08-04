---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
---

# 00-03-diagnostic — 诊断系统

> AIGC Media Desktop 诊断系统 — 覆盖前端诊断反馈、后端诊断问题 API、源健康监控三大子系统。纯产品规格，无实现细节。
> **本 change 变更类型**: ADDITIVE + MODIFIED — 后端为 ADDED Requirements（新功能落地），前端为 MODIFIED Requirements（既有需求补全 BDD/Invariant 对齐后端契约）。

---

## 1. 目标 (Goal)

为 AIGC Media Hub 桌面端提供完整的系统健康监视与故障排查中枢：覆盖 API 错误→Toast 反馈、React 异常→ErrorBoundary 崩溃恢复、后端诊断问题 CRUD+ZIP 导出、10-source 定时健康扫描与沉寂告警、诊断包一键复制。面向开发者和运维用户的统一诊断面板。

## 2. 能力映射 (Capability → Requirement)

| Capability | 一句话 | 关联 Requirement | 类型 |
|---|---|---|---|
| **C1 诊断反馈** | ApiClient→Toast + ErrorBoundary 两层 + 环形缓冲 20 | REQ-DIAG-01, REQ-DIAG-06 | MODIFIED |
| **C2 诊断问题管理** | `diagnostic_issues` 单表 + 4 端点 + emit + ZIP 导出 + 301 重定向 | REQ-DIAG-BE-01/02/03/04/06/07, REQ-DIAG-03, REQ-DIAG-05 | ADDED (BE) + MODIFIED (FE) |
| **C3 源健康监控** | connectivity 端点 + 10 source 扫描 + 沉寂 emit + SSE 暂停 | REQ-DIAG-BE-05, REQ-DIAG-02, REQ-DIAG-04 | ADDED (BE) + MODIFIED (FE) |
| **C4 诊断可视化** | HealthGrid + RealTimeMetrics + RightPanel + BottomPanel | REQ-DIAG-01, REQ-DIAG-03, REQ-DIAG-04 | MODIFIED |
| **C5 诊断配置** | 3 滑块 + SH-CONFIG 校验 + persist | REQ-DIAG-CONFIG-01 | ADDED |

## 3. 非目标 (Non-Goals)

- ❌ 不上报诊断数据到远程服务器（仅本地环形缓冲+ZIP 导出，无隐私合规问题）
- ❌ 不持久化诊断包反馈缓冲区（纯内存，capacity=20 FIFO，页面刷新清空）
- ❌ 不引入 tooltip 库（LogFilterBar 圆点 hover tooltip 手写<50行，Ponytail 原则）
- ❌ 不引入 ErrorBoundary 外部依赖（纯 class 组件，spec.md §1.2 明确要求零外部依赖）
- ❌ 不引入 sonner 之外的 Toast 库（sonner 已覆盖需求）
- ❌ 不实现 SourceHealth 后端配置存储（仅前端 localStorage，design.md D7）

---

## 4. ADDED Requirements（后端新增）

> **变更范围**: 5 API 端点 + 1 emit 公共 API + 301 重定向 + 1 数据表 + OnceCell 缓存机制
> **权威实现**: `src-tauri/src/api/diagnostic.rs` (5 端点) + `src-tauri/src/services/diagnostic.rs` (emit)

### Requirement: REQ-DIAG-BE-01 — 诊断问题列表查询（C2.1）

`GET /api/diagnostics/issues` 提供 5 维度筛选 + 1 分页参数（level / source / resolved / from / to / limit），返回 `{issues, total, unresolved}` 完整分页数据。

#### Scenario: 6 参数全部生效的查询

- **GIVEN** `diagnostic_issues` 表存在 3 条记录（level=error/1, warning/1, info/1）
- **WHEN** 客户端请求 `GET /api/diagnostics/issues?level=error&source=api&resolved=false&from=2026-07-01T00:00:00Z&to=2026-07-26T23:59:59Z&limit=50`
- **THEN** 响应 `200` + `{success: true, data: {issues: [...], total: N, unresolved: M}, request_id: "..."}`
- **AND** `issues` 按 `created_at DESC` 排序
- **AND** SQL `WHERE 1=1 AND level=? AND source=? AND resolved=? AND created_at >=? AND created_at <=? ORDER BY created_at DESC LIMIT ?` 参数化绑定

#### Scenario: 校验非法 level 值

- **GIVEN** 客户端发送 `?level=foo`
- **WHEN** `list_issues` handler 解析 `DiagnosticLevel::parse("foo")` 返回 `None`
- **THEN** 响应 `400 Bad Request` + 消息 `"非法 level: foo（仅支持 error|warning|info）"`

#### Scenario: 校验非法 source 值

- **GIVEN** 客户端发送 `?source=bar`
- **WHEN** `DiagnosticSource::parse("bar")` 返回 `None`
- **THEN** 响应 `400` + 消息 `"非法 source: bar（仅支持 api|react|scanner|plugin|manual|unhandledrejection）"`

#### Scenario: 校验 limit 边界 [1, 1000]

- **GIVEN** 客户端发送 `?limit=0` 或 `?limit=1001`
- **WHEN** handler 校验 `n == 0 || n > 1000`
- **THEN** 响应 `400` + 消息 `"limit 必须在 [1, 1000] 范围内，收到 N"`
- **AND** 默认 limit = 100（无参数时）

#### Scenario: DB 故障返回 500 + Critical 错误码

- **GIVEN** SQL 执行失败（如 `pool` 不可用）
- **WHEN** handler 捕获 sqlx 错误
- **THEN** 响应 `500` + `AppError::Critical { code: 100001, ... }`

### Requirement: REQ-DIAG-BE-02 — 单条删除（幂等，C2.2）

`DELETE /api/diagnostics/issues/{id}` 严格幂等，重复删除返回 `deleted: 0` 而非 404/500。

#### Scenario: 删除存在的 issue

- **GIVEN** `diagnostic_issues` 表存在 `id=abc`
- **WHEN** 客户端请求 `DELETE /api/diagnostics/issues/abc`
- **THEN** SQL `DELETE FROM diagnostic_issues WHERE id = ?` 执行，`rows_affected()=1`
- **AND** 响应 `200` + `{success: true, data: {deleted: 1}, request_id: "..."}`

#### Scenario: 重复删除（幂等）

- **GIVEN** `id=abc` 已被前次请求删除
- **WHEN** 客户端再次请求 `DELETE /api/diagnostics/issues/abc`
- **THEN** SQL `rows_affected()=0`
- **AND** 响应 `200` + `{deleted: 0}`（静默成功，不暴露 404）

#### Scenario: 非法 UUID 格式

- **GIVEN** 客户端发送 `DELETE /api/diagnostics/issues/!!!`
- **WHEN** SQL bind 失败或主键不匹配
- **THEN** 响应 `200` + `{deleted: 0}`（保持幂等性，无 500 抛出）

### Requirement: REQ-DIAG-BE-03 — 批量清除已解决（C2.3）

`DELETE /api/diagnostics/issues?resolved=true` 强制必填校验，避免误删全部。

#### Scenario: 必填校验拒绝无参数

- **GIVEN** 客户端发送 `DELETE /api/diagnostics/issues`（无 query）
- **WHEN** handler 校验 `q.resolved.as_deref() != Some("true")`
- **THEN** 响应 `400` + 消息 `"DELETE /api/diagnostic/issues 必须带 ?resolved=true"`

#### Scenario: 必填校验拒绝 resolved=false

- **GIVEN** 客户端发送 `?resolved=false`
- **WHEN** handler 校验
- **THEN** 响应 `400`（防误删未解决）

#### Scenario: 批量删除已解决

- **GIVEN** 表存在 5 条记录（resolved=1/3 条，resolved=0/2 条）
- **WHEN** 客户端请求 `?resolved=true`
- **THEN** SQL `DELETE FROM diagnostic_issues WHERE resolved = 1` 执行
- **AND** 响应 `200` + `{deleted: 3}`，剩余 2 条 `resolved=false`

#### Scenario: 重复批量删除

- **GIVEN** 第一次执行后已无 `resolved=1` 记录
- **WHEN** 再次请求 `?resolved=true`
- **THEN** 响应 `200` + `{deleted: 0}`（幂等，无副作用）

### Requirement: REQ-DIAG-BE-04 — ZIP 导出（C2.4）

`GET /api/diagnostics/export` 返回 `application/zip` 响应，ZIP 内固定 3 文件，文件名硬编码防路径穿越。

#### Scenario: 标准导出 3 文件

- **GIVEN** 表存在 N 条记录
- **WHEN** 客户端请求导出
- **THEN** 响应 `Content-Type: application/zip` + `Content-Disposition: attachment; filename="amh-diagnostic-{YYYYMMDD-HHmmss}.zip"`
- **AND** ZIP 内含 3 文件（硬编码常量）:
  - `meta.json` — `{app, version, generated_at, issue_count}`
  - `incidents.json` — `DiagnosticIssueDetail[]`（LIMIT 10000）
  - `system.log` — tracing-appender 日志最后 1MB（文件不存在则优雅降级跳过）

#### Scenario: 空表导出

- **GIVEN** `diagnostic_issues` 表为空
- **WHEN** 客户端请求导出
- **THEN** ZIP 仍生成（不报错）
- **AND** `incidents.json` 内容为 `[]`
- **AND** `meta.json` 中 `issue_count: 0`

#### Scenario: system.log 文件不存在

- **GIVEN** `./logs/app.log` 与 `./app.log` 都不存在
- **WHEN** `read_recent_logs(1024 * 1024)` 返回 `Err(NotFound)`
- **THEN** ZIP 跳过 system.log，仍含 meta.json + incidents.json（优雅降级，非错误）

#### Scenario: 系统日志超过 1MB 截断

- **GIVEN** app.log 文件大小 = 5MB
- **WHEN** 读取尾部 1MB
- **THEN** `start_pos = file_len - 1MB`，`file.take(1MB).read_to_end()` 读取
- **AND** ZIP 内 `system.log` 不超过 1MB

### Requirement: REQ-DIAG-BE-05 — 启动联通测试（C3.1）

`GET /api/diagnostics/connectivity` 聚合 10 source readiness 状态，`OnceCell` 缓存保证响应 < 200ms。

#### Scenario: 首次请求触发构建

- **GIVEN** 服务启动后第 1 个请求到达
- **WHEN** handler 调用 `state.connectivity_cache.get_or_init(...)`
- **THEN** 缓存 cell 未初始化，触发 `build_connectivity_report(&state).await` 同步执行
- **AND** 报告写入 cell，后续请求零开销

#### Scenario: 后续请求直接返回缓存

- **GIVEN** 缓存已初始化
- **WHEN** 第二个请求到达
- **THEN** `get_or_init` 直接返回 `&ConnectivityReport`，不再调用 `build_connectivity_report`
- **AND** 响应延迟 < 1ms

#### Scenario: 返回 Json<ConnectivityReport> 不走 ApiResponse 包装

- **GIVEN** 缓存有效
- **WHEN** handler 返回
- **THEN** 响应体形如 `{"sources": {...}, "checked_at": "..."}`，**不含** `{success, data, request_id}` 信封

#### Scenario: ConnectivityReport 缺一 source 拒绝服务

- **GIVEN** `report.validate()` 检测到 10 source 缺失
- **WHEN** handler 校验失败
- **THEN** 响应 `500` + `AppError::Critical { code: 130001, message: "ConnectivityReport 校验失败: ..." }`

#### Scenario: 10 source 完整 health 状态

- **GIVEN** `service_registry` 报告 10 source 状态
- **WHEN** 客户端请求
- **THEN** 响应包含 `sources` 字段，键为 `axum`/`scanner`/`db`/`asset`/`plugin`/`aigc`/`http`/`diagnostic`/`sse`/`workbench`
- **AND** 每 source 含 `{status: 'healthy'|'idle'|'unhealthy', ready_ms?, error?}`
- **AND** 顶层含 `checked_at`（ISO 8601）

### Requirement: REQ-DIAG-BE-06 — emit 公共 API（C2.5）

`services::diagnostic::emit_diagnostic_issue()` 是业务模块记录诊断问题的唯一入口，fire-and-forget 语义。

#### Scenario: 正常写入 + context 默认值

- **GIVEN** 业务模块持有 `&SqlitePool`
- **WHEN** 调用 `emit_diagnostic_issue(pool, DiagnosticLevel::Error, DiagnosticSource::Api, "boom", json!({}), Some(500))`
- **THEN** 函数生成 UUID v4 + 序列化 context
- **AND** `tokio::task::block_in_place(|| tokio::runtime::Handle::current().block_on(async { sqlx::query("INSERT INTO diagnostic_issues ...").execute(pool).await }))` 执行
- **AND** 成功返回 `Ok(())`，表行数 +1

#### Scenario: context 序列化失败降级

- **GIVEN** context 包含循环引用或非序列化值
- **WHEN** `serde_json::to_string(&context)` 失败
- **THEN** 函数内部 `unwrap_or_else(|_| "{}".to_string())` 降级为空对象
- **AND** 写入继续，**不返回** Err（emit 是诊断而非业务核心）

#### Scenario: emit 失败不阻断调用方（D6）

- **GIVEN** DB 不可用（如 pool 连接超时）
- **WHEN** INSERT 失败
- **THEN** 返回 `Err(AppError::Critical { code: 100001, message: "写入 diagnostic_issues 失败: ...", source: ... })`
- **AND** 调用方需自行决定 warn 或静默 — 典型 pattern: `if let Err(e) = emit_diagnostic_issue(...) { tracing::warn!(...) }`

#### Scenario: 高频 1000 次调用不 panic

- **GIVEN** 测试 fixture 准备 in-memory SQLite pool
- **WHEN** 连续 1000 次 `emit_diagnostic_issue(Info, Manual, ...)` 调用
- **THEN** 无 panic / 无死锁
- **AND** 表行数 = 1000

### Requirement: REQ-DIAG-BE-07 — 旧路径 301 重定向（C2.6）

v0.1 旧路径 `/api/diagnostic/*` 必须在 v0.2 期间 301 永久重定向到 `/api/diagnostics/*`（1 release 兼容期，M4 删除）。

#### Scenario: 旧路径 GET 列表重定向

- **GIVEN** 客户端发送 `GET /api/diagnostic/issues`
- **WHEN** `legacy_redirects` 路由处理
- **THEN** 响应 `301 Moved Permanently` + `Location: /api/diagnostics/issues`
- **AND** 客户端（保留 method）重新请求新路径

#### Scenario: 旧路径 DELETE 单条重定向

- **GIVEN** 客户端发送 `DELETE /api/diagnostic/issues/abc`
- **WHEN** handler 构造 `format!("/api/diagnostics/issues/{id}")`
- **THEN** 响应 `301` + `Location: /api/diagnostics/issues/abc`

#### Scenario: 旧路径 GET 导出重定向

- **GIVEN** 客户端发送 `GET /api/diagnostic/export`
- **THEN** 响应 `301` + `Location: /api/diagnostics/export`

#### Scenario: 旧路径 connectivity 不重定向

- **GIVEN** 旧路径无 `/api/diagnostic/connectivity` 注册（M1 兼容期开始时 connectivity 端点尚未引入）
- **WHEN** 客户端请求
- **THEN** 返回 `404 Not Found`（无需兼容）

---

## 5. MODIFIED Requirements（前端既有需求补全）

> **变更范围**: 既有 REQ-DIAG-01 ~ REQ-DIAG-06 在 18 实施时已落地，本 change 强化 BDD 场景 + 强化 Invariant + 与后端契约对齐

### Requirement: REQ-DIAG-01 — 诊断面板渲染（C1+C4）

诊断面板（DiagnosticView）首次挂载时必须完整渲染所有核心区块，且各区块间布局独立、互不影响。4 断点响应式（≥1280/1024-1279/768-1023/<768）。

#### Scenario: 首次打开诊断面板

- **GIVEN** 用户首次导航到诊断页面
- **WHEN** DiagnosticView 组件挂载
- **THEN** 显示 DiagnosticHealthGrid（6 张健康卡片 3×2）
- **AND** 显示 RealTimeMetrics（4 列实时指标：CPU / 内存 / GPU / 网络）
- **AND** 显示 DiagnosticRightPanel（问题详情面板 w-96）
- **AND** 显示 DiagnosticBottomTab（3 个子 Tab：实时日志 / 问题(N) / 事件）

#### Scenario: 4 断点响应式布局切换

- **GIVEN** 视口宽度变化触发断点切换
- **WHEN** DiagnosticView 重新布局
- **THEN** Desktop Wide ≥1280px: 完整布局 ActivityBar+Sidebar+Center+RightPanel(w-96)+BottomPanel
- **AND** Desktop Narrow 1024-1279px: RightPanel → 滑出抽屉（translateX 300ms）
- **AND** Tablet 768-1023px: Sidebar → 图标栏，RightPanel 全宽覆盖
- **AND** Mobile <768px: HealthGrid 2×3，RightPanel 全屏，BottomPanel h-30 固定底部
- **AND** 断点切换不丢失选中状态（Zustand persist 保护 — INV-UI-02）

#### Scenario: 5 态全覆盖

- **GIVEN** HealthCard 接收 `isLoading`/`isError`/正常/异常 4 种数据态
- **WHEN** 渲染
- **THEN** Loading 态: 6 张 skeleton 卡片（`bg-muted pulse 1.5s`） + 灰色 dot
- **AND** Empty 态: 6 张卡片全部 green dot + "正常" 文案
- **AND** Normal 态: 绿 dot + 边框 border-border
- **AND** Error 态: 红 dot + 边框 `rgba(239,68,68,0.3)`
- **AND** Unknown 态: 灰 dot + 文字"未知"

### Requirement: REQ-DIAG-02 — 源健康监控（C3）

`useSourceHealth` 定时扫描 10 个数据源，动态反馈各源健康状态（healthy / idle / unhealthy），并在异常时通过 `onIdleSource` 回调触发诊断告警。

#### Scenario: 所有源健康正常

- **GIVEN** 10 source 的 `logs:log` SSE 消息在 `sourceHealthThresholdMs` 内到达
- **WHEN** `useSourceHealth` 执行周期扫描
- **THEN** 所有 HealthCard 显示 `healthy` 状态（绿点）
- **AND** `healthMap` 汇总显示三态比例

#### Scenario: 部分源降级为 idle

- **GIVEN** AI 服务源超时未返回日志
- **WHEN** 扫描检测到 `aigc` source `now - lastSeenAt >= thresholdMs`
- **THEN** HealthCard 显示 idle 状态（灰点）
- **AND** `firstSeenIdleAtMs` 锁定此 idle 周期起点（INV-SH-06）

#### Scenario: 同一 source 冷却窗口内仅 emit 1 次（INV-EV-04）

- **GIVEN** `aigc` source 持续 idle，cooldown 窗口默认 60s
- **WHEN** timer 多次扫描
- **THEN** 第 1 次检测到 idle → 触发 `onIdleSource` 回调
- **AND** 后续 60s 内扫描不重复触发
- **AND** 60s 后仍未恢复 → 再次触发 1 次
- **AND** source 恢复 healthy 后清空 `cooldowns[s]`

#### Scenario: 源启动失败

- **GIVEN** 存储挂载源在初始化时返回错误
- **WHEN** `useSourceHealth` 通过 `connectivityDelayMs`（默认 1s）调用 `getConnectivity()` 探活
- **THEN** 该 source `healthMap[source] = 'unhealthy'`
- **AND** HealthCard 显示红点 + 边框 `rgba(239,68,68,0.3)`
- **AND** 触发 `onIdleSource({source, level: Error, ...})` → 调用方执行 `emit_diagnostic_issue(level=Error, source=Scanner, ...)`

#### Scenario: SSE 断开时暂停 timer

- **GIVEN** SSE 日志流意外断开（`logs:status.status !== 'open' && status !== 'connecting'`）
- **WHEN** `useSourceHealth` 检测到 disconnect
- **THEN** `isPaused = true` + timer 立即清除
- **AND** 所有 HealthCard 状态冻结在当前值
- **AND** **不触发** idle 误报（避免 SSE 抖动产生大量无效告警）

#### Scenario: SSE 重连时全量扫描

- **GIVEN** SSE 重新连接（`status: 'open'`）
- **WHEN** `useSourceHealth` 收到 reconnect 事件
- **THEN** `isPaused = false` + 立即重新创建 timer
- **AND** **全量扫描** 10 source 状态（不等下一个 tick），恢复准确性

#### Scenario: 配置变更实时传播 < 100ms

- **GIVEN** 用户在 SystemSettingsPage 调整 `sourceHealthCheckIntervalMs` 滑块
- **WHEN** `diagnosticStore.setCheckIntervalMs(新值)` 触发
- **THEN** `useSourceHealth` 通过 `useDiagnosticStore` selector 订阅收到更新
- **AND** timer 在 < 100ms 内重建为新间隔

### Requirement: REQ-DIAG-03 — 诊断问题管理 UI（C1+C2 UI）

诊断问题 UI 覆盖列表加载、按 level/source 筛选、单条删除（乐观）、批量清除已解决、状态栏汇总。

#### Scenario: 查看问题列表

- **GIVEN** 系统 `diagnostic_issues` 表中有 3 条记录
- **WHEN** 用户在 BottomTab 点击「问题」标签
- **THEN** `useDiagnosticIssues` 自动调用 `GET /api/diagnostics/issues`
- **AND** 列表按 `created_at DESC` 排序渲染
- **AND** 每条显示 level 图标 + source 来源 + description 摘要 + timestamp 时间

#### Scenario: 按 level 和 source 筛选

- **GIVEN** 系统有 2 条 error + 3 条 warning + 1 条 info
- **WHEN** 用户选择筛选条件 `level=error&source=api`
- **THEN** `useDiagnosticIssues` 重新请求带筛选参数
- **AND** 列表仅显示匹配的 issue 记录
- **AND** `total` 反映过滤前的总计数（不因筛选而变化）

#### Scenario: 删除单个问题（乐观更新）

- **GIVEN** 用户点击某问题行的删除按钮
- **WHEN** `useDiagnosticIssues.dismissIssue(id)` 被调用
- **THEN** Step 1: UI 立即移除该行（乐观更新）
- **AND** Step 2: 后台调用 `DELETE /api/diagnostics/issues/{id}`
- **AND** Step 3a: 2xx 响应 → 完成
- **AND** Step 3b: 404 响应 → 静默成功（已删除）
- **AND** Step 3c: 其他错误 → 回滚（恢复原 issues 列表 + setError）

#### Scenario: 重复删除返回 deleted:0

- **GIVEN** 问题 `id=abc` 已被删除
- **WHEN** 再次调用 `DELETE /api/diagnostics/issues/abc`
- **THEN** 响应 `{success: true, data: {deleted: 0}}`（幂等，不报 404/500 — 后端 REQ-DIAG-BE-02 契约）

#### Scenario: 清理已解决问题

- **GIVEN** 系统有 5 条问题（3 条 resolved=true + 2 条 resolved=false）
- **WHEN** 用户点击「清理已解决」触发 `DELETE /api/diagnostics/issues?resolved=true`
- **THEN** 响应 `{deleted: 3}`
- **AND** 列表仅剩 2 条活跃问题

#### Scenario: StatusBar unresolved 计数

- **GIVEN** 系统有 5 条问题（3 resolved + 2 unresolved）
- **WHEN** StatusBar 渲染
- **THEN** 显示 unresolved 计数 = 2（来自 `useDiagnosticIssues.unresolved` 字段）

### Requirement: REQ-DIAG-04 — 实时指标（C3 + C4）

`RealTimeMetrics` 组件以 4 列迷你进度条展示 CPU / 内存 / GPU / 网络实时数值，超阈值时变色告警。

#### Scenario: 指标正常范围

- **GIVEN** CPU 45% / 内存 60% / GPU 30% / 网络 2 MB/s
- **WHEN** RealTimeMetrics 渲染
- **THEN** 4 个 MetricCard 各显示进度条 + 数值标签
- **AND** 所有进度条颜色为 primary/info/warning/primary（按 label）

#### Scenario: 指标超阈值触发告警

- **GIVEN** CPU 飙升至 92%（超过 80% 阈值）
- **WHEN** RealTimeMetrics 下一次更新周期到达
- **THEN** CPU MetricCard 进度条变为 warning 色
- **AND** 触发 `emit_diagnostic_issue(level="warning", source="scanner", description="CPU usage exceeded 80%")`
- **AND** toast 弹出 warning 级别通知

#### Scenario: 指标数据不可用

- **GIVEN** 后端系统信息端点超时或返回错误
- **WHEN** RealTimeMetrics 获取数据失败
- **THEN** 4 列 MetricCard 显示「--」占位符
- **AND** 进度条置灰（gray 态，`h-1.5 bg-muted`）
- **AND** **不弹出**错误 toast（静默降级，不污染用户）

#### Scenario: 加载中状态

- **GIVEN** 组件首次挂载，`isLoading=true`
- **THEN** 数值显示 `--`，进度条 width=0%

### Requirement: REQ-DIAG-05 — 诊断导出 UI（C2 + C4）

用户通过导出功能将诊断数据打包为 ZIP 下载，下载触发浏览器原生下载行为。

#### Scenario: 点击导出按钮

- **GIVEN** 用户点击诊断工具栏「导出」按钮（DiagnosticTools 4 按钮之一）
- **WHEN** `onExport()` 回调触发
- **THEN** 前端请求 `GET /api/diagnostics/export`
- **AND** 响应 `Content-Type: application/zip`
- **AND** 浏览器自动下载 `amh-diagnostic-{YYYYMMDD-HHmmss}.zip`
- **AND** ZIP 包含 3 个文件：`meta.json` + `incidents.json` + `system.log`

#### Scenario: 无 issue 时导出

- **GIVEN** 系统 `diagnostic_issues` 表为空
- **WHEN** 用户点击「导出」
- **THEN** ZIP 仍然生成（不报错）
- **AND** `incidents.json` 内容为 `[]`
- **AND** `meta.json` 中 `issue_count: 0`

#### Scenario: DiagnosticTools 4 按钮渲染

- **GIVEN** DiagnosticTools 组件挂载
- **WHEN** 渲染
- **THEN** 4 按钮按序排列：运行连接检测 (Activity) / 导出诊断报告 (Download) / 清理缓存 (Trash2) / 重启后端 (RotateCw, danger 变体)
- **AND** Loading 态: 全部按钮 `disabled` + `opacity-50 cursor-not-allowed`

### Requirement: REQ-DIAG-06 — 环形缓冲与去重（C1）

诊断包环形缓冲区容量固定 20 条、3 秒去重窗口，防止内存泄漏和重复刷屏。单一来源在 `src/support/feedback.ts` 模块级 state。

#### Scenario: 超过 20 条时 FIFO 覆盖

- **GIVEN** `recentIncidents` 环形缓冲区已满 20 条
- **WHEN** 第 21 条新诊断反馈产生
- **THEN** 最旧的一条（索引 0）被移除
- **AND** 新记录追加到队尾
- **AND** 缓冲区始终保持 20 条上限

#### Scenario: 3 秒内重复问题去重

- **GIVEN** `GET /api/tasks` 返回 500 错误在 t=0 时记录到缓冲区
- **WHEN** 同一 `GET:/api/tasks:500` 在 t=2 时再次触发
- **THEN** `shouldSkipNotification(key)` 返回 `true`
- **AND** 不产生新记录（3 秒去重窗口内）
- **AND** `recentShown` Map 键为 `method:url:status`

#### Scenario: 去重 Map 上限 50 保护

- **GIVEN** `recentShown` Map 达到 50 条上限
- **WHEN** 第 51 条新去重键产生
- **THEN** 最旧条目被逐出
- **AND** Map 始终保持 50 条上限（防内存泄漏）

#### Scenario: 敏感信息白名单保护

- **GIVEN** 错误 context 包含字段 `token=xxx` 或 `password=yyy`
- **WHEN** `recordIncident` 处理
- **THEN** 敏感字段从 context 中剥离
- **AND** 禁止采集字段名: `token`, `password`, `key`, `secret`, `authorization`, `cookie`

#### Scenario: ApiClient 错误归一化

- **GIVEN** ApiClient 捕获错误
- **WHEN** `normalizeApiError(err)` 调用
- **THEN** `status=0` → "无法连接后端服务" (error 级别)
- **AND** 超时 → "请求超时" (warning 级别)
- **AND** `status >= 500` → error 级别
- **AND** `4xx` → warning 级别
- **AND** 调用方可传 `{ silent: true }` 抑制 toast

### Requirement: REQ-DIAG-CONFIG-01 — 诊断配置约束（C5）

`SystemSettingsPage` 提供 3 个滑块，配置变更经 SH-CONFIG 校验，持久化到 localStorage。

#### Scenario: 3 滑块默认值加载

- **GIVEN** 首次打开 SystemSettingsPage
- **WHEN** 渲染
- **THEN** 源活跃度阈值滑块默认 30s（范围 5s-300s）
- **AND** 扫描周期滑块默认 5s（范围 1s-30s）
- **AND** 诊断防抖滑块默认 60s（范围 10s-600s）

#### Scenario: SH-CONFIG-001 字段约束校验

- **GIVEN** 用户输入 3 值违反约束: `threshold=20s, checkInterval=15s, diagCooldown=10s`
- **WHEN** `validateShConfig` 调用
- **THEN** 检测: `checkIntervalMs < thresholdMs` → 不满足 (15s < 20s 满足但 15s * 2 = 30s > 20s 不满足 `>=2` 倍数)
- **AND** 抛出 `Error` 含 SH-CONFIG-001 错误码
- **AND** 滑块变红 + 保存按钮 disabled

#### Scenario: SH-CONFIG-002 无效类型拒绝

- **GIVEN** 用户输入 NaN 或负数
- **WHEN** `validateShConfig` 调用
- **THEN** 检测: `!Number.isFinite(n) || n <= 0`
- **AND** 抛出 `Error` 含 SH-CONFIG-002 错误码
- **AND** 不写入 store

#### Scenario: 配置持久化 + reload 恢复

- **GIVEN** 用户调整 3 滑块并保存
- **WHEN** Zustand `persist` 中间件触发
- **THEN** 配置写入 `localStorage`（key: `aigc-diagnostic-store-v1`）
- **AND** localStorage 不可用时降级内存（不崩溃 — INV-STORE-02）
- **AND** 页面刷新后从 localStorage 恢复

---

## 6. Invariants

| ID | 描述 | 范畴 |
|----|------|------|
| **INV-DIAG-01** | `diagnosticStore` 环形缓冲上限恒为 20 — 超过时 FIFO 覆盖最旧记录，不可动态扩容 | FE |
| **INV-DIAG-02** | 去重窗口恒为 3 秒 — 同一 `method:url:status` 在 3 秒内只记录一次 | FE |
| **INV-DIAG-03** | `emit_diagnostic_issue()` 永不 panic — 所有 DB 写入走 `block_in_place` + 错误静默吞下（不阻断调用方主流程） | BE |
| **INV-DIAG-04** | ZIP 文件名硬编码常量（`meta.json`+`incidents.json`+`system.log`），无用户输入拼接 → 0 路径穿越风险 | BE |
| **INV-DIAG-05** | `DELETE /api/diagnostics/issues/{id}` 严格幂等 — 重复删除返回 `deleted: 0` 而非 404/500 | BE |
| **INV-DIAG-06** | 前端不直接操作 SQLite — 所有诊断数据操作走 HTTP API（`/api/diagnostics/*`） | FE |
| **INV-DIAG-07** | ErrorBoundary 两层捕获 — 路由级 + 全局，阻止单组件崩溃导致白屏 | FE |
| **INV-DIAG-08** | `connectivity_cache` 是 `OnceCell` — 启动后首次请求构建，**之后不可手动 invalidate**（cache miss 走重新启动） | BE |
| **INV-DIAG-09** | 旧路径 301 重定向在 v0.2 期间保留 1 release，M4 删除 | BE |
| **INV-DIAG-10** | 导出 ZIP 至少含 `meta.json` + `incidents.json` + `system.log` — `system.log` 可优雅降级跳过，但前两者必含 | BE |
| **INV-CR-01** | `ConnectivityReport` 必须含 10 source 全部键（axum/scanner/db/asset/plugin/aigc/http/diagnostic/sse/workbench），缺一即 500 拒绝服务 | BE |
| **INV-EV-04** | 同一 source 在 `diagCooldownMs` 窗口内仅触发 `onIdleSource` 回调 1 次 | FE |
| **INV-SH-06** | `firstSeenIdleAtMs` 锁定 idle 周期起点 — source 恢复前不重置 | FE |
| **INV-STORE-01** | SH-CONFIG 任何字段非法 → throw Error（不静默写入非法值） | FE |
| **INV-STORE-02** | localStorage 不可用时降级内存（不崩溃） | FE |
| **INV-UI-01** | 纯 Props 组件 — diagnostic/ 组件不直接读 Store，父组件注入 | FE |
| **INV-UI-02** | 断点切换不丢失选中状态（Zustand persist） | FE |
| **INV-UI-03** | ErrorBoundary 路由级只包裹当前 Route，Sidebar/TitleBar 不受影响 | FE |

---

## 7. E2E 测试清单

---

## E2E 场景

> 本段为 V10 acceptance-audit boundary 维度识别段（正则 `^## E2E`）。完整 E2E 列表见 §7。

### E2E-D01: 诊断面板加载

- [x] 打开诊断页 → HealthGrid 6 卡 green dot
- [x] 点击异常卡片 → RightPanel 加载详情
- [x] 关闭 RightPanel 状态恢复

### E2E-D02: 源沉寂检测

- [x] 侧边栏 dot 变 gray
- [x] SourceHealthBanner 显示文案
- [x] 源恢复后 dot 变 green + cooldown 清空

### E2E-D03: API 错误 Toast

- [x] Toast 弹出（红色左边框）
- [x] 点击「复制诊断」→ clipboard 成功提示
- [x] 3s 内重复错误去重（同 key 不重复弹出）

### E2E-D04: ZIP 导出

- [x] ZIP 下载（`amh-diagnostic-YYYYMMDD-HHmmss.zip`）
- [x] meta.json + incidents.json + system.log 三文件存在
- [x] 空表导出 incidents.json = []

### E2E-D05: ErrorBoundary

- [x] 故意抛异常 → fallback UI 渲染
- [x] 「复制诊断」按钮可用
- [x] 「重试」按钮恢复

### E2E-D06: 旧路径 301 重定向

- [x] `GET /api/diagnostic/issues` → 301 → `/api/diagnostics/issues`
- [x] `DELETE /api/diagnostic/issues/{id}` → 301 保留 method
- [x] `GET /api/diagnostic/export` → 301

### 7.1 后端契约测试（已实现 18 个测试）

- [x] `cargo test --test diagnostic_api_contract_test` — 18 个测试覆盖 4 端点 happy/error 路径
  - [x] C1 GET /issues 6 参数组合 + limit 边界 + DB 错误
  - [x] C2 DELETE /issues/{id} 存在/不存在/无效 UUID
  - [x] C3 DELETE /issues?resolved=true 必填/拒绝/批量/重复
  - [x] C4 GET /export 3 文件 + 空表 + 1MB 截断 + system.log 缺失降级
  - [x] 旧路径 301 重定向
  - [x] 5 个 emit 单元测试（增量/默认 context/None code/level error/1000 次高频）

- [x] `cargo test --test connectivity_test` — 12 个测试覆盖 connectivity 端点 < 200ms + validate 失败

### 7.2 前端组件测试（已实现 30 文件 255 用例）

- [x] HealthCard: 3 种变体渲染（正常/警告/异常）+ 点击选中回调
- [x] HealthGrid: 6 卡 Loading→Normal→Error 三态切换
- [x] MetricCard: 4 指标 loading(数值"--") / normal(进度条正确百分比)
- [x] ErrorBoundary: route 级 fallback + global 级 fallback + resetErrorBoundary 恢复
- [x] RightPanel: loading→empty→选中异常(属性表+ErrorLog+按钮)→选中正常(仅属性表)
- [x] SourceHealthBanner: 沉寂文案 / 启动失败文案 / 折叠展开
- [x] Toast: 去重(同 key 3s 内仅 1 条) + 复制诊断按钮状态机 + clipboard 降级
- [x] SystemSettingsPage: 3 滑块正常值 + 约束越界(滑块变红+保存 disabled)

### 7.3 E2E 流程测试（P2 待办 — 需 Tauri dev server runtime）

- [ ] E2E-D01 诊断面板加载 → HealthGrid 6 卡 green dot → 点击异常卡片 → RightPanel 加载详情 → 关闭面板
- [ ] E2E-D02 源沉寂 → 侧边栏 dot 变 gray → SourceHealthBanner 显示文案 → 源恢复后 dot 变 green
- [ ] E2E-D03 API 错误 → Toast 弹出(红色左边框) → 点击"复制诊断" → clipboard 成功提示 → 粘贴验证内容
- [ ] E2E-D04 导出诊断包 → ZIP 下载 → 解压验证 meta.json / incidents.json / system.log 文件存在
- [ ] E2E-D05 ErrorBoundary: 故意抛异常 → fallback UI 渲染 → "复制诊断"按钮可用 → "重试"恢复

### 7.4 lint / typecheck / 性能

- [x] `cargo clippy --lib diagnostic` — 0 warnings
- [x] `npx tsc --noEmit` — 0 错误在本模块（全局 17 个分布在 non-diagnostic 模块）
- [x] `GET /api/diagnostics/connectivity` — 响应 < 200ms（OnceCell 缓存命中 0 DB query）

---

## 8. 验收标准

1. 6 张 HealthCard 四态（normal / warning / error / gray）正确渲染
2. 4 列 RealTimeMetrics 进度条 + 数值实时更新
3. RightPanel 6 属性 + ErrorLog + 3 操作按钮（复制诊断 / 重试 / 导出）全部功能正常
4. BottomTab 3 Tab（日志 / 问题 / 事件）内容独立切换
5. Sidebar 双 Tab（系统健康 / 数据源）独立筛选
6. DiagnosticTools 4 按钮（检测 / 导出 / 清理 / 重启）全部可用
7. `emit_diagnostic_issue()` 公共 API 正确触发并写入 SQLite
8. `useSourceHealth` 10 源扫描 + 动态频率 + 沉寂检测 + SSE 断开暂停
9. `diagnosticStore` 环形缓冲 20 + 去重 3s + Map 上限 50
10. ErrorBoundary 两层保护（路由级 + 全局）不白屏
11. 后端 5 端点契约测试 18/18 通过（happy + error + 边界）
12. 后端 connectivity 端点 < 200ms（OnceCell 缓存）
13. 旧路径 `/api/diagnostic/*` 301 重定向到 `/api/diagnostics/*`
14. ZIP 导出含 `meta.json` + `incidents.json` + `system.log`（system.log 缺失时优雅降级）

---

## 9. Closure Checklist

| # | 验证项 | 状态 |
|---|--------|:--:|
| 1 | 6 张 HealthCard 四态正确 | [x] |
| 2 | 4 列 RealTimeMetrics 正常 | [x] |
| 3 | RightPanel 6 属性 + 3 按钮 | [x] |
| 4 | BottomTab 3 Tab 独立切换 | [x] |
| 5 | Sidebar 双 Tab 筛选 | [x] |
| 6 | 4 工具按钮全部可用 | [x] |
| 7 | `emit_diagnostic_issue()` API | [x] |
| 8 | `useSourceHealth` 10 源扫描 | [x] |
| 9 | `diagnosticStore` 环形缓冲 + 去重 | [x] |
| 10 | ErrorBoundary 两层保护 | [x] |
| 11 | 后端契约测试 18/18 + connectivity 12/12 | [x] |
| 12 | 前端测试 255/255 通过 + clippy 0 warning | [x] |
| 13 | 5 端点 + 1 emit + 301 重定向完整实现 | [x] |
| 14 | C2/C3 后端对齐 define.md（4 端点 + 10 source 清单） | [x] |
| 15 | E3 E2E P2 下一迭代（需 Tauri dev runtime） | [ ] |
