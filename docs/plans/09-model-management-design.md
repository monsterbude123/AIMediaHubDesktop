# 模块 9: 本地 AI 模型资产中心（设计）

> **版本**: v2.0.0-design
> **日期**: 2026-07-06
> **性质**: 权威设计稿（基于 mymodelscope-platform-prd 重新制定）
> **依赖**: 资产管理（01）、任务队列（03）、插件系统（00）
> **被依赖**: ComfyUI 集成（07，推理面板模型选择器消费本模块）、modelscope-assistant skill（共享 DB 契约消费方）
> **实施状态**: 设计稿完成，待 fullstack pipeline 启动
> **替代关系**: 替代 v1.0.0-design 中关于 F-17 AI 服务模型注册表、`.civitai.json` 派生文件、`base_model` 单列体系等全部内容

---

## 1. 职责边界

模块 9 是本地 AI 大模型文件（Checkpoint / LoRA / VAE / TTS / ASR / LLM / Embedding / Upscaler / ControlNet / IPAdapter 等）的统一管理中心。它提供本地索引、跨平台元数据归一、冷热仓库分离、依赖关系图、智能推荐等能力，并与 modelscope-assistant skill 共享同一份 SQLite 数据层。

**做什么**:

- 扫描用户指定的本地模型仓库路径，提取 BLAKE3 哈希、文件大小、扩展名、所属类型与家族
- 维护 7 张核心表：`models` / `capabilities` / `quality_scores` / `recommendations` / `dependencies` / `model_tags` / `scan_history`
- 通过 BLAKE3 哈希匹配 Civitai / HuggingFace / ModelScope 跨平台元数据（弱化，Phase 3 增量接入）
- 通过 03-task-queue 提交 `Capability::ModelDownload` 类型的 AIGC 任务，完成下载、断点续传、进度推送
- 检测磁盘占用、重复文件（按 BLAKE3 碰撞分组）、孤立记录、目录结构错放
- 提供冷热库分离：`hot`（主仓库）/ `cold`（冷库归档）/ `external`（仅索引不管）
- 提供依赖图（LoRA → base、variant_of 等）的建模与查询
- 提供基于 `capabilities` + `quality_scores` + `recommendations` 的智能推荐查询
- 消费 skill 维护的 `known-models.yaml` 种子数据，作为推荐系统的权威源
- 与 modelscope-assistant skill 共享同一个 SQLite 文件

**不做什么**:

- 不做模型推理执行（委托给 06-aigc-capabilities / 07-comfyui-integration）
- 不做模型训练 / 微调（Phase 5+ 再说）
- 不实现 HTTP Range 下载引擎（委托给 03-task-queue 的 `ModelDownload` capability 任务，Worker 内用 `reqwest` 流式下载）
- 不做 Civitai / HuggingFace 在线搜索主流程（Phase 1 仅支持 `by-hash` 元数据匹配；`/civitai/search` 弱化为 Phase 3）
- 不做付费模型市场 / 云端模型交易
- 不持有 AI Provider 的 API Key，不消费 02-ai-services 的任何端点
- 不写 `.civitai.json` / `.cm-info.json` 派生文件（与 v1 设计断绝；元数据完全落 DB）
- 不维护 `known-models.yaml`（该文件由 skill 维护，09 模块只读消费）

---

## 2. 设计哲学

模块 9 的设计遵循 6 条核心原则：

### 2.1 本地为王（Local-First）

所有 UI 操作和决策以本地 SQLite 为唯一真相源。在线元数据匹配（Civitai / HuggingFace / ModelScope）仅作为"补全"动作，不参与核心查询路径。

**为什么**: 创作者工作流对"离线可用"有强诉求；网络断线 / 在线服务降级不应阻塞查看、筛选、删除、归档等基础操作。

**实施含义**: 即使 BLAKE3 在线匹配失败，本地 `models` 表的记录仍能正常 CRUD、筛选、推荐。

### 2.2 元数据驱动（Metadata-Driven）

7 张表共同建模一个 AI 模型的完整生命周期：

| 维度 | 表达表 | 典型字段 |
|------|--------|----------|
| **身份** | `models` | name / file_path / blake3_hash / model_type / model_family / framework |
| **能力** | `capabilities` | capability / confidence |
| **质量** | `quality_scores` | dimension / score（多维：overall / image_quality / prompt_following / speed / community_recognition / language_support / voice_naturalness） |
| **推荐** | `recommendations` | task / description / priority |
| **依赖** | `dependencies` | relation_type（requires / compatible_with / variant_of） |
| **标签** | `model_tags` | tag（自由标签，无维度） |
| **运营** | `scan_history` | scanned_at / models_found / models_added / models_removed / trigger_source |

**为什么**: 一个模型不仅是一个文件，更是一组能力、质量评价、依赖关系、推荐场景的集合。仅用 1 张 `model_info` 表 + JSON 字段会丧失结构化查询能力（如"推荐所有 `tts` 能力且 `voice_naturalness >= 4.5` 的热库模型"）。

### 2.3 三源融合（Tri-Source Fusion）

09 模块的数据来源分三路：

```
   ┌────────────────────────────────────┐
   │  1. 本地 DB（主）                  │  ← 09 模块权威写入
   │     扫描入库 + 用户编辑 + 依赖图    │
   └──────────────┬─────────────────────┘
                  │ 消费（只读）
   ┌──────────────┴─────────────────────┐
   │  2. known-models.yaml 种子          │  ← skill 维护
   │     精品模型推荐 + 质量评分参考      │
   └──────────────┬─────────────────────┘
                  │ 消费（只读）
   ┌──────────────┴─────────────────────┐
   │  3. 在线元数据匹配（弱化）           │  ← Phase 3 接入
   │     Civitai / HF / ModelScope      │     by-hash 单点匹配
   └────────────────────────────────────┘
```

**为什么**: 本地 DB 是"用户实际拥有的"，known-models 是"社区共识的精品"，在线匹配是"补全 ID/描述"。三者职责不重叠。09 模块只写本地 DB；known-models 由 skill 维护；在线匹配走任务队列异步执行。

### 2.4 冷热分层（Cold/Hot Stratification）

`models.storage` 字段三态：

| 值 | 含义 | UI 表现 | 物理位置 |
|----|------|---------|----------|
| `hot` | 主仓库热库 | 正常展示 | `model_repo.hot_path`（用户配置） |
| `cold` | 冷库归档 | 灰显 + 「恢复」按钮 | `model_repo.cold_path`（用户配置） |
| `external` | 外部只索引 | 标"外部"标签 | 用户自由位置（不移动） |

**为什么**: 大模型动辄 GB-TB 级；活跃使用的只是少数。冷库归档让用户保留"可能复用"的能力同时释放主仓库空间，且归档 → 恢复是单向移动，可逆。

**与 `is_archived` 的关系**: `is_archived` 是布尔软标记（不删除记录），`storage` 是物理位置标识。两者可独立：理论上 `is_archived=1` 但 `storage='hot'` 表示"用户标记为归档但还在热库"。

### 2.5 依赖图（Dependency Graph）

`dependencies` 表显式建模模型之间的关系：

| `relation_type` | 含义 | 典型场景 | `is_required` |
|-----------------|------|----------|---------------|
| `requires` | 硬依赖 | LoRA 需要 base Checkpoint | 1（必须） |
| `compatible_with` | 软兼容 | LoRA 兼容某 SDXL 家族 | 0（推荐） |
| `variant_of` | 变体 | fp16 版本 vs fp32 版本 | 1（语义） |

**为什么**: 创作者最常踩的坑是"装好 LoRA 跑不出图，因为缺 VAE"或"下了 fp16 版本但 ComfyUI 跑不动"。依赖图让"这个 LoRA 还需要什么"成为可查询的结构化信息，而不是 README 散文。

**实施含义**: 详情页展示「需要的依赖」+「兼容的搭配」+「未安装的依赖（建议下载）」三段；推荐查询可按"已安装 base"反推"可用 LoRA"。

### 2.6 共享契约（Shared Contract）

7 张表是 09 模块（Rust + SQLx 写入）与 modelscope-assistant skill（Python + sqlite3 写入）之间的**共享 schema**：

- 09 模块是 schema 的**权威定义方**：表结构、字段名、枚举值、索引、CHECK 约束由 09 设计稿说了算
- skill 必须按此 schema 实现 CLI（`mymodelscope.py scan / query / dedup / archive / ...`）
- 写入并发：SQLite WAL 模式（两个写入端必须启用）
- schema_version 表追踪 schema 升级，向后兼容（新增字段允许，旧字段不删）

**为什么**: skill 和平台是两个独立进程，但都消费同一份数据。如果 schema 不统一，会出现"skill 写入后平台读不到"或"字段名拼写不一致"等隐性 bug。09 模块定义 schema，skill 对齐是契约而非建议。

**实施位置**: 见 §10「共享 DB 契约与一致性保障」。

---

## 3. 设计模式

| 模式 | 场景 | 实现 |
|------|------|------|
| **状态模式** | `models.lifecycle_state` 生命周期：discovered → scanned → identified → metadata_synced → favorited / soft_deleted | 显式字段 `lifecycle_state` + 状态转换表（见 §5） |
| **生产者-消费者** | 在线元数据匹配：UI 提交 by-hash 查询 → 队列 → HTTP 客户端消费 | 复用 03-task-queue 的 `ModelDownload` capability 风格的异步处理 |
| **观察者模式** | 模型索引变更通知 | broadcast channel → SSE `model:index_changed` / `model:metadata_updated` |
| **命令模式** | 模型文件操作：move / rename / delete / archive | 显式命令结构体 `ModelAction`，落库 + 派生动作（如果需要） + 事件 |
| **策略模式** | 多源元数据匹配（Civitai / HF / ModelScope） | `MetadataMatcher` trait + 各源实现，由 BLAKE3 分发到具体实现 |
| **注册表模式** | 模型元数据提取器（按文件扩展名注册） | `MetadataExtractorRegistry`：`.safetensors` → `SafetensorsHeaderExtractor`、`.ckpt` → `CkptExtractor`、`.gguf` → `GgufExtractor` |
| **门面模式** | 模块 9 对外 API 统一入口 | `ModelService` 聚合 ScanService / MetadataService / RecommendationService / DependencyService / ArchiveService |
| **值对象** | `Blake3Hash` 包装类型，编译期防止误用字符串当哈希 | newtype 模式 + Display 实现小写十六进制 |
| **共享模式** | 09 模块与 skill 共享同一份 SQLite 文件 | WAL 模式 + schema_version 表 + 写入互斥（应用层 advisory lock） |
| **备忘录模式** | `scan_history` 记录每次扫描的快照 | 启动恢复时可对比上次扫描的 models_found 决定是否全量重建 |
| **策略模式** | 冷热库存储策略 | `StorageBackend` trait + `LocalHotBackend` / `LocalColdBackend` / `ExternalReadonlyBackend` |

---

## 4. 数据模型

> **Database Schema**: 完整 DDL（含 FK 约束、索引、CHECK）将追加到 [schema.sql](../contracts/schema.sql)。本节只展示设计意图与字段含义。
> **与现有 11 张表的关系**: 现有 11 张表（assets / aigc_meta / ai_service_configs / ai_service_keys / tag_categories / tags / asset_tags / aigc_tasks / pool_configs / plugin_registry / storage_mounts / system_settings）已覆盖资产管理、AI 服务、任务队列、标签系统、插件系统、存储挂载、系统设置。本模块 7 张表聚焦"本地 AI 模型文件"，**不与现有表产生语义重叠**。
> **标签表合并声明**: 09 模块不复用 `model_tags` 命名例外的旧方案；本版本（v1.2.0-rev2）改为复用 04-tag-system 已有 `tags` 主表（限定 `category_key='model_tag'`）+ 新建 `model_tags` 关联表（与 04 的 `asset_tags` 平级）。详见 §4.6。

