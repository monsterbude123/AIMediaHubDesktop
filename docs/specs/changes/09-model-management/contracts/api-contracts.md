# 09-model-management — API Contracts

> **版本**: v1.0 | **日期**: 2026-07-06
> **Base URL**: `http://127.0.0.1:18080/api/v1`
> **来源**: c2-c7 capability spec §API Contract + design.md §9
> **复用的外部端点**: `GET /api/v1/aigc/stream/:id`（03-task-queue SSE）、`GET /api/v1/tags?category=model_tag`（04-tag-system）

---

## 1. 端点索引

| # | Method | Path | Capability | 说明 |
|---|--------|------|-----------|------|
| 1 | `POST` | `/models/scan` | c2 | 启动扫描 |
| 2 | `GET` | `/models/scan/stream` | c2 | SSE 扫描进度 |
| 3 | `POST` | `/models/scan/stop` | c2 | 停止扫描 |
| 4 | `GET` | `/scan-history` | c2 | 扫描历史 |
| 5 | `GET` | `/models/orphans` | c2/c6 | 孤立记录列表 |
| 6 | `POST` | `/models/orphans/cleanup` | c2/c6 | 清理孤立记录 |
| 7 | `GET` | `/models` | c3 | 模型列表（多维筛选） |
| 8 | `GET` | `/models/:id` | c3 | 模型详情 |
| 9 | `PATCH` | `/models/:id` | c3/c4 | 编辑元数据 |
| 10 | `DELETE` | `/models/:id` | c3 | 软删除（3s 解锁） |
| 11 | `POST` | `/models/:id/confirm-delete` | c3 | 确认删除 |
| 12 | `POST` | `/models/:id/cancel-delete` | c3 | 取消删除 |
| 13 | `GET` | `/models/:id/raw-json` | c3 | JSON 元数据 |
| 14 | `GET` | `/models/:id/capabilities` | c4 | 能力列表 |
| 15 | `POST` | `/models/:id/capabilities` | c4 | 添加能力 |
| 16 | `DELETE` | `/models/:id/capabilities/:capId` | c4 | 删除能力 |
| 17 | `GET` | `/models/:id/quality-scores` | c4 | 评分列表 |
| 18 | `POST` | `/models/:id/quality-scores` | c4 | 添加评分 |
| 19 | `DELETE` | `/models/:id/quality-scores/:scoreId` | c4 | 删除评分 |
| 20 | `GET` | `/models/:id/recommendations` | c4 | 推荐用途列表 |
| 21 | `POST` | `/models/:id/recommendations` | c4 | 添加推荐用途 |
| 22 | `DELETE` | `/models/:id/recommendations/:recId` | c4 | 删除推荐用途 |
| 23 | `GET` | `/models/:id/dependencies` | c4 | 依赖列表 |
| 24 | `POST` | `/models/:id/dependencies` | c4 | 添加依赖 |
| 25 | `DELETE` | `/models/:id/dependencies/:depId` | c4 | 删除依赖 |
| 26 | `GET` | `/models/:id/reverse-dependencies` | c4 | 反向依赖查询 |
| 27 | `GET` | `/models/:id/tags` | c4 | 模型标签列表 |
| 28 | `POST` | `/models/:id/tags` | c4 | 添加标签 |
| 29 | `DELETE` | `/models/:id/tags/:tagId` | c4 | 删除标签 |
| 30 | `POST` | `/models/batch-tag` | c4 | 批量打标 |
| 31 | `GET` | `/models/recommend` | c5 | 智能推荐 |
| 32 | `GET` | `/models/recommend/cache-stats` | c5 | 推荐缓存统计 |
| 33 | `DELETE` | `/models/recommend/cache` | c5 | 清除推荐缓存 |
| 34 | `POST` | `/models/:id/archive` | c6 | 归档模型 |
| 35 | `POST` | `/models/:id/restore` | c6 | 恢复模型 |
| 36 | `POST` | `/models/archive` | c6 | 批量归档 |
| 37 | `GET` | `/disk-usage` | c6 | 磁盘使用统计 |
| 38 | `GET` | `/events/archive` | c6 | SSE 归档进度 |
| 39 | `POST` | `/models/civitai/download` | c7 | 下载提交 |
| 40 | `GET` | `/models/civitai/by-hash/:blake3` | c7 | by-hash 占位 |
| 41 | `GET` | `/models/by-hash/:hash` | c7 | 跨平台 by-hash 查询 |

