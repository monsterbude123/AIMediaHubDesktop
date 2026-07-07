-- Migration 007: asset_tags 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE asset_tags (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id    INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    tag_id      INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    source      TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('auto','manual','ai')),
    weight      REAL DEFAULT 1.0,
    added_at    TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(asset_id, tag_id)
);
