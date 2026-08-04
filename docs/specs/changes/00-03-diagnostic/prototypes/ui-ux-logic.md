---
layer: fact
---

# 诊断系统 — UI/UX 交互逻辑

> **视觉源**: [`aigc-desktop-ui.design/pages/diagnostic.html`](../../../../../aigc-desktop-ui.design/pages/diagnostic.html)（标题: 诊断 — AIGC Media Hub）+ `error-fallback.html` + `toast-feedback.html`（同目录）
> 来源：`aigc-desktop-ui.design/pages/diagnostic.html` 组件结构 + `aigc-desktop-ui.design/pages/error-fallback.html` + `aigc-desktop-ui.design/pages/toast-feedback.html` 交互流。

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `diagnostic.html` | 诊断 — AIGC Media Hub | 系统健康监视 — 6 核心服务运行状态 + 资源指标 + 问题列表 + 实时日志流 |
| 辅助 | `error-fallback.html` | 错误回退 — AIGC Media Hub | 组件级 ErrorBoundary 回退态 — 错误图标 + 错误摘要 + 重试按钮 |
| 辅助 | `toast-feedback.html` | Toast 通知 — AIGC Media Hub | 全局 Toast — success/warning/error/info 4 态，自动消失队列管理 |

---

## 1. 组件树（含 Tailwind Class）

