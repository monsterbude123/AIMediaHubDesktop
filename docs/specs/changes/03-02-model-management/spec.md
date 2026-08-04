---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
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

## 11. ADDED Requirements（反推自 prototype HTML）

> **变更范围**: 状态机转换条件 / 错误边界 / 持久化语义 / 并发约束 / API 行为 / 持久化 key+配置默认值 — 全部从 `aigc-desktop-ui.design/pages/*.html` 与 `prototypes/*.md` 反推。
> **权威来源**: `models.html` + `model-archive.html` + `model-download.html` + `model-scanner.html` + `scan-progress.html` + `dependency-graph.html` + `recommend-panel.html`

### Requirement: REQ-MODELS-STATE-01 — 11 态 lifecycle_state 转换触发器（C8）

`models.lifecycle_state` 在 11 态之间迁移，每条迁移路径仅由单一事件触发，禁止多源并发写同一行。

#### Scenario: scanned → identified 迁移

- **GIVEN** 模型 `id=42` 当前 `lifecycle_state='scanned'`
- **WHEN** `known_models::match_by_hash(blake3_hash)` 命中一条 `known-models.yaml` 条目
- **THEN** SQL `UPDATE models SET lifecycle_state='identified', model_type=?, model_family=?, framework=? WHERE id=42 AND lifecycle_state='scanned'` 执行
- **AND** 成功 `rows_affected()=1`
- **AND** StatusBadge 从 blue 渐变到 green 500ms

#### Scenario: identified → validated 迁移

- **GIVEN** 模型处于 `identified` 态，文件 BLAKE3 哈希已计算完成
- **WHEN** 后台扫描线程完成 BLAKE3 计算并与 `aigc_meta.expected_blake3` 比对一致
- **THEN** `UPDATE models SET lifecycle_state='validated' WHERE id=? AND lifecycle_state IN ('identified','scanned')` 执行
- **AND** 任何其他 lifecycle_state 写入尝试被 CHECK 约束拒绝

#### Scenario: identified → broken 迁移（哈希不匹配）

- **GIVEN** 模型处于 `identified` 态，重新扫描后 BLAKE3 哈希与 `aigc_meta.expected_blake3` 不匹配
- **WHEN** 扫描结果写入
- **THEN** `lifecycle_state='broken'`
- **AND** StatusBadge 红色 + broken icon
- **AND** 操作按钮变为「编辑 + 重新扫描」

#### Scenario: any → archived 迁移

- **GIVEN** 用户在 ArchiveDialog 完成 7 步归档流程
- **WHEN** 归档 SSE 事件 `model:archive_completed` 到达
- **THEN** `UPDATE models SET storage='cold', is_archived=1, lifecycle_state='archived' WHERE id IN (...)` 执行
- **AND** 默认列表立即隐藏该卡片（StatusBadge 灰色 + opacity 降低 300ms + shrink 后移除）

#### Scenario: any → unreachable 迁移（孤儿检测）

- **GIVEN** 模型 `file_path` 指向的文件被外部删除
- **WHEN** 用户手动触发孤儿检测 或 下次扫描任务启动
- **THEN** `UPDATE models SET lifecycle_state='unreachable' WHERE id=? AND file_path NOT EXISTS`
- **AND** 从默认列表隐藏，操作按钮仅保留「清理」

#### Scenario: 非法迁移被 CHECK 约束拒绝

- **GIVEN** 模型处于 `archived` 态
- **WHEN** 尝试 `UPDATE models SET lifecycle_state='confirmed' WHERE id=?`
- **THEN** SQLite CHECK 约束触发
- **AND** 写入失败并返回 `AppError::Validation`
- **AND** 调用方需先 unarchive 后才能写入其他态

### Requirement: REQ-MODELS-ERR-01 — 错误边界与降级矩阵（C1+C2+C7）

5 类错误场景（扫描/下载/归档/路径/网络）必须按降级矩阵处理，每条都有明确的恢复路径与 UI 反馈。

#### Scenario: 扫描目录不存在

