# Events: 19-source-health-monitor

> **Change**: 19-source-health-monitor | **阶段**: contract (Phase 4)
> **日期**: 2026-07-11
> **核心决策**: 🛑 **不新增 CustomEvent / SSE 事件** — 本 change 是**消费方 + 派生计算**，复用 12-bottom-panel-logs 的 `logs:log` CustomEvent + 12 SSE 实时流
> **关联**: [domain-models.md](domain-models.md) · [api-contracts.md](api-contracts.md) · [validation-rules.md](validation-rules.md) · [spec.md §6.2](../spec.md#62-usesourcehealth-hook新增) · [proposal.md §5.5](../proposal.md) · [12-bottom-panel-logs/contracts/events.md](../../12-bottom-panel-logs/contracts/events.md) (复用源)

---

## 0. 事件决策总览

| 决策项 | 选择 | 理由 |
|--------|------|------|
| 新增 CustomEvent？ | ❌ **不新增** | 状态机简单（10 source × 三态），周期 timer 5s 粒度足够 |
| 新增 SSE 事件？ | ❌ **不新增** | 启动联通 1 次性 GET，运行时状态变化无需推流 |
| 复用 `logs:log`？ | ✅ **是** | 每次新日志条目触发 `lastSeenBySource` 更新（spec §6.2）|
| 复用 `sse:status`？ | ✅ **是** | 12 logs SSE 状态变化 → 暂停/恢复 19 timer（spec R5 缓解）|
| 复用 `emit_diagnostic_issue`？ | ✅ **是** | 18 既有公共 API，写入沉寂日志（spec §6.2）|

> 🛑 **核心原则**：19 变化全部通过**派生计算 + 消费现有事件**实现，**零事件新增**。

---

## 1. 消费现有事件清单

### 1.1 `logs:log` CustomEvent（12-bottom-panel-logs）

| 项 | 值 |
|----|----|
| **事件源** | 12-bottom-panel-logs（`src/components/bottom-panel/logs/useLogStream.ts`） |
| **触发时机** | 每次 SSE 推送新日志条目 |
| **消费方** | 19 `useSourceHealth` hook |
| **消费逻辑** | 更新 `lastSeenBySource: Map<LogSource, number>` 对应 source 的 `lastSeenMs` |

**事件数据结构**（来自 12 contract）：

```typescript
// src/components/bottom-panel/logs/types.ts (已有)
export interface LogEntry {
  id: string;
  timestamp: string;     // ISO 8601
  level: LogLevel;
  source: LogSource;     // 10 source 之一
  message: string;
  context?: Record<string, unknown>;
}

// CustomEvent 包装（12 useLogStream 内部）
const event = new CustomEvent<LogEntry>('logs:log', { detail: entry });
window.dispatchEvent(event);
```

**19 消费实现契约**（`useSourceHealth` hook）：

```typescript
// src/hooks/useSourceHealth.ts (新增)
useEffect(() => {
  const handler = (e: Event) => {
    const entry = (e as CustomEvent<LogEntry>).detail;
    if (!entry?.source) return;  // 防御：source 必填

    setLastSeenBySource((prev) => {
      const next = new Map(prev);
      next.set(entry.source, Date.now());
      return next;
    });
  };

  window.addEventListener('logs:log', handler);
  return () => window.removeEventListener('logs:log', handler);
}, []);
```

**消费不变量**：

```
INV-EV-01: logs:log 事件触发时, lastSeenBySource 必更新
INV-EV-02: source 字段缺失/非法 → 忽略该事件（不污染状态）
INV-EV-03: 同一 source 连续 N 次 logs:log → 仅更新 lastSeenMs（不触发 emit）
```

### 1.2 `sse:status` CustomEvent（12-bottom-panel-logs）

| 项 | 值 |
|----|----|
| **事件源** | 12-bottom-panel-logs（`useLogStream` 内部 SSE 连接状态） |
| **状态值** | `'connected' \| 'connecting' \| 'disconnected'` |
| **消费方** | 19 `useSourceHealth` hook |
| **消费逻辑** | `disconnected` → 暂停 timer（避免基于过期 lastSeen 误判）|

**事件数据结构**（12 contract 约定）：

```typescript
const statusEvent = new CustomEvent<{ status: 'connected' | 'connecting' | 'disconnected' }>(
  'sse:status',
  { detail: { status: sseStatus } },
);
window.dispatchEvent(statusEvent);
```

**19 消费实现契约**：

```typescript
// src/hooks/useSourceHealth.ts
const [sseConnected, setSseConnected] = useState(true);

useEffect(() => {
  const handler = (e: Event) => {
    const { status } = (e as CustomEvent<{ status: string }>).detail;
    setSseConnected(status === 'connected' || status === 'connecting');
  };
  window.addEventListener('sse:status', handler);
  return () => window.removeEventListener('sse:status', handler);
}, []);

// timer 仅在 sseConnected 时运行
useEffect(() => {
  if (!sseConnected) return;
  const id = setInterval(scanHealth, checkIntervalMs);
  return () => clearInterval(id);
}, [sseConnected, checkIntervalMs]);
```

### 1.3 `emit_diagnostic_issue` 公共 API（18-diagnostic-issues-api）

| 项 | 值 |
|----|----|
| **API 源** | 18-diagnostic-issues-api（Rust 函数 + TS 包装）|
| **触发时机** | 19 useSourceHealth 检测到 source 进入 idle 状态（cooldown 内仅 1 次）|
| **调用方** | 19 useSourceHealth → 18 services::diagnostic::emit_diagnostic_issue() |
| **写入** | INSERT INTO diagnostic_issues (level='warning', source='manual', ...) |

**调用契约**（19 → 18）：

```typescript
// src/api/diagnostic.ts (既有) 或 src/shared/api-client.ts (新增 diagnosticsApi 集中化)
import { emitDiagnosticIssue } from '@/api/diagnostic';  // 18 已实现

// 19 useSourceHealth 内部
async function emitIdleIssue(source: LogSource, idleDurationMs: number) {
  await emitDiagnosticIssue({
    level: 'warning',
    source: 'manual',  // V1 沿用 18 既有 enum（V2 可加 'source-health'）
    description: `${source.toUpperCase()} 已沉寂 ${Math.round(idleDurationMs / 1000)}s`,
    context: {
      source,
      lastSeenMs: lastSeenBySource.get(source),
      thresholdMs: sourceHealthThresholdMs,
      firstSeenIdleAtMs: firstSeenIdleAtMsBySource.get(source),
    },
  });
}
```

**幂等契约**（spec Invariant 3）：

```
INV-EV-04: 同一 source 在 cooldownMs 窗口内仅调用 emit 1 次
INV-EV-05: firstSeenIdleAtMs 锁定后, 后续 idle 周期不重新 emit
INV-EV-06: source 恢复 healthy → idle（新事件）→ 重置 firstSeenIdleAtMs, 下次 emit
INV-EV-07: emit 失败（DB 错误）→ console.warn + 静默吞掉, 不阻断主流程
```

---

## 2. 不新增事件的详细理由

### 2.1 候选事件清单（全部拒绝）

| 候选事件 | 设计意图 | 拒绝理由 |
|---------|---------|---------|
| `source:health:changed` | source 状态变化时推送 | ❌ 周期 timer 5s 扫描已足够（spec §6.2 决策）|
| `source:idle:entered` | 某 source 进入 idle 时推送 | ❌ emit_diagnostic_issue + SourceHealthBanner 已有反馈通道 |
| `source:idle:exited` | 某 source 恢复 healthy 时推送 | ❌ logs:log 触发 lastSeen 更新已能反向推导 |
| `connectivity:refreshed` | 联通检测完成时推送 | ❌ 启动 1 次性 GET，HTTP 200 即"完成" |
| `config:threshold:changed` | 阈值变更时推送 | ❌ Zustand 单 store 订阅，< 100ms 自动传播 |
| `sse:reconnect` | SSE 重连时推送 | ✅ **复用** 12 既有事件（无需新增）|

### 2.2 量化分析（为什么不新增）

```
10 source × 3 状态 = 30 个可能事件
5s 扫描周期 = 12 次/分钟
10 source × 5% 状态变化率 = 6 次/分钟（典型负载）

新增 SSE 事件成本:
  - 后端 service 加 emit 逻辑 × 10 source = 10 文件改动
  - 前端 useSourceHealth 订阅 6 次/分钟
  - 调试难度增加（事件时序 vs React 渲染）
  - 与 12 logs SSE 频道耦合

周期 timer 收益:
  - 5s 粒度（200ms 误差可接受）
  - 零后端改动
  - 状态机简单，5s 扫描 10 项 = 0.5ms CPU
  - 已有 timer 清理（unmount / sse disconnected）
```

**结论**：5s 周期 timer 已是**最优解**，新增事件是**过度工程**。

### 2.3 何时应该重新评估（V2 触发条件）

```
IF 10 source 扩展到 50+ source
  OR 5s 扫描粒度不够（如要求 < 1s 实时性）
  OR source 状态变化成为高 QPS 事件
THEN 重新评估"新增 source:health SSE 事件"
```

---

## 3. 替代方案（不采用，备查）

| 方案 | 设计 | 评估 | 决策 |
|------|------|------|------|
| **A. 全部新增** | 6 个 CustomEvent + 1 个 SSE 事件 | ❌ 过度工程，量级不匹配 | 不采用 |
| **B. 仅 1 个 source:health SSE** | 后端推状态变化 | ❌ 跨模块耦合，后端要监听所有 service | 不采用 |
| **C. 仅 logs:log 复用**（已采用）| 12 CustomEvent + 18 emit | ✅ 最小依赖，零后端改动 | ✅ **采用** |
| **D. WebSocket 全双工** | 替代 SSE | ❌ 项目已用 SSE 栈（12 logs），新增 WS 增加基础设施 | 不采用 |
| **E. MessageChannel (worker)** | 跨线程通信 | ❌ 浏览器原生但 Tauri WebView 支持度不一致 | 不采用 |
| **F. SharedWorker** | 跨 Tab 共享状态 | ❌ 19 状态天然按 Tab 独立（每 BottomPanel 自己的 source 集合）| 不采用 |

---

## 4. 事件清单总览

### 4.1 消费方（19 监听）

| 事件 | 类型 | 频率 | 处理 |
|------|------|------|------|
| `logs:log` | CustomEvent<LogEntry> | 高频（SSE 推送）| 更新 lastSeenBySource |
| `sse:status` | CustomEvent<{status}> | 低频（连接状态变化）| 暂停/恢复 timer |

### 4.2 调用方（19 触发）

| API/事件 | 类型 | 频率 | 处理 |
|---------|------|------|------|
| `emit_diagnostic_issue()` | 18 公共函数 | 低频（cooldown 限流）| 写 diagnostic_issues 表 |

### 4.3 不发送

| 事件 | 不发送理由 |
|------|-----------|
| `source:health:*` | 周期 timer 派生，5s 粒度足够 |
| `connectivity:*` | 启动 1 次性 HTTP GET |
| `config:health:*` | Zustand store 单源，无需事件 |

---

## 5. 事件时序图

### 5.1 启动期

```
[t=0s]   应用启动
[t=0.5s] BottomPanel 渲染, LogFilterBar 10 source 显示 ⚫ 灰（idle 初态）
[t=1s]   useSourceHealth 调用 getConnectivity()
[t=1.2s] 收到响应, healthMap 更新 (9 healthy + 1 unhealthy)
[t=1.2s] LogFilterBar 圆点切换 (9 绿 + 1 红)
[t=1.2s] SourceHealthBanner 显示「DB 启动失败: connection refused」

(此后 logs:log 持续触发, 19 持续更新 lastSeenBySource)
```

### 5.2 沉寂检测

```
[t=30s]  timer 扫描, 检测 AXUM lastSeen=5s 前 (超过 30s 阈值)
[t=30s]  AXUM 状态 healthy → idle
[t=30s]  调用 emit_diagnostic_issue(level=warning, source='manual',
          description='AXUM 已沉寂 30s', ...)
[t=30s]  SourceHealthBanner 显示「AXUM 已沉寂 30s」
[t=30s]  firstSeenIdleAtMs = now (锁定)

[t=35s]  timer 扫描, AXUM 仍 idle (35s 沉寂)
[t=35s]  cooldown 窗口内 (60s) → 不 emit
[t=35s]  SourceHealthBanner 仍显示（去重）

[t=95s]  timer 扫描, AXUM 仍 idle
[t=95s]  cooldown 已过 (95-30=65s > 60s) → 但仍 idle 状态 → 不 emit
         (emit 条件 = 状态变化 healthy→idle, 持续 idle 不重新 emit)

[t=100s] AXUM 收到新日志 → lastSeen 重置
[t=100s] AXUM 状态 idle → healthy
[t=100s] firstSeenIdleAtMs 清空, 下次 healthy→idle 重新 emit
```

### 5.3 SSE 断开/重连

```
[t=200s] SSE 断开
[t=200s] useLogStream 触发 sse:status {status: 'disconnected'}
[t=200s] useSourceHealth 暂停 timer
[t=200s] lastSeenBySource 保留（不重置，避免误判）

[t=210s] SSE 重连
[t=210s] sse:status {status: 'connected'}
[t=210s] useSourceHealth 恢复 timer
[t=210s] 新 logs:log 持续触发 → lastSeen 更新
```

---

## 6. 事件契约 × 错误码

| 事件 | 失败场景 | 错误码 | 客户端降级 |
|------|---------|--------|-----------|
| `logs:log` | source 字段缺失 | — | console.warn + 忽略该事件 |
| `logs:log` | detail 不是 LogEntry | — | console.warn + 忽略 |
| `sse:status` | status 字段非法 | — | console.warn + 视为 disconnected（保守）|
| `emit_diagnostic_issue` | DB 错误 | SH-EMIT-001 | console.warn + 静默吞掉 |
| `emit_diagnostic_issue` | 网络错误 | SH-EMIT-001 | 同上 |

---

## 7. 事件契约测试策略

| 测试 | 验证内容 | 责任方 |
|------|---------|--------|
| `useSourceHealth.test.ts::handles_logs_log_event` | 触发 `logs:log` → lastSeenBySource 更新 | implementer (19) |
| `useSourceHealth.test.ts::ignores_invalid_log_source` | 非法 source → 不污染状态 | implementer (19) |
| `useSourceHealth.test.ts::pauses_timer_on_sse_disconnect` | sse:status disconnected → timer 暂停 | implementer (19) |
| `useSourceHealth.test.ts::resumes_timer_on_sse_reconnect` | sse:status connected → timer 恢复 | implementer (19) |
| `useSourceHealth.test.ts::emits_idle_diagnostic_idempotent` | 60s 内连续 idle → 仅 emit 1 次 | implementer (19) |
| `useSourceHealth.test.ts::emits_after_recovery` | healthy→idle→healthy→idle → emit 2 次 | implementer (19) |

详见 [contract-tests/](../contract-tests/)。

---

## 8. 去重声明

经 grep 模式验证（**未读 SQLite `docs/.docmap/docmap.db`**）：

| 事件 / API | 查询结果 |
|------------|----------|
| `logs:log` CustomEvent | ✅ 12-bottom-panel-logs 既有，19 复用 |
| `sse:status` CustomEvent | ✅ 12-bottom-panel-logs 既有，19 复用 |
| `emit_diagnostic_issue` 函数 | ✅ 18-diagnostic-issues-api 既有公共 API，19 调用 |
| `source:health:*` | ❌ 19 不新增（已评估） |
| `connectivity:*` | ❌ 19 不新增（已评估） |
| `config:health:*` | ❌ 19 不新增（Zustand 替代） |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-11 | 初稿：决策"零事件新增" + 消费 `logs:log` / `sse:status` CustomEvent + 调用 `emit_diagnostic_issue` + 6 候选事件拒绝理由 + 量化分析（5s timer 已是优解）+ V2 触发条件 + 事件时序图 3 段 + 错误码 + 测试策略 |
