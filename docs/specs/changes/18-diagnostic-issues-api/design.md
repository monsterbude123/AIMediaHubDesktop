# Design: 18-diagnostic-issues-api

> **Change**: 18-diagnostic-issues-api | **阶段**: design (Phase 5)
> **日期**: 2026-07-09 | **角色**: 后端提供方 (Rust/Axum/SQLite)
> **输入**: [proposal.md](proposal.md) + [15-bottom-panel-problems/contracts/api-contracts.md](../15-bottom-panel-problems/contracts/api-contracts.md) (消费方契约) + ARCHITECTURE.md + adr.md
> **产出**: design.md（本文件）+ [tasks.md](tasks.md) + [closure-checklist.md](closure-checklist.md)
> **类型**: ADDITIVE 增量 — 填补 07 归档后缺失的诊断后端 API
> **父变更**: 07-diagnostic-feedback (已归档，仅前端 toast/clipboard，无后端 issue 存储)
> **消费方**: [15-bottom-panel-problems](../15-bottom-panel-problems/) (React UI)

---

## 1. 文档索引查询结果

> 按照 V7 Planner [MUST] 要求，设计前执行 doc-map-manager 查询。

| 查询主题 | 命令 | 结果 | 设计影响 |
|----------|------|------|----------|
| `diagnostic` 全文索引 | `query-index.py --lookup "diagnostic"` | 7 命中：[archive/done/07-diagnostic-feedback/] 系列 (proposal/design/contracts/tasks/state-card) + [10-app-shell/prototypes/diagnostic-toggle.md] + [10-app-shell/spec.md L1009 BDD-DIAG-02] | 7 已归档，本次为全新后端，**无 schema 冲突** |
| `diagnostic_issues` 全文索引 | `query-index.py --lookup "diagnostic_issues"` | 0 命中 | 新表，无冲突 |
| `issues API` / `emit` 索引 | `query-index.py --lookup "issues API"` + `--lookup "emit emit_diagnostic"` | 0 命中（仅 15 消费方契约内有） | 新端点 + 新公共 API |
| `ring buffer diagnostic` 索引 | `query-index.py --lookup "ring buffer diagnostic"` | 0 命中 | 07 仅有前端 ring buffer (FIFO 20)，后端无 |
| `ZIP export` 索引 | `query-index.py --lookup "ZIP export"` | 0 命中 | 全新导出格式 |
| `StorageMount` 设计模式 | src-tauri/src/api/storage_mounts.rs | ✅ `build_routes()` + JSON 包装层 + AppError | 本次沿用 |
| `SSE broadcast` 模式 | src-tauri/src/api/events.rs + assets.rs::scan_stream | ✅ BroadcastStream + KeepAlive 30s + `#[tokio::test]` | V2 备用 |
| `migration 设计模式` | 014_default_mount.sql (ALTER TABLE ADD COLUMN) + 011_storage_mounts.sql (CREATE TABLE) | ALTER + CREATE INDEX | 本次新增 015 用 CREATE TABLE |
| `appstate 注入模式` | src-tauri/src/lib.rs AppState | `pool`, `config`, `plugin_registry`, `scan_event_tx` | 本次仅用 `pool` + 新增 `diagnostic_event_tx` (V2) |
| `AppError 四级枚举` | src-tauri/src/utils/error.rs | Critical(500) / Error(400/403/404/409) / Warning(200) / Info(隐藏) | 本次复用 |
| `routes 注册模式` | src-tauri/src/api/mod.rs | `.route(...).merge(build_routes())` | 本次沿用 |
| `已有 /api/v1/*` 路由清单 | mod.rs L17-39 | health/plugins/events/assets/storage_mounts (5 模块, 全 v1) | **冲突点**: 本次用 `/api/diagnostics/*` (无版本，2026-07-11 19 M1 迁移后为复数，原始单数路径 301 重定向 1 release 兼容期) |

> **2026-07-11 M1 迁移备注**: 19-source-health-monitor 实施时 4 端点 URL 从单数 `/api/diagnostic/*` 改为复数 `/api/diagnostics/*`（详见 §2.1 方案 A 与 §0 历史决策注记）。命名空间标识符（`api/diagnostic.rs` / `services::diagnostic` / `DiagnosticApi` 等）保持单数不变 — 仅 URL 字符串从单数改复数。

> **结论**: 本次变更为全新后端能力 (4 端点 + 单表 + emit API)，与已有 ADR/schema/模式无冲突。**唯一偏差** = 路由前缀 (本次 `/api/diagnostics/*` vs 已有 `/api/v1/*`，2026-07-11 19 M1 迁移后为复数，原始单数路径 `/api/diagnostic/*` 301 永久重定向兼容 1 release)，已在 §2.1 方案对比中决策。

---

## 2. 方案对比

### 2.1 D-prefix: 路由前缀 — `/api/diagnostic/*` vs `/api/v1/diagnostic/*`

