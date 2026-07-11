# Spec: 12-bottom-panel-logs — LogViewer（日志查看器）

> **Change**: 12-bottom-panel-logs | **阶段**: 3 Spec | **日期**: 2026-07-09  
> **能力 ID**: `log-viewer`（BottomPanel「日志」Tab 完整实现）  
> **协调来源**: 11-bottom-panel-shared（5 子 change 共享 intake）  
> **上游引用**:
> - 容器契约: [10-app-shell/prototypes/bottom-panel.md §图2](../../../10-app-shell/prototypes/bottom-panel.md) — 已交付容器
> - 面板状态: [10-app-shell/contracts/api-contracts.md §3 panelStore](../../../10-app-shell/contracts/api-contracts.md#3-panelstore-api) — activeBottomPanelTab
> - SSE 模式: [modules/05-shared-module.md §5.1](../../../../modules/05-shared-module.md) — 复用 broadcast/EventSource 模式
> - 环形缓冲模式: [archive/done/07-diagnostic-feedback/contracts/domain-models.md §B](../../../../archive/done/07-diagnostic-feedback/contracts/domain-models.md) — 复用 FIFO + read-only 副本设计
> - 架构全景: [ARCHITECTURE.md §4.2 平台共享模块 + 诊断反馈](../../../../ARCHITECTURE.md) — 不复制，已引用

---

## 1. In-Scope

### 1.1 范围陈述

实现 BottomPanel「日志」Tab 的完整功能，**替换** `src/components/layout/BottomPanelContent.tsx` 中的 `LogsPlaceholder` 占位组件。日志查看器通过 `panelStore.activeBottomPanelTab === 'logs'` 条件挂载（**只读消费 panelStore**，不修改 Store API），集成 Rust `tracing` 子系统全部业务日志，提供级别/源过滤、自由文本搜索、虚拟滚动、自动滚动、复制、导出与清空。

### 1.2 增量交付（DELTA ONLY）

| # | 增量 | 已有（不重复） |
|---|------|----------------|
| 1 | Rust `tracing` 自定义 Layer + 内存 ring buffer | [scaffold-roadmap.md L28-L32](../../../../scaffold-roadmap.md) 已声明 `tracing = "0.1"` + `tracing-subscriber` 依赖 |
| 2 | 4 个 HTTP 端点（GET/DELETE /api/logs + GET /api/logs/stream + GET /api/logs/export） | 09-model-management [specs/changes/09-model-management/contracts/api-contracts.md](../../../09-model-management/contracts/api-contracts.md) 已有 SSE 端点规范（可复用） |
| 3 | `LogsView` 组件（替换 LogsPlaceholder） | [10-app-shell/prototypes/bottom-panel.md §图2](../../../10-app-shell/prototypes/bottom-panel.md) 容器级线框已就位 |
| 4 | `useLogStream` SSE 订阅 hook | 09 已有 [sse-bridge.ts 模式](../../../09-model-management/contracts/event-contracts.md) 复用 |
| 5 | `logFilterStore` Zustand 状态 | [10-app-shell/contracts/api-contracts.md §3 panelStore](../../../10-app-shell/contracts/api-contracts.md#3-panelstore-api) 范式复用 |
| 6 | 5 Tab 共享 `TabDataSource<T>` 抽象的 Logs 实现 | 11 协调 change [§3 共享数据订阅抽象](../.state-card.md) 需由 contract-writer 落定 |

### 1.3 Capabilities（8 项，对应 proposal C1-C8）

| # | 能力 | 验证方式 | 对应 BDD Scenario |
|---|------|---------|-----------------|
| C1 | `tracing` subscriber 自定义 Layer 拦截全部 Rust 模块日志 | 单元测试：emit `tracing::info!` → ring buffer 收到结构化 LogEntry | S1, E1 |
| C2 | 内存 ring buffer 默认容量 10,000 条，溢出 FIFO 淘汰 | 边界测试：push 10,001 条 → 头部首条被淘汰 | S5, I1 |
| C3 | SSE 端点 `GET /api/logs/stream`（text/event-stream）实时推送 | 集成测试：连接 SSE → 服务端 emit → 客户端 100ms 内收到 | S2, I2 |
| C4 | 历史查询 `GET /api/logs?level=&source=&from=&to=&limit=` | 集成测试：构造 100 条 → `?level=ERROR&limit=10` 返回 ≤ 10 条且全部 ERROR | S4 |
| C5 | 前端虚拟滚动列表（react-virtuoso）渲染 10,000 条 < 16ms/帧 | 性能测试：注入 10K 条 → Chrome DevTools FPS ≥ 55 | E1, I3 |
| C6 | UI 级别下拉 + 源多选 + 关键字输入 | 组件测试：选择 ERROR + source=Scanner → 列表只显示匹配项 | S4, E3 |
| C7 | 自动滚动开关（用户向上滚动暂停）、选中复制、导出、清空视图 | 组件+E2E：模拟滚顶 → 新日志不跟随；导出文件可解析回 JSON | S3, S5, E4 |
| C8 | SSE 断线自动重连（EventSource + UI 横幅） | 集成测试：服务端断开 → 客户端 3s 内重连成功 | S6 |

### 1.4 共享抽象的 Logs 实现（11 协调 change 派生）

```typescript
// src/components/bottom-panel/logs/LogsDataSource.ts
import type { TabDataSource } from '@shared/stores/panelStore.types';

export const logsDataSource: TabDataSource<LogEntry> = {
  fetch: async (params) => {
    const qs = new URLSearchParams(params as Record<string, string>);
    return fetchJson<LogEntry[]>(`/api/logs?${qs}`);
  },
  subscribe: (onUpdate) => {
    const es = new EventSource('/api/logs/stream');
    es.onmessage = (e) => onUpdate(JSON.parse(e.data));
    return () => es.close();
  },
  clear: async () => {
    await fetchJson<{ cleared: number }>('/api/logs', { method: 'DELETE' });
  },
};
```

> **契约细节**（如 `TabDataSource<T>` 完整字段、错误处理、超时配置）由 contract-writer 在下一阶段产出，本 spec 仅声明「Logs 端实现存在」并引用接口意图。

---

## 2. Out-of-Scope（明确 N/A 预声明）

> 用于 contract-writer / implementer / reviewer 阶段的 N/A 预声明验证。

| # | 不做项 | 原因 | 影响阶段 |
|---|--------|------|---------|
| 1 | **日志持久化**（重启后历史保留） | Out of Scope in proposal §4；V2 评估 SQLite 落盘 | contract: N/A；plan: N/A |
| 2 | **日志聚合/统计图表**（无条形图/趋势线/错误率） | Out of Scope in proposal §4 | review: N/A（无图表验收点） |
| 3 | **跨设备/跨会话同步** | 纯本地内存 | review: N/A |
| 4 | **搜索高亮/正则匹配**（仅简单子串 contains） | Out of Scope in proposal §4 | contract: N/A；review: N/A |
| 5 | **日志订阅规则/告警** | Out of Scope in proposal §4 | review: N/A |
| 6 | **i18n**（UI 中文硬编码） | Out of Scope in proposal §4 | review: N/A |
| 7 | **其他 4 Tab 占位组件**（13/14/15/16） | 由各自 change 实施 | review: N/A |
| 8 | **修改 panelStore API** | 只读消费，不改 Store | contract: N/A；review: N/A（验证 `setActiveBottomPanelTab` 行为不变） |
| 9 | **修改 LogsPlaceholder 其他兄弟组件** | 仅替换 LogsPlaceholder | review: N/A（Terminal/Output/Problems/Queue 占位不验证） |
| 10 | **修改 07-diagnostic-feedback 的 FeedbackIncident 数据结构** | 07 已归档，本 change 复用其 ring buffer 模式但独立实现 LogEntry | contract: N/A |
| 11 | **修改 10-app-shell BottomPanel 容器** | 容器已交付，本 change 仅替换其 LogsPlaceholder 子组件 | review: N/A |
| 12 | **TabDataSource<T> 抽象本身的定义** | 由 11 协调 change 的 contract-writer 落定；本 change 仅声明 Logs 端实现存在 | contract: 本 change 提供 LogsDataSource 实现；抽象定义由 11 contract 阶段产出 |
| 13 | **移动端 BottomPanel 日志 Tab** | 移动端 BottomPanel 不渲染 LogsView（10-app-shell 已有约定） | review: N/A（< 768px 跳过验证） |
| 14 | **日志消息国际化** | UI 文案中文硬编码（与 proposal §4 一致） | review: N/A |
| 15 | **ring buffer 容量运行时配置** | 固定 10,000 条（可通过 `LOG_BUFFER_SIZE` 环境变量在 Rust 启动时配置，但前端 UI 不暴露设置项） | review: N/A |

---

## 3. BDD Scenarios

> 格式: Given-When-Then；前置上下文 1 个**全局 Given**（应用已启动）适用于所有 Scenario。

**全局 Given**：`AIGC Media Hub 应用已启动，Rust 后端运行于 127.0.0.1:24680，tracing subscriber 已注册自定义 Layer，ring buffer 已初始化（容量 10,000）。`

### Scenario 1: 展开 BottomPanel → 日志 Tab 自动激活 + 渲染 LogsView

```
Given  全局 Given + 用户点击 StatusBar「∧ 展开面板」按钮
       + panelStore.activeBottomPanelTab === 'logs'（默认 Tab）
       + ring buffer 当前包含 50 条历史日志
When   BottomPanel slide-up 动画完成（高度 0→200px，200ms）
Then   BottomPanelContent 渲染 LogsView 组件（替换 LogsPlaceholder）
And    过滤栏可见：级别下拉=「全部」+ 源多选=「全部」+ 关键字=空 + 自动滚动=「开」
And    LogList 渲染最近 200 条历史日志（按 timestamp 倒序）
And    LogList 底部显示工具栏：`10,000 条 | 已加载 200 条`
And    useLogStream 初始化 EventSource 连接 /api/logs/stream
And    EventSource 状态变为 OPEN（readyState=1）
```

### Scenario 2: 新日志 emit → SSE 推送 → 列表自动追加

```
Given  Scenario 1 状态（已展开 + SSE 已连接 + 自动滚动=开）
       + 后端 Axum 接收 HTTP 请求，emit `tracing::info!(target: "axum", "GET /api/v1/assets")`
When   tracing Layer 拦截到新日志事件
Then   1. 新 LogEntry 写入 ring buffer（push 末尾）
       2. SSE 端点通过 broadcast channel 推送 `data: <json>\n\n` 事件
       3. 客户端 EventSource.onmessage 接收（延迟 < 200ms）
       4. logFilterStore + LogList 状态追加新行
       5. react-virtuoso 自动滚动到底部（新行可见）
       6. 工具栏计数：`10,000 条 | 已加载 201 条`
```

### Scenario 3: 用户向上滚动到顶部 → 自动滚动暂停

```
Given  Scenario 2 状态（已加载 ≥ 100 条日志 + 自动滚动=开）
       + 列表显示最新 50 条（用户已向上滚动到顶部）
When   后端 emit 新日志
Then   1. 新 LogEntry 仍写入 ring buffer
       2. SSE 推送至客户端
       3. LogList 不自动滚动（保持顶部位置）
       4. 顶部出现「⏸ 暂停」按钮（替代「🔄 自动滚动 ✓」）
       5. 点击「⏸ 暂停」→ 自动滚动恢复 + 跳到底部
```

### Scenario 4: 用户选择 level=ERROR + source=Scanner 过滤 → 列表只显示匹配项

```
Given  Scenario 1 状态（默认 Tab + 200 条历史日志，含 10 条 ERROR + 30 条 Scanner）
When   用户在级别下拉选择「ERROR」
And    用户在源多选选择「Scanner」
And    用户在关键字输入框输入「fail」（200ms debounce 后）
Then   1. logFilterStore 更新：level='ERROR', source=['Scanner'], text='fail'
       2. LogList 重新计算 filtered 数组（前端 in-memory filter）
       3. 仅显示同时满足：level=ERROR AND source=Scanner AND message 包含 'fail' 的行
       4. 工具栏计数：`10,000 条 | 过滤后 N`（N < 10）
       5. StatusBar「🔴 N 个问题」联动更新
       6. 列表仍订阅 SSE，新日志按当前过滤器追加
```

### Scenario 5: 用户点击清空 → DELETE /api/logs → 视图清空

```
Given  Scenario 1 状态（已加载 200 条历史日志）
       + 工具栏「🗑 清空日志」按钮可见
When   用户点击「🗑 清空日志」按钮
Then   1. 弹出确认对话框：「确认清空所有日志？此操作不可撤销。」
When   用户点击「确认清空」
Then   1. 前端调用 `DELETE /api/logs`
       2. 后端清空 ring buffer（保留 buffer 容量，重置 offset=0）
       3. 后端返回 `{ cleared: 200 }`
       4. 前端 LogList 清空（列表区显示「暂无日志记录」占位）
       5. 工具栏计数：`10,000 条 | 已加载 0 条`
       6. SSE 推送继续，新日志正常追加
```

### Scenario 6: SSE 断线 → 顶部横幅显示重连状态 + EventSource 自动重连

```
Given  Scenario 2 状态（SSE 已连接 + 已加载 ≥ 100 条）
When   服务端 Axum 进程主动断开 SSE 连接（模拟 server shutdown 或网络中断）
Then   1. 客户端 EventSource.onerror 触发
       2. 列表顶部出现红色横幅：`⚠️ SSE 连接断开，正在重连 (attempt 1/3) ...`
       3. 横幅「✕ 隐藏」按钮可见
       4. 历史日志保留显示（新日志停止流入）
       5. 工具栏计数：`10,000 条 | 离线`
       6. StatusBar 「🔴 离线」联动更新
When   3 秒后 EventSource 自动重连
Then   1. 横幅变为绿色：`✓ SSE 已重新连接（错过 N 条日志，点击刷新加载）`
       2. 2 秒后自动消失
       3. StatusBar 恢复「🟢 已连接」
And    EventSource 继续推送新日志（断线期间的日志需通过手动「点击刷新」加载）
```

---

## 4. Invariants

### I1: ring buffer 容量边界与 FIFO 淘汰

```
条件:
  - 容量 ∈ [1000, 100000]（默认 10000，由 Rust 启动时 LOG_BUFFER_SIZE 环境变量配置）
  - 溢出时 FIFO 淘汰（最旧条目先移除）
  - thread-safe（Arc<Mutex<VecDeque<LogEntry>>> 或 lock-free ring buffer）

验证:
  单元测试: push 10,001 条 → ring_buffer.len() === 10,000 + 最旧条目的 id 不在 buffer 中
  单元测试: capacity = 0 → 启动失败（启动期 panic + 日志告警）
  单元测试: 容量边界 1000 / 10000 / 100000 三档分别验证
```

### I2: SSE 推送端到端延迟 < 200ms

```
条件:
  - tracing emit → SSE 推送到客户端 EventSource.onmessage
  - 测量在本地无网络抖动环境（localhost）

验证:
  性能测试: 1000 次 emit → onmessage 回调，记录每次延迟
  断言: p99 < 200ms, p50 < 50ms
  工具: criterion + tokio-test
```

### I3: 虚拟滚动 10,000 条渲染帧率 ≥ 55 FPS

```
条件:
  - react-virtuoso Virtuoso 组件
  - 注入 10,000 条 mock 日志到 LogList
  - 测量 60 秒内的平均帧率

验证:
  性能测试: Chrome DevTools Performance profile
  断言: 平均 FPS ≥ 55（偶发掉帧 < 5% 可接受）
  工具: vitest + @testing-library + jsdom（DOM 模式）+ 真实 PerformanceObserver
```

### I4: LogEntry 数据完整性

```
条件:
  - LogEntry 字段: id, timestamp (RFC 3339 nano), level, source, message
  - message 字段非空且 ≤ 8KB
  - timestamp 严格递增（同一进程内）
  - level ∈ {TRACE, DEBUG, INFO, WARN, ERROR}

验证:
  单元测试: emit `tracing::info!("")` → 后端拒绝（message 为空）
  单元测试: emit 9KB message → 截断至 8KB + 标记 truncated=true
  单元测试: 解析 1000 条 LogEntry → id 唯一，timestamp 严格递增
  契约测试: GET /api/logs/stream 返回 JSON schema 匹配 LogEntry 类型
```

### I5: panelStore 只读不写契约

```
条件:
  - LogsView 仅订阅 panelStore.activeBottomPanelTab
  - 不得调用 setActiveBottomPanelTab（5 Tab 切换由 BottomPanelTabBar 统一管理）
  - 不得修改 panelStore 的任何字段

验证:
  代码审查: grep -r "setActiveBottomPanelTab" src/components/bottom-panel/logs/ → 0 命中
  单元测试: mock panelStore → LogsView 渲染后 panelStore 字段未变
```

---

## 5. E2E Scenarios

### E1: 启动应用 → 展开 BottomPanel → 看到日志 Tab 自动激活

```
前置: 全新安装的 AIGC Media Hub v3.x
1. 启动应用（Tauri 命令: `cargo tauri dev`）
2. 等待 Tauri 窗口打开 + WelcomePanel 可见
3. 点击 StatusBar 底部「∧ 展开面板」按钮
4. ✅ BottomPanel 从底部滑入（200ms 动画，高度 200px）
5. ✅ BottomPanel 顶部 Tab 栏显示 5 个 Tab（日志/终端/输出/问题/队列）
6. ✅ 日志 Tab 高亮下划线（默认 Tab）
7. ✅ LogsView 渲染完成（非占位组件）
8. ✅ 过滤栏可见：级别=「全部」/ 源=「全部」/ 关键字=空 / 自动滚动=「✓」
9. ✅ 列表显示历史日志（≥ 5 条：Axum 启动 / DB 迁移 / Workbench 启动等）
10. ✅ 工具栏计数：`10,000 条 | 已加载 N 条`（N ≥ 5）
11. ✅ StatusBar「🟢 已连接」
```

### E2: 触发扫描器（02-asset-management）→ 日志 Tab 实时显示 scanner 日志

```
前置: E1 状态 + 已添加本地存储挂载点（如 /mnt/local/Wallpapers）
1. 打开资产管理 Tab（ActivityBar 第 1 个图标）
2. 点击「扫描」按钮 → 触发 POST /api/v1/storage/{id}/scan
3. ✅ 扫描进度通过 SSE 推送（来自 02-asset-management 的 scan:progress 事件）
4. 切到底部「日志」Tab
5. ✅ 日志列表实时显示 scanner 源日志（每扫描一个文件一行）
6. ✅ 日志级别 = INFO，源 = Scanner
7. ✅ 工具栏计数实时增长（从 N → N+文件数）
8. ✅ 滚动到底部，看到「扫描完成: /mnt/local/Wallpapers → 1,247 个文件」日志
9. ✅ 列表未卡顿（虚拟滚动生效，FPS ≥ 55）
```

### E3: 过滤 + 搜索 + 自动滚动交互全流程

```
前置: E2 状态（已加载 1,000+ 条日志，含 50 条 ERROR）
1. 点击级别下拉 → 选择「ERROR」
2. ✅ 列表立即过滤，仅显示 ERROR 级别（50 条）
3. ✅ 工具栏计数：`10,000 条 | 过滤后 50`
4. 点击源多选 → 选择「Scanner」
5. ✅ 列表进一步过滤，仅显示 ERROR + Scanner（5-10 条）
6. ✅ StatusBar「🔴 N 个问题」联动（N=过滤后条数）
7. 在关键字输入框输入「fail」+ 200ms 防抖
8. ✅ 列表进一步过滤（仅显示包含 "fail" 的行）
9. 单击一条日志行 → 选中高亮（背景 accent/20）
10. ✅ 工具栏「📋 复制选中 (1)」启用
11. 双击日志行 → 复制到剪贴板
12. ✅ Toast 显示「已复制到剪贴板」
13. 点击「🔄 自动滚动 ✓」→ 关闭
14. ✅ 图标变为「⏸ 暂停」
15. 触发新日志（任意操作）→ 新日志追加但列表不滚动
16. 点击「⏸ 暂停」→ 恢复自动滚动 + 跳到底部
```

### E4: 导出日志 JSON → 重新解析回结构化数据

```
前置: E1 状态（已加载 1,000+ 条日志）
1. 点击「⬇ 导出 JSON ▼」按钮
2. ✅ 浏览器下载 `logs-2026-07-09T12-34-56.json` 文件
3. 打开下载文件 → ✅ JSON 数组格式，每条符合 LogEntry schema
4. 重新执行 `JSON.parse(fileContent)` → 无错误
5. 断言: 数组长度 ≥ 1,000
6. 断言: 每条 LogEntry 包含 id, timestamp, level, source, message 5 字段
7. 点击「⬇ 导出 Text」按钮
8. ✅ 浏览器下载 `logs-2026-07-09T12-34-56.log` 文件
9. 打开下载文件 → ✅ 每行格式：`[HH:MM:SS] [LEVEL] [SOURCE] message`
10. ✅ 文本格式可被 `tail -f` 命令实时查看
```

### E5（可选 - 健壮性）: 重启应用 → 日志清空（验证 Out of Scope §1 不持久化）

```
前置: E1 状态（已加载 200 条日志）
1. 关闭应用（关闭窗口）
2. 重新启动应用
3. ✅ 展开 BottomPanel → 日志 Tab
4. ✅ 列表显示「暂无日志记录」占位（验证重启后 ring buffer 清空）
5. ✅ 工具栏计数：`10,000 条 | 已加载 0 条`
6. ✅ 触发任意操作 → 新日志正常流入
```

> E5 仅作为 Out of Scope §1 的负面验证，确认「不持久化」契约未被破坏。

---

## 6. Acceptance Criteria

### 6.1 功能验收

| # | 验收点 | 阈值 | 关联 BDD/Inv |
|---|--------|------|-------------|
| AC-1 | BottomPanel 展开时 LogsView 自动渲染 | 切换 Tab < 100ms | S1, E1 |
| AC-2 | 级别下拉过滤生效 | 切换后 16ms 内重新渲染 | S4, I3 |
| AC-3 | 源多选过滤生效 | 切换后 16ms 内重新渲染 | S4, I3 |
| AC-4 | 关键字输入过滤生效 | 200ms debounce + 16ms 渲染 | S4, I3 |
| AC-5 | 自动滚动跟踪新日志 | 新日志到达 < 200ms 内滚动 | S2, I2 |
| AC-6 | 用户滚顶后停止自动滚动 | 监听 scroll event + 状态切换 | S3 |
| AC-7 | 清空按钮触发 DELETE /api/logs | 200 OK + 列表清空 | S5 |
| AC-8 | 选中复制生效 | 复制文本 = 完整 LogEntry JSON | S5, E3 |
| AC-9 | 导出 JSON 文件可解析 | `JSON.parse()` 无错 + 字段完整 | E4, I4 |
| AC-10 | 导出 Text 文件可被 tail -f 查看 | 每行格式正确 | E4 |
| AC-11 | SSE 断线自动重连（3s 内） | EventSource 原生 + 横幅显示 | S6, I2 |
| AC-12 | 重连后新日志继续推送 | EventSource.onmessage 触发 | S6 |

### 6.2 非功能验收

| # | 验收点 | 阈值 | 关联 Inv |
|---|--------|------|---------|
| AC-13 | ring buffer 容量边界 | 10,000（默认），FIFO 淘汰 | I1 |
| AC-14 | SSE 推送端到端延迟 | p99 < 200ms, p50 < 50ms | I2 |
| AC-15 | 虚拟滚动 10K 条帧率 | FPS ≥ 55 | I3 |
| AC-16 | LogEntry 数据完整性 | 字段非空 + 长度合法 | I4 |
| AC-17 | panelStore 只读 | grep 验证无 setActiveBottomPanelTab 调用 | I5 |

### 6.3 代码质量

| # | 验收点 | 阈值 |
|---|--------|------|
| AC-18 | 单元测试覆盖率 | ≥ 80%（LogsView + useLogStream + logFilterStore） |
| AC-19 | Lint 零警告 | `pnpm lint` + `cargo clippy -- -D warnings` |
| AC-20 | TypeScript 零错误 | `tsc --noEmit` |
| AC-21 | 契约测试通过 | 5 Tab `TabDataSource<T>` 抽象 contract 全部通过（11 协调 change 落定后） |

### 6.4 一致性验收

| # | 验收点 | 阈值 |
|---|--------|------|
| AC-22 | 5 Tab 数据源注册顺序 | Logs → Problems → Output → Queue → Terminal（11 协调 change 推荐） |
| AC-23 | 级别颜色与 07 诊断模块同色系 | INFO=green-400 / DEBUG=muted / WARN=yellow-400 / ERROR=red-400 |
| AC-24 | SSE 端点与 09-model-management 命名一致 | `/api/logs/stream` (text/event-stream) |
| AC-25 | 过滤栏 UI 与 10-app-shell 容器风格一致 | shadcn/ui + Tailwind 4 |

---

## 7. 文档增量引用（DELTA ONLY 声明）

> 本 spec.md **不复制**以下已有文档内容，仅声明引用关系。

| 引用主题 | 上游文档 | 复用方式 |
|---------|---------|---------|
| 容器级线框 + 5 Tab 布局 + 拖拽分隔线 + 折叠动画 | [10-app-shell/prototypes/bottom-panel.md](../../../10-app-shell/prototypes/bottom-panel.md) | 直接沿用，本 prototypes/ 仅补 logs Tab 内细节 |
| panelStore.activeBottomPanelTab 只读消费 | [10-app-shell/contracts/api-contracts.md §3](../../../10-app-shell/contracts/api-contracts.md#3-panelstore-api) | 类型契约复用 |
| SSE broadcast/EventSource 模式 | [modules/05-shared-module.md §5.1](../../../../modules/05-shared-module.md) | Rust 端 `tokio::sync::broadcast` + 前端 EventSource（ADR-007） |
| Ring buffer FIFO + read-only 副本 | [archive/done/07-diagnostic-feedback/contracts/domain-models.md §B](../../../../archive/done/07-diagnostic-feedback/contracts/domain-models.md) | 复用设计模式，独立实现 LogEntry |
| sse-bridge.ts CustomEvent 模式 | [specs/changes/09-model-management/contracts/event-contracts.md §4](../../../09-model-management/contracts/event-contracts.md) | 复用 EventSource → CustomEvent 桥接 |
| tracing 依赖声明 | [scaffold-roadmap.md L28-L32](../../../../scaffold-roadmap.md) | 已声明 `tracing = "0.1"` + `tracing-subscriber` |
| 5 Tab 共享抽象 | [11-bottom-panel-shared/.state-card.md §3](../.state-card.md) | `TabDataSource<T>` 抽象由 contract-writer 落定 |

---

## 8. 移交清单（给 contract-writer）

| # | 移交项 | 说明 |
|---|--------|------|
| 1 | `LogEntry` 数据契约 | 字段：id (u64), timestamp (RFC 3339 nano), level (enum), source (string), message (string, ≤ 8KB), fields (Map) |
| 2 | `LogLevel` 枚举 | TRACE / DEBUG / INFO / WARN / ERROR |
| 3 | `LogSource` 枚举 | Axum / Scanner / DB / Asset / Plugin / AIGC / HTTP / Diagnostic / SSE / Workbench |
| 4 | 4 个 HTTP 端点契约 | `GET /api/logs?level=&source=&from=&to=&limit=200`, `GET /api/logs/stream` (SSE), `DELETE /api/logs`, `GET /api/logs/export?format=json\|text` |
| 5 | SSE 事件格式 | `event: log\ndata: {json}\n\n` (与 09 SSE 模式一致) |
| 6 | `TabDataSource<T>` 抽象 | 11 协调 change 的 contract-writer 落定；本 change 提交 `LogsDataSource` 实现 |
| 7 | `logFilterStore` Zustand state | level / source[] / text 三个字段 + 派生 filtered 数组 |
| 8 | `useLogStream` hook API | 返回 `{ entries, status, clear }` + 内部 EventSource 管理 |
| 9 | Rust Layer trait 实现 | `impl<S: Subscriber + for<'lookup> LookupSpan<'lookup>> Layer<S> for LogsLayer` |
| 10 | Ring buffer 数据结构 | `Arc<Mutex<VecDeque<LogEntry>>>`（线程安全 + FIFO） |

---

## 9. 阶段检查清单

- [x] BDD Scenarios ≥ 3（实际 6 个，覆盖展开/推送/滚动/过滤/清空/重连）
- [x] Invariants ≥ 2（实际 5 个，覆盖容量/延迟/性能/数据完整性/只读契约）
- [x] E2E Scenarios ≥ 3（实际 4 + 1 可选，覆盖启动/触发/交互/导出/重启）
- [x] Acceptance Criteria 多维度（功能 + 非功能 + 代码质量 + 一致性 = 25 项）
- [x] Out of Scope 明确列出 15 项（含 N/A 预声明）
- [x] DELTA ONLY（仅增量，背景引用 docs/ 路径）
- [x] 涉及 UI 时 prototypes/ 已产出（4 文件 + 1 README）
- [x] 复用上游文档（panelStore/SSE/ring buffer/5 Tab 抽象）
- [x] 移交清单完整（10 项给 contract-writer）
