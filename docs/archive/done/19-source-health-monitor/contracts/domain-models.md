# Domain Models: 19-source-health-monitor

> **Change**: 19-source-health-monitor | **阶段**: contract (Phase 4)
> **日期**: 2026-07-11
> **模式**: **混合模式** — 1 后端新增 + 4 后端改名迁移 + 1 前端域模型扩展
> **关联**: [api-contracts.md](api-contracts.md) · [events.md](events.md) · [validation-rules.md](validation-rules.md) · [spec.md §5](../spec.md#5-数据契约粗描phase-4-细化) · [proposal.md §5.1/5.2](../proposal.md) · [18-diagnostic-issues-api/contracts/](../../18-diagnostic-issues-api/) (迁移目标)
> **权威源**: 本 change 范围内的 3 个实体

---

## 0. 域模型清单与责任划分

```
┌──────────────────────────────────────────────────────────────────┐
│  19-source-health-monitor 域模型                                  │
├──────────────────────────────────────────────────────────────────┤
│  [本 change 新增]                                                │
│  ├─ SourceHealth          — 前端内存态，三态状态机              │
│  ├─ SourceHealthConfig    — 前端持久化（Zustand persist）        │
│  └─ ConnectivityReport    — 后端响应 DTO                        │
│                                                                  │
│  [18-diagnostic 迁移]                                            │
│  └─ (无新增域模型) — 仅 4 端点路径字符串从                       │
│      /api/diagnostic/* 改为 /api/diagnostics/*                   │
│                                                                  │
│  [复用]                                                          │
│  ├─ DiagnosticLevel / DiagnosticSource / DiagnosticIssue        │
│  │  来自 [18-diagnostic-issues-api/contracts/domain-models.md]   │
│  ├─ LogSource (LogFilterBar 已有的 10 个 source)                 │
│  │  来自 [12-bottom-panel-logs/contracts/domain-models.md]       │
│  └─ ModuleConfigContribution                                     │
│     来自 [10-app-shell/contracts/domain-models.md §4]            │
└──────────────────────────────────────────────────────────────────┘
```

| 域模型 | 角色 | 定义方 | 复用方式 |
|--------|------|--------|---------|
| `SourceHealth` (前端内存) | 19 主战场 | **本 change** | 本文件定义 |
| `SourceHealthConfig` (前端持久化) | 19 主战场 | **本 change** | 本文件定义 |
| `ConnectivityReport` (后端响应) | 19 主战场 | **本 change** | 本文件定义 |
| `DiagnosticLevel` / `DiagnosticIssue` | emit 公共 API 入参 | 18 | `import` 直接复用 |
| `LogSource` (10 个 source) | 圆点映射 | 12 | `import` 直接复用 |
| `ModuleConfigContribution` | 配置项注册 | 10 | `import` 直接复用 |

> 🛑 **schema.sql 不修改**：本 change 是纯配置 + 纯派生数据（启动 readiness + 运行时 lastSeen），**不写 SQLite**。`diagnostic_issues` 表已由 18 提供，本 change 仅作为消费方写入沉寂日志（来源 = `'manual'` 或新增 `'source-health'`，**V1 用 `'manual'`** 避免触发 18 schema 变更）。

---

## 1. SourceHealth — 前端内存态（19 新增）

### 1.1 用途

描述单个日志源（10 个 source 之一）的实时健康度状态。`useSourceHealth` hook 内部维护 `healthMap: SourceHealthMap`，每个 source 对应一个 `SourceHealth` 状态机实例。

### 1.2 状态机（三态）

```
healthy ──[lastSeenMs ≥ thresholdMs]──> idle
idle    ──[新消息到达]─────────────> healthy
healthy ──[联通返回 unhealthy]──────> unhealthy
unhealthy ──[手动 retry / 下次联通 healthy]──> healthy
idle     ──[联通返回 unhealthy]──> unhealthy（保持）
```

### 1.3 类型定义（TypeScript）

```typescript
// src/types/sourceHealth.ts (新增)
// 权威源: spec.md §3 Invariant 1

/** 日志源枚举（10 个，与 LogFilterBar 既有 source 一致） */
export type LogSource =
  | 'axum' | 'scanner' | 'db' | 'asset' | 'plugin'
  | 'aigc' | 'http' | 'diagnostic' | 'sse' | 'workbench';

/** 三态健康度 */
export type SourceHealthStatus = 'healthy' | 'idle' | 'unhealthy';

/** SourceHealth — 单 source 状态（前端内存态，运行时派生） */
export interface SourceHealth {
  /** source 标识 */
  source: LogSource;
  /** 当前状态 */
  status: SourceHealthStatus;
  /** 上次收到该 source 日志的 epoch ms（0 = 启动后无日志） */
  lastSeenMs: number;
  /** 启动联通时的 ready_ms（仅 healthy 来源） */
  readyMs?: number;
  /** 启动错误描述（仅 unhealthy 来源） */
  error?: string;
  /** 当前沉寂时长 ms（仅 idle 来源，运行时计算） */
  idleDurationMs?: number;
  /** 上次进入 idle 的时间（用于 emit 幂等窗口） */
  firstSeenIdleAtMs?: number;
}

/** 10 source × SourceHealthStatus 映射（useSourceHealth 暴露） */
export type SourceHealthMap = Record<LogSource, SourceHealthStatus>;

/** useSourceHealth hook 返回类型 */
export interface UseSourceHealthResult {
  healthMap: SourceHealthMap;
  /** 详细状态（含 lastSeenMs / idleDurationMs 等运行时派生字段） */
  detailedHealth: Record<LogSource, SourceHealth>;
  lastSeenBySource: Map<LogSource, number>;
  isReady: boolean;        // 联通检测完成
  startTime: number;       // 相对时间显示锚点
  /** 手动触发重试联通（用于 banner "重试" 按钮） */
  retryConnectivity: () => Promise<void>;
}
```

### 1.4 字段约束

| 字段 | 类型 | 必填 | 约束 | 来源 |
|------|------|:----:|------|------|
| `source` | `LogSource` | ✅ | 10 枚举值之一 | spec §3 |
| `status` | `SourceHealthStatus` | ✅ | `'healthy' \| 'idle' \| 'unhealthy'` | spec Invariant 1 |
| `lastSeenMs` | `number` | ✅ | epoch ms；初始为 `startTime`（视为刚启动） | 派生 |
| `readyMs` | `number` | ❌ | 启动耗时（联通 healthy 时填） | 联通响应 |
| `error` | `string` | ❌ | ≤ 200 字符 | 联通响应 |
| `idleDurationMs` | `number` | ❌ | 运行时 `now - lastSeenMs` | 派生 |
| `firstSeenIdleAtMs` | `number` | ❌ | 用于 emit 幂等窗口 | 派生 |

### 1.5 不变式（对应 spec Invariant 1）

```
INV-SH-01: ∀ source ∈ 10 source: SourceHealth.status ∈ {healthy, idle, unhealthy}
INV-SH-02: status = 'healthy' → lastSeenMs 在 [startTime, now] 区间内
INV-SH-03: status = 'idle' → now - lastSeenMs ≥ thresholdMs
INV-SH-04: status = 'unhealthy' → error !== undefined
INV-SH-05: status 变化 = healthy → idle 必触发 emit_diagnostic_issue（idempotent）
INV-SH-06: 同一 source 同一 idle 周期内仅 emit 1 次（firstSeenIdleAtMs 锁定）
```

---

## 2. SourceHealthConfig — 前端持久化（19 新增）

### 2.1 用途

存储用户对源健康度阈值的偏好配置，持久化到 localStorage（Zustand persist）。通过 [10-app-shell] 的 `ModuleConfigContribution` 协议在 `SystemSettingsPage` 暴露为 3 个滑块。

### 2.2 类型定义（TypeScript）

```typescript
// src/types/sourceHealthConfig.ts (新增) — 复用 10 的 ModuleConfigContribution 协议

/** 源健康度配置字段（持久化字段） */
export interface SourceHealthConfigFields {
  /** 源活跃度阈值（ms）：超过此时长无新消息视为 idle */
  sourceHealthThresholdMs: number;
  /** 扫描周期（ms）：周期 timer 触发间隔 */
  sourceHealthCheckIntervalMs: number;
  /** 诊断防抖时长（ms）：同一 source 沉寂日志 emit 间隔 */
  sourceHealthDiagCooldownMs: number;
}

/** 默认值（spec §5.3） */
export const DEFAULT_SOURCE_HEALTH_CONFIG: SourceHealthConfigFields = {
  sourceHealthThresholdMs: 30000,        // 30s
  sourceHealthCheckIntervalMs: 5000,     // 5s
  sourceHealthDiagCooldownMs: 60000,     // 60s
};

/** 字段边界（spec §5.3 + validation-rules.md R1-R3） */
export const SOURCE_HEALTH_CONFIG_BOUNDS: ReadonlyArray<{
  key: keyof SourceHealthConfigFields;
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'sourceHealthThresholdMs',      min: 5000,   max: 300000, step: 5000  },
  { key: 'sourceHealthCheckIntervalMs',  min: 1000,   max: 30000,  step: 1000  },
  { key: 'sourceHealthDiagCooldownMs',   min: 10000,  max: 600000, step: 10000 },
];
```

### 2.3 字段约束

| 字段 | 类型 | 默认 | 范围 | 步长 | 持久化 | 说明 |
|------|------|------|------|------|:------:|------|
| `sourceHealthThresholdMs` | `number` | 30000 | [5000, 300000] | 5000 | ✅ | 沉寂判定阈值 |
| `sourceHealthCheckIntervalMs` | `number` | 5000 | [1000, 30000] | 1000 | ✅ | timer 周期 |
| `sourceHealthDiagCooldownMs` | `number` | 60000 | [10000, 600000] | 10000 | ✅ | emit 幂等窗口 |

### 2.4 持久化契约

| 项 | 值 |
|----|----|
| 存储介质 | `localStorage`（Tauri WebView 默认） |
| 持久化机制 | 复用 10 的 `useAppConfigStore`（Zustand persist） |
| Key | `aigc-app-config-v1`（10 既有 key） |
| 持久化字段 | 3 个 `sourceHealth*` 字段（其他字段由各 change 独立管理） |
| 序列化格式 | JSON（Zustand persist 默认） |
| 跨标签页同步 | ✅ 通过 `storage` 事件（多 Tab 一致） |
| 迁移策略 | v1 → v2: 缺失字段用 DEFAULT_SOURCE_HEALTH_CONFIG 填充（migrate function） |

### 2.5 ModuleConfigContribution 注册（10 协议）

```typescript
// src/shared/module-registry.tsx 末尾追加（spec §5.3 + 10 §4 协议）

import type { ModuleConfigContribution } from '@/shared/types/moduleConfigContribution';
import { DEFAULT_SOURCE_HEALTH_CONFIG, SOURCE_HEALTH_CONFIG_BOUNDS } from '@/types/sourceHealthConfig';

const findBound = (key: keyof typeof DEFAULT_SOURCE_HEALTH_CONFIG) =>
  SOURCE_HEALTH_CONFIG_BOUNDS.find((b) => b.key === key)!;

export const DIAGNOSTIC_HEALTH_CONTRIBUTION: ModuleConfigContribution = {
  moduleId: 'diagnostic',
  moduleName: '诊断',
  order: 90,
  categories: [
    {
      id: 'diagnostic-health',
      label: '源健康度',
      fields: [
        {
          key: 'diagnostic.sourceHealthThresholdMs',
          label: '源活跃度阈值（ms）',
          description: '超过该时长无新消息视为沉寂',
          type: 'slider',
          min: findBound('sourceHealthThresholdMs').min,
          max: findBound('sourceHealthThresholdMs').max,
          step: findBound('sourceHealthThresholdMs').step,
          defaultValue: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthThresholdMs,
        },
        {
          key: 'diagnostic.sourceHealthCheckIntervalMs',
          label: '扫描周期（ms）',
          description: '周期 timer 触发间隔',
          type: 'slider',
          min: findBound('sourceHealthCheckIntervalMs').min,
          max: findBound('sourceHealthCheckIntervalMs').max,
          step: findBound('sourceHealthCheckIntervalMs').step,
          defaultValue: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthCheckIntervalMs,
        },
        {
          key: 'diagnostic.sourceHealthDiagCooldownMs',
          label: '诊断防抖时长（ms）',
          description: '同一 source 沉寂日志 emit 间隔',
          type: 'slider',
          min: findBound('sourceHealthDiagCooldownMs').min,
          max: findBound('sourceHealthDiagCooldownMs').max,
          step: findBound('sourceHealthDiagCooldownMs').step,
          defaultValue: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthDiagCooldownMs,
        },
      ],
    },
  ],
};
```

### 2.6 不变式（对应 spec Invariant 2）

```
INV-SHC-01: SourceHealthConfigFields 3 字段均 ∈ [对应 min, max] 区间
INV-SHC-02: 设置变更 < 100ms 传播到所有 LogFilterBar 实例
            （Zustand 单 store 订阅，保证 100ms 内）
INV-SHC-03: 应用重启后 3 字段持久（localStorage aigc-app-config-v1）
INV-SHC-04: localStorage 中值非法（如 NaN / 负数 / 超界）→ migrate 降级为 DEFAULT
INV-SHC-05: 字段名遵循 "sourceHealth*" 前缀（与 10 §4 命名约定一致）
```

---

## 3. ConnectivityReport — 后端响应 DTO（19 新增）

### 3.1 用途

后端 `GET /api/diagnostics/connectivity` 端点响应 DTO，描述 10 个 source 的启动联通状态。前端 `useSourceHealth` 启动时调用一次，解析为 `SourceHealth[]`（仅 status + readyMs/error 字段）。

### 3.2 类型定义（TypeScript 消费方）

```typescript
// src/types/connectivity.ts (新增)
// 权威源: api-contracts.md §2.1 + spec §5.1

/** 单 source 联通结果 */
export interface SourceReadiness {
  /** 二态：'healthy' | 'unhealthy'（启动检测只看这两态） */
  status: 'healthy' | 'unhealthy';
  /** 启动耗时（仅 healthy），毫秒 */
  ready_ms?: number;
  /** 错误描述（仅 unhealthy），人类可读 */
  error?: string;
}

/** 联通响应（10 source 完整列表） */
export interface ConnectivityResponse {
  /** ISO 8601 联通检测时间戳 */
  checked_at: string;
  /** 10 source × readiness */
  sources: Record<LogSource, SourceReadiness>;
}
```

### 3.3 类型定义（Rust 提供方）

```rust
// src-tauri/src/models/connectivity.rs (新增)
// 权威源: api-contracts.md §2.1

use serde::{Deserialize, Serialize};

/// 联通结果（10 source 之一）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ReadinessStatus {
    Healthy,
    Unhealthy,
}

/// 单 source 联通结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SourceReadiness {
    pub status: ReadinessStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ready_ms: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// 联通响应 DTO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectivityReport {
    /// ISO 8601 联通检测时间戳（RFC 3339 格式）
    pub checked_at: String,
    /// 10 source 完整列表
    pub sources: std::collections::BTreeMap<String, SourceReadiness>,
}
```

### 3.4 字段约束

| 字段 | 类型 | 必填 | 约束 | 说明 |
|------|------|:----:|------|------|
| `checked_at` | `string` (ISO 8601) | ✅ | RFC 3339 UTC 格式 | 联通检测时间戳 |
| `sources` | `Record<LogSource, SourceReadiness>` | ✅ | **必须**包含 10 个 source 全部 | 前端可零信任遍历 |
| `sources[X].status` | `'healthy' \| 'unhealthy'` | ✅ | 二态（启动检测无 idle） | spec §5.1 |
| `sources[X].ready_ms` | `number` | ❌ | 仅 healthy；≥ 0 | 启动耗时 ms |
| `sources[X].error` | `string` | ❌ | 仅 unhealthy；≤ 200 字符 | 错误描述 |

### 3.5 10 source 字面量一致性

后端 `sources` 字段的 key 集合与前端 `LogSource` 类型必须**完全一致**（10 项）：

```
axum, scanner, db, asset, plugin, aigc, http, diagnostic, sse, workbench
```

任何增减 → 触发 contract 双向回流：
- 前端：更新 `LogSource` 联合类型 + `LogFilterBar` 按钮列表
- 后端：更新 `connectivity()` handler 的 readiness 探测函数（按 10 service 注入顺序）

### 3.6 不变式

```
INV-CR-01: ConnectivityReport.sources 必须包含 10 source 全部（缺一即 500 错误）
INV-CR-02: status = 'healthy' → ready_ms 必填，error 不应填
INV-CR-03: status = 'unhealthy' → error 必填，ready_ms 不应填
INV-CR-04: checked_at 必须是 UTC ISO 8601（如 2026-07-11T12:00:00.000Z）
INV-CR-05: 后端 sources key 集合 ⊆ 前端 LogSource 联合类型（多 key 视为 500）
```

---

## 4. 与 18-diagnostic schema 的关系

### 4.1 schema.sql 不修改

```
[本 change 19-source-health-monitor]
  ├─ 不修改 docs/contracts/schema.sql
  ├─ 不修改 src-tauri/src/db/migrations/*
  └─ 不新增 SQLite 表
```

### 4.2 18-diagnostic_issues 表复用

本 change 通过 `emit_diagnostic_issue()` 公共 API（18-diagnostic 已有）写入沉寂日志，复用现有表结构：

| 字段 | 本 change 写入值 |
|------|-----------------|
| `id` | UUID v4（18 函数生成） |
| `level` | `'warning'`（沉寂是 warn 级别） |
| `source` | `'manual'`（V1 复用 18 现有 enum；**V2 可加 `'source-health'` enum，需 schema 变更**） |
| `description` | `"{source} 已沉寂 {N}s"`（如 `"AXUM 已沉寂 35s"`） |
| `context_json` | `{"source": "axum", "lastSeenMs": ..., "thresholdMs": ..., "firstSeenIdleAtMs": ...}` |
| `code` | `null`（V1 沿用 18 既有 None） |
| `resolved` | `0`（新写入） |
| `resolved_at` | `null` |

> 🛑 **V1 限制**：DDL `source` CHECK 约束 = `('api','react','scanner','plugin','manual','unhandledrejection')`，本 change 用 `'manual'`。如需精确归因（区分 `scanner` source 沉寂 vs scanner 模块错误），**V2 加 `'source-health'` enum 值**（需 schema 迁移）。

---

## 5. 错误码表

| 错误码 | 触发场景 | 错误级别 | 用户提示 | 客户端处理 |
|--------|---------|---------|---------|-----------|
| `SH-CONNECTIVITY-001` | 联通 API 5xx | error | "启动联通检测失败" | 圆点全灰 + SourceHealthBanner「启动联通失败」+ 1 次自动重试 |
| `SH-CONNECTIVITY-002` | 联通 API 超时 (>2s) | warn | "启动联通超时" | 圆点全灰 + 1 次自动重试（10s 后）|
| `SH-CONNECTIVITY-003` | 联通 API 4xx | error | "联通端点不存在" | 圆点全灰 + console.error（**配置错误**，需 dev 排查）|
| `SH-CONNECTIVITY-004` | 联通 API 响应 JSON 解析失败 | error | "联通响应格式异常" | 圆点全灰 + console.error（**后端 bug**）|
| `SH-CONFIG-001` | 阈值字段越界（如 threshold=0） | warn | "阈值已重置为默认" | migrate 降级为 DEFAULT（10 store migrate） |
| `SH-CONFIG-002` | 阈值字段为 NaN | warn | "配置已重置为默认" | migrate 降级为 DEFAULT |
| `SH-EMIT-001` | emit_diagnostic_issue 失败 | warn | （不提示） | console.warn + 静默吞掉（R6 缓解）|
| `SH-LEGACY-301` | 旧路径 301 重定向 | info | （不提示） | 自动跟随 redirect（M1 双路由）|
| `SH-LEGACY-410` | 旧路径已删除（M4 后） | error | "诊断 API 已升级，请刷新应用" | 强制刷新 + 提示用户（V0.2+）|

> 🛑 **本 change 错误码不污染 18 既有错误码**：18 已有 `DIAG_*` 错误码体系，本 change 全部错误码以 `SH-` 前缀避免冲突。

---

## 6. 错误响应格式

### 6.1 后端错误（与 18 既有格式对齐）

```rust
// 复用 18-diagnostic 错误响应格式（spec §3.1.1 / 18 design §4）
#[derive(Debug, Serialize)]
pub struct ApiErrorResponse {
    pub error: ApiErrorBody,
    pub request_id: String,
}

#[derive(Debug, Serialize)]
pub struct ApiErrorBody {
    pub code: i32,           // 业务错误码（如 130001 = SH-CONNECTIVITY-001）
    pub severity: String,    // 'error' | 'warning' | 'info'
    pub message: String,     // 人类可读
}
```

### 6.2 前端错误处理契约

```typescript
// src/hooks/useSourceHealth.ts (新增)
// 联通错误统一处理：圆点全灰 + banner 提示

async function getConnectivity(): Promise<ConnectivityResponse> {
  try {
    const res = await fetch('/api/diagnostics/connectivity', {
      signal: AbortSignal.timeout(2000),  // 2s 超时
    });
    if (!res.ok) {
      // SH-CONNECTIVITY-001/003
      throw new Error(`HTTP ${res.status}`);
    }
    const json = await res.json();
    // SH-CONNECTIVITY-004: JSON 字段校验
    const required = ['checked_at', 'sources'];
    for (const k of required) {
      if (!(k in json)) throw new Error(`Missing field: ${k}`);
    }
    // SH-CONNECTIVITY-005: 10 source 完整性
    const expectedSources = ['axum', 'scanner', 'db', 'asset', 'plugin', 'aigc', 'http', 'diagnostic', 'sse', 'workbench'];
    for (const s of expectedSources) {
      if (!(s in json.sources)) throw new Error(`Missing source: ${s}`);
    }
    return json as ConnectivityResponse;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      // SH-CONNECTIVITY-002
      throw new Error('Connectivity timeout');
    }
    throw err;
  }
}
```

---

## 7. 域模型依赖图

```
                    ┌──────────────────────────┐
                    │  SourceHealthConfig      │  (前端持久化, 3 字段)
                    │  src/types/sourceHealthConfig.ts │
                    └────────────┬─────────────┘
                                 │ (useAppConfigStore 订阅)
                                 ↓
┌────────────────────────┐       │       ┌────────────────────────┐
│  SourceHealth          │←──────┘       │  ConnectivityReport    │
│  src/types/sourceHealth.ts │            │  src/types/connectivity.ts │
│                        │    (派生状态)   │  (后端响应, 10 source)  │
│  - status 三态         │←───────────────┤                        │
│  - lastSeenMs          │                │  - checked_at          │
│  - idleDurationMs      │                │  - sources[10]         │
└────────────┬───────────┘                └────────────────────────┘
             │
             │ (emit_diagnostic_issue when idle)
             ↓
┌────────────────────────────────────────────────────────────────┐
│  [18-diagnostic-issues-api] services::diagnostic::emit        │
│  INSERT INTO diagnostic_issues (source='manual', level='warning') │
│  表 DDL: schema.sql §13 (已固化, 不修改)                       │
└────────────────────────────────────────────────────────────────┘
```

---

## 8. 去重声明

经 grep 模式验证（**未读 SQLite `docs/.docmap/docmap.db`**）：

| 域模型 | 查询结果 |
|--------|----------|
| `SourceHealth` / `SourceHealthStatus` / `SourceHealthMap` | ✅ 无冲突（"sourceHealth" 命名空间独立） |
| `SourceHealthConfig` / `SourceHealthConfigFields` | ✅ 无冲突 |
| `ConnectivityReport` / `SourceReadiness` / `ConnectivityResponse` | ✅ 无冲突 |
| `LogSource` (10 source 联合类型) | ✅ 复用 12-bottom-panel-logs 既有定义 |
| `DiagnosticLevel` / `DiagnosticSource` | ✅ 复用 18-diagnostic-issues-api 既有定义 |
| `ModuleConfigContribution` | ✅ 复用 10-app-shell 既有定义 |
| `emit_diagnostic_issue` 函数 | ✅ 复用 18-diagnostic-issues-api 既有公共 API |

---

## 9. 三栏对照：Spec ↔ Domain ↔ Validation

| Spec 引用 | 域模型 | Validation 规则 |
|----------|--------|-----------------|
| spec §3 Invariant 1（状态机） | `SourceHealth` + `SourceHealthMap` | INV-SH-01~06 |
| spec §3 Invariant 2（阈值持久化）| `SourceHealthConfig` + 3 字段 | INV-SHC-01~05 + R1-R3 |
| spec §3 Invariant 3（反馈幂等）| `firstSeenIdleAtMs` + cooldown | INV-SH-05/06 + R4 |
| spec §5.1 联通 API 契约 | `ConnectivityReport` + `SourceReadiness` | INV-CR-01~05 + 联通响应校验 |
| spec §5.3 ModuleConfigContribution | `DIAGNOSTIC_HEALTH_CONTRIBUTION` | INV-SHC-01/05 + R1-R3 边界 |
| spec §6.2 useSourceHealth hook | `UseSourceHealthResult` | 返回类型字段约束 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-11 | 初稿：定义 3 个新域模型（SourceHealth / SourceHealthConfig / ConnectivityReport）+ 3 个不变式集合（INV-SH / INV-SHC / INV-CR）+ 错误码表（SH-* 前缀）+ schema.sql 不修改声明 + 18-diagnostic 复用说明 + 三栏对照 |
