---
layer: fact
---

# Event Contracts — 00-01-foundation 模块

> **权威源**:
> - 后端: `src-tauri/src/api/events.rs` + `src-tauri/src/services/plugin_registry.rs`
> - 前端: `src/shared/events.ts` (EventBus) + `src/shared/sse-bridge.ts` (SSE → CustomEvent 桥接)
> **格式**: ADDED（Review） | 变更走 ADDITIVE 流程
> **追溯**: spec.md REQ-10 (ADDED) | INV-15

---

## §0 事件流总览

```
┌─────────────────────────────────────────────────────────────────┐
│  后端 (Tauri + Axum)                                              │
│                                                                  │
│  PluginRegistry::toggle_plugin()                                  │
│    └─→ broadcast_sender.send(PluginEvent::Enabled/Disabled)      │
│         │                                                         │
│         ↓                                                         │
│  broadcast::channel(256)  ──→  BroadcastStream  ──→  SSE 编码    │
│                                                                  │
│  KeepAlive (30s) → ":heartbeat\n\n"                              │
└─────────────────────────────────────────────────────────────────┘
                            │
                            │ HTTP/1.1 + text/event-stream
                            ↓
┌─────────────────────────────────────────────────────────────────┐
│  前端 (Vite + React 19)                                          │
│                                                                  │
│  EventSource("/api/v1/events/plugin")                            │
│    └─→ addEventListener("plugin:enabled", handler)               │
│         │                                                         │
│         ↓                                                         │
│  window.dispatchEvent(new CustomEvent("plugin:enabled", ...))   │
│         │                                                         │
│         ↓                                                         │
│  eventBus.on("plugin:enabled", handler)                          │
│         │                                                         │
│         ↓                                                         │
│  React hooks (useHealth / usePlugin) → Store 更新                │
└─────────────────────────────────────────────────────────────────┘
```

---

## §1 后端 — SSE 端点契约

### 1.1 端点定义

```
GET /api/v1/events/plugin
```

**Request**:
- 无 Body
- 无必需 Query 参数
- 可选 Query 参数（保留）：`?plugin_id=` 过滤特定插件事件（当前实现未应用，预留）

**Response Headers**:

| Header | Value | 说明 |
|--------|-------|------|
| `Content-Type` | `text/event-stream` | SSE 标识 |
| `Cache-Control` | `no-cache` | 禁用缓存 |
| `Connection` | `keep-alive` | 保持长连接 |
| `X-Accel-Buffering` | `no` | 反向代理缓冲禁用（Nginx 兼容） |

### 1.2 事件类型

#### 1.2.1 `plugin:enabled`

**触发时机**: `POST /api/v1/plugins/:id/toggle` body `{"enabled": true}` 成功

**SSE 帧**:
```
event: plugin:enabled
data: {"plugin_id":"comfyui-integration"}
id: 1234567890
```

**Data Payload**:
```typescript
{ plugin_id: string }  // 插件 ID（kebab-case）
```

#### 1.2.2 `plugin:disabled`

**触发时机**: `POST /api/v1/plugins/:id/toggle` body `{"enabled": false}` 成功

**SSE 帧**:
```
event: plugin:disabled
data: {"plugin_id":"comfyui-integration"}
id: 1234567891
```

**Data Payload**:
```typescript
{ plugin_id: string }
```

#### 1.2.3 `:heartbeat` (SSE 注释行)

**触发时机**: 每 30s 一次（KeepAlive 间隔）

**SSE 帧**:
```
:heartbeat

```

**Data**: 无（注释行以 `:` 开头，浏览器不触发 onmessage，仅维持连接活性）

### 1.3 连接生命周期

| 阶段 | 行为 |
|------|------|
| **建立** | `GET /api/v1/events/plugin` 收到 200 + text/event-stream |
| **业务事件** | 服务端 emit → broadcast::channel(256) → BroadcastStream → SSE 编码 → flush |
| **心跳** | KeepAlive 每 30s 注入 `:heartbeat` |
| **客户端断开** | `EventSource.close()` → 浏览器关闭连接 → 服务端 `BroadcastStream` drop → 自动退订 |
| **服务端断开** | 服务端 closes 流 → 客户端 `onerror` → 浏览器原生 3s 重连 |
| **网络中断** | TCP 断开 → 客户端 `onerror` → 浏览器原生 3s 重连 |

### 1.4 错误处理

| 异常 | 行为 |
|------|------|
| `broadcast::SendError` (无订阅者) | 静默丢弃，日志 debug 级别记录 |
| `BroadcastStream` Lagged 错误 | drop 旧消息，filter_map 过滤；emit 端不阻塞（256 容忍） |
| 客户端 30s 无事件 | KeepAlive 触发，连接保持 |
| 客户端断网 | `EventSource` 自动重连，重连后继续接收新事件 |

### 1.5 后端 Rust 实现锚点

