# 模块 9: 模型管理

> **版本**: v3.0.0-alpha.20  
> **依赖**: 04-tag-system（复用 tags 主表）、03-task-queue（复用下载）、01-asset-management（复用 Storage trait）  
> **被依赖**: 07-comfyui-integration（消费模型选择 API + 依赖图）、modelscope-assistant skill（共享 DB）  
> **实施状态**: 📐 Plan 阶段已完成 — proposal + spec + contract + design + tasks 全部产出，35 task 按 7 capability 拆分  
> **DOC SYNC #1 (2026-07-06)**: 初始模块文档 — Plan 阶段知识回流至持久文档层  
> **Workbench 接入**: icon=Boxes, order=60, B→A 级（Phase 1 = B 级，Phase 3 = A 级）

---

## 1. 职责边界

模型管理是 v3.0 的"本地 AI 模型资产中心"，对标魔搭社区（ModelScope）的本地化体验。这是与 02-asset-management 平行的兄弟模块——02 管理"生成结果"（图片/视频/音频），09 管理"模型文件"（生成工具）。

**做什么**:
- 跨盘符索引本地 AI 模型文件（Checkpoint / LoRA / VAE / TTS / LLM / Embedding / Upscaler / ControlNet / IPAdapter）
- BLAKE3 主 + SHA256 兼容的互斥双列 hash，三级跳过策略（mtime → size → hash）
- 7 维度质量评分（overall / image_quality / speed / style_consistency / prompt_adherence / versatility / community_rating）
- 1:N capabilities 结构化标签（text_to_image / image_to_image / inpainting / ...）
- 依赖图管理（requires / compatible_with / variant_of）+ 反向依赖查询
- 智能推荐：4 步 JOIN 查询（capabilities → quality_scores → recommendations LIKE → rating DESC）
- 冷热分层：hot / cold / external 三态 + 同盘 rename / 跨盘 copy+delete + temp rollback
- Civitai 下载集成：委托 03-task-queue `Capability::ModelDownload` + SSE 进度
- 共享 DB 契约：WAL + advisory lock + schema_version 协议，与 modelscope-assistant skill 共存

**不做什么**:
- 不执行模型推理（由 06-aigc-capabilities / 07-comfyui-integration 负责）
- 不进行模型训练/微调（Phase 5+）
- 不自实现 HTTP Range 下载引擎（复用 03-task-queue）
- 不维护 known-models.yaml（skill 端负责，09 只读消费）
- 不写 .civitai.json / .cm-info.json 派生文件
- 不持有 AI Provider API Key（完全脱离 02-ai-services）
- 不做 Civitai / HuggingFace 在线搜索主流程（Phase 3 弱化接入）

---

## 2. 设计模式

| 模式 | 场景 | 实现 |
|------|------|------|
| **门面模式** | ModelService 聚合 7 个子 service | 统一事务边界和事件发布 |
| **注册表模式** | 扫描扩展名白名单过滤 | `VALID_EXTENSIONS: [.safetensors, .ckpt, .pt, .gguf, .bin, .pth]` |
| **观察者模式** | 扫描进度 SSE 推送 + model:* 事件广播 | `tokio::sync::broadcast` → SSE → CustomEvent |
| **策略模式** | BLAKE3/SHA256 双路径 hash 降级 | BLAKE3 优先 → 锁/IO/权限/30s 超时降级 SHA256 |
| **命令模式** | 可取消的长时间扫描操作 | `tokio::sync::watch` 取消信号 |
| **状态模式** | 模型 lifecycle_state 管理 | active / archived / removed 状态转换 |
| **缓存模式** | 推荐查询 moka 缓存 | `moka::sync::Cache`（TTL=1s，SQLite CPU-bound 查询） |
| **享元模式** | 标签实例共享（复用 04-tag-system） | `category_key='model_tag'` 隔离 |

---

## 3. 数据模型

