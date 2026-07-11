# Domain Models: 12-bottom-panel-logs

> **Change**: 12-bottom-panel-logs | **阶段**: contract | **日期**: 2026-07-09
> **能力 ID**: `log-viewer`（BottomPanel「日志」Tab 完整实现）
> **协调来源**: 11-bottom-panel-shared（5 Tab 共享 `TabDataSource<T>` 抽象）
> **关联**: [proposal.md](../proposal.md) · [spec.md](../specs/log-viewer/spec.md) · [api-contracts.md](api-contracts.md) · [events.md](events.md) · [validation-rules.md](validation-rules.md)

---

## 0. 范围与去重声明

> **DELTA ONLY** — 本 change 仅声明新增/修改的领域模型，**不复制**项目级通用类型与已有领域模型。

经 `doc-map-manager` (`query-index.py --lookup`) 查询验证，**以下类型在本项目文档索引中无冲突**：

| 模型 | 查询结果 |
|------|----------|
| `LogEntry` | ✅ 无同名（07 已有 `FeedbackIncident`、LogEntry 是独立结构） |
| `LogLevel` | ✅ 无冲突 |
| `LogSource` | ✅ 无冲突 |
| `LogsBufferState` | ✅ 无冲突 |
| `LogFilterState` | ✅ 无冲突 |
| `TabDataSource<T>` | ✅ 无冲突（11 协调 change Intake 已声明抽象，本 change 落定 Logs 端实现） |

**复用上游**（不重复定义）：

| 复用项 | 上游位置 | 复用方式 |
|--------|---------|---------|
| `BottomPanelTab` 联合类型 | [10-app-shell/contracts/domain-models.md §5.2](../../10-app-shell/contracts/domain-models.md) | `panelStore.activeBottomPanelTab` 复用字面量 `'logs'` |
| `UserID` / `Timestamp` 等通用类型 | 项目类型库 | 引用，不复制 |
| `FeedbackIncident` ring buffer 模式 | [archive/done/07-diagnostic-feedback/contracts/domain-models.md §B](../../../../archive/done/07-diagnostic-feedback/contracts/domain-models.md) | 复用 FIFO 语义，独立实现 `LogsBufferState` |
| `tracing` / `tracing-subscriber` | ADR-015 | tracing Layer 实现 §6 |
| `tokio::sync::broadcast` 模式 | [modules/05-shared-module.md §5.1](../../../../modules/05-shared-module.md) | SSE 端点广播 channel |

---

## 1. 模型总览

```
12-bottom-panel-logs 新增/修改领域模型

  ┌──────────────────────────────────────────────────────────┐
  │                  Rust 端 (后端)                            │
  │  ──────────────────────────────────────────────────── │
  │  LogEntry       — 单条日志（结构化，序列化 /api/logs 响应）│
  │  LogLevel       — 日志级别枚举 (TRACE/DEBUG/INFO/WARN/ERROR)│
  │  LogSource      — 日志来源字符串枚举 (10 枚举值)            │
  │  LogsBufferState— 环形缓冲状态 (FIFO 10000 条)            │
  │  LogsLayer      — tracing Layer trait 实现                │
  │  LogFilterParams— 过滤参数结构 (level/source/from/to/limit)│
  └────────────────────────┬─────────────────────────────────┘
                           │ HTTP + SSE
                           ▼
  ┌──────────────────────────────────────────────────────────┐
  │                  React 端 (前端)                           │
  │  ──────────────────────────────────────────────────── │
  │  LogEntry       — TypeScript 镜像（与 Rust 字段 1:1）      │
  │  LogFilterState — logFilterStore 字段 (level/sources/text)│
  │  TabDataSource<T>— 11 协调 change 共享抽象（本 change 落定）│
  │  LogsDataSource — LogEntry 专属 TabDataSource 实现         │
  │  useLogStream   — Hook API 契约                          │
  └──────────────────────────────────────────────────────────┘
```

---

## 2. LogEntry — 日志条目

### 2.1 用途

`LogEntry` 表示**单条**已结构化的日志事件，由 Rust `LogsLayer` 拦截 `tracing` 事件后写入环形缓冲，并通过 HTTP/SSE 序列化发给前端。

### 2.2 类型定义

#### Rust 端（权威）

