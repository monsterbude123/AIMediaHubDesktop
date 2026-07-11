# 09-model-management — Validation Rules

> **版本**: v1.0 | **日期**: 2026-07-06
> **三栏对照**: Spec 需求 ↔ Contract 定义 ↔ Validation 校验
> **来源**: 7 个 capability spec 的 Invariants + Error Codes + BDD Scenarios

---

## 1. 三栏对照总表

### 1.1 c1 Data Layer 校验

| Spec 需求 | Contract 定义 | Validation |
|-----------|--------------|------------|
| hash 互斥双列 | `models` 表 CHECK `((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))` | DB CHECK + `Model::validate_hash_mutex()` |
| 自循环保护 | `dependencies` CHECK `(model_id != depends_on_id)` | DB CHECK + `Dependency::validate()` |
| tag category 限定 | `tag_id` 必须指向 `category_key='model_tag'` | `INSERT model_tags` 前 SELECT 校验 |
| schema_version 单调递增 | `INSERT INTO schema_version VALUES (MAX(version)+1, ...)` | 应用层 assert |
| 04 兼容性检查 | 启动时检查 `tags/tag_categories/asset_tags` 三表 | `ensure_04_compatibility()` |
| file_path UNIQUE | `models.file_path UNIQUE` | DB UNIQUE 约束 |

### 1.2 c2 Scanner 校验

| Spec 需求 | Contract 定义 | Validation |
|-----------|--------------|------------|
| 扩展名白名单 | `.safetensors/.ckpt/.pt/.gguf/.bin/.pth` | walkdir filter 前检查扩展名 |
| 三级跳过 | mtime 未变 → size 未变 → hash 未变 | ScannerService 逐级检查 |
| BLAKE3 失败降级 | BLAKE3 锁/IO/权限/30s 超时 → SHA256 | 应用层 catch + `hash_algorithm='sha256'` |
| 双失败跳过 | BLAKE3 + SHA256 均失败 → skip | 记录 error 日志，不阻塞 |
| 幂等扫描 | `ON CONFLICT(file_path) DO UPDATE` | INSERT OR REPLACE |
| scan_history 1 次 1 行 | 每次扫描写 1 行 | 应用层保证 |
| SSE 进度推送 | `current/total/path/hash_algorithm` | `progress_tx.send()` |

### 1.3 c3 Detail View 校验

| Spec 需求 | Contract 定义 | Validation |
|-----------|--------------|------------|
| 分页合法 | `page >= 1`, `page_size ∈ [1, 100]` | `validate_pagination()` → 400 |
| sort_by 白名单 | `name/created_at/updated_at/file_size/rating` | `validate_sort_by()` → 400 |
| tag_ids 格式 | 逗号分隔数字 | `validate_tag_ids()` → 400 |
| tag_mode 枚举 | `all` / `any` | 默认 `any` |
| 软删除 3s 解锁 | DELETE → `pending_delete` + `unlock_at=T+3s` | 应用层计时器 |
| 详情 4 子表一致 | `COUNT` 子表 = 详情响应数量 | 防御性 assert |

### 1.4 c4 Organization 校验

| Spec 需求 | Contract 定义 | Validation |
|-----------|--------------|------------|
| capability 枚举 | 合法值见 `VALID_CAPABILITIES` | `Capability::validate()` |
| confidence 范围 | `[0.0, 1.0]` | DB CHECK + 应用层 assert |
| quality score 范围 | `[1.0, 5.0]` | DB CHECK + `QualityScore::validate()` |
| quality UNIQUE | `(model_id, dimension, source)` | DB UNIQUE 约束 |
| dependency 自循环 | `model_id != depends_on_id` | `Dependency::validate()` |
| relation_type 枚举 | `requires/compatible_with/variant_of` | `Dependency::validate()` |
| 标签 category 限定 | `category_key='model_tag'` | `POST /tags` 硬编码 |
| 删除仅 user scope | 不删 `scope='system'` 标签 | `DELETE model_tags` 前检查 |
| 批量操作上限 | `model_ids ≤ 1000` | `validate_batch_limit()` |
| FK CASCADE | 子表全部 `ON DELETE CASCADE` | DB FK 约束 |

### 1.5 c5 Recommend 校验

