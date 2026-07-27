---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
---

# 03-02-model-management — 模型管理

> AIGC Media Desktop 模型管理模块 — 本地 AI 模型资产发现、组织、推荐与生态下载。纯产品规格，无实现细节。

---

## 1. 数据层（C1）

### 1.1 核心表（8 张）

| # | 表名 | 职责 |
|---|------|------|
| 1 | `models` | 模型主表 |
| 2 | `tag_categories` | 标签维度注册 |
| 3 | `capabilities` | 模型能力表 |
| 4 | `quality_scores` | 质量评分表 |
| 5 | `recommendations` | 推荐用途表 |
| 6 | `dependencies` | 依赖关系表 |
| 7 | `model_tags` | 模型-标签关联 |
| 8 | `scan_history` | 扫描历史记录 |

### 1.2 models 表核心字段

```
id              INTEGER PRIMARY KEY AUTOINCREMENT
name            TEXT NOT NULL                    — 模型文件名（不含路径）
model_type      TEXT                            — checkpoint / lora / vae / controlnet / upscaler / embedding / other
model_family    TEXT                            — SD 1.5 / SDXL / FLUX / SD3 / Wan / LLaMA 等
framework       TEXT                            — PyTorch / GGUF / ONNX / CoreML / TensorFlow
file_path       TEXT NOT NULL UNIQUE            — 文件绝对路径
file_size       INTEGER                         — 字节数
blake3_hash     TEXT                            — BLAKE3 hex（64 chars）
sha256_hash     TEXT                            — SHA256 hex（64 chars）
hash_algorithm  TEXT NOT NULL DEFAULT 'blake3'  — blake3 | sha256
rating          INTEGER CHECK(1-5)              — 用户评分
storage         TEXT DEFAULT 'hot'              — hot | cold | external
is_archived     INTEGER DEFAULT 0               — 软标记归档
lifecycle_state TEXT                            — 11 态（见 §7）
schema_version  INTEGER DEFAULT 1
cm_info_path    TEXT                            — 关联 .cm-info.json
preview_image_path TEXT                         — 关联预览图
yaml_path       TEXT                            — 关联 .yaml
aigc_meta       JSON                            — 元数据 JSON
created_at      TEXT DEFAULT (datetime('now'))
updated_at      TEXT DEFAULT (datetime('now'))
```

### 1.3 双列哈希互斥设计

- `blake3_hash` 和 `sha256_hash` **互斥**：有且仅有一个非 NULL
- DB CHECK: `((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))`
- `hash_algorithm` 标识当前使用的算法
- BLAKE3 主路径（快 2-3x），SHA256 降级路径（兼容旧 Civitai 元数据）

### 1.4 tag_categories 预注册

5 个核心维度，启动时 `INSERT OR IGNORE`：

| category_key | 维度 | 说明 |
|-------------|------|------|
| `type` | 模型类型 | checkpoint / lora / vae / ... |
| `family` | 模型家族 | SD 1.5 / SDXL / FLUX / ... |
| `framework` | 推理框架 | PyTorch / GGUF / ONNX / ... |
| `state` | 生命周期状态 | scanned / identified / archived / ... |
| `quality` | 质量评级 | S / A / B / C / D |

### 1.5 CHECK 约束清单

| 表 | 约束 |
|----|------|
| `models` | blake3_hash 与 sha256_hash 互斥；rating 1-5；storage IN (hot, cold, external)；lifecycle_state 11 值校验 |
| `capabilities` | name IN 26 种枚举 |
| `quality_scores` | dimension IN 7 维度枚举；score 0.0-10.0 |
| `dependencies` | relation_type IN (requires, compatible_with) |
| `model_tags` | UNIQUE(model_id, tag_id) |

---

## 2. 扫描入库（C2）

### 2.1 扫描流程

```
用户选择目录 → walkdir 遍历 → 扩展名白名单过滤 → 三级跳过检查
→ BLAKE3 哈希计算 → 写入 models 表 → 进度 SSE 推送
→ 扫描完成 → 清理孤立记录 → 记录 scan_history
```

