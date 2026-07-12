# Backend Codemap — AIGC Media Hub v3

> **生成时间**: 2026-07-12（DOC SYNC #1 增量更新：15 消费方进展段追加）  
> **数据源**: docs/specs/changes/ + src-tauri/src/ (镜像)  
> **维护规则**: 每次新 change 进入 Plan 阶段 → 同步追加该 change 的模块索引

---

## 0. 总览

| 维度 | 数量 |
|------|------|
| 活跃模块（已 Implement） | 9 (+2: 12-logs + 18-diagnostic) |
| 活跃模块（Plan 完成） | 3 (+1: 15-bottom-panel-problems, 2026-07-12) |
| 已归档模块 | 3 (00, 01, 07) |
| 数据库表 | 13 |
| REST 端点 | 43+ (+4: 12-logs + 18-diagnostic) |
| SSE 端点 | 5 (+1: 12 /api/logs/stream) |

---

## 1. 已实现模块（🟢 Implement 完成）

### 1.1 01-scaffold-foundation (v3.0.0-alpha.10)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src-tauri/src/config.rs` | figment 四层配置 | `AppConfig` |
| `src-tauri/src/db/pool.rs` | SQLx SQLite 连接池 | `init_pool()` |
| `src-tauri/src/db/migrations/` | 12 张核心表 DDL | `sqlx::migrate!()` |
| `src-tauri/src/models/` | DTO + 资产/扫描/挂载 | `ApiResponse<T>` 等 |
| `src-tauri/src/services/plugin_registry.rs` | 插件扫描/启用/禁用 | `PluginRegistry` |
| `src-tauri/src/api/health.rs` | `GET /api/v1/health` | `health_handler` |
| `src-tauri/src/api/plugins.rs` | 6 REST 端点 | `router(state)` |
| `src-tauri/src/api/events.rs` | `GET /api/v1/events/plugin` (SSE) | `events_handler` |
| `src-tauri/src/utils/error.rs` | AppError 4 级 | `AppError` |
| `src-tauri/src/utils/tracing_init.rs` | tracing-subscriber | `init_tracing()` |

### 1.2 02-asset-management (v3.0.0-alpha.17, 4.71/5.0 A级)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src-tauri/src/models/asset.rs` | AssetRow/AssetSummary/AssetDetail | `from_ext` 扩展名推断 |
| `src-tauri/src/models/aigc_meta.rs` | AigcMetaSummary | `sqlx::FromRow` |
| `src-tauri/src/models/storage_mount.rs` | StorageMountRow/Detail + Create/Update Request | — |
| `src-tauri/src/models/scanner.rs` | ScanEvent 5 变体 | `ScanEvent::Started/...` |
| `src-tauri/src/services/storage/` | Storage trait + LocalStorage | `LocalStorage::new()` |
| `src-tauri/src/services/scanner/` | ScannerService + metadata 5 提取器 + thumbnail | `ScannerService::start()` |
| `src-tauri/src/api/assets.rs` | 6 REST 端点 + scan_stream SSE | `router(state)` |
| `src-tauri/src/api/storage_mounts.rs` | 5 CRUD + scan + verify | `router(state)` |

### 1.3 03-default-asset-mount (v3.0.0-alpha.17, 4.43/5.0 B级)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src-tauri/src/db/migrations/012_default_mount.sql` | `ALTER TABLE storage_mounts ADD COLUMN is_default` | — |
| `src-tauri/src/db/migrations/013_default_mount.sql` | 补充迁移 | — |
| `src-tauri/src/models/storage_mount.rs` | 追加 `is_default: bool` | — |
| `src-tauri/src/config.rs` | `AppConfig::default_assets_dir()` | — |
| `src-tauri/src/lib.rs` | `init_default_mount()` (步骤 4.5) | — |
| `src-tauri/src/api/storage_mounts.rs` | `delete_mount` 403 保护 | — |

### 1.4 07-diagnostic-feedback (v3.0.0-alpha.16, 8.875/10)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src-tauri/src/utils/error.rs` | `handle_json_rejection()` 422 增强 | — |
| `src-tauri/src/utils/tracing_init.rs` | tracing 集成 | — |