---

## 2. c2 Scanner 端点

### 2.1 `POST /api/v1/models/scan` — 启动扫描

**Request**:
```json
{
  "paths": ["D:\\AIGC\\models\\hot"],
  "compute_hash": true
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `paths` | `string[]` | ✅ | 扫描路径列表（至少 1 个） |
| `compute_hash` | `bool` | 否 | 默认 `true`，是否计算 hash |

**Response 202**:
```json
{
  "data": {
    "scan_id": "scan-20260706-001"
  },
  "status": "accepted"
}
```

**Response 400** — `paths` 为空:
```json
{
  "error": { "code": 902002, "message": "paths must not be empty" }
}
```

**Response 409** — 已有扫描进行中:
```json
{
  "error": { "code": 902001, "message": "scan already in progress" }
}
```

### 2.2 `GET /api/v1/models/scan/stream` — SSE 扫描进度

**SSE 事件格式**:

```
event: progress
data: {"scan_id":"scan-001","current":423,"total":1000,"current_file":"/path/xxx.safetensors","hash_algorithm":"blake3","elapsed_sec":12.3}

event: complete
data: {"scan_id":"scan-001","status":"completed","scanned":1000,"added":50,"updated":5,"skipped":945,"duration_sec":45.2,"blake3_count":48,"sha256_count":2}

event: stopped
data: {"scan_id":"scan-001","status":"stopped","scanned":300,"partial":true}

event: error
data: {"scan_id":"scan-001","error":"hot_path not accessible","error_code":902006}

