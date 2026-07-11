# API Contracts: 12-bottom-panel-logs

> **Change**: 12-bottom-panel-logs | **阶段**: contract | **日期**: 2026-07-09
> **能力 ID**: `log-viewer`（BottomPanel「日志」Tab 完整实现）
> **Base URL**: `http://127.0.0.1:24680`（文档示例，实际由 `AppConfig.server.host:port` 决定）
> **关联**: [domain-models.md](domain-models.md) · [events.md](events.md) · [validation-rules.md](validation-rules.md) · [spec.md](../specs/log-viewer/spec.md)
> **架构决策**: ADR-002 (Axum) · ADR-004 (API 前缀) · ADR-007 (SSE) · ADR-015 (tracing)

---

## 0. 契约总览

```
/api/logs/
├── GET    /api/logs              → 历史日志查询（分页/过滤）
├── GET    /api/logs/stream       → SSE 实时流 (text/event-stream)
├── DELETE /api/logs              → 清空 ring buffer
└── GET    /api/logs/export       → 导出 JSON / Text
```

> **API 入口唯一性**: 前端所有 API 调用必须通过 `src/shared/api-client.ts` 发起，不直接在组件中 `fetch`。
> **SSE 入口**: 前端通过 `src/shared/sse-bridge.ts` 订阅，不直接 `new EventSource(url)`。
> **与 09 SSE 模式对齐**: 本 change 复用 [09-model-management/contracts/event-contracts.md §4 SSE 桥接协议](../../../09-model-management/contracts/event-contracts.md)（`text/event-stream` + `:heartbeat` 30s + `event: <type>\ndata: <json>\n\n`）。

---

## 1. 端点详情

### 1.1 `GET /api/logs` — 历史日志查询

**用途**: 分页查询历史日志，支持级别/源/时间窗口/条数上限过滤。供 LogsView 初始挂载时拉取历史。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/logs` |
| **Auth** | 无 |
| **Query Params** | 见下表 |

**Query Parameters**:

| 参数 | 类型 | 默认值 | 必填 | 约束 | 验证 |
|------|------|--------|:----:|------|------|
| `level` | `string` | `null` | ❌ | `trace` / `debug` / `info` / `warn` / `error` | validation-rules.md §2.1 |
| `source` | `string` | `null` | ❌ | 逗号分隔：`axum,scanner,db,...` | validation-rules.md §2.2 |
| `from` | `string` | `null` | ❌ | RFC 3339（如 `2026-07-09T10:00:00Z`） | validation-rules.md §2.3 |
| `to` | `string` | `null` | ❌ | RFC 3339，且 ≥ `from` | validation-rules.md §2.3 |
| `limit` | `u32` | `200` | ❌ | `[1, 10_000]` | validation-rules.md §2.4 |

**成功响应** (200):

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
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
  ],
  "count": 1,
  "buffer_size": 1,
  "buffer_capacity": 10000,
  "request_id": "uuid-abc"
}
```

**字段说明**:

| 字段 | 类型 | 说明 |
|------|------|------|
| `data` | `LogEntry[]` | 倒序排列（最新在前）；长度 ≤ `limit` |
| `count` | `u32` | `data.length` 实际返回条数 |
| `buffer_size` | `u32` | ring buffer 当前大小（用于 UI 工具栏显示） |
| `buffer_capacity` | `u32` | ring buffer 容量（用于 UI 工具栏显示） |
| `request_id` | `string` | UUID v4（与 07 一致） |

**错误响应** (400 / 500):

| 场景 | HTTP | 错误码 | 响应示例 |
|------|:----:|--------|----------|
| `level` 非法 | 400 | 422001 | `{"success": false, "error": {"code": 422001, "severity": "error", "message": "level 必须是 trace/debug/info/warn/error 之一"}}` |
| `source` 非法 | 400 | 422002 | `{"success": false, "error": {"code": 422002, ...}}` |
| `from` / `to` 非法 | 400 | 422003 | `{"success": false, "error": {"code": 422003, ...}}` |
| `to < from` | 400 | 422004 | `{"success": false, "error": {"code": 422004, ...}}` |
| `limit` 越界 | 400 | 422005 | `{"success": false, "error": {"code": 422005, "message": "limit 必须在 1-10000 之间"}}` |
| 数据库不可达 | 500 | 100001 | `{"success": false, "error": {"code": 100001, "message": "DB 连接断开"}}` |

