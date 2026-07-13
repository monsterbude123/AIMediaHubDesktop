# 模块 5: 平台共享模块

> **版本**: v3.0.0-alpha.23
> **依赖**: 所有后端模块（通过 HTTP API）  
> **被依赖**: 所有插件、Workbench App Shell（10-app-shell）  
> **实施状态**: 🟢 已实现 — 01-scaffold-foundation + 07-diagnostic-feedback + 10-app-shell 完成（215/216 测试通过，TSC 0 errors）。ApiClient 门面（含 onApiError 回调注入）+ EventBus + Zustand stores（layoutStore + assetStore + pluginStore + workbenchStore/panelStore/moduleRegistryStore）+ React hooks + 类型定义 + 诊断反馈系统。  
> **12-bottom-panel-logs 增量 (2026-07-10 DOC SYNC #1)**: §5.2 Logs 端点规范 + §5.3 tracing Layer 模式（plan 阶段，待 Implement）  
> **10-app-shell 已交付**: workbenchStore（~625 行）、panelStore、moduleRegistryStore（3 个新增 Store）+ `src/shared/types/workbench.ts` + `src/shared/types/workbench-events.ts` + `src/shared/utils/dropZone.ts` + `src/shared/hooks/useResponsive.ts` + `src/shared/hooks/useDragTab.ts` + `src/shared/hooks/useWorkbenchShortcuts.ts`

## §0 摘要

- **功能**: 平台共享 API 客户端 + React Hooks + UI 组件 + 类型定义 + Zustand stores
- **职责**: 插件唯一入口（仅 src/shared 暴露给插件）；封装后端通信；可复用 UI
- **状态**: 🟢 部分已实现（12-logs + 18-diagnostic 端点扩展, Review 4.43/5）
- **DoD**: src/shared/{api-client,hooks,components,types,stores}/* 完整 + 5 端点命名空间

> **何时读**: 写前端 API 调用 / 写共享组件 / 接入 SSE 事件 / 写 Zustand store
> **不读**: 写后端逻辑（不应依赖 src/shared 内部实现）| [返回 INDEX](../INDEX.md)
---

## 1. 职责边界

共享模块 (`src/shared/`) 是插件与平台通信的**唯一入口**。它是项目内部的共享代码目录，通过 TypeScript path alias (`@shared/*`) 引用，不是外部发布的包。

**做什么**:
- 封装所有平台 HTTP API 的调用
- 提供类型安全的 React Hooks
- 提供可复用的 UI 组件（AssetPicker、TagSelector 等）
- 提供事件总线（CustomEvent），用于平台→插件的通知
- 自动附加 `X-Plugin-ID` Header

**不做什么**:
- 不包含业务逻辑（只做 API 封装和 UI 组件）
- 不在浏览器外运行（依赖浏览器 API）
- 不作为 npm 包发布

---

## 2. 设计模式

| 模式 | 场景 | 实现 |
|------|------|------|
| **门面模式** | api-client.ts 封装所有 HTTP 请求 | 统一的 fetch wrapper |
| **观察者模式** | events.ts 事件总线 | 浏览器 CustomEvent + EventTarget |

---

## 3. 目录结构

```
src/shared/
├── api-client.ts        # HTTP 客户端核心
├── events.ts             # 事件总线
├── hooks/
│   ├── useAssets.ts      # 资产查询、筛选
│   ├── useTasks.ts       # 任务提交、进度订阅
│   ├── useTags.ts        # 标签查询、维度管理
│   └── usePlugin.ts      # 插件自管理（配置读写）
├── components/
│   ├── AssetPicker.tsx        # 资产选择弹窗
│   ├── TagSelector.tsx        # 标签选择器
│   └── TaskProgressCard.tsx   # 任务进度卡片
└── types/
    ├── asset.ts          # Asset, AigcMeta, AssetFilter, ...
    ├── task.ts           # AigcTask, CreateTaskRequest, TaskEvent, ...
    ├── tag.ts            # Tag, TagCategory, ...
    └── plugin.ts         # PluginManifest, PluginInfo, ...
```

---

## 4. api-client.ts 设计

### 4.1 核心职责

- 封装 `fetch` API，添加统一的 base URL、错误处理、超时
- 自动注入当前插件身份（`X-Plugin-ID` Header）
- 统一反序列化 API 响应
- 创建和管理 SSE 连接 (EventSource)

### 4.2 接口

```typescript
// 通用响应
interface ApiResponse<T> {
  success: boolean;
  data: T;
  total?: number;
  page?: number;
  pageSize?: number;
  error?: { code: number; severity: string; message: string; };
  request_id: string;
}

// 客户端
class ApiClient {
  get<T>(path: string, params?: Record<string, string>): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
  createEventSource(path: string): EventSource;
}
```

### 4.3 插件上下文注入（模块级 + React Context 双通道）

```
问题: api-client.ts 是一个共享模块，被多个插件 import。
      每个插件有不同的 plugin_id，api-client 怎么知道当前是谁在调用？

设计: 模块级闭包变量 + React Context 双通道

  通道1 — 模块级 (api-client.ts 内部):
    let _pluginId: string | null = null;
    export function setPluginContext(pluginId: string | null) {
      _pluginId = pluginId;
    }
    // api-client 所有方法内部直接读取 _pluginId
    // 不依赖 React，可在工具函数、Web Worker、数据转换层中使用

  通道2 — React Context (App.tsx 中):
    <PluginContext.Provider value={{ pluginId: "drama-bench" }}>
      <DramaBenchApp />
    </PluginContext.Provider>
    // Context 作为便捷入口，在 useEffect 中同步到模块级:
    useEffect(() => { setPluginContext(pluginId); return () => setPluginContext(null); }, [pluginId]);

为什么需要双通道:
  - 纯 Context 方案: 非 React 代码（工具函数、数据处理层）无法获取 pluginId
  - 模块级方案: 任何地方 import { apiClient } 都能正确带身份
  - 但需要保证切换插件时 _pluginId 被正确重置 → PluginOutlet 的 useEffect cleanup 负责
```

---

## 5. events.ts 设计

### 5.1 Rust → 前端事件桥接（SSE 端点规范）

SSE endpoint 是插件事件系统的唯一通道。此节为权威定义，编码时必须严格遵循。

```
端点: GET /api/v1/events/plugin?plugin_id={id}

路由注册 (Axum):
  routes.push(axum::routing::get(events_handler).route("/events/plugin", get(events_handler)));

事件格式 (SSE 标准):
  event: {type}\n
  data: {json_payload}\n
  \n

心跳:
  每 30 秒: event: heartbeat\ndata: {}\n\n
  (防止代理和浏览器断开长连接)

重连:
  前端使用 EventSource 标准重连机制:
    - 连接断开 → 自动重连
    - 携带 Last-Event-Id Header → 后端可据此恢复（Phase 1 不实现恢复，直接推送最新）
    - 初始退避 1s，最大 30s

过滤规则:
  后端根据 query param `plugin_id` 过滤事件:
    - task:started/progress/completed/failed  → 只推送给 task.source == plugin_id 的插件
    - asset:created                           → 全局广播（所有插件可见，用于素材发现）
    - asset:deleted                           → 全局广播
    - plugin:enabled/disabled                 → 只推送给被启用/禁用的插件
    - scan:completed                          → 全局广播

Rust 侧实现骨架:
  async fn events_handler(
      Query(params): Query<HashMap<String, String>>,
  ) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
      let plugin_id = params.get("plugin_id").cloned();
      let rx = EVENT_BUS.subscribe();  // tokio::sync::broadcast::Receiver
      let stream = async_stream::stream! {
          loop {
              // 每 30s 心跳
              tokio::select! {
                  msg = rx.recv() => {
                      match msg {
                          Ok(event) => {
                              // 过滤: 只发匹配 plugin_id 的事件
                              if should_deliver(&event, &plugin_id) {
                                  yield Ok(Event::default()
                                      .event(event.event_type)
                                      .data(serde_json::to_string(&event.payload).unwrap()));
                              }
                          }
                          Err(tokio::sync::broadcast::error::RecvError::Lagged(n)) => {
                              tracing::warn!(lagged = n, "SSE lagged");
                          }
                          Err(_) => break,
                      }
                  }
                  _ = tokio::time::sleep(Duration::from_secs(30)) => {
                      yield Ok(Event::default().event("heartbeat").data("{}"));
                  }
              }
          }
      };
      Sse::new(stream).keep_alive(
          axum::response::sse::KeepAlive::new()
              .interval(Duration::from_secs(15))
      )
  }
```

### 5.2 Logs 端点扩展（12-bottom-panel-logs 增量 — 2026-07-10 DOC SYNC #1）

> **架构决策**: ADR-002 (Axum) · ADR-007 (SSE) · ADR-015 (tracing)
> **实施状态**: 🟢 已实现（2026-07-10，4 端点 + 22 Rust contract test + LogsView 崩溃修复 Round 1+2+3 验证），Review 4.45/5.0 APPROVE

Logs Tab 通过 4 个端点消费服务端日志（GET 分页 / GET stream SSE / DELETE 清空 / GET 导出）。本节为权威定义。

```
/api/logs/
├── GET    /api/logs              → 历史日志查询（分页/过滤）
├── GET    /api/logs/stream       → SSE 实时流 (text/event-stream)
├── DELETE /api/logs              → 清空 ring buffer
└── GET    /api/logs/export       → 导出 JSON / Text
```

**SSE 协议规范**:

| 项目 | 值 |
|------|----|
| Content-Type | `text/event-stream` |
| Cache-Control | `no-cache` |
| X-Accel-Buffering | `no`（禁用 Nginx 缓冲） |
| 心跳 | `:heartbeat\n\n` 每 30s |
| event 类型 | `log`（新条目） / `clear`（清空通知） / `error`（订阅错误） |
| 广播容量 | `LOG_BROADCAST_CAPACITY = 1024` |
| 慢消费者 | 溢出 → emit `error` 事件（code=BROADCAST_LAGGED, skipped=N） |

**事件格式**:

```
event: log
id: 42
data: {"id":42,"timestamp":"2026-07-09T10:23:00Z","level":"info","source":"axum","message":"GET /api/v1/assets 200"}

:heartbeat
```

**前端订阅契约**:

```typescript
// 复用 09 已有 sse-bridge（src/shared/sse-bridge.ts）
const bridge = getSseBridge();
const unsubscribe = bridge.subscribe<LogEntry>('log', (entry) => {
  // entry: LogEntry
});
// 卸载时调用 unsubscribe
```

**API 入口唯一性**:
- 前端所有 API 调用必须通过 `src/shared/api-client.ts` 发起，不直接在组件中 `fetch`
- SSE 入口通过 `src/shared/sse-bridge.ts` 订阅，不直接 `new EventSource(url)`

### 5.3 tracing Layer 模式（12-bottom-panel-logs 增量 — 2026-07-10 DOC SYNC #1）

> **复用模式**: 09-model-management 的 broadcast::channel + 07-diagnostic-feedback 的 ring buffer

Logs Tab 的后端核心是**自定义 tracing Layer**，拦截所有 `tracing` 事件并写入 ring buffer + broadcast 通道。零侵入：业务模块继续使用 `tracing::info!/warn!/error!` 宏，无需手动调用日志 API。

**架构图**:

```
业务模块: tracing::info!(...)
   ↓ (event)
tracing-subscriber registry
   ↓
┌─────────────────────────┐         ┌──────────────────────┐
│ EnvFilter (RUST_LOG)    │         │ LogsLayer (自定义)    │
│ 控制级别                 │         │ Subscriber impl      │
└─────────────────────────┘         └──────────┬───────────┘
                                                ↓ on_event
                                  ┌─────────────┴─────────────┐
                                  ↓                           ↓
                          ring buffer (Mutex)       broadcast::Sender
                          VecDeque<LogEntry>        (cap=1024)
                          容量 10K FIFO             ↓
                                                  /api/logs/stream
                                                  (SSE 多客户端)
```

**关键实现要点**:

1. **拦截 sync context**: Layer 必须实现 `Subscriber` trait 的 `on_event`，但**不能在 async 上下文**中持有 Mutex（防跨 await 锁）。用 `tokio::task::block_in_place` + `parking_lot::Mutex`（blocking_lock）。

```rust
// 关键伪代码（src-tauri/src/utils/logs_layer.rs）
impl<S: Subscriber> Subscriber for LogsLayer<S> {
    fn on_event(&self, event: &Event<'_>, ctx: Context<'_, S>) {
        let entry = LogEntry::from_event(event);
        // 1. 写 ring buffer（同步、阻塞锁）
        tokio::task::block_in_place(|| {
            let mut buf = self.buffer.lock();
            if buf.len() >= self.capacity {
                buf.pop_front();
            }
            buf.push_back(entry.clone());
        });
        // 2. 广播（异步不阻塞）
        let _ = self.broadcaster.send(entry);
    }
}
```

2. **LogSource 映射**: 从 `tracing::Metadata::target()` 推断业务源（axum/scanner/db/asset/plugin/aigc/http/diagnostic/sse/workbench）。

```rust
fn derive_source(target: &str) -> LogSource {
    match target {
        t if t.starts_with("axum") => LogSource::Axum,
        t if t.starts_with("scanner") => LogSource::Scanner,
        t if t.starts_with("db") => LogSource::Db,
        // ...
        _ => LogSource::Unknown,
    }
}
```

3. **广播溢出处理**: `broadcast::channel(1024)` 容量满后，旧消息被驱逐；订阅方用 `RecvError::Lagged(n)` 检测丢失并 emit `error` 事件给 SSE 客户端。

**INV-LOGS-01**: ring buffer 容量固定 10K，FIFO 淘汰；next_id 单调递增但**不持久化**（进程重启归零）。
**INV-LOGS-02**: broadcast 容量固定 1024，慢消费者被踢不阻塞生产者。
**INV-LOGS-03**: Layer 拦截的所有事件**必须**包含 `target` 和 `level` 字段（Validation 422001/422002）。

### 5.4 前端事件分发（SSE → EventTarget）

```
SSE 连接层 (api-client.ts 内部):
  - 全局共享一个 EventSource 连接到 /api/v1/events/plugin?plugin_id={current}
  - 插件切换时断开旧连接，创建新连接（不同 plugin_id）
  - 连接失败 → 自动重连（EventSource 内建）

events.ts 分发层:
  - 基于 window EventTarget 的本地事件总线
  - SSE 收到事件 → 解析 JSON payload → dispatch 给本地 eventBus
  - 插件通过 addEventListener('task:completed', handler) 订阅

桥梁流程:
  Rust broadcast → /api/v1/events/plugin SSE endpoint
    → EventSource.onmessage
    → 解析 event e: { type, data }
    → eventBus.dispatchEvent(new CustomEvent(e.type, { detail: e.data }))
```

### 5.5 接口

```typescript
const eventBus = new EventTarget();

// 订阅
function onTaskCompleted(callback: (taskId: string, result: TaskResult) => void): () => void {
  const handler = (e: CustomEvent) => callback(e.detail.taskId, e.detail.result);
  eventBus.addEventListener('task:completed', handler);
  return () => eventBus.removeEventListener('task:completed', handler);
}

function onAssetCreated(callback: (asset: Asset) => void): () => void {
  const handler = (e: CustomEvent) => callback(e.detail);
  eventBus.addEventListener('asset:created', handler);
  return () => eventBus.removeEventListener('asset:created', handler);
}
```

### 5.6 事件清单

| 事件名 | 触发时机 | payload |
|--------|----------|---------|
| `task:started` | 任务开始执行 | `{ taskId }` |
| `task:progress` | 任务进度更新 | `{ taskId, progress, message }` |
| `task:completed` | 任务完成 | `{ taskId, result }` |
| `task:failed` | 任务失败 | `{ taskId, error }` |
| `asset:created` | 新资产入库 | `Asset` 对象 |
| `scan:completed` | 扫描完成 | `{ mountId, totalFiles, newFiles }` |
| `log:new` *(12 增量)* | 新日志条目 | `LogEntry` 对象（来自 SSE 广播） |
| `log:cleared` *(12 增量)* | 日志清空 | `{ clearedAt, previousCount }` |

---

## 6. Hooks 设计

### 6.1 useAssets

```typescript
function useAssets(filter: AssetFilter): {
  assets: Asset[];
  total: number;
  loading: boolean;
  error: Error | null;
  refetch: () => void;
  loadMore: () => void;  // 分页加载
}
```

### 6.2 useTasks

```typescript
function useTasks(pluginId?: string): {
  tasks: AigcTask[];
  submit: (req: CreateTaskRequest) => Promise<string>;
  cancel: (taskId: string) => Promise<void>;
  subscribe: (taskId: string, onProgress: (p: TaskProgress) => void) => () => void;
}
```

### 6.3 useTags

```typescript
function useTags(categoryKey?: string): {
  categories: TagCategory[];  // 维度树
  tags: Tag[];                // 标签值
  addTagToAsset: (assetId: number, tagId: number) => Promise<void>;
  removeTagFromAsset: (assetId: number, tagId: number) => Promise<void>;
}
```

### 6.4 usePlugin

```typescript
function usePlugin(): {
  config: Record<string, unknown>;
  updateConfig: (partial: Record<string, unknown>) => Promise<void>;
  id: string;
  enabled: boolean;
}
```

---

## 7. 可复用组件设计

### 7.1 AssetPicker

```
Props:
  - multiple: boolean              # 多选模式
  - filter: AssetFilter            # 初始筛选条件
  - onSelect: (assets: Asset[]) => void
  - onClose: () => void

行为:
  弹窗模式，展示资产网格，支持搜索、筛选、分页
  插件点击"选择" → 触发 onSelect(选中的资产列表)
  用于: 剧本创作台选择角色图、视频编辑器选择素材
```

### 7.2 TagSelector

```
Props:
  - categories: string[]           # 要展示的维度 keys
  - selected: number[]             # 已选标签 IDs
  - onChange: (tags: number[]) => void
  - scope: string                  # 过滤的 scope

行为:
  多维度标签筛选面板
  左侧维度列表，右侧该维度下的标签值
  用于: 资产浏览页的筛选栏、插件内部的资产筛选
```

### 7.3 TaskProgressCard

```
Props:
  - taskId: string
  - compact?: boolean              # 紧凑模式（只显示百分比）

行为:
  订阅指定 taskId 的 SSE 事件
  显示进度条 + 状态文案
  任务完成/失败时显示最终结果
  失败时有"重试"按钮
```

---

## 8. 类型定义（types/）

类型文件与 Rust 后端的 DTO 保持 1:1 对齐，编译时通过 serde 生成的 JSON Schema 校验一致性。

```
asset.ts:   Asset, AigcMeta, AssetFilter, AssetType, ScanProgress
task.ts:    AigcTask, CreateTaskRequest, TaskResult, TaskProgress, TaskEvent
tag.ts:     Tag, TagCategory, AssetTag
plugin.ts:  PluginManifest, PluginInfo, PluginPermission
```

---

## 9. tsconfig 配置

```json
{
  "compilerOptions": {
    "paths": {
      "@shared/*": ["./src/shared/*"]
    }
  }
}
```

插件中引用：
```typescript
import { useAssets } from '@shared/hooks/useAssets';
import { AssetPicker } from '@shared/components/AssetPicker';
import type { Asset, AigcTask } from '@shared/types';
```

---

## 10. 错误处理

共享模块中的 API 调用错误统一通过 `ApiRequestError` 抛出：

```typescript
class ApiRequestError extends Error {
  code: number;       // 错误码（如 301002）
  severity: string;   // 错误级别（critical/error/warning/info）
  status: number;     // HTTP 状态码
  requestId: string;  // 请求 ID（用于日志关联）
}
```

插件捕获后可以选择展示 Toast、日志记录、或忽略（根据 severity）。

---

## 11. 状态管理边界（Zustand / React Query / Hook）

前端状态分三层，各司其职：

| 层级 | 工具 | 存储内容 | 示例 |
|------|------|----------|------|
| **全局 UI 状态** | Zustand | 跨组件共享的 UI 状态，不需要持久化到后端 | 侧边栏折叠、当前主题、用户选择的语言 |
| **服务端数据缓存** | React Query (`@tanstack/react-query`) | 从后端 API 获取的数据，自动缓存/失效/后台刷新 | 资产列表、标签维度树、任务列表、AI 服务列表 |
| **组件临时状态** | `useState` / `useReducer` | 单个组件或小范围的状态 | 表单输入值、弹窗开关、搜索关键词 |

**原则**:
- 不要用 Zustand 存服务端数据 — 缓存失效逻辑交给 React Query
- 不要用 React Query 存 UI 状态 — 它不是状态管理器
- Hook 内部状态不要暴露给其他不相关的组件

---

## 12. 代码实现路径（01-scaffold-foundation + 10-app-shell 交付）

| 文件 | 职责 | 状态 |
|------|------|:--:|
| `src/shared/api-client.ts` | ApiClient 门面 — fetch 封装（get/post/put/patch/delete）+ EventSource + 超时 + 错误处理 | 🟢 |
| `src/shared/events.ts` | EventBus — SSE 连接管理 + CustomEvent 分发 + EventSourceManager 单例 | 🟢 |
| `src/shared/types/common.ts` | ApiResponse\<T\> 泛型接口 | 🟢 |
| `src/shared/types/plugin.ts` | PluginInfo / PluginManifest / ToggleRequest 等插件类型 | 🟢 |
| `src/shared/types/index.ts` | 类型统一导出 | 🟢 |
| `src/shared/types/workbench.ts` | Workbench 领域模型（ModuleDef, Tab, SplitNode, DropZone 等 6 大类型） | 🟢 (10-app-shell) |
| `src/shared/types/workbench-events.ts` | Workbench CustomEvent 类型定义 | 🟢 (10-app-shell) |
| `src/shared/stores/layoutStore.ts` | Zustand 5 — 布局几何状态 + 响应式断点（10-app-shell 扩展） | 🟢 |
| `src/shared/stores/pluginStore.ts` | Zustand 5 — 插件列表 + 菜单项 + 启用/禁用 actions + selectors | 🟢 |
| `src/shared/stores/workbenchStore.ts` | Zustand 5 — Tab/分屏树/DnD 状态（~625 行核心逻辑） | 🟢 (10-app-shell) |
| `src/shared/stores/panelStore.ts` | Zustand 5 — 面板内 Tab 切换状态 | 🟢 (10-app-shell) |
| `src/shared/stores/moduleRegistryStore.ts` | Zustand 5 — 模块注册表（Map-based） | 🟢 (10-app-shell) |
| `src/shared/hooks/useHealth.ts` | React Hook — GET /api/v1/health 轮询 | 🟢 |
| `src/shared/hooks/usePlugin.ts` | React Hook — 封装插件列表/详情/toggle/rescan API | 🟢 |
| `src/shared/hooks/useResponsive.ts` | React Hook — matchMedia 响应式断点监听 | 🟢 (10-app-shell) |
| `src/shared/hooks/useDragTab.ts` | React Hook — Tab 拖拽逻辑封装 | 🟢 (10-app-shell) |
| `src/shared/hooks/useWorkbenchShortcuts.ts` | React Hook — Workbench 快捷键绑定 | 🟢 (10-app-shell) |
| `src/shared/utils/dropZone.ts` | 九宫格落点计算（computeDropZone + normalizeZone） | 🟢 (10-app-shell) |

> **注**: 设计文档中的 `useAssets`/`useTasks`/`useTags` hooks 和 `AssetPicker`/`TagSelector`/`TaskProgressCard` 组件依赖后续阶段的后端 API（资产管理/任务队列/标签系统），将在对应阶段实施。

## 12a. 诊断反馈模块 (`src/support/`)

> **实施状态**: 🟢 已实现 — 07-diagnostic-feedback 完成（Review 8.875/10 APPROVED，tsc 0 errors + vitest 62/62 + cargo test 21/21）。

### 12a.1 架构概览

诊断反馈系统是平台级的异常诊断与反馈机制，三层分离：

```
src/support/feedback.ts           — 纯数据层：类型定义 + 环形缓冲 + 诊断包构建/序列化
src/support/feedbackNotifier.ts   — 行为层：错误归一化 + 通知 + 全局捕获安装
src/components/ErrorBoundary.tsx  — 视图层：React ErrorBoundary + Fallback UI
```

### 12a.2 核心数据结构

**FeedbackIncident（事故记录）**:
- `timestamp`: ISO 8601 时间戳（自动附加，不可由调用方指定）
- `level`: `'error' | 'warning' | 'info'`
- `source`: `'api' | 'react' | 'unhandledrejection' | 'manual'`
- `method?` / `url?` / `status?` / `code?`: API 错误上下文
- `message`: 用户可读消息
- `stack?` / `requestId?`: 调试信息

**FeedbackBundle（诊断包）**:
- `app` / `version` / `generated_at` / `incident_count` / `incidents[]`

### 12a.3 环形缓冲

| 属性 | 值 |
|------|-----|
| 存储方式 | 内存数组 `recentIncidents[]` |
| 容量上限 | 20 条 |
| 淘汰策略 | FIFO（第 21 条写入时 `shift()` 移除最早） |
| 写入复杂度 | O(1) |

**去重 Map**:
- `recentShown: Map<string, number>` — key = `${method}:${url}:${status}`
- 去重窗口：3000ms（相同 key 3 秒内只弹一次 toast）
- GC 策略：异步清理距今 > 5000ms 的条目
- Map 上限：50 条

### 12a.4 错误归一化管道

```
触发源:
  ApiClient catch (ApiRequestError)  → reportApiError()
  React ErrorBoundary componentDidCatch → reportReactError()
  window.onerror                    → reportReactError()
  window.unhandledrejection         → reportUnhandledRejection()
  手动调用 reportApiError(err, { silent: true })

归一化 (normalizeApiError):
  ├── status=0 + requestId="timeout"        → level="warning", "请求超时，请检查网络或稍后重试"
  ├── status=0 + requestId="network-error"  → level="error", "无法连接后端服务，请确认后端已启动"
  └── status >= 400                          → level="error"(5xx) / "warning"(4xx), 原始消息

通知:
  去重检查 → sonner toast（error="请求失败" / warning="操作未完成"）+ "复制诊断" action

诊断:
  "复制诊断" onClick → buildFeedbackBundle() → serializeBundleToText()
    → navigator.clipboard.writeText()
```

### 12a.5 ApiClient 回调注入

ApiClient 不直接 import feedback 模块，通过 `onApiError` 回调注入解耦：

```typescript
// ApiClientConfig 新增字段
export interface ApiClientConfig {
  // ... 现有字段 ...
  onApiError?: (error: ApiRequestError, ctx: { method: string; url: string }) => void;
}

// main.tsx 启动时注入
apiClient.config.onApiError = (error, ctx) => {
  reportApiError(error, ctx);
};
```

**行为契约**:
- 在 `ApiClient.request()` 的 catch 块中、`throw` 之前调用
- 仅当 `onApiError !== undefined` 且错误为 `ApiRequestError` 实例时
- 不吞异常：调用后继续 `throw apiError`
- 零循环依赖：ApiClient 不 import feedback 模块
- 测试时不注入 `onApiError`，行为完全不变

### 12a.6 ErrorBoundary 双层架构

| 层级 | 包裹位置 | 职责 |
|------|---------|------|
| **路由级** | 每个 `<Route>` 组件 | 隔离单路由崩溃影响面，显示 `ErrorFallback`（"页面遇到问题" + "复制诊断" + "重试"） |
| **全局兜底** | `main.tsx` 中包裹 `<App>` | 捕获 Layout 层级错误，显示 `GlobalErrorFallback`（全屏居中 + "应用遇到问题" + "重新加载"） |

### 12a.7 文件清单

| 文件 | 职责 | 状态 |
|------|------|:--:|
| `src/support/feedback.ts` | FeedbackIncident / FeedbackBundle 类型 + 环形缓冲 + 去重 Map + build/serialize | 🟢 |
| `src/support/feedbackNotifier.ts` | normalizeApiError + reportApiError/reportReactError/reportUnhandledRejection + installGlobalErrorCapture + toast | 🟢 |
| `src/components/ErrorBoundary.tsx` | ErrorBoundary Class Component + ErrorFallback + GlobalErrorFallback + CopyDiagnosticButton | 🟢 |
| `src/shared/api-client.ts` | 增强：`onApiError` config + catch 块调用 | 🟢 |
| `src/main.tsx` | 增强：全局 ErrorBoundary + installGlobalErrorCapture + onApiError 注入 | 🟢 |
| `src-tauri/src/utils/error.rs` | 增强：`handle_json_rejection()` → 422 + field details | 🟢 |
| `src/support/__tests__/feedback.test.ts` | ring buffer / dedup / buildBundle 单元测试 (8 tests) | 🟢 |
| `src/support/__tests__/feedbackNotifier.test.ts` | normalizeApiError / silent / toast 调用 单元测试 (8 tests) | 🟢 |
| `src/components/__tests__/ErrorBoundary.test.tsx` | ErrorBoundary 渲染 + fallback 行为 (7 tests) | 🟢 |
| `src/pages/DiagnosticTestPage.tsx` | 诊断测试页面：7 个测试场景（网络不可达/超时/HTTP 500/422/React 错误/unhandledrejection/去重）+ ErrorBoundary 隔离区 + 诊断缓冲查看器 | 🟢 |
| `src/pages/NotFoundPage.tsx` | 404 页面：FileQuestion 图标 + "页面未找到" + "返回首页"按钮（替代 Navigate 重定向） | 🟢 |
| `src/components/layout/Sidebar.tsx` | 增强：新增"诊断"菜单项（Bug 图标，链接 `/diagnostic-test`） | 🟢 |
| `.codebuddy/agents/bug-triage.md` | Bug Triage Agent：5 步流水线（解析 → 编号 → 复现 → 截图 → 报告） | 🟢 |
| `AGENTS.md` | 增强：注册 bug-triage agent | 🟢 |

### 12a.8 Invariants

| # | Invariant | 验证 |
|---|-----------|------|
| I1 | 环形缓冲 ≤ 20 条 | 单元测试连续写入 50 条 → 断言 length === 20 |
| I2 | 去重窗口 3000ms 严格执行 | 单元测试 `vi.useFakeTimers()` + `vi.setSystemTime()` |
| I3 | 诊断包不含敏感信息（token/password/key/secret） | 代码审查 + 测试断言序列化输出不含敏感词 |
| I4 | 后端 500 不泄露内部信息（Info 级别固定 "Internal server error"） | Rust 单元测试 |
| I5 | ErrorBoundary 不阻断应用可用性（路由级隔离） | 组件测试验证 fallback 渲染 + 其他路由可用 |

## 13. Phase 范围

| 功能 | Phase 1 | 说明 |
|------|---------|------|
| api-client 核心 | ✅ | |
| events 事件总线 | ✅ | |
| useAssets / useTasks / useTags | ✅ | |
| usePlugin | ✅ | |
| AssetPicker 组件 | ✅ | |
| TagSelector 组件 | ✅ | |
| TaskProgressCard 组件 | ✅ | |
| 类型定义 | ✅ | |
| 更多 UI 组件 | Phase 2 | TaskForm、ModelSelector、ProviderConfigForm |
| SDK 文档生成 | Phase 2 | TypeDoc 自动生成 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-10 | DOC SYNC #1 (12-bottom-panel-logs + 18-diagnostic-issues-api)：新增 §5.2 Logs 端点扩展（4 端点规范 + SSE 协议 + broadcast cap=1024）+ §5.3 tracing Layer 模式（LogsLayer 拦截 on_event + 同步 Mutex 模式 + LogSource 映射 + 3 INV-LOGS）+ §5.6 事件清单追加 `log:new` / `log:cleared`；版本号 alpha.19 → alpha.23 |
| 2026-07-06 | DOC SYNC #5 (10-app-shell Implement 后)：§12 代码实现路径表新增 8 个文件（workbenchStore/panelStore/moduleRegistryStore + workbench.ts/workbench-events.ts + useResponsive/useDragTab/useWorkbenchShortcuts + dropZone.ts）；实施状态更新为含 10-app-shell（215/216 测试通过）；版本号 alpha.10 → alpha.19 |
| 2026-07-06 | DOC SYNC #4 (07-diagnostic-feedback E2E 验收后)：§12a.7 文件清单新增 5 个文件（DiagnosticTestPage + NotFoundPage + Sidebar 增强 + bug-triage agent + AGENTS.md 注册）；实施状态更新为含 E2E 验收 |
| 2026-07-06 | DOC SYNC #3 (07-diagnostic-feedback)：实施状态更新（vitest 62/62 + cargo test 21/21）；新增 §12a 诊断反馈模块（架构概览、数据结构、环形缓冲、归一化管道、ApiClient 回调注入、ErrorBoundary 双层架构、文件清单 9 文件、5 项 Invariants） |
| 2026-07-06 | DOC SYNC #2：实施状态更新为 🟢 已实现；新增 §12 代码实现路径表（9 个文件）；标注 useAssets/useTasks/useTags 等依赖后续阶段的 hooks 将在对应阶段实施 |
| 2026-06-13 | 初始版本 |
