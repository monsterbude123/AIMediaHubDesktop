# 02-diagnostic — 任务拆分

> 来源: define.md §2 + spec.md §1-3 + contracts/
> 策略: 后端→前端→集成, 同Phase内可并行。

---

## Phase A: 后端（diagnostic.rs 模块）

### A1: `diagnostic_issues` 表 + migration

- [ ] A1.1 创建 migration: `diagnostic_issues` 表（id UUIDv4 PK, level CHECK, source CHECK, description NOT NULL, context_json DEFAULT '{}', code, resolved DEFAULT false, created_at, resolved_at） — spec.md §2.2
- [ ] A1.2 校验 CHECK 约束 `level IN ('error','warning','info')` / `source IN ('api','react','scanner','plugin','manual','unhandledrejection')`

### A2: Issues CRUD 端点

- [ ] A2.1 `GET /api/diagnostics/issues` — 查询参数 `level` `source` `resolved` `from` `to` `limit`(默认100, 最大1000)，响应 `{ issues, total, unresolved }` — spec.md §2.3
- [ ] A2.2 `DELETE /api/diagnostics/issues/{id}` — 单条删除，响应 `{ deleted: 1 }`
- [ ] A2.3 `DELETE /api/diagnostics/issues?resolved=true` — 批量清除已解决，响应 `{ deleted: N }`
- [ ] A2.4 路由注册：前缀 `/api/diagnostics/`
- [ ] A2.5 旧路径 `/api/diagnostic/*` → 301 永久重定向 — spec.md §2.1 + design.md D12

### A3: emit_diagnostic_issue 公共函数

- [ ] A3.1 实现 `pub fn emit_diagnostic_issue(pool, level, source, description, context?, code?) -> Result<(), AppError>` — spec.md §2.4
- [ ] A3.2 内部使用 `tokio::task::block_in_place` 执行同步 SQLite INSERT — design.md D4
- [ ] A3.3 emit 失败返回 Err 但调用方自行决定是否中断主流程（fire-and-forget 语义）
- [ ] A3.4 复用现有 `AppError` 4级枚举，SH-EMIT-001 错误码

### A4: Export 端点

- [ ] A4.1 `GET /api/diagnostics/export` — Content-Type `application/zip` — spec.md §2.3
- [ ] A4.2 ZIP 内 3 文件: `meta.json`(时间戳+issue数量) + `incidents.json`(完整issues列表) + `system.log`(≤1MB截断)

### A5: Connectivity 端点

- [ ] A5.1 `GET /api/diagnostics/connectivity` — 调用 `service_registry.readiness_report()` — spec.md §3.1
- [ ] A5.2 `OnceCell` 缓存 readiness report，启动第1秒首次请求强制刷新 — design.md D5
- [ ] A5.3 响应不走 `ApiResponse` 包装，直接 `{ checked_at, sources: {...} }` — api-contracts.md §4.1
- [ ] A5.4 目标响应时间 < 200ms

---

## Phase B: 前端 — Hook & Store

### B1: diagnosticStore (Zustand + persist)

- [ ] B1.1 创建 `src/stores/diagnosticStore.ts`，接口与 store-contracts.md §7 一致
- [ ] B1.2 状态: `ringBuffer: FeedbackEntry[]`(capacity=20 FIFO) + `dedupMap: Map<string, number>`(上限50, 3000ms窗口)
- [ ] B1.3 状态: `issues: DiagnosticIssue[]` + `selectedIssueId: string|null`
- [ ] B1.4 状态: `sourceHealthThresholdMs: 30000` + `sourceHealthCheckIntervalMs: 5000` + `sourceHealthDiagCooldownMs: 60000`
- [ ] B1.5 状态: `connectivity: SourceHealthMap`（derived from API）
- [ ] B1.6 Actions: `pushFeedbackEntry()`(FIFO) + `isDup()`(去重) + `gcDedupMap()`(5000ms清理)
- [ ] B1.7 Actions: `setThresholdMs()` / `setCheckIntervalMs()` / `setDiagCooldownMs()` + SH-CONFIG 约束校验
- [ ] B1.8 persist key: `aigc-app-config-v1`，localStorage 不可用时降级内存 — design.md D7
- [ ] B1.9 阈值变更通过 Zustand `subscribe` 传播到 useSourceHealth，延迟 < 100ms

### B2: useSourceHealth hook

