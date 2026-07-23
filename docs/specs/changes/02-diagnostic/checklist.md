# 02-diagnostic — 验收清单

> 基于 define.md §7 Closure 扩展为 5 维度逐项打勾清单。
> 引用已有文件用路径，不复制内容。

---

## 维度 1: 契约一致性

### 1.1 API 契约 — vs `docs/specs/contracts/api-contracts.md` §4

- [ ] 1.1.1 `GET /api/diagnostics/connectivity` 响应 `{ checked_at, sources: {source: {status, ready_ms}} }` 不走 ApiResponse 包装
- [ ] 1.1.2 `GET /api/diagnostics/issues` 支持6个查询参数(level/source/resolved/from/to/limit)且 limit 最大1000
- [ ] 1.1.3 `GET /api/diagnostics/issues` 响应含 `{ issues, total, unresolved }`
- [ ] 1.1.4 `DELETE /api/diagnostics/issues/{id}` 响应 `{ deleted: 1 }`
- [ ] 1.1.5 `DELETE /api/diagnostics/issues?resolved=true` 响应 `{ deleted: N }`
- [ ] 1.1.6 `GET /api/diagnostics/export` Content-Type `application/zip`
- [ ] 1.1.7 旧路径 `/api/diagnostic/*` → 301 重定向到 `/api/diagnostics/*`

### 1.2 Domain Models — vs `docs/specs/contracts/domain-models.md` §4, §9

- [ ] 1.2.1 `DiagnosticIssue` 接口与 §4 一致 (id, level, source, description, timestamp, resolved, code?, stack?)
- [ ] 1.2.2 `FeedbackIncident` + `FeedbackBundle` 接口与 §4 一致
- [ ] 1.2.3 `IssueLevel` / `IssueSource` 枚举值与 §4 一致
- [ ] 1.2.4 `SourceHealth` / `SourceHealthStatus` / `SourceHealthMap` 接口与 §9 一致
- [ ] 1.2.5 `DiagnosticCollectPayload` 接口与 domain-models.md §3 GenericTask 一致

### 1.3 Store 契约 — vs `docs/specs/contracts/store-contracts.md` §7

- [ ] 1.3.1 `useDiagnosticIssues` hook 接口: issues/total/unresolved/isLoading/isRefreshing/error + refresh/retryConnectivity/dismissIssue
- [ ] 1.3.2 `useSourceHealth` hook 文件存在，10-source 监控完备 (healthy/idle/unhealthy 三态)
- [ ] 1.3.3 diagnosticStore: ringBuffer/dedupMap/issues/sourceHealthThresholdMs/checkIntervalMs/diagCooldownMs 全部存在
- [ ] 1.3.4 diagnosticStore persist key `aigc-app-config-v1`

---

## 维度 2: 组件覆盖

### 2.1 结构面板 — vs `prototypes/design-prompt.md` §3.1

- [ ] 2.1.1 TitleBar: Activity icon(green)+"AIGC Media Hub"+"诊断中心"+窗口控制(─□×)
- [ ] 2.1.2 ActivityBar: 6图标纵列(heart-pulse高亮primary色+底部指示条)
- [ ] 2.1.3 Sidebar: w-64, "诊断"标题+双Tab(系统健康/数据源)+6项健康列表
- [ ] 2.1.4 Center: flex-1, TabBar(h-9)+诊断内容区(overflow-y-auto p-4)
- [ ] 2.1.5 RightPanel: w-96, 问题详情(属性表6行+ErrorLog+操作按钮3)
- [ ] 2.1.6 BottomPanel: h-40, 3Tab(实时日志/问题N/事件)+日志流(auto-scroll mono)
- [ ] 2.1.7 StatusBar: h-6, 连接状态(绿点+"已连接")+服务计数+GPU/VRAM+版本号

### 2.2 健康卡片 — vs `prototypes/design-prompt.md` §3.2