### 2.2 哈希策略与降级

| 场景 | 策略 |
|------|------|
| 正常 | BLAKE3 主路径，4 路并发 + 50 文件/批 |
| 文件锁 / IO 错误 / 权限不足 / 30s 超时 | 降级为 SHA256 |
| 文件不存在（NotFound） | 报错，不降级 |
| SHA256 也失败 | 跳过该文件，记录错误日志 |

### 2.3 扩展名白名单

```
.safetensors  .ckpt  .pt  .gguf  .bin  .pth
```

覆盖 Stable Diffusion / ComfyUI / LLM / GGUF 主流通用格式。大小写不敏感匹配。

### 2.4 增量扫描与幂等

- 基于 `mtime`（文件修改时间）判断是否需要重新扫描
- `file_path UNIQUE` 约束保证同一文件不重复入库
- 重复扫描同一文件：`ON CONFLICT(file_path) DO UPDATE` 更新元数据
- 扫描完成后自动检测并清理孤立记录（DB 中引用但文件已不存在）

### 2.5 SSE 进度推送

- 实时推送扫描进度：`scanned / total` + 当前文件名
- 事件类型：`model:scan_progress` / `model:scan_completed` / `model:scan_failed`
- 前端 `ScannerDialog` 展示进度条 + 实时文件名

### 2.6 扫描历史

`scan_history` 表记录每次扫描：

| 字段 | 说明 |
|------|------|
| id | 主键 |
| scan_path | 扫描根目录 |
| started_at | 开始时间 |
| finished_at | 结束时间 |
| files_scanned | 扫描文件数 |
| files_new | 新入库数 |
| files_updated | 更新数 |
| files_skipped | 跳过数 |
| files_failed | 失败数 |
| status | completed / failed / cancelled |

---

## 3. 详情视图（C3）

### 3.1 模型详情页

5 个信息区：

| 区域 | 内容 |
|------|------|
| 基础信息 | name / model_type / model_family / framework / file_size / file_path / 哈希值 / storage |
| 评分 | 用户评分（⭐ 1-5） |
| 预览图 | 关联的 preview_image_path，<img> 渲染 + onError fallback |
| 能力标签 | 26 种 capability 枚举（text_to_image / image_to_image / inpainting / tts 等） |
| 质量评分 | 7 维度评分雷达图（overall / image_quality / prompt_following 等） |
| 推荐用途 | 任务描述 + 优先级 |
| 依赖关系 | requires / compatible_with 关系列表 |

### 3.2 标签维度树筛选

- 5 个维度（type / family / framework / state / quality）作为筛选维度
- 维度树展开/折叠，左侧维度过滤 → 右侧列表联动
- 支持手动编辑标签（用户添加 / 删除）

### 3.3 视图模式

3 种视图切换：

| 模式 | 说明 |
|------|------|
| grouped | 按 model_type 分组展示 |
| list | 表格式列表 |
| grid | 卡片网格 |

---

## 4. 元数据组织（C4）

### 4.1 5 类元数据

| 元数据类型 | 说明 | 数据来源 |
|-----------|------|---------|
| capabilities | 26 种能力枚举 | 用户手动 + known-models.yaml 自动 |
| quality_scores | 7 维度评分（0.0-10.0） | 用户手动 |
| recommendations | 推荐用途（任务描述 + 优先级） | 用户手动 |
| dependencies | requires / compatible_with 关系 | 用户手动 + known-models.yaml 自动 |
| tags | 自由标签（关联 01-02-tag-system） | 用户手动 + known-models.yaml 自动 |

### 4.2 批量编辑

- 选中多个模型 → 批量设置 capabilities / tags / quality_scores
- 批量操作支持部分失败（已成功的保留，失败的返回错误列表）

### 4.3 双源写入

