# Validation Rules — 25-asset-deduplication

> **变更**: 25-asset-deduplication
> **基线 Spec**: [docs/specs/changes/25-asset-deduplication/spec.md](../../../../specs/changes/25-asset-deduplication/spec.md)
> **配套文档**: [domain-models.md](./domain-models.md) | [api-contracts.md](./api-contracts.md)
> **目的**: 文档化所有**业务规则 + 决策点 + 跨边界处理**

---

## 1. 业务规则清单

### BR-1: 重复判定 = `file_hash` 出现 ≥ 2 次

**规则**: `GROUP BY file_hash HAVING COUNT(*) > 1`

- `file_hash IS NULL` 的资产**不参与**重复判定（扫描未完成的资产没有 hash）
- 大小写敏感（SHA256 全部小写 hex）
- 利用 `idx_assets_file_hash` 索引（schema.sql:32）

**SQL**:
```sql
SELECT file_hash, COUNT(*) AS count
FROM assets
WHERE file_hash IS NOT NULL
GROUP BY file_hash
HAVING COUNT(*) > 1;
```

### BR-2: file_type 范围限定

**默认范围**: `image,video`（Phase 1，与 Intake A6 一致）

- `file_type` 缺省 → 服务端使用 `image,video`
- `file_type` 显式传 `""` 或全空 token → 400 + 103001
- `file_type` 显式传 `audio,3d_model` → 客户端可控，**服务端不加白名单**（proposal §2.2 Non-Goal）

**Token 解析规则**:
- 逗号分隔，trim 前后空白
- 空 token 过滤
- 全空 → 400

```rust
let types: Vec<&str> = ft.split(',').map(|s| s.trim()).filter(|s| !s.is_empty()).collect();
if types.is_empty() { return Err(103001); }
```

### BR-3: items 排序 = `modified_time ASC`

**规则**: `DuplicateGroup.items` 按 `modified_time` 升序排列

- 第一条 = `earliest_modified`
- 最后一条 = `latest_modified`
- 同时间 → 内部 `id ASC` 兜底（确保 stable order）

**SQL**:
```sql
SELECT ... FROM assets WHERE file_hash = ? ORDER BY modified_time ASC, id ASC;
```

### BR-4: page_size 约束

**规则**: `page_size ∈ [1, 100]`

- `page_size = 0` → 400
- `page_size > 100` → 400
- 默认 `page_size = 50`
- 默认 `page = 1`

### BR-5: DedupeStrategy 枚举严格性

**规则**: 三个值之一，否则 400 + 103001

- `keep_newest` — 保留 MAX(modified_time)
- `keep_oldest` — 保留 MIN(modified_time)
- `keep_all` — no-op，返回 note 字段

**反序列化失败处理**:
- 缺字段 → `axum::Json::from_json` 拒绝 → 422 (但项目可能映射为 400，参照现有 103001 语义)
- 未知值 → serde error → 同上

### BR-6: 跨挂载点保护（INV-4）

**规则**: 同一 `file_hash` 若 `COUNT(DISTINCT mount_id) > 1` → **永不**删除

- 进入 `DedupeResponse.skipped[]`
- `reason = "cross_mount_duplicates"`
- `item_ids` = 该 hash 下所有 asset_id

**判断 SQL**:
```sql
SELECT file_hash
FROM assets
WHERE file_hash IS NOT NULL
GROUP BY file_hash
HAVING COUNT(*) > 1 AND COUNT(DISTINCT mount_id) > 1;
```

### BR-7: 缩略图清理失败不阻塞（INV-3）

**规则**: `fs::remove_file(thumbnail_path)` 失败不触发回滚

- `NotFound` → 视为成功（幂等）
- 其他错误 → `tracing::warn!` + `thumbnail_cleanup_warnings++`
- 永远不阻塞主事务

### BR-8: `keep_all` 是 no-op

**规则**: `strategy=keep_all` 立即返回成功响应

- 不进入查询数据库（除非需要 total_groups 用于 UI）
- 响应中:
  - `deleted_ids = []`
  - `kept_ids = []`
  - `skipped = []`
  - `note = "strategy=keep_all is no-op"`

### BR-9: Preview 模式 = 不可变

**规则**: `preview=true` 与 `preview=false` 走同一处理流程，**唯一差异** = 跳 DELETE 步骤

- 仍执行: 重复组查询、cross_mount_filter、strategy 计算
- **不**执行: DELETE、缩略图清理
- 响应**结构相同**（`DedupeResponse`），但 `note="preview mode — no DB changes"`
- Preview 模式**不**持有扫描 advisory lock（避免与扫描冲突）

