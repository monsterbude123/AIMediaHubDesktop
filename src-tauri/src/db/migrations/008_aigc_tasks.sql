-- Migration 008: aigc_tasks 表
-- 来源: docs/contracts/schema.sql (权威来源)

CREATE TABLE aigc_tasks (
    id              TEXT PRIMARY KEY,
    capability      TEXT NOT NULL CHECK (capability IN ('text-chat','image-generation','text-to-speech','speech-to-text','text-embedding','vision-analysis','comfyui-workflow')),
    service_id      TEXT REFERENCES ai_service_configs(id) ON DELETE SET NULL,
    model_id        TEXT,
    prompt          TEXT,
    params_json     TEXT,
    status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed','cancelled')),
    progress        REAL NOT NULL DEFAULT 0,
    result_json     TEXT,
    error           TEXT,
    pool_key        TEXT NOT NULL DEFAULT 'default',
    queue_position  INTEGER,
    abort_signal_id TEXT,
    metrics_json    TEXT,
    source          TEXT NOT NULL DEFAULT 'manual',
    retry_count     INTEGER NOT NULL DEFAULT 0,
    max_retries     INTEGER NOT NULL DEFAULT 3,
    priority        INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    started_at      TEXT,
    completed_at    TEXT
);

CREATE INDEX idx_tasks_status ON aigc_tasks(status);
CREATE INDEX idx_tasks_service ON aigc_tasks(service_id);
CREATE INDEX idx_tasks_pool ON aigc_tasks(pool_key);
CREATE INDEX idx_tasks_priority ON aigc_tasks(status, priority, created_at);
