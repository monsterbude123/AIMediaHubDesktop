---
layer: fact
---

# Domain Models — 00-03-diagnostic 领域模型

> **模块**: 00-03-diagnostic（诊断与健康监控）
> **权威源**:
>   - 后端: `src-tauri/src/models/diagnostic.rs` + `src-tauri/src/models/connectivity.rs`
>   - 前端: `src/types/diagnostic.ts` + `src/shared/types/sourceHealth.ts` + `src/shared/types/sourceHealthConfig.ts`
> **项目级契约引用**: `docs/specs/contracts/domain-models.md`
> **变更类型**: ADDITIVE（Review 已实现模型）

---

## §1 DiagnosticLevel（问题严重级别）

| 字面值 | 语义 | 前端 IssueLevel |
|--------|------|----------------|
| `error` | 严重错误（阻断性） | `'error'` |
| `warning` | 警告（非阻断） | `'warning'` |
| `info` | 信息通知 | `'info'` |

**Rust 枚举**: `DiagnosticLevel::Error | Warning | Info`（serde `rename_all = "lowercase"`）

**DDL 约束**: `CHECK (level IN ('error','warning','info'))`

---

## §2 DiagnosticSource（问题来源）

| 字面值 | 语义 | 前端 IssueSource |
|--------|------|-----------------|
| `api` | API 层错误（Axum handlers） | `'api'` |
| `react` | React 组件渲染错误 | `'react'` |
| `scanner` | 资产扫描器错误 | `'scanner'` |
| `plugin` | 插件系统错误 | `'plugin'` |
| `manual` | 人工创建 | `'manual'` |
| `unhandledrejection` | 未捕获 Promise rejection | `'unhandledrejection'` |

**Rust 枚举**: `DiagnosticSource::Api | React | Scanner | Plugin | Manual | UnhandledRejection`

**DDL 约束**: `CHECK (source IN ('api','react','scanner','plugin','manual','unhandledrejection'))`

---

## §3 DiagnosticIssue（诊断问题）

### 3.1 前端类型（TypeScript）

```typescript
// src/types/diagnostic.ts
interface DiagnosticIssue {
  id: string;            // 后端 UUID
  level: IssueLevel;     // 'error' | 'warning' | 'info'
  source: IssueSource;   // 来源标识
  description: string;   // ≤ 200 字符用户可读描述
  timestamp: string;     // ISO 8601 时间戳
  resolved: boolean;     // 已解决标记
  code?: number;         // 业务错误码（可选）
  stack?: string;        // 原始堆栈（可选）
}
```

### 3.2 后端行类型（Rust）

```rust
// src-tauri/src/models/diagnostic.rs
struct DiagnosticIssueRow {     // sqlx::FromRow — 直接映射 DB 9 列
  id: String,
  level: String,
  source: String,
  description: String,
  context_json: String,        // DB: JSON 文本 → API: 解析为 serde_json::Value
  code: Option<i32>,
  resolved: i64,               // DB: 0/1 → API: bool
  created_at: String,
  resolved_at: Option<String>,
}

struct DiagnosticIssueDetail {  // API 响应 DTO
  id: String,
  level: String,
  source: String,
  description: String,
  context: serde_json::Value,   // JSON 解析
  code: Option<i32>,
  resolved: bool,               // i64→bool 转换
  timestamp: String,            // created_at 重命名
  resolved_at: Option<String>,
}
```

### 3.3 字段映射（DB → API）

| DB 列 | DiagnosticIssueDetail | 前端 DiagnosticIssue | 转换 |
|-------|----------------------|---------------------|------|
| `id` | `id` | `id` | 直传 |
| `level` | `level` | `level` | 直传 |
| `source` | `source` | `source` | 直传 |
| `description` | `description` | `description` | 直传 |
| `context_json` | `context` (object) | `context` (inferred) | `serde_json::from_str` |
| `code` | `code` | `code?` | 直传 |
| `resolved` (0/1) | `resolved` (bool) | `resolved` (boolean) | `!= 0` |
| `created_at` | `timestamp` | `timestamp` | **重命名** |
| `resolved_at` | `resolved_at` | — | skip None 时不序列化 |

---

## §4 IssuesListQuery（列表查询参数）

```rust
// src-tauri/src/models/diagnostic.rs
struct IssuesListQuery {
  level: Option<String>,     // "error" | "warning" | "info"
  source: Option<String>,    // "api" | "react" | ...
  resolved: Option<String>,  // "true" | "false"
  from: Option<String>,      // ISO 8601
  to: Option<String>,        // ISO 8601
  limit: Option<u32>,        // 1-1000，默认 100
}
```

**辅助方法**: `resolved_bool() → Option<bool>` — 将 URL 字符串解析为布尔过滤。

---

## §5 ClearResolvedQuery（批量清除参数）

```rust
// src-tauri/src/models/diagnostic.rs
struct ClearResolvedQuery {
  resolved: Option<String>,  // 必须 == Some("true")，否则 → 400
}
```

---

## §6 ExportMeta（ZIP meta.json）

