---
layer: fact
---

# Domain Models — 00-01-foundation 模块（12 张核心表 Schema）

> **权威源**: `src-tauri/src/db/migrations/00[1-9]_*.sql` + `01[0-2]_*.sql`（共 12 张表）
> **格式**: ADDED（Review） | 变更走 ADDITIVE 流程
> **项目级契约引用**: 参见 `../../contracts/domain-models.md`（跨 change 共享 DTO 定义）
> **追溯**: spec.md REQ-08 (ADDED) | INV-13

---

## §0 通用约定

- **DDL 来源**: sqlx::migrate!() 编译时 embed，部署无外部 SQL 文件
- **WAL 模式**: `PRAGMA journal_mode = WAL`（读写并发不互斥）
- **外键约束**: `PRAGMA foreign_keys = ON`（级联删除生效）
- **时间格式**: SQLite `datetime('now')` 返回 UTC ISO 8601，前端需序列化转换
- **ID 策略**:
  - 自增 INTEGER: assets / aigc_meta / tags / asset_tags（业务实体）
  - TEXT PRIMARY KEY: ai_service_configs / ai_service_keys / aigc_tasks / pool_configs / plugin_registry / storage_mounts / system_settings（UUID 或语义化 ID）
- **索引策略**: 高频查询字段建索引（file_hash / file_type / status / pool_key / category_key）

---

## §1 assets — 媒体资产主表

```sql
CREATE TABLE assets (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    file_path       TEXT NOT NULL,
    parent_path     TEXT,
    file_name       TEXT NOT NULL,
    file_size       INTEGER,
    file_hash       TEXT,
    mime_type       TEXT,
    file_type       TEXT NOT NULL CHECK (file_type IN ('image','video','audio','3d_model','text')),
    file_ext        TEXT,
    created_time    TEXT,
    modified_time   TEXT,
    last_scanned    TEXT,
    thumbnail_path  TEXT,
    is_favorite     INTEGER NOT NULL DEFAULT 0,
    technical_meta  TEXT,
    mount_id        TEXT REFERENCES storage_mounts(id) ON DELETE SET NULL,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_assets_file_hash ON assets(file_hash);
CREATE INDEX idx_assets_file_type ON assets(file_type);
CREATE INDEX idx_assets_mount_id ON assets(mount_id);
```

| Field | Type | Nullable | Notes |
|-------|------|:---:|-------|
| `id` | INTEGER PK | NO | 自增主键 |
| `file_path` | TEXT | NO | 绝对路径，唯一业务键 |
| `file_type` | TEXT | NO | 枚举 image/video/audio/3d_model/text（CHECK 约束） |
| `is_favorite` | INTEGER (0/1) | NO | 默认 0 |
| `mount_id` | TEXT FK | YES | 引用 storage_mounts.id，删除 mount 时设为 NULL |
| `technical_meta` | TEXT | YES | JSON 字符串（EXIF/颜色直方图等） |
| `created_at` / `updated_at` | TEXT ISO 8601 | NO | 自动维护 |

**外键关系**:
- `mount_id` → `storage_mounts.id` (ON DELETE SET NULL)

---

## §2 aigc_meta — AIGC 元数据

```sql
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
```

| Field | Type | Notes |
|-------|------|-------|
| `asset_id` | INTEGER FK UNIQUE | 1:1 关系，每个 asset 仅一条 aigc_meta |
| `prompt` / `negative_prompt` | TEXT | Stable Diffusion 等模型的提示词 |
| `workflow_json` | TEXT | ComfyUI 工作流原始 JSON |

**外键关系**:
- `asset_id` → `assets.id` (ON DELETE CASCADE)

---

## §3 ai_service_configs — AI 服务配置

```sql
CREATE TABLE ai_service_configs (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    endpoint        TEXT NOT NULL,
    enabled         INTEGER NOT NULL DEFAULT 1,
    priority        INTEGER NOT NULL DEFAULT 0,
    models          TEXT NOT NULL DEFAULT '[]',  -- JSON 数组
    timeout_ms      INTEGER NOT NULL DEFAULT 30000,
    max_retries     INTEGER NOT NULL DEFAULT 3,
    proxy_type      TEXT,
    proxy_host      TEXT,
    proxy_port      INTEGER,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_ai_svc_enabled ON ai_service_configs(enabled);
```