### 4.1 models — 本地模型主表

```sql
CREATE TABLE models (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    name                TEXT NOT NULL,                       -- 用户可读名，可别名（如 "SDXL-1.0-base"）
    file_path           TEXT NOT NULL UNIQUE,                -- 绝对路径，唯一约束
    file_size           INTEGER,
    sha256_hash         TEXT,                                -- SHA256 hash（小写十六进制，64 字符）；互斥双列的兼容侧
    blake3_hash         TEXT,                                -- BLAKE3 hash（小写十六进制，64 字符）；互斥双列的首选侧
    hash_algorithm      TEXT NOT NULL DEFAULT 'blake3'       -- 冗余存储：'blake3' | 'sha256'，记录实际计算的算法（CHECK 约束见下）
                       CHECK (hash_algorithm IN ('blake3','sha256')),
    hash_computed_at    TEXT,                                -- 最近一次 hash 计算时间（datetime('now') 字符串）
    model_type          TEXT,                                -- checkpoint/lora/vae/text_encoder/llm/embedding/tts/asr/upscaler/controlnet/ip_adapter/other
    model_family        TEXT,                                -- sdxl/sd1.5/sd3/flux.1/pony/wan/qwen/deepseek/cosyvoice/...
    framework           TEXT,                                -- diffusers/comfyui/ollama/lm_studio/llama.cpp/vllm
    source              TEXT,                                -- local_scan / known_models / manual / huggingface / civitai / modelscope
    storage             TEXT NOT NULL DEFAULT 'hot',         -- hot / cold / external
    is_archived         INTEGER NOT NULL DEFAULT 0,          -- 用户软标记归档
    civitai_model_id    TEXT,                                -- 跨平台标识
    civitai_version_id  TEXT,
    huggingface_repo_id TEXT,                                -- 跨平台标识
    modelscope_model_id TEXT,                                -- 跨平台标识
    rating              REAL,                                -- 综合质量评分 1-5
    description         TEXT,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
    last_scanned_at     TEXT                                 -- 最近一次本地扫描时间
);

CREATE INDEX idx_models_type     ON models(model_type);
CREATE INDEX idx_models_family   ON models(model_family);
CREATE INDEX idx_models_blake3   ON models(blake3_hash);
CREATE INDEX idx_models_storage  ON models(storage);
CREATE INDEX idx_models_archived ON models(is_archived);
CREATE INDEX idx_models_source   ON models(source);

-- 表级 CHECK 约束：blake3_hash 与 sha256_hash 必须互斥（任何时刻只有一种 hash 是权威的）
-- hash_algorithm 字段进一步指明当前生效的算法
-- 见 §6.1 扫描流程：验证时优先 BLAKE3，失败时降级 SHA256
ALTER TABLE models ADD CONSTRAINT chk_models_hash_mutex
    CHECK ((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL));
```

**为什么 `model_type` 用 TEXT 而非 enum**: SQLite 无原生 enum，扩展新类型（如 Phase 4 引入 `clip`、`t2i_adapter`）只需应用层加 enum variant + CHECK 约束迁移。`model_family` 同理。

**为什么 `source` 字段重要**: 区分"本地扫描发现" vs "known-models 种子" vs "在线元数据匹配" vs "用户手动录入"——这影响推荐权重（known-models 种子评分是社区共识，本地扫描评分是用户主观）。

**为什么 BLAKE3 和 SHA256 互斥双列**:

- BLAKE3 性能优（流式 ~1 GB/s，单核），是 Civitai by-hash / HF / ModelScope 跨平台匹配的首选；写入 `blake3_hash` + `hash_algorithm='blake3'`
- SHA256 作为降级兼容：当 BLAKE3 计算失败（文件被独占锁 / IO 错误 / 权限不足 / 30s 超时），降级用 SHA256 写入 `sha256_hash` + `hash_algorithm='sha256'`
- 互斥约束 `CHECK ((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))` 保证任何时刻只有一种 hash 是权威的，避免"双 hash 同时存在"导致后续 by-hash 匹配时不知用哪个
- `hash_algorithm` 字段冗余存储是为了 SQL 过滤效率（避免每次查 `IS NOT NULL` 推断算法；推荐/重复检测 SQL 可直接 `WHERE hash_algorithm='blake3'` 走索引）
- `hash_computed_at` 记录最近一次计算时间，便于扫描任务检测"文件 mtime 变化后是否需要重算 hash"
- 跨平台元数据匹配流程：先按 `blake3_hash` 查 → 命中返回；未命中再按 `sha256_hash` 查 → 命中返回；两边都查不到则走"按 name/family 模糊匹配 + 人工确认"

**为什么 `rating` 与 `quality_scores` 同时存在**: `rating` 是综合评分（用于排序、UI 展示），`quality_scores` 是多维评分（用于推荐查询）。两者互补，不冗余。

**为什么 `civitai_model_id` / `huggingface_repo_id` / `modelscope_model_id` 分列**: 跨平台归一的关键。扫描后批量查 by-hash，命中后写回对应字段。后续可基于此做"同一模型多平台对照"。

### 4.2 capabilities — 能力标签 1:N

```sql
CREATE TABLE capabilities (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id    INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    capability  TEXT NOT NULL,                               -- text_to_image / image_to_image / tts / asr / chat / embedding / inpainting / ...
    confidence  REAL NOT NULL DEFAULT 1.0                    -- 0-1
);

CREATE INDEX idx_cap_model      ON capabilities(model_id);
CREATE INDEX idx_cap_capability ON capabilities(capability);
```

**为什么独立表而非 `models` JSON 字段**: 智能推荐需要"按 capability 反查 model"的 JOIN 性能，JSON 字段无法索引。`ON DELETE CASCADE` 保证 model 删除时自动清理。

**典型 capability 值**（与 mymodelscope-prd §5 对齐）:

| 类别 | capability 值 |
|------|---------------|
| 图像生成 | `text_to_image` / `image_to_image` / `inpainting` / `outpainting` / `image_editing` |
| 视频生成 | `text_to_video` / `image_to_video` |
| 语音 | `tts` / `asr` / `voice_cloning` |
| 文本 | `chat` / `code_generation` / `embedding` |
| 通用 | `upscaling` / `controlnet_pose` / `ip_adapter_style` |

### 4.3 quality_scores — 多维评分 1:N

```sql
CREATE TABLE quality_scores (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id    INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    dimension   TEXT NOT NULL,                               -- overall / image_quality / prompt_following / speed / community_recognition / language_support / voice_naturalness
    score       REAL NOT NULL,                               -- 1-5
    source      TEXT NOT NULL DEFAULT 'manual',              -- manual / known_models / ai_evaluation
    updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(model_id, dimension, source)
);

CREATE INDEX idx_quality_model    ON quality_scores(model_id);
CREATE INDEX idx_quality_dimension ON quality_scores(dimension);
```

**为什么 7 个固定 dimension**: 与 mymodelscope-prd §5 对齐；TTS 模型侧重 `voice_naturalness`，图像模型侧重 `image_quality + prompt_following`，LLM 侧重 `language_support`。固定枚举确保推荐查询有可比性。

**为什么加 `source` 字段**: 区分"用户主观评分" vs "known-models 种子评分" vs "AI 自动评估"。推荐查询时可按 source 加权（如 known_models 评分权重 1.0，AI 评估权重 0.5）。

### 4.4 recommendations — 推荐用途 1:N

```sql
CREATE TABLE recommendations (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id    INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    task        TEXT NOT NULL,                               -- 推荐用于的任务场景（自由文本，如 "写实人像"、"代码生成"）
    description TEXT,                                       -- 推荐说明（Markdown）
    priority    INTEGER NOT NULL DEFAULT 0                   -- 推荐优先级（数字越大越靠前）
);

CREATE INDEX idx_recommend_model ON recommendations(model_id);
CREATE INDEX idx_recommend_task  ON recommendations(task);
```

**为什么独立表**: 一个模型可推荐用于多个场景（如"SDXL-1.0"既可"通用写实"也可"作为 base 配 LoRA"）。`priority` 字段控制排序。

**与 `capabilities` 的区别**: `capabilities` 是"这个模型能做什么"（事实陈述），`recommendations` 是"这个模型适合做什么"（推荐意见）。一个 LLM 的 capability 是 `chat`，但 recommendation 可以是"代码生成 / 翻译 / 总结"。

### 4.5 dependencies — 依赖图

```sql
CREATE TABLE dependencies (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id        INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    depends_on_id   INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    relation_type   TEXT NOT NULL,                           -- requires / compatible_with / variant_of
    is_required     INTEGER NOT NULL DEFAULT 1,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(model_id, depends_on_id, relation_type),
    CHECK (model_id != depends_on_id)
);

CREATE INDEX idx_dep_model  ON dependencies(model_id);
CREATE INDEX idx_dep_depends ON dependencies(depends_on_id);
```

**为什么 CHECK `model_id != depends_on_id`**: 防止自循环依赖。UNIQUE 三元组确保同一关系不重复。

**典型 relation_type 场景**:

| 关系 | 例子 | `is_required` |
|------|------|:---:|
| `requires` | LoRA "perfect-pixel-v3" → base "SDXL-1.0" | 1 |
| `requires` | Checkpoint "SDXL-1.0" → VAE "sdxl_vae" | 1 |
| `compatible_with` | LoRA "detail-tweaker-xl" → base "SDXL-1.0" | 0 |
| `variant_of` | "SDXL-1.0-fp16" → "SDXL-1.0-fp32" | 1 |

### 4.6 model_tags — 自由标签关联表

> **本节重构（v1.2.0-rev2）**: 09 模块不再拥有独立的"标签主表"。原方案将 `model_tags` 作为标签主表（`UNIQUE(model_id, tag)` 字符串列），v1.2.0-rev2 起改为 **复用 04-tag-system 的 `tags` 主表 + 新建 `model_tags` 关联表**（与 04 的 `asset_tags` 平级）。

#### 4.6.1 标签主表 — 复用 04-tag-system

