# Event Contracts: 12-bottom-panel-logs

> **Change**: 12-bottom-panel-logs | **阶段**: contract | **日期**: 2026-07-09
> **能力 ID**: `log-viewer`（BottomPanel「日志」Tab 完整实现）
> **传输层**: SSE (`GET /api/logs/stream`) → sse-bridge.ts → CustomEvent dispatch
> **关联**: [domain-models.md](domain-models.md) · [api-contracts.md §1.2](api-contracts.md#12-get-apilogsstream--sse-实时流) · [validation-rules.md](validation-rules.md)

---

## 0. 范围声明

> **DELTA ONLY** — 本 change 声明的 SSE 事件是 Logs 端专有事件，**复用** 09-model-management 已有的 SSE 桥接协议（参见 [09-model-management/contracts/event-contracts.md §4 SSE 桥接协议](../../../09-model-management/contracts/event-contracts.md)）。

**事件体系**:

| # | 事件名 (SSE event) | 触发场景 | 类型 | 触发者 |
|---|--------------------|----------|------|--------|
| 1 | `log` | 新日志条目写入 ring buffer | 数据 | `LogsLayer` (Rust) |
| 2 | `clear` | ring buffer 被清空 | 控制 | `DELETE /api/logs` handler (Rust) |
| 3 | `error` | SSE 错误（broadcast 溢出 / 内部异常） | 控制 | SSE handler (Rust) |
| 4 | `:heartbeat` (注释行) | 30s 心跳保活 | 控制 | SSE handler (Rust) |

**命名空间**: `log:*` 业务事件 + 框架层 `module:*` / `workbench:*`（不冲突，10-app-shell 约定）

---

## 1. 事件流全景

```
═══════════════════════════════════════════════════════════════════
                    Rust Backend
═══════════════════════════════════════════════════════════════════

  tracing::info!/warn!/error!/debug!
       │
       │ 拦截 (LogsLayer::on_event)
       ▼
  ┌─────────────────────────────────────┐
  │  LogsLayer                          │
  │  ├─ 构造 LogEntry                   │
  │  ├─ push 到 LogsBufferState         │
  │  └─ broadcaster.send(entry)         │
  └────────────────┬────────────────────┘
                   │
                   │ tokio::sync::broadcast (LOG_BROADCAST_CAPACITY=1024)
                   ▼
  ┌─────────────────────────────────────┐
  │  Axum SSE Handler                   │
  │  GET /api/logs/stream               │
  │  ├─ Subscribe to broadcaster        │
  │  ├─ Map LogEntry → SSE "log" event  │
  │  └─ Emit ":heartbeat" 每 30s        │
  └────────────────┬────────────────────┘
                   │
                   │ text/event-stream
                   ▼
═══════════════════════════════════════════════════════════════════
                    Frontend (sse-bridge.ts)
═══════════════════════════════════════════════════════════════════

  EventSource.onmessage
       │
       │ bridge.dispatch('log', entry)
       ▼
  ┌─────────────────────────────────────┐
  │  sse-bridge                         │
  │  └─ dispatch CustomEvent            │
  └────────────────┬────────────────────┘
                   │
                   │ addEventListener('logs:log', handler)
                   ▼
  ┌─────────────────────────────────────┐
  │  useLogStream (React Hook)          │
  │  ├─ setEntries((prev) => [...new])  │
  │  └─ setStatus('open')               │
  └────────────────┬────────────────────┘
                   │
                   ▼
  ┌─────────────────────────────────────┐
  │  LogsView (React Component)         │
  │  └─ react-virtuoso <LogList />      │
  └─────────────────────────────────────┘

═══════════════════════════════════════════════════════════════════
```

---

## 2. 事件详细定义

### 2.1 `log` — 新日志条目

**SSE 源**: `GET /api/logs/stream` → `event: log`

**触发时机**: `LogsLayer::on_event` 拦截 `tracing` 事件 → 写入 ring buffer → 通过 `broadcaster.send()` 推送。

**Payload** (Rust `LogEntry` JSON 序列化):

```json
{
  "id": 42,
  "timestamp": "2026-07-09T10:23:00.123456789Z",
  "level": "info",
  "source": "axum",
  "target": "axum::routing",
  "message": "GET /api/v1/assets 200 (12ms)",
  "fields": {
    "method": "GET",
    "path": "/api/v1/assets",
    "status": 200,
    "latency_ms": 12
  }
}
```

**字段约束**: 参见 [domain-models.md §2.2](domain-models.md#22-类型定义)

| 字段 | 类型 | 必填 | 约束 |
|------|------|:----:|------|
| `id` | `u64` | ✅ | ring buffer 单调递增序号 |
| `timestamp` | `string` (RFC 3339 nano) | ✅ | 严格递增 |
| `level` | `LogLevel` | ✅ | enum |
| `source` | `LogSource` | ✅ | enum（容错回退 Axum） |
| `target` | `string` | ❌ | tracing event target |
| `message` | `string` | ✅ | ≤ 8KB |
| `fields` | `object` | ❌ | tracing event structured fields |

**SSE 帧格式**:

```
event: log
id: 42
data: {"id":42,"timestamp":"2026-07-09T10:23:00.123456789Z","level":"info","source":"axum","target":"axum::routing","message":"GET /api/v1/assets 200 (12ms)","fields":{"method":"GET","path":"/api/v1/assets","status":200,"latency_ms":12}}

```

**注意**:
- `id:` 字段是 SSE 标准「Last-Event-ID」格式，本 change v1 不实现断点续传，但保留 SSE 协议字段
- `data:` 字段必须是**单行 JSON**（不换行）；如果 JSON 内部有换行符（来自 message），sse-bridge 自动转义为 `\n`
- 末尾空行（`\n\n`）是 SSE 帧分隔符

**前端订阅** (通过 sse-bridge):

```typescript
// src/shared/sse-bridge.ts 提供的统一接口
const bridge = getSseBridge();
const unsubscribe = bridge.subscribe<LogEntry>('log', (entry) => {
  // entry: 完整 LogEntry
  // LogsView 通过 useLogStream 调用
});
```

**CustomEvent 格式** (sse-bridge 内部)：

```typescript
window.dispatchEvent(
  new CustomEvent('logs:log', { detail: entry })
);
```

**Subscribers**:

| 订阅者 | 行为 |
|--------|------|
| `LogsView` (via `useLogStream`) | entries 数组前置追加新条目；自动滚动到底部 |
| `StatusBar` | 显示「🟢 已连接」+ 实时计数 |
| 5 Tab 共享（future） | 13/14/15/16 各自可订阅（11 协调 change 派生的「跨 Tab 通知」能力） |

---

### 2.2 `clear` — ring buffer 清空通知

**SSE 源**: `GET /api/logs/stream` → `event: clear`

**触发时机**: `DELETE /api/logs` handler 清空 ring buffer 成功后，通过 `broadcaster.send()` 推送 `LogClearEvent` 给所有订阅者。

**Payload**:

```json
{
  "cleared_at": "2026-07-09T10:25:00.123456789Z",
  "previous_count": 200,
  "trigger": "user"
}
```

**字段说明**:

| 字段 | 类型 | 必填 | 约束 | 说明 |
|------|------|:----:|------|------|
| `cleared_at` | `string` (RFC 3339) | ✅ | server UTC | 清空发生时间 |
| `previous_count` | `u32` | ✅ | ≥ 0 | 清空前 buffer 大小 |
| `trigger` | `string` | ✅ | `"user"` / `"system"` | 触发来源（v1 仅有 `user`） |

**SSE 帧格式**:

```
event: clear
id: 43
data: {"cleared_at":"2026-07-09T10:25:00.123456789Z","previous_count":200,"trigger":"user"}

```

**前端订阅**:

```typescript
bridge.subscribe<LogClearEvent>('clear', (event) => {
  // LogsView 清空 entries 数组 + 显示 Toast「日志已清空」
});
```

**行为契约**:

| # | 规则 | 说明 |
|---|------|------|
| 1 | **本地同步** | 触发 DELETE 的客户端本地立即清空 + 远程 SSE 推送是冗余保证 |
| 2 | **多客户端一致** | 多个客户端订阅时，所有客户端都收到 clear 事件（避免不一致） |
| 3 | **不重发历史** | clear 不携带任何 LogEntry；订阅者根据 `trigger` 决定 UI 行为 |

---

### 2.3 `error` — SSE 错误事件

**SSE 源**: `GET /api/logs/stream` → `event: error`

**触发时机**: 服务端 broadcast channel 溢出（慢消费者） / 内部 panic / 序列化失败。

**Payload**:

```json
{
  "code": "BROADCAST_LAGGED",
  "message": "SSE 慢消费者，丢失 N 条日志",
  "skipped": 42
}
```

**字段说明**:

| 字段 | 类型 | 必填 | 约束 | 说明 |
|------|------|:----:|------|------|
| `code` | `string` | ✅ | 枚举值（见下） | 错误分类 |
| `message` | `string` | ✅ | 人类可读 | 错误描述 |
| `skipped` | `u32?` | ❌ | 仅 `BROADCAST_LAGGED` | 跳过的消息数 |

**错误码枚举**:

| code | 触发条件 | 客户端行为 |
|------|----------|------------|
| `BROADCAST_LAGGED` | broadcast 容量溢出（1024 慢消费者） | 显示「⚠️ SSE 跳过 N 条日志」 + 工具栏显示「离线」+ 提示用户刷新 |
| `INTERNAL_ERROR` | LogsLayer 内部 panic（极少见） | 显示「⚠️ 日志流内部错误」+ 自动重连 |
| `SERIALIZATION_ERROR` | LogEntry 序列化失败（schema 漂移） | console.error + 跳过单条 + 继续 |

**SSE 帧格式**:

```
event: error
id: 44
data: {"code":"BROADCAST_LAGGED","message":"SSE 慢消费者，丢失 42 条日志","skipped":42}

```

**前端订阅**:

```typescript
bridge.subscribe<LogErrorEvent>('error', (event) => {
  // LogsView 显示错误横幅
  // StatusBar 联动「🔴 N 个问题」
});
```

**与 `BROADCAST_LAGGED` 关联的客户端行为**:

```
SSE Error: BROADCAST_LAGGED, skipped: 42
  ↓
  1. 顶部红色横幅: "⚠️ SSE 跳过 42 条日志（点击刷新加载）"
  2. 工具栏计数: "10,000 条 | 离线（错过 42 条）"
  3. StatusBar: "🔴 离线"
  4. 横幅「🔄 刷新」按钮: 触发 logsApi.get(limit: 10000) → 拉取最新历史
  5. 拉取完成后清空 entries 并填充新拉取的数据
```

---

### 2.4 `:heartbeat` — 心跳保活

**SSE 源**: `GET /api/logs/stream` → SSE 注释行（无 `event:` 字段）

**触发时机**: SSE handler 每 30s 发送一次（与 09-model-management 一致）。

**SSE 帧格式**:

```
:heartbeat

```

**注意**:
- 以 `:` 开头是 SSE 注释规范，客户端 EventSource **不会触发 onmessage**（注释被忽略）
- 服务端用于：1) 保持 TCP 连接活跃（避免被中间设备超时断开）；2) 客户端可通过 readyState 判断连接活性
- 客户端**不订阅**，仅用于底层保活