> **Database Schema**: 完整 DDL 见 [contracts/schema.sql](../contracts/schema.sql) 待追加的 09 迁移文件。本节展示 8 张新表的逻辑模型。

### 3.1 核心表（8 张新表）

**models** — 模型主表：
```
id (INTEGER PK), name, file_path, file_size, file_name,
model_type (Checkpoint/LoRA/VAE/TTS/LLM/Embedding/Upscaler/ControlNet/IPAdapter/Unknown),
base_model (SD1.5/SDXL/Flux/...), framework (PyTorch/SafeTensors/GGUF/ONNX),
blake3_hash, sha256_hash, hash_algorithm (blake3/sha256),
storage (hot/cold/external), is_favorited, is_archived,
rating (1-5), description, thumbnail_path, version,
lifecycle_state (active/archived/removed), download_source,
civitai_model_id, civitai_version_id,
created_at, updated_at, hash_computed_at, last_scanned
CHECK: ((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))
```

**capabilities** — 模型能力表（1:N models）：
```
id (INTEGER PK), model_id (FK→models, ON DELETE CASCADE),
capability (枚举: text_to_image/image_to_image/inpainting/...),
confidence (0.0-1.0), created_at
UNIQUE(model_id, capability)
```

**quality_scores** — 质量评分表（1:N models，7 维度）：
```
id (INTEGER PK), model_id (FK→models, ON DELETE CASCADE),
dimension (overall/image_quality/speed/style_consistency/prompt_adherence/versatility/community_rating),
score (1.0-5.0), source (user/community/ai/known_models), created_at
UNIQUE(model_id, dimension, source)
```

**recommendations** — 推荐用途表（1:N models）：
```
id (INTEGER PK), model_id (FK→models, ON DELETE CASCADE),
task (TEXT NOT NULL ≤200), description, priority (1-5), created_at
```

**dependencies** — 依赖图表（自引用 models）：
```
id (INTEGER PK), model_id (FK→models), depends_on_id (FK→models),
relation_type (requires/compatible_with/variant_of),
is_required (BOOLEAN), notes, created_at
UNIQUE(model_id, depends_on_id, relation_type)
CHECK: model_id != depends_on_id（禁止自循环）
```

**model_tags** — 模型-标签关联（复用 04 的 tags 主表）：
```
model_id (FK→models, ON DELETE CASCADE), tag_id (FK→tags, ON DELETE CASCADE),
created_at
PRIMARY KEY(model_id, tag_id)
```

**scan_history** — 扫描历史：
```
id (INTEGER PK), started_at, completed_at, duration_sec,
models_found, models_added, models_removed, trigger_source (manual/scheduled/startup),
status (running/completed/failed/stopped), error_message, created_at
```

**schema_version** — Schema 版本协议：
```
version (INTEGER PK), description, applied_at
-- 初始: INSERT (1, '09 模块 8 张表初始 schema', NOW)
```

### 3.2 复用表（来自 04-tag-system）

09 模块复用 04 的以下表（限定 `category_key='model_tag'`）：
- **tags**: 标签主表（09 只写 `category_key='model_tag'`）
- **tag_categories**: 标签维度表（09 启动时 `INSERT OR IGNORE` 注册 `key='model_tag'`）
- **asset_tags**: 通过 model_tags 间接关联（09 不直接使用 asset_tags）

---

## 4. API 设计

> 共约 18 个 RESTful 端点 + SSE 扫描进度流。完整规范见 [contracts/api-contracts.md](../specs/changes/09-model-management/contracts/api-contracts.md)。

### 4.1 模型 CRUD

| 方法 | 端点 | 说明 |
|------|------|------|
| `GET` | `/api/v1/models` | 列表（14 query 参数：type/family/capability/storage/framework/keyword/favorited/page/page_size/sort_by/sort_order/tag_ids/min_rating/hash） |
| `GET` | `/api/v1/models/:id` | 详情（含 4 子表 + 依赖图三段） |
| `PATCH` | `/api/v1/models/:id` | 编辑元数据 |
| `DELETE` | `/api/v1/models/:id` | 软删除（3s 解锁确认） |
| `GET` | `/api/v1/models/:id/raw-json` | 原始 JSON 元数据 |