> 注: 07 主要为前端模块，后端仅增强 `error.rs` + `tracing_init.rs`

### 1.5 10-app-shell (v3.0.0-alpha.19, 4.70/5.0 A级, C15 增量)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src-tauri/src/lib.rs` | 9 步启动流程 (tracing → config → pool → migrate → PluginRegistry → AppState → Axum Router → bind → Tauri) | `main()` |
| `src-tauri/src/state.rs` | `AppState` (db + plugin_registry + AppConfig + logs_buffer + logs_broadcaster) | — |

### 1.6 12-bottom-panel-logs (v3.0.0-alpha.24, 2026-07-10 DOC SYNC #2, 4.43/5.0 APPROVE)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src-tauri/src/utils/tracing_init.rs` | 追加 `LogsLayer` + `buffer` + `broadcaster` 初始化链路（ring buffer 10K + broadcast cap=1024） | `init_tracing()` |
| `src-tauri/src/services/logs/mod.rs` | 模块入口 + LogSource::from_target 映射 + re-exports | — |
| `src-tauri/src/services/logs/buffer.rs` | LogsBufferState + SharedLogsBuffer + Config (10K FIFO) | `LogsBufferState::push/query/clear` |
| `src-tauri/src/services/logs/layer.rs` | LogsLayer (tracing::Layer impl) + LogEntryVisitor + truncate_message (UTF-8 safe) | `LogsLayer::on_event` |
| `src-tauri/src/services/logs/sensitive.rs` | SENSITIVE_KEYS (14 键白名单) + sanitize_fields (≤1KB 值截断) | `SENSITIVE_KEYS` |
| `src-tauri/src/services/logs/filter.rs` | LogFilterParams + validate_level/limit/source/rfc3339 (422001-422005 错误码) | `LogFilterParams::validate` |
| `src-tauri/src/services/logs/handlers.rs` | get_logs + delete_logs + get_logs_export (JSON/Text 422006) | `get_logs/delete_logs/get_logs_export` |
| `src-tauri/src/services/logs/stream.rs` | get_logs_stream SSE handler + Accept 头 406 校验 + BROADCAST_LAGGED → LogErrorEvent | `get_logs_stream` |
| `src-tauri/src/services/logs/events.rs` | LogClearEvent + LogErrorEvent (SSE 事件 payload) | `LogClearEvent/LogErrorEvent` |
| `src-tauri/src/api/logs/mod.rs` | 4 端点 Router | `router()` |
| `src-tauri/src/state.rs` | AppState 追加 `logs_buffer: SharedLogsBuffer` + `logs_broadcaster: SharedLogsBroadcaster` | — |
| `src-tauri/src/api/mod.rs` | 集成 `.merge(logs::router())` | — |
| `src-tauri/tests/contract_logs.rs` | 22 contract test (T1=6 + T2=5 + T3=3 + T4=4 + T5=3 + T6=1) | — |

**契约来源**: `docs/archive/done/12-bottom-panel-logs/contracts/api-contracts.md` (4 端点规范) — 2026-07-10 Phase 9 Archive 迁移自 `docs/specs/changes/12-bottom-panel-logs/`
**复用模式**: 09-model-management 的 `broadcast::channel` + 07-diagnostic-feedback 的 ring buffer  
**9 错误码**: 422001 (level 非法) + 422002 (source 非法) + 422003 (from/to RFC 3339 失败) + 422004 (to < from) + 422005 (limit 越界) + 422006 (format 非法) + 406 (Accept 头缺失) + 100002 (Mutex 锁失败) + 100003 (broadcast channel 关闭)