```rust
// src-tauri/src/api/events.rs
pub async fn plugin_events(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let registry = state.plugin_registry.read().await;
    let rx = registry.broadcast_sender().subscribe();
    drop(registry);

    let stream = BroadcastStream::new(rx).filter_map(|result| {
        match result {
            Ok(event) => match event {
                PluginEvent::Enabled { plugin_id } => Some(Ok(
                    Event::default()
                        .event("plugin:enabled")
                        .data(serde_json::json!({ "plugin_id": plugin_id }).to_string())
                )),
                PluginEvent::Disabled { plugin_id } => Some(Ok(
                    Event::default()
                        .event("plugin:disabled")
                        .data(serde_json::json!({ "plugin_id": plugin_id }).to_string())
                )),
            },
            Err(_) => None,  // Lagged → 丢弃
        }
    });

    Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(30))
            .text("heartbeat"),
    )
}
```

---

## §2 前端 — EventBus 契约

### 2.1 EventBus 类（`src/shared/events.ts`）

```typescript
// src/shared/events.ts
export type EventPayloads = {
  'plugin:enabled': { plugin_id: string };
  'plugin:disabled': { plugin_id: string };
  'scan:progress': ScannerProgress;
  'scan:completed': ScanCompletedSummary;
  'scan:error': ScanErrorSummary;
};

export type EventName = keyof EventPayloads;

export class EventBus {
  /** 订阅事件，返回取消函数 */
  on<E extends EventName>(
    event: E,
    handler: (payload: EventPayloads[E]) => void,
  ): () => void;

  /** 通过 handler 引用移除订阅 */
  off<E extends EventName>(
    event: E,
    handler: (payload: EventPayloads[E]) => void,
  ): void;

  /** 发送事件（由 SSE 桥接层调用） */
  emit<E extends EventName>(event: E, payload: EventPayloads[E]): void;
}

export const eventBus = new EventBus();  // 全局单例
```

### 2.2 类型安全约束

- `EventName` 是 `EventPayloads` 的 `keyof` 联合类型，编译时阻止拼写错误
- `emit('plugin:enabeld', ...)` → TypeScript 编译错误
- `on('plugin:enabled', (payload) => payload.plugin_id)` → payload 类型自动推断为 `{ plugin_id: string }`

### 2.3 内部实现

```typescript
export class EventBus {
  private target: EventTarget;
  private handlerMap = new Map<(...args: never[]) => void, EventListener>();

  constructor() {
    this.target = new EventTarget();
  }

  on<E extends EventName>(
    event: E,
    handler: (payload: EventPayloads[E]) => void,
  ): () => void {
    const wrapper = (e: Event) => {
      const detail = (e as CustomEvent<EventPayloads[E]>).detail;
      handler(detail);
    };
    this.handlerMap.set(handler as (...args: never[]) => void, wrapper);
    this.target.addEventListener(event, wrapper);
    return () => {
      this.target.removeEventListener(event, wrapper);
      this.handlerMap.delete(handler as (...args: never[]) => void);
    };
  }

  // off / emit 类似实现
}
```

**关键设计**:
- `EventTarget` 原生支持错误隔离（单个 handler 抛异常不阻塞其他 handler）
- `handlerMap` 维护 handler 引用 → wrapper 的映射，支持通过原始 handler 引用退订
- `on()` 返回的取消函数是首选退订方式（避免 handler 引用问题）

### 2.4 错误隔离

`EventTarget.dispatchEvent` 原生行为：单个 listener 抛异常被 `try-catch` 包裹，不影响其他 listener 执行。这与 broadcast channel 多消费者的容错诉求天然契合。

### 2.5 与全局 `window.dispatchEvent` 的关系

> **双层事件架构**（参见 `sse-bridge.ts`）:
> - `window.dispatchEvent(new CustomEvent(...))` 用于**跨模块** 事件（外部钩子可监听）
> - `eventBus.on(...)` 用于**模块内**订阅（推荐方式，类型安全）
> - SSE 桥接层 `sse-bridge.ts` 同时触发 `window.dispatchEvent` + `eventBus.emit`（双投递）

---

## §3 前端 — SSE 桥接契约

### 3.1 sse-bridge.ts 模式

```typescript
// src/shared/sse-bridge.ts
export function connectPluginEventsSSE(): () => void {
  const eventSource = new EventSource(`${baseUrl}/api/v1/events/plugin`);

  eventSource.addEventListener('plugin:enabled', (e: MessageEvent) => {
    try {
      const data = JSON.parse(e.data);
      eventBus.emit('plugin:enabled', data);
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse plugin:enabled event');
    }
  });

  eventSource.addEventListener('plugin:disabled', (e: MessageEvent) => {
    try {
      const data = JSON.parse(e.data);
      eventBus.emit('plugin:disabled', data);
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse plugin:disabled event');
    }
  });

  eventSource.onerror = () => {
    // EventSource 原生 3s 重连，无需手动处理
    console.debug('[SSE] Plugin events connection error, will auto-reconnect');
  };

  return () => {
    eventSource.close();
  };
}
```

