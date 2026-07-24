-- Migration 016: 09-model-management — 8 张表 + D-5 3 字段 + 14/3/7 枚举 + hash 互斥双列
-- 来源: docs/specs/changes/09-model-management/contracts/domain-models.md V2 + 20 决策
-- 前置: 04-tag-system tables (tags / tag_categories / asset_tags) 必须先于本 migration 存在
-- 设计原则: DB-only 元数据,零派生文件,04 tags 主表复用
-- 范围: Phase A mock-first 验证 6 闭环端到端可走通
--
-- ponytail: V2 REDESIGN DDL 同步 14/3/7 枚举 + D-3 强制 BLAKE3 + D-5 3 字段
-- 触发条件: 09 真实数据联调前需评审 + add 索引优化
-- 添加日期: 2026-07-13

-- ============================================================================
-- 1. models 主表（D-A 路径 + D-3 hash 互斥 + D-5 3 字段 + D-11 model_type 单值）
-- ============================================================================
CREATE TABLE models (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    name                TEXT NOT NULL,
    file_path           TEXT NOT NULL UNIQUE,             -- D-A 仓库根相对或绝对
    file_size           INTEGER,
    model_type          TEXT,                              -- D-11: 单值 TEXT, 14 枚举可选
    model_family        TEXT,                              -- sdxl/flux.1/wan2.1/...
    framework           TEXT,                              -- diffusers/comfyui/safetensors/...
    blake3_hash         TEXT,                              -- D-3: BLAKE3 64-char hex
    sha256_hash         TEXT,                              -- 互斥双列
    hash_algorithm      TEXT CHECK (hash_algorithm IN ('blake3','sha256')),
    hash_computed_at    TEXT,
    -- D-5 附属文件 3 字段（必须 ∈ file_path 同目录）
    cm_info_path        TEXT,                              -- 同名 .cm-info.json 相对路径
    preview_image_path  TEXT,                              -- 同名 .preview.{png,jpg,webp} 相对路径
    yaml_path           TEXT,                              -- 同名 .yaml 相对路径
    source              TEXT,                              -- local_scan/civitai/huggingface/modelscope/manual
    storage             TEXT NOT NULL DEFAULT 'hot' CHECK (storage IN ('hot','cold','external')),
    is_archived         INTEGER NOT NULL DEFAULT 0,
    is_favorite         INTEGER NOT NULL DEFAULT 0,
    rating              REAL,                              -- [1.0, 5.0]
    description         TEXT,
    civitai_model_id    TEXT,
    civitai_version_id  TEXT,
    huggingface_repo_id TEXT,
    modelscope_model_id TEXT,
    aigc_meta           TEXT,                              -- JSON: 原始元数据
    preview_paths       TEXT,                              -- JSON: ["path1", "path2"]
    lifecycle_state     TEXT NOT NULL DEFAULT 'discovered'
        CHECK (lifecycle_state IN ('discovered','scanned','identified','favorited','archived','soft_deleted')),
    last_scanned_at     TEXT,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
    -- D-3 hash 互斥约束: 有且仅有一个非空
    CHECK ((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))
);

CREATE INDEX idx_models_storage ON models(storage);
CREATE INDEX idx_models_lifecycle ON models(lifecycle_state);
CREATE INDEX idx_models_blake3 ON models(blake3_hash);
CREATE INDEX idx_models_sha256 ON models(sha256_hash);
CREATE INDEX idx_models_favorite ON models(is_favorite, rating DESC);
CREATE INDEX idx_models_source ON models(source);

-- ============================================================================
-- 2. capabilities 能力表（D-F 14 枚举）
-- ============================================================================
CREATE TABLE capabilities (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id    INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    capability  TEXT NOT NULL
        CHECK (capability IN (
            'text_to_image','image_to_image','inpainting','outpainting',
            'text_to_video','image_to_video','video_to_video',
            'text_to_audio','text_to_speech','voice_conversion',
            'text_to_3d','image_to_3d',
            'upscaling','controlnet'
        )),
    confidence  REAL NOT NULL DEFAULT 1.0 CHECK (confidence >= 0.0 AND confidence <= 1.0),
    source      TEXT NOT NULL DEFAULT 'auto',             -- auto/manual/imported
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(model_id, capability)
);

CREATE INDEX idx_capabilities_model ON capabilities(model_id);
CREATE INDEX idx_capabilities_cap ON capabilities(capability);