```rust
// src-tauri/src/models/diagnostic.rs
struct ExportMeta {
  app: String,           // "AIGC Media Hub"
  version: String,       // env!("CARGO_PKG_VERSION")
  generated_at: String,  // ISO 8601
  issue_count: usize,    // 导出包内 issue 总数
}
```

---

## §7 SourceHealth（源健康度前端模型）

### 7.1 `SourceHealthStatus` — 三态

```typescript
// src/shared/types/sourceHealth.ts
type SourceHealthStatus = 'healthy' | 'idle' | 'unhealthy';
```

### 7.2 `SourceHealth` — 单 source 状态

```typescript
interface SourceHealth {
  source: LogSource;                // 10 source 之一
  status: SourceHealthStatus;       // 三态
  lastSeenMs: number;               // 上次日志 epoch ms（0 = 从未收到）
  readyMs?: number;                 // 启动联通耗时（仅 healthy）
  error?: string;                   // 启动错误描述（仅 unhealthy）
  idleDurationMs?: number;          // 当前沉寂时长（仅 idle，运行时计算）
  firstSeenIdleAtMs?: number;      // 首次进入 idle 时间（emit 幂等窗口）
}
```

### 7.3 `SourceHealthMap` — 10 source 聚合

```typescript
type SourceHealthMap = Record<LogSource, SourceHealthStatus>;
```

### 7.4 `ALL_SOURCES` — 10 source 字面量

```typescript
const ALL_SOURCES = [
  'axum', 'scanner', 'db', 'asset', 'plugin',
  'aigc', 'http', 'diagnostic', 'sse', 'workbench',
] as const;
```

### 7.5 `INITIAL_HEALTH_MAP` — 启动默认值

```typescript
// 启动期未联通前，10 source 全部 'idle'
const INITIAL_HEALTH_MAP: SourceHealthMap = {
  axum: 'idle', scanner: 'idle', db: 'idle', asset: 'idle', plugin: 'idle',
  aigc: 'idle', http: 'idle', diagnostic: 'idle', sse: 'idle', workbench: 'idle',
};
```

---

## §8 SourceHealthConfigFields（源健康度配置）

```typescript
// src/shared/types/sourceHealthConfig.ts
interface SourceHealthConfigFields {
  sourceHealthThresholdMs: number;       // 沉寂阈值，默认 30000（30s）
  sourceHealthCheckIntervalMs: number;   // 扫描周期，默认 5000（5s）
  sourceHealthDiagCooldownMs: number;    // emit 冷却，默认 60000（60s）
}
```

**默认值（DEFAULT_SOURCE_HEALTH_CONFIG）**:

| 字段 | 默认值 | 范围 |
|------|--------|------|
| `sourceHealthThresholdMs` | 30000 | [5000, 300000] |
| `sourceHealthCheckIntervalMs` | 5000 | [1000, 30000] |
| `sourceHealthDiagCooldownMs` | 60000 | [10000, 600000] |

**SH-CONFIG 约束**（`validateShConfig`）:
- SH-CONFIG-001: `checkIntervalMs < thresholdMs` + `diagCooldownMs >= thresholdMs` + `thresholdMs / checkIntervalMs >= 2`
- SH-CONFIG-002: 所有值 > 0 且在 `[min, max]` 范围内

---

## §9 GetIssuesResponse / DeleteIssueResponse / ExportIssuesResponse

```typescript
// src/types/diagnostic.ts
interface GetIssuesResponse {
  issues: DiagnosticIssue[];
  total: number;        // 过滤前总数
  unresolved: number;   // 未解决数（StatusBar 计数来源）
}

interface DeleteIssueResponse {
  deleted: 1;           // 字面量 1
}

interface ExportIssuesResponse {
  blob: Blob;           // application/zip 二进制
  filename: string;     // "amh-diagnostic-{YYYYMMDD-HHmmss}.zip"
}
```

> `DeleteResolvedResponse { deleted: number }` 也是有效响应，但 `DeleteResolvedResponse` 未单独导出为 TS 类型（C3 批量清除中前端通过 `ApiResponse<{ deleted: number }>` 泛型推断）。

---

## §10 数据库 Schema

权威源: `docs/contracts/schema.sql §13` (diagnostic_issues 表)。详见 `docs/modules/00-03-diagnostic.md §4`。

**核心字段**: `id TEXT PK` / `level TEXT CHECK` / `source TEXT CHECK` / `description TEXT` / `context_json TEXT DEFAULT '{}'` / `code INTEGER` / `resolved INTEGER DEFAULT 0` / `created_at TEXT` / `resolved_at TEXT`

**索引**: `idx_diag_resolved (resolved, created_at DESC)` + `idx_diag_created (created_at DESC)`

---

## §11 不变式（Invariants）

| ID | 描述 |
|----|------|
| **INV-SH-01** | 三态 (`healthy` / `idle` / `unhealthy`) 是互斥的，同一 source 同时只处于一种状态 |
| **INV-SH-CONFIG-001** | `checkIntervalMs < thresholdMs`（保证在沉寂判定前至少扫描一次） |
| **INV-DIAG-01** | 软删除（`resolved` 字段），不物理删除 |
| **INV-DIAG-03** | emit 失败不阻断主流程（emit 是诊断而非业务核心） |