| Spec 需求 | Contract 定义 | Validation |
|-----------|--------------|------------|
| min_overall_score 范围 | `[1.0, 5.0]` | `validate_score_range()` → 400 |
| limit 范围 | `[1, 100]` | `validate_limit()` → 400 |
| min_dimension_scores 格式 | `dim:score,dim:score` | regex `^[a-z_]+:[0-9.]+(,[a-z_]+:[0-9.]+)*$` |
| dimension 枚举 | 见 `VALID_DIMENSIONS` | 每个 dim 白名单校验 |
| capability 枚举 | 见 `VALID_CAPABILITIES` | 每个 cap 白名单校验 |
| storage 枚举 | `hot/cold/external` | 枚举校验 |
| 默认过滤归档+冷库 | `is_archived=0 AND storage='hot'` | SQL WHERE 子句 |
| 缓存 TTL 1s | LRU TTL=1s | `RecommendCache::get()` 检查 elapsed |
| include_dependencies 按需 | 默认 `false` | 仅 `?include_dependencies=true` 时组装 |

### 1.6 c6 Cold Storage 校验

| Spec 需求 | Contract 定义 | Validation |
|-----------|--------------|------------|
| 同盘 vs 跨盘判定 | `is_same_disk()` 比较盘符/st_dev | `archive_model()` 前调用 |
| 跨盘 tempfile | `target_path.tmp` → rename | `archive_cross_disk()` |
| 已归档拒绝 | `storage='cold'` → 409 | `archive_model()` 入口检查 |
| 未归档拒绝恢复 | `storage='hot'` → 409 | `restore_model()` 入口检查 |
| 批量部分失败 | 每个独立处理，汇总 `results[]` | `batch_archive()` |
| 软标记独立 | `is_archived=1` 不移动文件 | PATCH 仅更新字段 |
| 孤儿确认 | `POST /orphans/cleanup` 需用户确认 | 应用层要求 |
| scan_history 写入 | archive/restore 后写 scan_history | 应用层保证 |

### 1.7 c7 Ecosystem 校验

| Spec 需求 | Contract 定义 | Validation |
|-----------|--------------|------------|
| expected_blake3 格式 | 64 字符小写十六进制 | regex `^[a-f0-9]{64}$` |
| Civitai URL 格式 | `https://civitai.com/api/download/models/...` | URL 解析 + host 校验 |
| target_path 父目录 | `create_dir_all` 确保存在 | 应用层 try create |
| 重复检测 | `SELECT id FROM models WHERE blake3_hash=?` | 409 Conflict |
| 下载原子性 | `.tmp` → rename → INSERT models | Worker 流程保证 |
| 取消清理 | cancel → `remove_file(.tmp)` | Worker cancel_rx |
| BLAKE3 校验 | actual ≠ expected → 失败 + 删文件 | Worker 完成步骤 |
| service_id=NULL | 不关联 AI 服务 | 硬编码 NULL |
| 03 CHECK 约束 | `capability IN (... 'model-download')` | migration 扩展 |

---

## 2. 输入校验规则（Rust 风格）

### 2.1 通用校验函数

