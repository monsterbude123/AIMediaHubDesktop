# Design: 12-bottom-panel-logs

> **Change**: 12-bottom-panel-logs | **阶段**: 5 Plan | **日期**: 2026-07-09
> **能力 ID**: `log-viewer`（BottomPanel「日志」Tab 完整实现）
> **协调来源**: 11-bottom-panel-shared（5 Tab 共享 `TabDataSource<T>` 抽象）
> **关联**: [proposal.md](proposal.md) · [specs/log-viewer/spec.md](specs/log-viewer/spec.md) · [contracts/](contracts/) · [tasks.md](tasks.md) · [closure-checklist.md](closure-checklist.md)

---

## 0. 范围与去重声明

> **DELTA ONLY** — 本文仅声明本 change 相对已有架构的**增量技术决策**。架构背景（tracing / Axum / SSE / 5 Store / panelStore）请直接引用 ARCHITECTURE.md / ADR / 上游模块文档，不复制粘贴。

**本 change 新增的决策维度**（不与上游冲突）:

| 维度 | 新增决策（D1~D7） | 上游引用（不重复） |
|------|------------------|------------------|
| D1: Rust 日志收集路径 | 自定义 `tracing-subscriber::Layer` | ADR-015 (tracing) + [01-scaffold-foundation/src-tauri/src/utils/tracing_init.rs](../../../archive/done/01-scaffold-foundation/src-tauri/src/utils/tracing_init.rs) |
| D2: 日志存储 | 内存 ring buffer（不持久化） | [archive/done/07-diagnostic-feedback/contracts/domain-models.md §B ring buffer 模式](../../../archive/done/07-diagnostic-feedback/contracts/domain-models.md) 复用 |
| D3: SSE 推送 | `tokio::sync::broadcast` + Axum SSE handler | [modules/05-shared-module.md §5.1 SSE 端点规范](../../modules/05-shared-module.md) + [src-tauri/src/api/events.rs](../../../src-tauri/src/api/events.rs) 复用 |
| D4: 前端订阅 | sse-bridge.ts 复用 09-model-management 已有 | [09-model-management/contracts/event-contracts.md §4](../../../09-model-management/contracts/event-contracts.md) |
| D5: 虚拟滚动 | react-virtuoso | 新引入（项目首次使用） |
| D6: 过滤状态 | `logFilterStore` Zustand 独立 Store | [src/shared/stores/panelStore.ts](../../../src/shared/stores/panelStore.ts) 模式复用 |
| D7: 5 Tab 共享抽象 | `TabDataSource<T>` 抽象 + LogsDataSource 实现 | 11 协调 change Intake 已声明，本 change 首次落定 |

**复用上游架构**（不重复定义，引用路径即可）:

| 复用项 | 上游位置 | 复用方式 |
|--------|---------|---------|
| Axum Router 注册模式 | [src-tauri/src/api/mod.rs](../../../src-tauri/src/api/mod.rs) | `.merge(logs::router(state.clone()))` |
| AppError 错误码体系 | [src-tauri/src/utils/error.rs](../../../src-tauri/src/utils/error.rs) | 422xxx 系列扩展 |
| ApiResponse 包装 | [src-tauri/src/models/](../../../src-tauri/src/models/) | `{success, data, request_id}` 格式 |
| ApiClient 封装 | [src/shared/api-client.ts](../../../src/shared/api-client.ts) | `fetchJson<T>()` + SSE |
| panelStore 只读 | [src/shared/stores/panelStore.ts](../../../src/shared/stores/panelStore.ts) | `usePanelStore(s => s.activeBottomPanelTab)` |
| 5 Store 拆分策略 | [docs/adr.md ADR-020](../../../docs/adr.md) | `logFilterStore` 与 panelStore 隔离 |
| tracing-subscriber | [docs/adr.md ADR-015](../../../docs/adr.md) | 已声明 `tracing = "0.1"` + `tracing-subscriber` |

---

## 1. 关键决策（方案对比 + 选型理由）

> 严格门禁: 每个决策必须 ≥ 2 个对比方案 + 性能/复杂度/社区维度对照 + 选定 + 理由。

