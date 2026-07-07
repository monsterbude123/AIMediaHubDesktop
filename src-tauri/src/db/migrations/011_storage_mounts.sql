-- Migration 011: storage_mounts 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE storage_mounts (
    id                  TEXT PRIMARY KEY,
    name                TEXT NOT NULL,
    mount_type          TEXT NOT NULL CHECK (mount_type IN ('local','sftp','s3','webdav')),
    connection_string   TEXT,
    credentials_encrypted TEXT,
    base_path           TEXT NOT NULL,
    enabled             INTEGER NOT NULL DEFAULT 1,
    scan_interval       INTEGER NOT NULL DEFAULT 0,
    last_scanned_at     TEXT
);