### BR-10: 0 重复组 = 空响应

**规则**: 数据库无重复时，响应 `200 + groups=[]`

- `total_groups = 0`
- `total_duplicates = 0`
- 不返回 404

---

## 2. 决策点 1: 事务粒度（开放问题 Q1）

### 2.1 候选方案

| 方案 | 描述 | 一致性 | 失败局部性 | 实现复杂度 |
|------|------|--------|-----------|-----------|
| **A: 单事务整批** | 一次 BEGIN，包含所有 DELETE | 强一致 | 全回滚 | 中（需 advisory lock 排序） |
| B: 逐 hash 事务 | 每组重复 hash 一个事务 | 弱一致 | 单组回滚 | 高（需追踪部分回滚） |
| C: 单条 DELETE 独立事务 | 每条资产一个事务 | 最弱 | 独立回滚 | 低（与 batch_delete 类似） |

### 2.2 选择：**A — 单事务整批**

**理由**:
1. **风险一致**: 删除是高风险操作，部分成功 + 部分失败让用户难以判断状态
2. **与 batch_delete 区分**: `POST /batch` 走"尽力而为"语义；`POST /dedupe` 走"原子性"语义 — 两个端点不冲突
3. **缩略图清理在事务外**: 即使主事务回滚，已在事务外删除的缩略图**不会恢复**（这是接受的 trade-off，因为缩略图是缓存）

**Trade-offs（已知接受）**:
- 缩略图删除是**单向**的（best-effort，无法回滚）
- 大量 DELETE 长时间事务可能锁住 assets 表
- 缓解: advisory lock + 单次操作上限（如 1000 个 group）

**SQL 实现**:
```rust
let mut tx = pool.begin().await?;
for id in &deleted_ids {
    sqlx::query("DELETE FROM assets WHERE id = ?")
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|e| {
            // ROLLBACK 自动通过 tx drop
            AppError::Critical { code: 100002, message: format!("去重执行失败: {}", e), ... }
        })?;
}
tx.commit().await?;
```

### 2.3 决策记录

| 选项 | 选择 | 备注 |
|------|------|------|
| 事务粒度 | **A** | 单事务整批，强一致 |
| 缩略图清理位置 | **事务外** | best-effort，无法回滚 |
| 部分失败行为 | **全回滚** | 返回 500 + rollback_reason |
| 用户决策 | **不需** | Proposal 默认假设即采用 A；Contract 阶段确认 |

---

## 3. 决策点 2: 与扫描的 Advisory Lock（开放问题 Q2）

### 3.1 机制

**实现**: 应用层 `tokio::sync::Mutex<()>` 跨**所有去重/扫描 handler**持有

**位置**: `AppState` 内共享字段（与 `scan_event_tx` 同级）

```rust
// src-tauri/src/lib.rs (或 AppState 定义处)
pub struct AppState {
    // ... 既有字段
    pub dedupe_lock: Arc<tokio::sync::Mutex<()>>,  // ← 新增
}
```

### 3.2 持锁流程

**`POST /dedupe` handler**:
```rust
pub async fn dedupe(
    State(state): State<AppState>,
    Json(req): Json<DedupeRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    // 1. 尝试获取锁
    let _guard = state.dedupe_lock.try_lock().map_err(|_| AppError::Error {
        code: 102001,
        message: "去重操作与扫描任务互斥".to_string(),
        status: StatusCode::CONFLICT,
    })?;
    
    // 2. 执行去重
    let result = DedupeService::execute(&state.pool, req).await?;
    
    // 3. _guard drop 时自动释放锁
    Ok(Json(result))
}
```

**扫描 handler**（scanner 模块）: 同样在 `state.dedupe_lock` 上 `try_lock`，失败则延迟重试或返回 409。

### 3.3 锁超时策略

| 场景 | 策略 |
|------|------|
| `dedupe` 等不到锁 | `try_lock` 立即返回 409 |
| 扫描等不到锁 | 已有重试机制，扫描启动前 `try_lock`，失败 → 推迟 1s 重试 |
| 长事务阻塞锁 | **无超时**（删除操作应在秒级完成） |

**关键**: 用 `try_lock` 而非 `lock().await`，避免去重请求挂死。

### 3.4 状态机

