# Tasks: 18-diagnostic-issues-api

> **Change**: 18-diagnostic-issues-api | **Capabilities**: C1–C6  
> **阶段**: plan (Phase 5) | **日期**: 2026-07-09  
> **策略**: 方案 A × 4（路由 `/api/diagnostics/*`（2026-07-11 19 M1 迁移后复数，原始单数路径 301 重定向 1 release）+ 单表 + ZIP + emit 函数）  
> **契约**: 消费方 [15-bottom-panel-problems/contracts/api-contracts.md](../15-bottom-panel-problems/contracts/api-contracts.md) (权威)
> **设计**: [design.md](design.md)  
> **原型**: 无（OS2 跳过原型阶段 — 纯后端，无 UI）  
> **总估时**: 2-3 天 | **依赖**: 01-scaffold-foundation ✅ (Axum/SQLx/AppError) + 02-asset-management ✅ (DB/migration 模式) + 03-default-asset-mount ✅ (migration 014 模式)
>
> **2026-07-11 M1 迁移注记**: 19-source-health-monitor 实施时 4 端点 URL 从单数 `/api/diagnostic/*` 改为复数 `/api/diagnostics/*`（详见 [design.md §2.1](design.md) 与 19 设计 §3 D5）。命名空间标识符（`api/diagnostic.rs` / `services::diagnostic` 等）保持单数不变 — 仅 URL 字符串从单数改复数。下方任务中的 `src-tauri/src/api/diagnostic.rs` 引用均为文件路径，未变更。

---

## 任务符号说明

| 符号 | 含义 | 说明 |
|:----:|------|------|
| 🔴 RED | Contract Test 骨架 | 先写失败测试，标记 `#[ignore]` |
| 🟢 GREEN | Production Code | 实现让测试通过的最小代码 |
| ♻️ REFACTOR | 优化/重构 | 不改行为，仅改善结构 |
| 🔗 | 依赖 | 引用 contracts/ 或 specs/ 中的定义 |
| [TDD] | TDD 标记 | 严格按 RED → GREEN → REFACTOR 顺序 |
| [CONTRACT_TEST] | 契约测试 | 对齐 15 消费方契约 |
| [DRIFT_CHECK] | 漂移检测 | 编码后契约 vs 代码自检 |

---

## 关键阻塞项

| 阻塞项 | 影响 Capability | 缓解 |
|--------|:------------:|------|
| **`zip` crate 新增依赖** (D3 决策) | C4 (export) | 选 `zip = "2"` 稳定版；先在 Cargo.toml 声明 + `cargo build` 验证 |
| **路由前缀偏离 mod.rs 既有约定** (D1 决策) | C1-C4 (4 端点) | design §2.1 方案对比已决；与 15 消费方契约字面一致 |
| **emit INSERT 频率风险** (D5 决策) | C6 (公共 API) | `tokio::task::block_in_place` + 单测覆盖 1000 次/秒压测 |

---

## 阶段 1: C5 — 数据库表 + 索引（估时 30min）

> **目标**: migration 015 执行成功 + `diagnostic_issues` 表存在 + 2 索引存在 + 已有测试全通过
> **验证**: `sqlx::migrate!` 无错误 + `PRAGMA table_info` + `PRAGMA index_list`
> **依赖**: 无（02/03/14 提供 DB 模式）

