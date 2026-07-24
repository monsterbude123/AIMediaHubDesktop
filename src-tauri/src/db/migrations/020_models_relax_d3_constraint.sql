-- Migration 020: models 表 D-3 约束放宽 + 错误码扩展 (T22-C)
--
-- 背景:
--   09-model-management 初始 (T22-C 之前) models 表采用 D-3 XOR 约束:
--     CHECK ((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))
--   该约束适用于扫描流程 (一个文件只用一种算法算 hash)。
--
--   T22-C 引入 ModelDownloadHandler 真实下载,流式同时计算 blake3 + sha256:
--     - 校验阶段: 同时验证两个 hash (与 Civitai/HuggingFace 元数据兼容)
--     - 存库阶段: 两个 hash 都需存储,便于后续 by-hash 查找 (任一命中即可)
--   D-3 XOR 约束与 T22-C 真实下载流程不兼容,需放宽。
--
--   本迁移两步:
--     1) 重建 models 表,移除 D-3 XOR CHECK
--     2) 保留所有索引 + 外键 + 列定义
--   SQLite 不支持 ALTER DROP CHECK,采用官方推荐的"建新表 → 拷数据 → 删旧表 → 重命名"
--
-- 错误码扩展 (T22-C 新增):
--   907010 sha256 mismatch (T22-C 之前未使用,本阶段落地)
--   907011 invalid model_type (T22-C 路径规则校验)
--   907012 file write failed (T22-C 下载写入失败)
--   907013 file rename failed (T22-C 原子 rename 失败)
--   (907003 复用: blake3 mismatch,与既有 spec 一致)
--   错误码为字符串嵌入 handler error 文本,不需 schema 变更。
--   文档同步到 docs/specs/changes/09-model-management/specs/c7-ecosystem/error-codes.md

-- 1) 创建新表 (DDL 完整同步 schema.sql,但移除 D-3 XOR CHECK)
CREATE TABLE models_new (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    name                TEXT NOT NULL,
    file_path           TEXT NOT NULL UNIQUE,
    file_size           INTEGER,
    model_type          TEXT,
    model_family        TEXT,
    framework           TEXT,
    blake3_hash         TEXT,
    sha256_hash         TEXT,
    hash_algorithm      TEXT CHECK (hash_algorithm IN ('blake3','sha256')),
    hash_computed_at    TEXT,
    cm_info_path        TEXT,
    preview_image_path  TEXT,
    yaml_path           TEXT,
    source              TEXT,
    storage             TEXT NOT NULL DEFAULT 'hot' CHECK (storage IN ('hot','cold','external')),
    is_archived         INTEGER NOT NULL DEFAULT 0,
    is_favorite         INTEGER NOT NULL DEFAULT 0,
    rating              REAL,
    description         TEXT,
    civitai_model_id    TEXT,
    civitai_version_id  TEXT,
    huggingface_repo_id TEXT,
    modelscope_model_id TEXT,
    aigc_meta           TEXT,
    preview_paths       TEXT,
    lifecycle_state     TEXT NOT NULL DEFAULT 'discovered'
        CHECK (lifecycle_state IN ('discovered','scanned','identified','favorited','archived','soft_deleted')),
    last_scanned_at     TEXT,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
    -- D-3 放宽: 不再强制 blake3 XOR sha256,T22-C 真实下载可双存
);

-- 2) 复制旧表所有数据
INSERT INTO models_new
    (id, name, file_path, file_size, model_type, model_family, framework,
     blake3_hash, sha256_hash, hash_algorithm, hash_computed_at,
     cm_info_path, preview_image_path, yaml_path,
     source, storage, is_archived, is_favorite, rating, description,
     civitai_model_id, civitai_version_id, huggingface_repo_id, modelscope_model_id,
     aigc_meta, preview_paths, lifecycle_state, last_scanned_at,
     created_at, updated_at)
SELECT
    id, name, file_path, file_size, model_type, model_family, framework,
    blake3_hash, sha256_hash, hash_algorithm, hash_computed_at,
    cm_info_path, preview_image_path, yaml_path,
    source, storage, is_archived, is_favorite, rating, description,
    civitai_model_id, civitai_version_id, huggingface_repo_id, modelscope_model_id,
    aigc_meta, preview_paths, lifecycle_state, last_scanned_at,
    created_at, updated_at
FROM models;

-- 3) 替换表
DROP TABLE models;
ALTER TABLE models_new RENAME TO models;

-- 4) 重建所有索引
CREATE INDEX idx_models_storage ON models(storage);
CREATE INDEX idx_models_lifecycle ON models(lifecycle_state);
CREATE INDEX idx_models_blake3 ON models(blake3_hash);
CREATE INDEX idx_models_sha256 ON models(sha256_hash);
CREATE INDEX idx_models_favorite ON models(is_favorite, rating DESC);
CREATE INDEX idx_models_source ON models(source);

-- ponytail: T22-C 真实下载放宽 D-3,触发条件: by-hash 查找需双列命中