`model_tags` 和 `capabilities` 由两个来源写入：
- **用户源**：用户通过 UI 手动编辑
- **known-models 源**：known-models.yaml 启发式识别后自动写入
- 双源不冲突：`scope` 字段区分（`user` / `auto`），自动写入不覆盖用户手动编辑

---

## 5. 智能推荐（C5）

### 5.1 4 步 JOIN SQL

```
Step 1: capabilities 匹配（OR 语义）
  → FROM models JOIN capabilities ON models.id = capabilities.model_id
  → WHERE capabilities.name IN (用户选择的能力列表)

Step 2: quality_scores 多维度过滤
  → JOIN quality_scores ON models.id = quality_scores.model_id
  → WHERE quality_scores.score >= min_score（维度可选）

Step 3: recommendations LIKE 关键词匹配
  → JOIN recommendations ON models.id = recommendations.model_id
  → WHERE recommendations.description LIKE '%关键词%'

Step 4: 排序 + LIMIT
  → ORDER BY models.rating DESC, models.name ASC
  → LIMIT 10
```

### 5.2 依赖完整性注解

每条推荐结果附带依赖状态：
- "已安装依赖: N"（本地 models 表中存在）
- "缺失依赖: M"（known-models.yaml 中有定义但本地不存在）
- known-models.yaml 引用（链接到具体条目）

### 5.3 LRU 缓存

- 容量：100 条
- TTL：1 秒
- 写入失效：任何模型元数据变更自动清空相关缓存
- 实现：moka sync cache

### 5.4 自由输入面板

- 中文 / 英文关键词 LIKE 匹配
- 匹配范围：模型名、描述、推荐用途、标签
- 300ms 防抖

---

## 6. 冷热库归档（C6）

### 6.1 三级存储

| 级别 | 含义 | 说明 |
|------|------|------|
| `hot` | 热库 | 高速 SSD，频繁使用 |
| `cold` | 冷库 | HDD / NAS，归档存储 |
| `external` | 外部 | 外部存储，仅记录路径 |

### 6.2 移动策略

| 场景 | 策略 | 性能 |
|------|------|------|
| 同盘 | `rename`（原子操作） | 瞬间完成 |
| 跨盘 | `copy` + `delete` + tempfile 回滚 | 10GB < 60s |
| 失败 | 删除 tempfile，原文件不变 | — |

### 6.3 软标记 vs 物理归档

- `is_archived`（软标记）：仅标记为归档，文件不移动。从默认列表隐藏。
- `storage`（物理归档）：实际移动文件到 cold_path。is_archived 自动置 1。
- 两者独立：可仅软标记不移动，也可移动后软标记自动跟随。

### 6.4 批量归档

- 支持多选 → 批量移动
- 部分失败不阻塞成功项
- SSE 进度推送（current / total）

### 6.5 磁盘使用可视化

4 个维度统计：

| 维度 | 说明 |
|------|------|
| total | 总磁盘占用 |
| by_storage | 按 hot / cold / external 分组 |
| by_type | 按 model_type 分组 |
| by_storage_and_type | 交叉分组 |

### 6.6 孤儿记录清理

- 检测：models 表中 file_path 指向的文件不存在
- 标记为 `lifecycle_state = 'unreachable'`
- 手动触发清理

---

## 7. 生态下载（C7）

### 7.0 root_path 配置

模型下载根目录通过 `config.toml` 的 `[models]` section 配置：

```
[models]
root_path = "C:/Users/xxx/AppData/Roaming/AIGCMediaDesktop/models"
max_concurrent_downloads = 2
```

- **默认值**：`dirs::data_dir()/AIGCMediaDesktop/models`（平台自适应），退化到 `data/models`
- **运行时读写**：`GET/PUT /api/v1/config/models` 提供持久化修改，重启后生效
- **API 格式**：
  ```
  GET  /api/v1/config/models → { root_path, max_concurrent_downloads }
  PUT  /api/v1/config/models  body: { root_path?, max_concurrent_downloads? }
       → 200 { success, data } | 409 路径不可写
  ```
