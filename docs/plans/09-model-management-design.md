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

9 个核心流程：① 本地扫描入库（BLAKE3 优先 + SHA256 降级）② 元数据自动识别（在线 by-hash，弱化 Phase 3）③ 依赖图查询（"装好 LoRA 缺什么"）④ 智能推荐（capabilities + quality_scores 联合查询）⑤ 冷热库归档与恢复（同盘 rename / 跨盘 copy+delete）⑥ 重复检测（BLAKE3 / SHA256 分别 GROUP BY）⑦ 孤立记录清理（file_path 不存在）⑧ known-models 种子消费（启动时加载）⑨ ModelDownload 走 03-task-queue 的 Capability::ModelDownload。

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

**复用现有 03-task-queue Capability 枚举**，追加 `ModelDownload` variant（`as_str()="model-download"`）。`endpoint_path()` 对 `ModelDownload` 返回空串（不走 OpenAI 端点），`handler()` 映射到 `TaskHandler::ModelDownloadHandler`（专用下载 handler，不走 OpenAI 兼容 handler）。`aigc_tasks` 表的 `service_id` 字段对 ModelDownload 任务为 NULL（不引用 `ai_service_configs`）。`params_json` schema 含 `civitai_url / civitai_model_id / civitai_version_id / expected_blake3 / target_path / folder_id / preview_urls / pre_download_metadata`；`result_json` 完成后由 Worker 写入 `model_id / blake3_actual / size_bytes / preview_downloaded / preview_paths`。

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

**为什么 09 模块不复用 04 的标签 API 路径**: 04 模块的 `GET /api/v1/assets/:id/tags` 是资产维度；09 模块的 `GET /api/v1/models/:id/tags` 是模型维度。两套 API 并行，前端按当前模块路由（资产 vs 模型）选择。底层共享 `tags` 主表 + 各自的 `*_tags` 关联表。

## 11. 4 阶段迭代计划

按 mymodelscope-prd 重新规划 4 阶段：

- **Phase 1**（4 周）— 数据层与本地浏览：7 张表 schema + 共享 DB 路径 + 本地扫描入库（BLAKE3）+ 列表浏览 + 搜索过滤 + 详情 + 软删/物理删除 + 重复检测
- **Phase 2**（+3 周）— 元数据与组织：capabilities/quality_scores/recommendations/model_tags CRUD + 依赖图管理 + 冷热库归档 + 磁盘可视化 + 孤立清理 + known-models 消费 + ModelDownload capability
- **Phase 3**（+4 周）— 智能与生态：智能推荐查询/UI + 在线元数据 by-hash + 在线搜索（弱化）+ 扫描历史 + 目录结构诊断 + 批量操作 + 收藏标记 + 依赖图可视化 + 共享契约 CI
- **Phase 4**（+3 周）— 高级能力：ComfyUI 工作流校验 + 智能冷库建议 + 跨平台元数据融合 + 文件夹元数据视图 + 导入导出 + AI 自动评估 + 性能仪表盘

## 变更记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-07-06 | v1.2.0-rev2 | 标签表合并到 04-tag-system（删除独立 model_tags 主表，复用 tags 主表 + 新建 model_tags 关联表）；BLAKE3 + SHA256 改为互斥双列（hash_algorithm 字段 + CHECK 约束），验证时优先 BLAKE3 失败降级 SHA256；新增与 04-tag-system 的 schema 共享协议（§10.5）；§4.6 重构为 4.6.1 复用 04 tags + 4.6.2 model_tags 关联表；§6.1 扫描流程新增验证优先级伪代码与失败边界定义；§6.6 重复检测拆分为 BLAKE3 + SHA256 两段 SQL；§7 跨模块协作行从"不复用"改为"共享表"并新增合并协议小节；§9 新增 §9.7 标签管理 API；§10.5 新增与 04-tag-system 的 schema 共享协议（含表所有权矩阵、初始化时序、伪代码）；§10.6（原 10.5）BLAKE3 字段命名约定扩展为 BLAKE3 + SHA256 互斥双列；原 10.6-10.8 重新编号为 10.7-10.9；§10.9 测试套件新增 hash 互斥 CHECK 约束 + model_tags 外键校验；§12.1 风险表行 2/3 决策已更新；§12.2 删除已决策项，新增 3 项 v1.2.0-rev2 相关待确认项。 |
| 2026-07-06 | v2.0.0-design | 基于 mymodelscope-platform-prd 全面重写：删除 F-17 AI 服务模型注册表相关全部内容（v_ai_models 视图 / `/api/v1/models/ai-service-models` 端点 / 02-ai-services 调用关系 / "OpenAI 兼容" 描述）；删除 `.civitai.json` / `.cm-info.json` 派生文件机制（v2 改为 DB-only）；表结构从 4 张（model_info / model_preview / model_folder / v_ai_models）重构为 7 张（models / capabilities / quality_scores / recommendations / dependencies / model_tags / scan_history + schema_version）；新增 §10 共享 DB 契约（09 模块 ↔ modelscope-assistant skill 双入口）；新增 §6.3 依赖图（LoRA → base / variant_of / compatible_with 关系建模）；新增 §6.4 智能推荐（capabilities + quality_scores + recommendations 联合 SQL 查询）；新增 §6.8 known-models 种子消费（skill 维护，09 只读）；新增冷热库分层（hot / cold / external 三态）；保留 BLAKE3 唯一哈希（sha256 兼容列保留）；保留 Capability::ModelDownload 扩展（§8）；下载流程仍走 03-task-queue；与现有 schema.sql 11 张表无命名冲突（仅 `tags` 表名冲突通过改名 `model_tags` 解决）；4 阶段迭代计划重排功能归属；风险表第 1 条改为"与 skill 对齐进度"；新增 6 条设计原则替代 v1 的"双语义模型"原则。 |
| 2026-07-06 | v1.0.0-design | 初始设计稿（已废止）：F-17 降级为只读视图；下载走 03-task-queue；BLAKE3 唯一哈希；DB 主 + .civitai.json 同步双写；4 阶段 28 项功能规划。 |
