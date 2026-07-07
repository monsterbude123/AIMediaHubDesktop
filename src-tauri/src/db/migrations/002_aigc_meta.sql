-- Migration 002: aigc_meta 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE aigc_meta (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id            INTEGER NOT NULL UNIQUE REFERENCES assets(id) ON DELETE CASCADE,
    source_tool         TEXT,
    model_name          TEXT,
    model_hash          TEXT,
    prompt              TEXT,
    negative_prompt     TEXT,
    steps               INTEGER,
    sampler             TEXT,
    cfg_scale           REAL,
    seed                INTEGER,
    width               INTEGER,
    height              INTEGER,
    workflow_json       TEXT,
    raw_parameters      TEXT,
    vision_description  TEXT,
    extracted_at        TEXT
);

CREATE INDEX idx_aigc_meta_asset_id ON aigc_meta(asset_id);