### D1: Rust 日志收集路径 — 自定义 tracing Layer

| 方案 | 复杂度 | 侵入性 | 性能 | 与 ADR-015 对齐 | 选定 |
|------|:------:|:------:|:----:|:---------------:|:----:|
| **A: 自定义 `tracing_subscriber::Layer`**（包装现有 default subscriber） | 🟡 中 | 🟢 零侵入（业务代码继续 `tracing::info!()`） | 🟢 拦截开销 < 1μs | ✅ 完全对齐 | ✅ |
| B: 替换为自定义全局 Logger trait（放弃 tracing） | 🔴 高 | 🔴 全模块需改写 | 🟢 直接调用 | ❌ 违反 ADR-015 | ❌ |
| C: 用 `log` crate facade + 自定义 logger | 🟢 低 | 🟡 中（与 tracing 双栈） | 🟢 | ❌ 偏离 ADR-015 | ❌ |

**选定**: A
**理由**:
- 业务模块（02/07/09/03）已统一用 `tracing::info!(target: "scanner", ...)` 注入；本 change **零业务代码改动**
- 复用 01-scaffold-foundation 已有的 `tracing_init.rs`，本 change 仅追加 `LogsLayer` 到 `registry().with(...)`
- Layer 拦截是 sync context，必须用 `blocking_lock()`（避免 tokio 调度死锁）— 在 domain-models §6.4 已明确

### D2: 日志存储 — 内存 ring buffer（不持久化）

| 方案 | 容量上限 | 重启后 | 写性能 | 读性能 | 与 spec §4 I1 对齐 | 选定 |
|------|:--------:|:------:|:------:|:------:|:------------------:|:----:|
| **A: 内存 ring buffer** (`Arc<Mutex<VecDeque<LogEntry>>>`) | 10K (可配 1K~100K) | ❌ 清零 | 🟢 O(1) push | 🟡 O(n) query | ✅ 完全对齐 | ✅ |
| B: SQLite 落盘 + ring buffer | 无上限 | ✅ 保留 | 🟡 事务开销 | 🟢 索引查询 | ❌ 违反 Out of Scope §1 | ❌ |
| C: moka 内存缓存（ADR-017） | 10K | ❌ 清零 | 🟢 异步友好 | 🟢 TTL | ❌ moka 是 cache 不是 log；无 FIFO | ❌ |

**选定**: A
**理由**:
- spec §1.4 Out of Scope §1 明确**不做持久化**（重启后清零）
- VecDeque 提供原生 FIFO + O(1) pop_front + O(1) push_back（满足性能预算）
- Arc<Mutex<...>> 是 Tokio 多线程安全选择；性能瓶颈在 SSE 推送不在 buffer 操作（criterion 预估 push < 1μs）
- 复用 07-diagnostic-feedback ring buffer 模式（domain-models §3.5 已对比）

### D3: SSE 推送 — tokio::sync::broadcast + Axum SSE

| 方案 | 广播能力 | 慢消费者处理 | 多客户端 | 心跳 | 与 09 SSE 对齐 | 选定 |
|------|:--------:|:------------:|:--------:|:----:|:--------------:|:----:|
| **A: `tokio::sync::broadcast` + Axum SSE** | ✅ 多订阅者 | ✅ `RecvError::Lagged` 单独计数 | ✅ 独立 | ✅ 30s | ✅ 完全对齐 | ✅ |
| B: 单条 SSE 通道（mpsc） | ❌ 1 订阅者 | ❌ | ❌ | ✅ | ❌ 09 用 broadcast | ❌ |
| C: WebSocket | ✅ | 🟡 需手动实现 | ✅ | ❌ ping/pong | ❌ 09 用 SSE | ❌ |

**选定**: A
**理由**:
- modules/05-shared-module.md §5.1 已定义 SSE 端点规范（heartbeat 30s + event/data 格式 + 重连）
- broadcast channel per-receiver 独立计数（多客户端其中一个慢不影响其他）
- 容量 1024 + Lagged 错误事件 → 客户端有明确反馈（UI 显示「⚠️ 跳过 N 条」+ 提示刷新）
- WebSocket 不必要：日志是单向流，SSE 语义更贴切