: heartbeat
```

### 2.3 `POST /api/v1/models/scan/stop` — 停止扫描

**Request**: `{ "scan_id": "scan-001" }`

**Response 200**:
```json
{ "data": { "status": "stopping" } }
```

**Response 404** — scan_id 不存在:
```json
{ "error": { "code": 902007, "message": "scan_id not found" } }
```

### 2.4 `GET /api/v1/scan-history` — 扫描历史

**Query**: `page` (默认 1), `page_size` (默认 20, max 100)

**Response 200**:
```json
{
  "data": {
    "items": [
      {
        "id": 1,
        "scanned_at": "2026-07-06T10:23:00Z",
        "models_found": 100,
        "models_added": 100,
        "models_removed": 0,
        "models_updated": 0,
        "models_skipped": 0,
        "duration_sec": 12.3,
        "trigger_source": "manual",
        "scan_paths": ["D:\\AIGC\\models\\hot"],
        "error": null
      }
    ],
    "total": 5,
    "page": 1,
    "page_size": 20
  }
}
```

### 2.5 `GET /api/v1/models/orphans` — 孤立记录列表

**Query**: `page`, `page_size`

**Response 200**:
```json
{
  "data": {
    "items": [{ "id": 42, "name": "...", "file_path": "..." }],
    "total": 10
  }
}
```

### 2.6 `POST /api/v1/models/orphans/cleanup` — 清理孤立记录

**Request**: `{ "ids": [42, 43] }`

**Response 200**:
```json
{ "data": { "deleted_count": 2 } }
```

**Response 400** — 未确认:
```json
{ "error": { "code": 906009, "message": "orphan cleanup requires confirmation" } }
```

---

## 3. c3 Detail View 端点

### 3.1 `GET /api/v1/models` — 模型列表

**Query 参数**:

| 参数 | 类型 | 范围 | 默认 | 说明 |
|------|------|------|------|------|
| `type` | string | checkpoint/lora/vae/tts/llm/embedding/upscaler/controlnet/ipadapter | — | 模型类型 |
| `family` | string | sdxl/flux.1/wan2.1/... | — | 模型家族（逗号分隔=OR） |
| `capability` | string | 见 capability 枚举 | — | 能力过滤 |
| `storage` | string | hot/cold/external | — | 存储位置 |
| `framework` | string | diffusers/comfyui/... | — | 框架 |
| `keyword` | string | — | — | LIKE %keyword%（name + description） |
| `tag_ids` | string | 逗号分隔数字 | — | 标签 ID 列表 |
| `tag_mode` | string | all/any | any | 标签匹配模式 |
| `favorited` | bool | — | — | 仅收藏 |
| `is_archived` | bool | — | — | 含归档（默认隐藏） |
| `page` | int | ≥1 | 1 | 页码 |
| `page_size` | int | [1, 100] | 20 | 每页条数 |
| `sort_by` | string | name/created_at/updated_at/file_size/rating | created_at | 排序字段 |
| `sort_order` | string | asc/desc | desc | 排序方向 |

**Response 200**:
```json
{
  "data": {
    "items": [
      {
        "id": 1,
        "name": "SDXL-1.0-base",
        "file_path": "D:\\AIGC\\models\\hot\\SDXL-1.0-base.safetensors",
        "file_size": 6940000000,
        "model_type": "checkpoint",
        "model_family": "sdxl",
        "framework": "diffusers",
        "storage": "hot",
        "is_archived": false,
        "is_favorite": true,
        "rating": 4.5,
        "description": "SDXL 1.0 base model",
        "last_scanned_at": "2026-07-06T10:23:00Z",
        "created_at": "2026-07-06T10:23:00Z",
        "hash_algorithm": "blake3",
        "lifecycle_state": "identified",
        "capabilities": ["text_to_image", "image_to_image", "inpainting"],
        "tags": [{ "id": 17, "name": "写实", "color": "#FF6B6B" }]
      }
    ],
    "total": 1000,
    "page": 1,
    "page_size": 20
  }
}
```

**Response 400** — 参数非法:
```json
{
  "error": { "code": 903002, "message": "page_size must be in [1, 100]" }
}
```

```json
{
  "error": { "code": 903003, "message": "invalid sort_by: 'unknown', allowed: name, created_at, updated_at, file_size, rating" }
}
```

### 3.2 `GET /api/v1/models/:id` — 模型详情

**Response 200**:
```json
{
  "data": {
    "id": 42,
    "name": "SDXL-1.0-base",
    "file_path": "D:\\AIGC\\models\\hot\\SDXL-1.0-base.safetensors",
    "file_size": 6940000000,
    "model_type": "checkpoint",
    "model_family": "sdxl",
    "framework": "diffusers",
    "storage": "hot",
    "is_archived": false,
    "is_favorite": true,
    "rating": 4.5,
    "description": "SDXL 1.0 base model",
    "blake3_hash": "a1b2c3d4e5f6...",
    "sha256_hash": null,
    "hash_algorithm": "blake3",
    "hash_computed_at": "2026-07-06T10:23:00Z",
    "source": "local_scan",
    "civitai_model_id": "12345",
    "civitai_version_id": "67890",
    "huggingface_repo_id": null,
    "modelscope_model_id": null,
    "lifecycle_state": "identified",
    "last_scanned_at": "2026-07-06T10:23:00Z",
    "created_at": "2026-07-06T09:00:00Z",
    "updated_at": "2026-07-06T10:23:00Z",
    "capabilities": [
      { "id": 1, "capability": "text_to_image", "confidence": 1.0 },
      { "id": 2, "capability": "image_to_image", "confidence": 0.9 }
    ],
    "quality_scores": [
      { "id": 1, "dimension": "overall", "score": 4.5, "source": "known_models" },
      { "id": 2, "dimension": "image_quality", "score": 5.0, "source": "manual" }
    ],
    "recommendations": [
      { "id": 1, "task": "写实人像", "description": "适合生成真实人像", "priority": 10 }
    ],
    "dependencies_required": [
      { "id": 1, "depends_on_id": 10, "name": "SDXL-VAE", "relation_type": "requires", "is_required": true, "installed": true }
    ],
    "dependencies_compatible": [
      { "id": 2, "depends_on_id": 20, "name": "SDXL-ControlNet", "relation_type": "compatible_with", "is_required": false, "installed": false }
    ],
    "tags": [
      { "id": 17, "name": "写实", "scope": "user", "color": "#FF6B6B", "category_key": "model_tag" }
    ],
    "previews": []
  }
}
```

**Response 404**:
```json
{ "error": { "code": 903001, "message": "model not found" } }
```

### 3.3 `PATCH /api/v1/models/:id` — 编辑元数据

**Request** (所有字段可选):
```json
{
  "name": "SDXL-1.0-base-别名",
  "description": "主力 base model",
  "rating": 4.5,
  "is_favorite": true,
  "is_archived": false,
  "storage": "external",
  "model_type": "checkpoint",
  "model_family": "sdxl",
  "framework": "diffusers",
  "lifecycle_state": "identified"
}
```

**Response 200**:
```json
{ "data": { "updated": true } }
```

**Response 404**:
```json
{ "error": { "code": 903001, "message": "model not found" } }
```

### 3.4 `DELETE /api/v1/models/:id` — 软删除

**Response 200**:
```json
{
  "data": {
    "status": "pending_delete",
    "unlock_at": "2026-07-06T10:24:03Z"
  }
}
```

### 3.5 `POST /api/v1/models/:id/confirm-delete` — 确认删除

**Response 200**:
```json
{ "data": { "deleted": true } }
```

**Response 400** — 超时:
```json
{ "error": { "code": 903005, "message": "delete confirmation window expired" } }
```

### 3.6 `POST /api/v1/models/:id/cancel-delete` — 取消删除

**Response 200**:
```json
{ "data": { "is_archived": true } }
```

### 3.7 `GET /api/v1/models/:id/raw-json` — JSON 元数据

**Response 200**:
```json
{
  "data": {
    "raw_json": "{\"id\":42,\"name\":\"...\",\"aigc_meta\":{...}}"
  }
}
```

---

## 4. c4 Organization 端点

### 4.1 Capabilities CRUD

#### `GET /api/v1/models/:id/capabilities`

**Response 200**:
```json
{
  "data": [
    { "id": 1, "model_id": 42, "capability": "text_to_image", "confidence": 1.0 }
  ]
}
```

#### `POST /api/v1/models/:id/capabilities`

**Request**:
```json
{ "capability": "tts", "confidence": 0.9 }
```

**Response 201**:
```json
{
  "data": { "id": 100, "model_id": 42, "capability": "tts", "confidence": 0.9 }
}
```

**Response 409** — UNIQUE 冲突:
```json
{ "error": { "code": 904003, "message": "capability already exists for this model" } }
```

#### `DELETE /api/v1/models/:id/capabilities/:capId`

**Response 200**: `{ "data": { "deleted": true } }`

### 4.2 Quality Scores CRUD

#### `POST /api/v1/models/:id/quality-scores`

**Request**:
```json
{ "dimension": "image_quality", "score": 4.5, "source": "manual" }
```

**Response 201**:
```json
{
  "data": { "id": 200, "model_id": 42, "dimension": "image_quality", "score": 4.5, "source": "manual" }
}
```

**Response 400** — 评分越界:
```json
{ "error": { "code": 904004, "message": "score 6.0 out of [1.0, 5.0]" } }
```

**Response 409** — UNIQUE 冲突:
```json
{ "error": { "code": 904003, "message": "quality score already exists for (model_id, dimension, source)" } }
```

### 4.3 Recommendations CRUD

#### `POST /api/v1/models/:id/recommendations`

**Request**:
```json
{ "task": "风景生成", "description": "适合自然风景", "priority": 8 }
```

**Response 201**:
```json
{
  "data": { "id": 300, "model_id": 42, "task": "风景生成", "description": "适合自然风景", "priority": 8 }
}
```

### 4.4 Dependencies CRUD

#### `POST /api/v1/models/:id/dependencies`

**Request**:
```json
{ "depends_on_id": 10, "relation_type": "requires", "is_required": true, "notes": "必需 VAE" }
```

**Response 201**:
```json
{
  "data": { "id": 400, "model_id": 42, "depends_on_id": 10, "relation_type": "requires", "is_required": true, "notes": "必需 VAE" }
}
```

**Response 400** — 自循环:
```json
{ "error": { "code": 904004, "message": "self-referencing dependency not allowed" } }
```

**Response 409** — UNIQUE 冲突:
```json
{ "error": { "code": 904003, "message": "dependency already exists for (model_id, depends_on_id, relation_type)" } }
```

#### `GET /api/v1/models/:id/reverse-dependencies`

**Response 200**:
```json
{
  "data": {
    "items": [
      { "model_id": 42, "name": "LoRA-1", "relation_type": "requires", "is_required": true },
      { "model_id": 43, "name": "LoRA-2", "relation_type": "requires", "is_required": true }
    ]
  }
}
```

### 4.5 Tags CRUD

#### `POST /api/v1/models/:id/tags`

**Request**:
```json
{ "name": "写实", "scope": "user", "color": "#FF6B6B" }
```

**内部流程**:
1. `SELECT id FROM tags WHERE category_key='model_tag' AND name='写实' AND scope='user'`
2. 命中 → 使用该 id；未命中 → `INSERT INTO tags (category_key, name, scope, color) VALUES ('model_tag', '写实', 'user', '#FF6B6B') RETURNING id`
3. `INSERT OR IGNORE INTO model_tags (model_id, tag_id, source) VALUES (42, ?, 'manual')`

**Response 201**:
```json
{
  "data": {
    "tag": { "id": 17, "category_key": "model_tag", "name": "写实", "scope": "user", "color": "#FF6B6B" },
    "model_id": 42,
    "source": "manual",
    "added_at": "2026-07-06T10:23:00Z"
  }
}
```

**Response 400** — 跨 category 写入:
```json
{ "error": { "code": 904006, "message": "only category_key='model_tag' tags allowed" } }
```

#### `DELETE /api/v1/models/:id/tags/:tagId`

**Response 200**: `{ "data": { "deleted": true } }`

**Response 403** — 删除 system 标签:
```json
{ "error": { "code": 904005, "message": "cannot delete system-scoped tag" } }
```

### 4.6 Batch Tag

#### `POST /api/v1/models/batch-tag`

**Request**:
```json
{ "model_ids": [42, 43, 44], "tag_ids": [17, 23], "action": "add" }
```

**Response 200**:
```json
{
  "data": { "processed": 6, "added": 5, "skipped": 1 }
}
```

**Response 400** — 超上限:
```json
{ "error": { "code": 904007, "message": "model_ids exceeds limit of 1000" } }
```

---

## 5. c5 Recommend 端点

### 5.1 `GET /api/v1/models/recommend` — 智能推荐

**Query 参数**:

| 参数 | 类型 | 范围 | 默认 | 说明 |
|------|------|------|------|------|
| `task` | string | — | — | 关键词 LIKE 匹配 |
| `capability` | string | 逗号分隔 | — | OR 语义 |
| `min_overall_score` | number | [1.0, 5.0] | — | 整体评分阈值 |
| `min_dimension_scores` | string | `dim:score,dim:score` | — | 多维度评分 |
| `storage` | string | hot/cold/external | hot | 存储位置 |
| `family` | string | 逗号分隔 | — | family 过滤 |
| `framework` | string | 逗号分隔 | — | framework 过滤 |
| `include_dependencies` | bool | — | false | 是否附带依赖信息 |
| `limit` | int | [1, 100] | 10 | Top N |
| `offset` | int | ≥0 | 0 | 分页偏移 |

**Response 200**:
```json
{
  "data": {
    "items": [
      {
        "id": 10,
        "name": "SDXL-1.0-base",
        "type": "checkpoint",
        "family": "sdxl",
        "framework": "diffusers",
        "rating": 4.5,
        "capabilities": ["text_to_image", "image_to_image", "inpainting"],
        "scores": { "overall": 4.5, "image_quality": 5.0, "prompt_following": 4.5 },
        "recommendations": [{ "task": "写实人像", "priority": 10 }],
        "tags": ["写实", "开源"],
        "installed_dependencies": 2,
        "missing_dependencies": 1,
        "missing_dependencies_detail": [
          { "model_id": null, "name": "sdxl_vae", "known_models_ref": "known-models.yaml#sdxl_vae" }
        ]
      }
    ],
    "total": 12,
    "limit": 10,
    "offset": 0,
    "cache_hit": false,
    "suggestions": []
  }
}
```

**Response 200 — 空结果**:
```json
{
  "data": {
    "items": [],
    "total": 0,
    "limit": 10,
    "offset": 0,
    "cache_hit": false,
    "suggestions": ["尝试降低 min_overall_score 到 4.0", "上传视频超分模型后重试"]
  }
}
```

**Response 400** — 参数越界:
```json
{ "error": { "code": 905001, "message": "min_overall_score must be in [1.0, 5.0]" } }
```

```json
{ "error": { "code": 905002, "message": "limit must be in [1, 100]" } }
```

```json
{ "error": { "code": 905003, "message": "min_dimension_scores must be dimension:score pairs" } }
```

### 5.2 `GET /api/v1/models/recommend/cache-stats`

**Response 200**:
```json
{
  "data": { "hits": 45, "misses": 12, "hit_rate": 0.789, "size": 8, "capacity": 100 }
}
```

### 5.3 `DELETE /api/v1/models/recommend/cache`

**Response 200**:
```json
{ "data": { "cleared": true } }
```

---

## 6. c6 Cold Storage 端点

### 6.1 `POST /api/v1/models/:id/archive` — 归档

**Response 200**:
```json
{
  "data": {
    "archived": true,
    "model_id": 42,
    "target_path": "D:\\AIGC\\models-cold\\SDXL-1.0-base.safetensors",
    "duration_sec": 0.012,
    "from_disk": "D:",
    "to_disk": "D:",
    "cross_disk": false,
    "bytes_moved": 7340032000
  }
}
```

**Response 409** — 已归档:
```json
{ "error": { "code": 906003, "message": "model already archived" } }
```

**Response 500** — 跨盘失败:
```json
{ "error": { "code": 906001, "message": "ENOSPC: target disk full" } }
```

### 6.2 `POST /api/v1/models/:id/restore` — 恢复

**Response 200**:
```json
{
  "data": {
    "restored": true,
    "model_id": 42,
    "target_path": "D:\\AIGC\\models\\hot\\SDXL-1.0-base.safetensors",
    "duration_sec": 0.008,
    "from_disk": "D:",
    "to_disk": "D:",
    "cross_disk": false
  }
}
```

**Response 409** — 未归档:
```json
{ "error": { "code": 906004, "message": "model not archived" } }
```

### 6.3 `POST /api/v1/models/archive` — 批量归档

**Request**: `{ "ids": [42, 43, 44] }`

**Response 200**:
```json
{
  "data": {
    "archived_count": 2,
    "failed_count": 1,
    "results": [
      { "id": 42, "status": "archived" },
      { "id": 43, "status": "archived" },
      { "id": 44, "status": "failed", "error": "ENOSPC" }
    ]
  }
}
```

**Response 400** — 超上限:
```json
{ "error": { "code": 906008, "message": "ids exceeds limit of 1000" } }
```

### 6.4 `GET /api/v1/disk-usage` — 磁盘使用

**Response 200**:
```json
{
  "data": {
    "total_bytes": 524288000000,
    "total_human": "488.28 GB",
    "by_storage": {
      "hot": { "count": 100, "bytes": 419430400000, "human": "390.62 GB" },
      "cold": { "count": 30, "bytes": 104857600000, "human": "97.66 GB" },
      "external": { "count": 5, "bytes": 5242880000, "human": "4.88 GB" }
    },
    "by_type": {
      "checkpoint": { "count": 50, "bytes": 419430400000, "human": "390.62 GB" },
      "lora": { "count": 40, "bytes": 4194304000, "human": "3.91 GB" },
      "vae": { "count": 30, "bytes": 314572800, "human": "300 MB" },
      "tts": { "count": 10, "bytes": 52428800000, "human": "48.83 GB" },
      "llm": { "count": 5, "bytes": 5242880000, "human": "4.88 GB" }
    },
    "by_storage_and_type": {
      "hot.checkpoint": { "count": 45, "bytes": 380000000000 },
      "hot.lora": { "count": 40, "bytes": 4194304000 },
      "cold.checkpoint": { "count": 5, "bytes": 39000000000 },
      "cold.tts": { "count": 10, "bytes": 52428800000 },
      "external.llm": { "count": 5, "bytes": 5242880000 }
    }
  }
}
```

### 6.5 `GET /api/v1/events/archive` — SSE 归档进度

**SSE 事件**:
```
event: archive_progress
data: {"model_id":42,"bytes_copied":5368709120,"total_bytes":10737418240,"percent":50.0}