### 4.2 扫描

| 方法 | 端点 | 说明 |
|------|------|------|
| `POST` | `/api/v1/models/scan` | 启动扫描（返回 scan_id 202） |
| `GET` | `/api/v1/models/scan/stream` | SSE 进度流 |
| `POST` | `/api/v1/models/scan/stop` | 停止扫描 |

### 4.3 子资源 CRUD

| 方法 | 端点 | 说明 |
|------|------|------|
| `GET/POST/DELETE` | `/api/v1/models/:id/capabilities` | 能力管理 |
| `GET/POST/DELETE` | `/api/v1/models/:id/quality-scores` | 质量评分 |
| `GET/POST/DELETE` | `/api/v1/models/:id/recommendations` | 推荐用途 |
| `GET/POST/DELETE` | `/api/v1/models/:id/dependencies` | 依赖管理 |
| `GET` | `/api/v1/models/:id/reverse-dependencies` | 反向依赖查询 |
| `GET/POST/DELETE` | `/api/v1/models/:id/tags` | 标签管理（限定 category_key='model_tag'） |
| `POST` | `/api/v1/models/batch-tag` | 批量打标 |

### 4.4 推荐

| 方法 | 端点 | 说明 |
|------|------|------|
| `GET` | `/api/v1/models/recommend` | 智能推荐（11 query 参数） |
| `GET` | `/api/v1/models/recommend/cache-stats` | 缓存统计 |
| `DELETE` | `/api/v1/models/recommend/cache` | 清除缓存 |

### 4.5 归档

| 方法 | 端点 | 说明 |
|------|------|------|
| `POST` | `/api/v1/models/:id/archive` | 归档单个模型 |
| `POST` | `/api/v1/models/:id/restore` | 恢复单个模型 |
| `POST` | `/api/v1/models/archive` | 批量归档 |
| `GET` | `/api/v1/disk-usage` | 磁盘使用统计 |
| `GET` | `/api/v1/events/archive` | 归档进度 SSE |

### 4.6 生态下载

| 方法 | 端点 | 说明 |
|------|------|------|
| `POST` | `/api/v1/models/civitai/download` | 提交 Civitai 下载 |
| `GET` | `/api/v1/models/civitai/by-hash/:blake3` | by-hash 查询（Phase 3 占位） |
| `GET` | `/api/v1/models/by-hash/:hash` | 本地 hash 查询 |

---

## 5. 目录结构

### 5.1 Rust 后端 (`src-tauri/src/`)