```
<App className="h-screen overflow-hidden bg-background text-foreground font-sans antialiased">
├── <Toaster position="bottom-right" duration={4500} />           ← sonner 全局

├── <ErrorBoundary type="global">                                  ← 全局兜底
│   │
│   ├── <main className="h-screen overflow-hidden flex flex-col">
│   │   │
│   │   ├── {/* TitleBar */}
│   │   ├── <header className="h-11 shrink-0 flex items-center justify-between px-4 border-b bg-card border-border">
│   │   │   ├── <div className="flex items-center gap-2">
│   │   │   │   ├── <ActivityIcon className="w-4 h-4 text-primary" />
│   │   │   │   └── <span className="text-sm font-medium text-foreground">AIGC Media Hub</span>
│   │   │   ├── <span className="text-xs text-muted-foreground">诊断中心</span>
│   │   │   └── <div className="flex items-center gap-1.5">        ← 窗口控制
│   │   │       <MinusIcon className="w-3.5 h-3.5 text-muted-foreground" />
│   │   │       <SquareIcon className="w-3 h-3 text-muted-foreground" />
│   │   │       <XIcon className="w-3.5 h-3.5 text-muted-foreground" />
│   │   │
│   │   ├── <div className="flex-1 flex flex-row min-h-0 overflow-hidden">
│   │   │   │
│   │   │   ├── {/* ActivityBar */}
│   │   │   ├── <nav className="w-12 shrink-0 flex flex-col items-center py-3 gap-4 border-r bg-card border-border">
│   │   │   │   ├── <HeartPulseIcon active className="w-5 h-5 text-primary" />  ← 当前高亮+底部指示条
│   │   │   │   ├── <FolderIcon className="w-5 h-5 text-muted-foreground" />
│   │   │   │   ├── <PlayIcon className="w-5 h-5 text-muted-foreground" />
│   │   │   │   ├── <ImageIcon className="w-5 h-5 text-muted-foreground" />
│   │   │   │   ├── <BoxIcon className="w-5 h-5 text-muted-foreground" />
│   │   │   │   ├── <div className="flex-1" />
│   │   │   │   └── <SettingsIcon className="w-5 h-5 text-muted-foreground" />
│   │   │   │
│   │   │   ├── {/* Sidebar */}
│   │   │   ├── <aside className="w-64 shrink-0 flex flex-col border-r bg-sidebar border-border overflow-hidden">
│   │   │   │   ├── <div className="px-4 pt-4 pb-2">
│   │   │   │   │   └── <h2 className="text-sm font-semibold text-foreground">诊断</h2>
│   │   │   │   ├── <div className="flex px-3 gap-1 mb-2">          ← Tab: 系统健康/数据源
│   │   │   │   │   ├── <TabButton active className="flex-1 text-xs py-1.5 rounded-md bg-sidebar-accent text-foreground">系统健康</TabButton>
│   │   │   │   │   └── <TabButton className="flex-1 text-xs py-1.5 rounded-md text-sidebar-foreground">数据源</TabButton>
│   │   │   │   └── <div className="flex-1 overflow-y-auto px-2" data-scroll-region="sidebar">
│   │   │   │       ├── <HealthItem status="success">               ← 后端服务·正常
│   │   │   │       │   ├── <StatusDot className="w-2 h-2 rounded-full bg-[#22C55E]" />
│   │   │   │       │   ├── <span className="text-xs font-medium text-foreground">后端服务</span>
│   │   │   │       │   └── <p className="text-[11px] mt-0.5 ml-4 text-muted-foreground">Axum·正常运行</p>
│   │   │   │       ├── <HealthItem status="success"> ... </HealthItem>  ← 数据库
│   │   │   │       ├── <HealthItem status="warning"> ... </HealthItem>  ← GPU
│   │   │   │       ├── <HealthItem status="success"> ... </HealthItem>  ← ComfyUI
│   │   │   │       ├── <HealthItem status="error"
│   │   │   │       │     className="bg-[rgba(239,68,68,0.06)]">   ← SD API·异常(红底)
│   │   │   │       │   ├── <StatusDot className="w-2 h-2 rounded-full bg-[#EF4444]" />
│   │   │   │       │   └── <p className="text-[11px] text-[#EF4444]">连接超时·重试中</p>
│   │   │   │       └── <HealthItem status="success"> ... </HealthItem>  ← 磁盘
│   │   │   │
│   │   │   ├── {/* Center Area */}
│   │   │   ├── <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
│   │   │   │   ├── {/* Center TabBar */}
│   │   │   │   ├── <div className="h-9 shrink-0 flex items-center px-3 gap-2 border-b bg-muted border-border">
│   │   │   │   │   ├── <TabItem active className="flex items-center gap-1.5 px-3 py-1 rounded-t-md text-xs bg-background text-foreground">
│   │   │   │   │   │   <ActivityIcon className="w-3 h-3 text-primary" /> 诊断
│   │   │   │   │   └── <TabItem className="flex items-center gap-1.5 px-3 py-1 text-xs text-muted-foreground">
│   │   │   │   │       <ScrollTextIcon className="w-3 h-3" /> 日志
│   │   │   │   │
│   │   │   │   ├── {/* ErrorBoundary (路由级) */}
│   │   │   │   ├── <ErrorBoundary type="route">
│   │   │   │   │   └── <div className="flex-1 overflow-y-auto p-4 min-h-0" data-scroll-region="primary">
│   │   │   │   │       │
│   │   │   │   │       ├── {/* HealthGrid 3×2 */}
│   │   │   │   │       ├── <div className="grid grid-cols-3 gap-3 mb-4">
│   │   │   │   │       │   └── <HealthCard status variant /> × 6
│   │   │   │   │       │       └── <div className="border rounded-lg p-4 bg-card border-border
│   │   │   │   │       │           [error]:border-[rgba(239,68,68,0.3)]">
│   │   │   │   │       │         ├── <StatusDot className="w-2.5 h-2.5 rounded-full" />
│   │   │   │   │       │         ├── <Label className="text-xs font-medium text-muted-foreground" />
│   │   │   │   │       │         ├── <Status className="text-sm font-semibold" />  ← success/warning/error 色
│   │   │   │   │       │         └── <Details className="text-[11px] text-muted-foreground" /> × 2
│   │   │   │   │       │
│   │   │   │   │       ├── {/* RealTimeMetrics */}
│   │   │   │   │       ├── <h3 className="text-sm font-medium text-foreground mb-3">实时指标</h3>
│   │   │   │   │       ├── <div className="grid grid-cols-4 gap-3 mb-4">
│   │   │   │   │       │   └── <MetricCard /> × 4
│   │   │   │   │       │       └── <div className="border rounded-lg p-3 bg-card border-border">
│   │   │   │   │       │         ├── <div className="flex items-center justify-between mb-2">
│   │   │   │   │       │         │   ├── <span className="text-[11px] text-muted-foreground">CPU</span>
│   │   │   │   │       │         │   └── <span className="text-[11px] font-mono text-foreground">3%</span>
│   │   │   │   │       │         └── <div className="w-full h-1.5 rounded-full bg-muted">
│   │   │   │   │       │             └── <div className="h-full rounded-full" />  ← 颜色: primary/info/warning
│   │   │   │   │       │
│   │   │   │   │       └── {/* DiagnosticTools */}
│   │   │   │   │         ├── <h3 className="text-sm font-medium text-foreground mb-3">诊断工具</h3>
│   │   │   │   │         └── <div className="flex flex-wrap gap-2">
│   │   │   │   │             ├── <ToolButton default
│   │   │   │   │             │     className="inline-flex items-center gap-1.5 border rounded px-3 h-7 text-xs
│   │   │   │   │             │       border-border text-foreground bg-card"> 运行连接检测
│   │   │   │   │             ├── <ToolButton default> 导出诊断报告
│   │   │   │   │             ├── <ToolButton default> 清理缓存
│   │   │   │   │             └── <ToolButton danger
│   │   │   │   │                   className="inline-flex items-center gap-1.5 border rounded px-3 h-7 text-xs
│   │   │   │   │                     border-[rgba(245,158,11,0.3)] text-[#F59E0B] bg-card"> 重启后端
│   │   │   │
│   │   │   └── {/* RightPanel */}
│   │   │     ├── <aside className="w-96 shrink-0 flex flex-col border-l bg-card border-border overflow-hidden">
│   │   │     │   ├── <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border">
│   │   │     │   │   ├── <span className="text-xs font-medium text-foreground">问题详情</span>
│   │   │     │   │   └── <div className="flex items-center gap-2">
│   │   │     │   │       <MaximizeIcon className="w-3.5 h-3.5 text-muted-foreground" />
│   │   │     │   │       <XIcon className="w-3.5 h-3.5 text-muted-foreground" />
│   │   │     │   ├── <div className="flex-1 overflow-y-auto p-4 min-h-0">
│   │   │     │   │   ├── <h4 className="text-sm font-semibold text-foreground mb-3">SD API 连接超时</h4>
│   │   │     │   │   ├── <IssueProperties>                             ← 6 行属性表
│   │   │     │   │   │   └── <PropertyRow>
│   │   │     │   │   │       ├── <span className="text-[11px] text-muted-foreground">严重程度</span>
│   │   │     │   │   │       └── <span className="text-[11px] text-error">         ← error=#EF4444
│   │   │     │   │   │           <Dot className="w-1.5 h-1.5 rounded-full bg-error" /> 错误
│   │   │     │   │   ├── <ErrorLog>                                    ← 3 行 mono 日志
│   │   │     │   │   │   └── <div className="rounded-md p-2.5 bg-muted font-mono text-[11px] leading-relaxed">
│   │   │     │   │   │       <div className="text-error">[16:45:00] ERROR ConnectionTimeout</div>
│   │   │     │   │   │       <div className="text-warning">[16:44:30] WARN  重试第 3 次...</div>
│   │   │     │   │   │       <div className="text-error">[16:44:00] ERROR ConnectionRefused</div>
│   │   │     │   │   └── <div className="flex gap-2">
│   │   │     │   │       ├── <button className="border border-primary rounded px-3 h-7 text-xs text-primary bg-transparent">
│   │   │     │   │       │     <RotateCwIcon /> 重试连接
│   │   │     │   │       ├── <button className="border border-border rounded px-3 h-7 text-xs text-foreground bg-card">
│   │   │     │   │       │     <SettingsIcon /> 编辑配置
│   │   │     │   │       └── <button className="border border-border rounded px-3 h-7 text-xs text-muted-foreground bg-card">忽略
│   │   │
│   │   ├── {/* BottomPanel */}
│   │   ├── <div className="h-40 shrink-0 flex flex-col border-t bg-card border-border">
│   │   │   ├── <div className="flex items-center px-3 gap-3 h-8 shrink-0 border-b border-border">
│   │   │   │   ├── <TabItem active className="text-xs font-medium text-foreground border-b-2 border-primary">实时日志</TabItem>
│   │   │   │   ├── <TabItem className="text-xs text-muted-foreground border-b-2 border-transparent">问题 (3)</TabItem>
│   │   │   │   └── <TabItem className="text-xs text-muted-foreground border-b-2 border-transparent">事件</TabItem>
│   │   │   └── <div className="flex-1 overflow-y-auto px-3 py-1.5 min-h-0 font-mono text-[11px] leading-relaxed">
│   │   │       ├── <LogLine level="info"   className="text-info">    [16:45:35] INFO  健康检查完成</LogLine>
│   │   │       ├── <LogLine level="warn"   className="text-warning"> [16:45:30] WARN  GPU 使用率超 75%</LogLine>
│   │   │       └── <LogLine level="error"  className="text-error">   [16:45:25] ERROR SD API 连接失败</LogLine>
│   │   │
│   │   └── {/* StatusBar */}
│   │     └── <footer className="h-6 shrink-0 flex items-center justify-between px-4 border-t bg-muted border-border">
│   │         ├── <div className="flex items-center gap-3">
│   │         │   ├── <StatusDot green className="inline-flex items-center gap-1 text-[10px] text-success">
│   │         │   │   <span className="w-1.5 h-1.5 rounded-full bg-success" /> 已连接
│   │         │   └── <span className="text-[10px] text-muted-foreground">5/6 服务正常·1 异常</span>
│   │         └── <div className="flex items-center gap-3">
│   │             ├── <span className="text-[10px] font-mono text-muted-foreground">GPU:78%·VRAM:12.3GB</span>
│   │             └── <span className="text-[10px] text-muted-foreground">v0.9.0</span>
│   │
│   └── {/* ErrorBoundary Fallback — Global */}
│     └── <div className="min-h-screen flex flex-col items-center justify-center bg-background">
│           ├── <TriangleAlertIcon className="w-16 h-16 text-amber-500 mb-4" aria-hidden="true" />
│           ├── <p className="text-sm text-foreground mb-1">应用遇到意外错误</p>
│           ├── <p className="text-xs text-muted-foreground mb-4">请尝试重新加载</p>
│           └── <div className="flex gap-2">
│               ├── <CopyDiagnosticButton />   ← buildFeedbackBundle() → clipboard
│               └── <button onClick={() => window.location.reload()}>重新加载</button>
└── </main>
```