```rust
// src-tauri/src/services/logs/mod.rs
// 引用自 [specs/log-viewer/spec.md §8 移交清单 #1] 字段定义

use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum LogLevel {
    Trace,
    Debug,
    Info,
    Warn,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum LogSource {
    Axum,        // HTTP server 启动/请求/响应
    Scanner,     // 02-asset-management 文件扫描
    Db,          // SQLx 数据库连接/查询
    Asset,       // 资产 CRUD
    Plugin,      // 00-plugin-system 插件生命周期
    Aigc,        // 03-task-queue 任务执行
    Http,        // 02/06/09 模块外部 HTTP 调用
    Diagnostic,  // 07-diagnostic-feedback 诊断事件
    Sse,         // SSE broadcast 事件
    Workbench,   // 10-app-shell Workbench 框架事件
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    /// 全局单调递增 ID（u64，ring buffer 内序号）
    /// 同一进程内严格递增；进程重启后归零（不持久化）
    pub id: u64,

    /// RFC 3339 纳秒精度时间戳，由 LogsLayer::on_event 捕获
    /// 字段语义: `chrono::Utc::now().to_rfc3339_opts(SecondsFormat::Nanos, true)`
    pub timestamp: DateTime<Utc>,

    /// 日志级别（见 §2.3）
    pub level: LogLevel,

    /// 日志来源（见 §2.4）
    pub source: LogSource,

    /// 可选 target — tracing event 的 module path（例: "tokio::runtime"）
    /// 前端用于显示「来源.模块」二级标签
    #[serde(skip_serializing_if = "Option::is_none")]
    pub target: Option<String>,

    /// 日志消息正文，长度 ≤ 8KB（超长截断 + 标记 truncated=true）
    pub message: String,

    /// 结构化字段（tracing event fields 转 JSON）
    /// 例: `{"request_id": "uuid-abc", "latency_ms": 42}`
    /// 字段值受 validation-rules.md §3 敏感信息白名单约束
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fields: Option<serde_json::Value>,
}
```

#### TypeScript 端（镜像）

```typescript
// src/components/bottom-panel/logs/types.ts
// 字段名/枚举值与 Rust 通过 JSON serde 严格对齐

export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error';

export type LogSource =
  | 'axum'
  | 'scanner'
  | 'db'
  | 'asset'
  | 'plugin'
  | 'aigc'
  | 'http'
  | 'diagnostic'
  | 'sse'
  | 'workbench';

export interface LogEntry {
  /** 全局单调递增 ID（u64，ring buffer 序号） */
  id: number;
  /** RFC 3339 纳秒精度时间戳（与 Rust `DateTime<Utc>` 序列化对齐） */
  timestamp: string;
  /** 日志级别 */
  level: LogLevel;
  /** 日志来源 */
  source: LogSource;
  /** 可选 target — tracing event module path */
  target?: string;
  /** 日志消息正文（≤ 8KB；超长截断） */
  message: string;
  /** 结构化字段（tracing event fields） */
  fields?: Record<string, unknown>;
}
```

### 2.3 LogLevel 字段约束

| 字段值 | Rust 名称 | 颜色（前端） | 说明 |
|--------|-----------|------------|------|
| `'trace'` / `Trace` | tracing `TRACE` 宏 | `text-muted-foreground/50` | 最低级别，开发期排查（默认不显示） |
| `'debug'` / `Debug` | tracing `debug!` 宏 | `text-muted-foreground` | 调试信息（默认不显示） |
| `'info'` / `Info` | tracing `info!` 宏 | `text-green-400` | 业务正常事件（默认显示） |
| `'warn'` / `Warn` | tracing `warn!` 宏 | `text-yellow-400` | 业务告警（默认显示） |
| `'error'` / `Error` | tracing `error!` 宏 | `text-red-400` | 错误事件（默认显示） |

> **注**: 本 change 提交时仅消费 5 个级别（DEBUG/INFO/WARN/ERROR），不消费 TRACE 级别，但 `LogLevel` 枚举保留 `Trace` 变体以与 `tracing` 框架对齐（前置 LevelFilter 可在 Rust 启动时配置）。

### 2.4 LogSource 字段约束

| 字段值 | 关联模块 | 典型事件示例 |
|--------|---------|------------|
| `axum` | `src-tauri/src/api/*` | `tracing::info!(target: "axum", "GET /api/v1/assets 200")` |
| `scanner` | `02-asset-management` | `tracing::info!(target: "scanner", "扫描完成: {} 个文件", count)` |
| `db` | SQLx 0.8 | `tracing::debug!(target: "db", query = %sql)` |
| `asset` | `02-asset-management` | `tracing::info!(target: "asset", "资产入库: {}", path)` |
| `plugin` | `00-plugin-system` | `tracing::info!(target: "plugin", "插件启用: {}", id)` |
| `aigc` | `03-task-queue` | `tracing::info!(target: "aigc", "任务完成: {}", task_id)` |
| `http` | 外部 HTTP client | `tracing::debug!(target: "http", "POST {url}")` |
| `diagnostic` | `07-diagnostic-feedback` | `tracing::error!(target: "diagnostic", "事故: {}", msg)` |
| `sse` | SSE broadcast 通道 | `tracing::debug!(target: "sse", "广播: {}", event_type)` |
| `workbench` | `10-app-shell` | `tracing::info!(target: "workbench", "Tab 切换: {}", tab_id)` |

