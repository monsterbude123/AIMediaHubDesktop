-- Migration 001: assets 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE assets (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    file_path       TEXT NOT NULL,
    parent_path     TEXT,
    file_name       TEXT NOT NULL,
    file_size       INTEGER,
    file_hash       TEXT,
    mime_type       TEXT,
    file_type       TEXT NOT NULL CHECK (file_type IN ('image','video','audio','3d_model','text')),
    file_ext        TEXT,
    created_time    TEXT,
    modified_time   TEXT,
    last_scanned    TEXT,
    thumbnail_path  TEXT,
    is_favorite     INTEGER NOT NULL DEFAULT 0,
    technical_meta  TEXT,
    mount_id        TEXT REFERENCES storage_mounts(id) ON DELETE SET NULL,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_assets_file_hash ON assets(file_hash);
CREATE INDEX idx_assets_file_type ON assets(file_type);
CREATE INDEX idx_assets_mount_id ON assets(mount_id);