---

## 2. 交互状态表

### 2.1 API Error → Toast 通知流

```
用户操作 → fetch()
  │
  ├── 响应 ok → 正常渲染
  │
  └── 响应 error → ApiClient catch → reportApiError()
        ├── { silent: true }? → 静默，仅写入环形缓冲区
        └── 非 silent → normalizeApiError() → 判定 level
              ├── status=0    → error toast   "无法连接后端服务"
              ├── ≥500        → error toast   (红色左边框)
              ├── 4xx         → warning toast (琥珀色左边框)
              └── 超时        → warning toast "请求超时"
              ↓
            buildFeedbackBundle() → 环形缓冲区(FIFO, capacity=20)
              ↓
            sonner toast.error() / toast.warning()
              ├── position: "bottom-right"
              ├── duration: 4500ms
              ├── style: bg-card border border-border min-w-[356px] max-w-[420px]
              ├── action: [复制诊断]
              │     ├── 点击 → "正在复制..."(opacity-70 disabled)
              │     │   → clipboard.writeText(bundle)
              │     │     ├── 成功 → "已复制到剪贴板"(1.5s 恢复)
              │     │     └── 失败 → 展开 <pre> 文本区
              │     └── 去重: recentShown Map, key="method:url:status", 3000ms 窗口
              └── Map GC: 5000ms 清理 / 50 条上限
```