- **GIVEN** 用户在 ScannerDialog 输入路径 `D:\NonExistent`
- **WHEN** 后端 `walkdir` 返回 `NotFound`
- **THEN** Toast 弹出 "目录不存在: D:\NonExistent"
- **AND** 扫描继续遍历其他已配置路径（不阻塞）
- **AND** StatGrid.failed 计数器 +1
- **AND** DegradedStats 记录失败原因 "NotFound"

#### Scenario: BLAKE3 降级到 SHA256

- **GIVEN** 单文件 BLAKE3 计算触发 IO Error / Timeout(>30s) / Permission denied
- **WHEN** 后端捕获到 `blake3::Error::IoError` 或超时
- **THEN** 自动降级为 SHA256 计算
- **AND** DegradedStats.degraded_count +1
- **AND** `hash_algorithm='sha256'`，`sha256_hash` 写入
- **AND** ScannerDialog 显示琥珀色提示 "哈希降级: N 个文件"

#### Scenario: BLAKE3 + SHA256 双失败

- **GIVEN** 单文件 BLAKE3 失败后 SHA256 也失败
- **WHEN** 后端返回 `Err(io_err)` 两次
- **THEN** 该文件跳过，StatGrid.failed +1
- **AND** 错误日志写入 `tracing::warn!(file_path, "hash compute failed: both blake3 and sha256")`
- **AND** 该文件不入库，`lifecycle_state` 不变

#### Scenario: 下载 BLAKE3 校验失败

- **GIVEN** 下载完成后 BLAKE3 哈希与服务端声明值不一致
- **WHEN** 流式校验检测到 mismatch
- **THEN** 删除已下载的临时文件
- **AND** 重试（最多 3 次，exponential backoff 1s/2s/4s）
- **AND** 3 次均失败 → 任务标记 failed + Toast "哈希校验不匹配"

#### Scenario: 下载 ENOSPC

- **GIVEN** 下载到 80% 时目标磁盘 `ENOSPC`
- **WHEN** `tokio::fs::write` 返回 `Err(ENOSPC)`
- **THEN** 中断下载任务
- **AND** 清理 `.tmp` 临时文件
- **AND** Toast "磁盘空间不足，请清理后重试"
- **AND** 任务状态置 failed，BottomPanel 任务队列显示失败状态

#### Scenario: 归档跨盘 ENOSPC

- **GIVEN** 跨盘归档进行中，目标磁盘空间不足
- **WHEN** `copy_file_range` 返回 `ENOSPC`
- **THEN** ArchiveDialog 切换到 ErrorPage
- **AND** 显示 "目标磁盘空间不足，需要 {所需}，可用 {可用}"
- **AND** 删除 tempfile，源文件保持原位（原子回滚）
- **AND** 归档任务标记 partial，该模型 `storage` 不变

#### Scenario: 归档源文件被锁（Windows）

- **GIVEN** Windows 下源文件被其他进程独占占用
- **WHEN** `rename` 返回 `PermissionDenied`（Windows ERROR_SHARING_VIOLATION）
- **THEN** 该模型跳过
- **AND** 错误列表显示 "文件被占用"
- **AND** 其他模型继续归档（不阻塞）

#### Scenario: 并发扫描 + 下载 SSE 隔离

- **GIVEN** 扫描任务 SSE 连接与下载任务 SSE 连接同时活跃
- **WHEN** 两个 SSE 事件同时到达
- **THEN** BottomPanel 按任务类型分段（扫描段 / 下载段）
- **AND** 两条 SSE 独立维护，互不干扰
- **AND** 一条断开不影响另一条

### Requirement: REQ-MODELS-STORE-01 — 持久化 key 与默认值（C3+C5）

`modelsStore`（Zustand persist）持久化视图模式/筛选/排序/搜索条件，key 固定且 localStorage 不可用时降级内存。

#### Scenario: localStorage 持久化 4 类视图状态

