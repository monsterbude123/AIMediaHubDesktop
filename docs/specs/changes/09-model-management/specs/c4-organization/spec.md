# C4: Organization（组织 / 元数据 CRUD）

> **Workbench 映射**: rightPanel Tab 内部 + Dialog — 标签管理/依赖图在详情右侧面板 Tab 内，CRUD 操作通过 Dialog 子组件
> **Capability**: capabilities / quality_scores / recommendations / dependencies / model_tags 5 张子表 CRUD + 标签管理 + 依赖图编辑
> **来源**: [design.md §4.2-4.6](../design.md) + [design.md §7](../design.md#7-跨模块协作) + [design.md §9.7](../design.md#97-标签管理复用-04-tag-system-的-tags-主表)
> **依赖**: c1（5 张子表已迁移）+ 04-tag-system（tags 主表已存在）+ c3（详情页触发编辑入口）
> **产出**: `api/models/{id}/capabilities|quality-scores|recommendations|dependencies|tags` + 批量操作 API + 标签管理 UI + 依赖图可视化

---

## 1. Capability 范围

本 capability 包含：

1. **capabilities CRUD**: 增/删/查（4 个端点）
2. **quality_scores CRUD**: 7 维度评分
3. **recommendations CRUD**: 推荐用途（task + description + priority）
4. **dependencies CRUD**: requires / compatible_with / variant_of + 反向查询
5. **model_tags CRUD**: 复用 04 tags 主表，category_key='model_tag' 限定
6. **批量操作**: 批量打标（来自 02 的 asset_tags 协议对齐）
7. **storage 字段编辑**: hot/cold/external 三态切换（文件移动由 c6 处理）
8. **依赖图反向查询**: "哪些模型依赖我"
9. **前端**: 标签管理 UI + 依赖图可视化

**不包含**：

- 冷热库物理文件移动（c6）
- 详情页本身（c3）
- 跨平台元数据自动写入（c7 Phase 3）

---

## 2. 前置依赖

- **c1**: 5 张子表 + tags 主表已迁移
- **04-tag-system**: tags / tag_categories / asset_tags 主表已就绪
- **c3**: 详情页有入口跳转

---

## 3. BDD Scenarios

### Scenario 1: 添加能力

```
Given models 表 id=42 存在，当前无 capabilities
When  POST /api/v1/models/42/capabilities { capability: "tts", confidence: 0.9 }
Then  返回 201 + { id: 100, model_id: 42, capability: "tts", confidence: 0.9 }
And   DB: SELECT * FROM capabilities WHERE model_id=42 → 1 行
And   publish model:metadata_updated
```

### Scenario 2: 多维评分（7 维度）

```
Given models 表 id=42 存在
When  POST /api/v1/models/42/quality-scores { dimension: "image_quality", score: 4.5, source: "manual" }
Then  返回 201 + { id, model_id, dimension, score, source }
And   UNIQUE(model_id, dimension, source) 保证唯一
And   同一维度不同 source 可同时存在（如 manual=4.5 + known_models=5.0）
And   同 source 同 dimension 重复 → 409 Conflict
```

### Scenario 3: 推荐用途优先级排序

```
Given models 表 id=42 已有 3 条 recommendations，priority 分别为 5/10/3
When  POST /api/v1/models/42/recommendations { task: "风景", description: "...", priority: 8 }
Then  返回 201 + 新增 1 条
And   列表 API 返回时按 priority DESC 排序：10 → 8 → 5 → 3
And   publish model:metadata_updated
```

### Scenario 4: 依赖图（requires + 自循环保护）

```
Given models 表有 id=10 (SDXL-1.0) 和 id=42 (LoRA perfect-pixel-v3)
When  POST /api/v1/models/42/dependencies { depends_on_id: 10, relation_type: "requires", is_required: true }
Then  返回 201 + { id, model_id: 42, depends_on_id: 10, relation_type, is_required }
And   DB: SELECT * FROM dependencies WHERE model_id=42 → 1 行
And   重复 INSERT (model_id=42, depends_on_id=10, relation_type='requires') → 409 UNIQUE 冲突
And   自循环 INSERT (model_id=10, depends_on_id=10) → 400 CHECK 约束失败
And   variant_of 反向：POST /api/v1/models/10/dependencies { depends_on_id: 42, relation_type: "variant_of" } → 允许
```

### Scenario 5: 反向依赖查询

```
Given models 表 id=10 被 id=42 和 id=43 依赖
When  GET /api/v1/models/10/reverse-dependencies
Then  返回 200 + { items: [{ model_id: 42, name: "LoRA-1", relation_type: "requires" }, { model_id: 43, name: "LoRA-2", relation_type: "requires" }] }
```

### Scenario 6: 标签写入（限定 category_key='model_tag'）

```
Given 04 tags 表已有 category_key='model_tag' 的标签（如「写实」id=17）
When  POST /api/v1/models/42/tags { name: "写实", scope: "user", color: "#FF6B6B" }
Then  返回 201 + 内部执行：
  1. SELECT id FROM tags WHERE category_key='model_tag' AND name='写实' AND scope='user'
     ├─ 命中 → 使用该 id
     └─ 未命中 → INSERT INTO tags (category_key, name, scope, color) VALUES ('model_tag', '写实', 'user', '#FF6B6B') RETURNING id
  2. INSERT OR IGNORE INTO model_tags (model_id, tag_id, source) VALUES (42, ?, 'manual')
And   返回 201 + { tag: { id, category_key, name, scope, color }, model_id, source, added_at }
And   不修改 04 tags 表的其他 category 行
And   publish model:metadata_updated
```

### Scenario 7: 标签删除（仅删关联 + 仅 user scope）

```
Given model_tags 有关联 (model_id=42, tag_id=17)
When  DELETE /api/v1/models/42/tags/17
Then  DELETE FROM model_tags WHERE model_id=42 AND tag_id=17 → 成功
And   tags 表的 id=17 行不动（其他模型可能仍引用）
And   仅当 tags.scope='user' 时才允许删除（system 标签保护）
And   跨模块查询（04 的 GET /api/v1/tags?category=model_tag）仍可见该标签
```

### Scenario 8: 批量打标

```
Given 用户选中 models [42, 43, 44]
When  POST /api/v1/models/batch-tag { model_ids: [42, 43, 44], tag_ids: [17, 23], action: "add" }
Then  批量 INSERT OR IGNORE INTO model_tags (model_id, tag_id, source) VALUES (42, 17, 'manual'), ...
And   返回 200 + { processed: 6, added: 6, skipped: 0 }
And   action='remove' → 批量 DELETE FROM model_tags WHERE model_id IN (...) AND tag_id IN (...)
```

### Scenario 9: storage 字段切换（无文件移动）

```
Given models 表 id=42, storage='hot'
When  PATCH /api/v1/models/42 { storage: "external" }
Then  返回 200 + { updated: true }
And   仅更新 storage 字段，文件不移动
And   publish model:metadata_updated
And   物理文件移动由 c6 archive/restore 处理
```

---

## 4. Invariants

### I1: 5 张子表与 models 主表 CASCADE 关联

```
任意 model_id 在 capabilities / quality_scores / recommendations / dependencies / model_tags 中
  必须存在于 models 表（FK ON DELETE CASCADE）
DB 层：FOREIGN KEY (model_id) REFERENCES models(id) ON DELETE CASCADE
应用层：删除 models 前不必手动清理子表
```

**为什么**: 主表删除时子表自动清理，避免脏数据。

### I2: 依赖图无自循环 + 无重复三元组

```
dependencies 表 UNIQUE(model_id, depends_on_id, relation_type) 约束
+ CHECK (model_id != depends_on_id) 约束
应用层：写入前查重 + 自循环检测（防御性）
```

**为什么**: 防止"模型依赖自己"逻辑悖论 + 防止重复关系。

### I3: quality_scores 评分范围 1-5

```
任意 quality_scores.score 必须在 [1.0, 5.0] 范围内
DB 层：CHECK (score >= 1.0 AND score <= 5.0) —— 由 c1 强制
应用层：写入前 assert
```

**为什么**: 评分是结构化推荐查询的输入，越界会导致推荐结果异常。

### I4: 标签仅限定 category_key='model_tag'

```
任意 INSERT INTO tags 由 09 模块触发的，category_key 必须 = 'model_tag'
应用层：09 模块的 tags 写入代码路径硬编码 category_key='model_tag'
约束：09 不修改其他 category 的 tags 行
```

**为什么**: 维持 04-tag-system 的 schema 权威性；09 是消费方。

### I5: 删除 model_tags 不级联删除 tags 行

```
DELETE FROM model_tags WHERE ... 不会触发 ON DELETE CASCADE 删 tags 表
应用层：09 模块的标签删除逻辑只动 model_tags，不动 tags
后果：tags 表是"全局标签字典"，可被多个 model 共用
```

**为什么**: 标签是 N:M 关联，删除一处不影响其他引用。

---

## 5. E2E Scenarios

### E2E-1: 完整元数据编辑链路

```
1. 用户打开 /models/42 详情页
2. 跳转到「能力/质量/推荐」Tab
3. 点击 [+ 添加能力] → 弹对话框 → 输入 "tts" + confidence 0.9 → 保存
4. POST /api/v1/models/42/capabilities → 201
5. UI 刷新：能力列表新增 "tts" chip
6. 用户在「质量评分」区域点 [编辑] image_quality → 弹 5 星滑块 → 选 4.5
7. POST /api/v1/models/42/quality-scores → 201
8. UI 刷新：评分更新为 4.5
9. 用户添加推荐用途："TTS 配音" + description + priority 8
10. POST /api/v1/models/42/recommendations → 201
11. 跳转到「依赖图」Tab
12. 点 [+ 添加依赖] → 选 SDXL-1.0 (id=10) + requires
13. POST /api/v1/models/42/dependencies → 201
14. UI 刷新：依赖列表新增 SDXL-1.0
15. 跳转到「标签」Tab
16. 勾选「写实」标签
17. POST /api/v1/models/42/tags → 201
18. UI 刷新：标签列表新增「写实」
19. 全部通过
```

### E2E-2: 依赖图反向查询链路

```
1. 用户在模型列表看到 SDXL-1.0-base，标记为 "10 个 LoRA 依赖"
2. 点击进入 /models/10 详情页
3. 跳转到「依赖图」Tab
4. UI 显示"被以下模型依赖（反向）"区域，列出 10 个 LoRA
5. 数据来源：GET /api/v1/models/10/reverse-dependencies
6. SQL: SELECT m.id, m.name, d.relation_type FROM dependencies d JOIN models m ON m.id = d.model_id WHERE d.depends_on_id = 10
7. 全部通过
```

### E2E-3: 批量打标链路

```
1. 用户在模型列表切换到列表视图
2. 勾选 5 个模型 + 全选
3. 点击 [批量打标] → 弹标签选择对话框
4. 选 2 个标签：「写实」+「开源」
5. 点击 [应用]
6. POST /api/v1/models/batch-tag { model_ids: [42,43,44,45,46], tag_ids: [17, 25], action: "add" }
7. 收到 200 + { processed: 10, added: 8, skipped: 2 }
8. skipped=2 是因为 (model_id, tag_id) 已存在（UNIQUE 冲突）
9. UI 刷新：5 个模型都显示「写实」+「开源」标签
10. 全部通过
```

---

## 6. API Contract

| Method | Path | Request | Response |
|--------|------|---------|----------|
| GET | `/api/v1/models/:id/capabilities` | — | `200 Capability[]` |
| POST | `/api/v1/models/:id/capabilities` | `{ capability, confidence }` | `201 Capability` |
| DELETE | `/api/v1/models/:id/capabilities/:capId` | — | `200 { deleted: true }` |
| GET | `/api/v1/models/:id/quality-scores` | — | `200 QualityScore[]` |
| POST | `/api/v1/models/:id/quality-scores` | `{ dimension, score, source? }` | `201 QualityScore` |
| DELETE | `/api/v1/models/:id/quality-scores/:scoreId` | — | `200` |
| GET | `/api/v1/models/:id/recommendations` | — | `200 Recommendation[]` |
| POST | `/api/v1/models/:id/recommendations` | `{ task, description?, priority? }` | `201` |
| DELETE | `/api/v1/models/:id/recommendations/:recId` | — | `200` |
| GET | `/api/v1/models/:id/dependencies` | — | `200 { required, compatible, missing }` |
| POST | `/api/v1/models/:id/dependencies` | `{ depends_on_id, relation_type, is_required? }` | `201` |
| DELETE | `/api/v1/models/:id/dependencies/:depId` | — | `200` |
| GET | `/api/v1/models/:id/reverse-dependencies` | — | `200 ReverseDep[]` |
| GET | `/api/v1/models/:id/tags` | — | `200 TagWithMeta[]` |
| POST | `/api/v1/models/:id/tags` | `{ name, scope, color? }` | `201 { tag, source, added_at }` |
| DELETE | `/api/v1/models/:id/tags/:tagId` | — | `200` |
| POST | `/api/v1/models/batch-tag` | `{ model_ids, tag_ids, action }` | `200 { processed, added, skipped }` |
| GET | `/api/v1/tags?category=model_tag` | — | `200 Tag[]` (复用 04) |

---

## 7. Error Codes

| 码 | 场景 |
|----|------|
| 904001 | model_id 不存在 |
| 904002 | capability / score / recommendation / dependency / tag 字段格式错误 |
| 904003 | UNIQUE 冲突（如 quality_scores (model_id, dimension, source) 已存在） |
| 904004 | CHECK 约束失败（自循环依赖 / 评分越界 / 标签 category 错误） |
| 904005 | 删除 system 标签（不允许） |
| 904006 | 跨 category 写入（09 模块仅允许 category_key='model_tag'） |
| 904007 | 批量操作超过上限（如 model_ids 超过 1000） |

---

## 8. Out of Scope

- **详情页本身**（c3）
- **冷热库物理文件移动**（c6）
- **跨平台元数据自动写入**（c7 Phase 3）
- **依赖图力导向可视化**（Phase 3 F-27）
- **AI 自动评估 quality_scores**（Phase 4 F-34）
- **元数据导入导出**（Phase 4 F-33）
- **批量归档**（c6 Cold Storage）

---

## 9. 与 design v1.2.0-final 的对齐

| design 章节 | 引用 | 本 spec 体现 |
|------------|------|------------|
| §4.2 capabilities | 2 字段 + 2 索引 | Scenario 1 + 4 端点 |
| §4.3 quality_scores | 4 字段 + UNIQUE + 2 索引 | Scenario 2 + I3 |
| §4.4 recommendations | 4 字段 + 2 索引 | Scenario 3 |
| §4.5 dependencies | 5 字段 + UNIQUE + CHECK | Scenario 4-5 + I2 |
| §4.6 model_tags | 6 字段 + 2 索引（FK→tags） | Scenario 6-7 + I4-I5 |
| §7 跨模块协作 | 与 04 共享 tags | I4 |
| §9.7 标签管理 API | 5 个端点 | API Contract |
| §10.5 与 04 共享协议 | category_key 限定 | I4 |
| §11 Phase 2 | F-09~F-13 | Capability 范围 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 5 子表 CRUD + 批量打标 + storage 编辑，9 BDD + 5 Invariants + 3 E2E + 7 错误码 |