| Field | Type | Notes |
|-------|------|-------|
| `id` | TEXT PK | 语义化 ID（如 "openai-gpt4"），非自增 |
| `models` | TEXT | JSON 数组，存储该服务支持的模型列表 |
| `timeout_ms` | INTEGER | 默认 30000ms |
| `enabled` | INTEGER (0/1) | 软删除标志 |

---

## §4 ai_service_keys — AI 服务密钥

```sql
CREATE TABLE ai_service_keys (
    id                TEXT PRIMARY KEY,
    service_id        TEXT NOT NULL REFERENCES ai_service_configs(id) ON DELETE CASCADE,
    key_encrypted     TEXT NOT NULL,  -- 加密存储
    key_prefix        TEXT NOT NULL,  -- 用于显示的 key 前 8 位
    enabled           INTEGER NOT NULL DEFAULT 1,
    rotation_index    INTEGER NOT NULL DEFAULT 0,
    last_validated_at TEXT,
    last_error        TEXT,
    created_at        TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_ai_keys_service ON ai_service_keys(service_id);
```

| Field | Type | Notes |
|-------|------|-------|
| `key_encrypted` | TEXT | **密文存储**，不暴露明文（参见 encryption 章节） |
| `key_prefix` | TEXT | 明文前缀（如 "sk-abc12..."），用于 UI 展示 |
| `rotation_index` | INTEGER | 多 key 轮询索引 |

**外键关系**:
- `service_id` → `ai_service_configs.id` (ON DELETE CASCADE)

---

## §5 tag_categories — 标签分类（维度）

```sql
CREATE TABLE tag_categories (
    key         TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    parent_key  TEXT,
    sort_order  INTEGER DEFAULT 0,
    icon        TEXT,
    scope       TEXT NOT NULL DEFAULT 'system' CHECK (scope IN ('system','app','user')),
    app_id      TEXT REFERENCES plugin_registry(id) ON DELETE CASCADE,
    description TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_tag_categories_parent ON tag_categories(parent_key);
```

| Field | Type | Notes |
|-------|------|-------|
| `key` | TEXT PK | 语义化 key（如 "model_type", "style"） |
| `scope` | TEXT | system(系统预置) / app(插件预置) / user(用户自定义) |
| `app_id` | TEXT FK | scope='app' 时指向 plugin_registry.id，删除插件时级联清理 |
| `parent_key` | TEXT | 支持二级分类（无 FK，自引用约束在业务层） |

**外键关系**:
- `app_id` → `plugin_registry.id` (ON DELETE CASCADE, 仅 scope='app' 时使用)

---

## §6 tags — 标签值

```sql
CREATE TABLE tags (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    category_key    TEXT NOT NULL REFERENCES tag_categories(key) ON DELETE CASCADE,
    name            TEXT NOT NULL,
    parent_tag_id   INTEGER,
    scope           TEXT NOT NULL DEFAULT 'system' CHECK (scope IN ('system','app','user')),
    color           TEXT,
    description     TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(category_key, name, scope)
);

CREATE INDEX idx_tags_category ON tags(category_key);
```

| Field | Type | Notes |
|-------|------|-------|
| `category_key` | TEXT FK | 引用 tag_categories.key |
| `name` | TEXT | 标签名（如 "SDXL", "Flux"） |
| `parent_tag_id` | INTEGER | 自引用，支持标签层级（无 FK） |
| `color` | TEXT | UI 渲染色（hex） |
| `UNIQUE(category_key, name, scope)` | — | 三元组去重（同一维度同作用域内 name 唯一） |

**外键关系**:
- `category_key` → `tag_categories.key` (ON DELETE CASCADE)

---

## §7 asset_tags — 资产-标签多对多关联

```sql
CREATE TABLE asset_tags (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id    INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    tag_id      INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    source      TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('auto','manual','ai')),
    weight      REAL DEFAULT 1.0,
    added_at    TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(asset_id, tag_id)
);
```