```
src-tauri/src/
├── models/model_management/           # 域模型（8 struct + enums）
│   ├── mod.rs
│   ├── model.rs                       # Model struct (sqlx::FromRow)
│   ├── capability.rs                  # Capability struct
│   ├── quality_score.rs               # QualityScore struct
│   ├── recommendation.rs              # Recommendation struct
│   ├── dependency.rs                  # Dependency struct
│   ├── model_tag.rs                   # ModelTag struct
│   ├── scan_history.rs                # ScanHistory struct
│   ├── schema_version.rs              # SchemaVersion struct
│   └── enums.rs                       # VALID_CAPABILITIES/DIMENSIONS/MODEL_TYPES/SCAN_EXTENSIONS
│
├── services/model_management/         # 业务服务层（10 个 service）
│   ├── mod.rs                         # re-export ModelService
│   ├── model_service.rs               # 门面：聚合 7 子 service
│   ├── scanner_service.rs             # c2: 扫描引擎 + BLAKE3/SHA256
│   ├── metadata_service.rs            # c3/c4: CRUD 操作
│   ├── recommend_service.rs           # c5: 智能推荐 4 步 JOIN
│   ├── dependency_service.rs          # c4: 依赖图 CRUD + 反向查询
│   ├── archive_service.rs             # c6: 冷热库归档/恢复/批量
│   ├── download_service.rs            # c7: 下载提交（委托 03-task-queue）
│   ├── orphan_service.rs              # c2/c6: 孤立记录检测+清理
│   ├── disk_usage_service.rs          # c6: 磁盘使用统计
│   └── hash_service.rs                # BLAKE3/SHA256 计算 + 降级策略
│
├── api/models/                        # Axum HTTP 路由（13 handler 文件）
│   ├── mod.rs
│   ├── scan.rs                        # POST /scan + GET /scan/stream + POST /scan/stop
│   ├── list.rs                        # GET /models + GET /models/:id + PATCH + DELETE
│   ├── capabilities.rs                # GET/POST/DELETE /models/:id/capabilities
│   ├── quality_scores.rs              # GET/POST/DELETE /models/:id/quality-scores
│   ├── recommendations.rs             # GET/POST/DELETE /models/:id/recommendations
│   ├── dependencies.rs                # GET/POST/DELETE /models/:id/dependencies + reverse
│   ├── tags.rs                        # GET/POST/DELETE /models/:id/tags + batch-tag
│   ├── recommend.rs                   # GET /models/recommend + cache
│   ├── archive.rs                     # POST archive/restore + GET disk-usage + SSE
│   ├── download.rs                    # POST /models/civitai/download + by-hash
│   ├── orphans.rs                     # GET orphans + POST cleanup
│   └── stats.rs                       # GET /models/stats + duplicates + scan-history
│
├── db/migrations/
│   └── 20260706_09_model_management.sql  # 8 张表 DDL + 索引 + CHECK 约束
│
└── tests/
    └── model_contract_test.rs         # 42 契约测试骨架
```

### 5.2 React 前端 (`src/`)

```
src/
├── pages/
│   └── ModelsPage.tsx                     # B 级模块入口（懒加载）
│
├── components/models/                     # 12 个 UI 组件
│   ├── ModelCard.tsx                      # 模型卡片（网格/列表双模式）
│   ├── ModelDetail.tsx                    # 详情侧边栏（5 Tab）
│   ├── FilterBar.tsx                      # 多维筛选条
│   ├── ScannerDialog.tsx                  # 扫描进度对话框
│   ├── TagPicker.tsx                      # 标签选择器
│   ├── DependencyList.tsx                 # 依赖列表/编辑
│   ├── RecommendPanel.tsx                 # 智能推荐面板
│   ├── ArchiveDialog.tsx                  # 归档对话框
│   ├── DiskUsagePanel.tsx                 # 磁盘使用面板
│   ├── DownloadDialog.tsx                 # 下载对话框
│   ├── JSONViewer.tsx                     # JSON 元数据查看器
│   ├── OrphanList.tsx                     # 孤立记录列表
│   └── __tests__/                         # 组件测试
│
├── hooks/models/                          # 7 个数据 hooks
│   ├── useModelsList.ts
│   ├── useModelDetail.ts
│   ├── useModelMutations.ts
│   ├── useModelScan.ts
│   ├── useRecommend.ts
│   ├── useArchive.ts
│   └── useDownload.ts
│
├── stores/
│   └── modelStore.ts                      # Zustand store
│
└── shared/
    ├── module-registry.tsx                # [修改] 添加 models 条目
    └── events.ts                          # [修改] 添加 MODEL_EVENTS 常量
```

---

## 6. Capabilities 概览（7 capability × 35 task）

