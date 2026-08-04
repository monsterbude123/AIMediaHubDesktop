---
layer: fact
---

# Event Contracts — 事件契约

> 覆盖 SSE 事件流（后端→前端）和 CustomEvent（前端内部事件总线）。
> 权威源：`src/shared/sse-bridge.ts` + `src/shared/events.ts` + `src/shared/types/workbench-events.ts` + `src/types/diagnostic-events.ts` + `src/components/bottom-panel/logs/events.ts`

---

## §1 事件总线架构

```
┌─────────────────────────────────────────────────────────────┐
│                    后端 (Axum + SSE)                         │
│  /assets/stream  /logs/stream  /events/model  /tasks/stream │
└──────┬──────────────────────────────────────────────────────┘
       │ text/event-stream (EventSource)
       ▼
┌──────────────────────────────┐
│  sse-bridge.ts               │  ← 单连接器，解析 JSON → CustomEvent
│  connectScanSSE()            │     scan:progress / scan:completed / scan:error
│  connectLogsSSE()            │     logs:log / logs:clear / logs:error / logs:status
│  useModelScanSse()           │     model.* (via EventSource)
│  useQueueSse()               │     task.* (via EventSource)
│  useAigcTaskStream()         │     aigc:* (via EventSource)
└──────┬──────────────────────────────┘
       │ window.dispatchEvent(CustomEvent)
       ▼
┌──────────────────────────────────────────────────────────────┐
│                    EventBus ── WindowTarget (CustomEvent)     │
│                                                              │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐ │
│  │  Stores  │  │  Hooks   │  │Components│  │  Plugins     │ │
│  │ (Zustand)│  │(useXxx)  │  │(React)   │  │(Outlet)      │ │
│  └──────────┘  └──────────┘  └──────────┘  └──────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

### 关键设计原则

1. **SSE → CustomEvent 桥接**：`sse-bridge.ts` 中每个 `EventSource.addEventListener()` 将 SSE `MessageEvent` 解析为 `JSON`，再通过 `window.dispatchEvent(new CustomEvent(name, { detail }))` 分发。
2. **命名空间隔离**：每个领域的事件名前缀不同（`scan:` / `logs:` / `model.` / `task.` / `workbench:` / `problems:` / `plugin:`）。
3. **EventTarget 错误隔离**：`CustomEvent.dispatchEvent` 原生支持单个 handler 抛异常不阻塞其他 handler。
4. **EventSource 自动重连**：浏览器原生 EventSource 自动重连（`onerror` 时默认 3s 重试）。业务层通过 `logs:status` 事件暴露连接状态。

---

## §2 SSE 事件流

### 2.1 `scan_stream` — 资产扫描 (`GET /api/v1/assets/stream`)

| Event Name | Payload Type | Description |
|-----------|-------------|-------------|
| `progress` | `ScannerProgress` | 扫描进度更新 |
| `complete` | `ScanCompletedSummary` | 扫描完成汇总 |
| `error` | `ScanErrorSummary` | 扫描错误 |

**桥接后 CustomEvent**:
| CustomEvent | SSE Event | Detail Type |
|------------|-----------|-------------|
| `scan:progress` | `progress` | `ScannerProgress` |
| `scan:completed` | `complete` | `ScanCompletedSummary` |
| `scan:error` | `error` | `ScanErrorSummary` |

**Consumer**: `useScanProgress` hook → `MountList` / `MountCard`

**重连策略**: EventSource 默认自动重连（浏览器原生），`onerror` 记录诊断反馈。

---

### 2.2 `model_events` — 模型事件 (`GET /api/v1/events/model`)

| Event Name | Payload Type | Description |
|-----------|-------------|-------------|
| `model.created` | `ModelSseEnvelope<ModelView>` | 新模型发现 |
| `model.progress` | `ModelSseEnvelope<ModelProgressPayload>` | 扫描进度 |
| `model.status` | `ModelSseEnvelope<{ state: ScannerState }>` | 状态机变更 |
| `model.completed` | `ModelSseEnvelope<ModelCompletedPayload>` | 扫描完成 |
| `model.failed` | `ModelSseEnvelope<ModelFailedPayload>` | 扫描失败 |
| `model.cancelled` | `ModelSseEnvelope<unknown>` | 扫描取消 |
| `model.paused` | `ModelSseEnvelope<unknown>` | 扫描暂停 |
| `model.batch-update` | `ModelSseEnvelope<ModelView[]>` | 批量模型更新 |
| `model.enriched` | `ModelSseEnvelope<ModelEnrichedPayload>` | 元数据富化完成 |

**Envelope 结构**:
```typescript
interface ModelSseEnvelope<T = unknown> {
  event: ModelSseEventName;
  data: T;
}
```

**Consumer**: `useModelScanSse` hook (`src/hooks/useModelScanSse.ts`) → `ScannerDialog` / `ModelsPage`

**重连策略**: EventSource 默认自动重连。

---

### 2.3 `archive_events` / `plugin_events` — 归档/插件事件

**归档事件**: 通过 model SSE 流（`model.status` / `model.batch-update`）间接通知存储变更。

**插件事件**: 通过 `eventBus`（`src/shared/events.ts`）分发：
| CustomEvent | Payload | Source |
|------------|---------|--------|
| `plugin:enabled` | `{ plugin_id: string }` | `pluginStore.togglePlugin` |
| `plugin:disabled` | `{ plugin_id: string }` | `pluginStore.togglePlugin` |

**Consumer**: `PluginOutlet` / `ModuleViewRenderer`

---

### 2.4 `aigc/stream` / `aigc/stream/:id` — AIGC 任务流

**连接方式**: `useAigcTaskStream` hook (`src/hooks/useAigcTaskStream.ts`)

**事件**: AIGC 任务进度事件（生成进度 / 预览更新 / 完成 / 失败），payload 为 AIGC 任务状态变更。

**重连策略**: EventSource 默认自动重连。

---

### 2.5 `logs/stream` — 日志流 (`GET /api/logs/stream`)

| SSE Event | Payload Type | Description |
|-----------|-------------|-------------|
| `log` | `LogEntry` | 新日志条目 |
| `clear` | `LogClearEvent` | 清空通知 |
| `error-event` | `LogErrorEvent` | 订阅错误（慢消费者） |
| `:heartbeat` | (comment) | 30s keepalive |

**桥接后 CustomEvent**:
| CustomEvent | Detail Type |
|------------|-------------|
| `logs:log` | `LogEntry` |
| `logs:clear` | `LogClearEvent` |
| `logs:error` | `LogErrorEvent` |
| `logs:status` | `{ status: LogStreamStatus }` |

**状态机**:
```
connecting → open → (reconnecting) → open
                            ↓
                        offline → closed