### D4: 前端订阅 — sse-bridge.ts 复用

| 方案 | 抽象层级 | 复用度 | 与 09 对齐 | 选定 |
|------|:--------:|:------:|:----------:|:----:|
| **A: 复用 sse-bridge.ts CustomEvent dispatch** | 🟢 高（统一事件总线） | ✅ 直接复用 | ✅ | ✅ |
| B: 直接 `new EventSource('/api/logs/stream')` | 🟡 低 | ❌ 重复造轮子 | ❌ | ❌ |
| C: WebSocket 自管理 | 🟡 低 | ❌ | ❌ | ❌ | ❌ |

**选定**: A
**理由**:
- 09-model-management 已落定 sse-bridge（`bridge.subscribe<LogEntry>('log', onUpdate)`）
- LogsView 仅消费 `bridge.subscribe('log', ...)` + `bridge.subscribe('clear', ...)` + `bridge.subscribe('error', ...)`
- CustomEvent dispatch 与 module:open / workbench:* 等事件隔离（不污染现有总线）

### D5: 前端虚拟滚动 — react-virtuoso

| 库 | API 简洁度 | 10K 渲染性能 | 动态高度 | 反向滚动 | bundle 大小 | 社区 | 选定 |
|---|:----------:|:------------:|:--------:|:--------:|:-----------:|:---:|:----:|
| **react-virtuoso** | 🟢 简洁 | 🟢 60 FPS | ✅ 原生 | ✅ `followOutput` 内置 | 🟢 30KB | 🟢 7.6k stars | ✅ |
| react-window | 🟡 中等 | 🟢 60 FPS | ❌ 需 fixedSize | ❌ 需 hack | 🟢 12KB | 🟢 14.5k stars | 🟡 |
| @tanstack/react-virtual | 🟡 中等 | 🟢 60 FPS | ✅ | 🟡 需手动 | 🟢 15KB | 🟢 5.3k stars | 🟡 |
| 自实现 (IntersectionObserver) | 🔴 高 | 🟡 需精细调优 | ✅ | 🟡 | 🟢 0KB | — | ❌ |

**选定**: react-virtuoso
**理由**:
- `followOutput="auto"` + `atBottomStateChange` 事件**原生支持**自动滚动+滚顶暂停（B9 BDD Scenario 3 关键交互）
- 10K 条渲染 FPS ≥ 55 验证（spec §4 I3）
- bundle 30KB 一次性成本可接受（项目已有 30+ 依赖）
- API 简洁：`Virtuoso data={entries} itemContent={(i, e) => <Row entry={e} />}`

### D6: 过滤状态 — 独立 `logFilterStore` Zustand Store

| 方案 | 与 panelStore 关系 | 重渲染范围 | 选定 |
|------|:------------------:|:----------:|:----:|
| **A: 独立 `logFilterStore`** | 🟢 只读 panelStore | 🟢 仅 LogsView 组件订阅 | ✅ |
| B: 合并到 panelStore | 🟡 同 Store | 🔴 5 Tab 全部受影响 | ❌ |
| C: 用 useState 局部状态 | 🟡 | 🟢 | 🟡 但失去跨组件共享（如果未来加 LogFilterBar 拆分组件则需重构） |

**选定**: A
**理由**:
- ADR-020「5 Store 拆分策略」已明确：按职责拆分避免交叉重渲染
- `logFilterStore` 字段（level/sources/text/autoScroll）只被 LogsView 内部消费，与 panelStore 几何/Tab 状态无关联
- spec §1.4 I5 明确「panelStore 只读不写」 — 独立 Store 进一步隔离写权限

### D7: 5 Tab 共享抽象 — `TabDataSource<T>` 抽象 + LogsDataSource 实现

| 方案 | 抽象层级 | 13/14/15/16 复用 | 选定 |
|------|:--------:|:----------------:|:----:|
| **A: `TabDataSource<T>` 抽象 + 本 change 提供 LogsDataSource** | 🟢 11 协调 change 落定 | ✅ 直接复用 | ✅ |
| B: 各 Tab 各自实现（无抽象） | 🔴 低 | ❌ 5 Tab 重复 | ❌ |
| C: React Context Provider | 🟡 中 | 🟡 需手动传递 | ❌ |