**枚举扩展约束**：

| # | 规则 | 验证 |
|---|------|------|
| 1 | 未来新增 LogSource 值必须通过 contract-writer 提交 ADDITIVE 变更，**不得**在 implementer 阶段静默新增 | contract-writer 审查 |
| 2 | 任何 tracing event 的 `target` 字符串不在枚举内时，**默认归类**为 `LogSource::Axum`（容错回退） | LogsLayer::on_event 实现 |
| 3 | 枚举值大小写必须小写（与 JSON serde 序列化一致） | contract test |

### 2.5 Invariant

```
I-LOG-1: ∀ entry ∈ buffer, entry.id 严格递增（ring buffer 序号）
I-LOG-2: ∀ entry ∈ buffer, entry.timestamp 严格递增（同一进程内）
I-LOG-3: ∀ entry ∈ buffer, entry.message.length > 0 AND entry.message.length ≤ 8KB
I-LOG-4: ∀ entry ∈ buffer, entry.level ∈ LogLevel 枚举
I-LOG-5: ∀ entry ∈ buffer, entry.source ∈ LogSource 枚举（或 target 容错回退后 ∈）
```

---

## 3. LogsBufferState — 环形缓冲状态

### 3.1 用途

LogsBuffer 是 LogsLayer 写入 + 查询端点消费的**唯一**数据结构。线程安全 + FIFO 淘汰 + 容量边界。

### 3.2 类型定义

```rust
// src-tauri/src/services/logs/buffer.rs
use std::sync::Arc;
use tokio::sync::Mutex;
use std::collections::VecDeque;

pub const LOG_BUFFER_DEFAULT_CAPACITY: usize = 10_000;
pub const LOG_BUFFER_MIN_CAPACITY: usize = 1_000;
pub const LOG_BUFFER_MAX_CAPACITY: usize = 100_000;

#[derive(Debug, Clone, Copy)]
pub struct LogsBufferConfig {
    pub capacity: usize,
}

impl LogsBufferConfig {
    /// 从环境变量 `LOG_BUFFER_SIZE` 读取；越界 clamp 到合法范围
    pub fn from_env() -> Self {
        let raw = std::env::var("LOG_BUFFER_SIZE")
            .ok()
            .and_then(|s| s.parse::<usize>().ok())
            .unwrap_or(LOG_BUFFER_DEFAULT_CAPACITY);
        Self {
            capacity: raw.clamp(LOG_BUFFER_MIN_CAPACITY, LOG_BUFFER_MAX_CAPACITY),
        }
    }
}

pub type SharedLogsBuffer = Arc<Mutex<LogsBufferState>>;

#[derive(Debug)]
pub struct LogsBufferState {
    /// 配置（容量、监控用）
    pub config: LogsBufferConfig,
    /// 数据（FIFO 队列）
    pub entries: VecDeque<LogEntry>,
    /// 单调递增 ID 计数器（独立于 VecDeque 长度，避免 FIFO 淘汰后 ID 归零）
    pub next_id: u64,
}

impl LogsBufferState {
    pub fn new(config: LogsBufferConfig) -> Self {
        Self {
            config,
            entries: VecDeque::with_capacity(config.capacity),
            next_id: 0,
        }
    }

    /// push 新条目；超出容量时 FIFO 淘汰最旧
    pub fn push(&mut self, entry: LogEntry) {
        self.next_id += 1;
        if self.entries.len() >= self.config.capacity {
            self.entries.pop_front();
        }
        self.entries.push_back(entry);
    }

    /// 清空所有条目（保留 capacity + next_id 不变）
    pub fn clear(&mut self) -> usize {
        let cleared = self.entries.len();
        self.entries.clear();
        cleared
    }

    /// 按过滤参数查询（线性扫描；O(n)，n ≤ 10000）
    pub fn query(&self, params: &LogFilterParams) -> Vec<LogEntry> {
        self.entries
            .iter()
            .rev()  // 倒序：最新在前
            .filter(|e| params.matches(e))
            .take(params.limit.unwrap_or(200))
            .cloned()
            .collect()
    }
}
```