### 1.1 Migration

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 1.1.1 | 创建 `src-tauri/src/db/migrations/015_diagnostic_issues.sql` — `CREATE TABLE diagnostic_issues` (id/level/source/description/context_json/code/resolved/created_at/resolved_at) + CHECK 约束 + 2 索引 `(resolved, created_at DESC)` + `(created_at DESC)` | 🟢 GREEN | 15min | — | [design.md §4.4](../18-diagnostic-issues-api/design.md#44-数据库迁移); proposal §Schema |
| 1.1.2 | `cargo test` 确认所有已有测试通过（migration 015 被 sqlx::migrate! 自动执行） | 🟢 GREEN | 5min | 1.1.1 | — |
| 1.1.3 | 验证：`sqlite3` 检查 `PRAGMA table_info(diagnostic_issues)` 含 9 列 + `PRAGMA index_list(diagnostic_issues)` 含 2 索引 | 🟢 GREEN | 10min | 1.1.2 | design.md §4.4 DDL |

**C5 完成标准**: ✅ migration 015 执行成功 + 表含 9 列 + 2 索引 + CHECK 约束生效 + 已有测试全通过

---

## 阶段 2: C6 — emit 公共 API（估时 1h）

> **目标**: `services::diagnostic::emit_diagnostic_issue()` 编译通过 + 5 个单元测试全过
> **验证**: `cargo test services::diagnostic` 全绿
> **依赖**: C5 (表存在)

### 2.1 领域模型

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 2.1.1 | 创建 `src-tauri/src/models/diagnostic.rs` — `pub enum DiagnosticLevel { Error, Warning, Info }` + `as_str()` | 🟢 GREEN | 5min | — | proposal §Schema (level CHECK) |
| 2.1.2 | 同一文件 — `pub enum DiagnosticSource { Api, React, Scanner, Plugin, Manual, UnhandledRejection }` + `as_str()` | 🟢 GREEN | 5min | — | proposal §Schema (source CHECK) |
| 2.1.3 | 同一文件 — `pub struct DiagnosticIssueRow { id, level, source, description, context_json, code, resolved, created_at, resolved_at }` + `#[derive(sqlx::FromRow)]` | 🟢 GREEN | 10min | 2.1.1, 2.1.2 | design.md §4.2; 15 §1.1.3 |
| 2.1.4 | 同一文件 — `pub struct IssuesListQuery { level: Option<String>, source: Option<String>, resolved: Option<bool>, from: Option<String>, to: Option<String>, limit: Option<u32> }` + `#[derive(serde::Deserialize)]` | 🟢 GREEN | 10min | — | 15 §1.1.2 |
| 2.1.5 | 同一文件 — `pub struct ClearResolvedQuery { resolved: Option<String> }`（仅 `?resolved=true` 命中） | 🟢 GREEN | 5min | — | 15 §1.3.1 |
| 2.1.6 | 同一文件 — `pub struct ExportMeta { app, version, generated_at, issue_count }` + `pub struct DiagnosticIssueDetail` (JSON 输出用, `resolved: bool` 而非 `i64`) | 🟢 GREEN | 10min | 2.1.3 | design.md §4.6; 15 §1.4.2 |
| 2.1.7 | 修改 `src-tauri/src/models/mod.rs` — 追加 `pub mod diagnostic;` | 🟢 GREEN | 1min | 2.1.1 | — |
| 2.1.8 | `cargo build` 确认编译通过 | 🟢 GREEN | 3min | 2.1.7 | — |

### 2.2 emit 公共 API + 单测

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 2.2.1 | 创建 `src-tauri/src/services/diagnostic.rs` — `pub fn emit_diagnostic_issue(pool, level, source, description, context, code) -> Result<(), AppError>` 含 `tokio::task::block_in_place` 包裹 INSERT | 🟢 GREEN [TDD] | 15min | 2.1.1, 2.1.2, 1.1.1 | design.md §4.5 D5/D6 |
| 2.2.2 | 同一文件 — `#[cfg(test)] mod tests` 5 个单测：① 正常写入 + 行数 +1 ② context 为 `{}` 默认值 ③ code 为 None → 字段为 NULL ④ level='error' 写入成功 ⑤ 高频 1000 次调用不 panic（性能 smoke） | 🟢 GREEN [TDD] | 20min | 2.2.1 | design.md §7 G1 单元 |
| 2.2.3 | 修改 `src-tauri/src/services/mod.rs` — 追加 `pub mod diagnostic;` | 🟢 GREEN | 1min | 2.2.1 | — |
| 2.2.4 | `cargo test services::diagnostic` 全部 5 个单测通过 | 🟢 GREEN | 5min | 2.2.2 | design.md §7 G1 |

**C6 完成标准**: ✅ emit 编译通过 + 5 单测全过 + 1000 次/秒无 panic + 写库成功

---

## 阶段 3: C1 — GET /api/diagnostics/issues 列表（估时 2h）

> **目标**: list_issues handler + 8 个 contract test 全过
> **验证**: `cargo test --test diagnostic_api_contract_test`
> **依赖**: C5 (表) + C6 (模型 + emit 单元) 

### 3.1 🔴 RED: Contract Test 骨架

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 3.1.1 | 创建 `src-tauri/tests/diagnostic_api_contract_test.rs` — `mod common { fn test_app() }` + `mod list_issues` 8 个 contract test 骨架（全部 `#[ignore]`） | 🔴 RED [CONTRACT_TEST] [TDD] | 30min | C5, 2.1.4 | 15 §1.1; design.md §7 G5 |

**8 个 contract test 清单**:
| # | 场景 | HTTP | 验证 | 契约 |
|---|------|------|------|------|
| L1 | 列表为空 | GET | 200 `{issues:[], total:0, unresolved:0}` | 15 §1.1.3 |
| L2 | 列表含 3 条 (混合 level/source) | GET | 200 `{issues:[3], total:3, unresolved:N}` | 15 §1.1.3 |
| L3 | 按 `?level=error` 过滤 | GET | 200 仅含 error | 15 §1.1.2 |
| L4 | 按 `?resolved=true` 过滤 | GET | 200 仅含已解决 | 15 §1.1.2 |
| L5 | `?limit=0` 边界 | GET | 400 | 15 §1.1.4 |
| L6 | `?limit=1001` 超界 | GET | 400 | 15 §1.1.2 INV-API-LIMIT-01 |
| L7 | `?level=foo` 非法枚举 | GET | 400 | 15 §1.1.4 |
| L8 | DB 故障 → 500 | GET | 500 (使用 mock 或断连) | 15 §1.1.4 |

### 3.2 🟢 GREEN: list_issues handler

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 3.2.1 | 创建 `src-tauri/src/api/diagnostic.rs` — `pub async fn list_issues(State, Query<IssuesListQuery>)` 框架（参数校验 + 动态 SQL + JSON 包装） | 🟢 GREEN [DRIFT_CHECK] | 30min | 3.1.1, 2.1.4 | design.md §4.3; 15 §1.1 |
| 3.2.2 | 同 handler — 参数校验：limit ∈ [1, 1000]、level ∈ {error,warning,info}、source ∈ 6 枚举、resolved bool 解析 | 🟢 GREEN | 20min | 3.2.1 | 15 §1.1.2; design.md §6 D9 |
| 3.2.3 | 同 handler — 动态 SQL：WHERE 子句根据可选 filter 拼装；ORDER BY created_at DESC；LIMIT 100 | 🟢 GREEN | 15min | 3.2.2 | design.md §4.1 |
| 3.2.4 | 同 handler — 二次查询 total + unresolved（不依赖 filter 的全表统计） | 🟢 GREEN | 10min | 3.2.3 | 15 §1.1.3 (`total, unresolved`) |
| 3.2.5 | 同 handler — JSON 包装: `{success:true, data:{issues, total, unresolved}, request_id:uuid}` + 字段映射 `created_at→timestamp`(ISO 8601) + `resolved INT→bool` | 🟢 GREEN [DRIFT_CHECK] | 15min | 3.2.4 | 15 §1.1.3 + §0 字段映射; design.md §6 D9 |
| 3.2.6 | 取消 8 个 contract test `#[ignore]`，逐个验证通过 | 🟢 GREEN | 10min | 3.2.5, 3.1.1 | 15 §1.1; design.md §7 G5 |
| 3.2.7 | `cargo test list_issues` 全部 8 个 contract test 通过 | 🟢 GREEN | 5min | 3.2.6 | — |

**C1 完成标准**: ✅ list_issues 编译通过 + 8 contract test 全过 + 字段映射 (timestamp/resolved bool) 100% 对齐 15 消费方契约

---

## 阶段 4: C2 + C3 — DELETE 单条 + 批量清除（估时 1.5h）

> **目标**: delete_one + clear_resolved handler + 6 个 contract test 全过
> **验证**: `cargo test --test diagnostic_api_contract_test` 14 个全过
> **依赖**: C1 (handler 模块就绪 + 测试 harness)

### 4.1 🔴 RED: Contract Test 骨架

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 4.1.1 | 在 `tests/diagnostic_api_contract_test.rs` 追加 `mod delete_one_issue` 3 个骨架（全部 `#[ignore]`） | 🔴 RED [CONTRACT_TEST] [TDD] | 15min | 3.2.6 | 15 §1.2 |

**3 个 contract test**:
| # | 场景 | HTTP | 验证 | 契约 |
|---|------|------|------|------|
| D1 | 删除存在 | DELETE /{id} | 200 `{deleted:1}` | 15 §1.2.2 |
| D2 | 删除不存在 | DELETE /{nonexist} | 404 (idempotent) | 15 §1.2.2 |
| D3 | 重复删除同一 id | DELETE /{id} 两次 | 200 + 404 | 15 §1.2.3 |

| 4.1.2 | 同文件追加 `mod clear_resolved_issues` 3 个骨架（全部 `#[ignore]`） | 🔴 RED [CONTRACT_TEST] [TDD] | 15min | 3.2.6 | 15 §1.3 |

**3 个 contract test**:
| # | 场景 | HTTP | 验证 | 契约 |
|---|------|------|------|------|
| C1 | 缺 `?resolved=true` | DELETE /issues | 400 | 15 §1.3.2 |
| C2 | `?resolved=false` 非法 | DELETE /issues?resolved=false | 400 | 15 §1.3.1 (必填 true) |
| C3 | 清除 5 条已解决 + 0 条未解决 | DELETE /issues?resolved=true | 200 `{deleted:5}` | 15 §1.3.2 |

### 4.2 🟢 GREEN: DELETE handlers

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 4.2.1 | `src-tauri/src/api/diagnostic.rs` — `pub async fn delete_one_issue(State, Path<String>)` — 查询 + DELETE + 返回 `{deleted:1}` | 🟢 GREEN [DRIFT_CHECK] | 15min | 4.1.1 | 15 §1.2.2; design.md §4.3 |
| 4.2.2 | 同 handler — 404 处理 (idempotent: 静默返回 `{deleted:0}` 而非 404, 符合 15 §1.2.2 静默成功说明) | 🟢 GREEN | 10min | 4.2.1 | 15 §1.2.2 (idempotent 决策) |
| 4.2.3 | 取消 3 个 D* test `#[ignore]`，逐个验证 | 🟢 GREEN | 5min | 4.2.2, 4.1.1 | 15 §1.2 |
| 4.2.4 | `src-tauri/src/api/diagnostic.rs` — `pub async fn clear_resolved_issues(State, Query<ClearResolvedQuery>)` — 校验 `resolved=Some("true")` → 400 否则; DELETE WHERE resolved=1 | 🟢 GREEN [DRIFT_CHECK] | 20min | 4.1.2, 2.1.5 | 15 §1.3; design.md §4.3 |
| 4.2.5 | 取消 3 个 C* test `#[ignore]`，逐个验证 | 🟢 GREEN | 5min | 4.2.4, 4.1.2 | 15 §1.3 |
| 4.2.6 | `cargo test` 全部 14 个 contract test 通过（8 list + 3 delete_one + 3 clear） | 🟢 GREEN | 5min | 4.2.3, 4.2.5 | — |

**C2 + C3 完成标准**: ✅ 2 DELETE handler 编译通过 + 6 contract test 全过 + 14 累计 test 全过

---

## 阶段 5: C4 — GET /api/diagnostics/export ZIP（估时 2h）

> **目标**: export_diagnostic_bundle handler + 4 个 contract test + ZIP 解压验证
> **验证**: `cargo test export` + Python 解压
> **依赖**: C1 (JSON 包装模式) + C2/C3 (查询模式)

### 5.1 🔴 RED: Contract Test 骨架

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 5.1.1 | 在 `tests/diagnostic_api_contract_test.rs` 追加 `mod export_diagnostic_bundle` 4 个骨架（全部 `#[ignore]`） | 🔴 RED [CONTRACT_TEST] [TDD] | 20min | 4.2.6 | 15 §1.4; design.md §4.6 |

**4 个 contract test**:
| # | 场景 | HTTP | 验证 | 契约 |
|---|------|------|------|------|
| E1 | 导出 3 条 | GET | 200 Content-Type=application/zip, Content-Disposition 含 `amh-diagnostic-*.zip` | 15 §1.4.2 |
| E2 | ZIP 解压验证 (用 zip crate 解析) | GET | ZIP 内 3 文件: meta.json/incidents.json/system.log | 15 §1.4.2 |
| E3 | 空表导出 | GET | 200 ZIP 仍合法, incidents.json 为 `[]` | design.md §4.6 D8 |
| E4 | system.log 缺失 (log 文件不存在) | GET | 200 ZIP 仍合法, 仅含 meta + incidents | design.md §4.6 (可选 log) |

### 5.2 🟢 GREEN: export handler

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 5.2.1 | `Cargo.toml` — 追加 `zip = "2"` 依赖（workspace 共享） | 🟢 GREEN | 5min | — | design.md §6 D3 |
| 5.2.2 | `cargo build` 确认 zip crate 编译通过 | 🟢 GREEN | 5min | 5.2.1 | — |
| 5.2.3 | `src-tauri/src/api/diagnostic.rs` — `pub async fn export_diagnostic_bundle(State) -> Result<Response, AppError>` 框架 | 🟢 GREEN [DRIFT_CHECK] | 20min | 5.1.1 | design.md §4.6; 15 §1.4 |
| 5.2.4 | 同 handler — 1) SELECT * FROM diagnostic_issues ORDER BY created_at DESC LIMIT 10000 | 🟢 GREEN | 10min | 5.2.3 | design.md §4.6 D8 |
| 5.2.5 | 同 handler — 2) 构造 meta.json (app/version/generated_at/issue_count) | 🟢 GREEN | 10min | 5.2.4 | design.md §4.6 |
| 5.2.6 | 同 handler — 3) 构造 incidents.json (issues 数组, 字段映射) | 🟢 GREEN | 10min | 5.2.4 | 15 §1.4.2 |
| 5.2.7 | 同 handler — 4) 可选 system.log (read_recent_logs(1MB), 文件不存在时跳过) | 🟢 GREEN | 15min | 5.2.4 | design.md §6 D7 |
| 5.2.8 | 同 handler — 5) 响应包装: `Content-Type: application/zip` + `Content-Disposition: attachment; filename="amh-diagnostic-{ts}.zip"` + zip bytes | 🟢 GREEN [DRIFT_CHECK] | 15min | 5.2.7 | 15 §1.4.2 (字面一致) |
| 5.2.9 | 取消 4 个 E* test `#[ignore]`，逐个验证通过 | 🟢 GREEN | 10min | 5.2.8, 5.1.1 | design.md §7 G5 |
| 5.2.10 | `cargo test export` 全部 4 个 contract test 通过 | 🟢 GREEN | 5min | 5.2.9 | — |