```rust
/// 分页参数校验
pub fn validate_pagination(page: i64, page_size: i64) -> Result<(i64, i64), AppError> {
    if page < 1 {
        return Err(AppError::invalid_argument(903002, "page must be >= 1"));
    }
    if page_size < 1 || page_size > 100 {
        return Err(AppError::invalid_argument(903002, "page_size must be in [1, 100]"));
    }
    Ok((page, page_size))
}

/// 排序字段白名单校验
pub fn validate_sort_by(field: &str) -> Result<&str, AppError> {
    const ALLOWED: &[&str] = &["name", "created_at", "updated_at", "file_size", "rating"];
    if ALLOWED.contains(&field) {
        Ok(field)
    } else {
        Err(AppError::invalid_argument(903003,
            format!("invalid sort_by: '{field}', allowed: {}", ALLOWED.join(", "))))
    }
}

/// 排序方向校验
pub fn validate_sort_order(order: &str) -> Result<&str, AppError> {
    match order {
        "asc" | "desc" => Ok(order),
        other => Err(AppError::invalid_argument(903002, format!("invalid sort_order: {other}"))),
    }
}

/// tag_ids 格式校验（逗号分隔数字）
pub fn validate_tag_ids(raw: &str) -> Result<Vec<i64>, AppError> {
    raw.split(',')
        .filter(|s| !s.is_empty())
        .map(|s| s.trim().parse::<i64>()
            .map_err(|_| AppError::invalid_argument(903004, format!("invalid tag_ids: {raw}"))))
        .collect()
}

/// BLAKE3 格式校验（64 字符小写 hex）
pub fn validate_blake3_hash(hash: &str) -> Result<&str, AppError> {
    if hash.len() != 64 || !hash.chars().all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase()) {
        return Err(AppError::invalid_argument(907002, "expected_blake3 must be 64-char lowercase hex"));
    }
    Ok(hash)
}

/// 批量操作上限校验
pub fn validate_batch_limit(ids: &[i64], max: usize) -> Result<(), AppError> {
    if ids.len() > max {
        return Err(AppError::invalid_argument(904007, format!("ids exceeds limit of {max}")));
    }
    Ok(())
}

/// 评分范围校验
pub fn validate_score_range(score: f64) -> Result<f64, AppError> {
    if score < 1.0 || score > 5.0 {
        return Err(AppError::invalid_argument(905001, format!("score must be in [1.0, 5.0], got {score}")));
    }
    Ok(score)
}

/// confidence 范围校验
pub fn validate_confidence(c: f64) -> Result<f64, AppError> {
    if c < 0.0 || c > 1.0 {
        return Err(AppError::invalid_argument(904002, format!("confidence must be in [0.0, 1.0], got {c}")));
    }
    Ok(c)
}

/// storage 枚举校验
pub fn validate_storage(s: &str) -> Result<&str, AppError> {
    match s {
        "hot" | "cold" | "external" => Ok(s),
        other => Err(AppError::invalid_argument(905006, format!("invalid storage: {other}"))),
    }
}

/// min_dimension_scores 格式校验
pub fn validate_dimension_scores(raw: &str) -> Result<Vec<(String, f64)>, AppError> {
    let mut pairs = Vec::new();
    for part in raw.split(',') {
        let (dim, score_str) = part.split_once(':')
            .ok_or_else(|| AppError::invalid_argument(905003, "min_dimension_scores must be dim:score pairs"))?;
        let score: f64 = score_str.parse()
            .map_err(|_| AppError::invalid_argument(905003, format!("invalid score: {score_str}")))?;
        validate_score_range(score)?;
        if VALID_DIMENSIONS.binary_search(&dim).is_err() {
            return Err(AppError::invalid_argument(905004, format!("unknown dimension: {dim}")));
        }
        pairs.push((dim.to_string(), score));
    }
    Ok(pairs)
}

/// capability 枚举校验
pub fn validate_capability(cap: &str) -> Result<&str, AppError> {
    if VALID_CAPABILITIES.binary_search(&cap).is_err() {
        return Err(AppError::invalid_argument(905005, format!("unknown capability: {cap}")));
    }
    Ok(cap)
}

/// Civitai URL 格式校验
pub fn validate_civitai_url(url: &str) -> Result<&str, AppError> {
    if !url.starts_with("https://civitai.com/api/download/models/") {
        return Err(AppError::invalid_argument(907004, "invalid Civitai URL format"));
    }
    Ok(url)
}
```

---

## 3. 业务规则

### 3.1 扫描流程规则

```
Rule: SCAN_SKIP_MTIME
  IF models.mtime == file.mtime
    AND models.file_size == file.size
    AND models.hash IS NOT NULL
  THEN skip hash computation

Rule: SCAN_HASH_PRIORITY
  TRY blake3_hash_stream(file) FIRST
  CATCH (FileBusy | PermissionDenied | TimedOut) → fallback to sha256
  CATCH NotFound → error, no fallback
  CATCH sha256 also fails → skip file

Rule: SCAN_ORPHAN_CHECK
  AFTER scan complete:
    SELECT file_path FROM models WHERE storage='hot'
    FOR each: stat(file_path) → not found → mark for cleanup
```

### 3.2 软删除规则

```
Rule: SOFT_DELETE_3S
  DELETE /models/:id → status=pending_delete, unlock_at=now+3s
  IF confirm-delete within 3s → hard delete (CASCADE)
  IF cancel-delete within 3s → is_archived=1 (recoverable)
  IF timeout → auto-confirm (hard delete)
```

### 3.3 归档规则

```
Rule: ARCHIVE_SAME_DISK
  IF is_same_disk(source, target) → tokio::fs::rename (instant)

Rule: ARCHIVE_CROSS_DISK
  copy(source, target.tmp) → rename(.tmp, target) → remove_file(source)
  ON copy failure → remove_file(.tmp) → rollback → return 500
  ON rename failure → remove_file(.tmp) → return 500
  ON remove_file failure → warning (archived successfully)
```

### 3.4 推荐查询规则