**选定**: A
**理由**:
- 11 协调 change 已声明 5 Tab 共享数据订阅抽象（`TabDataSource<T>` 包含 fetch / subscribe / clear?）
- 本 change 是首个具体实现，13/14/15/16 各自实现时直接复用类型
- 抽象定义由 11 协调 change contract-writer 落定；本 change 仅提供 Logs 端实现

---

## 2. 架构图

### 2.1 端到端数据流

```
═══════════════════════════════════════════════════════════════════════
                          Rust Backend
═══════════════════════════════════════════════════════════════════════

  业务模块                          LogsLayer                LogsBufferState
  ┌──────────────┐                  (tracing                  ┌────────────────┐
  │ 02 scanner   │ ─┐               Layer 实现)               │ Arc<Mutex<     │
  │ 03 task queue│  │                                          │   VecDeque<    │
  │ 07 diagnostic│ ─┼──→ tracing::info!() ──→ 拦截 ──→ push ──→│   LogEntry>    │
  │ 09 model scan│  │                  │              │       │ (10K, FIFO)    │
  │ 10 workbench │ ─┘                  │              │       └────────┬───────┘
  └──────────────┘                     │              │                │
                                       │              ▼                │
                                       │     ┌─────────────────┐      │
                                       │     │ broadcast::     │      │
                                       │     │ Sender<Arc<     │      │
                                       │     │   LogEntry>>    │      │
                                       │     │ cap=1024        │      │
                                       │     └────────┬────────┘      │
                                       │              │               │
                                       ▼              ▼               ▼
                              ┌──────────────────────────────────────────────┐
                              │  Axum Handlers                              │
                              │  GET    /api/logs              (history)     │
                              │  GET    /api/logs/stream       (SSE)        │
                              │  DELETE /api/logs              (clear)       │
                              │  GET    /api/logs/export       (json/text)   │
                              └────────────────────┬─────────────────────────┘
                                                   │ HTTP + SSE
═══════════════════════════════════════════════════════════════════
                          Frontend (React)
═══════════════════════════════════════════════════════════════════

  ┌──────────────────────────────────────────────────────────────┐
  │ BottomPanelContent                                            │
  │  └─ if panelStore.activeBottomPanelTab === 'logs'            │
  │     └─ <LogsView initialEntries={...} />                     │
  │        ├─ <LogFilterBar> (level/sources/text/autoScroll)     │
  │        │   └─ useLogFilterStore (Zustand)                     │
  │        ├─ <LogList> (Virtuoso)                                │
  │        └─ <LogToolbar> (count + clear/export/copy)            │
  │                                                              │
  │  useLogStream()                                              │
  │    ├─ fetch initial via logsApi.get()                        │
  │    ├─ subscribe via getSseBridge().subscribe('log', ...)      │
  │    ├─ subscribe 'clear' → setEntries([])                     │
  │    ├─ subscribe 'error' → status='reconnecting'              │
  │    └─ reconnect on EventSource.onerror (3s backoff)          │
  └──────────────────────────────────────────────────────────────┘
                                │
                                ▼
  ┌──────────────────────────────────────────────────────────────┐
  │  sse-bridge.ts (复用 09)                                     │
  │    └─ EventSource('text/event-stream') ── dispatch ──→        │
  │       CustomEvent('logs:log' / 'logs:clear' / 'logs:error')  │
  └──────────────────────────────────────────────────────────────┘
```

### 2.2 模块依赖图