> **2026-07-11 M1 迁移注记**: 下方决策表记录的是 18 阶段（2026-07-09）原始决策 — 选择单数 `/api/diagnostic/*` 方案 A。19-source-health-monitor M1 迁移（2026-07-11）将 URL 字符串从单数改为复数 `/api/diagnostics/*`（保持本方案 A 的 "无 v1 版本号 + 与消费方契约对齐" 精神不变）。原始单数路径 301 永久重定向兼容 1 release（详见 19 设计 §3 决策 D5）。

#### 方案 A：`/api/diagnostics/*`（✅ 推荐，与消费方契约对齐；2026-07-11 19 M1 迁移后）

**设计**:
- 4 个端点注册到 `/api/diagnostics/issues[/{id}]` 和 `/api/diagnostics/export`
- 与 15 消费方契约 [api-contracts.md §1.1-1.4](../15-bottom-panel-problems/contracts/api-contracts.md) **字面一致**
- 用户已确认（task prompt 明确指定 `路由前缀: /api/diagnostics/*`，19 M1 迁移后维持）

**优势**:
- **消费方契约零修改**: 15 已在 contract 阶段固定 URL 路径 (`api-contracts.md §1.1.1/1.2.1/1.3.1/1.4.1`)，本方案不触发 15 端回流校准（避免 §0 校准触发条件 #1）
- **语义清晰**: `diagnostic` 是独立子系统（不像 assets/plugins/storage_mounts 都在平台核心域），无版本号暗示"不向后兼容破坏"
- **与未来 V2 SSE 对齐**: V2 加 `GET /api/diagnostics/issues/stream` 时无需 v2 prefix
- **任务承诺**: 用户 task 明确指定，"路由前缀与 12/15/16 一致"

**劣势**:
- **破坏既有命名约定**: mod.rs 中所有现有路由都带 `/api/v1/` 前缀
- **多套前缀**: 未来读代码时容易混淆哪些路由有版本、哪些没有

**复杂度**: 低 | **风险**: 低

---

#### 方案 B：`/api/v1/diagnostic/*`（与既有约定一致；2026-07-11 19 M1 后为 `/api/v1/diagnostics/*`）

**设计**:
- 4 个端点注册到 `/api/v1/diagnostics/issues[/{id}]` 和 `/api/v1/diagnostics/export`（19 M1 后复数）
- 需要在 15 消费方契约中修改 §1.1.1/1.2.1/1.3.1/1.4.1 的 Path 字段

**优势**:
- **与 mod.rs 5 个现有模块完全一致**: 单一前缀约定
- **未来 v2 演进清晰**: 升级时可平滑迁移到 `/api/v2/diagnostics/*`

**劣势**:
- **触发 15 消费方回流校准**: 校准责任方 15 contract-writer 需 24h 内完成 4 处 URL 同步修改（api-contracts.md §0 校准触发条件 #1）
- **多 1 处迁移成本**: 不必要的耦合传递
- **不符合用户已确认决策**: task prompt 明确否决

**复杂度**: 低 | **风险**: 中（15 端回流成本）

---

#### 决策：选择方案 A

**理由**:
1. **消费方契约已锁**: 15 在 Phase 4 contract 阶段已固定 URL，本次改 prefix 会触发 §0 校准触发条件 #1
2. **用户已确认**: task prompt 显式指令"路由前缀: /api/diagnostics/*"（19 M1 迁移后维持方案 A 精神）
3. **独立性原则**: `diagnostic` 子系统独立，无历史兼容包袱
4. **V2 友好**: SSE stream/FTS5/aggregation 加进来时仍在 `/api/diagnostics/*` 下，URL 稳定

**ADR 引用**: 本决策与 ADR-005 (REST 设计) 一致 + 新增事实 = 平台子系统的独立子域可不带版本号。**2026-07-11 19 M1 迁移注记**: 单数→复数 URL 变更由 19 决策 D5 落地，旧路径 301 永久重定向兼容 1 release。

---

### 2.2 D-prefix: 数据存储 — 单表 `diagnostic_issues` vs 分表 `issues + events`

#### 方案 A：单表 `diagnostic_issues`（✅ 推荐）

**设计**:
- 1 张表 (id/level/source/description/context_json/code/resolved/created_at/resolved_at)
- proposal 提案方案，proposal 阶段已定
- 2 个索引: `(resolved, created_at DESC)` + `(created_at DESC)`

**优势**:
- **查询简单**: 单表 SELECT + WHERE 过滤，无需 JOIN
- **写入简单**: 单条 INSERT，无需事务跨表
- **统计简单**: `COUNT(*)` + `WHERE resolved=0` 直接拿 `unresolved`
- **足够覆盖 V1 scope**: proposal C1-C6 全部由单表满足
- **数据量可控**: V1 无业务集成（02/05/09 集成是 V2），预计峰值 < 1000 条/天

**劣势**:
- **V2 集成时单表膨胀**: 02/05/09 都调用 `emit_diagnostic_issue()` 时，10 天可能上万条
- **context_json 无 schema**: 灵活性高但无法 SQL 过滤
- **历史归档困难**: 没有"事件"概念，只能软删除（resolved=1）

**复杂度**: 低 | **风险**: 低