```
Rule: RECOMMEND_DEFAULT_FILTER
  WHERE m.is_archived = 0
    AND m.storage = 'hot'
    AND m.lifecycle_state IN ('scanned', 'identified')

Rule: RECOMMEND_4_STEP_JOIN
  Step 1: EXISTS (SELECT 1 FROM capabilities WHERE ...) — capability filter
  Step 2: m.id IN (SELECT model_id FROM quality_scores WHERE ...) — score filter
  Step 3: m.id IN (SELECT model_id FROM recommendations WHERE task LIKE ...) — keyword filter
  Step 4: ORDER BY m.rating DESC, m.name ASC LIMIT N

Rule: RECOMMEND_CACHE_TTL
  cache key = SHA256(sorted_query_string)
  TTL = 1s
  ON model:metadata_updated → invalidate_all()
```

### 3.5 标签写入规则

```
Rule: TAG_CATEGORY_LOCK
  ALL tags INSERT by 09 module MUST have category_key='model_tag'
  BEFORE INSERT model_tags:
    SELECT category_key FROM tags WHERE id=?
    IF category_key != 'model_tag' → 904006 REJECT

Rule: TAG_DELETE_SCOPE
  DELETE FROM model_tags WHERE model_id=? AND tag_id=?
  DO NOT DELETE FROM tags (keep global tag dictionary)
  DO NOT DELETE system-scoped tags (scope='system' → 904005 REJECT)
```

### 3.6 依赖关系规则

```
Rule: DEPENDENCY_NO_SELF_LOOP
  model_id != depends_on_id (DB CHECK + app assert)

Rule: DEPENDENCY_UNIQUE_TRIPLE
  UNIQUE(model_id, depends_on_id, relation_type)

Rule: REVERSE_DEPENDENCY_QUERY
  SELECT m.id, m.name, d.relation_type, d.is_required
  FROM dependencies d JOIN models m ON m.id = d.model_id
  WHERE d.depends_on_id = ?
```

---

## 4. 不变式断言（Rust 风格）

```rust
/// 启动时全局不变式校验
pub async fn verify_all_invariants(pool: &SqlitePool) -> Result<(), Vec<String>> {
    let mut violations = Vec::new();

    // I1: hash 互斥双列
    let hash_violations: Vec<(i64, String)> = sqlx::query_as(
        "SELECT id, name FROM models WHERE (blake3_hash IS NOT NULL) = (sha256_hash IS NOT NULL)"
    ).fetch_all(pool).await.unwrap_or_default();
    for (id, name) in &hash_violations {
        violations.push(format!("I1 VIOLATION: model {id} ({name}) has both or neither hash"));
    }

    // I2: 无自循环依赖
    let self_loop: Vec<i64> = sqlx::query_scalar(
        "SELECT model_id FROM dependencies WHERE model_id = depends_on_id"
    ).fetch_all(pool).await.unwrap_or_default();
    for id in &self_loop {
        violations.push(format!("I2 VIOLATION: self-loop dependency on model {id}"));
    }

    // I3: tag category 限定
    let cross_category: Vec<(i64, i64, String)> = sqlx::query_as(
        "SELECT mt.id, mt.tag_id, t.category_key FROM model_tags mt JOIN tags t ON t.id = mt.tag_id WHERE t.category_key != 'model_tag'"
    ).fetch_all(pool).await.unwrap_or_default();
    for (mt_id, tag_id, cat) in &cross_category {
        violations.push(format!("I3 VIOLATION: model_tag {mt_id} references tag {tag_id} with category '{cat}'"));
    }

    if violations.is_empty() { Ok(()) } else { Err(violations) }
}
```

---

## 5. 校验分层总结

| 层 | 校验内容 | 失败行为 |
|----|---------|---------|
| **DB CHECK** | hash 互斥、自循环、score 范围、confidence 范围、UNIQUE 约束 | SQLITE_CONSTRAINT error |
| **DB FK** | model_id 存在性、CASCADE 删除 | SQLITE_CONSTRAINT error |
| **应用层-入口** | 输入格式、枚举白名单、范围 | 400 + 错误码 |
| **应用层-业务** | 归档状态、标签 scope、重复检测 | 409 / 403 / 400 |
| **应用层-启动** | 04 兼容性、schema_version | 启动失败 + 提示 |
| **应用层-防御** | 不变式周期性校验 | warning 日志 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 7 个 capability 全覆盖三栏对照 + 15 个通用校验函数 + 6 组业务规则 + 不变式断言 |