### 1.7 18-diagnostic-issues-api (v3.0.0-alpha.24, 2026-07-10 DOC SYNC #2, 4.43/5.0 APPROVE)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src-tauri/src/db/migrations/015_diagnostic_issues.sql` | 1 张表 `diagnostic_issues`（9 列 + CHECK 约束）+ 2 索引 | `sqlx::migrate!` |
| `src-tauri/src/models/diagnostic.rs` | DiagnosticIssueRow/Detail + DiagnosticLevel/Source 枚举 + IssuesListQuery + ExportMeta | `DiagnosticIssue` |
| `src-tauri/src/services/diagnostic.rs` | `emit_diagnostic_issue()` 公共 API（签名锁定 design §2.4 D5）+ SQLite 写入 + `block_in_place` 防阻塞 + 5 单元测试 | `pub fn emit_diagnostic_issue(...)` |
| `src-tauri/src/api/diagnostic.rs` | 4 端点：GET /api/diagnostic/issues + DELETE /api/diagnostic/issues (?resolved=true) + DELETE /api/diagnostic/issues/{id} + GET /api/diagnostic/export (ZIP 3 文件) | `pub fn build_routes() -> axum::Router<AppState>` |
| `src-tauri/src/api/mod.rs` | 集成 `pub mod diagnostic;` + `.merge(diagnostic::build_routes())` | — |
| `src-tauri/src/models/mod.rs` | `pub mod diagnostic;` | — |
| `src-tauri/src/services/mod.rs` | `pub mod diagnostic;` | — |
| `src-tauri/Cargo.toml` | +`zip = { version = "2", features = ["deflate"] }` | — |
| `src-tauri/tests/diagnostic_api_contract_test.rs` | 18 contract test (L=8 + D=3 + C=3 + E=4) | — |

