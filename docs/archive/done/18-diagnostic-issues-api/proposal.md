# 18-diagnostic-issues-api — Proposal

> **阶段**: Phase 2 | **日期**: 2026-07-09 | **消费者**: 15-bottom-panel-problems

---

## Why

> **2026-07-11 备注**: 19-source-health-monitor M1 迁移将 4 端点 URL 从单数 `/api/diagnostic/*` 改为复数 `/api/diagnostics/*`（详见下方 "What" 章节），本节 Why 的 `/api/diagnostics/*` 反映 19 M1 迁移后的当前状态。原始单数路径在迁移发布后通过 301 永久重定向兼容 1 release。

15 前端消费 `/api/diagnostics/*` 4 端点，07 归档时未实现后端。`src-tauri/src/api/mod.rs` 无 diagnostic 路由，本 change 填补空缺。

## What

## 19-source-health-monitor DOC SYNC #1 备注 (2026-07-11)

> 本提案 4 个端点 URL 在 19-source-health-monitor M1 迁移中**从单数改为复数**（`/api/diagnostic/*` → `/api/diagnostics/*`），是 18-diagnostic-issues-api 的破坏性迁移。15 消费方契约同时回流校准。**命名空间标识符**（`api/diagnostic.rs`、`services::diagnostic`、`DiagnosticApi` 等）保持单数不变 — 仅 URL 字符串从单数改复数。

后端 4 REST 端点 + 单表 `diagnostic_issues` + emit 公共 API。前缀 `/api/diagnostics/*`（**非**既有 `/api/v1/*`，需 contract 阶段复核，19 M1 迁移后从 `/api/diagnostic/*` 301 永久重定向而来）。

## Capabilities

| # | 能力 | 验证 |
|---|------|------|
| C1 | `GET /api/diagnostics/issues` 多维过滤（level/source/resolved/from/to/limit）→ `{issues,total,unresolved}` | 集成 |
| C2 | `DELETE /api/diagnostics/issues/{id}` 单删 | 集成 |
| C3 | `DELETE /api/diagnostics/issues?resolved=true` 批量清除 | 集成 |
| C4 | `GET /api/diagnostics/export` ZIP（meta+incidents+logs） | E2E |
| C5 | DDL + SQLx migration | migration |
| C6 | `emit_diagnostic_issue()` 公共 API | 单测 |

## Non-Goals

- ❌ SSE 推送（V2）
- ❌ issue 编辑/状态流转
- ❌ FTS5 搜索（V2）
- ❌ 聚合/统计
- ❌ 15 前端 UI

## Out of Scope

- 02/05/09 业务模块集成 emit（V2）
- ZIP 脱敏策略（V2）
- 多用户隔离

## Schema

```sql
CREATE TABLE diagnostic_issues (
    id           TEXT PRIMARY KEY,
    level        TEXT NOT NULL CHECK (level IN ('error','warning','info')),
    source       TEXT NOT NULL CHECK (source IN ('api','react','scanner','plugin','manual','unhandledrejection')),
    description  TEXT NOT NULL,
    context_json TEXT NOT NULL DEFAULT '{}',
    code         INTEGER,
    resolved     INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    resolved_at  TEXT
);
CREATE INDEX idx_diag_resolved ON diagnostic_issues(resolved, created_at DESC);
CREATE INDEX idx_diag_created  ON diagnostic_issues(created_at DESC);
```

## API Contracts

- **GET /api/diagnostics/issues**：query `?level?&source?&resolved?&from?&to?&limit?`(≤1000) → 200 `{issues,total,unresolved}`，400/500
- **DELETE /api/diagnostics/issues/{id}**：→ 200 `{deleted:1}`，404/500
- **DELETE /api/diagnostics/issues**：`?resolved=true` → 200 `{deleted:N}`，400/500
- **GET /api/diagnostics/export**：→ 200 `application/zip`，500

错误统一：`{error:{code,message,request_id}}`。字段映射：`created_at→timestamp`(ISO8601)，`resolved` INT→bool。

## Test

单测 emit/映射；集成 4 端点×{happy,边界,错误}+migration；E2E 15 全链路+ZIP 解压。

## Open Questions

1. 路由前缀冲突
2. 02/05/09 集成时机
3. ZIP 体积上限

---

**下阶段**: 用户审批 → spec-writer
