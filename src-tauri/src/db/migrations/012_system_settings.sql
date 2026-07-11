-- Migration 012: system_settings 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE system_settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