| Field | Type | Notes |
|-------|------|-------|
| `source` | TEXT | auto(自动扫描) / manual(用户手动) / ai(AI 识别) |
| `weight` | REAL | 标签权重（0-1，AI 标签可 < 1） |
| `UNIQUE(asset_id, tag_id)` | — | 防重复打标 |

**外键关系**:
- `asset_id` → `assets.id` (ON DELETE CASCADE)
- `tag_id` → `tags.id` (ON DELETE CASCADE)

---

## §8 aigc_tasks — AIGC 任务队列

```sql
CREATE TABLE aigc_tasks (
    id              TEXT PRIMARY KEY,  -- UUID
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
```

| Field | Type | Notes |
|-------|------|-------|
| `id` | TEXT PK | UUID v4 格式 |
| `capability` | TEXT | 7 种能力枚举（含 ComfyUI workflow） |
| `status` | TEXT | 5 态（pending/processing/completed/failed/cancelled） |
| `pool_key` | TEXT | 任务池标识（default / priority / batch） |
| `priority` | INTEGER | 任务优先级（同 status 下按 priority desc + created_at asc 排序） |
| `progress` | REAL | 0-1 进度条 |

**外键关系**:
- `service_id` → `ai_service_configs.id` (ON DELETE SET NULL)

**复合索引**: `idx_tasks_priority(status, priority, created_at)` — 队列扫描热路径

---

## §9 pool_configs — 任务池配置

```sql
CREATE TABLE pool_configs (
    id              TEXT PRIMARY KEY,
    pool_key        TEXT NOT NULL UNIQUE,
    display_name    TEXT,
    max_concurrent  INTEGER NOT NULL DEFAULT 1,
    priority        INTEGER NOT NULL DEFAULT 0,
    enabled         INTEGER NOT NULL DEFAULT 1
);
```

| Field | Type | Notes |
|-------|------|-------|
| `pool_key` | TEXT UNIQUE | 任务池标识（如 "default", "priority", "batch"） |
| `max_concurrent` | INTEGER | 该池最大并发数 |
| `enabled` | INTEGER (0/1) | 池启用标志 |

---

## §10 plugin_registry — 插件注册表

```sql
CREATE TABLE plugin_registry (
    id              TEXT PRIMARY KEY,  -- kebab-case
    name            TEXT NOT NULL,
    version         TEXT NOT NULL,
    enabled         INTEGER NOT NULL DEFAULT 0,
    manifest_json   TEXT NOT NULL,  -- 原始 manifest JSON
    data_dir        TEXT,
    installed_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
```

| Field | Type | Notes |
|-------|------|-------|
| `id` | TEXT PK | kebab-case 格式（如 "comfyui-integration"） |
| `manifest_json` | TEXT | 原始 manifest JSON 字符串（不解析，运行时再读） |
| `data_dir` | TEXT | 插件数据目录路径 |
| `enabled` | INTEGER (0/1) | 默认 0（未启用） |

> **被引用方**: `tag_categories.app_id` 和 `ai_service_configs.id` 引用本表 id

---

## §11 storage_mounts — 存储挂载

```sql
CREATE TABLE storage_mounts (
    id                  TEXT PRIMARY KEY,
    name                TEXT NOT NULL,
    mount_type          TEXT NOT NULL CHECK (mount_type IN ('local','sftp','s3','webdav')),
    connection_string   TEXT,
    credentials_encrypted TEXT,  -- 密文
    base_path           TEXT NOT NULL,
    enabled             INTEGER NOT NULL DEFAULT 1,
    scan_interval       INTEGER NOT NULL DEFAULT 0,  -- 秒；0=不自动扫描
    last_scanned_at     TEXT
);
```

| Field | Type | Notes |
|-------|------|-------|
| `mount_type` | TEXT | 4 种协议：local / sftp / s3 / webdav |
| `connection_string` | TEXT | SFTP/S3/WebDAV 的连接串（不含凭证） |
| `credentials_encrypted` | TEXT | **密文存储**（用户名/密码/API key 等） |
| `scan_interval` | INTEGER | 自动扫描间隔（秒），0=禁用 |

> **被引用方**: `assets.mount_id` 引用本表 id

