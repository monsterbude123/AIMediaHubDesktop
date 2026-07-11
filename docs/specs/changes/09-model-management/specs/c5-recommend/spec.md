# C5: Recommend（智能推荐）

> **Workbench 映射**: Dialog — ModelsPage 顶栏 [智能推荐] 按钮触发全屏面板
> **Capability**: 基于 capabilities + quality_scores + recommendations 三表 JOIN 的智能推荐查询 + "我想要 XXX" 自由输入面板
> **来源**: [design.md §6.4](../design.md#64-智能推荐基于-capabilities--quality_scores) + [design.md §9.5](../design.md#95-诊断与统计) + [design.md §11 Phase 3 F-19/F-20](../design.md#phase-3--智能与生态-4-周)
> **依赖**: c1（4 张子表已迁移）+ c3（详情页有 rating 字段）+ c4（5 子表 CRUD 完整）
> **产出**: `services/recommend/` RecommendationService + 4 步 JOIN SQL + Top 10 + 依赖完整性注解 + 推荐面板 UI

---

## 1. Capability 范围

本 capability 包含：

1. **多维推荐查询 API**: `GET /api/v1/models/recommend?task=...&capability=...&min_overall_score=4.0&min_dimension_scores=image_quality:4.0,voice_naturalness:4.5&storage=hot&family=sdxl&limit=10`
2. **4 步 JOIN 流水线**:
   - 步骤 1: capabilities 匹配（IN 子句 + 至少一条命中）
   - 步骤 2: quality_scores 过滤（7 维度任意组合）
   - 步骤 3: recommendations 关键词匹配（LIKE + OR 组合）
   - 步骤 4: rating DESC 排序 + LIMIT
3. **依赖完整性注解**: 每个推荐项附带"已安装依赖 N"和"缺失依赖 M"
4. **known-models 缺失依赖引用**: 缺失依赖若是 known-models.yaml 里的 → 返回 `known_models_ref`（不下地本地查询）
5. **"我想要 XXX" 自由输入面板**: 输入中文/英文 task → 自然语言 → 拆词 → LIKE 匹配
6. **Top 10 + 总数**: 返回 `items[]` + `total`
7. **缓存**: 同一 query 1s 内复用结果（in-process LRU）

**不包含**：

- AI 语义理解（仅 LIKE 关键词匹配；NLP 拆词委托给 Phase 4 F-34）
- 个性化推荐（无用户历史；冷启动为主）
- 跨平台在线推荐（Phase 3 在线匹配另算）
- 详情页本身（c3）

---

## 2. 前置依赖

- **c1**: capabilities / quality_scores / recommendations / dependencies 表已迁移
- **c3**: models 表 rating 字段 + storage / is_archived 字段已就位
- **c4**: 详情页有 UI 入口（"智能推荐" Tab）

---

## 3. BDD Scenarios

### Scenario 1: 基础推荐查询（capability 单一 + 评分过滤）

```
Given models 表有 50 个 checkpoint 标记 capability='text_to_image'，其中 12 个 quality_scores (overall, score>=4.0)
When  GET /api/v1/models/recommend?capability=text_to_image&min_overall_score=4.0&limit=10
Then  返回 200 + { items: [10 个], total: 12 }
And   items 按 m.rating DESC, m.name ASC 排序
And   每个 item 含 id, name, type, family, rating, capabilities[], scores{}
And   SQL 执行时间 < 50ms（SQLite WAL + 索引）
```

### Scenario 2: 多 capability 联合匹配（OR 语义）

```
Given models 表有 5 个 capability IN ('text_to_image', 'image_to_image') 的 checkpoint
When  GET /api/v1/models/recommend?capability=text_to_image,image_to_image&min_overall_score=4.0
Then  返回 5 个 model（被任意 capability 命中即算匹配，OR 语义）
And   SQL: WHERE EXISTS (SELECT 1 FROM capabilities c WHERE c.model_id=m.id AND c.capability IN (...))
```

### Scenario 3: 多维度评分组合过滤

```
Given models 表 id=42 quality_scores 维度 image_quality=4.5, prompt_following=4.0
Given models 表 id=43 quality_scores 维度 image_quality=3.5, prompt_following=4.5
When  GET /api/v1/models/recommend?capability=text_to_image&min_dimension_scores=image_quality:4.0,prompt_following:4.0
Then  仅 id=42 通过（id=43 的 image_quality=3.5 不达标）
And   SQL: WHERE m.id IN (SELECT model_id FROM quality_scores WHERE dimension='image_quality' AND score>=4.0)
       AND m.id IN (SELECT model_id FROM quality_scores WHERE dimension='prompt_following' AND score>=4.0)
```

### Scenario 4: 推荐用途关键词匹配

```
Given models 表 id=10 (SDXL-1.0) 有 recommendations: [task="写实人像", priority=10]
Given models 表 id=11 (SDXL-1.0-anime) 有 recommendations: [task="动漫角色", priority=8]
When  GET /api/v1/models/recommend?task=写实
Then  仅 id=10 通过（id=11 的 task 不含"写实"）
And   SQL: WHERE m.id IN (SELECT model_id FROM recommendations WHERE task LIKE '%写实%' OR description LIKE '%写实%')
```

### Scenario 5: 存储范围 + 归档过滤

```
Given models 表 id=50 storage='cold', is_archived=1
Given models 表 id=51 storage='hot', is_archived=0
When  GET /api/v1/models/recommend?capability=text_to_image&storage=hot
Then  仅 id=51 通过（id=50 被 storage != 'hot' 过滤）
And   SQL: AND m.storage = 'hot' AND m.is_archived = 0
```

### Scenario 6: 依赖完整性注解（已安装 vs 缺失）

```
Given models 表 id=10 (SDXL-1.0) 在推荐结果里
Given id=10 有 2 条 requires 依赖（id=20, id=21 本地均存在）+ 1 条 compatible_with 依赖（id=22 本地不存在但 known-models.yaml 有）
When  GET /api/v1/models/recommend?capability=text_to_image&include_dependencies=true
Then  id=10 的 items[].installed_dependencies=2, missing_dependencies=1
And   missing_dependencies[0].known_models_ref="known-models.yaml#sdxl-turbo"
And   SQL: 应用层组装而非一次 SQL（跨 2 表 JOIN 性能更稳）
```

### Scenario 7: 推荐查询缓存（1s 内复用）

```
Given 同一 query "capability=text_to_image&min_overall_score=4.0" 在 1s 内被调用 5 次
When  第 5 次调用时
Then  仅第 1 次执行 SQL（耗时 ~30ms）
And   第 2-5 次从 LRU 缓存返回（耗时 < 1ms）
And   缓存 key 为 SHA256(query_string 排序后) → Result
```

### Scenario 8: 推荐查询参数校验失败

```
When  GET /api/v1/models/recommend?min_overall_score=99  # 越界
Then  返回 400 + { code: 905001, message: "min_overall_score must be in [1.0, 5.0]" }
When  GET /api/v1/models/recommend?limit=999  # 超上限
Then  返回 400 + { code: 905002, message: "limit must be in [1, 100]" }
When  GET /api/v1/models/recommend?min_dimension_scores=invalid  # 格式错误
Then  返回 400 + { code: 905003, message: "min_dimension_scores must be dimension:score pairs" }
```

### Scenario 9: 空结果 + 推荐建议

```
When  GET /api/v1/models/recommend?capability=video_super_resolution&min_overall_score=5.0
Then  返回 200 + { items: [], total: 0, suggestions: ["尝试降低 min_overall_score 到 4.0", "上传视频超分模型后重试"] }
And   suggestions 是静态提示，不调用 AI
```

### Scenario 10: 跨 family 过滤

```
When  GET /api/v1/models/recommend?capability=text_to_image&family=sdxl,flux.1
Then  返回 family IN ('sdxl', 'flux.1') 的 models
And   SQL: AND m.model_family IN ('sdxl', 'flux.1')
```

---

## 4. Invariants

### I1: 推荐查询响应时间 < 50ms（万行级数据）

```
SQLite WAL 模式下，4 步 JOIN 在 10000 行级 models + 50000 行级 quality_scores + 5000 行级 recommendations 上
  单次查询耗时 < 50ms
依赖索引:
  - capabilities(capability, model_id) 复合索引（步骤 1）
  - quality_scores(dimension, score, model_id) 复合索引（步骤 2）
  - recommendations(task, model_id) 复合索引（步骤 3）
  - models(rating DESC, name ASC) 复合索引（步骤 4）
```

**为什么**: 推荐是高频入口（用户每次输入 task 都查），慢查询会让产品失去价值。50ms 是用户感知"即时"的下限。

### I2: rating 与 quality_scores.overall 同步（应用层）

```
任意 m.rating 的值 === 同一 model 的 quality_scores WHERE dimension='overall' AND source='manual' 的最新 score
或 === quality_scores WHERE source='known_models' AND dimension='overall' 的 score
应用层：PATCH /api/v1/models/:id/quality-scores 时同步更新 m.rating
```

**为什么**: UI 排序和详情页头部用 `rating`，推荐查询可能同时过滤 `rating DESC` 和 `quality_scores.score`，避免两个字段不一致导致推荐结果矛盾。

### I3: 推荐结果不含归档 + 软删除 + 冷库（除非显式 query）

```
默认推荐结果必须满足:
  m.is_archived = 0 AND m.storage = 'hot' AND m.lifecycle_state IN ('scanned', 'identified')
显式 query 参数可覆盖（如 ?storage=cold 可查冷库）
```

**为什么**: 推荐给"现在能用"的模型。归档 + 冷库 + 软删除的模型在主推荐流里不出现。

### I4: 依赖完整性注解仅当 `include_dependencies=true` 时组装

```
默认 query 不返回 dependencies（避免 80% 场景的额外 N+1 查询）
仅当 ?include_dependencies=true 时:
  - 已安装依赖数 = SELECT COUNT(*) FROM dependencies d JOIN models m ON m.id=d.depends_on_id WHERE d.model_id=?
  - 缺失依赖数 = SELECT COUNT(*) FROM dependencies d WHERE d.model_id=? AND d.depends_on_id NOT IN (SELECT id FROM models)
  - known-models 引用 = known-models.yaml 解析（应用层，不入 DB）
```

**为什么**: 80% 推荐场景是"我想知道有什么模型能用"，不关心依赖。详情页跳过去看。

### I5: 推荐查询结果不缓存超过 1s（失效性保证）

```
LRU 缓存 TTL = 1s
失效触发: 任意 models / quality_scores / recommendations 表写入（subscribe model:metadata_updated 事件）
```

**为什么**: 1s 缓存避免相同 query 短时间内重复执行 SQL；超过 1s 必刷新，避免"刚加的评分没生效"。

---

## 5. E2E Scenarios

### E2E-1: 完整智能推荐链路

```
1. 用户在 ModelsPage 顶部「智能推荐」输入框输入："我想要写实人像"
2. 前端 200ms 防抖后调用 GET /api/v1/models/recommend?task=写实&capability=text_to_image,image_to_image&min_overall_score=4.0&include_dependencies=true
3. 后端 SQL 执行 4 步 JOIN，返回 Top 10 + 依赖信息
4. 前端渲染"推荐结果"卡片列表，每卡片含:
   - 模型名 + 类型 + family
   - 评分（5 星）
   - capabilities chip
   - 依赖摘要："✓ 2/3 依赖已安装" / "⚠ 缺失 VAE"
5. 用户点击某卡片 → 跳转到 /models/:id 详情页
6. 全部通过
```

### E2E-2: 评分组合筛选链路

```
1. 用户在推荐面板展开「高级筛选」→ 选 dimension=image_quality min=4.5 + prompt_following min=4.0
2. 前端拼接 query: ?min_dimension_scores=image_quality:4.5,prompt_following:4.0
3. 后端解析 → 2 个 WHERE m.id IN (...) 子句
4. 结果数从 12 降为 5
5. 全部通过
```

### E2E-3: 依赖完整性警告链路

```
1. 用户在推荐面板点开"展开依赖"按钮
2. 前端带 include_dependencies=true 重发请求
3. 后端为每个 item 单独查 dependencies（最多 10 次小查询）
4. 返回 installed_dependencies + missing_dependencies[]
5. 前端在每卡片底部显示"⚠ 缺失依赖: VAE (sdxl_vae)"
6. 用户点"自动补全"按钮 → 跳转到 c7 下载对话框
7. 全部通过
```

### E2E-4: 缓存命中链路（性能验证）

```
1. 用户在 100ms 内连续 5 次点击"刷新"按钮（相同 query）
2. Network 面板显示: 第 1 次耗时 30ms，第 2-5 次耗时 < 2ms
3. 1s 后再点刷新 → 重新执行 SQL（30ms）
4. 全部通过
```

---

## 6. API Contract

| Method | Path | Query | Response |
|--------|------|-------|----------|
| GET | `/api/v1/models/recommend` | `task?` `capability?` `min_overall_score?` `min_dimension_scores?` `storage?` `family?` `framework?` `include_dependencies?` `limit?` `offset?` | `200 { items, total, suggestions?, cache_hit? }` |
| GET | `/api/v1/models/recommend/cache-stats` | — | `200 { hits, misses, hit_rate, size, capacity }` |
| DELETE | `/api/v1/models/recommend/cache` | — | `200 { cleared: true }` |

### 6.1 Query 参数详解

| 参数 | 类型 | 范围 | 默认 | 说明 |
|------|------|------|------|------|
| `task` | string | — | — | 关键词，LIKE 匹配 recommendations.task/description |
| `capability` | string \| string[] | 见 design §4.2 | — | 能力过滤，逗号分隔表示 OR |
| `min_overall_score` | number | [1.0, 5.0] | — | quality_scores.overall.score 阈值 |
| `min_dimension_scores` | string | — | — | 格式：`dim1:score1,dim2:score2` |
| `storage` | string | `hot`/`cold`/`external` | `hot` | 存储位置过滤 |
| `family` | string \| string[] | — | — | family 过滤，逗号分隔 |
| `framework` | string \| string[] | — | — | framework 过滤 |
| `include_dependencies` | bool | — | `false` | 是否组装依赖信息 |
| `limit` | int | [1, 100] | `10` | Top N |
| `offset` | int | [0, ∞) | `0` | 分页偏移 |

### 6.2 Response Schema

```json
{
  "items": [
    {
      "id": 10,
      "name": "SDXL-1.0-base",
      "type": "checkpoint",
      "family": "sdxl",
      "framework": "diffusers",
      "rating": 4.5,
      "capabilities": ["text_to_image", "image_to_image", "inpainting"],
      "scores": {
        "overall": 4.5,
        "image_quality": 5.0,
        "prompt_following": 4.5,
        "community_recognition": 5.0
      },
      "recommendations": [
        { "task": "写实人像", "priority": 10 }
      ],
      "tags": ["写实", "开源", "通用"],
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
```

---

## 7. 4 步 JOIN SQL 详细

### 7.1 步骤 1: capabilities 匹配

```sql
-- 至少一条 capability 命中（OR 语义）
SELECT m.*
FROM models m
WHERE EXISTS (
    SELECT 1 FROM capabilities c
    WHERE c.model_id = m.id
      AND c.capability IN ('text_to_image', 'image_to_image')
)
  AND m.is_archived = 0
  AND m.storage = 'hot'
  AND m.lifecycle_state IN ('scanned', 'identified');
```

### 7.2 步骤 2: quality_scores 过滤

```sql
-- 整体评分
AND m.id IN (
    SELECT model_id FROM quality_scores
    WHERE dimension = 'overall' AND score >= 4.0
)

-- 多维度评分（每个维度一个 IN 子句）
AND m.id IN (
    SELECT model_id FROM quality_scores
    WHERE dimension = 'image_quality' AND score >= 4.0
)
AND m.id IN (
    SELECT model_id FROM quality_scores
    WHERE dimension = 'prompt_following' AND score >= 4.0
);
```

### 7.3 步骤 3: recommendations 关键词匹配

```sql
-- 关键词 LIKE 匹配 task 或 description
AND m.id IN (
    SELECT model_id FROM recommendations
    WHERE task LIKE '%写实%' OR description LIKE '%写实%'
);
```

### 7.4 步骤 4: 排序 + LIMIT

```sql
ORDER BY m.rating DESC, m.name ASC
LIMIT 10 OFFSET 0;
```

### 7.5 完整 SQL（组装）

```sql
SELECT m.id, m.name, m.model_type, m.model_family, m.framework, m.rating
FROM models m
WHERE EXISTS (
    SELECT 1 FROM capabilities c
    WHERE c.model_id = m.id
      AND c.capability IN (/* capability 列表 */)
)
  AND m.is_archived = 0
  AND m.storage = 'hot'
  AND m.lifecycle_state IN ('scanned', 'identified')
  AND m.model_family IN (/* family 列表，可选 */)
  /* ... min_dimension_scores 子句 ... */
  AND m.id IN (
    SELECT model_id FROM recommendations
    WHERE task LIKE :task_keyword OR description LIKE :task_keyword
  )
GROUP BY m.id  -- 去重（capabilities 多对多）
ORDER BY m.rating DESC, m.name ASC
LIMIT :limit OFFSET :offset;
```

### 7.6 性能优化要点

- **强制索引**: `CREATE INDEX idx_models_rating_name ON models(rating DESC, name ASC);`
- **capabilities 复合索引**: `CREATE INDEX idx_cap_cap_model ON capabilities(capability, model_id);`
- **quality_scores 复合索引**: `CREATE INDEX idx_quality_dim_score ON quality_scores(dimension, score);`
- **EXISTS 而非 IN**: EXISTS 在大表上更优（半连接语义）
- **GROUP BY 去重**: capabilities 多对多导致 m.id 重复，必须 GROUP BY
- **应用层组装 scores**: 单条 SQL 取 m.*，应用层批量查 quality_scores（避免 JOIN 7 张表行膨胀）

---

## 8. 依赖完整性算法

```rust
async fn enrich_with_dependencies(
    pool: &SqlitePool,
    items: &[ModelSummary],
) -> Result<Vec<ModelWithDeps>> {
    let mut results = Vec::with_capacity(items.len());
    for item in items {
        let deps = sqlx::query!(
            r#"
            SELECT d.id, d.depends_on_id, d.relation_type, d.is_required,
                   m.id as "m_id?", m.name as "m_name?", m.storage as "m_storage?"
            FROM dependencies d
            LEFT JOIN models m ON m.id = d.depends_on_id
            WHERE d.model_id = ?
            "#,
            item.id
        )
        .fetch_all(pool)
        .await?;

        let (installed, missing) = deps.into_iter().partition::<Vec<_>, _>(|d| d.m_id.is_some());

        let known_models_refs = missing.iter()
            .filter_map(|d| lookup_known_models(&d.m_name.clone()?).map(|r| r))
            .collect::<Vec<_>>();

        results.push(ModelWithDeps {
            base: item.clone(),
            installed_dependencies: installed.len(),
            missing_dependencies: missing.len(),
            missing_dependencies_detail: missing.into_iter().map(|d| MissingDep {
                model_id: None,
                name: d.m_name.unwrap_or_default(),
                known_models_ref: lookup_known_models(&d.m_name.unwrap_or_default()),
            }).collect(),
        });
    }
    Ok(results)
}
```

**复杂度**: O(N * deps) 额外查询，N=10 时 10 次小查询（每次 < 5ms），可接受。

---

## 9. LRU 缓存实现

```rust
pub struct RecommendCache {
    capacity: usize,                    // 100 entries
    ttl: Duration,                      // 1s
    cache: Arc<Mutex<HashMap<String, CacheEntry>>>,
}

#[derive(Clone)]
struct CacheEntry {
    result: RecommendResult,
    created_at: Instant,
}

impl RecommendCache {
    pub fn get(&self, key: &str) -> Option<RecommendResult> {
        let cache = self.cache.lock().unwrap();
        if let Some(entry) = cache.get(key) {
            if entry.created_at.elapsed() < self.ttl {
                return Some(entry.result.clone());
            }
        }
        None
    }

    pub fn put(&self, key: String, result: RecommendResult) {
        let mut cache = self.cache.lock().unwrap();
        if cache.len() >= self.capacity {
            // LRU 淘汰（按 created_at 最早的）
            if let Some(oldest_key) = cache.iter()
                .min_by_key(|(_, v)| v.created_at)
                .map(|(k, _)| k.clone())
            {
                cache.remove(&oldest_key);
            }
        }
        cache.insert(key, CacheEntry { result, created_at: Instant::now() });
    }
}
```

**失效策略**: 订阅 `model:metadata_updated` 事件 → `recommend_cache.invalidate_all()`。

**为什么不永久缓存**: 评分 / 推荐随时在编辑，1s 内复用已足够。

---

## 10. Error Codes

| 码 | 场景 |
|----|------|
| 905001 | `min_overall_score` 越界 [1.0, 5.0] |
| 905002 | `limit` 越界 [1, 100] |
| 905003 | `min_dimension_scores` 格式错误（应 `dim:score,dim:score`） |
| 905004 | `dimension` 值不在 7 个固定维度内 |
| 905005 | `capability` 值不在合法能力列表内 |
| 905006 | `storage` 值不在 hot/cold/external 内 |
| 905007 | 查询执行超时（>5s） |

---

## 11. Out of Scope

- **AI 语义理解**（仅 LIKE 关键词；Phase 4 F-34 引入 embedding 搜索）
- **个性化推荐**（无用户历史画像；冷启动为主）
- **跨平台在线推荐**（Phase 3 在线匹配另算）
- **推荐理由生成**（仅显示已知元数据，不生成"为什么推荐"文案）
- **协同过滤**（用户-模型交互数据未采集）
- **推荐结果导出**（UI 内部消费）
- **详情页本身**（c3）

---

## 12. 与 design v1.2.0-final 的对齐

| design 章节 | 引用 | 本 spec 体现 |
|------------|------|------------|
| §6.4 智能推荐 | 4 步 JOIN | §7 完整 SQL + BDD Scenarios 1-4 |
| §6.3 依赖图 | 三段展示 | §8 依赖完整性算法 + I4 + E2E-3 |
| §9.5 GET /api/v1/models/recommend | API 端点 | §6 API Contract |
| §9.5 GET /api/v1/models/stats | 统计 | 不在本 spec（c3 detail-view 范围） |
| §11 Phase 3 F-19 | 推荐查询 | Capability 范围 + Scenarios |
| §11 Phase 3 F-20 | 推荐 UI | E2E-1（自由输入面板） |
| §12.1 风险 #4 | 跨盘归档 | 不在本 spec（c6） |
| §12.1 风险 #6 | 依赖图启发式 | 依赖数据由 c4 用户编辑，本 spec 只查询 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 4 步 JOIN + 依赖完整性 + LRU 缓存 + 自由输入面板，10 BDD + 5 Invariants + 4 E2E + 7 错误码 |