**Contract Test 引用**: [contract-tests/rust-integration.test.rs §T1.1](#t1-get-apilogshappy-path) | [contract-tests/react-component.test.tsx §T1.2](#t1-get-apilogshappy-path)

---

### 1.2 `GET /api/logs/stream` — SSE 实时流

**用途**: Server-Sent Events 端点，订阅新日志增量。供 useLogStream 通过 sse-bridge 订阅。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/logs/stream` |
| **Auth** | 无 |
| **Headers** | `Accept: text/event-stream`（客户端必填；服务端校验） |
| **Query Params** | 无（订阅后立即开始推送） |

**SSE 协议**:

| 项目 | 值 |
|------|----|
| Content-Type | `text/event-stream` |
| Cache-Control | `no-cache` |
| Connection | `keep-alive` |
| X-Accel-Buffering | `no`（禁用 Nginx 缓冲） |
| 心跳 | `:heartbeat\n\n` 每 30s（与 09-model-management 一致） |
| event 类型 | `log`（新条目） / `clear`（清空通知） / `error`（订阅错误） |

**事件格式**（与 09 完全对齐）:

```
event: log
id: 42
data: {"id":42,"timestamp":"2026-07-09T10:23:00Z","level":"info","source":"axum","message":"GET /api/v1/assets 200"}

:heartbeat
```

**Clear 事件格式**:

```
event: clear
id: 43
data: {"cleared_at":"2026-07-09T10:25:00Z","previous_count":200}
```

**错误事件格式**:

```
event: error
id: 44
data: {"code":"BROADCAST_LAGGED","message":"SSE 慢消费者，丢失 N 条日志","skipped":N}
```

**客户端订阅契约**:

```typescript
// src/shared/sse-bridge.ts (复用 09 已有 sse-bridge)
const bridge = getSseBridge();
const unsubscribe = bridge.subscribe<LogEntry>('log', (entry) => {
  // entry: LogEntry
});
// 卸载时调用 unsubscribe
```

**行为契约**:

| # | 规则 | 说明 |
|---|------|------|
| 1 | **每次连接立即推送 heartbeat** | 客户端连接后第 1 个 event 必须是 `:heartbeat`（兼容 09 模式） |
| 2 | **断线不重发历史** | 重连后只接收新条目；历史通过 `GET /api/logs` 拉取 |
| 3 | **broadcast 溢出错误** | `LOG_BROADCAST_CAPACITY = 1024`；慢消费者被踢 → 服务端 emit `error` 事件（code=BROADCAST_LAGGED） |
| 4 | **服务端不再 emit 时不关闭** | 仅在客户端断开或服务端 shutdown 时关闭 |
| 5 | **CORS** | 仅允许同源（`http://127.0.0.1:24680`）；生产环境由 Tauri 强制同源 |
| 6 | **Last-Event-ID 断点续传** | 客户端可发送 `Last-Event-ID` header 恢复；本 change v1 **不实现**续传（v2 评估） |

**错误响应**:

| 场景 | HTTP | 说明 |
|------|:----:|------|
| Accept 头缺失 | 406 | 客户端必须发送 `text/event-stream` |
| 方法不允许 | 405 | 仅 GET |
| 内部 broadcast 错误 | 500 | 立即关闭连接 |

**Contract Test 引用**: [contract-tests/rust-integration.test.rs §T2.1](#t2-get-apilogsstream-sse-实时流) | [contract-tests/react-component.test.tsx §T2.2](#t2-get-apilogsstream-sse-实时流)

---

### 1.3 `DELETE /api/logs` — 清空 ring buffer

**用途**: 清空 ring buffer 全部日志条目（保留容量配置）。供 LogsView 工具栏「🗑 清空日志」按钮调用。

| 项目 | 内容 |
|------|------|
| **Method** | DELETE |
| **Path** | `/api/logs` |
| **Auth** | 无 |
| **Body** | 空 |

**成功响应** (200):

```json
{
  "success": true,
  "data": {
    "cleared": 200
  },
  "request_id": "uuid-def"
}
```

**字段说明**:

| 字段 | 类型 | 说明 |
|------|------|------|
| `cleared` | `u32` | 清空的条目数 |

**行为契约**:

| # | 规则 | 说明 |
|---|------|------|
| 1 | **保留 capacity** | 清空后 ring buffer 容量不变（不重置 VecDeque） |
| 2 | **next_id 不重置** | `next_id` 单调递增，进程重启后归零（不持久化） |
| 3 | **广播 clear 事件** | 成功后通过 SSE 广播 `event: clear` 通知所有订阅者 |
| 4 | **幂等** | 重复调用返回 `cleared: 0`，HTTP 200 |

**错误响应**:

| 场景 | HTTP | 说明 |
|------|:----:|------|
| 方法不允许 | 405 | 仅 DELETE |
| 内部 buffer lock 失败 | 500 | DB/锁竞争极端情况 |

**Contract Test 引用**: [contract-tests/rust-integration.test.rs §T3.1](#t3-delete-apilogs清空-ring-buffer) | [contract-tests/react-component.test.tsx §T3.2](#t3-delete-apilogs清空-ring-buffer)

---

### 1.4 `GET /api/logs/export` — 导出日志

**用途**: 导出 ring buffer 当前所有日志为 JSON 或 Text 文件。供 LogsView 工具栏「⬇ 导出 JSON / Text」按钮调用。

| 项目 | 内容 |
|------|------|
| **Method** | GET |
| **Path** | `/api/logs/export` |
| **Auth** | 无 |
| **Query Params** | `format=json\|text`（默认 `json`） |

**Query Parameters**:

| 参数 | 类型 | 默认值 | 约束 | 验证 |
|------|------|--------|------|------|
| `format` | `string` | `json` | `json` / `text` | validation-rules.md §2.5 |
| `level` | `string` | `null` | 同 GET /api/logs | 透传过滤 |
| `source` | `string` | `null` | 同 GET /api/logs | 透传过滤 |
| `from` | `string` | `null` | 同 GET /api/logs | 透传过滤 |
| `to` | `string` | `null` | 同 GET /api/logs | 透传过滤 |
| `limit` | `u32` | `10000` | `[1, 10000]` | 导出时上限为 buffer capacity |

**JSON 格式响应** (200):

```
Content-Type: application/json
Content-Disposition: attachment; filename="logs-2026-07-09T12-34-56.json"
```

```json
[
  {
    "id": 1,
    "timestamp": "2026-07-09T10:23:00.123456789Z",
    "level": "info",
    "source": "axum",
    "message": "GET /api/v1/assets 200 (12ms)",
    "fields": {...}
  }
]
```

**Text 格式响应** (200):

```
Content-Type: text/plain
Content-Disposition: attachment; filename="logs-2026-07-09T12-34-56.log"
```

```
[10:23:00.123] [INFO]  [axum]    GET /api/v1/assets 200 (12ms)
[10:23:01.456] [WARN]  [scanner] 扫描失败: permission denied
[10:23:02.789] [ERROR] [diagnostic] 事故: HTTP 503
```

**Text 格式规范**:

| 段 | 格式 | 示例 |
|----|------|------|
| 时间 | `HH:MM:SS.nanoseconds` | `10:23:00.123` |
| 级别 | `[LEVEL]`（6 字符右对齐） | `[INFO] ` |
| 源 | `[source]`（10 字符左对齐） | `[axum]    ` |
| 消息 | 原始 message（去除 \n） | `GET /api/v1/assets 200` |

**行为契约**:

| # | 规则 | 说明 |
|---|------|------|
| 1 | **文件名包含 UTC 时间戳** | 格式 `logs-YYYY-MM-DDTHH-MM-SS.{ext}`（冒号在文件名非法） |
| 2 | **JSON 是 LogEntry 数组** | 顶层是 `[...]`，可直接 `JSON.parse` |
| 3 | **Text 单行单条** | 每行一条日志，无 \n 包裹；可用 `tail -f` 实时查看 |
| 4 | **导出上限 = buffer capacity** | 超出时不截断（用户主动导出时希望完整） |
| 5 | **空 buffer 导出** | 返回 `[]` / 空字符串；HTTP 200 |

**错误响应**:

| 场景 | HTTP | 说明 |
|------|:----:|------|
| `format` 非法 | 400 | 422006 |
| 过滤参数非法 | 400 | 同 GET /api/logs |

**Contract Test 引用**: [contract-tests/rust-integration.test.rs §T4.1](#t4-get-apilogsexport导出日志) | [contract-tests/react-component.test.tsx §T4.2](#t4-get-apilogsexport导出日志)

---

## 2. 路由注册

### 2.1 Rust Router 集成

```rust
// src-tauri/src/api/logs/mod.rs

use axum::{
    routing::{get, delete},
    Router,
    extract::{Query, State},
    response::sse::Sse,
};

pub fn router(state: Arc<AppState>) -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/logs", get(get_logs).delete(delete_logs))
        .route("/api/logs/stream", get(get_logs_stream))
        .route("/api/logs/export", get(get_logs_export))
        .with_state(state)
}

// 主 Router 集成 (src-tauri/src/api/mod.rs)
let app = Router::new()
    .merge(assets::router(state.clone()))
    .merge(models::router(state.clone()))
    .merge(logs::router(state.clone()))  // ← 本 change 新增
    .fallback(handle_json_rejection);
```

### 2.2 AppState 扩展

```rust
// src-tauri/src/state.rs
pub struct AppState {
    pub db: SqlitePool,
    pub logs_buffer: SharedLogsBuffer,           // ← 本 change 新增
    pub logs_broadcaster: SharedLogBroadcaster,  // ← 本 change 新增
}
```

### 2.3 启动时初始化

```rust
// src-tauri/src/main.rs
fn main() {
    let config = LogsBufferConfig::from_env();
    let buffer = Arc::new(Mutex::new(LogsBufferState::new(config)));
    let (tx, _rx) = broadcast::channel(LOG_BROADCAST_CAPACITY);
    let broadcaster = Arc::new(tx);

    // 注册 tracing subscriber + LogsLayer
    let layer = LogsLayer::new(buffer.clone(), broadcaster.clone());
    tracing_subscriber::registry()
        .with(layer)
        .with(EnvFilter::from_default_env())
        .init();

    let state = AppState {
        logs_buffer: buffer,
        logs_broadcaster: broadcaster,
        // ... 其他字段
    };
    // ...
}
```

---

## 3. 前端使用契约

### 3.1 ApiClient 封装

```typescript
// src/shared/api-client.ts (扩展)
import { LogEntry } from '@components/bottom-panel/logs/types';

export interface GetLogsParams {
  level?: LogLevel;
  source?: LogSource[];  // 序列化为 ?source=axum,scanner
  from?: string;
  to?: string;
  limit?: number;
}

export const logsApi = {
  get: (params: GetLogsParams) =>
    fetchJson<LogEntry[]>('/api/logs', { params: serializeFilterParams(params) }),

  stream: () => `${API_BASE_URL}/api/logs/stream`,

  delete: () =>
    fetchJson<{ cleared: number }>('/api/logs', { method: 'DELETE' }),

  export: (format: 'json' | 'text', params?: GetLogsParams) =>
    downloadFile(`/api/logs/export?format=${format}&${serializeFilterParams(params ?? {})}`),
};
```

### 3.2 SSE 桥接复用

```typescript
// src/shared/sse-bridge.ts (复用 09 已有)
import { getSseBridge } from '@shared/sse-bridge';
import type { LogEntry } from '@components/bottom-panel/logs/types';

const bridge = getSseBridge();
const unsubscribe = bridge.subscribe<LogEntry>('log', (entry) => {
  // LogsView 收到新条目
});
```

### 3.3 useLogStream 实现要点

```typescript
// src/components/bottom-panel/logs/useLogStream.ts
import { useEffect, useState, useRef, useCallback } from 'react';
import { logsApi } from '@shared/api-client';
import { getSseBridge } from '@shared/sse-bridge';
import type { LogEntry } from './types';

export function useLogStream(options: UseLogStreamOptions): UseLogStreamReturn {
  const [entries, setEntries] = useState<LogEntry[]>(options.initialEntries ?? []);
  const [status, setStatus] = useState<LogStreamStatus>('connecting');
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  // 订阅 SSE
  useEffect(() => {
    const bridge = getSseBridge();
    setStatus('connecting');
    const unsubscribe = bridge.subscribe<LogEntry>('log', (entry) => {
      setEntries((prev) => {
        // 去重 by id（SSE 重连可能补发）
        if (prev[0]?.id === entry.id) return prev;
        return [entry, ...prev].slice(0, 10_000);  // 客户端也保 10K 上限
      });
    });
    unsubscribeRef.current = unsubscribe;
    setStatus('open');
    bridge.onStatusChange((s) => {
      if (s === 'error') {
        setStatus('reconnecting');
        setReconnectAttempt((n) => n + 1);
        // 3s 后 backoff 重连（EventSource 原生）
        setTimeout(() => {
          if (reconnectAttempt < 3) {
            bridge.reconnect();
          } else {
            setStatus('offline');
          }
        }, 3000);
      }
    });
    return () => {
      unsubscribe();
      unsubscribeRef.current = null;
    };
  }, [reconnectAttempt]);

  // 清空
  const clear = useCallback(async () => {
    await logsApi.delete();
    setEntries([]);  // 本地也清空
  }, []);

  // 手动重连
  const reconnect = useCallback(() => {
    getSseBridge().reconnect();
    setReconnectAttempt(0);
    setStatus('connecting');
  }, []);

  // 手动断开
  const disconnect = useCallback(() => {
    unsubscribeRef.current?.();
    setStatus('closed');
  }, []);

  return { entries, status, reconnectAttempt, clear, disconnect, reconnect };
}
```

---

## 4. Contract Test 骨架

> **完整测试骨架见**: [contract-tests/rust-integration.test.rs](contract-tests/rust-integration.test.rs) + [contract-tests/react-component.test.tsx](contract-tests/react-component.test.tsx)
> 本节列出每个端点至少 **1 个 happy path + 1 个 error case** 骨架（满足 strict.md 质量门禁）。

### 4.1 T1: GET /api/logs

| # | 用例 | 类型 | 路径 |
|---|------|------|------|
| 1 | 给定 100 条历史 → `?level=ERROR&limit=10` → 返回 ≤ 10 条且全部 ERROR | happy path | `rust-integration.test.rs §T1.1` |
| 2 | 给定非法 `level=WARNING`（不存在）→ HTTP 400 + 错误码 422001 | error case | `rust-integration.test.rs §T1.1` |
| 3 | 前端 `logsApi.get({level: 'info', limit: 50})` → 返回 JSON 数组 | happy path | `react-component.test.tsx §T1.2` |
| 4 | 前端 `logsApi.get({level: 'WARN' as any})` → throw ApiRequestError(code=422001) | error case | `react-component.test.tsx §T1.2` |

### 4.2 T2: GET /api/logs/stream SSE 实时流

| # | 用例 | 类型 | 路径 |
|---|------|------|------|
| 1 | 启动 SSE 客户端 → 服务端 emit `tracing::info!` → 100ms 内客户端 `EventSource.onmessage` 收到 | happy path | `rust-integration.test.rs §T2.1` |
| 2 | 客户端不发 `Accept: text/event-stream` → 服务端 HTTP 406 | error case | `rust-integration.test.rs §T2.1` |
| 3 | useLogStream 订阅 → 新条目追加到 entries | happy path | `react-component.test.tsx §T2.2` |
| 4 | EventSource.onerror 触发 → status='reconnecting' + 3s 后 EventSource 原生重连 | error case | `react-component.test.tsx §T2.2` |

### 4.3 T3: DELETE /api/logs 清空 ring buffer

| # | 用例 | 类型 | 路径 |
|---|------|------|------|
| 1 | 写入 200 条 → DELETE → 200 + `{cleared: 200}` + buffer 为空 | happy path | `rust-integration.test.rs §T3.1` |
| 2 | 重复 DELETE → 200 + `{cleared: 0}`（幂等） | error case（边界） | `rust-integration.test.rs §T3.1` |
| 3 | LogsView 点击「🗑 清空日志」+ 确认 → DELETE 触发 + UI 清空 | happy path | `react-component.test.tsx §T3.2` |
| 4 | DELETE 失败 → 错误提示「清空失败」+ entries 保留 | error case | `react-component.test.tsx §T3.2` |

### 4.4 T4: GET /api/logs/export 导出日志

| # | 用例 | 类型 | 路径 |
|---|------|------|------|
| 1 | 导出 JSON → 解析为 `LogEntry[]` + 字段完整 | happy path | `rust-integration.test.rs §T4.1` |
| 2 | 导出 Text → 每行符合 `[HH:MM:SS.nanoseconds] [LEVEL] [source] message` 格式 | happy path | `rust-integration.test.rs §T4.1` |
| 3 | `?format=xml` 非法 → HTTP 400 + 错误码 422006 | error case | `rust-integration.test.rs §T4.1` |
| 4 | 前端下载 `logs-2026-07-09T12-34-56.json` → `JSON.parse(fileContent)` 成功 | happy path | `react-component.test.tsx §T4.2` |
| 5 | `format=xml` → 抛 ApiRequestError(code=422006) | error case | `react-component.test.tsx §T4.2` |

### 4.5 T5: TabDataSource<LogEntry> 抽象契约（11 协调 change 联动）

| # | 用例 | 类型 | 路径 |
|---|------|------|------|
| 1 | `logsDataSource.fetch({level: 'info'})` → 调用 GET /api/logs | happy path | `react-component.test.tsx §T5` |
| 2 | `logsDataSource.subscribe(onUpdate)` → SSE log 事件触发 onUpdate | happy path | `react-component.test.tsx §T5` |
| 3 | `logsDataSource.clear()` → 调用 DELETE /api/logs | happy path | `react-component.test.tsx §T5` |

### 4.6 T6: ring buffer 边界契约

| # | 用例 | 类型 | 路径 |
|---|------|------|------|
| 1 | 推 10,001 条 → buffer.len() === 10,000 + 最早一条被淘汰 | happy path（边界） | `rust-integration.test.rs §T6` |
| 2 | capacity=0 启动 → panic（启动期 fail-fast） | error case（启动校验） | `rust-integration.test.rs §T6` |
| 3 | capacity 越界（1, 100,001）→ clamp 到 [1000, 100000] | error case（边界） | `rust-integration.test.rs §T6` |

### 4.7 T7: LogEntry 数据完整性

| # | 用例 | 类型 | 路径 |
|---|------|------|------|
| 1 | 9KB message → 截断至 8KB + ...[truncated] | happy path | `rust-integration.test.rs §T7` |
| 2 | 解析 1000 条 → id 严格递增 + timestamp 单调递增 | happy path | `rust-integration.test.rs §T7` |
| 3 | level 不在枚举（emit custom 5th level）→ 容错回退到 Info | error case（容错） | `rust-integration.test.rs §T7` |

---

## 5. 错误码汇总

| 错误码 | 场景 | 端点 |
|--------|------|------|
| 422001 | `level` 非法 | GET /api/logs, /api/logs/export |
| 422002 | `source` 非法 | GET /api/logs, /api/logs/export |
| 422003 | `from` / `to` 非法（RFC 3339 解析失败） | GET /api/logs, /api/logs/export |
| 422004 | `to < from` | GET /api/logs, /api/logs/export |
| 422005 | `limit` 越界（[1, 10000]） | GET /api/logs, /api/logs/export |
| 422006 | `format` 非法 | GET /api/logs/export |
| 100001 | DB 连接断开（理论上不发生，logs 走内存） | GET /api/logs |
| 100002 | ring buffer Mutex 锁竞争失败 | DELETE /api/logs |
| 100003 | broadcast channel 关闭 | GET /api/logs/stream |
| 406 | Accept 头缺失（非 text/event-stream） | GET /api/logs/stream |

---

## 6. 与已有契约的边界

| 接口 | 已有契约 | 本 change 边界 |
|------|---------|----------------|
| `GET /api/v1/assets` | 02-asset-management | **不冲突**（本 change 路径前缀 `/api/logs`，与 `/api/v1/...` 隔离） |
| `GET /api/v1/models/scan/stream` | 09-model-management | **不冲突**（路径不同；SSE 模式复用） |
| `DELETE /api/v1/assets/:id` | 02-asset-management | **不冲突**（路径不同） |
| `panelStore.activeBottomPanelTab` | 10-app-shell | **只读消费**（不修改 Store API） |
| `FeedbackIncident` | 07-diagnostic-feedback | **不冲突**（数据结构独立；FIFO 模式复用） |

---

## 7. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始版本 — 4 个端点（GET/DELETE /api/logs + GET /api/logs/stream SSE + GET /api/logs/export）+ 11 协调 change `TabDataSource<T>` 抽象契约 + ApiClient 扩展 + 7 套 contract test 骨架（25+ 用例） |