- [ ] 2.2.1 Normal: green dot(#22C55E w-2.5)+状态文字text-success+border-border
- [ ] 2.2.2 Warning: amber dot(#F59E0B w-2.5)+状态文字text-warning+border-border
- [ ] 2.2.3 Error: red dot(#EF4444 w-2.5)+状态文字text-error+border rgba(239,68,68,0.3)
- [ ] 2.2.4 卡片结构: 标签(text-xs muted)+dot+状态文字(text-sm font-semibold)+2行描述(text-[11px] muted)

### 2.3 实时指标 — vs `prototypes/design-prompt.md` §3.3

- [ ] 2.3.1 MetricCard ×4: CPU(primary)/内存(info)/GPU(warning)/网络(primary)
- [ ] 2.3.2 进度条 h-1.5 rounded-full，颜色按指标对应
- [ ] 2.3.3 数值 font-mono text-[11px]

### 2.4 ErrorBoundary — vs `prototypes/design-prompt.md` §3.5

- [ ] 2.4.1 路由级: Center区内flex-center + TriangleAlert amber-500 w-12 + "页面遇到问题"+[复制诊断]+[重试]
- [ ] 2.4.2 全局兜底: min-h-screen flex-center + TriangleAlert amber-500 w-16 + "应用遇到意外错误"+[复制诊断]+[重新加载]
- [ ] 2.4.3 复制诊断完整状态机: 默认→正在复制(opacity-70 disabled)→成功("已复制"1.5s恢复)→失败(展开pre文本区)

### 2.5 Toast — vs `prototypes/design-prompt.md` §3.6

- [ ] 2.5.1 error: 红色左边框(#EF4444), status=0/≥500 触发
- [ ] 2.5.2 warning: 琥珀左边框(#F59E0B), 4xx/超时 触发
- [ ] 2.5.3 position="bottom-right", duration=4500ms, min-w-[356px] max-w-[420px]
- [ ] 2.5.4 去重: key="method:url:status", recentShownMap, 3000ms窗口, Map GC 5000ms/上限50

### 2.6 响应式 4 断点 — vs `prototypes/design-prompt.md` §6

- [ ] 2.6.1 ≥1280px: 完整布局(ActivityBar w-12 + Sidebar w-64 + Center + RightPanel w-96 + BottomPanel h-40)
- [ ] 2.6.2 1024–1279px: RightPanel 滑出抽屉(translateX 300ms ease-out)
- [ ] 2.6.3 768–1023px: Sidebar 图标栏(仅图标+tooltip), RightPanel 全宽覆盖
- [ ] 2.6.4 <768px: HealthGrid 2×3, RightPanel 全屏, BottomPanel h-30, 底部导航替代 ActivityBar
- [ ] 2.6.5 断点切换不丢失选中状态

---

## 维度 3: 5态全覆盖

### 3.1 加载态 (Loading) — vs `prototypes/design-prompt.md` §5.1

- [ ] 3.1.1 HealthGrid: 6张 skeleton 卡片(bg-muted pulse 1.5s infinite), dot灰色闪烁
- [ ] 3.1.2 RealTimeMetrics: 进度条 width=0%, 数值 "-"
- [ ] 3.1.3 RightPanel: 属性区6行skeleton + ErrorLog 3行skeleton
- [ ] 3.1.4 BottomPanel: 3行日志skeleton(交替width 40%-80%)
- [ ] 3.1.5 StatusBar: "检测中..." (muted-foreground)
- [ ] 3.1.6 DiagnosticTools: 按钮正常渲染但 disabled(opacity-50)

### 3.2 空态 (Empty) — vs `prototypes/design-prompt.md` §5.2

- [ ] 3.2.1 HealthGrid: 6张卡片全部green dot+"正常"
- [ ] 3.2.2 RightPanel: file-text icon(w-12)+"暂无诊断问题"+无操作按钮
- [ ] 3.2.3 BottomPanel "问题" tab: "无记录"(muted-foreground)
- [ ] 3.2.4 StatusBar: "🟢 已连接 · 6/6 服务正常 · 最后检测: N 秒前"

### 3.3 正常态 (Normal) — vs `prototypes/design-prompt.md` §5.3

- [ ] 3.3.1 HealthGrid: 6张卡片按实际状态混合(正常green/警告amber/异常red)
- [ ] 3.3.2 RealTimeMetrics: CPU 3%/内存 234MB/GPU 78%/网络 1.2MB/s 进度条正确
- [ ] 3.3.3 RightPanel: 选中异常服务→属性表+ErrorLog+按钮, 选中正常→仅属性表
- [ ] 3.3.4 BottomPanel: 实时日志 auto-scroll mono info=blue/warn=amber/error=red
- [ ] 3.3.5 StatusBar: "🟢已连接 · 5/6 服务正常 · 1 异常 · GPU:78% · VRAM:12.3GB · v0.9.0"

### 3.4 错误态 (Error) — vs `prototypes/design-prompt.md` §5.4

- [ ] 3.4.1 API不可达(status=0): 全部卡片gray dot+"未知"+边框muted
- [ ] 3.4.2 Sidebar: 全部 HealthItem 圆点 gray
- [ ] 3.4.3 RealTimeMetrics: 数值 "--"+进度条 0%
- [ ] 3.4.4 Toast: error "无法连接后端服务"(去重3000ms, 仅弹1次)
- [ ] 3.4.5 StatusBar: "⚠ 连接断开"(error色)
- [ ] 3.4.6 useSourceHealth: isPaused=true, timer暂停
- [ ] 3.4.7 自动重试: 5s后1次, 仍失败→维持错误态

### 3.5 边界态 (Boundary) — vs `prototypes/design-prompt.md` §5.5

- [ ] 3.5.1 全部6服务下线: 全部gray dot+"未知", StatusBar "⚠ 0/6"
- [ ] 3.5.2 错误消息>80字符: 卡片truncate, ErrorLog break-all, Toast截断320px
- [ ] 3.5.3 首次启动无数据: skeleton持续至首次connectivity响应
- [ ] 3.5.4 并发删除同一issue: 乐观更新+404静默
- [ ] 3.5.5 localStorage不可用: Zustand降级内存存储, 滑块默认值回退
- [ ] 3.5.6 SSE断开: timer暂停+全部dot gray+不误判沉寂
- [ ] 3.5.7 clipboard不可用: 展开 pre 文本区

---

## 维度 4: 后端行为验证

### 4.1 emit_diagnostic_issue 行为

- [ ] 4.1.1 block_in_place 写入 SQLite，不阻塞 async runtime
- [ ] 4.1.2 emit 失败返回 Err(AppError) + SH-EMIT-001 错误码
- [ ] 4.1.3 调用方不因 emit 失败而中断主流程

### 4.2 Connectivity 性能

- [ ] 4.2.1 OnceCell 缓存，首次请求强制刷新
- [ ] 4.2.2 响应时间 < 200ms
- [ ] 4.2.3 重试: 失败后5s自动重试1次，仍失败→SH-CONNECTIVITY-003

### 4.3 配置约束 — vs spec.md §3.7-3.8

- [ ] 4.3.1 checkIntervalMs < thresholdMs → SH-CONFIG-001
- [ ] 4.3.2 diagCooldownMs >= thresholdMs → SH-CONFIG-001
- [ ] 4.3.3 thresholdMs / checkIntervalMs >= 2 → SH-CONFIG-001
- [ ] 4.3.4 NaN/无效类型 → SH-CONFIG-002

### 4.4 沉寂emit幂等 — vs spec.md §3.5

- [ ] 4.4.1 同一source在cooldownMs窗口内仅emit 1次
- [ ] 4.4.2 source恢复活跃后清空冷却锁定
- [ ] 4.4.3 下次沉寂时重新emit

---

## 维度 5: 验收门禁

### 5.1 设计令牌 — vs `prototypes/design-prompt.md` §4

- [ ] 5.1.1 语义色板: Success(#22C55E)/Warning(#F59E0B)/Error(#EF4444)/Info(#3B82F6) 正确
- [ ] 5.1.2 字体: 正文 Inter + 代码 JetBrains Mono
- [ ] 5.1.3 动效: 全部 ≤300ms (Toast进入400ms除外), 优先CSS transition

### 5.2 可访问性 — vs `prototypes/ui-ux-logic.md` §8

- [ ] 5.2.1 状态圆点 `aria-label="后端服务: 正常"` / `"SD API: 异常"`
- [ ] 5.2.2 ErrorBoundary "复制诊断" `role="button" aria-label="复制诊断信息到剪贴板"`
- [ ] 5.2.3 TriangleAlert `aria-hidden="true"`
- [ ] 5.2.4 健康卡片可通过Tab键聚焦, Enter/Space选中
- [ ] 5.2.5 危险按钮 `aria-label="重启后端服务(危险操作)"`

### 5.3 键盘快捷键 — vs `prototypes/ui-ux-logic.md` §5

- [ ] 5.3.1 Ctrl+R: 运行连接检测
- [ ] 5.3.2 Ctrl+Shift+E: 导出诊断报告
- [ ] 5.3.3 Ctrl+Shift+X: 清理缓存
- [ ] 5.3.4 Ctrl+Shift+B: 重启后端(需二次确认)
- [ ] 5.3.5 Escape: 关闭RightPanel / 关闭复制诊断pre
- [ ] 5.3.6 F5: 触发ErrorBoundary路由级重置

### 5.4 安全 — vs spec.md §1.3

- [ ] 5.4.1 buildFeedbackBundle 不采集 token/password/key/secret/authorization/cookie 字段
- [ ] 5.4.2 诊断数据不自动上报外部服务器
- [ ] 5.4.3 ZIP导出不含敏感字段

### 5.5 测试门禁

- [ ] 5.5.1 后端集成测试 7/7 通过 (E1.1-E1.7)
- [ ] 5.5.2 前端组件测试 8/8 通过 (E2.1-E2.8)
- [ ] 5.5.3 E2E 流程测试 5/5 通过 (E3.1-E3.5)
- [ ] 5.5.4 lint 零错误
- [ ] 5.5.5 TypeScript 类型检查零错误