### 3.3 字段约束

| 字段 | 类型 | 约束 | 不变式 |
|------|------|------|--------|
| `config.capacity` | `usize` | `[1_000, 100_000]`，默认 `10_000` | I1 |
| `entries` | `VecDeque<LogEntry>` | 长度 ∈ `[0, config.capacity]` | I1, I2 |
| `next_id` | `u64` | 单调递增，进程重启后归零（不持久化） | I-LOG-1 |

### 3.4 Invariant

```
I1: entries.len() ≤ config.capacity  （FIFO 淘汰保证）
I2: entries.len() > 0 ⇒ ∀ entry ∈ entries, entry.id 唯一
I3: capacity ∈ [1_000, 100_000]，启动时校验
I4: clear() 后 entries.len() === 0，但 next_id 不重置
```

### 3.5 与上游 ring buffer 模式对比

| 维度 | 07 `FeedbackIncident` ring buffer | 本 change `LogsBuffer` |
|------|----------------------------------|------------------------|
| 容量 | 20 条（硬编码） | 10,000 条（环境变量可配） |
| 淘汰策略 | FIFO | FIFO（**同 07**） |
| 线程安全 | 模块私有变量 | `Arc<Mutex<...>>`（多线程 SSE 推送 + HTTP 查询并发） |
| 持久化 | 否（**同 07**） | 否（Out of Scope §1） |
| 序列化为 JSON | 否（仅 20 条以内） | 是（`GET /api/logs` 直接序列化为 JSON 响应） |

> **复用 07 模式**：FIFO + 内存驻留 + 不持久化，独立实现 `LogEntry` 数据结构。

---

## 4. LogFilterParams — 过滤参数

### 4.1 用途

`GET /api/logs?level=...&source=...&from=...&to=...&limit=...` 的查询参数 + LogsBufferState::query() 的过滤输入。

### 4.2 类型定义

```rust
// src-tauri/src/services/logs/filter.rs
use chrono::{DateTime, Utc};
use serde::Deserialize;

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub struct LogFilterParams {
    /// 级别过滤（单值；多级别过滤由前端 logFilterStore 完成）
    pub level: Option<LogLevel>,

    /// 来源过滤（多选；逗号分隔字符串）
    /// 例: `?source=axum,scanner`
    #[serde(default, deserialize_with = "deserialize_csv")]
    pub source: Option<Vec<LogSource>>,

    /// 起始时间（RFC 3339）
    pub from: Option<DateTime<Utc>>,

    /// 结束时间（RFC 3339）
    pub to: Option<DateTime<Utc>>,

    /// 返回条数上限（默认 200，范围 [1, 10_000]）
    pub limit: Option<usize>,
}

impl LogFilterParams {
    pub fn matches(&self, entry: &LogEntry) -> bool {
        if let Some(level) = &self.level {
            if &entry.level != level { return false; }
        }
        if let Some(sources) = &self.source {
            if !sources.is_empty() && !sources.contains(&entry.source) { return false; }
        }
        if let Some(from) = self.from {
            if entry.timestamp < from { return false; }
        }
        if let Some(to) = self.to {
            if entry.timestamp > to { return false; }
        }
        true
    }
}
```

### 4.3 字段约束

| 字段 | 类型 | 默认 | 约束 | 验证 |
|------|------|------|------|------|
| `level` | `LogLevel?` | `null` | 字面量枚举值 | validation-rules.md §2.1 |
| `source` | `Vec<LogSource>?` | `null` | CSV 解析，元素 ∈ 枚举 | validation-rules.md §2.2 |
| `from` | `DateTime<Utc>?` | `null` | RFC 3339 | validation-rules.md §2.3 |
| `to` | `DateTime<Utc>?` | `null` | RFC 3339，且 ≥ from | validation-rules.md §2.3 |
| `limit` | `usize?` | `200` | `[1, 10_000]` | validation-rules.md §2.4 |

---

## 5. LogFilterState — 前端过滤状态

### 5.1 用途

前端 `logFilterStore`（Zustand）的 state shape + actions。**只属于 Logs Tab**，不污染 panelStore。

### 5.2 类型定义