```
                 ┌──────────────────────┐
                 │  LogsView            │
                 │  (替换 LogsPlaceholder) │
                 └──────────┬───────────┘
                            │ 消费 (只读)
                            ▼
                 ┌──────────────────────┐
                 │  panelStore          │
                 │  activeBottomPanelTab│
                 └──────────────────────┘
                            │ 提供
                            ▼
                 ┌──────────────────────┐
                 │  useLogStream Hook   │
                 │  + logFilterStore    │
                 └──────┬───────┬───────┘
                        │       │
              fetch     │       │  subscribe
                        ▼       ▼
              ┌────────────┐  ┌─────────────────┐
              │ logsApi    │  │ sse-bridge.ts   │
              │ (api-client│  │ (09 复用)        │
              │  扩展)     │  └─────────┬───────┘
              └─────┬──────┘            │
                    │                   │
                    ▼                   ▼
              ┌─────────────────────────────────┐
              │  HTTP/SSE Backend               │
              │  GET /api/logs                  │
              │  GET /api/logs/stream (SSE)     │
              │  DELETE /api/logs               │
              │  GET /api/logs/export           │
              └─────────────┬───────────────────┘
                            │ 提供
                            ▼
              ┌──────────────────────┐    ┌──────────────────┐
              │  LogsBufferState     │◄──┤  LogsLayer       │
              │  (ring buffer 10K)   │    │  (tracing Layer) │
              └──────────────────────┘    └──────────────────┘
                                                     ▲
                                                     │ 拦截
                                          ┌──────────┴──────────┐
                                          │ tracing::info!()    │
                                          │ 业务模块 (02/07/09) │
                                          └─────────────────────┘
```

---

## 3. 模块拆分

### 3.1 Rust 端（src-tauri/src/services/logs/）

> **目录约定**: 业务服务统一放 `src-tauri/src/services/<module>/`，与 [src-tauri/src/services/scanner/](../../../src-tauri/src/services/scanner/) 一致。

```
src-tauri/src/services/logs/
├── mod.rs                  # 模块入口 + LogSource::from_target + 重新导出
├── buffer.rs               # LogsBufferState + LogsBufferConfig + SharedLogsBuffer
├── layer.rs                # LogsLayer (tracing Layer trait 实现) + SharedLogBroadcaster
├── filter.rs               # LogFilterParams + matches() + CSV 解析
├── events.rs               # LogClearEvent + LogErrorEvent
├── sensitive.rs            # 敏感字段过滤白名单
├── stream.rs               # get_logs_stream (Axum SSE handler)
├── handlers.rs             # 4 个 HTTP handler: get_logs / delete_logs / get_logs_export
└── data_source.rs          # LogsDataSource trait (Rust 镜像) + 落定实现

src-tauri/src/api/logs/
└── mod.rs                  # router() 函数 + 4 端点注册
```

### 3.2 React 端（src/components/bottom-panel/logs/）

> **目录约定**: 与 [src/components/bottom-panel/](../../../src/components/bottom-panel/) 一致（如存在），否则新建。

```
src/components/bottom-panel/logs/
├── LogsView.tsx            # 主组件（替换 LogsPlaceholder）
├── LogFilterBar.tsx        # 过滤栏（级别下拉 + 源多选 + 关键字 + 自动滚动）
├── LogList.tsx             # 虚拟滚动列表（react-virtuoso）
├── LogRow.tsx              # 单行渲染
├── LogToolbar.tsx          # 工具栏（计数 + 清空 + 导出 + 复制）
├── SseReconnectBanner.tsx  # SSE 断线横幅
├── useLogStream.ts         # EventSource 生命周期 + 自动重连
├── useLogFilter.ts         # logFilterStore selector helpers
├── logFilterStore.ts       # Zustand store
├── LogsDataSource.ts       # TabDataSource<LogEntry> 实现
├── types.ts                # LogEntry / LogLevel / LogSource 镜像
├── events.ts               # LogClearEvent / LogErrorEvent 镜像
├── index.ts                # barrel export
└── __tests__/
    ├── contract-logs.test.tsx     # T1-T9 (28 用例)
    ├── useLogStream.test.ts       # Hook 单元测试
    ├── logFilterStore.test.ts     # Store 单元测试
    └── LogsView.test.tsx          # 组件渲染测试
```

### 3.3 共享类型（src/shared/）

```
src/shared/
├── api-client.ts           # 扩展 logsApi: get / stream / delete / export
├── sse-bridge.ts           # 扩展 LOG_SSE_EVENTS 常量（复用 09 模式）
└── stores/panelStore.types.ts  # TabDataSource<T> 抽象定义（11 协调 change 落定）
```