引用 [schema.sql L121-131](../contracts/schema.sql#L121-L131) 已有的 `tags` 表（无需新建）：

- 09 模块所有模型标签写入 `tags` 表，`category_key='model_tag'`
- 04-tag-system 启动时负责初始化 `tag_categories` 默认维度；09 模块**启动时检查并按需注册**自身需要的分类（避免手动改 04 模块）：

```sql
-- 09 模块初始化时执行（幂等）
INSERT OR IGNORE INTO tag_categories (key, name, scope, description, sort_order)
VALUES ('model_tag', '模型标签', 'system', '为本地 AI 模型打自由标签（如写实/二次元/NSFW/开源/微调型）', 100);
```

- 09 模块**不创建**独立的标签主表

**为什么合并**:

- 平台已有统一的标签分类体系（04-tag-system），模型作为一类资产应纳入同一体系
- 避免"标签散落在多表"的长期治理成本（统一一个 `tags` 表，统一一个 `*_tags` 关联表族）
- 04 模块未来可通过 `category_key` 维度统一管理所有标签（资产标签 / 模型标签 / 未来的其他实体标签）
- 用户在 04 模块 UI 上可"看到所有标签"（按 category 过滤），无需在两个地方分别维护

#### 4.6.2 model_tags 关联表

新建 `model_tags` 关联表（与 04 的 `asset_tags` 平级，仅作为 model↔tag 的 N:M 桥接）：

```sql
CREATE TABLE model_tags (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id    INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
    tag_id      INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    source      TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('auto','manual','ai','known_models')),
    weight      REAL NOT NULL DEFAULT 1.0,
    added_at    TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(model_id, tag_id)
);

CREATE INDEX idx_model_tags_model ON model_tags(model_id);
CREATE INDEX idx_model_tags_tag ON model_tags(tag_id);
```

**与 04 的 `asset_tags` 的关系**:

- 字段完全对齐（id / *_id / source / weight / added_at）
- 未来可考虑泛化为 `entity_tags` 通用关联表（通过 entity_type + entity_id），但当前 Phase 1 保持模块独立，避免过早抽象

**与 04-tag-system 的 `tags` 表关系**:

- 09 模块只 INSERT `category_key='model_tag'` 的标签；其他字段（name / scope / color / description）由用户 UI 输入
- 删除：09 模块只删除自己创建的标签（`category_key='model_tag'` 且 `scope='user'`），不动 system 标签
- 跨模块查询（如"所有带'写实'标签的实体"）由 04 模块暴露 `GET /api/v1/tags?category=model_tag&name=写实` API，09 模块消费

**典型使用**:

```sql
-- 给一个模型打"写实"标签（两步：先确保 tag 存在，再关联）
INSERT INTO tags (category_key, name, scope) VALUES ('model_tag', '写实', 'user');
INSERT INTO model_tags (model_id, tag_id, source)
SELECT 42, t.id, 'manual' FROM tags t
WHERE t.category_key = 'model_tag' AND t.name = '写实';

-- 查询所有"写实"模型
SELECT m.* FROM models m
JOIN model_tags mt ON mt.model_id = m.id
JOIN tags t ON t.id = mt.tag_id
WHERE t.category_key = 'model_tag' AND t.name = '写实';
```

### 4.7 scan_history — 扫描历史

```sql
CREATE TABLE scan_history (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    scanned_at      TEXT NOT NULL DEFAULT (datetime('now')),
    models_found    INTEGER NOT NULL DEFAULT 0,             -- 本次扫描发现的总数
    models_added    INTEGER NOT NULL DEFAULT 0,             -- 新增
    models_removed  INTEGER NOT NULL DEFAULT 0,             -- 删除（file_path 不存在）
    models_updated  INTEGER NOT NULL DEFAULT 0,             -- 更新（mtime 或 blake3 变化）
    duration_sec    REAL,
    trigger_source  TEXT NOT NULL DEFAULT 'manual'          -- manual / scheduled / watcher
);

CREATE INDEX idx_scan_time ON scan_history(scanned_at DESC);
```

**为什么需要 scan_history**: 排查"为什么我的模型列表少了一个"——DBA 可查最近 7 天的 scan_history 看 `models_removed` 趋势。

### 4.8 schema_version — schema 升级追踪

```sql
CREATE TABLE schema_version (
    version         INTEGER PRIMARY KEY,
    description     TEXT NOT NULL,
    applied_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 初始插入
INSERT INTO schema_version (version, description) VALUES (1, '09 模块 7 张表初始 schema');
```

**为什么需要**: 09 模块与 skill 共享 DB。skill 启动时检查 `schema_version` 表是否包含其支持的最低版本号；如果应用 schema 早于 skill 期望，skill 拒绝启动并提示用户先升级 09 模块。

### 4.9 与现有 11 张表的关系

| 关系类型 | 说明 |
|----------|------|
| **FK 引用** | 09 模块的 `model_tags` 表通过 `tag_id` 外键引用 `tags(id)`（04-tag-system 的主表）；与 `assets` / `aigc_meta` / `aigc_tasks` 等表无 FK 关系 |
| **查询路径可关联** | 09 模块的 `models` 可与 `assets` 通过 `file_path` 路径做软关联（非 FK），但不强约束（模型文件不入资产库） |
| **写入并发** | WAL 模式 + 写入互斥：09 模块与 skill 写 DB 时各自持 advisory lock，避免 `SQLITE_BUSY` |
| **命名零冲突** | 7 张新表名（models / capabilities / quality_scores / recommendations / dependencies / model_tags / scan_history / schema_version）均不在现有 11 张表名集合中；`model_tags` 与 04 的 `asset_tags` 平级（同为"实体-标签"关联表的命名族） |
| **共享主表** | `tags` 表由 04 模块拥有（schema 权威），09 模块以 `category_key='model_tag'` 限定范围写入 |

---

## 5. 状态机

`models.lifecycle_state` 的合法转换：

```
                ┌──────────────┐
                │  discovered  │  ← 文件系统 walkdir 发现，未计算 BLAKE3
                └──────┬───────┘
                       │ ScannerService 计算 BLAKE3 + 解析文件头
                       ▼
                ┌──────────────┐
                │   scanned    │  ← 已有 BLAKE3、type、size
                └──────┬───────┘
                       │ MetadataMatcher.by_hash(blake3) 成功（Phase 3）
                       ▼
                ┌──────────────────┐
                │   identified     │  ← 已关联 Civitai/HF/ModelScope 跨平台 ID
                └──────┬───────────┘
                       │
       ┌───────────────┼───────────────┬───────────────┐
       │               │               │               │
  用户收藏        归档到冷库        软删除         重新扫描
       │               │               │               │
       ▼               ▼               ▼               ▼
 ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────┐
 │ favorited  │  │  archived  │  │soft_deleted│  │  scanned   │
 │  (storage  │  │  (storage  │  │ (storage   │  │            │
 │  不变)     │  │  = 'cold') │  │  不变)     │  │            │
 └─────┬──────┘  └─────┬──────┘  └─────┬──────┘  └────────────┘
       │               │               │            ↑（循环）
       │               │               │
       └───────────────┴───────────────┴────→ 任意时刻可重新进入 scanned
```

合法转换:
```
discovered    → scanned
scanned       → identified, favorited, archived, soft_deleted
identified    → favorited, archived, soft_deleted
favorited     → archived, soft_deleted, identified（取消收藏）
archived      → favorited, soft_deleted, identified（恢复）
soft_deleted  → scanned（恢复，重新发现文件）
```

非法转换:
```
soft_deleted → discovered（已结束的记录不应再作为"新发现"）
discovered   → favorited（未计算 BLAKE3 不能收藏）
discovered   → archived（未识别不能归档）
```

**为什么用状态机而不是单纯标志位**:

- 防止"未计算 BLAKE3 就触发在线 by-hash 查询"这类竞态错误
- 防止"未识别模型就推荐"导致推荐质量崩坏
- scheduler 按状态批量调度（如：每晚 3 点把 `identified` 状态超过 30 天未更新的记录加入 by-hash 重新匹配队列）

**与 `storage` 字段的正交性**: `lifecycle_state` 表达"模型当前处于什么生命周期阶段"（流程语义），`storage` 表达"模型物理位置"（存储语义）。两者独立：`favorited` 状态的模型可以 `storage='hot'` 也可以 `storage='cold'`。

---

## 6. 核心流程

### 6.1 本地扫描入库（BLAKE3 计算 + SHA256 降级）

```
用户点击「扫描模型仓库」→ 选择 hot_path / cold_path
  → POST /api/v1/models/scan { paths: [...], compute_hash: bool }
  → ScannerService::scan_paths(paths)
      → Storage::list(path) → 流式 FileEntry
      → 对每个文件:
          ├─ 扩展名白名单过滤（.safetensors/.ckpt/.pt/.gguf/.bin/.pth）
          ├─ models.file_path 存在?
          │   ├─ 是 + mtime 未变 → 跳过
          │   ├─ 是 + mtime 已变 → 重新计算 hash（见下方"验证流程"）
          │   └─ 否 → 新增 INSERT INTO models
          ├─ 计算 hash：优先 BLAKE3，失败时降级 SHA256（见下方"验证流程"）
          ├─ lifecycle_state: discovered → scanned
          └─ progress_tx.send(ScanProgress { current, total, path })
  → 扫描完成 → INSERT INTO scan_history
  → 触发 orphan check：file_path 实际不存在的记录 → 标记 removed
  → publish model:index_changed
```

**验证流程（hash 计算优先级）**:

```
伪代码（Rust 风格）:

async fn compute_model_hash(file_path: &Path) -> Result<HashRecord, AppError> {
    // 1. 优先尝试 BLAKE3
    match tokio::fs::File::open(file_path).await {
        Ok(mut file) => {
            match blake3_hash_stream(&mut file).await {
                Ok(hash) => return Ok(HashRecord {
                    algorithm: "blake3",
                    blake3_hash: Some(hash),
                    sha256_hash: None,
                }),
                Err(e) if is_lock_or_io_error(&e) => {
                    tracing::warn!(
                        path = ?file_path,
                        error = %e,
                        "BLAKE3 failed (lock/IO/permission), falling back to SHA256"
                    );
                    // 继续走 SHA256 路径
                }
                Err(e) => return Err(e.into()),
            }
        }
        Err(e) if is_lock_or_permission_error(&e) => {
            tracing::warn!(
                path = ?file_path,
                error = %e,
                "File open failed (lock/permission), falling back to SHA256"
            );
            // 继续走 SHA256 路径
        }
        Err(e) => return Err(e.into()),  // 文件不存在等：直接报错，不降级
    }

    // 2. 降级 SHA256
    let sha256 = sha256_hash_stream(file_path).await?;
    Ok(HashRecord {
        algorithm: "sha256",
        blake3_hash: None,
        sha256_hash: Some(sha256),
    })
}

fn is_lock_or_permission_error(e: &io::Error) -> bool {
    matches!(e.kind(),
        io::ErrorKind::PermissionDenied |
        io::ErrorKind::FileBusy |        // Windows: ERROR_SHARING_VIOLATION
        io::ErrorKind::TimedOut |         // 30s IO 超时
        io::ErrorKind::Other              // 部分锁错误归类为 Other
    )
}
```

**失败边界定义**:

| 场景 | 降级 SHA256? | 备注 |
|------|-------------|------|
| 文件被独占锁（Windows `ERROR_SHARING_VIOLATION` / Linux `flock`） | 是 | 降级 |
| 权限不足（无读权限） | 是 | 降级 |
| IO 超时（读取超过 30s） | 是 | 降级 |
| BLAKE3 算法异常（理论上不应发生） | 是 | 降级 + 记录告警 |
| 文件不存在（`NotFound`） | 否 | 报错，不入库（孤儿记录由 §6.7 清理） |
| 文件大小为 0 | 否 | 报错（无效模型） |
| SHA256 自身也失败 | 否 | 报错，该文件跳过本次扫描 |

**写入 DB**:

```sql
INSERT INTO models (..., blake3_hash, sha256_hash, hash_algorithm, hash_computed_at)
VALUES (..., ?, ?, ?, datetime('now'));
-- 其中 blake3_hash 和 sha256_hash 只有一个有值，由 hash_algorithm 指明
-- CHECK 约束 ((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL)) 强制互斥
```

**为什么这样设计**:

- BLAKE3 性能优势是主路径（~1 GB/s），大多数正常场景下秒级完成
- 文件被 ComfyUI / 推理进程独占打开时是常见情况，强制重试会卡住扫描；降级 SHA256 保证扫描能继续
- SHA256 自身也失败才报错，此时该文件不入库（保留 file_path 记录用于后续重试，由 §6.7 orphan check 兜底）
- `hash_algorithm` 字段让后续查询（重复检测 / by-hash 匹配）能区分"高性能碰撞组"和"兼容碰撞组"

**BLAKE3 性能**: blake3 crate 单核可达 1 GB/s，10GB 模型约 10s；扫描阶段 `compute_hash=false` 时仅写 path/size/skip hash（适合快速发现）。

**与 v1 的差异**: v1 写 `.civitai.json` 派生文件，v2 完全 DB-only。所有元数据在 `models` + `capabilities` + `quality_scores` + `recommendations` 6 张表内。

### 6.2 元数据自动识别（在线 by-hash，弱化 Phase 3）

```
应用启动时（或手动触发）:
  → MetadataMatcher::identify_pending()
      → SELECT id, blake3_hash FROM models
         WHERE lifecycle_state='scanned' AND blake3_hash IS NOT NULL
         AND last_check_at < NOW() - 30d
         LIMIT 100
      → 对每条记录:
          ├─ CivitaiMatcher::by_hash(blake3)
          │   ├─ 命中 → UPDATE models SET civitai_model_id=?, civitai_version_id=?, description=?
          │   │         INSERT INTO capabilities (capability, confidence)
          │   │         UPDATE models SET lifecycle_state='identified'
          │   └─ 未命中 → 标记 last_check_at
          ├─ HuggingFaceMatcher::by_hash(blake3) → 写 huggingface_repo_id
          ├─ ModelScopeMatcher::by_hash(blake3) → 写 modelscope_model_id
          └─ 异步更新 quality_scores（如 known-models 有种子评分）
```

**为什么弱化为 Phase 3**: 三个平台的 by-hash API 稳定性、限流策略、命中率差异大，Phase 1 仅依赖本地 + known-models.yaml 即可覆盖核心需求。Phase 3 接入作为"补全 ID/描述"的增强路径。

**事务边界**: 一次 by-hash 命中后，UPDATE models + INSERT capabilities 应在同一事务内：

```rust
let mut tx = pool.begin().await?;
sqlx::query("UPDATE models SET civitai_model_id=?, lifecycle_state='identified' WHERE id=?")
    .bind(&civitai_model_id).bind(model_id).execute(&mut *tx).await?;
for cap in capabilities_to_insert {
    sqlx::query("INSERT INTO capabilities (model_id, capability, confidence) VALUES (?,?,?)")
        .bind(model_id).bind(&cap.name).bind(cap.confidence).execute(&mut *tx).await?;
}
tx.commit().await?;
```

### 6.3 依赖图查询（"装好 LoRA 缺什么"）

```
详情页打开 LoRA "perfect-pixel-v3":
  → GET /api/v1/models/:id
  → 响应包含:
      {
        "id": 42,
        "name": "perfect-pixel-v3",
        "type": "lora",
        ...
        "dependencies_required": [
          {
            "model_id": 10,
            "name": "SDXL-1.0-base",
            "installed": true,        // 已在本地
            "is_required": true
          }
        ],
        "dependencies_compatible": [
          {
            "model_id": 11,
            "name": "SDXL-1.0-fp16",
            "installed": true,
            "is_required": false
          }
        ],
        "dependencies_missing": [   // 推荐的、但本地未装
          {
            "model_id": null,        // 在线 known-models
            "name": "realistic-vision-xl",
            "known_models_ref": "known-models.yaml#realistic-vision-xl"
          }
        ]
      }
```

**查询 SQL 示例**:

```sql
-- required + installed 关系
SELECT m.id, m.name, m.storage, d.is_required
FROM dependencies d
JOIN models m ON m.id = d.depends_on_id
WHERE d.model_id = ? AND d.relation_type = 'requires';

-- 反向查询："哪些 LoRA 依赖我"
SELECT m.id, m.name, d.relation_type
FROM dependencies d
JOIN models m ON m.id = d.model_id
WHERE d.depends_on_id = ?;
```

**为什么依赖图独立于 `capabilities`**: `capabilities` 表达"模型能做什么"，`dependencies` 表达"模型依赖什么"。一个 SDXL-1.0 base 的 capability 是 `text_to_image`，但它的 dependencies 列表里通常有 `sdxl_vae`（requires）。两个维度正交。

### 6.4 智能推荐（基于 capabilities + quality_scores）

```
用户输入 "推荐写实人像" → POST /api/v1/models/recommend { task: "写实人像" }
  → RecommendationService::recommend(task)
      → 第一步: 按 capability 匹配
          SELECT m.* FROM models m
          JOIN capabilities c ON c.model_id = m.id
          WHERE c.capability IN ('text_to_image', 'image_to_image')
            AND m.storage = 'hot'          -- 限定热库
            AND m.is_archived = 0
          GROUP BY m.id
      → 第二步: 按 quality_scores 过滤
          AND m.id IN (
            SELECT model_id FROM quality_scores
            WHERE dimension='overall' AND score >= 4.0
          )
          AND m.id IN (
            SELECT model_id FROM quality_scores
            WHERE dimension='image_quality' AND score >= 4.0
          )
      → 第三步: 按 recommendations 表的任务描述做关键词匹配
          AND m.id IN (
            SELECT model_id FROM recommendations
            WHERE task LIKE '%写实%' OR task LIKE '%人像%'
          )
      → 第四步: 按 rating DESC 排序
      → 第五步: 返回 Top 10 + 附带"已安装依赖" vs "缺失依赖"信息
```

**典型推荐 SQL（"我想要 TTS + 高自然度 + 热库"）**:

```sql
SELECT m.*, GROUP_CONCAT(q.dimension || ':' || q.score) AS scores
FROM models m
JOIN capabilities c ON c.model_id = m.id
JOIN quality_scores q ON q.model_id = m.id
WHERE c.capability = 'tts'
  AND q.dimension = 'overall' AND q.score >= 4.0
  AND m.id IN (
    SELECT model_id FROM quality_scores
    WHERE dimension = 'voice_naturalness' AND score >= 4.5
  )
  AND m.storage = 'hot'
  AND m.is_archived = 0
GROUP BY m.id
ORDER BY m.rating DESC, m.name ASC
LIMIT 10;
```

**为什么推荐查询放在后端而非前端**: 跨 4 张表的 JOIN 性能敏感；前端做多维筛选会拉到全表数据，浪费带宽。SQLite 在百万行级 `quality_scores` 上做带索引的 JOIN 仍 < 50ms。

### 6.5 冷热库归档与恢复

```
用户选择 N 个模型 → 点击「归档到冷库」
  → POST /api/v1/models/archive { ids: [...] }
  → ArchiveService::archive_to_cold(ids):
      ├─ 对每个 id:
      │   ├─ SELECT file_path, file_size, storage FROM models WHERE id=?
      │   ├─ storage='cold' → 跳过
      │   ├─ 目标路径 = cold_path + relative_path
      │   ├─ tokio::fs::rename(file_path, target_path)  -- 同盘
      │   │   └─ 跨盘: tokio::fs::copy + delete (原子性用 tempfile 兜底)
      │   ├─ UPDATE models SET storage='cold', is_archived=1 WHERE id=?
      │   └─ INSERT INTO scan_history (models_updated += 1)
      └─ publish model:index_changed

用户点击「恢复」:
  → POST /api/v1/models/restore { ids: [...] }
  → ArchiveService::restore_to_hot(ids):
      ├─ 对每个 id: 同上，反向操作
      └─ UPDATE models SET storage='hot', is_archived=0
```

**为什么归档是移动而非复制**: 用户对"主仓库 vs 冷库"的语义期待是"同一个文件不同位置"，复制会导致"两份文件各占 100GB"反人类。

**为什么 `is_archived=1` 是软标记**: 用户可以手动设 `is_archived=1` 而不移动文件（"标记为归档但还在热库"——比如季节性模型）。恢复时不需移动文件，仅清标记。

### 6.6 重复检测（BLAKE3 优先 + SHA256 降级）

```
后台任务 DuplicateDetector::run()（应用启动 + 每次扫描完成后触发）:
  → 第一步：优先 BLAKE3 碰撞（覆盖 hash_algorithm='blake3' 的记录）
    SELECT blake3_hash AS hash, hash_algorithm, COUNT(*) AS cnt,
           GROUP_CONCAT(file_path, '|') AS paths,
           SUM(file_size) AS waste_bytes
    FROM models
    WHERE blake3_hash IS NOT NULL
      AND hash_algorithm = 'blake3'
      AND file_exists = 1
      AND is_archived = 0
    GROUP BY blake3_hash
    HAVING COUNT(*) > 1

  → 第二步：补充 SHA256 碰撞（覆盖 hash_algorithm='sha256' 的记录）
    -- WHERE blake3_hash IS NULL 排除 BLAKE3 集合（CHECK 约束保证 blake3_hash/sha256_hash 互斥，所以这条等价于 hash_algorithm='sha256'）
    SELECT sha256_hash AS hash, hash_algorithm, COUNT(*) AS cnt,
           GROUP_CONCAT(file_path, '|') AS paths,
           SUM(file_size) AS waste_bytes
    FROM models
    WHERE sha256_hash IS NOT NULL
      AND blake3_hash IS NULL
      AND file_exists = 1
      AND is_archived = 0
    GROUP BY sha256_hash
    HAVING COUNT(*) > 1

  → 对每组碰撞:
      ├─ 拆分为 paths 列表
      ├─ 判断盘符（Windows: C: / D:；Unix: mount point）
      ├─ 同盘（任一盘符一致）→ 标记为 "intra_disk"（前端黄边）
      ├─ 跨盘（所有盘符都不同）→ 标记为 "cross_disk"（前端橙边）
      ├─ 按 hash_algorithm 区分 UI 标签：BLAKE3 组显示"高性能碰撞"，SHA256 组显示"兼容碰撞"
      └─ 缓存到内存 HashMap<hash, DuplicateGroup>，供 API 查询
```

**为什么不建独立 `model_duplicates` 表**: 重复是临时状态，DB 启动时 1s 内即可重新计算；存表反而引入一致性问题。

**为什么 BLAKE3 和 SHA256 分开查**:

- 同一文件的 BLAKE3 和 SHA256 在数学上不同（不同算法 → 不同值），不能用一次 GROUP BY 同时覆盖两种碰撞
- CHECK 约束保证 `blake3_hash IS NOT NULL` 和 `sha256_hash IS NOT NULL` 互斥，所以加 `AND blake3_hash IS NULL` 等价于 `AND hash_algorithm='sha256'`，但前者可走索引更稳
- UI 展示时按 `hash_algorithm` 区分"高性能碰撞组"（BLAKE3，可秒级去重）和"兼容碰撞组"（SHA256，降级路径，需要 fallback）
- 两组结果在 API 层合并返回，前端按 `hash_algorithm` 字段分组渲染

**与 v1 的差异**: v1 区分"同盘/跨盘"加颜色边，v2 保留该 UI 行为；同时新增"按 hash 算法分组"（BLAKE3 vs SHA256）的二级分组。

### 6.7 孤立记录清理

```
用户点击「清理孤立记录」:
  → POST /api/v1/models/orphans/cleanup
  → ModelService::cleanup_orphans():
      ├─ SELECT * FROM models WHERE file_path 在文件系统不存在
      ├─ 列表确认（前端展示受影响模型）
      ├─ 用户确认 → 批量 DELETE（硬删除）
      └─ publish model:index_changed
```

**与软删除的关系**: 孤立记录是"file_path 实际不存在 + 用户从未软删"的脏数据，硬删除即可。软删除记录（`is_archived=1` 或独立软删标志）保留不动。

### 6.8 known-models 种子消费

```
应用启动时:
  → KnownModelsLoader::load()
      → 读取 .mymodelscope/known-models.yaml（YAML 格式，由 skill 维护）
      → 对每条 known-model:
          ├─ blake3_hash 存在? → 查找 models WHERE blake3_hash=? → 合并
          │   ├─ 命中: UPDATE models SET rating=?, source='known_models'
          │   │       INSERT INTO quality_scores (source='known_models')
          │   │       INSERT INTO recommendations
          │   └─ 未命中: 不创建记录（known-models 仅是推荐源，不强制入库）
          └─ 写完后 publish model:metadata_updated
```

**为什么 09 不主动导入 known-models**: skill 是 known-models.yaml 的权威维护方（社区共识 + 人工审核），09 模块只读消费。导入逻辑放 skill 端（`mymodelscope.py import-known`），09 模块启动时检查文件变化并重新加载。

**为什么未命中不创建记录**: known-models 描述的是"应该有什么"，models 描述的是"实际有什么"。用户没下的模型不强制入库（避免"推荐列表里全是未下载项"）。

### 6.9 ModelDownload 流程（下载走 03-task-queue）

```
用户点击「下载模型」→ 选择目标 folder (hot_path)
  → POST /api/v1/models/civitai/download { civitai_url, civitai_model_id, version_id, expected_blake3, target_path }
  → ModelService::submit_download(...)
      ├─ 拼装 params_json（见 §8.2）
      ├─ INSERT INTO aigc_tasks (capability='model-download', service_id=NULL, params_json=...)
      │   注: ModelDownload 不走 OpenAI 端点，service_id 留 NULL
      └─ return task_id
  → 前端订阅 SSE /api/v1/aigc/stream/:id
  → Worker::execute(ModelDownload task):
      ├─ 任务队列内置的 ModelDownloadHandler
      ├─ HTTP GET downloadUrl，HTTP Range 支持断点续传
      ├─ 边下载边算 BLAKE3（流式 hash）
      ├─ 完成后比对 expected_blake3 → 不符则标记 failed + 触发重试
      ├─ 写入磁盘 → 重命名 .tmp → 最终文件名
      ├─ INSERT INTO models (file_path, blake3_hash, lifecycle_state='scanned')
      ├─ 如有 preview_url: 下载到 .mymodelscope/previews/{id}.png
      ├─ publish model:index_changed
      └─ UPDATE aigc_tasks SET status='completed', result_json=...
```

**关键设计点**:

- 下载协议完全委托给 03-task-queue 的 `Capability::ModelDownload`（见 §8）
- 不在 09 内实现 HTTP Range 客户端，复用 `reqwest::Client`
- DB 写入顺序：先 INSERT models（含 BLAKE3）→ 再写 .previews/* 文件
- 失败重试由 03-task-queue 的 RetryConfig 统一管理（max_retries=3, exponential backoff）

---

## 7. 跨模块协作

| 协作方 | 调用方向 | 接口/事件 | 用途 |
|--------|---------|-----------|------|
| 01-asset-management | 调用 | `Storage::list/get/put/delete/exists/stat` | 扫描模型目录、读取文件、移动/删除文件 |
| 01-asset-management | 复用约定 | 缩略图路径不在 09 重复定义 | 模型详情页缩略图由 01 生成 |
| 03-task-queue | 调用 | `POST /api/v1/aigc/tasks { capability: "model-download" }` | 提交模型下载任务（§8） |
| 03-task-queue | 订阅 | SSE `task_completed` (filter by capability) | 下载完成时自动入库 + BLAKE3 校验 |
| 03-task-queue | 扩展 | `Capability::ModelDownload` enum variant | 复用现有 capability 枚举（§8） |
| 00-plugin-system | 触发 | `plugin_event: model:index_changed` | 模型索引变化时通知订阅插件 |
| 00-plugin-system | 触发 | `plugin_event: model:metadata_updated` | 元数据更新时通知订阅插件 |
| 00-plugin-system | 触发 | `plugin_event: model:download_progress` | 下载进度（task-queue 已发，模块 9 转发） |
| 07-comfyui-integration | 暴露 | `GET /api/v1/models?capability=text_to_image&family=sdxl` | ComfyUI 推理面板的模型选择器消费 |
| 07-comfyui-integration | 暴露 | `GET /api/v1/models/:id/dependencies` | 加载工作流前先校验依赖完整性 |
| 04-tag-system | 共享表 | 共享 `tags` 主表（限定 `category_key="model_tag"`）+ 通过 `tag_categories` 注册分类 | 04 模块负责 schema 演进，09 模块消费（详见 §10.5） |
| 02-ai-services | 不调用 | — | 09 模块完全脱离 AI 服务网关，独立运作 |
| modelscope-assistant skill | 共享 DB | SQLite 文件 + schema_version 表 | 详见 §10 |

**依赖关系图**:

```
                ┌─────────────────┐
                │  00 插件系统     │ ← manifest 订阅上述事件
                └────────┬────────┘
                         │ events
                         ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│ 01 资产管理   │  │ 03 任务队列   │  │ 04 标签系统   │
│ Storage trait │  │ ModelDownload │  │ 共享 tags 主表 │
└──────┬───────┘  └──────┬───────┘  └──────┬───────┘
       │                  │                │ 读写 (category_key='model_tag')
       │                  │                ▼
       └──────────┬───────┘         ┌──────────────┐
                  │                 │  tags 主表    │
                  │                 │ model_tags 关联│
                  │                 └──────┬───────┘
                  │                        │ JOIN
                  ▼                        ▼
            ┌────────────────────────────┐
            │  09 模型管理（本文档）       │
            │  models / capabilities /   │
            │  quality_scores / ...      │
            └─────────────┬──────────────┘
                          │ HTTP API
                          ▼
                  ┌──────────────┐
                  │ 07 ComfyUI 集成 │
                  │ 推理面板消费   │
                  └──────────────┘
                          ▲
                          │
            ┌─────────────┴──────────────┐
            │  modelscope-assistant skill │
            │  共享 SQLite + WAL          │
            │  known-models.yaml 维护     │
            └────────────────────────────┘
```

**为什么 09 与 02-ai-services 完全隔离**: 09 是"本地文件管理"，02 是"远程 API 端点管理"。前者面向资产，后者面向生成。前者用 BLAKE3，后者用 `/v1/models` 动态发现。两条独立产品线，混合会导致 API 语义混乱。

**与 04-tag-system 的 `tags` 表合并协议**:

- 09 模块初始化时检查 `tag_categories` 表是否有 `key='model_tag'` 的行
- 没有则自动 INSERT（这是 09 模块的初始化责任，避免手动改 04 模块）
- 写入：09 模块 INSERT 标签时使用 `category_key='model_tag'`，其他字段（name / scope / color / description）由用户 UI 输入
- 删除：09 模块只删除自己创建的标签（`category_key='model_tag'` 且 `scope='user'`），不动 system 标签
- 查询：跨模块查询（如"所有带'写实'标签的实体"）由 04 模块暴露 `GET /api/v1/tags?category=model_tag&name=写实` API，09 模块消费
- 09 模块不修改 `tag_categories` 表的其他行（`key` 不为 `model_tag` 的维度由 04 独立管理）

---

## 8. Capability 枚举扩展

**复用现有 03-task-queue 枚举**，追加一个 variant：

### 8.1 enum 定义

```rust
// src-tauri/src/services/task_queue/capability.rs（增量修改）
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum Capability {
    // ... existing variants（保持不变）
    TextChat,
    ImageGeneration,
    TextToSpeech,
    SpeechToText,
    TextEmbedding,
    VisionAnalysis,
    ComfyuiWorkflow,    // 已存在，对应 07 模块
    ModelDownload,      // ← 新增（09 模块）
}

impl Capability {
    pub fn as_str(&self) -> &'static str {
        match self {
            // ... existing
            Self::ComfyuiWorkflow => "comfyui-workflow",
            Self::ModelDownload   => "model-download",     // ← 新增
        }
    }

    pub fn from_str(s: &str) -> Result<Self, AppError> {
        match s {
            // ... existing
            "comfyui-workflow" => Ok(Self::ComfyuiWorkflow),
            "model-download"   => Ok(Self::ModelDownload), // ← 新增
            _ => Err(AppError::invalid_argument(format!("Unknown capability: {s}"))),
        }
    }

    /// capability → OpenAI 端点路径映射
    /// 注: ModelDownload 不调用 OpenAI 端点，走专用 handler
    pub fn endpoint_path(&self) -> &'static str {
        match self {
            Self::TextChat | Self::VisionAnalysis => "/chat/completions",
            Self::ImageGeneration => "/images/generations",
            Self::TextToSpeech => "/audio/speech",
            Self::SpeechToText => "/audio/transcriptions",
            Self::TextEmbedding => "/embeddings",
            Self::ComfyuiWorkflow | Self::ModelDownload => "",
        }
    }

    /// capability → 任务处理器分发
    pub fn handler(&self) -> TaskHandler {
        match self {
            Self::ModelDownload => TaskHandler::ModelDownloadHandler,
            Self::ComfyuiWorkflow => TaskHandler::ComfyuiWorkflowHandler,
            // ... others 走 OpenAI handler
            _ => TaskHandler::OpenAICompatible,
        }
    }
}
```

**为什么 `endpoint_path` 返回空串**: ModelDownload 不调任何 AI 端点；其执行路径是 `reqwest` 直接下载到磁盘，与 02-ai-services 完全隔离。

### 8.2 aigc_tasks CHECK 约束扩展

```sql
-- 03-task-queue 模块的 aigc_tasks 表需要扩展 CHECK 约束
-- SQLite 改 CHECK 约束需 recreate table（migration 完整脚本见后续 spec 阶段）
-- 新约束:
--   capability IN ('text-chat','image-generation','text-to-speech','speech-to-text',
--                  'text-embedding','vision-analysis','comfyui-workflow','model-download')
```

### 8.3 ModelDownload 任务的 params_json schema

```json
{
  "civitai_url": "https://civitai.com/api/download/models/12345",
  "civitai_model_id": 12345,
  "civitai_version_id": 67890,
  "expected_blake3": "a1b2c3d4...64 字符小写十六进制",
  "target_path": "D:\\AIGC\\models\\hot\\xxx.safetensors",
  "folder_id": "hot",
  "preview_urls": [
    "https://image.civitai.com/.../image1.png"
  ],
  "pre_download_metadata": {
    "name": "...",
    "type": "LORA",
    "baseModel": "SDXL 1.0",
    "triggerWords": ["1girl", "..."],
    "nsfw": false
  }
}
```

### 8.4 ModelDownload 任务的 result_json schema（完成时由 Worker 写入）

```json
{
  "model_id": 123,
  "blake3_actual": "a1b2c3d4...64 字符",
  "size_bytes": 734003200,
  "preview_downloaded": 3,
  "preview_paths": [
    ".mymodelscope/previews/123-1.png",
    ".mymodelscope/previews/123-2.png"
  ]
}
```

### 8.5 ModelDownload 任务的 service_id 字段

**关键决策**: `aigc_tasks.service_id` 字段为 `NULL`。

**为什么**: ModelDownload 不调任何 AI 端点。`service_id` 在现有 schema 中是 FK → `ai_service_configs.id`，下载任务不引用任何 AI 服务。Worker 在 dispatch 时不查 `ai_service_configs`，直接走 ModelDownloadHandler。

---

## 9. API 设计

约 18 个 RESTful 端点（对齐 mymodelscope-prd 风格）。

### 9.1 扫描与历史

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/v1/models/scan` | 触发扫描（Body: `{ paths: [...], compute_hash: bool }`，SSE 推送进度） |
| GET  | `/api/v1/scan-history` | 扫描历史列表（按时间倒序，分页） |

### 9.2 模型 CRUD

| 方法 | 路径 | 说明 |
|------|------|------|
| GET    | `/api/v1/models` | 列表（query: `type`, `family`, `capability`, `storage`, `framework`, `keyword`, `favorited`, `page`, `page_size`, `sort_by`, `sort_order`） |
| GET    | `/api/v1/models/:id` | 详情（含 capabilities/quality_scores/recommendations/dependencies 四张子表数据） |
| PATCH  | `/api/v1/models/:id` | 编辑元数据（name / description / rating / capabilities / quality_scores / recommendations） |
| DELETE | `/api/v1/models/:id` | 删除（软删 + 回收站 + 3 秒解锁确认） |

### 9.3 存储与归档

| 方法 | 路径 | 说明 |
|------|------|------|
| POST   | `/api/v1/models/:id/archive` | 归档到冷库（移动文件 + storage='cold'） |
| POST   | `/api/v1/models/:id/restore` | 从冷库恢复到热库 |
| GET    | `/api/v1/disk-usage` | 磁盘使用（总大小 + 各 storage 分布 + 各 model_type 分布） |

### 9.4 依赖图

| 方法 | 路径 | 说明 |
|------|------|------|
| POST   | `/api/v1/models/:id/dependencies` | 添加依赖关系（Body: `{ depends_on_id, relation_type, is_required }`） |
| DELETE | `/api/v1/models/:id/dependencies/:depId` | 移除依赖关系 |
| GET    | `/api/v1/models/:id/dependencies` | 查询依赖（包含 required / compatible / missing 三组） |

### 9.5 诊断与统计

| 方法 | 路径 | 说明 |
|------|------|------|
| GET    | `/api/v1/models/stats` | 统计（总数 / 总大小 / 按 type / family / storage / framework） |
| GET    | `/api/v1/models/duplicates` | 重复检测结果（按 BLAKE3 碰撞分组） |
| GET    | `/api/v1/models/orphans` | 孤立记录（file_path 不存在） |
| GET    | `/api/v1/models/recommend` | 智能推荐（query: `task`, `capability`, `min_overall_score`, `min_dimension_scores`, `storage`） |

### 9.6 在线元数据（弱化 Phase 3）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET    | `/api/v1/models/civitai/search` | Civitai 搜索（query: `q`, `type`, `page`，Phase 3） |
| GET    | `/api/v1/models/civitai/by-hash/:blake3` | 跨平台标识匹配（by-hash，Phase 3） |
| POST   | `/api/v1/models/civitai/download` | 触发下载（Body: `{ civitai_url, expected_blake3, target_path }`，内部走 `ModelDownload` capability） |

### 9.7 标签管理（复用 04-tag-system 的 `tags` 主表）

> **底层通过 `tags` + `model_tags` 双表操作**，API 层封装为单一 `tag` 概念。前端只看到"模型的标签"，不需要知道是两张表。

| 方法 | 路径 | 说明 |
|------|------|------|
| GET    | `/api/v1/models/:id/tags` | 获取模型的所有标签（含 tag 详情：name / scope / color / category_key） |
| POST   | `/api/v1/models/:id/tags` | 给模型添加标签（Body: `{ name, scope, color? }`；09 模块自动 `category_key='model_tag'`） |
| DELETE | `/api/v1/models/:id/tags/:tagId` | 移除模型标签（不删 `tags` 表里的 tag 本身；只删 `model_tags` 关联） |
| GET    | `/api/v1/tags?category=model_tag` | 查询标签字典（跨 04 模块复用，由 04 模块暴露，09 模块消费） |
| GET    | `/api/v1/models?tag_ids=1,2,3&tag_mode=any` | 按标签筛选模型列表（query 参数对齐 04 的 `assets?tag_ids=...` 协议） |

**典型请求/响应**:

```
POST /api/v1/models/42/tags
Content-Type: application/json

{
  "name": "写实",
  "scope": "user",
  "color": "#FF6B6B"
}
```

```json
HTTP/1.1 201 Created
{
  "model_id": 42,
  "tag": {
    "id": 17,
    "category_key": "model_tag",
    "name": "写实",
    "scope": "user",
    "color": "#FF6B6B"
  },
  "source": "manual",
  "added_at": "2026-07-06T10:23:45"
}
```

**为什么 09 模块不复用 04 的标签 API 路径**: 04 模块的 `GET /api/v1/assets/:id/tags` 是资产维度；09 模块的 `GET /api/v1/models/:id/tags` 是模型维度。两套 API 并行，前端按当前模块路由（资产 vs 模型）选择。底层共享 `tags` 主表 + 各自的 `*_tags` 关联表。

**示例响应（推荐查询）**:

```json
{
  "items": [
    {
      "id": 42,
      "name": "SDXL-1.0-base",
      "type": "checkpoint",
      "family": "sdxl",
      "rating": 4.5,
      "capabilities": ["text_to_image", "image_to_image", "inpainting"],
      "scores": {
        "overall": 4.5,
        "image_quality": 5.0,
        "prompt_following": 4.5,
        "community_recognition": 5.0
      },
      "installed_dependencies": 1,
      "missing_dependencies": 0
    }
  ],
  "total": 10
}
```

---

## 10. 共享 DB 契约与一致性保障

> **本章是 09 模块与 modelscope-assistant skill 之间的"DB 级契约"，由 09 模块权威定义，skill 端必须对齐实现。**

### 10.1 共享 DB 文件路径约定

**默认路径**: `{project_root}/.mymodelscope/mymodelscope.db`

**可配置**: 用户可在 `.mymodelscope.env` 中覆盖：

```ini
DB_PATH=D:\custom\path\to\mymodelscope.db
HOT_PATH=D:\AIGC\models\hot
COLD_PATH=E:\AIGC\models\cold
```

**为什么放 `.mymodelscope/` 目录**: 与项目既有约定一致（`.mymodelscope/known-models.yaml`），命名空间隔离，不污染用户主仓库。

### 10.2 写入并发：SQLite WAL 模式

```sql
-- 09 模块启动时执行
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;  -- 5s 等待，避免 SQLITE_BUSY
```

**WAL 模式下并发规则**:
- 读与读：完全并发
- 读与写：完全并发（读看到的是写入前的快照）
- 写与写：互斥（后到者等待或 SQLITE_BUSY）

**应用层互斥**: 09 模块与 skill 各自持进程内 advisory lock（`fcntl(F_SETLK)` 或 `LockfileEx`），避免双方同时进入长事务。

### 10.3 写入端约定

| 写入方 | 技术栈 | 写入路径 | 备注 |
|--------|--------|----------|------|
| **09 模块（Rust）** | SQLx | 业务代码路径：扫描/归档/依赖编辑/元数据编辑 | 主要写入方 |
| **skill（Python）** | sqlite3 stdlib | CLI 命令路径：`mymodelscope.py scan / archive / import-known` | 辅助写入方 |

**禁止写入方**:
- 09 模块的 `aigc_tasks` 表（任务队列由 03 独占）
- skill 的 `assets` / `aigc_meta` / `aigc_tasks` 等现有 11 张表

### 10.4 schema_version 升级协议

```sql
-- 09 模块启动时
SELECT MAX(version) FROM schema_version;
-- 期望: 至少为 1

-- skill 启动时
SELECT MAX(version) FROM schema_version WHERE description LIKE '09 模块%';
-- 期望: 至少为 skill 兼容的最低版本
```

**升级流程**:

| 触发 | 动作 |
|------|------|
| 09 模块版本升级（含 7 张表 schema 变更） | 09 模块启动时执行 migration + INSERT schema_version |
| skill 端发现 schema_version 低于其期望 | skill 提示用户"请先升级 AIGC Media Desktop 09 模块至 X.Y+ 版本" |
| skill 端发现新增字段（自己未实现） | skill 忽略未知字段（不破坏 09 模块数据） |

**schema_version 升级示例**:

```sql
-- v1 → v2: 新增 models.framework 字段
ALTER TABLE models ADD COLUMN framework TEXT;
INSERT INTO schema_version (version, description) VALUES (2, '新增 models.framework 字段');

-- v2 → v3: capabilities 表新增 source 字段
ALTER TABLE capabilities ADD COLUMN source TEXT NOT NULL DEFAULT 'manual';
INSERT INTO schema_version (version, description) VALUES (3, 'capabilities 新增 source 字段');
```

**schema_version 兼容性原则**:
- ✅ 可加字段（不影响旧代码）
- ✅ 可加表
- ✅ 可加索引
- ❌ 不可删字段（破坏旧 skill）
- ❌ 不可改字段名
- ❌ 不可改 CHECK 约束（必须 recreate table，且需协调双方）

### 10.5 与 04-tag-system 的 schema 共享协议

> **本节新增（v1.2.0-rev2）**: 09 模块的模型标签表从"独立主表"改为"复用 04 的 `tags` 主表 + 09 的 `model_tags` 关联表"。两端必须按本节约定维护 schema。

**表所有权矩阵**:

| 表 | 09 写入 | 04 写入 | 仲裁 |
|----|---------|---------|------|
| `tag_categories` 表 | 仅 INSERT 自身需要的分类（`key='model_tag'`） | 自由写入（含 system 维度、app:{id} 维度、user 维度） | 04 模块是 schema 权威 |
| `tags` 表 | 仅 INSERT `category_key='model_tag'` 的标签 | 自由写入 | 04 模块负责通用标签查询 API |
| `model_tags` 表 | 自由写入 | 不动 | 09 模块独占 |
| `asset_tags` 表 | 不动 | 自由写入 | 04 模块独占 |

**初始化时序**:

1. 04-tag-system 启动 → 初始化 `tag_categories` 默认值（content_type / style / quality / source_tool）
2. 09-model-management 启动 → 检查 `tag_categories.key='model_tag'`，没有则 INSERT（幂等操作 `INSERT OR IGNORE`）
3. 用户在 09 UI 创建标签 → 09 模块 INSERT 到 `tags` 表（`category_key='model_tag'`），然后 INSERT 到 `model_tags` 关联表
4. 用户在 04 UI 查看标签 → 04 模块可通过 `category_key` 过滤展示模型标签
5. 跨模块查询（如"所有带'写实'标签的实体"）→ 04 模块暴露 `GET /api/v1/tags?category=model_tag&name=写实`，09 模块消费

**09 模块初始化代码（伪代码）**:

```rust
async fn ensure_model_tag_category(pool: &SqlitePool) -> Result<()> {
    sqlx::query(
        "INSERT OR IGNORE INTO tag_categories (key, name, scope, description, sort_order) \
         VALUES ('model_tag', '模型标签', 'system', '为本地 AI 模型打自由标签', 100)"
    )
    .execute(pool)
    .await?;
    Ok(())
}
```

**为什么 09 模块负责初始化 `tag_categories` 而非 04 模块**:

- 04 模块不感知 09 模块的存在；让它自动注册别人的分类会反向耦合
- 09 模块启动时按需注册自身需要的分类，符合"消费方声明依赖"的依赖倒置原则
- 初始化是幂等的，多次启动不会重复插入

**schema_version 兼容性**:

- 09 模块升级到 v1.2.0-rev2 时，需要 04 模块先已存在 `tags` / `tag_categories` / `asset_tags` 表
- 检查方式：09 启动时 `SELECT name FROM sqlite_master WHERE type='table' AND name IN ('tags', 'tag_categories', 'asset_tags')`，缺一张则启动失败并提示"请先升级 04-tag-system 至 v3.0+"

### 10.6 BLAKE3 + SHA256 字段命名约定（互斥双列）

> **本节更新（v1.2.0-rev2）**: 由"仅 BLAKE3 唯一"改为"BLAKE3 + SHA256 互斥双列 + hash_algorithm 指明"。

**models 表的 hash 相关列**（在两端必须完全一致）:

| 列名 | 类型 | 取值 | 约束 |
|------|------|------|------|
| `blake3_hash` | TEXT | 小写十六进制，64 字符 | 互斥双列之一 |
| `sha256_hash` | TEXT | 小写十六进制，64 字符 | 互斥双列之一 |
| `hash_algorithm` | TEXT | `'blake3'` 或 `'sha256'` | CHECK 约束 + 冗余存储（避免 IS NULL 推断） |
| `hash_computed_at` | TEXT | datetime('now') 字符串 | 最近一次计算时间 |

**CHECK 约束**（表级，强制互斥）:

```sql
CHECK ((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))
```

**为什么这样设计**:

- 09 模块的 blake3 crate 流式计算，1GB/s 速度，是主路径
- Civitai `by-hash/{blake3}` API 直接支持
- 当 BLAKE3 计算失败（文件锁 / IO / 权限 / 30s 超时），降级到 SHA256；`hash_algorithm` 字段指明当前算法
- skill 端如需哈希文件：优先 `pyblake3`，失败时回退 `hashlib.sha256`

### 10.7 CLI 命令对齐（skill 必须实现）

skill 端 CLI 必须按 09 模块的设计实现以下命令（这是 09 端期望的"调用契约"）：

| CLI 命令 | 09 端对应 API | 说明 |
|----------|---------------|------|
| `mymodelscope init` | 无（首次启动） | 创建 .mymodelscope.env + 空 DB |
| `mymodelscope scan` | `POST /api/v1/models/scan` | 增量扫描（compute_hash=false） |
| `mymodelscope scan --full` | `POST /api/v1/models/scan { compute_hash: true }` | 全量扫描（计算 BLAKE3） |
| `mymodelscope query` | `GET /api/v1/models` | 列表查询（支持 --type / --family / --task / --capability / --storage / --keyword） |
| `mymodelscope query --name "SDXL-1.0"` | `GET /api/v1/models?keyword=...` 或 `GET /api/v1/models/:id` | 单个模型详情 |
| `mymodelscope stats` | `GET /api/v1/models/stats` | 全局统计 |
| `mymodelscope dedup` | `GET /api/v1/models/duplicates` | 重复检测 |
| `mymodelscope archive` | `POST /api/v1/models/:id/archive` | 归档到冷库 |
| `mymodelscope restore` | `POST /api/v1/models/:id/restore` | 恢复 |
| `mymodelscope import-known` | 无（直接 INSERT） | 导入 known-models.yaml 到 DB |
| `mymodelscope recommend` | `GET /api/v1/models/recommend` | 智能推荐 |
| `mymodelscope serve` | 启动 09 模块后端 | 启动本地 HTTP 服务（供前端 / ComfyUI 消费） |

**CLI 输出格式**: 统一 JSON，便于 skill 端解析和 09 端复用。

**为什么 09 端定义 CLI 契约**: skill 是 Python 实现，09 是 Rust 实现。两者在 DB 上交汇；调用契约必须统一。09 端是 schema 权威方，CLI 命令名 + 参数名由 09 说了算。

### 10.8 数据冲突时的优先级

当 09 模块与 skill 端同时尝试修改同一行时：

| 场景 | 优先级 |
|------|--------|
| **models 表 schema 字段定义** | 09 模块 > skill（09 端决定列名/类型/CHECK） |
| **models 表数据内容** | 后写者覆盖前写者（按 `updated_at` 区分） |
| **scan_history 表** | 谁触发谁写（skill `scan` 写一条，09 端 `scan` 写一条，互不干扰） |
| **schema_version 表** | 仅 09 端可写，skill 只读 |

**数据合并策略**:
- skill 端 `import-known` 写入的 `quality_scores` 标记 `source='known_models'`
- 09 端手动编辑的 `quality_scores` 标记 `source='manual'`
- 双方不互相覆盖：`UNIQUE(model_id, dimension, source)` 保证 (model, dimension, source) 三元组唯一

### 10.9 测试与契约验证

skill 端必须实现以下测试套件（CI 强制）：

```python
# test_db_contract.py（skill 端 CI 必跑）
def test_schema_compatibility():
    """验证当前 DB schema 与 09 模块预期一致"""
    version = db.query("SELECT MAX(version) FROM schema_version")
    assert version >= 1, "DB schema 早于 09 模块要求"

def test_required_tables_exist():
    """验证 8 张表全部存在（v1.2.0-rev2 起；model_tags 现在是关联表）"""
    for table in ['models', 'capabilities', 'quality_scores',
                  'recommendations', 'dependencies', 'model_tags', 'scan_history',
                  'schema_version']:
        assert db.table_exists(table), f"缺失表: {table}"

def test_models_columns():
    """验证 models 表关键字段存在（v1.2.0-rev2 起；hash 字段是互斥双列 + hash_algorithm）"""
    cols = db.get_columns('models')
    for col in ['id', 'name', 'file_path', 'model_type',
                'model_family', 'storage', 'is_archived',
                'blake3_hash', 'sha256_hash', 'hash_algorithm', 'hash_computed_at']:
        assert col in cols, f"models 表缺失字段: {col}"

def test_hash_mutex_constraint():
    """验证 models 表 hash 互斥 CHECK 约束存在（v1.2.0-rev2 新增）"""
    sql = db.query("SELECT sql FROM sqlite_master WHERE type='table' AND name='models'")
    assert 'blake3_hash IS NOT NULL' in sql[0][0], "缺失 hash 互斥 CHECK 约束"
    assert 'sha256_hash IS NOT NULL' in sql[0][0], "缺失 hash 互斥 CHECK 约束"

def test_model_tags_is_join_table():
    """验证 model_tags 是 N:M 关联表（v1.2.0-rev2；引用 tags 而非自建 tag 字符串）"""
    fks = db.get_foreign_keys('model_tags')
    tag_id_fk = [fk for fk in fks if fk['from'] == 'tag_id']
    assert tag_id_fk, "model_tags 缺失 tag_id 外键"
    assert tag_id_fk[0]['table'] == 'tags', "model_tags.tag_id 应引用 tags 表"
```

09 模块端 mirror 同样的 Rust 测试套件；两端 CI 在合入前必须双向通过。

---

## 11. 4 阶段迭代计划

按 mymodelscope-prd 重新规划 4 阶段：

### Phase 1 — 数据层与本地浏览（4 周）

| 功能 | 编号 | 来源 | 交付物 |
|------|------|------|--------|
| 7 张表 schema + migration | F-01 | mymodelscope-prd §5 | `schema_version=1`，追加到 schema.sql |
| 共享 DB 文件路径配置 | F-02 | mymodelscope-prd §2 | `.mymodelscope.env` 解析 + DB_PATH 注入 |
| 本地扫描入库（BLAKE3） | F-03 | mymodelscope-prd §3.1 | ScannerService + 扫描 SSE |
| 模型列表与浏览 | F-04 | mymodelscope-prd §3.2 | `GET /api/v1/models` + 网格/列表视图 |
| 模型搜索与过滤 | F-05 | mymodelscope-prd §3.2 | 服务端 search + 前端防抖 |
| 模型详情页 | F-06 | mymodelscope-prd §3.3 | `GET /api/v1/models/:id` + 详情页 |
| 软删除 + 物理删除 | F-07 | mymodelscope-prd §3.5 | `DELETE /api/v1/models/:id` + 3s 解锁 |
| 重复检测 | F-08 | mymodelscope-prd §3.4 | DuplicateDetector + 黄/橙边 |

### Phase 2 — 元数据与组织（+3 周）

| 功能 | 编号 | 来源 | 交付物 |
|------|------|------|--------|
| 能力标签编辑 | F-09 | mymodelscope-prd §3.7 | capabilities CRUD + UI 标签选择器 |
| 多维质量评分 | F-10 | mymodelscope-prd §3.7 | quality_scores CRUD + 5 星滑块 |
| 推荐用途编辑 | F-11 | mymodelscope-prd §3.7 | recommendations CRUD + Markdown 编辑器 |
| 自由标签 | F-12 | mymodelscope-prd §3.7 | model_tags CRUD + 标签云 |
| 依赖图管理 | F-13 | mymodelscope-prd §3.3 | dependencies CRUD + 详情页三段展示 |
| 冷热库归档 | F-14 | mymodelscope-prd §3.4 | archive/restore API + 磁盘分布图 |
| 磁盘空间可视化 | F-15 | mymodelscope-prd §3.4 | `GET /api/v1/disk-usage` + 进度条 |
| 孤立记录清理 | F-16 | mymodelscope-prd §3.4 | `GET /api/v1/models/orphans` + 清理向导 |
| known-models 消费 | F-17 | mymodelscope-prd §3.5 | 启动时加载 + metadata_updated 事件 |
| ModelDownload capability | F-18 | mymodelscope-prd §6 | 03-task-queue 扩展 + 下载流程 |

### Phase 3 — 智能与生态（+4 周）

| 功能 | 编号 | 来源 | 交付物 |
|------|------|------|--------|
| 智能推荐查询 | F-19 | mymodelscope-prd §3.6 | `GET /api/v1/models/recommend` + 推荐面板 |
| 智能推荐 UI | F-20 | mymodelscope-prd §3.6 | "我想要 XXX" 输入框 + Top 10 卡片 |
| 在线元数据 by-hash | F-21 | mymodelscope-prd §3.5 | CivitaiMatcher / HuggingFaceMatcher / ModelScopeMatcher |
| 在线搜索 | F-22 | mymodelscope-prd §7 | `GET /api/v1/models/civitai/search`（弱化） |
| 扫描历史 | F-23 | mymodelscope-prd §3.1 | `GET /api/v1/scan-history` + 时间线 |
| 目录结构诊断 | F-24 | mymodelscope-prd §3.4 | 路径 vs 类型关键词检查 + 建议 |
| 批量操作 | F-25 | mymodelscope-prd §3.5 | 批量归档 / 删除 / 打标 |
| 收藏与标记 | F-26 | mymodelscope-prd §3.7 | 收藏夹 UI + 快捷筛选 |
| 依赖图可视化 | F-27 | mymodelscope-prd §3.3 | 力导向图（D3 / vis-network） |
| 共享契约 CI | F-28 | mymodelscope-prd §4 | skill 端 contract tests + 09 端 mirror tests |

### Phase 4 — 高级能力（+3 周）

| 功能 | 编号 | 来源 | 交付物 |
|------|------|------|--------|
| ComfyUI 工作流校验 | F-29 | mymodelscope-prd §3.6 | 工作流提交前查 dependencies 完整性 |
| 智能冷库建议 | F-30 | mymodelscope-prd §3.4 | "30 天未用 → 建议归档" |
| 跨平台元数据融合 | F-31 | mymodelscope-prd §3.5 | 三平台 by-hash 命中后合并元数据 |
| 文件夹元数据视图 | F-32 | mymodelscope-prd §3.4 | 按目录聚合统计 |
| 元数据导入导出 | F-33 | mymodelscope-prd §3.7 | JSON / YAML 互导 |
| 元数据 AI 自动评估 | F-34 | mymodelscope-prd §3.7 | 通过 skill 调 AI 模型打分（source='ai_evaluation'） |
| 性能仪表盘 | F-35 | mymodelscope-prd §3.1 | 扫描性能、推荐响应时间、BLAKE3 速率 |
| 多用户协作（Phase 5+ 评估） | — | — | 暂不实施 |

> **注**: 本设计在 v1 基础上重排功能归属：原 v1 的 `F-17 AI 服务模型只读视图` 整条删除（09 模块完全脱离 02-ai-services）；`.civitai.json` 派生文件、`.cm-info.json` 派生文件、文件移动的派生文件同步等机制整条删除（v2 改为 DB-only）；`HuggingFace / OpenModelDB / CivitArchive` 三源浏览器降级为单源 by-hash（弱化）；新增依赖图 / 智能推荐 / 共享 DB 契约 / known-models 消费 / 7 张表完整建模等 09 模块核心能力。

---

## 12. 风险与开放问题

### 12.1 风险与决策记录

| # | 议题 | 当前决策 | 理由 | 风险 |
|---|------|---------|------|------|
| 1 | 09 模块与 skill 对齐进度 | **09 模块先定义 schema + 启动模板，skill 端按 09 端 CLI 契约实现 Python 端** | 09 模块是 Rust + SQLx，schema 由 Rust 端 SQLx migration 自动管理；skill 端用 sqlite3 手动管理。两端必须 1:1 对齐 | skill 端实现进度落后于 09 端时，CI 双向 contract test 失败（已在 §10.9 预设） |
| 2 | `tags` 表名合并 | **复用 04-tag-system 的 `tags` 主表（限定 `category_key='model_tag'`）+ 新建 `model_tags` 关联表**（v1.2.0-rev2 决策） | 平台已有统一的标签分类体系，模型作为一类资产应纳入同一体系；避免"标签散落在多表"的长期治理成本 | 09 模块启动时需检查 04 的 `tag_categories` 表是否已存在；如不存在则自动 INSERT（详见 §10.5）。需 04 模块先升级到支持 `tag_categories` 维度表 |
| 3 | BLAKE3 vs SHA256 互斥双列 | **保留 `blake3_hash` + `sha256_hash` 两列 + `hash_algorithm` 指明 + CHECK 约束强制互斥；验证时优先 BLAKE3 失败降级 SHA256**（v1.2.0-rev2 决策） | BLAKE3 性能优（~1 GB/s），是跨平台 by-hash 首选；SHA256 作为降级路径（文件被锁 / IO 错误 / 权限不足时）；互斥约束保证任何时刻只有一种 hash 是权威的 | 降级 SHA256 比 BLAKE3 慢 2-3 倍（GB 级模型扫描时间变长）；失败边界定义依赖 Rust IO 错误码映射，部分 Windows 锁错误归类为 `Other` 需额外判断 |
| 4 | 冷库归档的跨盘移动 | **同盘用 `tokio::fs::rename`，跨盘用 `copy + delete`，失败时通过临时文件回滚** | Windows 跨盘 `rename` 会失败（POSIX 语义差异） | 大文件（10GB+）跨盘移动耗时长（>30s），UI 需显示进度 |
| 5 | known-models 种子数据规模 | **不主动建库，依赖 skill 维护的 known-models.yaml** | skill 团队是社区共识维护方，09 模块只读消费避免双源 | skill 端维护不及时会导致推荐质量下降 |
| 6 | 依赖图数据来源 | **扫描时自动建议（基于 model_type + model_family 启发式），用户确认后写入** | 完全人工维护负担过重；启发式 + 用户校准是当前最优 | 启发式可能误判（如 fp16/fp32 误识别为不同 base），需提供"删除该依赖"快捷操作 |
| 7 | Schema 升级对 skill 的破坏性 | **禁止 schema 破坏性变更（删字段、改字段名、删表）；加字段/加表/加索引允许** | skill 端实现进度不可控，破坏性变更会导致 skill 端崩溃 | 长尾字段累积导致 schema 膨胀，需定期清理 |
| 8 | 在线元数据 by-hash API 稳定性 | **Phase 3 接入，不在 Phase 1 范围** | Civitai API 限流严格（无 Key 60 req/min），HF API 无 by-hash 端点（仅 Model Index），ModelScope API 文档不全 | by-hash 命中率可能 < 30%，需 fallback 到手动匹配 |
| 9 | SQLite WAL 在网络盘上的风险 | **DB 文件必须在本地盘（SSD/HDD），不支持网络盘（SMB/NFS）** | 网络盘对文件锁支持不完善，WAL 模式可能损坏 | 用户配置 DB_PATH 到网络盘时启动报错并提示 |
| 10 | ComfyUI 集成时序 | **07 模块消费 09 模块的依赖图，工作流提交前校验依赖完整性** | 避免"工作流跑一半发现缺 VAE" | 09 模块与 07 模块的实现顺序耦合，需在 plan 阶段排期 |

### 12.2 待用户确认

> **v1.2.0-rev2 已决策的项已移至 §12.1 风险表**。本节列出新增的待确认项 + 仍然 open 的旧项。

- [ ] **09 模块 schema 权威性是否接受？** 7 张表 DDL 严格对齐 mymodelscope-prd §5，skill 端必须按此实现
- [ ] **known-models.yaml 维护权归属是否确认？** skill 端维护权威，09 端只读消费
- [ ] **冷库归档是移动还是复制？** 本设计选移动（详见 §6.5）；如选复制需在 models 表新增 `archived_copy_path`
- [ ] **依赖图启发式规则集？** 当前仅有"LoRA → base"自动建议，Phase 2 评估是否引入"Checkpoint → VAE"等更多规则
- [ ] **04 扩展 `tag_categories` 的迁移时序**（v1.2.0-rev2 新增）：09 初始化时自动 INSERT `tag_categories.key='model_tag'` 是否会让用户困惑？是否需要 04 显式提供 `register_tag_category` API 让 09 显式调用？或者让 04 一次性预置所有可能的 category（包括 model_tag），09 启动时跳过 INSERT？
- [ ] **BLAKE3 失败的具体定义边界**（v1.2.0-rev2 新增）：文件锁 / IO 错误 / 权限的判定标准是否需要更细化（如：30s 超时阈值、是否重试 1 次再降级、是否区分"暂时锁"和"永久锁"）？是否需要在 hash_algorithm='sha256' 之外新增 `fallback_reason` 字段记录降级原因？
- [ ] **SHA256 计算成本**（v1.2.0-rev2 新增）：GB 级模型 SHA256 比 BLAKE3 慢 2-3 倍，降级路径的扫描时间会变长；是否需要分批异步（如 worker pool 并发 4 个 SHA256 计算任务）？还是接受降级路径扫描时间翻倍？

### 12.3 未解决问题

- **依赖图启发式规则的边界**: 什么算"硬兼容" vs "软推荐"？当前 09 模块只设默认 `is_required=1`，人工编辑决定 0/1；未来是否引入更细粒度的"必须相同 family"等约束？
- **跨平台元数据冲突**: 同一 BLAKE3 命中 Civitai 的 SDXL-base 和 HuggingFace 的 SDXL-1.0 时，哪个 `description` 优先？当前策略：后写者覆盖，需设计"按 source 优先级合并"
- **重复检测的目录感知**: 同一 BLAKE3 在用户配置的 hot_path 和 cold_path 都有时，是"跨盘重复"还是"故意冗余"？当前一律标记为重复
- **BLAKE3 vs xxHash**: 用户社区可能有 xxHash 历史数据；是否提供 `mymodelscope migrate --to-blake3` 一键迁移工具？v2 不在范围内
- **ComfyUI 节点白名单数据源**: F-29 的"工作流提交前校验依赖完整性"需要 ComfyUI 节点 → 模型类型的映射表，该表由 07 模块维护还是 09 模块从 07 拉取？当前未决
- **多 skill 共享**: 未来可能引入第二个 skill（如 comfyui-assistant）共享同一份 DB；schema_version 是否需要按 skill 维度拆分？当前 1 个全局 schema_version

---

## 变更记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-07-06 | v1.2.0-rev2 | 标签表合并到 04-tag-system（删除独立 model_tags 主表，复用 tags 主表 + 新建 model_tags 关联表）；BLAKE3 + SHA256 改为互斥双列（hash_algorithm 字段 + CHECK 约束），验证时优先 BLAKE3 失败降级 SHA256；新增与 04-tag-system 的 schema 共享协议（§10.5）；§4.6 重构为 4.6.1 复用 04 tags + 4.6.2 model_tags 关联表；§6.1 扫描流程新增验证优先级伪代码与失败边界定义；§6.6 重复检测拆分为 BLAKE3 + SHA256 两段 SQL；§7 跨模块协作行从"不复用"改为"共享表"并新增合并协议小节；§9 新增 §9.7 标签管理 API；§10.5 新增与 04-tag-system 的 schema 共享协议（含表所有权矩阵、初始化时序、伪代码）；§10.6（原 10.5）BLAKE3 字段命名约定扩展为 BLAKE3 + SHA256 互斥双列；原 10.6-10.8 重新编号为 10.7-10.9；§10.9 测试套件新增 hash 互斥 CHECK 约束 + model_tags 外键校验；§12.1 风险表行 2/3 决策已更新；§12.2 删除已决策项，新增 3 项 v1.2.0-rev2 相关待确认项。 |
| 2026-07-06 | v2.0.0-design | 基于 mymodelscope-platform-prd 全面重写：删除 F-17 AI 服务模型注册表相关全部内容（v_ai_models 视图 / `/api/v1/models/ai-service-models` 端点 / 02-ai-services 调用关系 / "OpenAI 兼容" 描述）；删除 `.civitai.json` / `.cm-info.json` 派生文件机制（v2 改为 DB-only）；表结构从 4 张（model_info / model_preview / model_folder / v_ai_models）重构为 7 张（models / capabilities / quality_scores / recommendations / dependencies / model_tags / scan_history + schema_version）；新增 §10 共享 DB 契约（09 模块 ↔ modelscope-assistant skill 双入口）；新增 §6.3 依赖图（LoRA → base / variant_of / compatible_with 关系建模）；新增 §6.4 智能推荐（capabilities + quality_scores + recommendations 联合 SQL 查询）；新增 §6.8 known-models 种子消费（skill 维护，09 只读）；新增冷热库分层（hot / cold / external 三态）；保留 BLAKE3 唯一哈希（sha256 兼容列保留）；保留 Capability::ModelDownload 扩展（§8）；下载流程仍走 03-task-queue；与现有 schema.sql 11 张表无命名冲突（仅 `tags` 表名冲突通过改名 `model_tags` 解决）；4 阶段迭代计划重排功能归属；风险表第 1 条改为"与 skill 对齐进度"；新增 6 条设计原则替代 v1 的"双语义模型"原则。 |
| 2026-07-06 | v1.0.0-design | 初始设计稿（已废止）：F-17 降级为只读视图；下载走 03-task-queue；BLAKE3 唯一哈希；DB 主 + .civitai.json 同步双写；4 阶段 28 项功能规划。 |
