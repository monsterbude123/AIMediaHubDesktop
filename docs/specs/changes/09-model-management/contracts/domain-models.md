# 09-model-management — Domain Models

> **版本**: v1.0 | **日期**: 2026-07-06
> **来源**: design.md v1.2.0-final §4 + 7 个 capability spec (c1-c7)
> **DDL 权威**: `docs/contracts/schema.sql`（09 模块 8 张表追加于此）
> **复用**: 04-tag-system 的 `tags` / `tag_categories` / `asset_tags` 主表（只读消费，限定写入 `category_key='model_tag'`）

---

## 1. 表全景

| # | 表名 | 用途 | 归属 | 关键约束 |
|---|------|------|------|---------|
| 1 | `models` | 模型主表 | 09 | `file_path UNIQUE` + hash 互斥双列 CHECK |
| 2 | `capabilities` | 能力表 (1:N) | 09 | `UNIQUE(model_id, capability)` |
| 3 | `quality_scores` | 质量评分 (1:N) | 09 | `UNIQUE(model_id, dimension, source)` + score [1.0, 5.0] |
| 4 | `recommendations` | 推荐用途 (1:N) | 09 | FK→models ON DELETE CASCADE |
| 5 | `dependencies` | 依赖图 (N:M) | 09 | `UNIQUE(model_id, depends_on_id, relation_type)` + `CHECK(model_id != depends_on_id)` |
| 6 | `model_tags` | 模型-标签关联 (N:M) | 09 | `UNIQUE(model_id, tag_id)` + FK→tags(id) |
| 7 | `scan_history` | 扫描历史 | 09 | 每次扫描 1 行 |
| 8 | `schema_version` | Schema 版本协议 | 09 | `MAX(version)` 单调递增 |
| 9-11 | `tags` / `tag_categories` / `asset_tags` | 标签主表 | **04-tag-system**（共享） | 09 只写 `category_key='model_tag'` |

---

## 2. 核心 Rust 结构体

### 2.1 `Model` — 模型主表

```rust
/// 模型主表行（sqlx::FromRow 兼容）
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, sqlx::FromRow)]
pub struct Model {
    pub id: i64,
    pub name: String,                          // 模型名称
    pub file_path: String,                     // 绝对路径 UNIQUE
    pub file_size: Option<i64>,                // 字节
    pub model_type: Option<String>,            // checkpoint/lora/vae/tts/llm/embedding/upscaler/controlnet/ipadapter
    pub model_family: Option<String>,          // sdxl/flux.1/wan2.1/...
    pub framework: Option<String>,             // diffusers/comfyui/safetensors/...
    pub blake3_hash: Option<String>,           // BLAKE3 64-char 小写 hex
    pub sha256_hash: Option<String>,           // SHA256 64-char 小写 hex（互斥）
    pub hash_algorithm: Option<String>,        // "blake3" | "sha256"
    pub hash_computed_at: Option<String>,      // ISO 8601
    pub source: Option<String>,                // "local_scan" | "civitai" | "huggingface" | "modelscope" | "manual"
    pub storage: String,                       // "hot" | "cold" | "external"（默认 "hot"）
    pub is_archived: bool,                     // 软标记归档
    pub is_favorite: bool,                     // 收藏标记
    pub rating: Option<f64>,                   // [1.0, 5.0]
    pub description: Option<String>,
    pub civitai_model_id: Option<String>,
    pub civitai_version_id: Option<String>,
    pub huggingface_repo_id: Option<String>,
    pub modelscope_model_id: Option<String>,
    pub aigc_meta: Option<String>,             // JSON: 原始元数据
    pub preview_paths: Option<String>,         // JSON: ["path1", "path2"]
    pub lifecycle_state: String,               // discovered/scanned/identified/favorited/archived/soft_deleted
    pub last_scanned_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

impl Model {
    /// 验证 hash 互斥：有且仅有一个非空
    pub fn validate_hash_mutex(&self) -> Result<(), String> {
        let has_blake3 = self.blake3_hash.is_some();
        let has_sha256 = self.sha256_hash.is_some();
        if has_blake3 == has_sha256 {
            return Err(format!(
                "hash_mutex: blake3={has_blake3}, sha256={has_sha256}, expected exactly one"
            ));
        }
        if has_blake3 && self.hash_algorithm.as_deref() != Some("blake3") {
            return Err("hash_algorithm must be 'blake3' when blake3_hash is set".into());
        }
        if has_sha256 && self.hash_algorithm.as_deref() != Some("sha256") {
            return Err("hash_algorithm must be 'sha256' when sha256_hash is set".into());
        }
        Ok(())
    }

    /// 验证 storage 枚举值
    pub fn validate_storage(&self) -> Result<(), String> {
        match self.storage.as_str() {
            "hot" | "cold" | "external" => Ok(()),
            other => Err(format!("invalid storage: {other}, expected hot|cold|external")),
        }
    }
}
```