**契约来源**: `docs/archive/done/18-diagnostic-issues-api/contracts/` (4 端点规范)  
**消费方契约零回流**: 15-bottom-panel-problems 100% 字面引用 `/api/diagnostic/issues*` — 18 实施后 9/9 字段 + 11 错误场景字面一致  
**15 消费方进展** (2026-07-12, DOC SYNC #1 启动): Plan 完成 (design.md D1-D8 方案 A × 8 + tasks.md 7 阶段 45 任务) — 待 5.6 Closure-Define → 6.0 Implement  
**emit 调用方接入点** (V2 集成): 02-asset-management / 05-task-queue / 09-model-management / 12-bottom-panel-logs LogsLayer

---

## 2. 计划中模块（📐 Plan 完成，待 Implement）

### 2.1 09-model-management (v3.0.0-alpha.21, 35 task / 7 capability)

| 路径 | 职责 | 入口 |
|------|------|------|
| `src-tauri/src/models/model_management/` | 8 域模型 struct + enums | Model/Capability/... |
| `src-tauri/src/services/model_management/` | 10 services (ModelService + 9 子服务) | `ModelService::new()` |
| `src-tauri/src/api/models/` | 13 handler 文件 + ~18 REST + SSE 扫描/归档 | `router(state)` |
| `src-tauri/src/db/migrations/20260706_09_model_management.sql` | 8 新表 DDL | — |

> **依赖**: 04-tag-system (tags 主表), 03-task-queue (Capability::ModelDownload), 01-asset-management (Storage trait)

---

## 3. 数据库表清单（13 张核心表）

| # | 表名 | 归属 Change | 行数估算 | 主键 | 关键索引 |
|---|------|-------------|---------|------|----------|
| 1 | `assets` | 01 | ~10K-100K | id (INTEGER) | file_hash, file_type, mount_id |
| 2 | `aigc_meta` | 01 | 1:1 with assets | id (INTEGER) | asset_id (UNIQUE) |
| 3 | `ai_service_configs` | 02 | < 100 | id (TEXT) | enabled |
| 4 | `ai_service_keys` | 02 | < 1000 | id (TEXT) | service_id |
| 5 | `aigc_tasks` | 03 | ~1K-10K | id (TEXT) | status, source_plugin_id, pool_key |
| 6 | `task_progress_events` | 03 | ~100K+ | id (INTEGER) | task_id, created_at |
| 7 | `pool_configs` | 03 | < 50 | pool_key (TEXT) | — |
| 8 | `storage_mounts` | 01+03 | < 100 | id (TEXT) | base_path (UNIQUE), is_default (UNIQUE) |
| 9 | `plugin_registry` | 01 | < 100 | id (TEXT) | enabled |
| 10 | `system_settings` | 03 | < 200 | key (TEXT) | — |
| 11 | `plugin_assets` | 02 | ~10K | plugin_id+asset_id | plugin_id, asset_id |
| 12 | `plugin_tags` | 02 | ~1K | id | scope |
| 13 | `diagnostic_issues` | **18** ⭐ | ~1K-10K | id (TEXT UUID) | (resolved, created_at DESC), (created_at DESC) |

> **权威来源**: `docs/contracts/schema.sql` (D1 决策单表，YAGNI)

### 3.1 09-model-management 增量（待合并，8 表）

`models`, `capabilities`, `quality_scores`, `recommendations`, `dependencies`, `model_tags`, `scan_history`, `schema_version` — 待 09 Implement 阶段合并到 schema.sql

---

## 4. REST API 端点索引

### 4.1 系统级 (01)

| Method | Path | Handler | 用途 |
|--------|------|---------|------|
| GET | `/api/v1/health` | `health.rs` | DB + version 健康检查 |
| GET | `/api/v1/plugins` | `plugins.rs` | 插件列表 |
| GET | `/api/v1/plugins/:id` | `plugins.rs` | 插件详情 |
| POST | `/api/v1/plugins/:id/toggle` | `plugins.rs` | 启用/禁用 |
| POST | `/api/v1/plugins/rescan` | `plugins.rs` | 重扫 |
| GET | `/api/v1/plugins/dimensions` | `plugins.rs` | 维度树 |
| GET | `/api/v1/events/plugin` (SSE) | `events.rs` | 30s heartbeat + 事件广播 |

### 4.2 资产管理 (02 + 03)

| Method | Path | Handler | 用途 |
|--------|------|---------|------|
| GET | `/api/v1/assets` | `assets.rs` | 列表（filter/sort/page） |
| GET | `/api/v1/assets/:id` | `assets.rs` | 详情 |
| DELETE | `/api/v1/assets/:id` | `assets.rs` | 删除（含物理文件） |
| POST | `/api/v1/assets/:id/favorite` | `assets.rs` | 收藏切换 |
| POST | `/api/v1/assets/batch-delete` | `assets.rs` | 批量删除 |
| GET | `/api/v1/assets/scan/stream` (SSE) | `assets.rs` | 扫描进度 |
| GET | `/api/v1/storage-mounts` | `storage_mounts.rs` | 挂载点列表 |
| POST | `/api/v1/storage-mounts` | `storage_mounts.rs` | 新建 |
| GET | `/api/v1/storage-mounts/:id` | `storage_mounts.rs` | 详情 |
| PUT | `/api/v1/storage-mounts/:id` | `storage_mounts.rs` | 更新 |
| DELETE | `/api/v1/storage-mounts/:id` | `storage_mounts.rs` | 删除（默认 403 保护） |
| POST | `/api/v1/storage-mounts/:id/scan` | `storage_mounts.rs` | 触发扫描 |
| POST | `/api/v1/storage-mounts/:id/verify` | `storage_mounts.rs` | 验证路径 |

### 4.3 任务队列 (03 - 已实现)

| Method | Path | Handler | 用途 |
|--------|------|---------|------|
| POST | `/api/v1/tasks` | `tasks.rs` | 提交任务 |
| GET | `/api/v1/tasks` | `tasks.rs` | 任务列表 |
| GET | `/api/v1/tasks/:id` | `tasks.rs` | 任务详情 |
| POST | `/api/v1/tasks/:id/cancel` | `tasks.rs` | 取消 |
| GET | `/api/v1/tasks/:id/events` (SSE) | `tasks.rs` | 进度推送 |

### 4.4 模型管理 (09 - Plan)

| Method | Path | Handler | 用途 |
|--------|------|---------|------|
| GET | `/api/v1/models` | `models/list.rs` | 模型列表（7 维过滤） |
| GET | `/api/v1/models/:id` | `models/detail.rs` | 详情 |
| POST | `/api/v1/models/scan` | `models/scanner.rs` | 触发扫描 |
| GET | `/api/v1/models/scan/stream` (SSE) | `models/scanner.rs` | 扫描进度 |
| POST | `/api/v1/models/:id/archive` | `models/archive.rs` | 冷存储归档 |
| ... | (13 端点) | ... | ... |

### 4.5 日志 (12 - ✅ Implement, 4.43/5.0 APPROVE)

| Method | Path | Handler | 用途 |
|--------|------|---------|------|
| GET | `/api/logs` | `api/logs/mod.rs:get_logs` | 历史查询（level/source/from/to/limit 过滤，422001-422005）|
| GET | `/api/logs/stream` (SSE) | `api/logs/mod.rs:get_logs_stream` | 实时流 + 30s heartbeat + 4 event 类型（log/clear/error/heartbeat）+ 406 Accept 头强制 |
| DELETE | `/api/logs` | `api/logs/mod.rs:delete_logs` | 清空 ring buffer（idempotent + broadcast `clear` 事件）|
| GET | `/api/logs/export` | `api/logs/mod.rs:get_logs_export` | 导出 JSON/Text（422006 format 非法）|

### 4.6 诊断问题 (18 - ✅ Implement, 4.43/5.0 APPROVE)

| Method | Path | Handler | 用途 |
|--------|------|---------|------|
| GET | `/api/diagnostic/issues` | `api/diagnostic.rs:list_issues` | 列表（level/source/resolved/from/to/limit ∈ [1,1000] 过滤）|
| DELETE | `/api/diagnostic/issues` | `api/diagnostic.rs:clear_resolved_issues` | 批量清空 resolved（必填 `?resolved=true`，否则 400）|
| DELETE | `/api/diagnostic/issues/{id}` | `api/diagnostic.rs:delete_one_issue` | 单条删除（idempotent，返回 `deleted: 0` 不报错）|
| GET | `/api/diagnostic/export` | `api/diagnostic.rs:export_diagnostic_bundle` | ZIP 导出（meta.json + incidents.json + system.log，LIMIT 10000）|

---

## 5. tracing 拦截点 (12 + 18 集成)

```
tracing::info! / warn! / error! 宏调用点（业务模块）
    ↓ on_event
LogsLayer (12) ─→ ring buffer (10K) + broadcast (cap=1024)
    ↓
  /api/logs/stream (SSE 推送)
    ↓
  LogsView (前端消费)

同时:
  emit_diagnostic_issue() (18) ─→ SQLite diagnostic_issues
    ↓
  /api/diagnostic/issues (REST 查询)
    ↓
  ProblemsView (15 消费)
```

**关键不变量**:
- INV-LOGS-01: ring buffer 10K FIFO
- INV-LOGS-02: broadcast cap 1024
- INV-DIAG-01: diagnostic_issues 软删除 (resolved 字段)
- INV-DIAG-02: emit 不阻塞（`block_in_place` 保护）

---

## 6. 维护规则

```bash
# 1. 新 change 进入 Plan 阶段 → 在 §2 追加模块索引
# 2. 新 change 完成 Implement → 从 §2 移到 §1 + 更新状态
# 3. 新表 → 在 §3 追加 + 同步 schema.sql
# 4. 新端点 → 在 §4 追加 + 同步 api-contracts.md
```

**禁止行为**:
- ❌ 不读 git diff 直接写 codemap（必须基于实际文件状态）
- ❌ 跳过 schema.sql 直接在 codemap 改表结构
- ❌ 端点路径与 api-contracts.md 不一致

---

## 7. 相关文件

- `docs/ARCHITECTURE.md` — 架构全景
- `docs/contracts/schema.sql` — 权威数据库 schema
- `docs/contracts/api-contracts.md` — 通用 API 约定
- `docs/specs/changes/*/contracts/api-contracts.md` — 各 change 的端点契约
- `docs/CODEMAPS/frontend.md` — 前端 codemap（镜像）