- **GIVEN** 用户切换视图模式 `view='civitai'`，筛选 `filter='lora'`，排序 `sort='rating desc'`，搜索 `search='realistic'`
- **WHEN** Zustand `persist` 中间件触发
- **THEN** 4 字段写入 `localStorage`，key 硬编码为 `aigc-models-store-v1`
- **AND** 写入 JSON Schema `{view, filter, sort, search, selectedIds, viewLayout}` 仅包含视图类字段（不包含模型数据集本身）

#### Scenario: localStorage 不可用降级内存

- **GIVEN** 用户在 Safari 隐私模式或 localStorage 配额超限
- **WHEN** `JSON.stringify(state)` 抛错或 `setItem` 失败
- **THEN** Zustand persist 中间件捕获错误并 warn
- **AND** 状态保留在内存中
- **AND** 应用不崩溃（INV-STORE-02 兼容）

#### Scenario: 配置默认值

- **GIVEN** 首次访问模型管理模块
- **WHEN** `modelsStore` 初始化
- **THEN** `view='local'`（默认本地模型）
- **AND** `layout='grid'`（默认 4 列网格）
- **AND** `filter='all'`（无类型筛选）
- **AND** `sort={field: 'name', order: 'asc'}`（默认名称升序）
- **AND** `search=''`（空字符串）
- **AND** `selectedIds=[]`（无选中）

#### Scenario: 重载后恢复筛选条件

- **GIVEN** 用户上次设置 `filter='lora'` + `search='realistic'`
- **WHEN** 用户刷新页面或重启应用
- **THEN** `modelsStore` 从 localStorage 反序列化
- **AND** 列表首次渲染即应用 `filter='lora'` 与 `search='realistic'` 的服务端分页查询
- **AND** ModelGrid 仅显示 LoRA 类型且文件名含 "realistic" 的模型

### Requirement: REQ-MODELS-SEARCH-01 — 搜索防抖与去抖取消（C3+C5）

搜索输入采用 300ms 防抖 + AbortController 取消上次请求，避免竞态写入。

#### Scenario: 300ms 防抖触发查询

- **GIVEN** 用户在 SearchInput 连续输入 "real"、"reali"、"realis"、"realist"、"realisti"、"realistic"
- **WHEN** 每次 keystroke
- **THEN** 前端 timer 重置（300ms 计时重新开始）
- **AND** 6 次 keystroke 后稳定 300ms 触发 1 次查询请求
- **AND** 网络面板只看到 1 次 `/api/models?q=realistic` 请求

#### Scenario: AbortController 取消竞态请求

- **GIVEN** 前一次搜索请求 `/api/models?q=real` 仍在 pending
- **WHEN** 用户继续输入触发新请求 `/api/models?q=realistic`
- **THEN** 前一次请求调用 `AbortController.abort()` 取消
- **AND** `fetch` 抛 `AbortError`，store 不更新 `isLoading=false`
- **AND** 仅最新请求的响应写入 store

#### Scenario: 搜索框清空触发全量

- **GIVEN** 当前 `search='realistic'` 已生效
- **WHEN** 用户清空搜索框
- **THEN** 300ms 防抖后触发 `search=''` 的查询
- **AND** 服务端返回全量（受其他筛选条件约束）

#### Scenario: NFC 归一化匹配

- **GIVEN** 文件名含 Unicode 组合字符（如 "café" 写作 "cafe\u0301"）
- **WHEN** 用户搜索 "cafe"
- **THEN** 前端 `query.trim().normalize('NFC')` 后发送
- **AND** 服务端 SQL `WHERE name LIKE ? COLLATE NOCASE` 命中 NFC 归一化后的文件名

### Requirement: REQ-MODELS-DOWNLOAD-01 — 下载并发与限流（C7）

`max_concurrent_downloads` 默认 2，额外任务进入排队状态，超出后由 00-05-task-queue 统一调度。

#### Scenario: 默认并发 2

- **GIVEN** 用户同时提交 3 个 Civitai 下载任务
- **WHEN** 00-05-task-queue 接收任务
- **THEN** 前 2 个任务进入 `running` 态，立即开始 HTTP Range 下载
- **AND** 第 3 个任务进入 `queued` 态，BottomPanel 显示 "排队中 — 等待前序任务"
- **AND** 任意 running 任务完成后，queued 任务晋升为 running