### 2.2 `Capability` — 能力表

```rust
/// 模型能力（1:N）
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, sqlx::FromRow)]
pub struct Capability {
    pub id: i64,
    pub model_id: i64,                         // FK→models(id) ON DELETE CASCADE
    pub capability: String,                    // 合法值见 §6.1 capability 枚举
    pub confidence: f64,                       // [0.0, 1.0]
}

impl Capability {
    pub fn validate(&self) -> Result<(), String> {
        if self.confidence < 0.0 || self.confidence > 1.0 {
            return Err(format!("confidence {:.2} out of [0.0, 1.0]", self.confidence));
        }
        VALID_CAPABILITIES
            .binary_search(&self.capability.as_str())
            .map_err(|_| format!("unknown capability: {}", self.capability))?;
        Ok(())
    }
}
```

### 2.3 `QualityScore` — 质量评分表

```rust
/// 质量评分（7 维度）
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, sqlx::FromRow)]
pub struct QualityScore {
    pub id: i64,
    pub model_id: i64,                         // FK→models(id) ON DELETE CASCADE
    pub dimension: String,                     // 见 §6.2 评分维度
    pub score: f64,                            // [1.0, 5.0] CHECK 约束
    pub source: String,                        // "manual" | "known_models" | "ai_eval" | "community"
}

impl QualityScore {
    pub fn validate(&self) -> Result<(), String> {
        if self.score < 1.0 || self.score > 5.0 {
            return Err(format!("score {:.1} out of [1.0, 5.0]", self.score));
        }
        VALID_DIMENSIONS
            .binary_search(&self.dimension.as_str())
            .map_err(|_| format!("unknown dimension: {}", self.dimension))?;
        VALID_SCORE_SOURCES
            .binary_search(&self.source.as_str())
            .map_err(|_| format!("unknown source: {}", self.source))?;
        Ok(())
    }
}
```

### 2.4 `Recommendation` — 推荐用途表

```rust
/// 推荐用途（1:N）
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, sqlx::FromRow)]
pub struct Recommendation {
    pub id: i64,
    pub model_id: i64,                         // FK→models(id) ON DELETE CASCADE
    pub task: String,                          // 中文/英文 task 描述
    pub description: Option<String>,
    pub priority: i64,                         // 越大越优先
}

impl Recommendation {
    pub fn validate(&self) -> Result<(), String> {
        if self.task.trim().is_empty() {
            return Err("task must not be empty".into());
        }
        if self.task.len() > 200 {
            return Err(format!("task too long: {} > 200", self.task.len()));
        }
        Ok(())
    }
}
```

### 2.5 `Dependency` — 依赖图表

```rust
/// 模型间依赖关系
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, sqlx::FromRow)]
pub struct Dependency {
    pub id: i64,
    pub model_id: i64,                         // FK→models(id) ON DELETE CASCADE
    pub depends_on_id: i64,                    // FK→models(id) ON DELETE CASCADE
    pub relation_type: String,                 // "requires" | "compatible_with" | "variant_of"
    pub is_required: bool,                     // 必须 vs 可选
    pub notes: Option<String>,
}

impl Dependency {
    pub fn validate(&self) -> Result<(), String> {
        if self.model_id == self.depends_on_id {
            return Err("self-referencing dependency not allowed".into());
        }
        match self.relation_type.as_str() {
            "requires" | "compatible_with" | "variant_of" => Ok(()),
            other => Err(format!("invalid relation_type: {other}")),
        }
    }
}
```

### 2.6 `ModelTag` — 模型标签关联

```rust
/// 模型-标签 N:M 关联
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, sqlx::FromRow)]
pub struct ModelTag {
    pub id: i64,
    pub model_id: i64,                         // FK→models(id) ON DELETE CASCADE
    pub tag_id: i64,                           // FK→tags(id) ON DELETE CASCADE
    pub source: String,                        // "manual" | "auto" | "known_models"
    pub weight: f64,                           // 默认 1.0
    pub added_at: String,
}

impl ModelTag {
    pub fn validate(&self) -> Result<(), String> {
        match self.source.as_str() {
            "manual" | "auto" | "known_models" => Ok(()),
            other => Err(format!("invalid source: {other}")),
        }
    }
}
```

