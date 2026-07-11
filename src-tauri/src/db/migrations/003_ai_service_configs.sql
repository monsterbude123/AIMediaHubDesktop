-- Migration 003: ai_service_configs 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE ai_service_configs (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    endpoint        TEXT NOT NULL,
    enabled         INTEGER NOT NULL DEFAULT 1,
    priority        INTEGER NOT NULL DEFAULT 0,
    models          TEXT NOT NULL DEFAULT '[]',
    timeout_ms      INTEGER NOT NULL DEFAULT 30000,
    max_retries     INTEGER NOT NULL DEFAULT 3,
    proxy_type      TEXT,
    proxy_host      TEXT,
    proxy_port      INTEGER,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_ai_svc_enabled ON ai_service_configs(enabled);
