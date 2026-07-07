-- Migration 005: tag_categories 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE tag_categories (
    key         TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    parent_key  TEXT,
    sort_order  INTEGER DEFAULT 0,
    icon        TEXT,
    scope       TEXT NOT NULL DEFAULT 'system' CHECK (scope IN ('system','app','user')),
    app_id      TEXT REFERENCES plugin_registry(id) ON DELETE CASCADE,
    description TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_tag_categories_parent ON tag_categories(parent_key);