### 2.2 ErrorBoundary 崩溃恢复流

```
React 子树渲染崩溃(同步/异步异常未被 catch)
  ↓
ErrorBoundary.componentDidCatch(error, errorInfo)
  ├── setState({ hasError: true, error, errorInfo })
  ├── buildFeedbackBundle() → 环形缓冲区(不弹 toast)
  │
  ├── type="route":
  │     └── <FallbackUI className="flex flex-col items-center justify-center w-full h-full">
  │           ├── <TriangleAlertIcon className="w-12 h-12 text-amber-500 mb-4" />
  │           ├── <p className="text-sm text-foreground">页面遇到问题</p>
  │           ├── <p className="text-xs text-muted-foreground mb-4">当前页面渲染时发生异常</p>
  │           └── <div className="flex gap-2">
  │               ├── <CopyDiagnosticButton />
  │               └── <Button onClick={resetErrorBoundary}>重试</Button>
  │
  └── type="global":
        └── <FallbackUI className="min-h-screen flex flex-col items-center justify-center bg-background">
              ├── <TriangleAlertIcon className="w-16 h-16 text-amber-500 mb-4" />
              ├── <p className="text-sm text-foreground">应用遇到意外错误</p>
              └── <div className="flex gap-2">
                  ├── <CopyDiagnosticButton />
                  └── <Button onClick={() => window.location.reload()}>重新加载</Button>
```