### 3.4 AppState 扩展

```rust
// src-tauri/src/state.rs
pub struct AppState {
    pub db: SqlitePool,
    // ... 现有字段

    // 本 change 新增
    pub logs_buffer: SharedLogsBuffer,
    pub logs_broadcaster: SharedLogBroadcaster,
}
```

### 3.5 启动初始化

```rust
// src-tauri/src/main.rs (新增)
fn main() {
    let config = LogsBufferConfig::from_env();
    let buffer: SharedLogsBuffer = Arc::new(Mutex::new(LogsBufferState::new(config)));
    let (tx, _rx) = broadcast::channel(LOG_BROADCAST_CAPACITY);
    let broadcaster: SharedLogBroadcaster = Arc::new(tx);

    // 注册 LogsLayer（追加到现有 default subscriber）
    let layer = LogsLayer::new(buffer.clone(), broadcaster.clone());
    tracing_subscriber::registry()
        .with(EnvFilter::from_default_env())  // 复用 01-scaffold-foundation 现有 EnvFilter
        .with(layer)
        .init();

    // ... 构造 AppState + Axum
}
```

---

## 4. ADR 引用

> 本 change 不新增 ADR。涉及的关键决策已与现有 ADR 对齐：

| 决策 | 引用 ADR | 复用方式 |
|------|----------|----------|
| tracing 作为可观测性框架 | [ADR-015](../../../docs/adr.md) | 自定义 Layer 追加到现有 subscriber |
| Axum 作为 HTTP 框架 | ADR-002 | 新增 4 端点复用 Router 注册模式 |
| SSE 推送模式 | [ADR-007](../../../docs/adr.md) + [modules/05-shared-module.md §5.1](../../modules/05-shared-module.md) | 复用 broadcast + 30s heartbeat |
| API 前缀策略 | ADR-004 | `/api/logs` 与 `/api/v1/...` 隔离 |
| 5 Store 拆分策略 | ADR-020 | 独立 `logFilterStore` |
| CustomEvent 进程内事件总线 | ADR-013 | sse-bridge.ts 复用 |
| Mock Provider 测试模式 | ADR-023 | MSW mock 用于前端 contract test |

---

## 5. 文档影响清单

> 经 `query-index.py --lookup` 验证，本 change 影响的文档范围如下（仅本 change 自身 + 必须的 5 Tab 抽象协调）：

| # | 文档 | 影响类型 | 验证命令 | 说明 |
|---|------|---------|---------|------|
| 1 | `docs/specs/changes/12-bottom-panel-logs/design.md` | **新增** | — | 本文件 |
| 2 | `docs/specs/changes/12-bottom-panel-logs/tasks.md` | **新增** | — | Phase 5 输出 |
| 3 | `docs/specs/changes/12-bottom-panel-logs/closure-checklist.md` | **新增** | — | Phase 5.6 输出 |
| 4 | `docs/contracts/schema.sql` | ❌ **无影响** | `query-index.py --lookup "log_entries"` → 0 命中 | ring buffer 内存驻留，不新增表（已 spec §1.4 OOS §1 明确） |
| 5 | `docs/ARCHITECTURE.md` | ❌ **无影响** | `query-index.py --lookup "BottomPanel"` → 已存在 10-app-shell 条目 | 容器已交付，本 change 不动架构 |
| 6 | `docs/adr.md` | ❌ **无影响** | `query-index.py --lookup "tracing"` → ADR-015 已存在 | 复用现有 ADR |
| 7 | `docs/specs/changes/10-app-shell/contracts/api-contracts.md` | ❌ **无影响** | `query-index.py --lookup "panelStore"` → 已存在 | panelStore 只读消费 |
| 8 | `docs/modules/05-shared-module.md` | ❌ **无影响** | `query-index.py --lookup "SSE"` → §5.1 已存在 | 复用现有 SSE 规范 |
| 9 | `docs/specs/changes/11-bottom-panel-shared/.state-card.md` | ⚠️ **轻微协调** | 手动对齐 | 11 协调 change 需落定 `TabDataSource<T>` 抽象定义 |
| 10 | `docs/scaffold-roadmap.md` | ❌ **无影响** | — | tracing 依赖 L28-L32 已声明 |
| 11 | `docs/specs/changes/12-bottom-panel-logs/proposal.md` | ❌ **已存在** | — | 不修改 |
| 12 | `docs/specs/changes/12-bottom-panel-logs/specs/log-viewer/spec.md` | ❌ **已存在** | — | 不修改 |
| 13 | `docs/specs/changes/12-bottom-panel-logs/contracts/*.md` | ❌ **已存在** | — | 不修改 |
| 14 | `docs/specs/changes/12-bottom-panel-logs/.state-card.md` | 🔵 **需更新** | — | Phase 5.5/5.6 由 doc-updater 同步 |
| 15 | `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` | 🔵 **自动更新** | `build-index.py --incremental` | 新增 design.md / tasks.md 后需重建索引 |