#### Scenario: 暂停与恢复

- **GIVEN** 下载任务 `task_id=7` 处于 running 态
- **WHEN** 用户点击「暂停」按钮
- **THEN** 调用 `POST /api/tasks/7/pause`
- **AND** HTTP Range 连接断开
- **AND** `.tmp` 临时文件保留（含已下载字节）
- **AND** BottomPanel 任务状态切换为 paused

#### Scenario: 暂停后恢复下载（断点续传）

- **GIVEN** 下载任务处于 paused 态，`.tmp` 文件大小 2.3GB，总大小 3.4GB
- **WHEN** 用户点击「恢复」
- **THEN** 调用 `POST /api/tasks/7/resume`
- **AND** HTTP Range 请求 `Range: bytes=2469608448-` 从断点继续
- **AND** `.tmp` 文件追加（不重头下载）

#### Scenario: BLAKE3 流式校验

- **GIVEN** 下载过程中已写入 2.3GB 到 `.tmp`
- **WHEN** 流式校验线程并行读取已写入字节
- **THEN** `blake3::Hasher` 增量更新
- **AND** 下载完成后立即得到最终哈希
- **AND** 与 Civitai 声明值不一致 → 触发重试

### Requirement: REQ-MODELS-SCAN-01 — 扫描并发与哈希降级（C2）

扫描 4 路并发 + 50 文件/批，BLAKE3 失败降级 SHA256，记录到 scan_history。

#### Scenario: 4 路并发 + 50 文件/批

- **GIVEN** 扫描目录共 200 个候选文件
- **WHEN** 扫描线程启动
- **THEN** Tokio spawn 4 个 worker 协程，每个 worker 串行处理一个 batch
- **AND** 4 个 batch 同时运行，每批 50 文件
- **AND** 200 文件分 4 批完成，总耗时约等于单批耗时

#### Scenario: 哈希降级计数

- **GIVEN** 172 文件扫描中 3 个 BLAKE3 失败
- **WHEN** 扫描线程捕获 `Err(io_err)`
- **THEN** 这 3 个文件降级为 SHA256 计算
- **AND** ScannerDialog 顶部 DegradedStats 显示 "哈希降级: 3 个文件 (BLAKE3 失败, 已回退 SHA256)"
- **AND** StatGrid.skipped 不变（降级不算跳过），failed 计数包含双失败文件

#### Scenario: 扫描完成写入 scan_history

- **GIVEN** 扫描结束，总 200 文件
- **WHEN** 扫描服务发送 `model:scan_completed` SSE 事件
- **THEN** INSERT `scan_history` 一行 `{scan_path, started_at, finished_at, files_scanned: 200, files_new: 23, files_updated: 5, files_skipped: 170, files_failed: 2, status: 'completed'}`
- **AND** 扫描历史可在 SettingsPage 查看最近 10 次扫描

#### Scenario: 扫描取消后保留已扫描文件

- **GIVEN** 扫描到 107/172 文件时用户点击「取消」
- **WHEN** `POST /api/models/scan/cancel` 触发
- **AND** SSE 连接断开，4 worker 协程收到 `tokio::sync::CancellationToken`
- **THEN** 已入库的 23 个文件保留
- **AND** scan_history 新增一行 `status='cancelled'`
- **AND** ScannerDialog 关闭

#### Scenario: 增量扫描幂等

- **GIVEN** 文件 `D:\models\foo.safetensors` 已扫描入库（`updated_at` 已知）
- **WHEN** 重新触发扫描
- **AND** 文件 mtime 未变
- **THEN** 跳过该文件（不重算哈希）
- **AND** StatGrid.skipped +1
- **AND** 数据库无 UPDATE 操作

### Requirement: REQ-MODELS-ARCHIVE-01 — 冷热归档 7 步流程与同/跨盘策略（C6）

归档操作按 7 步 checklist 执行，同盘 `rename` 原子操作，跨盘 `copy+delete+tempfile` 原子回滚。

#### Scenario: 同盘归档（rename）