- **路径规则**：`<root_path>/<model_type>/<base_model>/<filename>` (T22-B 保留)
- **SettingsPage 集成**：`存储与挂载` → `默认模型目录` 字段连通 API，修改即持久化

### 7.1 下载架构

- 输入：Civitai URL
- 委托：00-05-task-queue `Capability::ModelDownload`
- 复用：Worker / SSE 进度推送 / RetryConfig

### 7.2 下载流程

```
提交 URL → 创建 aigc_tasks 任务 → 03 Worker 接管
→ HTTP Range 流式下载 → 流式 BLAKE3 校验
→ 写入磁盘 → INSERT models → 推送事件 → 任务完成
```

### 7.3 下载策略

- max_retries = 3，exponential backoff
- max_concurrent = 2（同一时间最多 2 个下载任务）
- BLAKE3 流式校验（下载完即校验，不额外读盘）

### 7.4 by-hash 匹配（Phase 3 占位）

- `GET /api/v1/models/by-hash/{hash}` — 通过 BLAKE3 或 SHA256 查询模型
- Phase 1 仅占位 API，Phase 3 接入 Civitai/HuggingFace API

---

## 8. 状态机

### 8.1 lifecycle_state 11 态

```
                 ┌──→ unknown
                 │
  unreachable ←──┤
                 │
                 ├──→ scanned ──→ identified ──→ confirmed
                 │       │              │
                 │       └──→ error     └──→ deprecated
                 │                          
                 └──→ broken ──→ manual
                 
  archived（独立于以上，由 is_archived/is_storage 驱动）
```

| 状态 | 触发条件 | 说明 |
|------|---------|------|
| `scanned` | 扫描入库 | 已扫描，基本信息已写入 |
| `identified` | known-models 匹配 | 已识别模型类型/家族/框架 |
| `validated` | 哈希校验通过 | 文件哈希与预期一致 |
| `error` | 扫描/校验失败 | 处理中遇到错误 |
| `broken` | 文件损坏 | 哈希不匹配或文件不可读 |
| `manual` | 手动标记 | 用户手动标记为需人工处理 |
| `confirmed` | 用户确认 | 用户已确认模型信息正确 |
| `deprecated` | 手动标记 | 已弃用，不再推荐 |
| `archived` | 归档操作 | 已归档到冷库 |
| `unknown` | 默认 | 未知状态 |
| `unreachable` | 孤儿检测 | 文件路径不可达 |

### 8.2 UI 行为驱动

| 状态 | 默认列表 | 可操作 |
|------|---------|--------|
| scanned / identified / validated / confirmed | 显示 | 全功能 |
| error / broken / manual | 显示 | 编辑 + 重新扫描 |
| deprecated | 可选显示 | 仅查看 |
| archived / unreachable | 隐藏 | 恢复 / 清理 |
| unknown | 显示 | 识别 + 编辑 |

---

## 9. 7 维度质量评分

| 维度 | 说明 |
|------|------|
| `overall` | 综合评分 |
| `image_quality` | 图像质量（SD / FLUX 等图像模型） |
| `prompt_following` | 提示词遵循度 |
| `voice_naturalness` | 语音自然度（TTS 模型） |
| `community_recognition` | 社区认可度 |
| `creative_diversity` | 创意多样性 |
| `inference_speed` | 推理速度 |

---

## 10. 已知模型种子

### 10.1 known-models.yaml

- 70+ 预定义条目，覆盖面达 80%
- 启发式识别：按文件名 + model_family + BLAKE3/SHA256 匹配
- 自动填充：model_type / model_family / framework / capabilities / dependencies

### 10.2 匹配策略

1. 精确哈希匹配（BLAKE3 或 SHA256）
2. 文件名 + model_family 模糊匹配
3. 未匹配 → 状态保持 `unknown`，用户手动识别

---

## 版本记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-07-22 | v1.0.0 | 初始版本 — 从 09-model-management 迁移至 03-02-model-management |
