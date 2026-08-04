---
layer: fact
---

# 00-03-diagnostic — Tasks

> 状态: V10 流水线执行清单（基于 spec.md §1-9 + define.md §7 Closure）
> 关联: [spec.md](spec.md) · [define.md](define.md) · [design.md](design.md) · [contracts/](contracts/) · [prototypes/](prototypes/)

## 任务清单

### C1 — 诊断反馈

- [x] T01: ApiClient 错误归一化（`normalizeApiError`，4 状态码分支 + silent 抑制）
- [x] T02: 环形缓冲 20 FIFO（`recentIncidents` 模块级 state + FIFO 覆盖）
- [x] T03: 3s 去重窗口（`recentShown` Map<key,timestamp> + 上限 50 GC）
- [x] T04: 敏感信息白名单剥离（token/password/key/secret/authorization/cookie）
- [x] T05: ErrorBoundary 路由级 fallback（class 组件 + resetErrorBoundary）
- [x] T06: ErrorBoundary 全局 fallback（包裹 App + 阻止白屏）
- [x] T07: Toast 复制诊断按钮（clipboard API + 降级 pre 展开）
- [x] T08: ApiClient 回调注入（`onApiError` 在 main.tsx 桥接）

### C2 — 诊断问题管理（后端 + 前端）

- [x] T09: `diagnostic_issues` 表迁移（migration 015 + 7 列 + CHECK 约束）
- [x] T10: `GET /api/diagnostics/issues` 6 参数（level/source/resolved/from/to/limit）
- [x] T11: `DELETE /api/diagnostics/issues/{id}` 幂等（rows_affected 转换）
- [x] T12: `DELETE /api/diagnostics/issues?resolved=true` 必填校验（防误删）
- [x] T13: `GET /api/diagnostics/export` ZIP 3 文件（meta.json + incidents.json + system.log 1MB 截断）
- [x] T14: `emit_diagnostic_issue()` 公共 API（block_in_place + Result<(), AppError>）
- [x] T15: 旧路径 `/api/diagnostic/*` 301 重定向（M1 兼容期保留）
- [x] T16: `useDiagnosticIssues` hook（list + filter + 乐观删除 + 404 静默）
- [x] T17: DiagnosticRightPanel 问题详情（6 属性 + ErrorLog + 3 操作按钮）
- [x] T18: DiagnosticTools 4 按钮（运行检测/导出/清理/重启）

### C3 — 源健康监控

- [x] T19: `GET /api/diagnostics/connectivity` OnceCell 缓存（< 200ms + validate 失败 500）
- [x] T20: ConnectivityReport 10 source 清单（axum/scanner/db/asset/plugin/aigc/http/diagnostic/sse/workbench）
- [x] T21: `useSourceHealth` hook 周期扫描（动态频率 1s-30s + 沉寂检测）
- [x] T22: 冷却窗口 emit 幂等（`firstSeenIdleAtMs` + `diagCooldownMs` 默认 60s）
- [x] T23: SSE 断开 timer 自动暂停（`isPaused` + 立即清除 timer）
- [x] T24: SSE 重连全量扫描（恢复准确性，不等下一个 tick）
- [x] T25: 源启动失败红状态 + emit Error/Scanner（`connectivityDelayMs` 探活）
- [x] T26: HealthCard 4 态渲染（normal/loading/error/idle/empty）

### C4 — 诊断可视化

- [x] T27: HealthGrid 3×2 6 卡布局（`desktopCols`/`narrowCols`/`tabletCols`/`mobileCols`）
- [x] T28: RealTimeMetrics 4 列（CPU/Memory/GPU/Network + 超阈值变色告警）
- [x] T29: RightPanel w-96 抽屉（4 断点：≥1280 直显 / 1024-1279 滑出 / 768-1023 全宽覆盖 / <768 全屏）
- [x] T30: BottomPanel 3 Tab（日志 / 问题(N) / 事件，独立切换）
- [x] T31: Sidebar 双 Tab（系统健康 / 数据源，独立筛选）
- [x] T32: StatusBar unresolved 计数（来自 `useDiagnosticIssues.unresolved`）

### C5 — 诊断配置

- [x] T33: SystemSettingsPage 3 滑块（`sourceHealthThresholdMs` 5-300s / `checkIntervalMs` 1-30s / `diagCooldownMs` 10-600s）
- [x] T34: SH-CONFIG-001 约束校验（checkInterval < threshold × 2 等 3 项）
- [x] T35: SH-CONFIG-002 非法类型拒绝（NaN/负数 + Error throw）
- [x] T36: Zustand persist 配置（`aigc-diagnostic-store-v1` + localStorage 降级内存）
- [x] T37: 配置变更实时传播 < 100ms（`useDiagnosticStore` selector 订阅）

### 测试与质量门禁

- [x] T38: 后端契约测试 18/18（`diagnostic_api_contract_test.rs`：5 端点 happy/error/边界）
- [x] T39: 后端 connectivity 测试 12/12（`connectivity_test.rs`：OnceCell 缓存 + validate）
- [x] T40: 后端 emit 单元测试 5/5（增量/默认 context/None code/level error/1000 次高频）
- [x] T41: 前端组件测试 255/255（30 文件 vitest：HealthCard/MetricCard/RightPanel/Toast/ErrorBoundary/SystemSettings）
- [x] T42: cargo clippy --lib diagnostic 0 warning
- [x] T43: tsc --noEmit 0 本模块错误（全局 17 错误分布在 non-diagnostic 模块）
- [x] T44: 硬编码端口/地址检查 0 命中（diagnostic 模块无 127.0.0.1/18080 硬编码）
- [x] T45: TODO/FIXME/HACK/placeholder 0 命中（`src/components/diagnostic`、`src/support/feedback*` 全范围）

### Acceptance 验收

- [x] T46: 6 张 HealthCard 四态正确
- [x] T47: 4 列 RealTimeMetrics 正常 + 超阈值告警
- [x] T48: RightPanel 6 属性 + ErrorLog + 3 按钮
- [x] T49: BottomTab 3 Tab 独立切换
- [x] T50: Sidebar 双 Tab 独立筛选
- [x] T51: DiagnosticTools 4 按钮全部可用
- [x] T52: `emit_diagnostic_issue()` 公共 API 正确触发并写入 SQLite
- [x] T53: `useSourceHealth` 10 源扫描 + 动态频率 + 沉寂检测 + SSE 断开暂停
- [x] T54: `diagnosticStore` 环形缓冲 20 + 去重 3s + Map 上限 50
- [x] T55: ErrorBoundary 两层保护（路由级 + 全局）不白屏
- [x] T56: 后端 5 端点契约测试 18/18 通过 + connectivity 12/12
- [x] T57: 前端测试 255/255 通过 + clippy 0 warning
- [x] T58: 5 端点 + 1 emit + 301 重定向完整实现
- [x] T59: C2/C3 后端对齐 define.md（4 端点 + 10 source 清单）