```

**Consumer**: `useLogStream` hook → `LogsDataSource` → `LogsView`

**重连策略**:
- EventSource 自动重连（浏览器原生）
- `onerror` → dispatch `logs:status { status: 'reconnecting' }`
- `onopen` → dispatch `logs:status { status: 'open' }`
- 断开 cleanup → dispatch `logs:status { status: 'closed' }`
- 慢消费者：`BROADCAST_LAGGED` → `LogErrorEvent` → `logs:error` CustomEvent → `SseReconnectBanner`

---

### 2.6 `tasks/stream` — 任务流 (`GET /api/tasks/stream`)

**SSE 事件**: `task.created`, `task.progress`, `task.completed`, `task.failed`, `task.cancelled`

**Consumer**: `useQueueSse` (`src/hooks/useQueueSse.ts`) → `queueStore`

**重连策略**: 手动重连（React useEffect cleanup → reconnect），间隔 3s。

---

### 2.7 `task-platform/stream` — 任务平台流 (`GET /api/task-platform/tasks/stream`)

**SSE 事件**: `task.created`, `task.progress`, `task.completed`, `task.failed`

**Consumer**: `useTaskPlatformSse` (`src/hooks/useTaskPlatformSse.ts`) → `taskPlatformStore`

**重连策略**: 同 queue SSE，手动重连 3s。

---

## §3 CustomEvent — 前端内部事件

### 3.1 Workbench 事件 (`workbench:*`)

| Event | Detail Type | Trigger | Consumer |
|-------|------------|---------|----------|
| `module:open` | `ModuleOpenEvent` | `workbenchStore.openModule()` | ModuleViewRenderer, Plugins |
| `module:close` | `ModuleCloseEvent` | `workbenchStore.closeTab()` | ModuleViewRenderer |
| `workbench:tab:drag-end` | `TabDragEndEvent` | `workbenchStore.splitTab()` | DragGhost, SplitPreview |
| `workbench:layout:resize` | `LayoutResizeEvent` | ResizeHandle onMouseUp | SplitRoot, BottomPanel |
| `workbench:responsive:change` | `ResponsiveChangeEvent` | `useResponsive` hook | AppShell, MobileShell |
| `workbench:panel:toggle` | `PanelToggleEvent` | ActivityBar / StatusBar click | Sidebar, BottomPanel, RightPanel |

### 3.2 Problems 事件 (`problems:*`)

| Event | Detail Type | Trigger | Consumer |
|-------|------------|---------|----------|
| `problems:filter:change` | `ProblemsFilterChangeEvent` | `problemsFilterStore` | BottomPanelProblemsView |

### 3.3 Log 事件 (`logs:*`)

| Event | Detail Type | Trigger | Consumer |
|-------|------------|---------|----------|
| `logs:log` | `LogEntry` | SSE bridge | `LogsDataSource` |
| `logs:clear` | `LogClearEvent` | SSE bridge | `LogsDataSource` |
| `logs:error` | `LogErrorEvent` | SSE bridge | `SseReconnectBanner` |
| `logs:status` | `{ status: LogStreamStatus }` | SSE bridge | `SourceHealthBanner`, `SseReconnectBanner` |

### 3.4 Scan 事件 (`scan:*`)

| Event | Detail Type | Trigger | Consumer |
|-------|------------|---------|----------|
| `scan:progress` | `ScannerProgress` | SSE bridge | `useScanProgress` |
| `scan:completed` | `ScanCompletedSummary` | SSE bridge | `useScanProgress` |
| `scan:error` | `ScanErrorSummary` | SSE bridge | `useScanProgress` |

### 3.5 Plugin 事件 (`plugin:*`)

| Event | Detail Type | Trigger | Consumer |
|-------|------------|---------|----------|
| `plugin:enabled` | `{ plugin_id: string }` | `pluginStore` | `PluginOutlet` |
| `plugin:disabled` | `{ plugin_id: string }` | `pluginStore` | `PluginOutlet` |

---

## §4 EventBus 类型安全接口

### EventBus 类 (`src/shared/events.ts`)

```typescript
class EventBus {
  on<E extends EventName>(event: E, handler: (payload: EventPayloads[E]) => void): () => void;
  off<E extends EventName>(event: E, handler: (payload: EventPayloads[E]) => void): void;
  emit<E extends EventName>(event: E, payload: EventPayloads[E]): void;
}

