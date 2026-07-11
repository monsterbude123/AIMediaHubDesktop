-- Migration 004: ai_service_keys 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE ai_service_keys (
    id                TEXT PRIMARY KEY,
    service_id        TEXT NOT NULL REFERENCES ai_service_configs(id) ON DELETE CASCADE,
    key_encrypted     TEXT NOT NULL,
    key_prefix        TEXT NOT NULL,
    enabled           INTEGER NOT NULL DEFAULT 1,
    rotation_index    INTEGER NOT NULL DEFAULT 0,
    last_validated_at TEXT,
    last_error        TEXT,
    created_at        TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_ai_keys_service ON ai_service_keys(service_id);