```typescript
// src/components/bottom-panel/logs/logFilterStore.ts
import { create } from 'zustand';
import type { LogLevel, LogSource } from './types';

export interface LogFilterState {
  /** 级别过滤；'all' = 不过滤（默认 'all'） */
  level: LogLevel | 'all';

  /** 来源过滤（多选）；空数组 = 不过滤（默认 []） */
  sources: LogSource[];

  /** 关键字搜索（message 子串 contains，200ms debounce） */
  text: string;

  /** 自动滚动开关（默认 true） */
  autoScroll: boolean;

  // ── Actions ──
  setLevel: (level: LogLevel | 'all') => void;
  toggleSource: (source: LogSource) => void;
  setSources: (sources: LogSource[]) => void;
  setText: (text: string) => void;
  toggleAutoScroll: () => void;
  reset: () => void;
}

export const useLogFilterStore = create<LogFilterState>((set) => ({
  level: 'all',
  sources: [],
  text: '',
  autoScroll: true,

  setLevel: (level) => set({ level }),
  toggleSource: (source) =>
    set((state) => ({
      sources: state.sources.includes(source)
        ? state.sources.filter((s) => s !== source)
        : [...state.sources, source],
    })),
  setSources: (sources) => set({ sources }),
  setText: (text) => set({ text }),
  toggleAutoScroll: () => set((state) => ({ autoScroll: !state.autoScroll })),
  reset: () => set({ level: 'all', sources: [], text: '', autoScroll: true }),
}));
```

### 5.3 字段约束

| 字段 | 类型 | 默认值 | 约束 |
|------|------|--------|------|
| `level` | `LogLevel \| 'all'` | `'all'` | `'all'` 时不过滤 |
| `sources` | `LogSource[]` | `[]` | 空数组时不过滤；多选互斥通过 toggleSource |
| `text` | `string` | `''` | 空字符串时不过滤；输入 200ms debounce 后应用 |
| `autoScroll` | `boolean` | `true` | 用户向上滚动时由 `LogsView` 自动设为 false |

---

## 6. LogsLayer — tracing Layer 实现

### 6.1 用途

自定义 `tracing_subscriber::Layer` 实现，拦截全部 `tracing` 事件 → 转换为 `LogEntry` → 写入 `LogsBuffer` → 通过 `tokio::sync::broadcast` 推送给 SSE 订阅者。

### 6.2 类型定义

```rust
// src-tauri/src/services/logs/layer.rs

use std::sync::Arc;
use tokio::sync::{broadcast, Mutex};
use tracing::field::{Field, Visit};
use tracing::{Event, Level, Subscriber};
use tracing_subscriber::layer::{Context, Layer};
use tracing_subscriber::registry::LookupSpan;

use super::buffer::{SharedLogsBuffer, LogEntry, LogLevel, LogSource};

/// SSE 订阅者端 broadcast channel 容量
pub const LOG_BROADCAST_CAPACITY: usize = 1_024;

pub type SharedLogBroadcaster = broadcast::Sender<Arc<LogEntry>>;

pub struct LogsLayer {
    buffer: SharedLogsBuffer,
    broadcaster: SharedLogBroadcaster,
}

impl LogsLayer {
    pub fn new(buffer: SharedLogsBuffer, broadcaster: SharedLogBroadcaster) -> Self {
        Self { buffer, broadcaster }
    }
}

impl<S> Layer<S> for LogsLayer
where
    S: Subscriber + for<'lookup> LookupSpan<'lookup>,
{
    fn on_event(&self, event: &Event<'_>, _ctx: Context<'_, S>) {
        // 1. 提取 level
        let level = match *event.metadata().level() {
            Level::TRACE => LogLevel::Trace,
            Level::DEBUG => LogLevel::Debug,
            Level::INFO => LogLevel::Info,
            Level::WARN => LogLevel::Warn,
            Level::ERROR => LogLevel::Error,
        };

        // 2. 提取 target → 映射到 LogSource
        let target = event.metadata().target();
        let source = LogSource::from_target(target);

        // 3. 提取 message + structured fields
        let mut visitor = LogEntryVisitor::default();
        event.record(&mut visitor);

        // 4. 截断 message 至 8KB
        let (message, truncated) = truncate_message(visitor.message, 8 * 1024);

        // 5. 构造 LogEntry 并写入 buffer
        let entry = {
            let mut buf = self.buffer.blocking_lock();  // sync context: blocking_lock
            let id = buf.next_id;
            let entry = LogEntry {
                id,
                timestamp: chrono::Utc::now(),
                level: level.clone(),
                source: source.clone(),
                target: Some(target.to_string()),
                message: message.clone(),
                fields: if visitor.fields.is_empty() { None } else { Some(serde_json::Value::Object(visitor.fields)) },
            };
            buf.push(entry.clone());
            Arc::new(entry)
        };

        // 6. 广播给 SSE 订阅者（失败 = 无订阅者，忽略）
        let _ = self.broadcaster.send(entry);

        // 7. （可选）truncated 警告：仅在 ERROR 级别时额外 emit 一次告警
        if truncated && matches!(level, LogLevel::Error) {
            tracing::warn!(target: "logs", "LogEntry message 截断（>8KB），target={}", target);
        }
    }
}

#[derive(Default)]
struct LogEntryVisitor {
    message: String,
    fields: serde_json::Map<String, serde_json::Value>,
}

impl Visit for LogEntryVisitor {
    fn record_debug(&mut self, field: &Field, value: &dyn std::fmt::Debug) {
        if field.name() == "message" {
            self.message = format!("{:?}", value);
            // 去掉外层引号（tracing 的 message 字段是 Debug 输出）
            if self.message.starts_with('"') && self.message.ends_with('"') {
                self.message = self.message[1..self.message.len() - 1].to_string();
            }
        } else {
            self.fields.insert(field.name().to_string(), serde_json::Value::String(format!("{:?}", value)));
        }
    }
    fn record_str(&mut self, field: &Field, value: &str) {
        if field.name() == "message" {
            self.message = value.to_string();
        } else {
            self.fields.insert(field.name().to_string(), serde_json::Value::String(value.to_string()));
        }
    }
    // ... record_i64 / record_u64 / record_bool 等省略
}

fn truncate_message(msg: String, max_bytes: usize) -> (String, bool) {
    if msg.len() <= max_bytes {
        (msg, false)
    } else {
        // 按字节截断（不破坏 UTF-8 边界；保守按 char boundary）
        let mut end = max_bytes;
        while end > 0 && !msg.is_char_boundary(end) {
            end -= 1;
        }
        (format!("{}…[truncated]", &msg[..end]), true)
    }
}
```