**C4 完成标准**: ✅ export handler 编译通过 + 4 contract test 全过 + ZIP 解压验证 meta+incidents+log 3 文件齐备 + Content-Disposition 与 15 消费方契约 §1.4.2 字面一致

---

## 阶段 6: C1-C4 — 路由集成（估时 20min）

> **目标**: `mod.rs` + `diagnostic::build_routes()` 集成，4 端点全部可经 Axum 命中
> **验证**: 启动 app + `curl -X GET /api/diagnostics/issues` 返回 200
> **依赖**: C1 + C2 + C3 + C4 (4 handler 全 ready)

### 6.1 路由注册

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 6.1.1 | `src-tauri/src/api/diagnostic.rs` 末尾 — `pub fn build_routes() -> axum::Router<AppState>` 拼接 4 端点 (3 routes via `.route()` chain) | 🟢 GREEN | 10min | 5.2.10 | design.md §4.3 |
| 6.1.2 | `src-tauri/src/api/mod.rs` — 追加 `pub mod diagnostic;` (第 6 行) | 🟢 GREEN | 1min | 6.1.1 | — |
| 6.1.3 | `src-tauri/src/api/mod.rs` — 在 `build_router()` 末尾追加 `.merge(diagnostic::build_routes())` | 🟢 GREEN | 3min | 6.1.2 | design.md §4.3 |
| 6.1.4 | `cargo build` 确认编译通过 | 🟢 GREEN | 5min | 6.1.3 | — |
| 6.1.5 | 启动 app (本地 + dev service) → `curl -X GET http://localhost:14230/api/diagnostics/issues` → 200 + `{issues:[], total:0, unresolved:0}` | 🟢 GREEN | 5min | 6.1.4 | 15 §1.1 端到端 |

