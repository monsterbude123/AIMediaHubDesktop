# API Contracts — 25-asset-deduplication

> **变更**: 25-asset-deduplication
> **基线 Spec**: [docs/specs/changes/25-asset-deduplication/spec.md §6 §7](../../../../specs/changes/25-asset-deduplication/spec.md)
> **基线 Domain**: [domain-models.md](./domain-models.md)
> **路由注册**: `src-tauri/src/api/mod.rs:32-39` 现有 assets 路由块追加

---

## 0. 端点总览

| # | Method | Path | 用途 | 状态码 |
|---|--------|------|------|--------|
| 1 | GET | `/api/v1/assets/duplicates` | 查询重复组 | 200 / 400 |
| 2 | GET | `/api/v1/assets?duplicates_only=1` | 列表过滤（**扩展**） | 200 / 400 |
| 3 | POST | `/api/v1/assets/dedupe` | 执行去重 | 200 / 400 / 409 / 500 |

**全局错误码**（来自 spec.md §7）:

| Code | 含义 | HTTP |
|------|------|------|
| 100001 | DB 错误 | 500 |
| 100002 | 去重执行失败（事务回滚） | 500 |
| 101001 | 资源不存在 | 404 |
| 102001 | 与扫描互斥 | 409 |
| 103001 | 参数非法（strategy 未知 / file_type 空） | 400 |

**全局响应包装**:
```json
{
  "success": true,
  "data": <T>,
  "request_id": "uuid"
}
```
或失败:
```json
{
  "success": false,
  "error": { "code": 100001, "message": "...", "details": {...} },
  "request_id": "uuid"
}
```

---

## 1. GET /api/v1/assets/duplicates

> **新增端点** — 按 `file_hash` 分组返回重复资产。

### 1.1 Request

```
GET /api/v1/assets/duplicates
```

| Query 参数 | 类型 | 必填 | 默认值 | 说明 |
|----------|------|------|-------|------|
| `file_type` | string (CSV) | 否 | `image,video` (Phase 1) | 限定 file_type 范围，如 `image,video` |
| `page` | u32 | 否 | 1 | 页码，≥ 1 |
| `page_size` | u32 | 否 | 50 | 每页条数，1-100 |

**Query 示例**:
```
GET /api/v1/assets/duplicates?file_type=image,video&page=1&page_size=50
```

### 1.2 Response 200 OK

```json
{
  "success": true,
  "data": {
    "groups": [
      {
        "file_hash": "a1b2c3d4...",
        "count": 3,
        "total_size": 3145728,
        "earliest_modified": "2024-01-01T00:00:00Z",
        "latest_modified": "2024-01-10T00:00:00Z",
        "mount_ids": ["mount-uuid-1"],
        "items": [
          {
            "id": 1,
            "file_path": "/mnt/ssd/img1.png",
            "file_size": 1048576,
            "modified_time": "2024-01-01T00:00:00Z",
            "tag_count": 2,
            "mount_id": "mount-uuid-1",
            "thumbnail_path": "/var/thumb/1.webp"
          }
        ]
      }
    ],
    "total_groups": 1,
    "total_duplicates": 2
  },
  "request_id": "550e8400-e29b-41d4-a716-446655440000"
}
```

**响应字段约束**:

| 字段 | 约束 |
|------|------|
| `groups[*].file_hash` | NOT NULL, 长度 ≥ 1 |
| `groups[*].count` | ≥ 2（绝不含 count=1 的 group） |
| `groups[*].items` | 长度 = `count` |
| `groups[*].items[*].modified_time` | 按 ASC 排序 |
| `total_groups` | = `groups.length` |
| `total_duplicates` | = `Σ(group.count - 1)` |
| `mount_ids` | DISTINCT，可能为空数组（当 mount_id 全部被 SET NULL 时） |

### 1.3 Response 400 Bad Request

```json
{
  "success": false,
  "error": {
    "code": 103001,
    "message": "page_size 必须在 1-100 之间"
  },
  "request_id": "..."
}
```

**触发条件**:
- `page < 1` → 103001
- `page_size ∉ [1, 100]` → 103001
- `file_type` 全部 token 解析为空 → 103001

### 1.4 Response 500 Internal Server Error

```json
{
  "success": false,
  "error": {
    "code": 100001,
    "message": "数据库查询失败: <details>"
  }
}
```

**触发**: 任何 SQL 执行错误（含迁移未执行、连接断开）。