**`query-index.py --lookup` 验证结果**（关键查询）:

| 关键词 | 命中 | 冲突? | 处理 |
|--------|------|:-----:|------|
| `tracing` | ADR-015 | ❌ | 复用 |
| `SSE` | modules/05-shared-module.md §5.1 + 09-model-management | ❌ | 复用 |
| `panelStore` | 10-app-shell/contracts/api-contracts.md §3 | ❌ | 只读消费 |
| `ring buffer` | 07-diagnostic-feedback (归档) | ❌ | 复用模式 |
| `react-virtuoso` | 0 命中 | ✅ | 新引入（首次） |
| `TabDataSource` | 0 命中 | ✅ | 11 协调 change 落定，本 change 提供实现 |
| `log_entries` | 0 命中 | ✅ | 不落盘（OOS §1） |

---

## 6. 风险登记与缓解

| 风险 ID | 描述 | 等级 | 缓解措施 | 验证方式 |
|---------|------|:----:|---------|---------|
| R-LOG-1 | 10K 虚拟滚动性能 | 🟡 MEDIUM | react-virtuoso + 性能测试 | spec §4 I3 (FPS ≥ 55) + Chrome DevTools profile |
| R-LOG-2 | 高频日志 SSE 推送压力 | 🟡 MEDIUM | ring buffer + broadcast cap=1024 + 客户端去重 | spec §4 I2 (p99 < 200ms) + criterion benchmark |
| R-LOG-3 | broadcast 慢消费者溢出 | 🟢 LOW | BROADCAST_LAGGED 错误事件 + UI 提示刷新 | spec §6 E2E + contract test T2.4 |
| R-LOG-4 | 11 协调 change 抽象未落定 | 🟡 MEDIUM | 本 change 提供 `LogsDataSource` 实现；11 contract 落定类型 | 11 contract-writer 同步 |
| R-LOG-5 | LogsView 误写 panelStore | 🟢 LOW | grep 静态检查 + 单元测试 | spec §4 I5 + contract test T9 |
| R-LOG-6 | 敏感字段泄漏 | 🟡 MEDIUM | 14 键白名单过滤 + emit warn | contract test T7.4 + validation-rules §3 |
| R-LOG-7 | React 19 + react-virtuoso 兼容 | 🟢 LOW | react-virtuoso v4+ 已支持 React 19 | 实现期 smoke test |
| R-LOG-8 | 大 message (8KB) 影响 SSE 序列化 | 🟢 LOW | 截断至 8KB + truncated=true 标记 | contract test T7.1 |

---

## 7. 阶段检查清单

- [x] 方案对比 ≥ 2 (D1~D7 共 7 个决策，每个都 ≥ 2 方案)
- [x] 选型理由（性能/复杂度/社区/ADR 对齐）
- [x] 架构图（text-based mermaid + ASCII）
- [x] 模块拆分（Rust 端 + React 端 + 共享类型 + AppState）
- [x] ADR 引用（7 个 ADR 全部已存在，本 change 不新增）
- [x] 文档影响清单（query-index.py 验证，3 新增 + 1 协调 + 0 修改）
- [x] DELTA ONLY（不复制 ARCHITECTURE/ADR/模块文档）
- [x] 风险登记（8 项，含等级 + 缓解 + 验证）