### 2.7 `ScanHistory` — 扫描历史

```rust
/// 扫描历史记录
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, sqlx::FromRow)]
pub struct ScanHistory {
    pub id: i64,
    pub scanned_at: String,                    // ISO 8601
    pub models_found: i64,
    pub models_added: i64,
    pub models_removed: i64,
    pub models_updated: i64,
    pub models_skipped: i64,
    pub duration_sec: f64,
    pub trigger_source: String,                // "manual" | "auto" | "archive" | "restore" | "orphan_cleanup" | "download"
    pub scan_paths: Option<String>,            // JSON: 扫描的路径列表
    pub error: Option<String>,
}
```

### 2.8 `SchemaVersion` — Schema 版本

```rust
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, sqlx::FromRow)]
pub struct SchemaVersion {
    pub version: i64,                          // 单调递增
    pub description: String,
    pub applied_at: String,                    // ISO 8601
}
```

---

## 3. DDL（8 张表）

> **注**: 以下 DDL 将与 `docs/contracts/schema.sql` 保持同步。`model_tags` 的 `tag_id` 引用 04 模块的 `tags(id)`。

```sql
-- ============================================================================
-- 09-model-management — 8 张表 DDL
-- ============================================================================

-- 13. 模型主表
CREATE TABLE models (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    name                TEXT NOT NULL,
    file_path           TEXT NOT NULL UNIQUE,
    file_size           INTEGER,
    model_type          TEXT,                      -- checkpoint/lora/vae/tts/llm/embedding/upscaler/controlnet/ipadapter
    model_family        TEXT,                      -- sdxl/flux.1/wan2.1/...
    framework           TEXT,                      -- diffusers/comfyui/safetensors/...
    blake3_hash         TEXT,                      -- 64-char 小写 hex
    sha256_hash         TEXT,                      -- 64-char 小写 hex
    hash_algorithm      TEXT,                      -- "blake3" | "sha256"
    hash_computed_at    TEXT,
    source              TEXT,                      -- local_scan/civitai/huggingface/modelscope/manual
    storage             TEXT NOT NULL DEFAULT 'hot' CHECK (storage IN ('hot','cold','external')),
    is_archived         INTEGER NOT NULL DEFAULT 0,
    is_favorite         INTEGER NOT NULL DEFAULT 0,
    rating              REAL,
    description         TEXT,
    civitai_model_id    TEXT,
    civitai_version_id  TEXT,
    huggingface_repo_id TEXT,
    modelscope_model_id TEXT,
    aigc_meta           TEXT,                      -- JSON
    preview_paths       TEXT,                      -- JSON array
    lifecycle_state     TEXT NOT NULL DEFAULT 'discovered'
                        CHECK (lifecycle_state IN ('discovered','scanned','identified','favorited','archived','soft_deleted')),
    last_scanned_at     TEXT,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
    -- hash 互斥双列: 有且仅有一个非空
    CHECK ((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))
);

CREATE INDEX idx_models_file_path ON models(file_path);
CREATE INDEX idx_models_type ON models(model_type);
CREATE INDEX idx_models_family ON models(model_family);
CREATE INDEX idx_models_storage ON models(storage);
CREATE INDEX idx_models_rating_name ON models(rating DESC, name ASC);
CREATE INDEX idx_models_blake3 ON models(blake3_hash);
CREATE INDEX idx_models_sha256 ON models(sha256_hash);
CREATE INDEX idx_models_lifecycle ON models(lifecycle_state);

-- 14. 能力表
CREATE TABLE capabilities (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id        INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    capability      TEXT NOT NULL,
    confidence      REAL NOT NULL DEFAULT 1.0 CHECK (confidence >= 0.0 AND confidence <= 1.0),
    UNIQUE(model_id, capability)
);

CREATE INDEX idx_cap_cap_model ON capabilities(capability, model_id);
CREATE INDEX idx_cap_model ON capabilities(model_id);

-- 15. 质量评分表
CREATE TABLE quality_scores (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id        INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    dimension       TEXT NOT NULL,
    score           REAL NOT NULL CHECK (score >= 1.0 AND score <= 5.0),
    source          TEXT NOT NULL DEFAULT 'manual',
    UNIQUE(model_id, dimension, source)
);

CREATE INDEX idx_quality_dim_score ON quality_scores(dimension, score);
CREATE INDEX idx_quality_model ON quality_scores(model_id);

-- 16. 推荐用途表
CREATE TABLE recommendations (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id        INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    task            TEXT NOT NULL,
    description     TEXT,
    priority        INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_rec_task_model ON recommendations(task, model_id);
CREATE INDEX idx_rec_model ON recommendations(model_id);

-- 17. 依赖图表
CREATE TABLE dependencies (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id        INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    depends_on_id   INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    relation_type   TEXT NOT NULL CHECK (relation_type IN ('requires','compatible_with','variant_of')),
    is_required     INTEGER NOT NULL DEFAULT 1,
    notes           TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(model_id, depends_on_id, relation_type),
    CHECK (model_id != depends_on_id)
);

CREATE INDEX idx_dep_model ON dependencies(model_id);
CREATE INDEX idx_dep_depends ON dependencies(depends_on_id);

-- 18. 模型-标签关联（复用 04-tag-system 的 tags 主表）
CREATE TABLE model_tags (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id    INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    tag_id      INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    source      TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','auto','known_models')),
    weight      REAL DEFAULT 1.0,
    added_at    TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(model_id, tag_id)
);

CREATE INDEX idx_mt_model ON model_tags(model_id);
CREATE INDEX idx_mt_tag ON model_tags(tag_id);

-- 19. 扫描历史
CREATE TABLE scan_history (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    scanned_at      TEXT NOT NULL DEFAULT (datetime('now')),
    models_found    INTEGER NOT NULL DEFAULT 0,
    models_added    INTEGER NOT NULL DEFAULT 0,
    models_removed  INTEGER NOT NULL DEFAULT 0,
    models_updated  INTEGER NOT NULL DEFAULT 0,
    models_skipped  INTEGER NOT NULL DEFAULT 0,
    duration_sec    REAL NOT NULL DEFAULT 0.0,
    trigger_source  TEXT NOT NULL DEFAULT 'manual',
    scan_paths      TEXT,                      -- JSON array
    error           TEXT
);

CREATE INDEX idx_scan_history_time ON scan_history(scanned_at DESC);

-- 20. Schema 版本
CREATE TABLE schema_version (
    version     INTEGER PRIMARY KEY,
    description TEXT NOT NULL,
    applied_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
```