**配置** (`SSE_HEARTBEAT_INTERVAL`):

```rust
// src-tauri/src/services/logs/stream.rs
pub const SSE_HEARTBEAT_INTERVAL: Duration = Duration::from_secs(30);
```

---

## 3. events.ts 集成规范

### 3.1 事件注册清单

> LogsView 通过 `src/shared/sse-bridge.ts` 订阅，不直接注册到 `src/shared/events.ts`（bridge 已是统一入口）。

```typescript
// src/shared/sse-bridge.ts (扩展本 change)
export const LOG_SSE_EVENTS = {
  LOG: 'log',
  CLEAR: 'clear',
  ERROR: 'error',
} as const;

export type LogSseEventType = (typeof LOG_SSE_EVENTS)[keyof typeof LOG_SSE_EVENTS];
```

### 3.2 Rust 端 broadcast 集成

```rust
// src-tauri/src/services/logs/stream.rs

use tokio::sync::broadcast;
use tokio_stream::wrappers::BroadcastStream;
use futures::stream::Stream;
use axum::response::sse::{Event, KeepAlive, Sse};
use std::convert::Infallible;
use std::time::Duration;

use super::buffer::{LogEntry, SharedLogsBuffer};
use super::layer::SharedLogBroadcaster;
use super::events::{LogClearEvent, LogErrorEvent};

pub const SSE_HEARTBEAT_INTERVAL: Duration = Duration::from_secs(30);

pub async fn get_logs_stream(
    State(broadcaster): State<SharedLogBroadcaster>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let rx = broadcaster.subscribe();

    // map broadcast::Receiver<Arc<LogEntry>> → Stream<Item = Result<Event, Infallible>>
    let stream = BroadcastStream::new(rx).filter_map(|result| {
        match result {
            Ok(entry) => {
                let event = Event::default()
                    .id(entry.id.to_string())
                    .event("log")
                    .data(serde_json::to_string(&*entry).unwrap_or_default());
                Some(Ok(event))
            }
            Err(broadcast::error::RecvError::Lagged(skipped)) => {
                let err = LogErrorEvent {
                    code: "BROADCAST_LAGGED".to_string(),
                    message: format!("SSE 慢消费者，丢失 {} 条日志", skipped),
                    skipped: Some(skipped),
                };
                let event = Event::default()
                    .event("error")
                    .data(serde_json::to_string(&err).unwrap_or_default());
                Some(Ok(event))
            }
            Err(broadcast::error::RecvError::Closed) => None,
        }
    });

    Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(SSE_HEARTBEAT_INTERVAL)
            .text("heartbeat")
    )
}
```