### 1.5 SQL 实现参考

```sql
-- groups 主查询
SELECT
  file_hash,
  COUNT(*) AS count,
  COALESCE(SUM(file_size), 0) AS total_size,
  MIN(modified_time) AS earliest_modified,
  MAX(modified_time) AS latest_modified,
  json_group_array(DISTINCT mount_id) AS mount_ids_json
FROM assets
WHERE file_hash IS NOT NULL
  AND file_type IN ('image', 'video')  -- 由 file_type 参数化生成
GROUP BY file_hash
HAVING COUNT(*) > 1
ORDER BY count DESC, total_size DESC
LIMIT ? OFFSET ?;

-- items 子查询（按 group 循环）
SELECT
  a.id, a.file_path, a.file_size, a.modified_time,
  (SELECT COUNT(*) FROM asset_tags WHERE asset_id = a.id) AS tag_count,
  a.mount_id, a.thumbnail_path
FROM assets a
WHERE a.file_hash = ?
ORDER BY a.modified_time ASC;
```

### 1.6 路由注册（伪代码 — implementer 实现）

```rust
// src-tauri/src/api/mod.rs 第 32-39 行追加
.route("/api/v1/assets/duplicates", get(assets::list_duplicates))
```

---

## 2. GET /api/v1/assets?duplicates_only=1

> **扩展现有端点** — `list_assets` 增加可选 query 参数。

### 2.1 Request

```
GET /api/v1/assets?duplicates_only=1&file_type=image,video
```

| Query 参数 | 类型 | 必填 | 默认值 | 说明 |
|----------|------|------|-------|------|
| `duplicates_only` | bool | 否 | `false` | 仅返回 `file_hash` 出现 ≥ 2 次的资产 |
| 其他参数 | — | — | — | 与现有 `AssetListQuery` 一致（`page`/`page_size`/`search`/`favorite_only`/`sort_by`/`sort_order`/`mount_id`/`file_type`） |

**向后兼容**:
- **缺省 / 缺省值 = `false`**: 行为与原 `list_assets` **完全一致**（旧 client 不受影响）
- `duplicates_only=true`: 等价于 `WHERE file_hash IN (SELECT file_hash FROM assets WHERE file_hash IS NOT NULL GROUP BY file_hash HAVING COUNT(*) > 1)`

### 2.2 Response 200 OK

**与现有 `list_assets` 响应结构一致**:
```json
{
  "success": true,
  "data": [<AssetSummary>, ...],
  "page": 1,
  "page_size": 20,
  "total": 5,
  "request_id": "..."
}
```

**`AssetSummary` 既有结构**: `{ id, file_name, file_path, file_size, file_type, file_ext, file_hash, thumbnail_path, is_favorite, modified_time, mount_id, ... }`

**额外保证**:
- `data` 中每条资产的 `file_hash` 在全表范围内出现 ≥ 2 次
- `total` 表示匹配条件的总条数（非全表）

### 2.3 Response 400 Bad Request

与现有 `list_assets` 一致（`sort_by` 非法、`page<1`、`page_size` 越界、search 超长）。

### 2.4 实现要点

**SQL 改造**（在 `list_assets` handler 内 `where_clause` 构建逻辑追加）:

```rust
// 在 src-tauri/src/api/assets.rs:152-200 处追加
if query.duplicates_only.unwrap_or(false) {
    conditions.push(
        "a.file_hash IN (\
         SELECT file_hash FROM assets \
         WHERE file_hash IS NOT NULL \
         GROUP BY file_hash HAVING COUNT(*) > 1\
         )".to_string()
    );
}
```

**`AssetListQuery` 修改**（在 `src-tauri/src/models/asset.rs:182` 追加字段）:

```rust
pub struct AssetListQuery {
    // ... 既有字段
    pub duplicates_only: Option<bool>,  // ← 新增，向后兼容
}
```

**关键**: 字段为 `Option<bool>` + `unwrap_or(false)`，旧 query 不传 `duplicates_only` 时**完全等价**。

### 2.5 路由注册

**无路由注册变化**（仍走 `/api/v1/assets`）。`AssetListQuery` serde 反序列化自动识别新增字段。

---

## 3. POST /api/v1/assets/dedupe

> **新增端点** — 执行去重（删除）操作。

### 3.1 Request

```
POST /api/v1/assets/dedupe
Content-Type: application/json
```