---

## 4. 状态机

### 4.1 模型生命周期状态机

```
discovered ──→ scanned ──→ identified ──→ favorited
                 │              │              │
                 │              │              │
                 └──→ archived ←──────────────┘
                 │
                 └──→ soft_deleted
```

| 状态 | 触发事件 | 后续状态 |
|------|---------|---------|
| `discovered` | 文件系统发现（未扫描） | `scanned`（c2 扫描后） |
| `scanned` | hash 计算完成 | `identified`（known-models 匹配 / 用户识别） |
| `identified` | 元数据完善 | `favorited`（用户收藏） / `archived`（归档） |
| `favorited` | 用户收藏 | `identified`（取消收藏） |
| `archived` | 物理归档或软标记 | `scanned`（恢复 restore） |
| `soft_deleted` | 删除未确认 | `archived`（恢复） / 硬删除（确认） |

### 4.2 冷热分层三态

```
hot ──→ cold ──→ hot（恢复）
 │               │
 └──→ external   │
     （外部引用） └──→ hot（手动切换）
```

| storage | 含义 | 物理位置 | 是否归档 |
|---------|------|---------|---------|
| `hot` | 热库（活跃） | `HOT_PATH` 配置 | `is_archived=0` |
| `cold` | 冷库（归档） | `COLD_PATH` 配置 | `is_archived=1` |
| `external` | 外部（只读引用） | 用户指定路径 | 任意 |

### 4.3 扫描任务状态（SSE 推送）

```
pending ──→ scanning ──→ completed
               │
               ├──→ stopped（用户取消）
               └──→ error（致命错误）
```

---

## 5. 枚举值注册表

### 5.1 Capability（能力）枚举

```rust
pub const VALID_CAPABILITIES: &[&str] = &[
    "text_to_image",
    "image_to_image",
    "inpainting",
    "outpainting",
    "text_to_video",
    "image_to_video",
    "text_to_speech",
    "speech_to_text",
    "text_generation",
    "text_embedding",
    "vision_analysis",
    "upscale",
    "controlnet_pose",
    "controlnet_depth",
    "controlnet_canny",
    "controlnet_seg",
    "ip_adapter",
    "face_swap",
    "style_transfer",
];
```