- **GIVEN** 源文件在 `C:\Models\`（SSD），目标在 `C:\Models\Archive\`（同盘）
- **WHEN** 归档执行
- **THEN** Step 1: `tokio::fs::metadata(src)` 验证存在
- **AND** Step 2: `tokio::fs::create_dir_all(dst)` 创建目标目录
- **AND** Step 3: `tokio::fs::rename(src, dst)` 原子操作（瞬间完成）
- **AND** Step 4: 跳过哈希校验（同盘 rename 无数据移动）
- **AND** Step 5: `UPDATE models SET storage='cold', is_archived=1 WHERE id=?`
- **AND** Step 6: 跳过（rename 不需要）
- **AND** Step 7: SSE `model:archive_completed` 事件推送

#### Scenario: 跨盘归档（copy+delete）

- **GIVEN** 源文件在 `C:\Models\`（SSD），目标在 `E:\Archive\`（HDD）
- **WHEN** 归档执行
- **THEN** Step 1: 验证源文件
- **AND** Step 2: 创建目标目录
- **AND** Step 3: `tokio::fs::copy(src, dst_tmp)` 写入 `.tmp` 文件，CRC32 实时校验
- **AND** Step 4: BLAKE3/SHA256 校验目标文件
- **AND** Step 5: `UPDATE models SET storage='cold', file_path=dst` 更新路径
- **AND** Step 6: `tokio::fs::remove_file(src)` 删除源
- **AND** Step 7: SSE 完成事件

#### Scenario: 跨盘归档中断原子回滚

- **GIVEN** 跨盘归档到 80%，应用崩溃或用户取消
- **WHEN** `Worker` 进程异常退出
- **THEN** 启动时扫描 `.tmp` 文件残留并删除
- **AND** 源文件 `src` 保持原位（未删除）
- **AND** 数据库 `storage` 不变（事务回滚）
- **AND** 用户重新触发归档可继续

#### Scenario: 部分失败不阻塞成功项

- **GIVEN** 批量归档 5 个模型，3 个成功，2 个失败（ENOSPC）
- **WHEN** 7 步流程逐个执行
- **THEN** 成功 3 个 `storage='cold'`
- **AND** 失败 2 个 `storage` 不变，返回错误列表
- **AND** ArchiveDialog 显示 partial 状态
- **AND** 已成功项 SSE 推送成功事件

#### Scenario: 磁盘使用 4 维度统计

- **GIVEN** 归档完成后
- **WHEN** 用户打开 DiskUsagePanel
- **THEN** 展示 4 个维度: total / by_storage / by_type / by_storage_and_type
- **AND** 每个维度返回 `[{label, bytes, percent}]`
- **AND** SSD 387.2 / 512 GB + HDD 1.2 / 4 TB 实时更新

### Requirement: REQ-MODELS-GRAPH-01 — 依赖图节点/边/循环检测（C5+C8）

依赖图渲染 ≥10 节点力导向布局，4 种边类型，自循环检测实时告警。

#### Scenario: 力导向图渲染

- **GIVEN** `dependencies` 表含 ≥10 节点 + ≥18 关系
- **WHEN** DependencyGraph 组件挂载
- **THEN** d3-force 模拟启动
- **AND** 节点按 model_type 着色（Checkpoint=绿、LoRA=蓝、VAE=琥珀、ControlNet=紫）
- **AND** 边按 relation_type 渲染（requires=实线、compatible_with=虚线、variant_of=点线、self-loop=红色弧线）

#### Scenario: 4 种边类型渲染

- **GIVEN** 节点 A→B（requires）、A→C（compatible_with）、A→D（variant_of）、E→E（自循环）
- **WHEN** 图渲染
- **THEN** A→B 实线灰 `var(--aigc-muted-foreground)` width 1.5
- **AND** A→C 虚线蓝 `var(--aigc-state-info)` stroke-dasharray="6,4"
- **AND** A→D 点线琥珀 `var(--aigc-state-warning)` stroke-dasharray="2,4"
- **AND** E→E 自循环红色 `var(--aigc-state-error)` 弧线 + "self-loop" 文字

#### Scenario: 自循环检测开关

- **GIVEN** 自循环检测 toggle 默认开启
- **WHEN** 检测算法扫描依赖图
- **THEN** 检测到节点 E 存在 `E→E` 自循环
- **AND** E 节点外围显示红色脉冲圆环
- **AND** RightPanel 警告区显示 "sdxl_vae 存在自循环依赖"
- **AND** StatusBar 实时显示 "12 节点 / 18 关系 / 1 自循环"

#### Scenario: 节点搜索定位

- **GIVEN** 图包含 ≥12 节点
- **WHEN** 用户在搜索框输入 "dream"
- **THEN** 300ms 防抖触发
- **AND** 匹配的节点高亮（其他节点 opacity 降低到 0.3）
- **AND** 图自动 pan 到首个匹配节点中心

#### Scenario: 缩放控制

- **GIVEN** 图初始缩放 100%
- **WHEN** 用户点击「+」按钮
- **THEN** 缩放递增 25%，最大 200%
- **AND** StatusBar 显示当前缩放百分比

### Requirement: REQ-MODELS-RECOMMEND-01 — 智能推荐 4 步 JOIN + LRU 缓存（C5）

推荐 Top10 按 4 步 JOIN SQL 排序，LRU cache 100 条 / 1s TTL，元数据变更自动失效。

#### Scenario: 4 步 JOIN 查询

- **GIVEN** 用户选择 capability chips `人像生成` + `超分辨率`，输入关键词 "写实"
- **WHEN** 300ms 防抖后触发 `POST /api/models/recommend`
- **THEN** SQL Step 1: `SELECT DISTINCT m.* FROM models m JOIN capabilities c ON m.id=c.model_id WHERE c.name IN ('人像生成','超分辨率')`
- **AND** SQL Step 2: `JOIN quality_scores q ON m.id=q.model_id WHERE q.dimension='overall' AND q.score >= 7.0`
- **AND** SQL Step 3: `JOIN recommendations r ON m.id=r.model_id WHERE r.description LIKE '%写实%'`
- **AND** SQL Step 4: `ORDER BY m.rating DESC, m.name ASC LIMIT 10`

#### Scenario: Top10 + 依赖注解

- **GIVEN** 查询返回 50 条候选
- **WHEN** 排序 + LIMIT 10
- **THEN** 列表渲染 10 条结果
- **AND** 每条结果标注 "需要: VAE, CLIP" 依赖
- **AND** "VAE (缺失)" 红色 error 标注
- **AND** "已安装"/"未安装" chip 标注

#### Scenario: LRU 缓存命中

- **GIVEN** 同一查询条件首次执行，缓存 miss
- **WHEN** 第二次相同查询 1s 内到达
- **THEN** 直接返回缓存结果
- **AND** 跳过 SQL 查询
- **AND** 响应延迟 < 5ms

#### Scenario: 元数据变更清空缓存

- **GIVEN** 用户编辑某模型 rating 1→5
- **WHEN** `PUT /api/models/{id}/rating` 成功
- **THEN** `recommend_cache.invalidate_all()` 调用
- **AND** 下次推荐查询重新走 SQL

#### Scenario: 自由输入关键词 LIKE 匹配

- **GIVEN** 用户输入中文 "我想生成写实风格的人像" + capability chips 留空
- **WHEN** 查询触发
- **THEN** SQL `WHERE (m.name LIKE ? OR r.description LIKE ? OR t.tag_name LIKE ?) AND m.is_archived=0`
- **AND** 参数 `["%我想生成写实风格的人像%", "%我想生成写实风格的人像%", "%我想生成写实风格的人像%"]`
- **AND** 命中含此关键词的模型名或推荐用途或标签

#### Scenario: 缓存容量上限 100

- **GIVEN** LRU cache 已存 100 条不同查询
- **WHEN** 第 101 条新查询到达
- **THEN** 最久未使用的条目被驱逐
- **AND** cache size 维持 100

---
## 版本记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-07-22 | v1.0.0 | 初始版本 — 从 09-model-management 迁移至 03-02-model-management |
