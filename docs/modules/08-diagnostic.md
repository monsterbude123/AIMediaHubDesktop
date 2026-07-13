# 08 — 诊断问题 API（Diagnostic Issues API）

> **版本**: v1.0.0
> **日期**: 2026-07-10
> **状态**: 🟢 **已实现**（18-diagnostic-issues-api 实施 + Review 4.43/5.0 APPROVE + DOC SYNC #2 完成）
> **提供方**: 18-diagnostic-issues-api（Rust/Axum/SQLite + emit 公共 API）
> **消费方**: 15-bottom-panel-problems（React UI，ProblemListView/FilterBar/Item/Detail）
> **父变更**: 07-diagnostic-feedback（已归档，仅前端 toast/clipboard，无后端 issue 存储；本 change 填补后端空缺）

---

## 0. 设计动机

07-diagnostic-feedback 在 2026-07-06 归档时，**仅提供前端错误反馈（toast + 环形缓冲 + 诊断包 clipboard）**，**未涉及后端 issues 存储 API**。15-bottom-panel-problems（BottomPanel 5-Tab 中的 Problems Tab）在 Phase 4 contract 阶段引用了 4 个 `/api/diagnostic/*` 端点，但实际 `src-tauri/src/api/mod.rs` 中**没有**这些路由。

**填补方案（18-diagnostic-issues-api）**：
- 新增 4 个 REST 端点 + 1 个 emit 公共 API + 1 张 SQLite 表 + 1 个 ZIP 导出
- 与 15 消费方契约 **100% 字面一致**（避免 §0 校准触发条件 #1）
- 路由前缀 `/api/diagnostic/*`（不带 v1，design §2.4 D1 决策，user-approved）

## §0 摘要

