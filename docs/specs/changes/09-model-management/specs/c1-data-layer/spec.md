# C1: Data Layer（数据层）

> **Workbench 映射**: N/A — 纯数据层，无 UI 组件
> **Capability**: 8 张新表 DDL + 索引 + CHECK 约束 + 与 04-tag-system 共享 tags 主表 + schema_version 升级协议
> **来源**: [design.md §4](../design.md#4-数据模型) + [design.md §10.5](../design.md#105-与-04-tag-system-的-schema-共享协议)
> **依赖**: 01-scaffold-foundation（11 张表已就绪）+ 04-tag-system（tags / tag_categories / asset_tags 主表已存在）
> **产出**: `docs/contracts/schema.sql` 追加 8 张表 DDL + 9 索引 + 启动时 tag_categories 幂等注册

---

## 1. Capability 范围

本 capability 是 09 模块的"地基"，包含：

1. **8 张新表 DDL**：`models` / `capabilities` / `quality_scores` / `recommendations` / `dependencies` / `model_tags` / `scan_history` / `schema_version`
2. **与 04 共享主表**：`tags` / `tag_categories`（**不新建**，复用现有）
3. **9 索引**：5 张主表各 1-3 索引
4. **CHECK 约束**：`models` 表 hash 互斥双列、`dependencies` 自循环保护
5. **启动时初始化**：09 启动时检查并 `INSERT OR IGNORE` 注册 `tag_categories.key='model_tag'`
6. **schema_version 协议**：v1 初始 + 后续升级不破坏旧 skill

**不包含**：

- 任何 service 代码（c2-c7 实现）
- 任何 API 端点（c3-c7 实现）
- 任何 UI 原型（无 UI）

---

## 2. 前置依赖

- **01-scaffold-foundation**：11 张表已迁移，09 模块 DDL 追加到 schema.sql
- **04-tag-system**：`tags` / `tag_categories` / `asset_tags` 表已存在，09 启动时检查并注册
- **03-task-queue**：`aigc_tasks` 表的 CHECK 约束需扩展包含 `'model-download'`（由 03 团队在 schema.sql 同步追加，不属于本 capability）

---

## 3. BDD Scenarios

### Scenario 1: 9 模块首次启动（schema v1 初始化）

```
Given AIGC Media Hub 首次安装，DB 已迁移完成 11 张现有表
And   04-tag-system 已创建 tags / tag_categories / asset_tags 3 张表
When  09 模块启动
Then  检查 tag_categories 表是否含 key='model_tag' 的行
  And  不存在 → INSERT OR IGNORE 注册（key='model_tag', name='模型标签', scope='system', sort_order=100）
  And  存在 → 跳过（幂等）
And   检查 schema_version 表 → 期望至少 version=1
  And  不存在 → INSERT schema_version (1, '09 模块 7 张表初始 schema')
  And  存在 version < 1 → 报错提示升级
  And  存在 version >= 1 → 跳过（幂等）
And   启动成功，7 张新表可用
```

### Scenario 2: skill 端启动校验（schema_version 协议）

```
Given DB 已初始化 schema_version=1
When  modelscope-assistant skill 启动
Then  执行 SELECT MAX(version) FROM schema_version
And   期望 version >= skill 兼容的最低版本（v1）
  And  version >= 1 → 继续启动
  And  version < 1 → 拒绝启动并提示"请先升级 AIGC Media Desktop 09 模块至 v1.0+"
```

### Scenario 3: 04-tag-system 缺失时降级

```
Given DB 仅迁移了 11 张现有表，04-tag-system 模块未启用
When  09 模块启动
Then  执行 SELECT name FROM sqlite_master WHERE type='table' AND name IN ('tags','tag_categories','asset_tags')
And   期望 3 张表全部存在
  And  全部存在 → 继续启动
  And  任一缺失 → 启动失败并提示"请先升级 04-tag-system 至 v3.0+"
```

### Scenario 4: hash 互斥双列 CHECK 约束生效

```
Given models 表 DDL 已创建，包含 CHECK 约束 ((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))
When  尝试 INSERT INTO models (blake3_hash, sha256_hash) VALUES ('a1b2...', 'c3d4...')
Then  CHECK 约束触发 → 报错 "CHECK constraint failed: chk_models_hash_mutex"
And   blake3_hash 与 sha256_hash 二选一（不能同时为空，也不能同时非空）
```

### Scenario 5: dependencies 自循环保护

```
Given models 表已有 id=1 和 id=2 两条记录
When  尝试 INSERT INTO dependencies (model_id, depends_on_id, relation_type) VALUES (1, 1, 'requires')
Then  CHECK 约束 model_id != depends_on_id 触发 → 报错
And   防止自循环依赖关系
```

---

## 4. Invariants

### I1: hash 互斥双列永远成立

```
任意时刻，models 表的 blake3_hash 和 sha256_hash 必须有且仅有一个非空：
  - (blake3_hash IS NOT NULL) AND (sha256_hash IS NULL)，hash_algorithm='blake3'
  - (blake3_hash IS NULL) AND (sha256_hash IS NOT NULL)，hash_algorithm='sha256'

DB 层强制：CHECK ((blake3_hash IS NOT NULL) <> (sha256_hash IS NOT NULL))
应用层断言：每次 INSERT/UPDATE 后 SELECT hash_algorithm 与 hash 列匹配
```

**为什么**: 避免 by-hash 匹配时不知用哪个；保证 hash_algorithm 字段冗余存储的语义一致。

### I2: dependencies 关系无自循环

```
任意 (model_id, depends_on_id) 元组必须 model_id != depends_on_id
DB 层强制：CHECK (model_id != depends_on_id)
应用层断言：依赖图查询时递归检测环路（防御性，避免多步传递循环）
```

**为什么**: 自循环依赖是"模型依赖自己"逻辑悖论；多步循环（如 A→B→A）会破坏推荐查询。

### I3: 09 模块只写 category_key='model_tag' 的标签

```
model_tags 关联表的所有 tag_id 必须满足：
  SELECT t.id FROM tags t WHERE t.category_key = 'model_tag'

应用层断言：INSERT model_tags 前先 SELECT tags.id 校验 category_key
约束后果：09 模块不能跨 category 写入，避免污染 04 既有维度
```

**为什么**: 维持 04-tag-system 的 schema 权威性；09 是消费方，不修改其他 category。

### I4: schema_version 单调递增

```
任意时刻 schema_version 表的最大 version >= 当前应用要求的最低 version
应用层断言：09 启动时 SELECT MAX(version) FROM schema_version >= 1
迁移约束：新增 INSERT 必须用最大 version + 1
```

**为什么**: skill 端期望 schema_version 是单调递增的，能可靠地做版本兼容判断。

---

## 5. E2E Scenarios

### E2E-1: 完整首次启动链路

```
1. 全新安装 AIGC Media Hub，DB 为空
2. 01-scaffold-foundation 迁移 11 张现有表
3. 04-tag-system 迁移 tags / tag_categories / asset_tags
4. 09 模块启动 → 检查 4 张表存在（11 + 3 共享）→ 注册 tag_categories.key='model_tag' → 迁移 7 张新表 + schema_version
5. 验证：SELECT name FROM sqlite_master WHERE type='table' → 18 张表（11 + 3 共享 + 7 09 新建，注：system_settings 算 1 张）
6. 验证：SELECT * FROM schema_version → 1 行
7. 验证：SELECT * FROM tag_categories WHERE key='model_tag' → 1 行
8. 验证：尝试同时插入 blake3 + sha256 → 报错
9. 全部通过 → 09 模块启动成功
```

### E2E-2: skill 端拒绝启动（schema 过期）

```
1. 09 模块已运行 schema_version=1
2. 模拟 skill 启动（假设 skill 要求 schema_version >= 2）
3. SELECT MAX(version) FROM schema_version → 1
4. 1 < 2 → skill 拒绝启动 + 打印"请先升级 09 模块至 v2.0+"
5. 手动执行 09 端 migration 到 v2 → schema_version=2
6. 重启 skill → 2 >= 2 → 启动成功
```

### E2E-3: 04 模块缺失时的明确报错

```
1. 全新安装，仅迁移 11 张现有表（未启用 04-tag-system）
2. 09 模块启动
3. 检查 tags / tag_categories / asset_tags 三表 → 仅返回 0 行
4. 09 模块检测到任一缺失 → 启动失败
5. 错误信息: "请先升级 04-tag-system 至 v3.0+，缺失表: tag_categories, tags, asset_tags"
6. 启用 04 模块后重启 09 → 成功
```

---

## 6. API Contract

本 capability **不直接暴露 API**，但被其他 capability 消费：

- `models` 表：被 c2 Scanner / c3 Detail / c4 Organization / c5 Recommend / c6 Cold Storage 消费
- `capabilities` 表：被 c4 / c5 消费
- `quality_scores` 表：被 c4 / c5 消费
- `recommendations` 表：被 c4 / c5 消费
- `dependencies` 表：被 c4 消费
- `model_tags` 表：被 c4 消费
- `scan_history` 表：被 c2 写入，被 c3 消费（GET /api/v1/scan-history）
- `schema_version` 表：被 skill 端只读消费

---

## 7. Test Skeleton

```rust
// tests/c1_data_layer.rs

#[tokio::test]
async fn test_models_table_hash_mutex_constraint() {
    // Given: 已迁移 schema
    let pool = test_pool().await;
    
    // When: 尝试同时插入 blake3 + sha256
    let result = sqlx::query(
        "INSERT INTO models (name, file_path, blake3_hash, sha256_hash, hash_algorithm) 
         VALUES ('test', '/tmp/test.safetensors', 'a1b2...', 'c3d4...', 'blake3')"
    ).execute(&pool).await;
    
    // Then: CHECK 约束触发
    assert!(result.is_err());
    assert!(result.unwrap_err().to_string().contains("chk_models_hash_mutex"));
}

#[tokio::test]
async fn test_models_table_hash_only_blake3() {
    // Given: schema 已迁移
    let pool = test_pool().await;
    
    // When: 只插入 blake3
    let hash = "a".repeat(64);
    sqlx::query(
        "INSERT INTO models (name, file_path, blake3_hash, hash_algorithm) 
         VALUES ('test', '/tmp/test1.safetensors', ?, 'blake3')"
    ).bind(&hash).execute(&pool).await.unwrap();
    
    // Then: 写入成功
    let row: (String, Option<String>, Option<String>) = sqlx::query_as(
        "SELECT hash_algorithm, blake3_hash, sha256_hash FROM models WHERE file_path = ?"
    ).bind("/tmp/test1.safetensors").fetch_one(&pool).await.unwrap();
    
    assert_eq!(row.0, "blake3");
    assert_eq!(row.1.unwrap(), hash);
    assert!(row.2.is_none());
}

#[tokio::test]
async fn test_dependencies_no_self_loop() {
    // Given: 已迁移 schema
    let pool = test_pool().await;
    
    // When: 插入自循环
    sqlx::query("INSERT INTO models (id, name, file_path) VALUES (1, 'a', '/tmp/a.safetensors'), (2, 'b', '/tmp/b.safetensors')")
        .execute(&pool).await.unwrap();
    
    let result = sqlx::query(
        "INSERT INTO dependencies (model_id, depends_on_id, relation_type) 
         VALUES (1, 1, 'requires')"
    ).execute(&pool).await;
    
    // Then: CHECK 约束触发
    assert!(result.is_err());
}

#[tokio::test]
async fn test_tag_categories_init_idempotent() {
    // Given: 04-tag-system 已初始化 tags / tag_categories / asset_tags
    let pool = test_pool().await;
    seed_tag_categories(&pool).await;
    
    // When: 09 模块启动时调用 ensure_model_tag_category 多次
    ensure_model_tag_category(&pool).await.unwrap();
    ensure_model_tag_category(&pool).await.unwrap();
    ensure_model_tag_category(&pool).await.unwrap();
    
    // Then: tag_categories 中 model_tag 行仅 1 条
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tag_categories WHERE key = 'model_tag'"
    ).fetch_one(&pool).await.unwrap();
    assert_eq!(count, 1);
}

#[tokio::test]
async fn test_schema_version_init() {
    // Given: 全新 DB
    let pool = test_pool().await;
    
    // When: 09 模块初始化
    ensure_schema_version(&pool).await.unwrap();
    
    // Then: schema_version 至少 1 行
    let max_version: i64 = sqlx::query_scalar(
        "SELECT MAX(version) FROM schema_version"
    ).fetch_one(&pool).await.unwrap();
    assert!(max_version >= 1);
}

#[tokio::test]
async fn test_04_module_missing_fails_startup() {
    // Given: 仅迁移 11 张现有表，未启用 04-tag-system
    let pool = test_pool_without_tag_system().await;
    
    // When: 09 模块启动
    let result = ensure_04_compatibility(&pool).await;
    
    // Then: 启动失败 + 明确报错
    assert!(result.is_err());
    assert!(result.unwrap_err().to_string().contains("04-tag-system"));
}
```

---

## 8. Error Codes

| 码 | 场景 |
|----|------|
| 901001 | 04-tag-system 缺失（tags / tag_categories / asset_tags 任一不存在） |
| 901002 | schema_version 早于应用要求 |
| 901003 | tag_categories 注册失败（非幂等） |
| 901004 | CHECK 约束冲突（hash 互斥 / 依赖自循环） |
| 901005 | 7 张新表迁移失败（DDL 语法 / 权限不足） |

---

## 9. Out of Scope

- **数据写入实现**（c2 Scanner / c3 Detail / c4 Organization 实现 INSERT/UPDATE/DELETE 逻辑）
- **API 端点**（c3-c7 实现）
- **UI 原型**（无 UI）
- **schema migration 工具**（沿用 sqlx::migrate! 框架，09 仅提供 DDL 文件）
- **数据回滚 / 备份**（由 01-scaffold-foundation 通用机制负责）
- **性能优化**（如 `EXPLAIN QUERY PLAN` 调优，由 c2-c7 实现时按需）

---

## 10. 与 design v1.2.0-final 的对齐

| design 章节 | 引用 | 本 spec 体现 |
|------------|------|------------|
| §4.1 models | 11 字段 + 6 索引 + 1 CHECK | Scenario 4 + I1 |
| §4.2 capabilities | 2 字段 + 2 索引 | 数据模型 + 隐含消费 |
| §4.3 quality_scores | 4 字段 + UNIQUE 三元组 + 2 索引 | 数据模型 |
| §4.4 recommendations | 4 字段 + 2 索引 | 数据模型 |
| §4.5 dependencies | 5 字段 + UNIQUE 三元组 + 1 CHECK + 2 索引 | Scenario 5 + I2 |
| §4.6 model_tags | 6 字段 + 2 索引（FK→tags） | I3 |
| §4.7 scan_history | 6 字段 + 1 索引 | 数据模型 |
| §4.8 schema_version | 3 字段 | Scenario 1 + I4 |
| §10.5 与 04 共享协议 | tag_categories 初始化 + 表所有权矩阵 | Scenario 1 + 3 + I3 + E2E-3 |
| §10.6 hash 互斥双列 | blake3 + sha256 + hash_algorithm | I1 + Scenario 4 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 与 design v1.2.0-final §4 + §10.5/10.6 对齐，5 BDD + 4 Invariants + 3 E2E + 7 错误码 |