### 3.3 前端订阅示例

```typescript
// src/components/bottom-panel/logs/useLogStream.ts
import { getSseBridge } from '@shared/sse-bridge';
import type { LogEntry } from './types';
import type { LogClearEvent, LogErrorEvent } from './events';

export function useLogStream(options: UseLogStreamOptions): UseLogStreamReturn {
  const bridge = getSseBridge();
  // ... state setup

  useEffect(() => {
    // 订阅 log 事件
    const unsubLog = bridge.subscribe<LogEntry>('log', (entry) => {
      setEntries((prev) => {
        if (prev[0]?.id === entry.id) return prev;  // 去重
        return [entry, ...prev].slice(0, 10_000);
      });
    });

    // 订阅 clear 事件
    const unsubClear = bridge.subscribe<LogClearEvent>('clear', (event) => {
      setEntries([]);
      toast.info(`日志已清空（之前 ${event.previous_count} 条）`);
    });

    // 订阅 error 事件
    const unsubError = bridge.subscribe<LogErrorEvent>('error', (event) => {
      if (event.code === 'BROADCAST_LAGGED') {
        setStatus('offline');
        setReconnectAttempt(99);  // 触发重连横幅
      }
    });

    return () => {
      unsubLog();
      unsubClear();
      unsubError();
    };
  }, []);

  // ...
}
```