- [ ] B2.1 创建 `src/hooks/useSourceHealth.ts`，接口与 store-contracts.md §7.1 一致
- [ ] B2.2 `lastSeenBySource: Map<LogSource, number>` + `sourceStates: Map<LogSource, 'green'|'gray'|'red'>`
- [ ] B2.3 timer 扫描: 默认5s，从 diagnosticStore 读取可配值 — spec.md §3.3
- [ ] B2.4 沉寂判定: `now - lastSeenAt >= thresholdMs` → gray dot — spec.md §3.2
- [ ] B2.5 emit 幂等: `cooldowns: Map<LogSource, number>`，同一 source 在冷却窗口内仅 emit 1次 — spec.md §3.5
- [ ] B2.6 SSE 断开: `isPaused=true`，timer 暂停，全部 dot gray — design.md D8
- [ ] B2.7 SSE 重连: `isPaused=false`，timer 恢复，立即全量扫描
- [ ] B2.8 源启动失败检测: init 阶段 error → red dot

### B3: useDiagnosticIssues hook

- [ ] B3.1 创建 `src/hooks/useDiagnosticIssues.ts`，接口与 store-contracts.md §7.2 一致
- [ ] B3.2 GET `/api/diagnostics/issues` 请求，支持 `resolved` / `source` 过滤参数
- [ ] B3.3 状态: `issues` + `total` + `unresolved` + `isLoading` + `isRefreshing` + `error`
- [ ] B3.4 Actions: `refresh()` + `retryConnectivity(source)` + `dismissIssue(issueId)`(乐观删除+404静默)

### B4: ErrorBoundary（两层）

- [ ] B4.1 创建 `src/components/diagnostic/ErrorBoundary.tsx` 纯 class 组件 — spec.md §1.2
- [ ] B4.2 `componentDidCatch(error, errorInfo)` + `buildFeedbackBundle()` 收集上下文
- [ ] B4.3 路由级 fallback: TriangleAlert icon(w-12) + "页面遇到问题" + [复制诊断] + [重试(resetErrorBoundary)]
- [ ] B4.4 全局兜底 fallback: TriangleAlert icon(w-16) + "应用遇到意外错误" + [复制诊断] + [重新加载(window.location.reload)]
- [ ] B4.5 "复制诊断": clipboard.writeText(bundle) → 成功("已复制"1.5s恢复) / 失败(展开 pre 文本区) — prototypes/design-prompt.md §3.5

### B5: Toast Feedback（ApiClient 桥接）

