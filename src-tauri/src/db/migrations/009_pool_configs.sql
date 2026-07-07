-- Migration 009: pool_configs 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE pool_configs (
    id              TEXT PRIMARY KEY,
    pool_key        TEXT NOT NULL UNIQUE,
    display_name    TEXT,
    max_concurrent  INTEGER NOT NULL DEFAULT 1,
    priority        INTEGER NOT NULL DEFAULT 0,
    enabled         INTEGER NOT NULL DEFAULT 1
);