### 6.3 LogSource::from_target 映射规则

```rust
// src-tauri/src/services/logs/mod.rs

impl LogSource {
    /// 将 tracing event target 字符串映射到 LogSource
    /// 规则: target 第一个 "." 前缀映射（axum → Axum，sqlx::query → Db, ...）
    pub fn from_target(target: &str) -> Self {
        let prefix = target.split('.').next().unwrap_or("axum");
        match prefix {
            "axum" => LogSource::Axum,
            "scanner" | "asset" => LogSource::Scanner,
            "sqlx" | "db" => LogSource::Db,
            "plugin" => LogSource::Plugin,
            "aigc" | "task" => LogSource::Aigc,
            "http" | "reqwest" => LogSource::Http,
            "diagnostic" | "feedback" => LogSource::Diagnostic,
            "sse" | "events" => LogSource::Sse,
            "workbench" => LogSource::Workbench,
            _ => LogSource::Axum,  // 容错回退
        }
    }
}
```

### 6.4 行为契约

| # | 规则 | 说明 |
|---|------|------|
| 1 | **on_event 同步执行** | tracing Layer 的 on_event 必须在 sync context；buffer 用 `blocking_lock()` 避免 tokio 调度死锁 |
| 2 | **broadcaster 容量** | `LOG_BROADCAST_CAPACITY = 1024`；溢出时旧消息被新消息覆盖（SSE 慢消费者） |
| 3 | **broadcast 失败不阻塞** | `self.broadcaster.send()` 失败（无订阅者）→ 忽略 |
| 4 | **message 截断不可逆** | truncated 标记不写回 LogEntry（避免污染数据）；由 `tracing::warn!` 单独告警 |
| 5 | **敏感信息过滤** | visitor 不解析 header / cookie / token 字段；白名单见 validation-rules.md §3 |
| 6 | **target 必填** | target 是必填字段（用于显示「来源.模块」二级标签），不存在时用 `event.metadata().target()` 兜底 |

---

## 7. TabDataSource<T> — 11 协调 change 共享抽象（本 change 落定）

> **状态**: 11-bottom-panel-shared Intake §3 已声明抽象签名，本 change 在 Contract 阶段**首次落定 Rust 镜像 + TypeScript 完整实现**。
> **协议约束**: 13/14/15/16 各自实现 `TabDataSource<TheirEntry>` 时**必须遵循**本契约。
> **共享位置**: 本抽象的 TypeScript 类型定义由 11 协调 change 落定于 `src/shared/stores/panelStore.types.ts`；本 change 仅提供 `TabDataSource<LogEntry>` 的 Logs 端实现。

### 7.1 TypeScript 类型（11 协调 change 落定，本 change 引用）