**集成完成标准**: ✅ 4 端点全部经 mod.rs 暴露 + curl 验证 GET /issues 返回 200

---

## 阶段 7: 集成验证 + 文档同步（估时 1h）

> **目标**: 全量回归 + 文档影响清单全部更新 + DRIFT_CHECK
> **依赖**: C1-C6 全部完成 + C5 migration 落盘

### 7.1 全量测试

| # | Task | 标记 | 估时 | 依赖 |
|---|------|:----:|------|------|
| 7.1.1 | `cargo test` — 确认所有 Rust 测试通过（已有 + 5 emit 单测 + 14 contract test = 19 新增） | 🟢 GREEN | 10min | 6.1.5 |
| 7.1.2 | `cargo clippy --all-targets --all-features` — 0 警告 | 🟢 GREEN | 5min | 7.1.1 |

### 7.2 DRIFT_CHECK (契约 vs 代码自检)

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 7.2.1 | 字段映射自检表 — 4 端点响应 schema 逐字段与 15 消费方契约 §1 对比 (timestamp ISO 8601 / resolved bool / deleted number / success/data/request_id 包装) | 🟢 GREEN [DRIFT_CHECK] | 10min | 7.1.1 | 15 §1.1-1.4 + §3 |
| 7.2.2 | 错误码自检表 — 4 端点错误响应 (400/404/500) 与 15 消费方契约 §3.1 (推测格式) + §3.3 (toast 映射) 对比 | 🟢 GREEN [DRIFT_CHECK] | 5min | 7.2.1 | 15 §3.1, §3.3 |
| 7.2.3 | 路由自检表 — 4 端点 URL 路径 + Method 与 15 消费方契约 §1.1.1/1.2.1/1.3.1/1.4.1 字面对比 | 🟢 GREEN [DRIFT_CHECK] | 5min | 7.2.1 | 15 §1.1-1.4 |

