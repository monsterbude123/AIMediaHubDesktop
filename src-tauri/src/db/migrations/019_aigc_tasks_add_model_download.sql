-- Migration 019: aigc_tasks CHECK 约束扩展 model-download (T22-B)
--
-- 背景:
--   T22-A 阶段 aigc_tasks.capability CHECK 限制为 7 个值 (T22-A 全部 capability)
--   T22-B 阶段 model-download 加入 (T22-A 已预留路由表位置,scheduler 已能 claim 失败)
--   09-model-management 的 submit_download / submit_hash_download 不再返回本地 dl-uuid,
--   改为 INSERT aigc_tasks (capability='model-download', params_json=...)
--
-- SQLite 不支持 ALTER TABLE ... DROP/ADD CHECK,采用官方推荐的"建新表 → 拷数据 → 删旧表 → 重命名"
-- 策略,所有现有数据 (包括 retry_count, next_retry_at) 必须保留。
--
-- 后续 T22-C 实现 ModelDownloadHandler 后,handler 通过 Scheduler::register_handler
-- 注入 ModelDownload → Capability::ModelDownload capability 路由;
-- 本迁移只为 capability 字符串值开启 DB 层校验。

-- 1. 创建临时新表 (完整 DDL 同步 schema.sql,只扩了 CHECK 末尾的 'model-download')
CREATE TABLE aigc_tasks_new (
    id              TEXT PRIMARY KEY,
    capability      TEXT NOT NULL CHECK (capability IN ('text-chat','image-generation','text-to-speech','speech-to-text','text-embedding','vision-analysis','comfyui-workflow','model-download')),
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
    completed_at    TEXT,
    next_retry_at   TEXT,
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. 复制旧表所有数据到新表
INSERT INTO aigc_tasks_new
    (id, capability, service_id, model_id, prompt, params_json, status, progress,
     result_json, error, pool_key, queue_position, abort_signal_id, metrics_json,
     source, retry_count, max_retries, priority, created_at, started_at, completed_at,
     next_retry_at, updated_at)
SELECT
    id, capability, service_id, model_id, prompt, params_json, status, progress,
    result_json, error, pool_key, queue_position, abort_signal_id, metrics_json,
    source, retry_count, max_retries, priority, created_at, started_at, completed_at,
    next_retry_at, updated_at
FROM aigc_tasks;

-- 3. 删除旧表
DROP TABLE aigc_tasks;

-- 4. 重命名新表为 aigc_tasks
ALTER TABLE aigc_tasks_new RENAME TO aigc_tasks;

-- 5. 重建所有索引(原索引随旧表删除而消失)
CREATE INDEX idx_tasks_status ON aigc_tasks(status);
CREATE INDEX idx_tasks_service ON aigc_tasks(service_id);
CREATE INDEX idx_tasks_pool ON aigc_tasks(pool_key);
CREATE INDEX idx_tasks_priority ON aigc_tasks(status, priority, created_at);
CREATE INDEX idx_tasks_next_retry_at ON aigc_tasks(next_retry_at);
CREATE INDEX idx_tasks_pending_priority ON aigc_tasks(status, priority, created_at);
