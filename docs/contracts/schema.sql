-- ============================================================================
-- AIGC Media Hub v3 — 完整数据库 Schema（13 张核心表 + system_settings）
--
-- 此为单一权威来源。各模块文档描述设计意图，DDL 以本文件为准。
-- SQLx migration 文件从本文件派生。
-- ============================================================================

-- ============================================================================
-- 1. 文件资产 (modules/01-03-asset-management.md)
-- ============================================================================
CREATE TABLE assets (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    file_path       TEXT NOT NULL,
    parent_path     TEXT,
    file_name       TEXT NOT NULL,
    file_size       INTEGER,
    file_hash       TEXT,                           -- SHA256
    mime_type       TEXT,
    file_type       TEXT NOT NULL CHECK (file_type IN ('image','video','audio','3d_model','text')),
    file_ext        TEXT,
    created_time    TEXT,
    modified_time   TEXT,
    last_scanned    TEXT,
    thumbnail_path  TEXT,
    is_favorite     INTEGER NOT NULL DEFAULT 0,
    technical_meta  TEXT,                           -- JSON: 技术元数据（宽度/高度/时长/编码等）
    mount_id        TEXT REFERENCES storage_mounts(id) ON DELETE SET NULL,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_assets_file_hash ON assets(file_hash);
CREATE INDEX idx_assets_file_type ON assets(file_type);
CREATE INDEX idx_assets_mount_id ON assets(mount_id);

-- ============================================================================
-- 2. AIGC 元数据 — 1:1 assets (modules/01-03-asset-management.md)
-- ============================================================================
CREATE TABLE aigc_meta (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id            INTEGER NOT NULL UNIQUE REFERENCES assets(id) ON DELETE CASCADE,
    source_tool         TEXT,                       -- "comfyui", "automatic1111", "midjourney"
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
    workflow_json       TEXT,                       -- ComfyUI workflow JSON 原文
    raw_parameters      TEXT,                       -- 其他工具的参数原文
    vision_description  TEXT,                       -- AI 视觉模型生成的描述
    extracted_at        TEXT
);

CREATE INDEX idx_aigc_meta_asset_id ON aigc_meta(asset_id);

-- ============================================================================
-- 3. AI 服务配置 — OpenAI 兼容端点 (modules/01-01-ai-services.md)
-- ============================================================================
CREATE TABLE ai_service_configs (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    endpoint        TEXT NOT NULL,                  -- e.g. "https://api.openai.com"
    enabled         INTEGER NOT NULL DEFAULT 1,
    priority        INTEGER NOT NULL DEFAULT 0,
    models          TEXT NOT NULL DEFAULT '[]',     -- JSON: ["gpt-4o","gpt-4o-mini"] 或连接验证时自动发现
    timeout_ms      INTEGER NOT NULL DEFAULT 30000,
    max_retries     INTEGER NOT NULL DEFAULT 3,
    proxy_type      TEXT,                           -- none / system / http / socks5
    proxy_host      TEXT,
    proxy_port      INTEGER,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_ai_svc_enabled ON ai_service_configs(enabled);

-- ============================================================================
-- 4. AI 服务 API Key (modules/01-01-ai-services.md)
-- ============================================================================
CREATE TABLE ai_service_keys (
    id                TEXT PRIMARY KEY,
    service_id        TEXT NOT NULL REFERENCES ai_service_configs(id) ON DELETE CASCADE,
    key_encrypted     TEXT NOT NULL,                -- AES-256-GCM hex(iv:authTag:cipherText)
    key_prefix        TEXT NOT NULL,                -- "sk-...a1b2" (显示用)
    enabled           INTEGER NOT NULL DEFAULT 1,
    rotation_index    INTEGER NOT NULL DEFAULT 0,
    last_validated_at TEXT,
    last_error        TEXT,
    created_at        TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_ai_keys_service ON ai_service_keys(service_id);

-- ============================================================================
-- 5. 标签维度 — 分类树 (modules/01-02-tag-system.md)
-- ============================================================================
CREATE TABLE tag_categories (
    key         TEXT PRIMARY KEY,                   -- "drama_role", "content_type"
    name        TEXT NOT NULL,                      -- "剧本角色", "内容类型"
    parent_key  TEXT,                               -- 父维度 key（自引用，null=根维度）
    sort_order  INTEGER DEFAULT 0,
    icon        TEXT,                               -- 图标名称（Lucide icon）
    scope       TEXT NOT NULL DEFAULT 'system' CHECK (scope IN ('system','app','user')),
    -- 说明: scope='app' 的行通过 app_id 关联到插件（模块 04 的 scope 值是 'app:{id}' 格式）
    app_id      TEXT REFERENCES plugin_registry(id) ON DELETE CASCADE,
    description TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_tag_categories_parent ON tag_categories(parent_key);

-- ============================================================================
-- 6. 标签值 (modules/01-02-tag-system.md)
-- ============================================================================
CREATE TABLE tags (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    category_key    TEXT NOT NULL REFERENCES tag_categories(key) ON DELETE CASCADE,
    name            TEXT NOT NULL,                  -- "主角", "赛博朋克"
    parent_tag_id   INTEGER,                        -- 父标签（自引用，支持值级嵌套）
    scope           TEXT NOT NULL DEFAULT 'system' CHECK (scope IN ('system','app','user')),
    color           TEXT,                           -- 标签颜色 hex
    description     TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(category_key, name, scope)
);

CREATE INDEX idx_tags_category ON tags(category_key);

-- ============================================================================
-- 7. 资产-标签关联 (modules/01-02-tag-system.md)
-- ============================================================================
CREATE TABLE asset_tags (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id    INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    tag_id      INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    source      TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('auto','manual','ai')),
    weight      REAL DEFAULT 1.0,                  -- 标签权重（用于排序/搜索）
    added_at    TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(asset_id, tag_id)
);

-- ============================================================================
-- 8. AIGC 任务队列 (modules/00-05-task-queue.md)
--   status: pending → processing → completed/failed/cancelled
--           failed → pending (retry)
-- ============================================================================
CREATE TABLE aigc_tasks (
    id              TEXT PRIMARY KEY,               -- UUID
    capability      TEXT NOT NULL CHECK (capability IN ('text-chat','image-generation','text-to-speech','speech-to-text','text-embedding','vision-analysis','comfyui-workflow','model-download')),
    service_id      TEXT REFERENCES ai_service_configs(id) ON DELETE SET NULL,
    model_id        TEXT,                           -- 模型名称，从 /v1/models 动态获取
    prompt          TEXT,
    params_json     TEXT,                           -- 任务参数 JSON
    status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed','cancelled')),
    progress        REAL NOT NULL DEFAULT 0,        -- 0-100
    result_json     TEXT,                           -- 产出结果 JSON
    error           TEXT,                           -- 错误信息
    pool_key        TEXT NOT NULL DEFAULT 'default', -- 任务池逻辑标识（对应 pool_configs.pool_key）
    queue_position  INTEGER,
    abort_signal_id TEXT,
    metrics_json    TEXT,                           -- {latency_ms, token_count}
    source          TEXT NOT NULL DEFAULT 'manual', -- 'manual' | 'plugin:{id}'
    retry_count     INTEGER NOT NULL DEFAULT 0,
    max_retries     INTEGER NOT NULL DEFAULT 3,
    priority        INTEGER NOT NULL DEFAULT 0,      -- 任务优先级，越大越先执行
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    started_at      TEXT,
    completed_at    TEXT
);

CREATE INDEX idx_tasks_status ON aigc_tasks(status);
CREATE INDEX idx_tasks_service ON aigc_tasks(service_id);
CREATE INDEX idx_tasks_pool ON aigc_tasks(pool_key);
CREATE INDEX idx_tasks_priority ON aigc_tasks(status, priority, created_at);

-- ============================================================================
-- 9. 任务池配置 (modules/00-05-task-queue.md)
-- ============================================================================
CREATE TABLE pool_configs (
    id              TEXT PRIMARY KEY,
    pool_key        TEXT NOT NULL UNIQUE,
    display_name    TEXT,
    max_concurrent  INTEGER NOT NULL DEFAULT 1,
    priority        INTEGER NOT NULL DEFAULT 0,
    enabled         INTEGER NOT NULL DEFAULT 1
);

-- ============================================================================
-- 10. 插件注册表 (modules/03-01-plugin-system.md)
-- ============================================================================
CREATE TABLE plugin_registry (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    version         TEXT NOT NULL,
    enabled         INTEGER NOT NULL DEFAULT 0,
    manifest_json   TEXT NOT NULL,                  -- 完整的 manifest.json 内容
    data_dir        TEXT,                           -- 插件数据目录路径
    installed_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
-- 11. 存储挂载点 (modules/01-03-asset-management.md)
-- 03-default-asset-mount 增量 (ADR-XXX): is_default 列 + 唯一/辅助索引
-- ============================================================================
CREATE TABLE storage_mounts (
    id                  TEXT PRIMARY KEY,
    name                TEXT NOT NULL,
    mount_type          TEXT NOT NULL CHECK (mount_type IN ('local','sftp','s3','webdav')),
    connection_string   TEXT,
    credentials_encrypted TEXT,
    base_path           TEXT NOT NULL,
    enabled             INTEGER NOT NULL DEFAULT 1,
    scan_interval       INTEGER NOT NULL DEFAULT 0, -- 0=手动触发
    last_scanned_at     TEXT,
    is_default          INTEGER NOT NULL DEFAULT 0  -- 03-default-asset-mount: 默认挂载点标记 (迁移 014)
);

-- 03-default-asset-mount: 唯一索引保证 INSERT OR IGNORE 幂等性
CREATE UNIQUE INDEX IF NOT EXISTS idx_storage_mounts_base_path ON storage_mounts(base_path);
-- 03-default-asset-mount: 辅助索引加速默认挂载点查询
CREATE INDEX IF NOT EXISTS idx_storage_mounts_is_default ON storage_mounts(is_default);

-- ============================================================================
-- 12. 系统设置 — 独立键值对表，用于持久化平台配置 (ADR-016)
--
-- 与 figment 配置文件的分工:
--   - figment (settings.json / env): 启动时配置（端口、日志级别、数据库路径）
--   - system_settings: 运行时通过 UI 修改的配置（主题、语言、上一次窗口位置等）
--
-- 合法 key 列表（Phase 1）:
--   ui.theme, ui.language, ui.sidebar_collapsed,
--   scan.default_mount_id, scan.auto_scan_on_focus,
--   window.width, window.height, window.x, window.y,
--   key_vault.recovery_code_hash
-- ============================================================================
CREATE TABLE system_settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
-- 13. 诊断问题持久化（modules/00-03-diagnostic.md — 18-diagnostic-issues-api 增量）
--   消费方: 03-06-bottom-panel-problems (React UI)
--   提供方: /api/diagnostic/issues (GET/DELETE/POST?resolved=true) + /api/diagnostic/export (ZIP)
--   emit 公共 API: services::diagnostic::emit_diagnostic_issue()
-- ============================================================================
CREATE TABLE diagnostic_issues (
    id           TEXT PRIMARY KEY,                          -- UUID v4
    level        TEXT NOT NULL CHECK (level IN ('error','warning','info')),
    source       TEXT NOT NULL CHECK (source IN ('api','react','scanner','plugin','manual','unhandledrejection')),
    description  TEXT NOT NULL,
    context_json TEXT NOT NULL DEFAULT '{}',                -- JSON: {request_id, url, stack, ...}
    code         INTEGER,                                    -- 业务错误码（可空）
    resolved     INTEGER NOT NULL DEFAULT 0,                -- 0/1
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    resolved_at  TEXT                                        -- ISO 8601 when resolved=1
);

CREATE INDEX idx_diag_resolved ON diagnostic_issues(resolved, created_at DESC);
CREATE INDEX idx_diag_created  ON diagnostic_issues(created_at DESC);

-- ============================================================================
-- FK 约束总结
-- ============================================================================
-- aigc_meta.asset_id          → assets(id)                ON DELETE CASCADE  (资产删则元数据删)
-- asset_tags.asset_id          → assets(id)                ON DELETE CASCADE  (资产删则标签关联删)
-- asset_tags.tag_id            → tags(id)                  ON DELETE CASCADE  (标签删则关联删)
-- tags.category_key            → tag_categories(key)       ON DELETE CASCADE  (维度删则标签值删)
-- tag_categories.app_id        → plugin_registry(id)       ON DELETE CASCADE  (插件删则其维度删)
-- aigc_tasks.service_id        → ai_service_configs(id)    ON DELETE SET NULL (服务删保留任务审计)
-- ai_service_keys.service_id   → ai_service_configs(id)    ON DELETE CASCADE  (服务删则keys删)
-- assets.mount_id              → storage_mounts(id)        ON DELETE SET NULL (挂载删保留资产)
-- pool_configs.pool_key        → (aigc_tasks.pool_key 是逻辑引用，非行级FK)
--   pool_key 是文本标识符，调度器在应用层通过 WHERE pool_key=? 关联，不需要数据库级 FK
-- diagnostic_issues            → 无外键（自包含日志型表，软删除由 resolved 字段表达）