-- ============================================================================
-- 3. quality_scores 质量评分（D-H 7 枚举）
-- ============================================================================
CREATE TABLE quality_scores (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id    INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    dimension   TEXT NOT NULL
        CHECK (dimension IN (
            'realism','aesthetic','detail','coherence',
            'creativity','usefulness','overall'
        )),
    score       REAL NOT NULL CHECK (score >= 1.0 AND score <= 5.0),
    source      TEXT NOT NULL DEFAULT 'user',             -- user/expert/ai/aggregate
    evaluator   TEXT,                                     -- 可选评估者
    notes       TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(model_id, dimension, source)
);

CREATE INDEX idx_quality_model ON quality_scores(model_id);
CREATE INDEX idx_quality_dim ON quality_scores(dimension);

-- ============================================================================
-- 4. recommendations 推荐用途
-- ============================================================================
CREATE TABLE recommendations (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id    INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    use_case    TEXT NOT NULL,                            -- "portrait generation" / "anime style"
    priority    INTEGER NOT NULL DEFAULT 0,                -- 0-10
    rationale   TEXT,
    source      TEXT NOT NULL DEFAULT 'user',
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_recommendations_model ON recommendations(model_id);
CREATE INDEX idx_recommendations_priority ON recommendations(priority DESC);

-- ============================================================================
-- 5. dependencies 依赖图（D-G 3 枚举 + 自循环保护）
-- ============================================================================
CREATE TABLE dependencies (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id       INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    depends_on_id  INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    relation_type  TEXT NOT NULL
        CHECK (relation_type IN ('requires','compatible_with','variant_of')),
    version_spec   TEXT,                                  -- 兼容版本范围
    notes          TEXT,
    created_at     TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(model_id, depends_on_id, relation_type),
    CHECK (model_id != depends_on_id)
);

CREATE INDEX idx_deps_model ON dependencies(model_id);
CREATE INDEX idx_deps_depends ON dependencies(depends_on_id);
CREATE INDEX idx_deps_relation ON dependencies(relation_type);

-- ============================================================================
-- 6. model_tags 模型-标签关联表（复用 04 tags 主表, 限定 category_key='model_tag'）
-- ============================================================================
CREATE TABLE model_tags (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id    INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    tag_id      INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    source      TEXT NOT NULL DEFAULT 'user',             -- user/auto/inherited
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(model_id, tag_id)
);

CREATE INDEX idx_model_tags_model ON model_tags(model_id);
CREATE INDEX idx_model_tags_tag ON model_tags(tag_id);

-- ============================================================================
-- 7. scan_history 扫描历史（D-6 决策依据）
-- ============================================================================
CREATE TABLE scan_history (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    scan_id         TEXT NOT NULL UNIQUE,                 -- UUID v4
    root_path       TEXT NOT NULL,                        -- 扫描根路径
    models_found    INTEGER NOT NULL DEFAULT 0,
    models_added    INTEGER NOT NULL DEFAULT 0,
    models_updated  INTEGER NOT NULL DEFAULT 0,
    models_removed  INTEGER NOT NULL DEFAULT 0,
    duration_sec    REAL NOT NULL DEFAULT 0,
    status          TEXT NOT NULL DEFAULT 'running'
        CHECK (status IN ('running','completed','failed','cancelled')),
    error_message   TEXT,
    started_at      TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at    TEXT
);

CREATE INDEX idx_scan_history_started ON scan_history(started_at DESC);
CREATE INDEX idx_scan_history_status ON scan_history(status);

-- ============================================================================
-- 8. schema_version 跨端 schema 协议（D-B skill 兼容）
-- ============================================================================
CREATE TABLE schema_version (
    version         INTEGER PRIMARY KEY,
    description     TEXT NOT NULL,
    applied_at      TEXT NOT NULL DEFAULT (datetime('now')),
    -- 09 模块用 2（与 mymodelscope-assistant skill 共享 DB 协议）
    compatible_from INTEGER
);

-- 初始化: 标记 v2 schema 已应用（与 skill 协议同步）
INSERT OR IGNORE INTO schema_version (version, description, compatible_from)
VALUES (2, '09-model-management: 8 tables + D-5 3 fields + 14/3/7 enums + hash mutex', 2);

-- ============================================================================
-- 启动兼容性检查锚点（应用层启动时执行）
-- ============================================================================
-- 应用层 ensure_compatibility() 必须验证:
-- 1. tags 表存在 + tag_categories 表存在 + asset_tags 表存在 (04 共享前提)
-- 2. tag_categories 含 (key='model_tag') 行
-- 3. schema_version MAX(version) >= 2
-- ponytail: 启动期检查,失败返回 901001/901002 阻断 | 触发条件: 04 schema 升级时