```
┌──────────────┐                  ┌──────────────┐
│   Idle       │                  │   Scanning   │
│              │   try_lock ✓     │              │
│ (lock free)  ├─────────────────►│ (lock held)  │
│              │                  │              │
│              │◄─────────────────┤              │
│              │   drop guard     │  scan end    │
└──────────────┘                  └──────────────┘
        ▲                                │
        │  try_lock                      │
        │  失败 (Scanning)               │
        │                                │
        │  ┌──────────────┐              │
        │  │  Deduping    │              │
        └──┤              │◄─────────────┘
           │ (lock held)  │  try_lock ✓
           │              │
           └──────────────┘
              drop guard
```

### 3.5 决策记录

| 选项 | 选择 | 备注 |
|------|------|------|
| 锁类型 | **`tokio::sync::Mutex<()>`** | 跨 await 友好；非 SQLite WAL 内置锁 |
| 锁位置 | **`AppState.dedupe_lock`** | 与 `scan_event_tx` 同级 |
| 持锁模式 | **`try_lock` + 立即 409** | 避免挂死 |
| 跨端点共享 | **dedupe + 扫描** | 其他端点不需要 |
| Preview 是否持锁 | **不持锁** | 避免阻塞扫描 → 反而无害 |

---

## 4. 跨挂载点识别算法

### 4.1 一次性查询（推荐）

```sql
-- 1. 找出所有跨盘重复 hash
SELECT file_hash
FROM assets
WHERE file_hash IS NOT NULL
GROUP BY file_hash
HAVING COUNT(*) > 1 AND COUNT(DISTINCT mount_id) > 1;
-- 结果: List<String> cross_mount_hashes
```

### 4.2 应用层过滤

```rust
fn partition_groups(
    all_groups: Vec<DuplicateGroup>,
) -> (Vec<DuplicateGroup>, Vec<DedupeSkipped>) {
    let mut deletable = Vec::new();
    let mut skipped = Vec::new();
    
    for group in all_groups {
        if group.mount_ids.len() > 1 {
            // 跨盘 — 跳过
            skipped.push(DedupeSkipped {
                file_hash: group.file_hash.clone(),
                reason: "cross_mount_duplicates".to_string(),
                item_ids: group.items.iter().map(|i| i.id).collect(),
            });
        } else {
            // 可删
            deletable.push(group);
        }
    }
    
    (deletable, skipped)
}
```

### 4.3 决策记录

| 选项 | 选择 | 备注 |
|------|------|------|
| 检测时机 | **Preview + Execute 都过滤** | 一致性 |
| 过滤位置 | **应用层** | 简单；SQL 仅做基础查询 |
| 跨盘 + 单盘混合组 | **按整组跳** | 不部分删除（简单） |

---

## 5. 缩略图清理失败的响应策略

### 5.1 三层防御

| 层 | 失败处理 |
|----|---------|
| L1: 事务内 DELETE | 失败 → ROLLBACK + 500 (100002) |
| L2: 事务外 fs::remove_file | 失败 → warn + warnings++，**不**触发回滚 |
| L3: API 响应 | 200 + warnings 数值 |

### 5.2 清理顺序

```
[事务内]
  DELETE FROM assets WHERE id = ?  ← 失败 = 500
  ↓
[COMMIT]
  ↓
[事务外，对每个 deleted_id]
  cleanup_thumbnail_best_effort(thumbnail_path)  ← 失败 = warnings++
  ↓
[返回响应]
  {
    deleted_ids: [...],
    thumbnail_cleanup_warnings: <count>,
    ...
  }
```

### 5.3 决策记录

| 选项 | 选择 | 备注 |
|------|------|------|
| 清理位置 | **事务外** | 接受 trade-off: 缩略图单向删除 |
| 失败处理 | **累加计数** | 不抛错 |
| 幂等性 | **NotFound 视为成功** | INV-3 |
| 日志 | **`tracing::warn!`** | 含 path + error |

---

## 6. `keep_all` 语义

### 6.1 行为

`strategy=keep_all` 时，端点：

1. **不**查询数据库（如果仅校验参数）— 实际为保持一致语义，仍会查询但**不**应用任何修改
2. 返回固定响应（`deleted_ids=[]` 等空集合 + `note`）
3. **不**持 advisory lock（避免与扫描冲突；no-op 不需要保护）

### 6.2 响应模板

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

### 6.3 决策记录

| 选项 | 选择 | 备注 |
|------|------|------|
| 是否查询 DB | **可选**（保持代码简单选查询） | 复用同一条路径 |
| 是否持锁 | **不持** | no-op 不影响扫描 |
| 前端埋点 | **不需要** | proposal §4.2 Q4 |
| `note` 字段值 | **固定字符串** | 用于前端识别 |