---

#### 方案 B：分表 `diagnostic_issues` + `diagnostic_events`

**设计**:
- `diagnostic_issues`: 1 行 = 1 个 issue (id/level/source/description/resolved/first_seen/last_seen/count)
- `diagnostic_events`: N 行 = N 次 emit (issue_id/timestamp/code/context_json)
- 每次 emit → UPSERT issues (count+=1, last_seen=now) + INSERT events

**优势**:
- **聚合天然**: count 自动累加，状态变化有完整历史
- **V2 高效**: 加 SSE 推送/FTS5/aggregation 都在 issues 表上做
- **支持去重**: 相同 issue_id 不重复存 description/context

**劣势**:
- **V1 过度设计**: proposal 明确 OS "V1 不做 issue 状态流转"，去重/聚合不在 V1 scope
- **写入复杂**: 每次 emit 跨表事务，INSERT 失败需回滚
- **查询复杂**: list 端点需要 JOIN events 还是只查 issues
- **API 契约变化**: 响应 schema 会多 `count/first_seen/last_seen` 字段，触发 15 校准

**复杂度**: 中 | **风险**: 中（V1 复杂度 + 15 校准）

---

#### 决策：选择方案 A

**理由**:
1. **YAGNI**: V1 scope (C1-C6) 不需要聚合/去重/历史，单表足够
2. **Proposal 已决策**: proposal.md §Schema 已固定 DDL，回流 spec 成本远大于"为 V2 提前设计"
3. **V2 迁移路径清晰**: 如未来需要事件表，可加 `diagnostic_events` 而不影响 `diagnostic_issues` 端点契约
4. **ADR-025 (契约前置) 合规**: 单表 → 4 端点契约简单 → 15 端零修改

---

### 2.3 D-prefix: 导出格式 — ZIP (meta+incidents+logs) vs JSON (单文件)

#### 方案 A：ZIP 包 (meta.json + incidents.json + system.log)（✅ 推荐）

**设计**:
- `Content-Type: application/zip`
- 内部 3 个文件: `meta.json` (版本+时间戳) / `incidents.json` (全表 dump) / `system.log` (tracing 截取最近 1MB)
- 15 消费方契约 §1.4.2 已固定 ZIP 内部结构

**优势**:
- **消费方契约已锁**: 15 contract §1.4.2 明确"ZIP 内部 3 文件" + `Content-Disposition: attachment`
- **运维友好**: 1 个附件可发给开发者，复现现场含 logs
- **可扩展**: V2 加截图/thumbnail/repro 脚本都放进 ZIP

**劣势**:
- **实现复杂**: 需引入 `zip` crate (新增依赖)
- **解压需要工具**: 终端用户可能不熟 unzip
- **体积风险**: system.log 可能很大，需设上限

**复杂度**: 中 | **风险**: 低

---

#### 方案 B：JSON 单文件

**设计**:
- `Content-Type: application/json`
- 响应体: `{meta, incidents, logs}`

**优势**:
- **零依赖**: 无需 `zip` crate
- **前端解析简单**: `JSON.parse()` 直接得对象
- **体积小**: 纯文本，无压缩

**劣势**:
- **触发 15 端回流校准**: 15 contract §1.4.2 明确 `application/zip` + 3 文件，改 JSON 需改 4 处
- **不附 logs**: system.log 需另外导出，不符合 proposal C4 "ZIP (meta+incidents+logs)"

**复杂度**: 低 | **风险**: 中（15 校准 + 不符 proposal）

---

#### 决策：选择方案 A

**理由**:
1. **15 消费方契约 §1.4.2 已固定**: ZIP + 3 文件 + Content-Disposition
2. **Proposal C4 已决策**: "GET /api/diagnostics/export ZIP (meta+incidents+logs)"
3. **运维场景需要 logs**: 1 个附件 = 1 个复现包

**依赖新增**: `zip = "2"` (Rust crate) + 已有的 `tracing` 读 log

---

### 2.4 D-prefix: emit 公共 API 入口 — 函数 vs 宏 vs trait

#### 方案 A：公共函数 `pub fn emit_diagnostic_issue(...)`（✅ 推荐）

**设计**:
```rust
// src-tauri/src/services/diagnostic.rs
pub fn emit_diagnostic_issue(
    level: DiagnosticLevel,
    source: DiagnosticSource,
    description: &str,
    context: serde_json::Value,
    code: Option<i32>,
) -> Result<(), AppError>
```
- 调用方传 pool（通过 `AppState.pool`）或全局 pool
- V1 同步写 SQLite + (V2) 推 broadcast
- 调用方 `match` 处理错误（不 panic）

**优势**:
- **签名清晰**: 5 个参数 + Result 返回，零学习成本
- **同步/异步可演进**: V1 同步 + V2 改异步（`pub async fn`）调用方只需 `await`
- **测试简单**: `#[cfg(test)] mod tests` 直接调
- **02/05/09 集成零摩擦**: `use crate::services::diagnostic::emit_diagnostic_issue;`