- **功能**: 诊断问题 API（4 端点 + 1 公共 API + SQLite 持久化 + ZIP 导出）
- **职责**: 错误捕获 + 诊断包导出（meta + incidents + logs）；供 15/16 消费
- **状态**: 🟢 已实现（18-diagnostic-issues-api, Review 4.43/5, 18 contract test 100% PASS, M1 迁移 /api/diagnostics/*）
- **DoD**: 4 端点 + emit 公共 API + diagnostic_issues 表 + ZIP 导出

> **何时读**: 实现 15/16 消费方 / 写诊断问题捕获 / 写诊断包导出
> **不读**: 写资产管理 / 任务队列 / 标签（这些模块与诊断独立）| [返回 INDEX](../INDEX.md)
---

## 1. 能力矩阵（6 Capabilities）

| # | Capability | 端点/函数 | 状态 |
|:-:|-----------|-----------|:--:|
| **C1** | 列出问题 | `GET /api/diagnostic/issues?level=&source=&resolved=&from=&to=&limit=` | 🟢 已实现 |
| **C2** | 单条删除（idempotent） | `DELETE /api/diagnostic/issues/{id}` | 🟢 已实现 |
| **C3** | 按 resolved 状态批量清空 | `DELETE /api/diagnostic/issues?resolved=true` | 🟢 已实现 |
| **C4** | ZIP 诊断包导出 | `GET /api/diagnostic/export`（meta.json + incidents.json + system.log） | 🟢 已实现 |
| **C5** | migration 落盘 | `db/migrations/015_diagnostic_issues.sql` | 🟢 已实现 |
| **C6** | 业务侧写入公共 API | `services::diagnostic::emit_diagnostic_issue(...)` | 🟢 已实现（签名锁定 design §2.4 D5） |

---

## 2. 4 端点契约（与 15 消费方字面一致）

> **消费方契约来源**: `docs/archive/done/15-bottom-panel-problems/contracts/api-contracts.md` §1.1.1/1.2.1/1.3.1/1.4.1
> **D1 决策**: 路由前缀 `/api/diagnostic/*`（不带 v1，user-approved；与既有 `/api/v1/*` 命名约定有偏差但被 D1 显式接受）

### 2.1 C1 — GET /api/diagnostic/issues（列出问题）

| 维度 | 字面 | 备注 |
|------|------|------|
| Method + Path | `GET /api/diagnostic/issues` | — |
| Query 参数 | `level` (error/warning/info) / `source` (api/react/scanner/plugin/manual/unhandledrejection) / `resolved` (true/false) / `from` (ISO 8601) / `to` (ISO 8601) / `limit` (1-1000, 默认 100) | `limit > 1000` 或 `limit == 0` → 400 |
| 响应 | `{ success: true, data: { issues: DiagnosticIssue[], total: number, unresolved: number }, request_id: UUID }` | `total` 是过滤前总数，`unresolved` 是未解决数 |
| 排序 | `ORDER BY created_at DESC` | — |
| 字段 | id / level / source / description / context (object) / code (number?) / resolved (boolean) / timestamp (ISO 8601) | `created_at` 重命名为 `timestamp` |
| 错误 | 400（参数非法）/ 500（DB 故障） | AppError 4 级枚举复用 |

### 2.2 C2 — DELETE /api/diagnostic/issues/{id}（单条删除）

| 维度 | 字面 | 备注 |
|------|------|------|
| Method + Path | `DELETE /api/diagnostic/issues/{id}` | — |
| 响应 | `{ success: true, data: { deleted: number }, request_id: UUID }` | **idempotent** — 不存在返回 `deleted: 0`（不报错） |
| 错误 | 500（DB 故障） | — |

### 2.3 C3 — DELETE /api/diagnostic/issues?resolved=true（批量清空）

| 维度 | 字面 | 备注 |
|------|------|------|
| Method + Path | `DELETE /api/diagnostic/issues?resolved=true` | **必填 `resolved=true`**（其他值 → 400） |
| 响应 | `{ success: true, data: { deleted: number }, request_id: UUID }` | 返回删除条数（可能 0） |
| 错误 | 400（缺参 / `resolved=false`）/ 500（DB 故障） | — |

### 2.4 C4 — GET /api/diagnostic/export（ZIP 导出）

| 维度 | 字面 | 备注 |
|------|------|------|
| Method + Path | `GET /api/diagnostic/export` | — |
| 响应 Content-Type | `application/zip` | — |
| 响应 Content-Disposition | `attachment; filename="amh-diagnostic-{YYYYMMDD-HHMMSS}.zip"` | 时间戳格式 `2026-07-10T143022` |
| ZIP 包含文件 | `meta.json`（必含）/ `incidents.json`（必含）/ `system.log`（可选，design D7 优雅降级） | 3 个文件名硬编码常量（无用户输入拼接，**0 ZIP 路径穿越风险**） |
| 限制 | incidents LIMIT 10000 + system.log ≤ 1MB（design D7/D8 决策） | — |
| 错误 | 500（ZIP 失败 → `map_zip_err` → `AppError::Critical`） | — |

---

## 3. emit 公共 API（design §2.4 D5 签名锁定）

> **核心约束**: 同步函数（非 `async fn`），调用方必须在 `multi_thread` Tokio runtime 上下文中（Tauri 生产环境天然满足）。

```rust
// src-tauri/src/services/diagnostic.rs:28-35
pub fn emit_diagnostic_issue(
    pool: &SqlitePool,                                    // 1. SQLite 连接池
    level: DiagnosticLevel,                               // 2. error/warning/info
    source: DiagnosticSource,                             // 3. api/react/scanner/plugin/manual/unhandledrejection
    description: &str,                                    // 4. 简短描述
    context: Value,                                       // 5. 任意 JSON（request_id, url, stack, ...）
    code: Option<i32>,                                    // 6. 业务错误码（可空）
) -> Result<(), AppError>                                 // 7. emit 失败不阻断主流程（D6）
```

### 3.1 行为契约

1. 生成 UUID v4
2. 序列化 context JSON（失败回退到 `"{}"`）
3. `tokio::task::block_in_place` + 同步 INSERT（防高频调用阻塞 async runtime）
4. 返回 `Result<(), AppError>` — **emit 失败不阻断主流程**（emit 是诊断而非业务核心）

### 3.2 失败语义

- 写入失败 → `AppError::Critical { code: 100001, ... }`（非阻断）
- 调用方常见 pattern：
  ```rust
  if let Err(e) = emit_diagnostic_issue(&pool, ..., ) {
      tracing::warn!("emit failed: {}", e);
  }
  ```

### 3.3 签名锁定 (LOCKED)

12-bottom-panel-logs V9 报告 §10 显式确认本函数签名；**任何修改需回流 design**（触发 §0 校准触发条件 #1/#2）。

### 3.4 调用方接入点（V2 集成计划）

| 业务模块 | 集成位置 | 状态 |
|---------|---------|:--:|
| 02-asset-management | `services/scanner/` + `api/assets.rs` 错误处理路径 | 🔴 V2 集成 |
| 05-task-queue | `services/task_queue/` 任务失败路径 | 🔴 V2 集成 |
| 09-model-management | `services/model_management/scanner.rs` 扫描失败路径 | 🔴 V2 集成 |
| 12-bottom-panel-logs | LogsLayer 错误码路径 | 🟡 已设计（V2 集成） |
| 15-bottom-panel-problems | 自身不调用，仅消费 | 🟢 N/A |

---

## 4. 数据库 schema（docs/contracts/schema.sql §13）

> 权威来源: `docs/contracts/schema.sql` L242-L258

```sql
CREATE TABLE diagnostic_issues (
    id           TEXT PRIMARY KEY,                          -- UUID v4
    level        TEXT NOT NULL CHECK (level IN ('error','warning','info')),
    source       TEXT NOT NULL CHECK (source IN ('api','react','scanner','plugin','manual','unhandledrejection')),
    description  TEXT NOT NULL,
    context_json TEXT NOT NULL DEFAULT '{}',                -- JSON: {request_id, url, stack, ...}
    code         INTEGER,                                    -- 业务错误码（可空）
    resolved     INTEGER NOT NULL DEFAULT 0,                -- 0/1
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    resolved_at  TEXT                                        -- ISO 8601 when resolved=1
);

CREATE INDEX idx_diag_resolved ON diagnostic_issues(resolved, created_at DESC);
CREATE INDEX idx_diag_created  ON diagnostic_issues(created_at DESC);
```

### 4.1 索引设计理由

- `idx_diag_resolved (resolved, created_at DESC)`: 覆盖 `WHERE resolved=? ORDER BY created_at DESC`（C3 批量清空 + C1 过滤 resolved）
- `idx_diag_created (created_at DESC)`: 覆盖 `ORDER BY created_at DESC LIMIT ?`（C1 默认列表）

### 4.2 软删除语义

- `resolved` 字段表达"已解决"（不是 DELETE）
- 真正的物理删除仅由 C2/C3 主动触发
- 设计决策: 保留历史 → 用户可回看 → 支持审计

### 4.3 迁移一致性

- SQLx migration `015_diagnostic_issues.sql` 与 schema.sql §13 **100% 字面一致**
- `sqlx::migrate!()` 启动时自动执行
- 18 实施 18 contract test 中 `sqlx::migrate!` 自动验证（PRAGMA 9 列 + 2 索引）

---

## 5. 错误码契约（与 15 消费方字面对齐）

| 端点 | 场景 | 契约 | 实现位置 | AppError 映射 |
|------|------|------|---------|--------------|
| GET /issues | `limit=0` | 400 | `api/diagnostic.rs:42-46` | `AppError::Error{status: BAD_REQUEST}` |
| GET /issues | `limit=1001` | 400 | `api/diagnostic.rs:42-46` | `AppError::Error{status: BAD_REQUEST}` |
| GET /issues | `level=foo` | 400 | `api/diagnostic.rs:52-58` | `AppError::Error{status: BAD_REQUEST}` |
| GET /issues | `source=bar` | 400 | `api/diagnostic.rs:60-70` | `AppError::Error{status: BAD_REQUEST}` |
| GET /issues | DB 故障 | 500 | `api/diagnostic.rs:113-118` | `AppError::Critical{code: 100001, ...}` |
| DELETE /{id} | 不存在 | 200 idempotent | `api/diagnostic.rs:175` | `rows_affected as i64` → 0 |
| DELETE /{id} | 重复删除 | 200 idempotent | 同上 | 同上 |
| DELETE ?resolved=true | 缺参 | 400 | `api/diagnostic.rs:192-198` | `AppError::Error{status: BAD_REQUEST}` |
| DELETE ?resolved=true | `resolved=false` | 400 | 同上 | 同上 |
| DELETE ?resolved=true | DB 故障 | 500 | `api/diagnostic.rs:202-207` | `AppError::Critical` |
| GET /export | ZIP 失败 | 500 | `api/diagnostic.rs:309-315` | `map_zip_err` → `AppError::Critical` |

> **DRIFT 校验**: 0 漂移 = 11 错误场景 100% 字面一致 ✅（见 [18 acceptance-scorecard §4.3](../archive/done/18-diagnostic-issues-api/acceptance-scorecard.md#43-错误码自检-15-1111-114)）

---

## 9. 不变式（Invariants）

| ID | 描述 | 实施位置 |
|----|------|----------|
| **INV-DIAG-01** | `diagnostic_issues` 软删除（`resolved` 字段），不物理删除 | `api/diagnostic.rs` C3 只 `UPDATE ... SET resolved=1`（不 DELETE） |
| **INV-DIAG-02** | emit 不阻塞（`block_in_place` 保护） | `services/diagnostic.rs:43` `block_in_place` 包裹 |
| **INV-DIAG-03** | emit 失败不阻断主流程（D6） | `emit_diagnostic_issue` 返回 `Result<(), AppError>`，调用方决定 warn or 静默 |
| **INV-DIAG-04** | ZIP 文件名硬编码常量（无用户输入拼接） | `api/diagnostic.rs` ZIP 3 文件名（`meta.json`/`incidents.json`/`system.log`） |
| **INV-DIAG-05** | 4 端点 + 1 emit 公共 API 不修改 15 消费方契约（消费方零回流） | 18 端点路由/字段/错误码 100% 对齐 15 字面契约 |

---