---

## 7. 跨盘保护优先级

### 7.1 处理顺序

```
输入: 重复组列表
  ↓
[1] cross_mount_filter (INV-4) → 跨盘组进入 skipped
  ↓
[2] strategy 过滤 (keep_newest/keep_oldest) → 计算 deleted_ids + kept_ids
  ↓
[3] single hash 但 count=1 (unique) → 自动从 group 列表中过滤（HAVING > 1 已处理）
  ↓
[4] 事务内 DELETE
  ↓
[5] 事务外 thumbnail cleanup
```

### 7.2 优先级矩阵

| 场景 | 处理 | 输出位置 |
|------|------|---------|
| 跨盘 + 多组内 | **全跳** | `skipped[]` |
| 单盘 + 多组内 | **按策略处理** | `deleted_ids` + `kept_ids` |
| 单盘 + 2 个 | **按策略处理** | `deleted_ids=1` + `kept_ids=1` |
| 单盘 + 1 个 | **不出现** | (HAVING > 1 排除) |
| file_hash NULL | **不出现** | (WHERE NOT NULL 排除) |

### 7.3 跨盘 + Preview 模式

**Preview 模式**同样应用跨盘保护：
- 跨盘组进入 `skipped[]`（与 Execute 一致）
- 不修改 DB（核心）
- 不持锁（避免阻塞扫描）

**关键**: Preview 必须**精确**反映 Execute 行为，让用户所见即所得。

---

## 8. 错误码与异常的映射

| 触发 | code | HTTP | 备注 |
|------|------|------|------|
| DB 连接失败 | 100001 | 500 | SQLx error 包装 |
| 事务内 DELETE 失败 | 100002 | 500 | rollback_reason details |
| dedupe_lock try_lock 失败 | 102001 | 409 | 扫描占用锁 |
| strategy 非法 | 103001 | 400 | 反序列化失败 |
| file_type 全空 | 103001 | 400 | 解析后 empty |
| page < 1 | 103001 | 400 | 现有逻辑 |
| page_size ∉ [1, 100] | 103001 | 400 | 现有逻辑 |
| Body 缺字段 | 422 → 103001 | 400 | serde 错误映射 |

---

## 9. 验收 Checklist（Implementer 用）

实现完成后逐条验证:

- [ ] `GET /duplicates` 在 BDD-1 数据下返回正确分组
- [ ] `GET /duplicates?file_type=image` 不含 video 资产
- [ ] `GET /duplicates` 在唯一 hash DB 下返回空 groups
- [ ] `GET /assets?duplicates_only=1` 仅返回重复 hash 的资产
- [ ] `GET /assets?duplicates_only=0` (缺省) 行为与原 list_assets 一致
- [ ] `POST /dedupe {strategy: "keep_newest"}` 删除同 hash 内最旧 N-1 条
- [ ] `POST /dedupe {strategy: "keep_oldest"}` 删除同 hash 内最新 N-1 条
- [ ] `POST /dedupe {strategy: "keep_all"}` 返回 note="...is no-op"
- [ ] `POST /dedupe {preview: true}` 不修改 DB，返回结构相同
- [ ] `POST /dedupe` 跨盘组全部进入 skipped，DB 不变
- [ ] `POST /dedupe` 在扫描中返回 409 + 102001
- [ ] `POST /dedupe` 源文件被占用 → 500 + 100002 + 全回滚
- [ ] 缩略图清理失败仅累加 warnings，不触发回滚
- [ ] 缩略图不存在时 NotFound 视为成功（幂等）

---

## 10. 与现有规则的对齐

| 规则来源 | 沿用 |
|---------|------|
| `delete_asset` CASCADE | ✅ assets.id ON DELETE CASCADE → aigc_meta / asset_tags 自动清 |
| `delete_asset` 缩略图清理 | ✅ best-effort pattern（INV-3） |
| `batch_delete` 响应形态 | ✅ 复用 `BatchDeleteFailure` |
| `list_assets` 排序白名单 | ✅ 不修改既有 sort_by |
| `scan:start` 错误码 | ✅ 102001 互斥语义 |
| `AppError` 错误形态 | ✅ `code` / `message` / `details` 统一 |

---

## 11. 文档版本

| 版本 | 日期 | 变更 |
|------|------|------|
| 1.0 | 2026-07-19 | 初版 — contract-writer 产出 |