**DRIFT_CHECK 标准**: 0 漂移 = 全部 3 张自检表 100% 字面一致

### 7.3 文档同步 (DOC SYNC #1)

| # | Task | 标记 | 估时 | 依赖 | 契约引用 |
|---|------|:----:|------|------|----------|
| 7.3.1 | `docs/contracts/schema.sql` — 追加 `diagnostic_issues` 表 + 2 索引 (与 015 migration 完全一致) | 🟢 GREEN | 5min | 7.2.3 | design.md §5 #1 |
| 7.3.2 | `docs/ARCHITECTURE.md` §1.1 — 新增 18-diagnostic-issues-api 模块行 | 🟢 GREEN | 5min | 7.3.1 | design.md §5 #2 |
| 7.3.3 | `docs/ARCHITECTURE.md` §1 (全景图) — 平台核心层新增「诊断问题服务」框 | 🟢 GREEN | 5min | 7.3.2 | design.md §5 #3 |
| 7.3.4 | 创建 `docs/modules/08-diagnostic.md` — 模块设计文档 (领域模型 + API + 数据流 + emit 契约) | 🟢 GREEN | 20min | 7.3.3 | design.md §5 #4 |
| 7.3.5 | `docs/specs/changes/18-diagnostic-issues-api/.state-card.md` — 状态推进 (design → implement → review) | 🟢 GREEN | 3min | 7.3.4 | design.md §5 #11 |
| 7.3.6 | 重建 `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` — `python build-index.py --docs-dir docs/`（走 `doc-map-manager` 技能） | 🟢 GREEN | 2min | 7.3.5 | design.md §5 #13 |