### 3.2 桥接层职责

| 职责 | 说明 |
|------|------|
| **EventSource 创建** | 单例模式（避免重复连接） |
| **事件解析** | `JSON.parse(e.data)` → 严格类型断言 |
| **错误隔离** | try-catch 包裹 parse，失败仅 console.debug |
| **EventBus 投递** | `eventBus.emit(name, payload)`（类型安全） |
| **window 广播** | 可选 `window.dispatchEvent(new CustomEvent(name, { detail }))`（跨模块） |
| **重连** | EventSource 原生 3s 重连，桥接层不干预 |
| **退订** | 返回 disconnect 函数，`eventSource.close()` 关闭连接 |

### 3.3 钩子消费模式

```typescript
// src/shared/hooks/usePlugin.ts
export function usePlugin() {
  useEffect(() => {
    const unsubscribe = eventBus.on('plugin:enabled', (payload) => {
      // 更新 Zustand store
      usePluginStore.getState().markEnabled(payload.plugin_id);
    });
    return unsubscribe;  // 组件卸载时自动退订
  }, []);

  // ... 其他 CRUD 逻辑
}
```

---

## §4 跨切关注点

### 4.1 事件版本兼容

- SSE 事件名（`plugin:enabled` / `plugin:disabled`）一旦发布即为契约
- Data Payload 字段**只增不删**（破坏性变更需新事件名 + 旧事件名保留 N 个版本）

### 4.2 性能约束

| 约束 | 阈值 | 来源 |
|------|------|------|
| broadcast channel 缓冲 | 256 | `tokio::sync::broadcast::channel(256)` |
| 心跳间隔 | 30s | `KeepAlive::new().interval(Duration::from_secs(30))` |
| SSE 事件大小 | < 1 KB | payload 仅含 `plugin_id` |
| EventSource 重连延迟 | 3s | 浏览器原生 |

### 4.3 资源释放

- 服务端：`BroadcastStream` drop → 自动从 broadcast channel 退订
- 客户端：`eventSource.close()` + `eventBus.on()` 返回的 unsubscribe 函数

### 4.4 不适用场景

- ❌ **SSE 多源聚合**（已在 define.md Non-Goals 排除）— `/api/v1/events/plugin` 仅承载 plugin 事件
- ❌ **客户端 → 服务端推送** — SSE 是单向，命令交互走 `POST /toggle` 端点
- ❌ **WebSocket** — 暂未引入，需要双向通信时再考虑

---

## §5 测试契约

### 5.1 后端契约测试（test-skeleton.md §1.3）

```rust
#[cfg(test)]
mod sse_contract_tests {
    use super::*;

    #[tokio::test]
    async fn plugin_events_returns_text_event_stream_content_type() {
        // Given: test app
        // When: GET /api/v1/events/plugin
        // Then: response header Content-Type contains "text/event-stream"
    }

    #[tokio::test]
    async fn plugin_events_stream_contains_event_name() {
        // Given: enabled plugin → broadcast PluginEvent::Enabled
        // When: read first SSE event from stream
        // Then: event name = "plugin:enabled" + data contains plugin_id
    }
}
```

### 5.2 前端 EventBus 单元测试

```typescript
// src/shared/__tests__/events.contract.test.ts
describe('EventBus — Contract', () => {
  it('emit/on 同步触发', () => {
    const handler = vi.fn();
    eventBus.on('plugin:enabled', handler);
    eventBus.emit('plugin:enabled', { plugin_id: 'x' });
    expect(handler).toHaveBeenCalledWith({ plugin_id: 'x' });
  });

  it('off 退订后 handler 不再被调用', () => {
    const handler = vi.fn();
    eventBus.on('plugin:enabled', handler);
    eventBus.off('plugin:enabled', handler);
    eventBus.emit('plugin:enabled', { plugin_id: 'x' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('on() 返回的取消函数生效', () => {
    const handler = vi.fn();
    const unsubscribe = eventBus.on('plugin:enabled', handler);
    unsubscribe();
    eventBus.emit('plugin:enabled', { plugin_id: 'x' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('单个 handler 抛异常不影响其他 handler', () => {
    const handlerA = vi.fn(() => { throw new Error('boom'); });
    const handlerB = vi.fn();
    eventBus.on('plugin:enabled', handlerA);
    eventBus.on('plugin:enabled', handlerB);
    expect(() => eventBus.emit('plugin:enabled', { plugin_id: 'x' })).not.toThrow();
    expect(handlerB).toHaveBeenCalled();
  });
});
```

---

> **变更追溯**: 本文件由 definer + contract-writer 联合 agent 在 2026-07-26 规划补全时创建，作为 REQ-10 (ADDED) 的权威契约。变更走 ADDITIVE 流程，新增事件类型或破坏性字段变更需走 review。