```typescript
// src/shared/stores/panelStore.types.ts (11 协调 change 落定)
// 本 change 在 contract 阶段提供「意图」版本，11 contract 阶段确认后正式锁定

/**
 * BottomPanel 5 Tab 共享数据源抽象
 * - 11 协调 change 派生
 * - 12 (Logs) / 13 (Terminal) / 14 (Output) / 15 (Problems) / 16 (Queue) 各自实现
 */
export interface TabDataSource<T> {
  /**
   * 拉取历史数据
   * @param params - Tab 特定过滤参数（Logs 用 LogFilterParams；Terminal/Output/Problems/Queue 各自定义）
   * @returns Promise<T[]> - 倒序（最新在前）
   * @throws 当后端返回 5xx 时抛 ApiRequestError
   */
  fetch: (params?: Record<string, unknown>) => Promise<T[]>;

  /**
   * 订阅增量更新（SSE → EventSource → onUpdate）
   * @param onUpdate - 新条目回调（仅增量，不含历史）
   * @returns unsubscribe 函数
   * @throws EventSource 自身错误由 onUpdate 回调 + status 字段处理，不抛
   */
  subscribe: (onUpdate: (entry: T) => void) => () => void;

  /**
   * 可选：清空数据（仅 Logs / Problems / Queue 支持；Terminal / Output 不支持）
   * @returns Promise<void>
   * @throws 当后端返回 5xx 时抛 ApiRequestError
   */
  clear?: () => Promise<void>;
}
```

### 7.2 Rust 镜像（Logs 端专用）

> 11 协调 change 尚未提供 Rust 端 `TabDataSource<T>` trait 抽象（本 change 是首个实现的 Tab）。Rust 端通过**具体类型**实现，trait 抽象待 11 contract 阶段补齐。

```rust
// src-tauri/src/services/logs/data_source.rs
// 本 change 提供的 LogsDataSource trait — 11 协调 change 后续可能归并到共享 trait

use async_trait::async_trait;
use super::filter::LogFilterParams;
use super::buffer::LogEntry;

#[async_trait]
pub trait LogsDataSource: Send + Sync {
    async fn fetch(&self, params: &LogFilterParams) -> Result<Vec<LogEntry>, AppError>;
    fn subscribe(&self) -> broadcast::Receiver<Arc<LogEntry>>;
    async fn clear(&self) -> Result<usize, AppError>;
}
```

### 7.3 LogsDataSource 实现（Logs Tab 端）

```typescript
// src/components/bottom-panel/logs/LogsDataSource.ts
import type { TabDataSource } from '@shared/stores/panelStore.types';
import type { LogEntry, LogLevel, LogSource } from './types';
import { fetchJson } from '@shared/api-client';
import { getSseBridge } from '@shared/sse-bridge';

export const logsDataSource: TabDataSource<LogEntry> = {
  fetch: async (params) => {
    const qs = new URLSearchParams();
    if (params?.level) qs.set('level', String(params.level));
    if (Array.isArray(params?.sources) && params.sources.length) {
      qs.set('source', (params.sources as LogSource[]).join(','));
    }
    if (params?.text) qs.set('text', String(params.text));  // 注: 后端不处理 text（前端过滤），仅占位
    if (params?.limit) qs.set('limit', String(params.limit));
    return fetchJson<LogEntry[]>(`/api/logs?${qs}`);
  },
  subscribe: (onUpdate) => {
    const bridge = getSseBridge();
    const unsubscribe = bridge.subscribe<LogEntry>('log', onUpdate);
    return unsubscribe;
  },
  clear: async () => {
    await fetchJson<{ cleared: number }>('/api/logs', { method: 'DELETE' });
  },
};
```

### 7.4 行为契约

| # | 规则 | 说明 |
|---|------|------|
| 1 | **fetch 必现** | 任何 Tab 集成 BottomPanel 时必须实现 `fetch` |
| 2 | **subscribe 返回 unsubscribe** | 必须返回清理函数；调用方负责在 unmount 时调用 |
| 3 | **clear 可选** | 仅有清空语义的 Tab（Logs / Problems / Queue）实现；Terminal / Output 省略 |
| 4 | **错误不吞** | fetch / clear 失败抛 `ApiRequestError`；subscribe 错误由 status 字段透传 |
| 5 | **filter 客户端执行** | 复杂过滤（关键字搜索）在 logFilterStore 内 in-memory 过滤；后端仅支持 server-side 过滤（level/source/from/to/limit） |

---

## 8. useLogStream Hook API

### 8.1 用途