```json
{
  "strategy": "keep_newest",
  "file_type": "image,video",
  "preview": false
}
```

| Body 字段 | 类型 | 必填 | 默认值 | 说明 |
|----------|------|------|-------|------|
| `strategy` | enum | **是** | — | `keep_newest` / `keep_oldest` / `keep_all` |
| `file_type` | string (CSV) | 否 | `image,video` (Phase 1) | 限定 file_type 范围 |
| `preview` | bool | 否 | `false` | true → dry-run，不修改 DB |

**`strategy` 枚举（OpenAPI 形式）**:
```yaml
DedupeStrategy:
  type: string
  enum: [keep_newest, keep_oldest, keep_all]
```

### 3.2 Response 200 OK（正常执行）

```json
{
  "success": true,
  "data": {
    "deleted_ids": [1, 2],
    "kept_ids": [3],
    "skipped": [],
    "failed": [],
    "freed_bytes": 2097152,
    "thumbnail_cleanup_warnings": 0,
    "note": null
  },
  "request_id": "..."
}
```

**`keep_all` 响应（no-op）**:
```json
{
  "success": true,
  "data": {
    "deleted_ids": [],
    "kept_ids": [],
    "skipped": [],
    "failed": [],
    "freed_bytes": 0,
    "thumbnail_cleanup_warnings": 0,
    "note": "strategy=keep_all is no-op"
  }
}
```

**跨挂载点保护响应**:
```json
{
  "success": true,
  "data": {
    "deleted_ids": [],
    "kept_ids": [1, 2],
    "skipped": [
      {
        "file_hash": "a1b2c3d4...",
        "reason": "cross_mount_duplicates",
        "item_ids": [1, 2]
      }
    ],
    "failed": [],
    "freed_bytes": 0,
    "thumbnail_cleanup_warnings": 0,
    "note": null
  }
}
```

**`preview=true` 响应**: 与正常响应**结构相同**（同一 `DedupeResponse`），但 `preview=true` 走完计算流程**不**修改 DB：
```json
{
  "success": true,
  "data": {
    "deleted_ids": [1, 2],  // 预览 — 将删除
    "kept_ids": [3],         // 预览 — 将保留
    "skipped": [],
    "failed": [],
    "freed_bytes": 2097152,  // 预览 — 将释放
    "thumbnail_cleanup_warnings": 0,
    "note": "preview mode — no DB changes"
  }
}
```

### 3.3 Response 400 Bad Request

```json
{
  "success": false,
  "error": {
    "code": 103001,
    "message": "strategy 必须是 keep_newest/keep_oldest/keep_all 之一"
  }
}
```

**触发**:
- `strategy` 缺失 → 103001
- `strategy` 值不在枚举中 → 103001
- `file_type` 为空字符串（`""`） → 103001

### 3.4 Response 409 Conflict

```json
{
  "success": false,
  "error": {
    "code": 102001,
    "message": "去重操作与扫描任务互斥，请等待扫描完成"
  }
}
```

**触发**: 扫描任务正在执行（应用层 `tokio::sync::Mutex<()>` 跨所有去重/扫描 handler 持有）。

**机制**: 与 `scan:start` / `scan:progress` 共享同一 Mutex guard。详见 [validation-rules.md §2](./validation-rules.md)。

### 3.5 Response 500 Internal Server Error

```json
{
  "success": false,
  "error": {
    "code": 100002,
    "message": "去重执行失败，事务已回滚",
    "details": { "rollback_reason": "delete_failed_for_id_2" }
  }
}
```

**触发**: 事务内任何 DELETE 失败（源文件被占用、DB 锁死、外键冲突）→ **单事务整批回滚**（开放问题 Q1 默认 A）。

**策略**: **部分失败 ≠ 部分成功**。只要有任一 id DELETE 失败，所有进度回滚，返回 500。

### 3.6 事务流程

```
BEGIN TRANSACTION
  ↓
扫描重复组 (SELECT ... GROUP BY file_hash HAVING COUNT(*) > 1)
  ↓
应用 cross_mount_filter (INV-4)
  ↓
应用 strategy (keep_newest/keep_oldest)
  ↓
快照 deleted_ids + freed_bytes
  ↓
对每个 deleted_id:
  DELETE FROM assets WHERE id = ?
  → 失败 → ROLLBACK + 500
  ↓
COMMIT
  ↓
事务外:
  对每个 deleted_id 的 thumbnail_path:
    fs::remove_file (best-effort)  ← 失败仅累加 warnings
  ↓
返回 DedupeResponse
```

