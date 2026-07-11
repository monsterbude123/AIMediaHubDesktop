-- Migration 015: diagnostic_issues 表
-- 来源: docs/contracts/schema.sql §13 (权威)
-- 消费方: 15-bottom-panel-problems (React UI) — GET/DELETE/POST?resolved=true
-- 提供方: 18-diagnostic-issues-api (Rust/Axum/SQLite)
-- emit 公共 API: services::diagnostic::emit_diagnostic_issue()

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