**劣势**:
- **需要 AppState**: 调用方需持有 `&SqlitePool` → 02/05/09 的 handler 已有 state，零成本
- **错误传播**: 调用方需处理 DB 错误（但 emit 失败不阻断主流程，常见 pattern 是 `if let Err(e) = emit() { warn!(...) }`）

**复杂度**: 低 | **风险**: 低

---

#### 方案 B：`emit_diagnostic_issue!` 宏

**设计**:
```rust
emit_diagnostic_issue!(state.pool, Level::Error, Source::Api, "timeout");
```
- 宏内部捕获变量 + 隐式 log

**优势**:
- **调用方更简洁**: 1 行调用

**劣势**:
- **宏调试难**: 错误信息不友好
- **类型推导弱**: 5 个参数类型必须严格匹配
- **违反"少用宏"**: Rust 社区共识"宏是最后手段"

**复杂度**: 中 | **风险**: 中

---

#### 方案 C：trait `DiagnosticEmitter`

**设计**:
```rust
pub trait DiagnosticEmitter {
    fn emit(&self, ...) -> Result<(), AppError>;
}
pub struct DbDiagnosticEmitter<'a>(pub &'a SqlitePool);
```

**优势**:
- **可测试 mock**: 测试中用 `MockEmitter`
- **可扩展 V2**: 加 `LoggingEmitter`/`SseEmitter` 多 impl

**劣势**:
- **V1 过度设计**: proposal 明确 V1 "out of scope: 02/05/09 业务模块集成 emit"，trait 抽象无实际收益
- **增加 3 个文件**: trait + impl + 注册

**复杂度**: 中 | **风险**: 低（但 V1 无收益）

---

#### 决策：选择方案 A

**理由**:
1. **YAGNI**: V1 无多 impl 需求
2. **错误处理清晰**: 返回 `Result<(), AppError>` 让调用方显式决策
3. **集成零摩擦**: 02/05/09 handler 中 1 行调用
4. **与现有模式一致**: scanner::ScannerService::start() 也是公共函数返回 Result

---

## 3. 推荐方案总览

| 子系统 | 决策 | 核心理由 |
|--------|------|----------|
| 路由前缀 | **方案 A**: `/api/diagnostics/*`（2026-07-11 19 M1 迁移后为复数）| 15 消费方契约已锁 + 用户已确认 + 语义独立 |
| 数据存储 | **方案 A**: 单表 `diagnostic_issues` | YAGNI + proposal 已定 + V2 迁移路径清晰 |
| 导出格式 | **方案 A**: ZIP (meta+incidents+logs) | 15 契约已锁 + proposal C4 已定 + 运维友好 |
| emit API 入口 | **方案 A**: 公共函数 | YAGNI + 错误清晰 + 集成零摩擦 |
| 数据库 schema | **方案 A**: 015 migration (CREATE TABLE) | 与 014_default_mount.sql 模式一致 |
| 错误处理 | **方案 A**: 复用 AppError 4 级枚举 | 与 storage_mounts.rs 一致 |
| SSE 推送 | **方案 B**: 延后到 V2 | proposal OS 明确"SSE 推送（V2）" |
| ZIP 体积上限 | **方案 A**: system.log 限 1MB (V1) | 提案明确"ZIP 体积上限"为 open question，V1 保守限制 |

---

## 4. 架构设计说明

### 4.1 整体架构

