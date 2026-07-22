# Domain Models — 25-asset-deduplication

> **变更**: 25-asset-deduplication
> **基线 Spec**: [docs/specs/changes/25-asset-deduplication/spec.md §8](../../../../specs/changes/25-asset-deduplication/spec.md)
> **基线 DDL**: [docs/contracts/schema.sql §1](../../schema.sql) — `assets` 表 + `idx_assets_file_hash` 索引
> **Implementer 引用**: 本文件是实现 `src-tauri/src/models/dedup.rs`（新建）的权威字段定义

---

## 0. 设计原则

- **ponytail first**: `failed: Vec<BatchDeleteFailure>` 直接复用 `src-tauri/src/models/asset.rs:229` 的现有结构，**不**新建 failure 形态
- **零新表**: 不修改 `schema.sql`，仅依赖已有 `assets.file_hash` + `idx_assets_file_hash` 索引
- **零新列**: `keep_newest` / `keep_oldest` 的 `deleted_strategy` 字段不入库（**Non-Goal** in proposal.md §2.2）
- **向后兼容**: 4 个新 struct 是**新增**而非修改；不破坏现有 `BatchDeleteResponse` / `AssetListQuery` 签名

---

## 1. Rust Struct 定义

### 1.1 `DuplicateGroup` — 重复组（聚合根）

```rust
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// 重复组 — 共享同一 file_hash 的资产集合
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateGroup {
    /// SHA256 hash（去重键）
    pub file_hash: String,
    /// 该 hash 下资产数量（必须 >= 2）
    pub count: i64,
    /// 该组所有资产 file_size 之和（字节）
    pub total_size: i64,
    /// 组内最早的 modified_time
    pub earliest_modified: DateTime<Utc>,
    /// 组内最晚的 modified_time
    pub latest_modified: DateTime<Utc>,
    /// 组内涉及的所有 mount_id 去重列表
    pub mount_ids: Vec<String>,
    /// 组内每条资产（按 modified_time ASC 排序）
    pub items: Vec<DuplicateGroupItem>,
}
```

**字段映射**:

| 字段 | 来源 | 计算逻辑 |
|------|------|---------|
| `file_hash` | `assets.file_hash` | `SELECT file_hash FROM assets WHERE file_hash IS NOT NULL GROUP BY file_hash HAVING COUNT(*) > 1` |
| `count` | `COUNT(*) GROUP BY file_hash` | `HAVING count > 1` — 仅 count ≥ 2 视为重复 |
| `total_size` | `SUM(assets.file_size)` | `COALESCE(SUM(file_size), 0)` 防御空值 |
| `earliest_modified` | `MIN(assets.modified_time)` | `chrono::DateTime<Utc>::parse_from_rfc3339` |
| `latest_modified` | `MAX(assets.modified_time)` | 同上 |
| `mount_ids` | `array_agg(DISTINCT assets.mount_id)` | 字符串数组；用于跨盘检测 |
| `items` | 子查询按 `modified_time ASC` 拉明细 | 见 §1.2 |

**与 DB 列对应**:

```
file_hash         ↔ assets.file_hash (TEXT, nullable)
count             ↔ COUNT(*)           (INTEGER)
total_size        ↔ SUM(file_size)     (INTEGER)
earliest_modified ↔ MIN(modified_time) (TEXT, RFC3339)
latest_modified   ↔ MAX(modified_time) (TEXT, RFC3339)
mount_ids         ↔ DISTINCT mount_id  (TEXT, FK to storage_mounts.id)
```

---

### 1.2 `DuplicateGroupItem` — 组内单条资产

```rust
/// 重复组内单条资产（与 `AssetSummary` 形态类似但简化）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateGroupItem {
    /// assets.id 主键
    pub id: i64,
    /// 完整文件路径
    pub file_path: String,
    /// 文件大小（字节）
    pub file_size: i64,
    /// 文件修改时间
    pub modified_time: DateTime<Utc>,
    /// 关联标签数（来自 asset_tags 子查询）
    pub tag_count: i64,
    /// 挂载点 ID（用于跨盘判断）
    pub mount_id: String,
    /// 缩略图文件路径（best-effort 清理依据）
    pub thumbnail_path: Option<String>,
}
```

**字段映射**:

| 字段 | DB 列 | 计算逻辑 |
|------|------|---------|
| `id` | `assets.id` | 主键 |
| `file_path` | `assets.file_path` | 原始路径 |
| `file_size` | `assets.file_size` | 字节数（可空 → 0） |
| `modified_time` | `assets.modified_time` | `chrono::DateTime<Utc>` |
| `tag_count` | 派生列 | `(SELECT COUNT(*) FROM asset_tags WHERE asset_id = a.id)` 子查询 |
| `mount_id` | `assets.mount_id` | FK 引用，可空（`ON DELETE SET NULL`） |
| `thumbnail_path` | `assets.thumbnail_path` | 可空，best-effort 清理时用 |

**重要**: `mount_id` 在数据库是 `TEXT`（不是 i64），从 spec.md §8 草案的 i64 改为 String 与 `AssetListQuery.mount_id` 保持一致。

---

### 1.3 `DuplicateGroupList` — 重复组列表响应

```rust
/// 重复组列表响应包装
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateGroupList {
    /// 重复组数组
    pub groups: Vec<DuplicateGroup>,
    /// 重复组总数
    pub total_groups: i64,
    /// 预计可删除的资产数（= Σ(group.count - 1)）
    pub total_duplicates: i64,
}
```

**计算逻辑**:

```rust
let total_groups = groups.len() as i64;
let total_duplicates: i64 = groups.iter().map(|g| g.count - 1).sum();
```

---

### 1.4 `DedupeStrategy` — 策略枚举

```rust
/// 去重策略
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DedupeStrategy {
    /// 保留每组 modified_time 最新的，删除其余
    KeepNewest,
    /// 保留每组 modified_time 最早的，删除其余
    KeepOldest,
    /// 不操作（仅返回 note 给前端）
    KeepAll,
}
```

**与 DB 关系**: 不持久化（Non-Goal）。执行语义通过 SQL `MIN/MAX(modified_time)` 现算。

**错误处理**: 序列化时遇到未知值 → `serde_json::Error`。契约要求 API 收到 `strategy` 必须是三个值之一，否则返回 `400 + 103001`。

---

### 1.5 `DedupeRequest` — 去重请求

```rust
/// POST /api/v1/assets/dedupe 请求体
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DedupeRequest {
    /// 去重策略（必填）
    pub strategy: DedupeStrategy,
    /// 限定 file_type 范围（可选，CSV 字符串）
    /// 示例: "image,video"
    /// 未传 → 服务端使用默认值 "image,video"（Phase 1）
    pub file_type: Option<String>,
    /// 预览模式（可选，默认 false）
    /// true → 不修改 DB，仅返回将删除/保留/跳过的明细
    pub preview: Option<bool>,
}
```

**默认值**:
- `file_type`: 服务端若为 None，按 `image,video` 解析（与 Intake A6 一致）
- `preview`: `unwrap_or(false)`

---

### 1.6 `DedupeSkipped` — 跳过项

```rust
/// 被跳过的重复组（典型原因: 跨挂载点）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DedupeSkipped {
    /// 被跳过的 file_hash
    pub file_hash: String,
    /// 跳过原因
    /// - "cross_mount_duplicates" — 同一 hash 跨多个 mount_id
    pub reason: String,
    /// 该 hash 下的所有 asset_id
    pub item_ids: Vec<i64>,
}
```

**未来扩展** (`reason` 取值空间):
- `cross_mount_duplicates` — INV-4 跨挂载点保护
- `thumbnail_locked` — 预留（缩略图被占用，不阻塞，仅记录）
- `manual_protected` — 预留（用户标记"永不删除"）

---

### 1.7 `DedupeResponse` — 去重响应

```rust
/// POST /api/v1/assets/dedupe 响应体
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DedupeResponse {
    /// 实际删除的 asset_id 列表
    pub deleted_ids: Vec<i64>,
    /// 保留下来的 asset_id 列表
    pub kept_ids: Vec<i64>,
    /// 跳过的组（跨挂载点等）
    pub skipped: Vec<DedupeSkipped>,
    /// 删除失败项 — **复用 BatchDeleteFailure 结构**
    pub failed: Vec<crate::models::asset::BatchDeleteFailure>,
    /// 释放字节数
    pub freed_bytes: i64,
    /// 缩略图清理失败的次数（best-effort，不阻塞）
    pub thumbnail_cleanup_warnings: i64,
    /// 备注（keep_all 时填: "strategy=keep_all is no-op"）
    pub note: Option<String>,
}
```

**字段映射**:

| 字段 | 语义 | 计算 |
|------|------|-----|
| `deleted_ids` | 已 DELETE 成功的 id | `SELECT id FROM assets WHERE id IN (...)` 在事务前快照对比 |
| `kept_ids` | 策略保留的 id | `MAX/MIN(modified_time)` 对应行的 id |
| `skipped` | 跨挂载点组 | `GROUP BY file_hash HAVING COUNT(DISTINCT mount_id) > 1` |
| `failed` | DELETE 失败的 id + 原因 | 复用 `BatchDeleteFailure` — `id: i64`, `reason: String` |
| `freed_bytes` | 删除资产 file_size 之和 | `SUM(file_size) WHERE id IN (deleted_ids)` 在 DELETE 前快照 |
| `thumbnail_cleanup_warnings` | 缩略图清理失败计数 | `INV-3` 计数器，best-effort 累加 |
| `note` | 备注 | `keep_all` 时填字符串，其余 None |

**与 `BatchDeleteResponse` 关系**:
- `BatchDeleteResponse { deleted, failed }` 是**单 API 响应**（POST /batch）
- `DedupeResponse` 是**聚合**多组策略后的总览，**结构更丰富**
- 复用 `BatchDeleteFailure` 子结构 → 零冗余字段

---

## 2. Invariants 复述（与 spec.md §3 一致）

### INV-1: 重复组的 file_hash 唯一性 + 数量约束

**任何 `GET /duplicates` 响应满足**:
- `group.file_hash` NOT NULL
- `group.count >= 2`
- `group.items.length === group.count`
- `∀ item ∈ group.items: item.file_hash === group.file_hash`（注：DuplicateGroupItem 当前不暴露 file_hash 字段，可通过 `group.file_hash` 引用）

**SQL 验证**:
```sql
SELECT g.file_hash, COUNT(*) AS db_count, g.reported_count
FROM assets a
JOIN (
  SELECT file_hash, COUNT(*) AS reported_count
  FROM assets
  WHERE file_hash IS NOT NULL
  GROUP BY file_hash
  HAVING COUNT(*) > 1
) g ON a.file_hash = g.file_hash
GROUP BY g.file_hash
HAVING db_count != reported_count;
-- 期望: 空结果集
```

### INV-2: 删除后保留策略可被 SQL 验证

**执行 `keep_newest` 后**:
- `COUNT(*) WHERE file_hash = H` 必须 = 1
- 保留行的 `modified_time` = 原 group 的 `MAX(modified_time)`

**验证方式**（不依赖持久化 `deleted_strategy`）:
```sql
-- 在 test 中 BEGIN 前快照 + 执行 dedupe + 比较 COUNT
SELECT file_hash, COUNT(*) AS survivors, MAX(modified_time) AS survivor_modified
FROM assets
WHERE file_hash IN (受影响的 hashes)
GROUP BY file_hash
HAVING survivors != 1;
```

### INV-3: 缩略图清理幂等性

**Rust 实现**（在 `DedupeService` 内私有函数）:
```rust
fn cleanup_thumbnail_best_effort(path: &str) -> bool {
    match std::fs::remove_file(path) {
        Ok(()) => true,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => true, // 幂等
        Err(e) => {
            tracing::warn!(path, error = %e, "thumbnail cleanup failed");
            false
        }
    }
}
```

**调用契约**:
- 顺序: **先** DELETE 主记录（事务内）**后** 清理缩略图（事务外）
- 失败累计到 `DedupeResponse.thumbnail_cleanup_warnings`
- 不回滚主事务

### INV-4: 跨挂载点保护

**规则**: 同一 `file_hash` 若 `COUNT(DISTINCT mount_id) > 1`，**永不**进入 `deleted_ids`；只能出现在 `skipped[]`，`reason="cross_mount_duplicates"`。

**SQL 检测**:
```sql
SELECT file_hash
FROM assets
WHERE file_hash IS NOT NULL
GROUP BY file_hash
HAVING COUNT(*) > 1 AND COUNT(DISTINCT mount_id) > 1;
```

**实现位置**: `DedupeService::preview()` 与 `execute()` 共享同一 `cross_mount_filter()` 私有函数。

---

## 3. 字段级 SQL 映射速查

