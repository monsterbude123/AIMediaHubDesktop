# 00-03-diagnostic — Define

> 合并模块: 诊断反馈 + 诊断问题API + 源健康监控
> 来源: spec.md §1-3, design.md D1-D12, prototypes/design-prompt.md, prototypes/ui-ux-logic.md

---

## 1. 目标 (Goal)

为 AIGC Media Hub 桌面端提供完整的系统健康监视与故障排查中枢：覆盖 API 错误→Toast 反馈、React 异常→ErrorBoundary 崩溃恢复、后端诊断问题 CRUD+ZIP导出、10-source 定时健康扫描与沉寂告警、诊断包一键复制。面向开发者和运维用户的统一诊断面板。

## 2. 能力 (Capabilities) ≤ 5

| # | 能力 | 一句话描述 |
|---|------|-----------|
| **C1** | **诊断反馈** | ApiClient 错误→Toast（去重3s窗口, error/warning双色）+ ErrorBoundary 两层（路由级+全局, Fallback UI【复制诊断+重试】）+ `buildFeedbackBundle()` 环形缓冲20条FIFO, clipboard降级展开pre |
| **C2** | **诊断问题管理** | 后端 `diagnostic_issues` 单表 + 4 端点：(1) `GET /api/diagnostics/issues` 列表查询（5 筛选 level/source/resolved/from/to + limit∈[1,1000] 默认 100，响应 `{issues, total, unresolved}`）(2) `DELETE /api/diagnostics/issues/{id}` 单条删除（幂等，重复→`deleted:0`）(3) `DELETE /api/diagnostics/issues?resolved=true` 批量清除已解决（必填校验）(4) `GET /api/diagnostics/export` ZIP 导出（3 文件 `meta.json`+`incidents.json`+`system.log` 1MB 截断）+ 公共 API `emit_diagnostic_issue(level, source, description, context, code?)` fire-and-forget 写入（`tokio::task::block_in_place` + `Result<(),AppError>`，失败不阻断调用方）+ 旧路径 `/api/diagnostic/*` 301 重定向 `/api/diagnostics/*` |
| **C3** | **源健康监控** | `GET /api/diagnostics/connectivity` 1 端点（`OnceCell` 缓存<200ms，首次请求强制刷新，返回 `Json<ConnectivityReport>` 不走 `ApiResponse` 包装）+ `useSourceHealth` hook 10 source 定时扫描（`axum`/`scanner`/`db`/`asset`/`plugin`/`aigc`/`http`/`diagnostic`/`sse`/`workbench`，默认5s，可配1s-30s）+ 沉寂 emit 幂等（`sourceHealthDiagCooldownMs` 冷却窗口默认60s，10s-600s 可配）+ SSE 断开 timer 自动暂停/重连恢复全量扫描 + 源启动失败 red 状态 + `DiagnosticLevel::Error/Scanner` 自动触发 `emit_diagnostic_issue` |
| **C4** | **诊断可视化** | HealthGrid 3×2(6服务卡片, 3色状态dot) + RealTimeMetrics 4×1(CPU/内存/GPU/网络迷你进度条) + RightPanel问题详情(6属性+ErrorLog+3操作按钮) + BottomPanel 3Tab(实时日志/问题N/事件) + StatusBar摘要栏 + Sidebar健康列表项(异常红底) |
| **C5** | **诊断配置** | SystemSettingsPage 3滑块(sourceHealthThresholdMs 5-300s / checkIntervalMs 1-30s / diagCooldownMs 10-600s) + 3条字段约束(SH-CONFIG-001/002) + Zustand persist(localStorage key `aigc-app-config-v1`)+ 阈值变更<100ms实时传播 |

## 3. 非目标 (Non-Goals)

- ❌ 不上报诊断数据到远程服务器（仅本地环形缓冲+ZIP导出, 无隐私合规问题）
- ❌ 不持久化诊断包反馈缓冲区（纯内存, capacity=20 FIFO, 页面刷新清空）
- ❌ 不引入tooltip库（LogFilterBar圆点hover tooltip手写<50行, Ponytail原则）
- ❌ 不引入ErrorBoundary外部依赖（纯class组件, spec.md §1.2 明确要求零外部依赖）
- ❌ 不引入sonner之外的Toast库（sonner已覆盖需求）
- ❌ 不实现SourceHealth后端配置存储（仅前端localStorage, design.md D7）