### 3.7 路由注册（伪代码）

```rust
// src-tauri/src/api/mod.rs 追加
.route("/api/v1/assets/dedupe", post(assets::dedupe))
```

---

## 4. 错误码详表

| Code | 触发 | HTTP | 触发条件举例 | 是否带 details |
|------|------|------|-------------|--------------|
| **100001** | DB 错误 | 500 | `sqlx::Error`, 迁移缺失, 连接断开 | 否 |
| **100002** | 去重事务回滚 | 500 | DELETE 失败, 锁冲突 | `{ "rollback_reason": "delete_failed_for_id_X" }` |
| **101001** | 资源不存在 | 404 | （不在本变更范围） | 否 |
| **102001** | 与扫描互斥 | 409 | `scan_event_tx` 正在 broadcast | 否 |
| **103001** | 参数非法 | 400 | `strategy=invalid`, `file_type=""`, `page<1`, `page_size>100` | 否 |

---

## 5. 三栏对照表（API × 状态机 × 数据）

| 端点 | 状态机 | 数据来源 | 写入 |
|------|--------|---------|------|
| `GET /duplicates` | 纯查询 | `assets` JOIN `asset_tags` (count) | 无 |
| `GET /assets?duplicates_only=1` | 纯查询 | `assets` + 子查询 | 无 |
| `POST /dedupe` (preview=true) | 纯查询 | `assets` JOIN `asset_tags` | 无 |
| `POST /dedupe` (preview=false) | **事务写入** | `assets` | `DELETE FROM assets` |

**事务边界**（`POST /dedupe`）:
- 事务内: 仅 `DELETE FROM assets`（CASCADE 自动清 `aigc_meta` / `asset_tags`）
- 事务外: `fs::remove_file(thumbnail_path)`（best-effort）

---

## 6. 与现有路由的关系

| 既有端点 | 关系 | 变更类型 |
|---------|------|---------|
| `GET /api/v1/assets` | **扩展** | 增加 `duplicates_only` Query 参数 |
| `GET /api/v1/assets/stream` | 无影响 | 扫描进度 SSE 独立 |
| `GET /api/v1/assets/{id}` | 无影响 | 详情查询 |
| `DELETE /api/v1/assets/{id}` | 无影响 | 单删 |
| `PATCH /api/v1/assets/{id}/favorite` | 无影响 | 收藏切换 |
| `POST /api/v1/assets/batch` | **形态参考** | `BatchDeleteResponse` 复用 |
| `GET /api/v1/assets/{id}/thumbnail` | 无影响 | 缩略图服务 |
| `GET /api/v1/assets/{id}/file` | 无影响 | 文件服务 |

**新增**:
- `GET /api/v1/assets/duplicates`
- `POST /api/v1/assets/dedupe`

---

## 7. 路径总览

```
src-tauri/src/api/mod.rs
  ├─ 现有路由
  └─ 新增路由
      ├─ GET  /api/v1/assets/duplicates  → assets::list_duplicates
      └─ POST /api/v1/assets/dedupe      → assets::dedupe

src-tauri/src/api/assets.rs
  ├─ list_assets (扩展 duplicates_only Query 参数)
  ├─ list_duplicates (新增 handler)
  └─ dedupe (新增 handler)

src-tauri/src/models/asset.rs
  └─ AssetListQuery (扩展 duplicates_only: Option<bool> 字段)

src-tauri/src/models/dedup.rs (新增)
  ├─ DuplicateGroup
  ├─ DuplicateGroupItem
  ├─ DuplicateGroupList
  ├─ DedupeStrategy (enum)
  ├─ DedupeRequest
  ├─ DedupeSkipped
  └─ DedupeResponse

src-tauri/src/services/dedup.rs (新增)
  ├─ DedupeService::preview()
  ├─ DedupeService::execute()
  └─ cross_mount_filter() 内部辅助
```

---

## 8. 验收清单

- [x] 3 个端点契约完整（GET/GET-extension/POST）
- [x] 所有错误码映射明确
- [x] 向后兼容（旧 `list_assets` 调用不破坏）
- [x] 事务边界明确
- [x] 复用 `BatchDeleteFailure` 形态
- [x] 路由注册路径明确
- [x] 与现有路由的关系明确