| Struct 字段 | DB 表 | DB 列 / 表达式 |
|------------|------|---------------|
| `DuplicateGroup.file_hash` | assets | `file_hash` |
| `DuplicateGroup.count` | assets | `COUNT(*)` |
| `DuplicateGroup.total_size` | assets | `SUM(file_size)` |
| `DuplicateGroup.earliest_modified` | assets | `MIN(modified_time)` |
| `DuplicateGroup.latest_modified` | assets | `MAX(modified_time)` |
| `DuplicateGroup.mount_ids` | assets | `json_group_array(DISTINCT mount_id)` |
| `DuplicateGroupItem.id` | assets | `id` |
| `DuplicateGroupItem.file_path` | assets | `file_path` |
| `DuplicateGroupItem.file_size` | assets | `file_size` |
| `DuplicateGroupItem.modified_time` | assets | `modified_time` |
| `DuplicateGroupItem.tag_count` | asset_tags | `(SELECT COUNT(*) FROM asset_tags WHERE asset_id = a.id)` |
| `DuplicateGroupItem.mount_id` | assets | `mount_id` |
| `DuplicateGroupItem.thumbnail_path` | assets | `thumbnail_path` |
| `DuplicateStrategy` | (无) | 仅入参枚举，不持久化 |
| `DedupeSkipped.file_hash` | assets | `file_hash` |
| `DedupeSkipped.item_ids` | assets | `array_agg(id)` |
| `DedupeResponse.deleted_ids` | assets | 事务内 DELETE 成功后的 id 列表 |
| `DedupeResponse.freed_bytes` | assets | `SUM(file_size) WHERE id IN deleted_ids` |

---

## 4. 与现有模型的关系

```
┌─────────────────────────────────────┐
│ src-tauri/src/models/asset.rs       │  ← 既有
│   ├─ AssetListQuery                  │
│   ├─ AssetRow / AssetSummary         │
│   ├─ BatchDeleteRequest              │
│   ├─ BatchDeleteResponse             │  ← DedupeResponse.failed 复用
│   │    { deleted, failed }            │     BatchDeleteFailure 子结构
│   └─ BatchDeleteFailure              │
│        { id, reason }                 │  ← DedupeResponse.failed[*] 复用
└─────────────────────────────────────┘
            ↓ 新增
┌─────────────────────────────────────┐
│ src-tauri/src/models/dedup.rs       │  ← 本变更新增
│   ├─ DuplicateGroup                  │
│   ├─ DuplicateGroupItem              │
│   ├─ DuplicateGroupList              │
│   ├─ DedupeStrategy (enum)           │
│   ├─ DedupeRequest                   │
│   ├─ DedupeSkipped                   │
│   └─ DedupeResponse                  │  → failed: Vec<BatchDeleteFailure>
└─────────────────────────────────────┘
```

**约束**:
- 不得修改 `asset.rs` 已有结构
- `dedup.rs` 新增到 `models/mod.rs` 的 `pub mod dedup;`
- 跨模块引用用 `crate::models::asset::BatchDeleteFailure`

---

## 5. OpenAPI / JSON Schema 引用

下表的 JSON Schema 形式将出现在 `api-contracts.md` 的 OpenAPI 块中:

```json
{
  "DuplicateGroup": {
    "type": "object",
    "required": ["file_hash", "count", "total_size", "earliest_modified", "latest_modified", "mount_ids", "items"],
    "properties": {
      "file_hash": { "type": "string", "minLength": 1 },
      "count": { "type": "integer", "minimum": 2 },
      "total_size": { "type": "integer", "minimum": 0 },
      "earliest_modified": { "type": "string", "format": "date-time" },
      "latest_modified": { "type": "string", "format": "date-time" },
      "mount_ids": { "type": "array", "items": { "type": "string" } },
      "items": { "type": "array", "items": { "$ref": "#/components/schemas/DuplicateGroupItem" } }
    }
  },
  "DedupeStrategy": { "type": "string", "enum": ["keep_newest", "keep_oldest", "keep_all"] }
}
```

---

## 6. 文件落地清单

| 路径 | 操作 | 说明 |
|------|------|-----|
| `src-tauri/src/models/dedup.rs` | 新增 | 上述 7 个 struct |
| `src-tauri/src/models/mod.rs` | 修改 | 加 `pub mod dedup;` |
| `src-tauri/src/services/dedup.rs` | 新增 | `DedupeService::preview() / execute() / cross_mount_filter()` |

`src-tauri/src/models/asset.rs` **不修改**（向后兼容 + ponytail）。