```
┌──────────────────────────────────────────────────────────────────┐
│                    Frontend (React 19)                            │
│  useProblemsData → useMutation(deleteResolved) → apiClient       │
│              ↓ HTTP GET/DELETE                                   │
│   GET /api/diagnostics/issues?level=&source=&resolved=...         │
│   DELETE /api/diagnostics/issues?resolved=true                    │
│   DELETE /api/diagnostics/issues/{id}                             │
│   GET /api/diagnostics/export                                     │
└──────────────────────────────────────────────────────────────────┘
                          ↕ Axum Router
┌──────────────────────────────────────────────────────────────────┐
│               src-tauri/src/api/diagnostic.rs (新)                │
│   pub mod diagnostic;                                             │
│   pub fn build_routes() -> axum::Router<AppState> {               │
│       Router::new()                                               │
│         .route("/api/diagnostics/issues", get(list)                │
│                                                  .delete(clear))  │
│         .route("/api/diagnostics/issues/{id}",                     │
│                delete(delete_one))                                │
│         .route("/api/diagnostics/export", get(export))             │
│   }                                                               │
│                                                                  │
│   handlers:                                                       │
│     list_issues(State, Query<IssuesListQuery>)                   │
│     delete_one_issue(State, Path<String>)                        │
│     clear_resolved_issues(State, Query<ClearQuery>)              │
│     export_diagnostic_bundle(State) -> Response                  │
└──────────────────────────────────────────────────────────────────┘
                          ↕ SQLx query
┌──────────────────────────────────────────────────────────────────┐
│       src-tauri/src/db/migrations/015_diagnostic_issues.sql       │
│       CREATE TABLE diagnostic_issues (...);                      │
│       CREATE INDEX idx_diag_resolved ON diagnostic_issues(...);  │
│       CREATE INDEX idx_diag_created ON diagnostic_issues(...);   │
└──────────────────────────────────────────────────────────────────┘
                          ↕ row <-> struct
┌──────────────────────────────────────────────────────────────────┐
│       src-tauri/src/models/diagnostic.rs (新)                    │
│       pub struct DiagnosticIssueRow { ... }                       │
│       pub struct DiagnosticIssueDetail { ... }                    │
│       pub enum DiagnosticLevel { Error, Warning, Info }           │
│       pub enum DiagnosticSource { Api, React, Scanner, ... }     │
│       pub struct IssuesListQuery { level, source, ... }           │
│       pub struct ExportBundle { ... }                             │
└──────────────────────────────────────────────────────────────────┘
                          ↕ invoke
┌──────────────────────────────────────────────────────────────────┐
│       src-tauri/src/services/diagnostic.rs (新)                  │
│       pub fn emit_diagnostic_issue(                               │
│           pool: &SqlitePool,                                      │
│           level: DiagnosticLevel, source: DiagnosticSource,       │
│           description: &str, context: serde_json::Value,         │
│           code: Option<i32>                                       │
│       ) -> Result<(), AppError>                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 4.2 模块拆分

| 文件 | 语言 | 操作 | 职责 | 行数估算 |
|------|------|------|------|---------|
| `src-tauri/src/db/migrations/015_diagnostic_issues.sql` | SQL | **新增** | CREATE TABLE + 2 INDEX | 15 |
| `src-tauri/src/models/diagnostic.rs` | Rust | **新增** | DiagnosticIssueRow/Detail + Level/Source enum + Query DTO + ExportBundle | 120 |
| `src-tauri/src/services/diagnostic.rs` | Rust | **新增** | `emit_diagnostic_issue()` + 单测 | 80 |
| `src-tauri/src/api/diagnostic.rs` | Rust | **新增** | 4 handlers + `build_routes()` + 集成测试 | 280 |
| `src-tauri/src/api/mod.rs` | Rust | **修改** | 追加 `pub mod diagnostic;` + `.merge(diagnostic::build_routes())` | +3 |
| `src-tauri/src/models/mod.rs` | Rust | **修改** | 追加 `pub mod diagnostic;` | +1 |
| `src-tauri/src/services/mod.rs` | Rust | **修改** | 追加 `pub mod diagnostic;` | +1 |
| `src-tauri/tests/diagnostic_api_contract_test.rs` | Rust | **新增** | 12 个 contract test | 350 |
| `docs/contracts/schema.sql` | SQL | **修改** | 追加 `diagnostic_issues` 表 + 索引 | +15 |
| `docs/modules/01-asset-management.md` (注: 错，应该是新建) | Markdown | **新增** `docs/modules/08-diagnostic.md` | 模块设计文档 | 200 |

**总计**: 6 个新文件 + 4 个修改文件 ≈ 1050 行代码 + 200 行文档

> ⚠️ **文件大小红线检查** (ADR-008: 400 行硬上限):
> - `api/diagnostic.rs` 估 280 行 ✅
> - `models/diagnostic.rs` 估 120 行 ✅
> - `services/diagnostic.rs` 估 80 行 ✅
> - `tests/diagnostic_api_contract_test.rs` 估 350 行 ✅（测试文件不受 400 行限制）

### 4.3 路由集成点

**文件**: `src-tauri/src/api/mod.rs`

```rust
// 追加: 第 6 行
pub mod diagnostic;

// 追加: build_router() 末尾
.merge(diagnostic::build_routes())
```

**完整路由清单（变更后）**:
| 路径 | 方法 | handler | 模块 | 变更 |
|------|------|---------|------|------|
| `/api/v1/health` | GET | health::health_check | health | — |
| `/api/v1/plugins[/{id}...]` | 5 endpoints | plugins::* | plugins | — |
| `/api/v1/events/plugin` | GET (SSE) | events::plugin_events | events | — |
| `/api/v1/assets[/{id}...]` | 7 endpoints | assets::* | assets | — |
| `/api/v1/storage-mounts[...]` | 7 endpoints (via merge) | storage_mounts::build_routes | storage_mounts | — |
| **`/api/diagnostics/issues`** | GET, DELETE | diagnostic::list / clear | **diagnostic** | **🆕 新增** |
| **`/api/diagnostics/issues/{id}`** | DELETE | diagnostic::delete_one | **diagnostic** | **🆕 新增** |
| **`/api/diagnostics/export`** | GET | diagnostic::export | **diagnostic** | **🆕 新增** |

### 4.4 数据库迁移

**文件**: `src-tauri/src/db/migrations/015_diagnostic_issues.sql`

```sql
-- ============================================================================
-- Diagnostic Issues (18-diagnostic-issues-api)
-- 持久化前端/后端诊断问题，支持 GET/DELETE/ZIP 导出
-- ============================================================================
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

**SQLx 集成**: `src-tauri/src/lib.rs` 已有 `sqlx::migrate!("src/db/migrations").run(&pool).await` (步骤 4)，自动按文件名前缀顺序执行 015，无修改。