- [ ] B5.1 main.tsx: 注入 `ApiClientConfig.onApiError = reportApiError` — spec.md §1.4
- [ ] B5.2 `reportApiError()`: normalizeApiError → 判定 level(status=0→error, ≥500→error, 4xx→warning, 超时→warning)
- [ ] B5.3 `buildFeedbackBundle()`: 环形缓冲区 push + 去重3s窗口(dedupMap)
- [ ] B5.4 sonner toast: position="bottom-right", duration=4500ms, 左边框色(error=#EF4444/warning=#F59E0B)
- [ ] B5.5 toast action 按钮 [复制诊断]: full状态机(默认→正在复制→已复制→失败展开pre) — prototypes/ui-ux-logic.md §2.1
- [ ] B5.6 { silent: true } 调用方式 → 仅写入环形缓冲区不弹 toast
- [ ] B5.7 敏感信息白名单: 禁止采集 token/password/key/secret/authorization/cookie 字段 — spec.md §1.3

---

## Phase C: 前端 — 组件

### C1: HealthGrid + HealthCard（3×2 网格）

- [ ] C1.1 `HealthCard` 组件: 标签(text-xs muted)+状态dot(w-2.5 rounded-full)+状态文字(text-sm font-semibold)+2行描述(text-[11px] muted)
- [ ] C1.2 3种变体: normal(green dot+border-border) / warning(amber dot+border-border) / error(red dot+border-[rgba(239,68,68,0.3)])
- [ ] C1.3 `HealthGrid` 容器: `grid grid-cols-3 gap-3`，数据来自 `GET /api/diagnostics/connectivity`
- [ ] C1.4 点击异常卡片 → diagnosticStore.setSelectedIssueId → RightPanel 加载详情
- [ ] C1.5 Loading: 6张skeleton卡片(bg-muted pulse 1.5s) + dot灰色闪烁 — prototypes/design-prompt.md §5.1
- [ ] C1.6 Empty: 6张卡片全部green dot+"正常" — prototypes/design-prompt.md §5.2
- [ ] C1.7 Error(API不可达): 全部gray dot+"未知"+边框muted — prototypes/design-prompt.md §5.4

### C2: RealTimeMetrics（4×1 指标卡片）

- [ ] C2.1 `MetricCard` 组件: 标签(text-[11px]) + 数值(font-mono) + 迷你进度条(h-1.5 rounded-full)
- [ ] C2.2 4列 grid: CPU(primary色) / 内存(info色) / GPU(warning色>75%) / 网络(primary色) — prototypes/design-prompt.md §3.3
- [ ] C2.3 Loading: 进度条 width=0%, 数值 "--"
- [ ] C2.4 数据来自 connectivity 响应的实时指标字段

### C3: Sidebar 健康列表

- [ ] C3.1 `HealthItem` 组件: dot(w-2 h-2)+名称(text-xs)+描述(text-[11px] ml-4) — prototypes/design-prompt.md §3.7
- [ ] C3.2 异常状态: 行背景 `rgba(239,68,68,0.06)` + 描述文字 error 色
- [ ] C3.3 双Tab切换: "系统健康" / "数据源"
- [ ] C3.4 点击异常条目 → 同步选中 HealthGrid 对应卡片 → RightPanel 加载问题详情

### C4: RightPanel 问题详情

- [ ] C4.1 头部: 问题标题(h4 font-semibold) + 关闭/最大化按钮
- [ ] C4.2 属性表 6 行: 严重程度(badge+dot) / 首次出现 / 最后出现 / 发生次数 / 端点 / 超时设置 — prototypes/design-prompt.md §3.2 (RightPanel)
- [ ] C4.3 ErrorLog: 3行mono日志(rounded-md p-2.5 bg-muted, error=red/warn=amber)
- [ ] C4.4 操作按钮 3个: [重试连接](border-primary text-primary) / [编辑配置](border-border text-foreground) / [忽略](border-border text-muted-foreground)
- [ ] C4.5 选中正常服务: 仅属性表, 无ErrorLog, 无操作按钮
- [ ] C4.6 选中无数据: 空状态(lucide file-text w-12 + "暂无诊断问题") — prototypes/design-prompt.md §5.2
- [ ] C4.7 Loading: 属性区6行skeleton + ErrorLog 3行skeleton

### C5: BottomPanel 诊断 Tab

- [ ] C5.1 "实时日志" Tab: SSE LogStream auto-scroll, mono 11px, 颜色 INFO=blue/WARN=amber/ERROR=red
- [ ] C5.2 "问题(N)" Tab: issues 列表视图, 按时间倒序, 点击条目 → RightPanel 加载详情
- [ ] C5.3 "事件" Tab: 时间线视图, 诊断生命周期事件
- [ ] C5.4 BottomPanel TabBadge: "问题" tab 显示 N badge(unresolved 计数)

### C6: DiagnosticTools 按钮组

- [ ] C6.1 4按钮: 运行连接检测(Activity) / 导出诊断报告(Download) / 清理缓存(Trash2) / 重启后端(RotateCw, danger变体)
- [ ] C6.2 默认按钮: border-border text-foreground bg-card
- [ ] C6.3 危险按钮: border-[rgba(245,158,11,0.3)] text-warning bg-card
- [ ] C6.4 Loading 态: 全部按钮 disabled(opacity-50 cursor-not-allowed)
- [ ] C6.5 快捷键绑定: Ctrl+R(运行检测) / Ctrl+Shift+E(导出) / Ctrl+Shift+X(清理) / Ctrl+Shift+B(重启需二次确认)

### C7: StatusBar + SourceHealthBanner

- [ ] C7.1 StatusBar: 连接状态(green dot+"已连接" / yellow+"连接断开") + 服务计数 + GPU/VRAM + 版本号 — prototypes/design-prompt.md §3.1
- [ ] C7.2 SourceHealthBanner: 沉寂文案 `"{sourceName} 已沉寂 {duration}s"` / 启动失败 `"{sourceName} 启动失败: {error}"`
- [ ] C7.3 >=3 异常 source → 折叠 `"{N} 个 source 异常"` + 展开按钮(200ms淡入淡出)

---

## Phase D: 配置与集成

### D1: SystemSettingsPage 3滑块

- [ ] D1.1 "源活跃度阈值" slider: 5s–300s, 默认30s — spec.md §3.4
- [ ] D1.2 "扫描周期" slider: 1s–30s, 默认5s
- [ ] D1.3 "诊断防抖" slider: 10s–600s, 默认60s
- [ ] D1.4 约束校验 `checkIntervalMs < thresholdMs` / `diagCooldownMs >= thresholdMs` / `thresholdMs / checkIntervalMs >= 2` → SH-CONFIG-001 — spec.md §3.7
- [ ] D1.5 NaN/无效类型 → SH-CONFIG-002 — spec.md §3.8
- [ ] D1.6 违反约束: 滑块变红 + 保存 disabled + tooltip 约束说明
- [ ] D1.7 Zustand persist 读写，阈值变更通过 subscribe 实时传播

### D2: ApiClient 回调注入

- [ ] D2.1 `main.tsx`: `ApiClientConfig.onApiError = reportApiError` 桥接
- [ ] D2.2 ApiClient 不 import feedback 模块，仅暴露配置点 — design.md D2

### D3: SSE 日志流集成

- [ ] D3.1 useSourceHealth 监听 SSE heartbeat 事件更新 `lastSeenBySource`
- [ ] D3.2 SSE 断开 → isPaused=true + timer暂停
- [ ] D3.3 SSE 重连 → isPaused=false + timer恢复 + 全量扫描

### D4: 响应式布局

- [ ] D4.1 Desktop Wide ≥1280px: 完整布局 ActivityBar+Sidebar+Center+RightPanel(w-96)+BottomPanel
- [ ] D4.2 Desktop Narrow 1024–1279px: RightPanel → 滑出抽屉(translateX 300ms)
- [ ] D4.3 Tablet 768–1023px: Sidebar → 图标栏(仅图标+tooltip), RightPanel 全宽覆盖
- [ ] D4.4 Mobile <768px: HealthGrid 2×3, RightPanel 全屏, BottomPanel h-30 固定底部
- [ ] D4.5 断点切换不丢失选中状态 (Zustand persist)

---

## Phase E: 测试

### E1: 后端集成测试

- [ ] E1.1 `GET /api/diagnostics/connectivity` 响应时间 < 200ms
- [ ] E1.2 `GET /api/diagnostics/issues` 6参数筛选 + limit 校验 + 响应结构
- [ ] E1.3 `DELETE /api/diagnostics/issues/{id}` 单条删除 + 幂等(404静默)
- [ ] E1.4 `DELETE /api/diagnostics/issues?resolved=true` 批量清除计数正确
- [ ] E1.5 `emit_diagnostic_issue()` 写入成功 + 失败不 panic
- [ ] E1.6 `GET /api/diagnostics/export` ZIP 结构校验(3文件) + Content-Type 正确
- [ ] E1.7 301 重定向 `/api/diagnostic/*` → `/api/diagnostics/*`

### E2: 前端组件测试

- [ ] E2.1 HealthCard: 3种变体渲染(正常/警告/异常) + 点击选中回调
- [ ] E2.2 HealthGrid: 6卡 Loading→Normal→Error 三态切换
- [ ] E2.3 MetricCard: 4指标 loading(数值"--")/normal(进度条正确百分比)
- [ ] E2.4 ErrorBoundary: route级 fallback + global级 fallback + resetErrorBoundary 恢复
- [ ] E2.5 RightPanel: loading→empty→选中异常(属性表+ErrorLog+按钮)→选中正常(仅属性表)
- [ ] E2.6 SourceHealthBanner: 沉寂文案 / 启动失败文案 / 折叠展开
- [ ] E2.7 Toast: 去重(同key 3s内仅1条) + 复制诊断按钮状态机 + clipboard降级
- [ ] E2.8 SystemSettingsPage: 3滑块正常值 + 约束越界(滑块变红+保存disabled)

### E3: E2E 流程测试

- [ ] E3.1 诊断面板加载 → HealthGrid 6卡 green dot → 点击异常卡片 → RightPanel 加载详情 → 关闭面板
- [ ] E3.2 源沉寂 → 侧边栏dot变gray → SourceHealthBanner 显示文案 → 源恢复后dot变green
- [ ] E3.3 API错误 → Toast弹出(红色左边框) → 点击"复制诊断" → clipboard 成功提示 → 粘贴验证内容
- [ ] E3.4 导出诊断包 → ZIP下载 → 解压验证 meta.json / incidents.json / system.log 文件存在
- [ ] E3.5 ErrorBoundary: 故意抛异常 → fallback UI 渲染 → "复制诊断"按钮可用 → "重试"恢复