---

## §12 system_settings — 系统 KV 设置

```sql
CREATE TABLE system_settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
```

| Field | Type | Notes |
|-------|------|-------|
| `key` | TEXT PK | 设置项标识（如 "ui.theme", "scanner.batch_size"） |
| `value` | TEXT | 设置值（字符串，调用方按需反序列化） |
| `updated_at` | TEXT | 自动维护（任何 update 操作自动更新） |

**使用模式**: key/value 都为 TEXT，复杂结构需调用方按 JSON 解析。

---

## § 实体关系图（ERD）

```
storage_mounts ─┐
                │ 1:N (ON DELETE SET NULL)
                ↓
              assets ──┬─── 1:1 (ON DELETE CASCADE) ─── aigc_meta
                │ 1:N (ON DELETE CASCADE)
                ↓
            asset_tags ──── N:1 (ON DELETE CASCADE) ──→ tags
                                                          │
                                                          │ N:1 (ON DELETE CASCADE)
                                                          ↓
                                                    tag_categories
                                                          │ N:1 (ON DELETE CASCADE)
                                                          ↓
                                                    plugin_registry

ai_service_configs ──── 1:N (ON DELETE CASCADE) ──→ ai_service_keys
                  └── 1:N (ON DELETE SET NULL) ────→ aigc_tasks

pool_configs  ←── 逻辑关联（无 FK）──  aigc_tasks.pool_key
```

## § 关键约束清单

| 约束 | 表 | 字段 | 行为 |
|------|----|------|------|
| ON DELETE CASCADE | aigc_meta | asset_id | 删除资产时同时删除 AIGC 元数据 |
| ON DELETE CASCADE | ai_service_keys | service_id | 删除服务时同时删除密钥 |
| ON DELETE CASCADE | tag_categories | app_id | 删除插件时同时删除其预置标签维度 |
| ON DELETE CASCADE | tags | category_key | 删除维度时同时删除该维度下所有标签 |
| ON DELETE CASCADE | asset_tags | asset_id / tag_id | 资产或标签删除时自动解绑 |
| ON DELETE SET NULL | assets | mount_id | 删除挂载点时保留资产但 mount_id 设为 NULL |
| ON DELETE SET NULL | aigc_tasks | service_id | 删除服务时保留任务但 service_id 设为 NULL |
| UNIQUE (三元组) | tags | (category_key, name, scope) | 防止同维度同作用域下标签重名 |
| UNIQUE (二元组) | asset_tags | (asset_id, tag_id) | 防止重复打标 |
| UNIQUE | pool_configs | pool_key | 池标识全局唯一 |
| CHECK (枚举) | 多个 | file_type / capability / status / scope / mount_type | 字段值域约束 |

## § DTO 镜像（前端 TypeScript）

> 跨 change 共享的 DTO 定义参见 `../../contracts/domain-models.md`。
> 本节仅列出 00-01-foundation 模块直接消费的 DTO（来自 health/plugins API 响应）。

```typescript
// === Plugin API DTO ===
interface PluginInfo {
  id: string;              // kebab-case
  name: string;
  version: string;
  enabled: boolean;
  status: 'enabled' | 'disabled' | 'incompatible' | 'error';
  description?: string;
  permissions: string[];
  tag_dimensions: Array<{
    key: string;
    name: string;
    preset_values: string[];
  }>;
  ui_contributions?: {
    sidebar_menu?: { label: string; order: number };
  } | null;
  installed_at: string;    // ISO 8601
  updated_at: string;      // ISO 8601
}

interface PluginDetail extends PluginInfo {
  manifest_json: Record<string, unknown>;
  data_dir: string;
}

interface RescanResult {
  scanned: number;
  new: number;
  updated: number;
  unchanged: number;
  failed: number;
}

// === Health API DTO ===
interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  version: string;
  db_connected: boolean;
  uptime_seconds: number | null;
}
```

---

> **变更追溯**: 本文件由 definer + contract-writer 联合 agent 在 2026-07-26 规划补全时创建，作为 REQ-08 (ADDED) 的权威契约。变更走 ADDITIVE 流程，新增表或破坏性字段变更需走 review。