**DOC SYNC 完成标准**: ✅ schema.sql + ARCHITECTURE.md + modules/08-diagnostic.md + .state-card.md 全部更新 + CODEMAPS/*.md 与 SQLite 索引重建

---

## 阶段 8: 端到端冒烟（估时 30min）

> **目标**: 启动 app + 验证 P0 闭环链
> **依赖**: 阶段 1-7 全部完成

### 8.1 E2E 冒烟测试

| # | Task | 标记 | 估时 | 依赖 | 对应 closure-checklist |
|---|------|:----:|------|------|----------------------|
| 8.1.1 | 启动 app (`bash scripts/dev-service.sh start`) → DB migration 015 执行 → diagnostic_issues 表存在 | 🟢 GREEN | 5min | 7.3.6 | P0-1 |
| 8.1.2 | 通过 emit 公共 API 写入 3 条 (level 混合) → DB 验证 3 行 | 🟢 GREEN | 5min | 8.1.1 | P0-2 |
| 8.1.3 | `curl GET /api/diagnostics/issues` → 200 + 3 条按 created_at DESC 倒序 | 🟢 GREEN | 3min | 8.1.2 | P0-3 |
| 8.1.4 | `curl GET /api/diagnostics/issues?level=error` → 200 + 仅 error 过滤 | 🟢 GREEN | 3min | 8.1.2 | P0-3 |
| 8.1.5 | `curl DELETE /api/diagnostics/issues/{id}` → 200 + `{deleted:1}` | 🟢 GREEN | 3min | 8.1.2 | P0-4 |
| 8.1.6 | `curl DELETE /api/diagnostics/issues?resolved=true` → 200 + `{deleted:N}` | 🟢 GREEN | 3min | 8.1.5 | P0-5 |
| 8.1.7 | `curl GET /api/diagnostics/issues` → 200 + 0 条（验证已清除） | 🟢 GREEN | 3min | 8.1.6 | P0-6 |
| 8.1.8 | `curl GET /api/diagnostics/export` → 200 + ZIP + Python 解压验证 3 文件 | 🟢 GREEN | 5min | 8.1.3 | P0-7 |

**E2E 完成标准**: ✅ 8 个冒烟步骤全过 + [closure-checklist.md P0-1 至 P0-7](closure-checklist.md) 全部勾选

---

## 任务依赖图

```
C5 (Migration 015)
│
├── C6 (emit 公共 API)
│   ├── 2.1 领域模型
│   └── 2.2 emit + 5 单测
│
├── C1 (GET /issues 列表)
│   ├── 3.1 🔴 8 contract test 骨架 [TDD] [CONTRACT_TEST]
│   └── 3.2 🟢 list_issues handler
│       │
│       ├── C2 (DELETE /{id})
│       │   ├── 4.1.1 🔴 3 contract test [TDD] [CONTRACT_TEST]
│       │   └── 4.2.1-2 🟢 delete_one handler
│       │
│       ├── C3 (DELETE ?resolved=true)
│       │   ├── 4.1.2 🔴 3 contract test [TDD] [CONTRACT_TEST]
│       │   └── 4.2.4 🟢 clear_resolved handler
│       │
│       └── C4 (GET /export ZIP)
│           ├── 5.1 🔴 4 contract test [TDD] [CONTRACT_TEST]
│           ├── 5.2.1 zip crate 依赖
│           └── 5.2.3-8 🟢 export handler [DRIFT_CHECK]
│
└── 阶段 6 (路由集成)
    └── 6.1 mod.rs + build_routes
        │
        └── 阶段 7 (集成验证 + 文档)
            ├── 7.1 cargo test + clippy
            ├── 7.2 DRIFT_CHECK × 3 张自检表
            └── 7.3 DOC SYNC #1 × 6 文档
                │
                └── 阶段 8 (E2E 冒烟)
                    └── 8.1 P0 闭环链 × 7 步
```

---

## 总览统计

| 维度 | 数量 |
|------|------|
| 阶段数 | 8 |
| 总任务数 | 52 |
| 新增文件数 | 5 (migration/models/services/api/test) |
| 修改文件数 | 4 (mod.rs × 3 + schema.sql + ARCHITECTURE.md + state-card.md) |
| 新增文件行数 (估) | ~1050 行代码 + 200 行文档 |
| TDD 标记任务 | 16 (3.1.1, 3.2.5, 4.1.1, 4.1.2, 4.2.1, 4.2.4, 5.1.1, 5.2.3, 5.2.8 + 8 单测) |
| CONTRACT_TEST 任务 | 18 (8 + 3 + 3 + 4 contract test) |
| DRIFT_CHECK 任务 | 5 (3.2.1, 3.2.5, 4.2.1, 4.2.4, 5.2.3, 5.2.8, 7.2.1-3) |
| 总估时 | **2-3 天** (16-24 小时) |

---

## 变更文件清单（与 proposal 对齐）

| # | 文件 | 动作 | Capability | 阶段 |
|---|------|------|:----------:|:----:|
| 1 | `src-tauri/src/db/migrations/015_diagnostic_issues.sql` | **新增** | C5 | 1 |
| 2 | `src-tauri/src/models/diagnostic.rs` | **新增** | C6 | 2.1 |
| 3 | `src-tauri/src/models/mod.rs` | **修改** | C6 | 2.1.7 |
| 4 | `src-tauri/src/services/diagnostic.rs` | **新增** | C6 | 2.2 |
| 5 | `src-tauri/src/services/mod.rs` | **修改** | C6 | 2.2.3 |
| 6 | `src-tauri/src/api/diagnostic.rs` | **新增** | C1-C4 | 3-5 |
| 7 | `src-tauri/src/api/mod.rs` | **修改** | C1-C4 | 6.1.2-3 |
| 8 | `src-tauri/Cargo.toml` | **修改** | C4 | 5.2.1 |
| 9 | `src-tauri/tests/diagnostic_api_contract_test.rs` | **新增** | C1-C4 | 3-5 |
| 10 | `docs/contracts/schema.sql` | **修改** | C5 | 7.3.1 |
| 11 | `docs/ARCHITECTURE.md` | **修改** | — | 7.3.2-3 |
| 12 | `docs/modules/08-diagnostic.md` | **新增** | — | 7.3.4 |
| 13 | `docs/specs/changes/18-diagnostic-issues-api/.state-card.md` | **修改** | — | 7.3.5 |
| 14 | `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` | **自动重建** | — | 7.3.6 |

**总计**: 9 个新增文件 + 5 个修改文件 + 1 个自动重建

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始 tasks — 8 阶段 52 任务 + 18 contract test 映射 + 依赖图 + DRIFT_CHECK × 3 张自检表 |