### 5.2 Quality Score Dimension（评分维度）枚举

```rust
pub const VALID_DIMENSIONS: &[&str] = &[
    "overall",
    "image_quality",
    "prompt_following",
    "community_recognition",
    "voice_naturalness",
    "response_speed",
    "resource_efficiency",
];

pub const VALID_SCORE_SOURCES: &[&str] = &[
    "manual",
    "known_models",
    "ai_eval",
    "community",
];
```

### 5.3 Model Type（模型类型）枚举

```rust
pub const VALID_MODEL_TYPES: &[&str] = &[
    "checkpoint",
    "lora",
    "vae",
    "tts",
    "llm",
    "embedding",
    "upscaler",
    "controlnet",
    "ipadapter",
];
```

### 5.4 扫描文件扩展名白名单

```rust
pub const SCAN_EXTENSIONS: &[&str] = &[
    ".safetensors",
    ".ckpt",
    ".pt",
    ".gguf",
    ".bin",
    ".pth",
];
```

---

## 6. 不变式（Invariants）

| # | 不变式 | 强制层级 | 来源 |
|---|--------|---------|------|
| I1 | `models.blake3_hash` 与 `models.sha256_hash` 互斥（有且仅有一个非空） | DB CHECK + 应用层 assert | c1 I1 |
| I2 | `dependencies.model_id != depends_on_id` | DB CHECK + 应用层 assert | c1 I2 |
| I3 | 09 模块只写 `category_key='model_tag'` 的标签 | 应用层硬编码 | c1 I3 |
| I4 | `schema_version.version` 单调递增 | 应用层 assert | c1 I4 |
| I5 | `quality_scores.score` ∈ [1.0, 5.0] | DB CHECK + 应用层 assert | c4 I3 |
| I6 | `capabilities.confidence` ∈ [0.0, 1.0] | DB CHECK | — |
| I7 | `file_path` UNIQUE 约束 | DB UNIQUE | c3 I1 |
| I8 | 子表 FK 全部 ON DELETE CASCADE | DB FK | c4 I1 |
| I9 | 标签删除只动 `model_tags`，不动 `tags` 主表 | 应用层 | c4 I5 |
| I10 | 推荐结果不含 `is_archived=1` 且 `storage='hot'`（默认） | 应用层 SQL WHERE | c5 I3 |

---

## 7. 与 04-tag-system 共享契约

### 7.1 表所有权矩阵

| 表 | 所有者 | 09 权限 | 备注 |
|----|--------|--------|------|
| `tags` | 04-tag-system | **只写** `category_key='model_tag'` + `scope='user'` | 不修改其他 category 行 |
| `tag_categories` | 04-tag-system | **只读** + 启动时 `INSERT OR IGNORE` key='model_tag' | 幂等注册 |
| `asset_tags` | 04-tag-system | **不碰** | 仅用于 asset 维度 |
| `model_tags` | 09 | **读写** | 09 自主管理 |

### 7.2 启动检查协议

```rust
/// 09 模块启动时检查 04-tag-system 兼容性
async fn ensure_04_compatibility(pool: &SqlitePool) -> Result<(), AppError> {
    let tables = sqlx::query_scalar::<_, String>(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('tags','tag_categories','asset_tags')"
    )
    .fetch_all(pool)
    .await?;

    let found: HashSet<_> = tables.into_iter().collect();
    let required: HashSet<_> = ["tags", "tag_categories", "asset_tags"]
        .iter().map(|s| s.to_string()).collect();

    if found != required {
        let missing: Vec<_> = required.difference(&found).collect();
        return Err(AppError::critical(
            901001,
            format!("请先升级 04-tag-system 至 v3.0+，缺失表: {}", missing.iter().join(", "))
        ));
    }
    Ok(())
}

/// 幂等注册 model_tag 维度
async fn ensure_model_tag_category(pool: &SqlitePool) -> Result<(), AppError> {
    sqlx::query(
        "INSERT OR IGNORE INTO tag_categories (key, name, scope, sort_order)
         VALUES ('model_tag', '模型标签', 'system', 100)"
    )
    .execute(pool)
    .await?;
    Ok(())
}
```

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 8 张表 DDL + 8 个 Rust struct + 3 状态机 + 6 枚举注册表 + 10 不变式 + 04 共享契约 |