### 2.3 诊断问题详情流

```
用户点击异常卡片 / 侧边栏异常服务
  ↓
GET /api/diagnostics/issues?source={source}&resolved=false
  ├── 加载中 → RightPanel 骨架屏(属性区 6 行 skeleton, ErrorLog 3 行 skeleton)
  ├── 空结果   → 空状态: lucide file-text icon + "暂无诊断问题" + 无操作按钮
  └── 有数据   → RightPanel 渲染:
        ├── IssueHeader:   问题标题(font-semibold)
        ├── IssueProperties(6 行):
        │   严重程度 badge: error(红) / warning(琥珀) / info(蓝) + dot w-1.5
        │   首次出现 / 最后出现: mono text-[11px]
        │   发生次数 / 端点 / 超时设置: mono text-[11px]
        ├── ErrorLog: 3 行(mono, error=red / warn=amber)
        └── IssueActions(3 按钮):
              [重试连接] — border-primary text-primary bg-transparent
              [编辑配置] — border-border text-foreground bg-card
              [忽略]     — border-border text-muted-foreground bg-card

操作反馈:
  POST 重试成功 → toast.success + 卡片状态刷新 + dot 变 green
  POST 重试失败 → toast.error   + 发生次数 +1
  DELETE issue  → 乐观更新(前端移除) + 后端 404 静默忽略
```

### 2.4 健康监控循环流

```
App 挂载 → useSourceHealth hook 初始化
  ├── lastSeenBySource: Map<LogSource, number>
  └── 启动周期 timer(默认 5s)
        ↓
  每 tick:
    for each source:
      now - lastSeenAt >= threshold(默认 30s)?
        ├── 否 → green dot, 冷却锁定清空
        └── 是 → gray dot
              ├── 在 cooldownMs(60s) 窗口内已 emit? → 跳过(幂等)
              └── 否 → emit "diagnostic warn" + 记录冷却

SSE 断开:
  → isPaused=true, timer 暂停
  → 所有 dot 变 gray, 不误判沉寂
SSE 重连:
  → timer 恢复, 立即全量扫描

配置约束(SettingsPage):
  checkIntervalMs < thresholdMs              → SH-CONFIG-001, 滑块变红
  diagCooldownMs >= thresholdMs              → SH-CONFIG-001, 保存 disabled
  thresholdMs / checkIntervalMs >= 2         → SH-CONFIG-001, toast.warning
  值 NaN/无效类型                            → SH-CONFIG-002
```