### 4.5 emit 公共 API

**文件**: `src-tauri/src/services/diagnostic.rs`

```rust
use crate::models::diagnostic::{DiagnosticLevel, DiagnosticSource};
use crate::utils::error::AppError;
use serde_json::Value;
use sqlx::SqlitePool;

/// 公共 API: 业务模块（02/05/09）调用此函数记录诊断问题
///
/// 同步写 SQLite (V1)，未来 V2 加 broadcast SSE 推送。
/// 返回 Err 时调用方应 `tracing::warn!` 而非阻断主流程（emit 失败不影响业务）。
pub fn emit_diagnostic_issue(
    pool: &SqlitePool,
    level: DiagnosticLevel,
    source: DiagnosticSource,
    description: &str,
    context: Value,
    code: Option<i32>,
) -> Result<(), AppError> {
    let id = uuid::Uuid::new_v4().to_string();
    let level_str = level.as_str();
    let source_str = source.as_str();
    let context_str = serde_json::to_string(&context)
        .unwrap_or_else(|_| "{}".to_string());

    // spawn blocking 因为 emit 可能被高频调用（如 SSE 心跳失败）
    tokio::task::block_in_place(|| {
        sqlx::query(
            "INSERT INTO diagnostic_issues \
             (id, level, source, description, context_json, code, resolved) \
             VALUES (?, ?, ?, ?, ?, ?, 0)",
        )
        .bind(&id)
        .bind(level_str)
        .bind(source_str)
        .bind(description)
        .bind(&context_str)
        .bind(code)
        .execute(pool)
        .map_err(|e| AppError::Critical {
            code: 100001,
            message: format!("写入 diagnostic_issues 失败: {}", e),
            source: anyhow::anyhow!(e),
        })
    })?;
    Ok(())
}
```

**关键决策**:
- `tokio::task::block_in_place` 避免高频调用阻塞 async runtime
- 返回 `Result<(), AppError>` 让调用方决策（02/05/09 通常 `if let Err(e) = emit() { warn!(...) }`）
- 02/05/09 **暂不集成** (proposal Out of Scope)，但公共 API 已就位，V2 直接 `use`

### 4.6 ZIP 导出实现

**文件**: `src-tauri/src/api/diagnostic.rs::export_diagnostic_bundle`

```rust
pub async fn export_diagnostic_bundle(
    State(state): State<AppState>,
) -> Result<Response, AppError> {
    // 1. 查询所有 issues
    let issues: Vec<DiagnosticIssueRow> = sqlx::query_as(
        "SELECT id, level, source, description, context_json, code, \
         resolved, created_at, resolved_at \
         FROM diagnostic_issues ORDER BY created_at DESC LIMIT 10000"
    )
    .fetch_all(&state.pool)
    .await?;

    // 2. 构造 ZIP
    let buf = Vec::new();
    let mut zip = zip::ZipWriter::new(std::io::Cursor::new(buf));
    let opts = zip::write::FileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);

    zip.start_file("meta.json", opts)?;
    zip.write_all(serde_json::to_string_pretty(&ExportMeta {
        app: "AIGC Media Hub",
        version: env!("CARGO_PKG_VERSION"),
        generated_at: chrono::Utc::now().to_rfc3339(),
        issue_count: issues.len(),
    })?.as_bytes())?;

    zip.start_file("incidents.json", opts)?;
    zip.write_all(serde_json::to_string_pretty(&issues)?.as_bytes())?;

    // 3. system.log 限 1MB
    if let Ok(log_content) = read_recent_logs(1024 * 1024) {
        zip.start_file("system.log", opts)?;
        zip.write_all(&log_content)?;
    }

    let zip_bytes = zip.finish()?.into_inner();
    Ok((
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "application/zip"),
            (header::CONTENT_DISPOSITION, 
             format!("attachment; filename=\"amh-diagnostic-{}.zip\"", 
                     chrono::Utc::now().format("%Y%m%d-%H%M%S"))),
        ],
        zip_bytes,
    ).into_response())
}
```

**关键决策**:
- `LIMIT 10000` 防止巨型 ZIP（即使 1MB log + 10000 issues ≈ 5MB）
- `read_recent_logs(1024 * 1024)` 限 1MB（proposal open question #3 决策）
- `Content-Disposition` 与 15 消费方契约 §1.4.2 完全一致

### 4.7 数据流时序

