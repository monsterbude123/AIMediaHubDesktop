-- Migration 006: tags 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE tags (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    category_key    TEXT NOT NULL REFERENCES tag_categories(key) ON DELETE CASCADE,
    name            TEXT NOT NULL,
    parent_tag_id   INTEGER,
    scope           TEXT NOT NULL DEFAULT 'system' CHECK (scope IN ('system','app','user')),
    color           TEXT,
    description     TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(category_key, name, scope)
);

CREATE INDEX idx_tags_category ON tags(category_key);
