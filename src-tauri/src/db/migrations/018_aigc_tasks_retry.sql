-- Migration 018: aigc_tasks 调度器 + 重试支持 (T22-A)
-- 添加 next_retry_at 列 (ISO8601 字符串) 用于 RetryConfig 退避计算
-- 兼容: retry_count 已存在于 008 迁移
-- 索引: idx_tasks_next_retry_at 让重试调度器高效过滤

ALTER TABLE aigc_tasks ADD COLUMN next_retry_at TEXT;
ALTER TABLE aigc_tasks ADD COLUMN updated_at TEXT NOT NULL DEFAULT (datetime('now'));

CREATE INDEX IF NOT EXISTS idx_tasks_next_retry_at ON aigc_tasks(next_retry_at);
CREATE INDEX IF NOT EXISTS idx_tasks_pending_priority ON aigc_tasks(status, priority, created_at);