```
[02 资产扫描失败]                  [emit 公共 API]                [SQLite]              [API handler]
  scanner::start()                 services::emit()              diagnostic_issues      diagnostic::list()
        │                                │                              │                       │
        ├─ error 发生 ──────────────────→├─ INSERT INTO ───────────────→│                       │
        │                                │                              │                       │
        │                                │←─ Ok ────────────────────────┤                       │
        │                                │                              │                       │
        │  (V2) emit + broadcast ────────→├─ INSERT + tx.send ──────────→├─ broadcast channel    │
        │                                │                              │                       │
                                                                                                    │
[15 前端 useProblemsData]                                                                  GET /issues
        │                                                                                          │
        ├─ 30s 轮询 ───────────────────────────────────────────────────────────────────────────────→│
        │                                                                                          │
        │                                                                                          ├─ SELECT WHERE
        │                                                                                          │
        │←────── 200 {issues, total, unresolved} ──────────────────────────────────────────────────┤
        │
        ├─ 用户点击「清除已解决」
        │
        ├─ DELETE /api/diagnostics/issues?resolved=true ────────────────────────────────────────────→│
        │                                                                                          │
        │                                                                                          ├─ DELETE WHERE resolved=1
        │←────── 200 {deleted: N} ──────────────────────────────────────────────────────────────────┤
        │
        ├─ invalidate ['diagnostic', 'issues'] → refetch
```

---

## 5. 文档影响清单

> **V7 要求**: 必须覆盖 modules/ + ARCHITECTURE.md + contracts/。模块列表通过 query-index.py --lookup 验证（§1）。

| # | 文档 | 影响 | 操作 | 优先级 |
|---|------|------|------|:------:|
| 1 | `docs/contracts/schema.sql` | 新增 `diagnostic_issues` 表 + 2 索引 | DOC SYNC #1 更新 | 🔴 必须 |
| 2 | `docs/ARCHITECTURE.md` §1.1 | 新增 18-diagnostic-issues-api 模块行 | DOC SYNC #1 更新 | 🔴 必须 |
| 3 | `docs/ARCHITECTURE.md` §1 (全景图) | 平台核心层新增「诊断问题服务」框 | DOC SYNC #1 更新 | 🟡 建议 |
| 4 | `docs/modules/08-diagnostic.md` | **新增** 模块设计文档（领域模型 + API + 数据流 + emit 契约） | DOC SYNC #1 新建 | 🔴 必须 |
| 5 | `docs/adr.md` | **无变更** — 4 个 D 决策（D-prefix 路由/单表/ZIP/函数）属 change 级别，非架构级 | N/A | — |
| 6 | `docs/modules/01-asset-management.md` | **无变更** — 02 是消费方（V2 集成），本 change 不修改 02 现有逻辑 | N/A | — |
| 7 | `docs/modules/05-shared-module.md` | **无变更** — 不修改前端 shared 模块（仅后端 + emit） | N/A | — |
| 8 | `docs/test-plan/README.md` | **无变更** — 测试金字塔不变，contract test 追加到新文件 | N/A | — |
| 9 | `docs/test-plan/quality-gating.md` | **无变更** — L1-L5 门禁阈值不变 | N/A | — |
| 10 | `docs/test-plan/pitfalls.md` | 可选新增: `tokio::task::block_in_place` 在 emit 中的使用注意 | DOC SYNC #1 可选 | 🟢 可选 |
| 11 | `docs/specs/changes/18-diagnostic-issues-api/.state-card.md` | 状态更新: intake → proposal → spec → design (本阶段) → implement | 本阶段更新 | 🔴 必须 |
| 12 | `docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md` | **无变更** — 15 已锁契约；本 change 与之 100% 对齐（§2.1 决策 #1） | N/A | — |
| 13 | `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` | 自动重建（build-index.py） | DOC SYNC #1 自动 | 🔴 必须 |

**模块覆盖确认**（通过 query-index.py --lookup 验证）:

| modules/ 文件 | 本次变更影响 | 确认 |
|---------------|-------------|:--:|
| `00-plugin-system.md` | 无 | ✅ |
| `01-asset-management.md` | 无（V2 集成时需更新 emit 调用示例） | ✅ |
| `02-ai-services.md` | 无（V2 集成时需更新 emit 调用示例） | ✅ |
| `03-task-queue.md` | 无 | ✅ |
| `04-tag-system.md` | 无 | ✅ |
| `05-shared-module.md` | 无 | ✅ |
| `06-aigc-capabilities.md` | 无 | ✅ |
| `07-comfyui-integration.md` | 无 | ✅ |
| **`08-diagnostic.md`** (新) | **新增** | 🔴 必建 |

---

## 6. 关键决策记录

| # | 决策 | 理由 | 来源 |
|---|------|------|------|
| D1 | 路由前缀 `/api/diagnostics/*` (无 v1，2026-07-11 19 M1 迁移后为复数) | 15 消费方契约已锁 + 用户已确认 + 语义独立 | §2.1 |
| D2 | 单表 `diagnostic_issues` | YAGNI + proposal 已定 + V2 迁移路径清晰 | §2.2 |
| D3 | ZIP 导出 (3 文件) | 15 契约 §1.4.2 已锁 + proposal C4 + 运维友好 | §2.3 |
| D4 | emit 公共函数 (非宏/trait) | YAGNI + 错误处理清晰 + 与现有 service 模式一致 | §2.4 |
| D5 | `tokio::task::block_in_place` 包裹 emit INSERT | 防止高频 emit 阻塞 async runtime | §4.5 |
| D6 | emit 失败不阻断调用方 (Result 返回) | emit 是诊断而非主流程 | §4.5 |
| D7 | ZIP system.log 限 1MB | proposal open question #3 决策；保守防巨型附件 | §4.6 |
| D8 | ZIP issues LIMIT 10000 | 防巨型 ZIP；V1 无业务集成，10000 已远超预期 | §4.6 |
| D9 | errors 复用 AppError 4 级枚举 | 与 storage_mounts.rs 一致；不引入新错误码 | §3 |
| D10 | 公共 API 注册在 `services::diagnostic` 模块 | 与 ScannerService/PluginRegistry 同层 | §4.2 |
| D11 | 文档新建 `modules/08-diagnostic.md` | 模块设计文档 | §5 |
| D12 | 不动 15 消费方契约 | 100% 对齐消费方字面契约 | §2.1 + §5 #12 |