export const eventBus = new EventBus(); // 全局单例
```

### Workbench 事件辅助 (`src/shared/types/workbench-events.ts`)

```typescript
function onWorkbenchEvent<K extends keyof WorkbenchEventMap>(
  event: K,
  handler: (e: CustomEvent<WorkbenchEventMap[K]>) => void
): () => void;

function emitWorkbenchEvent<K extends keyof WorkbenchEventMap>(
  event: K,
  detail: WorkbenchEventMap[K]
): void;
```

### Problems 事件辅助 (`src/types/diagnostic-events.ts`)

```typescript
function onProblemsEvent<K extends keyof ProblemsEventMap>(
  event: K,
  handler: (e: CustomEvent<ProblemsEventMap[K]>) => void
): () => void;
```

---

## §5 事件契约约定

### 5.1 命名规范

| 前缀 | 领域 | 方向 |
|------|------|------|
| `scan:` | 资产扫描 | SSE → Window |
| `logs:` | 日志系统 | SSE → Window |
| `model.` | 模型管理 | SSE → EventSource handler |
| `task.` | 任务队列 | SSE → EventSource handler |
| `workbench:` | 工作台布局 | Window 内 |
| `problems:` | 问题面板 | Window 内 |
| `plugin:` | 插件系统 | Window 内 |

### 5.2 错误处理约定

- **SSE 解析失败**：JSON.parse 异常时 dispatch 诊断反馈（`reportApiError` with `silent: true`），不抛异常阻断其他 handler。
- **CustomEvent handler 异常**：`dispatchEvent` 原生隔离，单个 handler 抛异常不阻塞其他 handler。
- **EventSource 连接断线**：浏览器自动重连，业务层通过状态事件（`logs:status`）通知 UI 变化。

### 5.3 断连重连策略汇总

| 流 | 重连机制 | 间隔 | 状态通知 |
|----|---------|------|---------|
| scan SSE | EventSource 自动重连 | 浏览器默认 | 无（UI 显示进度条断连） |
| model SSE | EventSource 自动重连 | 浏览器默认 | 无 |
| logs SSE | EventSource 自动重连 + `logs:status` | 浏览器默认 | `logs:status { status: 'reconnecting' }` |
| queue SSE | React useEffect cleanup → reconnect | 3s 手动 | 无 |
| task-platform SSE | React useEffect cleanup → reconnect | 3s 手动 | 无 |
| aigc SSE | EventSource 自动重连 | 浏览器默认 | 无 |