---

## 3. 状态管理

### 3.1 `useSourceHealth` hook

| 状态变量 | 类型 | 初始值 | 说明 |
|---------|------|--------|------|
| `lastSeenBySource` | `Map<LogSource, number>` | `new Map()` | source → 最后活跃时间戳 |
| `sourceStates` | `Map<LogSource, 'green' \| 'gray' \| 'red'>` | `new Map()` | 派生状态，每 tick 计算 |
| `cooldowns` | `Map<LogSource, number>` | `new Map()` | 防抖窗口(幂等) |
| `scanIntervalMs` | `number` | `5000` | 从 Zustand 读取 |
| `thresholdMs` | `number` | `30000` | 活跃度阈值 |
| `cooldownMs` | `number` | `60000` | 诊断防抖 |
| `isPaused` | `boolean` | `false` | SSE 断开→true |

### 3.2 `diagnosticStore`（Zustand `persist`）

| 状态变量 | 类型 | 初始值 | 说明 |
|---------|------|--------|------|
| `ringBuffer` | `FeedbackEntry[]` | `[]` | capacity=20, FIFO |
| `dedupMap` | `Map<string, number>` | `new Map()` | key→时间戳, 上限 50, 3000ms |
| `issues` | `DiagnosticIssue[]` | `[]` | 来自 API |
| `selectedIssueId` | `string \| null` | `null` | RightPanel 当前选中 |
| `sourceHealthThresholdMs` | `number` | `30000` | persist |
| `sourceHealthCheckIntervalMs` | `number` | `5000` | persist |
| `sourceHealthDiagCooldownMs` | `number` | `60000` | persist |

### 3.3 `useDiagnosticIssues` hook

| 状态变量 | 类型 | 初始值 | 说明 |
|---------|------|--------|------|
| `issues` | `DiagnosticIssue[]` | `[]` | GET 结果 |
| `total` | `number` | `0` | 服务端 total |
| `unresolved` | `number` | `0` | 服务端 unresolved |
| `isLoading` | `boolean` | `true` | 首次加载 |
| `isRefreshing` | `boolean` | `false` | 手动刷新 |
| `error` | `string \| null` | `null` | 请求错误 |

---

## 4. 数据流图

```
┌──────────────────────────────────────────────────────────────┐
│ main.tsx 启动                                                │
│   ├── ApiClientConfig.onApiError = reportApiError()  ← 桥接  │
│   └── 初始化 diagnosticStore(Zustand persist 恢复)            │
└──────────────┬───────────────────────────────────────────────┘
               ↓
┌──────────────────────────────┐  ┌───────────────────────────┐
│ 后端 (Rust/Axum)             │  │ 前端 (React)              │
│                              │  │                           │
│ GET /api/diagnostics/        │  │ useDiagnosticIssues()     │
│   connectivity  ───────────────→ HealthGrid + Sidebar      │
│                              │  │                           │
│ GET /api/diagnostics/issues  │  │ RightPanel + BottomPanel  │
│   ?resolved=false  ────────────→ "问题" tab                 │
│                              │  │                           │
│ SSE: emit_diagnostic_issue() │  │ BottomPanel 实时日志       │
│   (tracing push)  ─────────────→ LogStream auto-scroll      │
│                              │  │                           │
│ SSE: heartbeat              │  │ useSourceHealth 更新       │
│   (每个 source)  ──────────────→ lastSeenBySource + dot     │
│                              │  │                           │
│ DELETE /api/diagnostics/     │  │ IssueActions → toast      │
│   issues/{id}  ←──────────────── 反馈                      │
│                              │  │                           │
│ POST /api/diagnostics/       │  │ 单 source 手动重试         │
│   connectivity/{source}  ←─────── 重试联通                  │
└──────────────────────────────┘  └───────────────────────────┘
```