---

## 4. SSE 端到端契约

### 4.1 延迟契约

| 链路 | 延迟阈值 | 验证方法 |
|------|---------|---------|
| `tracing::info!` emit → ring buffer push | < 1ms | criterion benchmark |
| ring buffer push → broadcast send | < 1ms | 同上 |
| broadcast send → SSE write | < 10ms | 同上 |
| SSE write → 客户端 EventSource.onmessage | < 200ms (p99), < 50ms (p50) | 集成测试 |
| **总计** | **p99 < 200ms, p50 < 50ms** | spec §4 I2 |

### 4.2 可靠性契约

| 场景 | 行为 |
|------|------|
| 客户端断开 | 服务端 broadcast receiver 立即 drop；下个 emit 时 broadcast 自动清理 |
| 服务端重启 | 客户端 EventSource.onerror → 自动重连（3s backoff）→ 新连接无历史（重连后只能从 `DELETE /api/logs` 之后的日志开始接收） |
| broadcast 溢出（>1024 待发消息） | 服务端 `BROADCAST_LAGGED` error 事件 + 客户端提示刷新 |
| 网络抖动 | EventSource 原生重连（带 Last-Event-ID，本 v1 不实现续传） |

### 4.3 多客户端契约

| 场景 | 行为 |
|------|------|
| 2 个客户端同时订阅 | 都收到所有 log / clear / error 事件（broadcast 多订阅者） |
| 1 客户端断线 | 其他客户端不受影响 |
| 1 客户端慢（消费跟不上） | 单独触发 BROADCAST_LAGGED（broadcast per-receiver 独立计数） |

---

## 5. 与已有事件契约的边界

| 事件 | 来源 | 边界 |
|------|------|------|
| `asset:*` / `scan:*` / `mount:*` | 02-asset-management | **不冲突**（不同事件名） |
| `model:*` | 09-model-management | **不冲突**（不同事件名） |
| `plugin:event:<name>` | 00-plugin-system | **不冲突** |
| `module:open` / `module:close` / `workbench:*` | 10-app-shell | **不冲突**（不通过 SSE，CustomEvent 直发） |
| `LogClearEvent` / `LogErrorEvent` | **本 change 新增** | ✅ 无冲突 |

---

## 6. 协议对齐声明

| 维度 | 09-model-management | 本 change | 对齐 |
|------|---------------------|-----------|------|
| Content-Type | `text/event-stream` | **同** | ✅ |
| 心跳 | `:heartbeat` 30s | **同** | ✅ |
| event/data 格式 | `event: <type>\ndata: <json>\n\n` | **同** | ✅ |
| 错误事件 | `event: error\ndata: {code, message}` | **同**（扩展 skipped 字段） | ✅ |
| Last-Event-ID | 不实现 | **同**（v1 不实现续传） | ✅ |
| 桥接模式 | `sse-bridge.ts` → `CustomEvent` | **同** | ✅ |

---

## 7. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始版本 — 4 个 SSE 事件（log/clear/error/heartbeat）+ Rust broadcast 集成 + sse-bridge 前端订阅契约 + 端到端延迟/可靠性/多客户端契约 + 与 09 SSE 协议对齐声明 |