| C# | Capability | 功能范围 | Task 数 | 预估工时 |
|----|-----------|---------|:------:|:------:|
| c1 | Data Layer | 8 张表 DDL + 域模型 + 04 兼容性检查 + 路由注册 | 4 (T1-T4) | ~2.0 天 |
| c2 | Scanner | BLAKE3/SHA256 双路径 + 三级跳过 + SSE + 孤儿检测 | 6 (T5-T10) | ~3.0 天 |
| c3 | Detail View | 列表 API (14 params) + 详情 + CRUD + 前端视图 | 6 (T11-T16) | ~2.5 天 |
| c4 | Organization | 5 张子表 CRUD + 标签复用 + 依赖图 + 反向查询 | 7 (T17-T23) | ~3.0 天 |
| c5 | Recommend | 4 步 JOIN 推荐 + moka 缓存 + 前端面板 | 3 (T24-T26) | ~1.5 天 |
| c6 | Cold Storage | 同盘/跨盘归档 + 磁盘使用统计 + 前端对话框 | 5 (T27-T31) | ~2.0 天 |
| c7 | Ecosystem | 03 Capability::ModelDownload + Civitai 下载 + 前端 | 4 (T32-T35) | ~2.0 天 |
| **总计** | | | **35** | **~14-19 天** |

---

## 7. 架构决策

| # | 决策 | 理由 | Ponytail |
|---|------|------|----------|
| D1 | ModelService 作为门面聚合 7 子 service | 避免 API 层散落依赖，统一事务边界和事件发布 | L3: 门面模式 |
| D2 | ScannerService 内部管理 scan_id + 取消令牌 | `tokio::sync::watch` 避免全局状态 | L2: 命令模式 |
| D3 | 推荐缓存使用 `moka::sync::Cache` | SQLite 查询 CPU-bound，同步缓存减少 clone 开销 | L3: ADR-017 |
| D4 | 标签复用 04-tag-system，通过 `category_key` 隔离 | 避免重复造轮子 | L4: 共享契约 |
| D5 | 下载走 03-task-queue `Capability::ModelDownload` | 复用 HTTP Range + SSE + RetryConfig | L4: 复用 |
| D6 | Migration 追加为单文件 | 8 张表属同一模块，确保原子性 | L2: 简单优先 |
| D7 | 前端不实现力导向依赖图（Phase 3） | Phase 1 列表视图足够；力导向需引入 D3（~30KB gzip） | L1: YAGNI |
| D8 | ModelsPage rightPanelComponent Phase 1 即实现 | B 级核心交互（列表→点击→右侧面板） | L3: 接入标准 |

---

## 8. 模块间依赖关系

```
                    ┌──────────────────────┐
                    │ 01-asset-management  │ ← Storage trait 复用
                    │ (平行模块)            │
                    └──────────────────────┘
                              ▲
                              │ 复用 Storage trait
                              │
┌──────────────────┐  ┌──────┴───────┐  ┌──────────────────┐
│ 04-tag-system    │  │ 09-model-    │  │ 03-task-queue    │
│ (复用 tags 主表)  │◀─│ management   │─▶│ (扩展 ModelDown- │
│                  │  │              │  │  load capability) │
└──────────────────┘  └──────┬───────┘  └──────────────────┘
                              │
                              │ 暴露 API
                              ▼
                    ┌──────────────────────┐
                    │ 07-comfyui-integration│ ← 消费模型选择 + 依赖图
                    └──────────────────────┘
                    ┌──────────────────────┐
                    │ modelscope-assistant  │ ← 共享 DB (skill)
                    │ skill                 │
                    └──────────────────────┘
```

---

## 9. 变更目录

| 工件 | 路径 |
|------|------|
| Proposal | [proposal.md](../specs/changes/09-model-management/proposal.md) |
| Design (Plan) | [design.md](../specs/changes/09-model-management/design.md) |
| Tasks | [tasks.md](../specs/changes/09-model-management/tasks.md) |
| Contracts | [contracts/](../specs/changes/09-model-management/contracts/) |
| Prototypes | [prototypes/](../specs/changes/09-model-management/prototypes/) |
| Specs (BDD) | [specs/](../specs/changes/09-model-management/specs/) |
| Completion Report | [completion-report.md](../specs/changes/09-model-management/completion-report.md) |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | DOC SYNC #1 — Plan 阶段知识回流：初始模块文档，7 capability × 35 task，8 张表 DDL 概要，18 REST 端点 + SSE，Workbench B 级接入 |
