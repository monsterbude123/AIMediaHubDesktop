-- Migration 010: plugin_registry 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE plugin_registry (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    version         TEXT NOT NULL,
    enabled         INTEGER NOT NULL DEFAULT 0,
    manifest_json   TEXT NOT NULL,
    data_dir        TEXT,
    installed_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