---

## 7. 文件产出清单

| 文件 | 语言 | 操作 | 职责 |
|------|------|------|------|
| `src-tauri/src/db/migrations/015_diagnostic_issues.sql` | SQL | **新增** | CREATE TABLE + 2 索引 |
| `src-tauri/src/models/diagnostic.rs` | Rust | **新增** | Row/Detail + Level/Source enum + Query DTO + ExportBundle |
| `src-tauri/src/services/diagnostic.rs` | Rust | **新增** | `emit_diagnostic_issue()` + 单测 |
| `src-tauri/src/api/diagnostic.rs` | Rust | **新增** | 4 handlers + `build_routes()` + 集成测试 |
| `src-tauri/src/api/mod.rs` | Rust | **修改** | 追加 `pub mod diagnostic;` + `.merge(...)` |
| `src-tauri/src/models/mod.rs` | Rust | **修改** | 追加 `pub mod diagnostic;` |
| `src-tauri/src/services/mod.rs` | Rust | **修改** | 追加 `pub mod diagnostic;` |
| `src-tauri/tests/diagnostic_api_contract_test.rs` | Rust | **新增** | 12 contract test (4 端点 × 3 场景) |
| `docs/contracts/schema.sql` | SQL | **修改** | 追加 `diagnostic_issues` 表 + 索引 |
| `docs/modules/08-diagnostic.md` | Markdown | **新增** | 模块设计文档 |
| `docs/ARCHITECTURE.md` | Markdown | **修改** | §1.1 + §1 全景图 |
| `docs/specs/changes/18-diagnostic-issues-api/.state-card.md` | Markdown | **修改** | 状态推进 |
| `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db` | Markdown/SQLite | **自动重建** | build-index.py |

---

## 8. 技术风险与缓解

| 风险 | 概率 | 影响 | 缓解 |
|------|:----:|:----:|------|
| `api/diagnostic.rs` 超过 400 行 | 🟢 低 | 🟡 中 | 估 280 行，充足余量；如接近则拆 `handlers/list.rs` / `handlers/delete.rs` / `handlers/export.rs` |
| `emit_diagnostic_issue()` 阻塞 async runtime | 🟡 中 | 🟡 中 | D5: `tokio::task::block_in_place` + 单测覆盖 1000 次/秒压测 |
| ZIP 导出超时（30s middleware） | 🟡 中 | 🟡 中 | LIMIT 10000 + log 1MB 上限；D7/D8 决策 |
| `zip` crate 新增依赖 | 🟢 低 | 🟢 低 | 选 `zip = "2"` 稳定版（与 SQLx/Tokio 同 ecosystem） |
| 路由前缀与既有 `/api/v1/*` 不一致 | 🟢 低 | 🟡 中 | D1 + §2.1 方案对比已决策；ADR-005 不强制要求所有子系统带 v1 |
| 02/05/09 V2 集成时 emit 调用面爆炸 | 🟢 极低 | 🟢 低 | V1 不集成，V2 走 separate change（proposal OS 明确） |
| 15 消费方契约回流校准 | 🟢 极低 | 🔴 高 | 100% 对齐消费方字面契约（§2.1 决策 #1）；D1 决策已锁定 URL |

---

## 9. ADR 引用

| ADR | 相关性 | 本次如何处理 |
|-----|--------|-------------|
| ADR-005 (REST 设计) | 4 端点遵循 REST 约定 | ✅ 1 个集合 + 1 个子资源 + 1 个 bulk + 1 个 action |
| ADR-008 (400 行文件上限) | 估 280 行 | ✅ 充足余量 |
| ADR-009 (TypeScript strict) | 前端零修改 | ✅ 不影响 |
| ADR-016 (figment 四层配置) | 配置无新增 | ✅ 仅读 SQLx pool |
| ADR-024 (测试金字塔) | G0-G7 层级 | ✅ G1 单元 + G2 集成 + G5 contract |
| ADR-025 (契约前置) | 4 端点契约已锁（proposal） | ✅ 15 端零修改回流 |

**新 ADR 建议**: 无。本次 4 个 D-prefix 决策属 change 级别（D1-D12），不构成架构级选型。

---

## 10. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始 design — 4 方案对比 (路由/存储/导出/emit) + 推荐方案 + 架构图 + 模块拆分 + 文档影响清单 + D1-D12 决策 |