## 4. 关键设计决策 (摘要自 design.md)

| # | 决策 | 理由 |
|---|------|------|
| D1 | 三模块合并为00-03-diagnostic | 共享diagnostic_issues表和SH-错误码体系 |
| D2 | ApiClient回调注入(onApiError) | 基础设施不import应用层, 零循环依赖 |
| D3 | 环形缓冲区20条FIFO+3s去重 | 诊断包=最近故障上下文, 非审计日志 |
| D4 | block_in_place而非spawn_blocking | emit语义fire-and-forget, 调用方不应await |
| D5 | OnceCell缓存readiness_report | 轮询5s一次, 重复计算无意义, <200ms |
| D8 | SSE断开时暂停timer | 无数据不判断, 避免沉寂误报 |
| D9 | 冷却窗口实现emit幂等 | 沉寂持续10分钟不能每5s刷一条告警 |

**后端架构**：5 API 端点（connectivity / list_issues / delete_one_issue / clear_resolved_issues / export ZIP），sqlx::query_as 参数化查询，emit_diagnostic_issue() 通过 tokio::task::block_in_place + SQLite INSERT 实现同步写入，错误静默吞下永不 panic。2 张表（diagnostic_issues + diagnostic_metrics）通过 sqlx::migrate! 自动建表。10-source 源健康扫描（2/5/10min 动态频率 + 沉寂检测 + 冷却幂等 30s）。环形缓冲 20 FIFO + 去重 3 秒窗口由前端 Store 实现，后端不限制条数。契约测试覆盖全部端点 happy/error 路径。

## 5. 依赖

- **上游**: `diagnostic_issues` 表(schema.sql) + ApiClient `onApiError` 回调注入(main.tsx) + SSE日志流(useLogStream heartbeats) + AppError 4级错误码体系
- **下游**: BottomPanel(问题Tab/实时日志Tab) + StatusBar(连接状态摘要) + SystemSettingsPage(3滑块) + task-platform(DiagnosticCollectPayload)

## 6. 风险

| 风险 | 等级 | 缓解 |
|------|------|------|
| SSE断开→大面积沉寂误报 | MEDIUM | SSE断开时timer自动暂停, 重连后全量扫描 |
| 环形缓冲满→丢失早期上下文 | LOW | 容量20+去重3s足以覆盖单次故障 |
| block_in_place阻塞worker | LOW | tokio自动补偿新worker, emit失败静默 |

## 7. 完成定义 (Closure)

- [ ] 后端: diagnostic.rs 模块 (connectivity handler + issues CRUD + emit函数 + export handler + 301重定向)
- [ ] 后端: 集成测试 (connectivity 200ms + issues CRUD + emit幂等 + export ZIP结构校验)
- [ ] 前端: diagnostic/ 组件目录 (HealthGrid/Sidebar/RealTimeMetrics/RightPanel/BottomPanel/StatusBar/DiagnosticTools)
- [ ] 前端: ErrorBoundary 两层 (路由级+全局, 纯class, 零依赖)
- [ ] 前端: Toast feedback (ApiClient onApiError桥接 + buildFeedbackBundle + 去重Map + clipboard降级)
- [ ] 前端: useSourceHealth hook + useDiagnosticIssues hook + diagnosticStore (Zustand persist)
- [ ] 前端: 5 态全覆盖 (Loading骨架/Empty空态/Normal正常/Error错误/Boundary边界)
- [ ] 前端: 响应式 4 断点 (≥1280px/1024-1279px/768-1023px/<768px)
- [ ] 配置: SystemSettingsPage 3滑块 + SH-CONFIG约束校验 + 实时传播 <100ms
- [ ] E2E: 诊断面板→问题详情→导出诊断包 全流程可走通
- [x] 后端产出 `src-tauri/src/api/diagnostic.rs`(5端点) + `services/diagnostic.rs`(emit API) + `models/diagnostic.rs`(数据模型) + `tests/diagnostic_api_contract_test.rs`(契约测试)，`cargo test` 通过，`cargo clippy` 0 warning。



### 归档日期
2026-07-28（V10 10.3.7 硬门禁全 PASS — 6/6 维度 PASS：code/PASS + api/N/A + uiux/PASS + boundary/PASS + drift_detect/PASS + artifact_schema/PASS）