封装 EventSource 生命周期 + 自动重连 + 状态管理。LogsView 通过 useLogStream 订阅新日志。

### 8.2 类型定义

```typescript
// src/components/bottom-panel/logs/useLogStream.ts
import { useEffect, useState, useRef } from 'react';
import type { LogEntry } from './types';
import { logsDataSource } from './LogsDataSource';

export type LogStreamStatus = 'connecting' | 'open' | 'reconnecting' | 'offline' | 'closed';

export interface UseLogStreamReturn {
  /** 当前缓冲的日志条目（倒序，最新在前；最多 10000 条） */
  entries: LogEntry[];
  /** 当前 SSE 状态 */
  status: LogStreamStatus;
  /** 重连尝试次数（0 = 未尝试；3s 内未成功 → 升级为 offline） */
  reconnectAttempt: number;
  /** 清空本地 entries + 调用 DELETE /api/logs */
  clear: () => Promise<void>;
  /** 手动断开（用于 unmount） */
  disconnect: () => void;
  /** 手动重连（用户点击"刷新"按钮） */
  reconnect: () => void;
}

export function useLogStream(options?: {
  /** 初始 entries（来自 fetch 拉取的历史） */
  initialEntries?: LogEntry[];
  /** 重连最大尝试次数（默认 3） */
  maxReconnectAttempts?: number;
}): UseLogStreamReturn {
  // ... 实现细节见 api-contracts.md §3
}
```

### 8.3 行为契约

| # | 规则 | 说明 |
|---|------|------|
| 1 | **生命周期绑定组件** | useEffect 卸载时调用 `disconnect()` 关闭 EventSource |
| 2 | **自动重连** | EventSource 原生支持；UI 通过 `onerror` + setTimeout 显示重连横幅 |
| 3 | **断线期间日志保留** | disconnect 不清空 entries；新日志通过 fetch 拉取后增量合并 |
| 4 | **clear 同步 server + client** | 调用 `logsDataSource.clear()` → 服务端清空 → 本地 entries 也清空 |
| 5 | **status 状态机** | `connecting → open → (reconnecting → open)* → offline → closed` |
| 6 | **去重 by id** | 收到新条目时检查 `entries[0]?.id === newEntry.id` → 跳过（避免 SSE 重连补发重复） |

---

## 9. 架构约束总结

### 9.1 与 panelStore 的边界

| Store | LogsView 消费字段 | LogsView 调用 actions |
|-------|------------------|---------------------|
| `panelStore` | `activeBottomPanelTab`（**只读**） | **❌ 禁止**调用 `setActiveBottomPanelTab`（由 BottomPanelTabBar 统一管理） |

> **不变式 INV-LOG-IO-1**: LogsView 仅**订阅** `panelStore.activeBottomPanelTab`；不得调用任何 panelStore mutator。验证：`grep -r "setActiveBottomPanelTab" src/components/bottom-panel/logs/` → 0 命中。

### 9.2 跨模块 LogSource 注入

| 注入点 | 模块 | 注入方式 |
|--------|------|---------|
| 扫描器日志 | 02-asset-management | 已通过 `tracing::info!(target: "scanner", ...)` 注入；本 change **零改动** |
| 诊断日志 | 07-diagnostic-feedback | 已通过 `tracing::error!(target: "diagnostic", ...)` 注入；本 change **零改动** |
| 模型管理日志 | 09-model-management | 已通过 `tracing::info!(target: "model", ...)` 注入；通过 LogSource::from_target 容错回退到 Axum（本 change **不强制要求 09 改 target**） |
| 任务队列日志 | 03-task-queue | 已通过 `tracing::info!(target: "aigc", ...)` 注入；LogSource=Aigc |
| 插件日志 | 00-plugin-system | 已通过 `tracing::info!(target: "plugin", ...)` 注入；LogSource=Plugin |

### 9.3 ring buffer 容量与性能预算

| 指标 | 阈值 | 来源 |
|------|------|------|
| ring buffer 容量 | 10,000 条（默认） | spec §4 I1 |
| SSE 端到端延迟 p99 | < 200ms | spec §4 I2 |
| 虚拟滚动 10K 条 FPS | ≥ 55 | spec §4 I3 |
| LogEntry.message 长度 | ≤ 8KB | spec §4 I4 |
| LogsLayer on_event 单次开销 | < 100μs（预估） | ponytail 性能预算 |

---

## 10. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始版本 — LogEntry/LogLevel/LogSource/LogsBufferState/LogFilterParams/LogFilterState/LogsLayer/TabDataSource<T> 抽象 + useLogStream Hook 全覆盖 |