event: archive_completed
data: {"model_id":42,"status":"completed","target_path":"..."}

event: archive_error
data: {"model_id":42,"error":"ENOSPC","code":906001}
```

---

## 7. c7 Ecosystem 端点

### 7.1 `POST /api/v1/models/civitai/download` — 下载提交

**Request**:
```json
{
  "civitai_url": "https://civitai.com/api/download/models/12345",
  "civitai_model_id": "12345",
  "civitai_version_id": "67890",
  "expected_blake3": "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
  "target_path": "D:\\AIGC\\models\\hot\\sdxl_vae.safetensors",
  "preview_urls": ["https://image.civitai.com/.../image1.png"],
  "pre_download_metadata": {
    "name": "SDXL-VAE",
    "type": "VAE",
    "baseModel": "SDXL 1.0",
    "triggerWords": [],
    "nsfw": false
  }
}
```

**Response 201**:
```json
{
  "data": { "task_id": "uuid-xxx", "status": "pending" }
}
```

**Response 409** — 已存在:
```json
{
  "error": { "code": 907001, "message": "model already exists", "existing_model_id": 42 }
}
```

**Response 400** — BLAKE3 格式错误:
```json
{ "error": { "code": 907002, "message": "expected_blake3 must be 64-char lowercase hex" } }
```

### 7.2 `GET /api/v1/models/civitai/by-hash/:blake3` — by-hash 占位

**Response 200**:
```json
{
  "data": {
    "blake3": "a1b2c3d4...",
    "civitai_model_id": null,
    "civitai_version_id": null,
    "description": null,
    "source": "not_implemented",
    "message": "CivitaiMatcher 在 Phase 3 接入"
  }
}
```

### 7.3 `GET /api/v1/models/by-hash/:hash` — 跨平台 by-hash 查询

**Response 200** (命中):
```json
{
  "data": {
    "model_id": 42,
    "name": "SDXL-1.0-base",
    "hash_algorithm": "blake3",
    "matched_hash": "a1b2c3d4..."
  }
}
```

**Response 404**:
```json
{ "error": { "code": 903001, "message": "no model found with hash a1b2c3d4..." } }
```

---

## 8. 通用响应信封

所有响应遵循统一格式：

```json
{
  "data": { ... },        // 成功时的数据
  "error": {              // 失败时
    "code": 902001,
    "message": "..."
  },
  "status": "ok"          // "ok" | "accepted" | "error"
}
```

---

## 9. 错误码汇总

| 码 | 类别 | 场景 |
|----|------|------|
| 901001 | c1 | 04-tag-system 缺失 |
| 901002 | c1 | schema_version 过期 |
| 902001 | c2 | 扫描已在进行中 |
| 902002 | c2 | paths 为空 |
| 902003 | c2 | 目录不存在 |
| 902006 | c2 | hot_path/cold_path 不可访问 |
| 902007 | c2 | scan_id 不存在 |
| 903001 | c3 | 模型不存在 |
| 903002 | c3 | 分页参数非法 |
| 903003 | c3 | sort_by 非法 |
| 903004 | c3 | tag_ids 格式错误 |
| 903005 | c3 | 删除确认窗口过期 |
| 904001 | c4 | model_id 不存在 |
| 904002 | c4 | 字段格式错误 |
| 904003 | c4 | UNIQUE 冲突 |
| 904004 | c4 | CHECK 约束失败 |
| 904005 | c4 | 删除 system 标签 |
| 904006 | c4 | 跨 category 写入 |
| 904007 | c4 | 批量操作超上限 |
| 905001 | c5 | min_overall_score 越界 |
| 905002 | c5 | limit 越界 |
| 905003 | c5 | min_dimension_scores 格式错误 |
| 906001 | c6 | 跨盘归档失败 |
| 906002 | c6 | 模型不存在 |
| 906003 | c6 | 已归档 |
| 906004 | c6 | 未归档 |
| 906005 | c6 | cold_path 未配置 |
| 906006 | c6 | hot_path 未配置 |
| 906008 | c6 | 批量归档超上限 |
| 906009 | c6 | 孤儿清理未确认 |
| 907001 | c7 | 模型已存在 |
| 907002 | c7 | BLAKE3 格式错误 |
| 907003 | c7 | target_path 父目录不可创建 |
| 907004 | c7 | Civitai URL 格式错误 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 41 端点全覆盖（c2 6 + c3 7 + c4 17 + c5 3 + c6 5 + c7 3），统一响应信封，35 错误码 |