---

## 5. 键盘快捷键

| 快捷键 | 作用域 | 行为 |
|--------|--------|------|
| `Ctrl+R` | 诊断工具 | 运行连接检测 |
| `Ctrl+Shift+E` | 诊断工具 | 导出诊断报告 |
| `Ctrl+Shift+X` | 诊断工具 | 清理缓存 |
| `Ctrl+Shift+B` | 诊断工具 | 重启后端(需二次确认) |
| `Escape` | RightPanel | 关闭问题详情 / 关闭展开的复制诊断 `<pre>` |
| `F5` | ErrorBoundary 路由级 | 触发 resetErrorBoundary(重试) |
| `Tab` | Sidebar / 卡片 Grid | 焦点切换(roving tabindex) |

**实现要求**：使用 `useEffect` + `keydown` 事件监听，仅目标区域获得焦点时生效。

---

## 6. 错误与边界处理汇总

| 场景 | 组件表现 | Toast |
|------|---------|-------|
| API 不可达(status=0) | 全部卡片 gray dot + "未知" + 边框 muted | error "无法连接后端服务"(去重1次) |
| 单服务超时 | 该卡片 red dot + border rgba(239,68,68,0.3) + 红色状态文字 | — |
| 全部 6 服务下线 | 全部 gray dot + "未知", StatusBar "0/6" | — |
| 首次启动无数据 | skeleton 加载态持续至首次响应 | — |
| 无诊断问题 | RightPanel 空状态、"问题"tab "无记录" | — |
| clipboard 不可用 | 展开 `<pre>` 文本区显示诊断文本 | — |
| localStorage 不可用 | Zustand 降级为内存存储，默认值回退 | — |
| SSE 断开 | timer 暂停，全部 dot gray，不误判沉寂 | — |
| 配置约束越界 | 滑块变红，保存 disabled + tooltip 约束说明 | warning "配置值无效" |
| 错误消息>80字符 | 卡片 truncate，ErrorLog break-all，Toast 截断 320px | — |
| 并发删除同一 issue | 乐观更新 + 404 静默 | — |
| React 组件崩溃 | ErrorBoundary fallback（路由级/全局两层） | — |

---

## 7. 响应式行为

| 断点 | 宽度 | 布局变化 |
|------|------|---------|
| Desktop Wide | ≥ 1280px | 全布局：ActivityBar(w-12) + Sidebar(w-64) + Center(flex-1) + RightPanel(w-96) + BottomPanel(h-40) |
| Desktop Narrow | 1024–1279 | RightPanel → 滑出抽屉(translateX, 300ms), 其余不变 |
| Tablet | 768–1023 | Sidebar → 图标栏(仅图标+tooltip), RightPanel → 全宽覆盖 |
| Mobile | < 768 | 单列：HealthGrid 改为 2×3, RightPanel 全屏, BottomPanel 固定 h-30, 底部导航替代 ActivityBar |

**状态保持**：断点切换不丢失选中状态（Zustand persist）。移动端 BottomPanel 不可拖拽。

---

## 8. 可访问性

| 元素 | 要求 |
|------|------|
| ErrorBoundary "复制诊断" | `role="button"` `aria-label="复制诊断信息到剪贴板"` |
| TriangleAlert 图标 | `aria-hidden="true"` |
| 状态圆点 | `aria-label="后端服务: 正常"` / `"SD API: 异常"` |
| 健康卡片 | 可通过 Tab 键聚焦，Enter/Space 选中展示 RightPanel |
| 诊断工具按钮 | 危险按钮(重启后端)需 `aria-label="重启后端服务(危险操作)"` |
| Toaster | sonner 内置 `role="alert"` `aria-live="polite"` |
