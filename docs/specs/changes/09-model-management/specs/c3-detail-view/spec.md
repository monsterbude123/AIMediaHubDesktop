# C3: Detail View（列表/详情/搜索）

> **Workbench 映射**: TabPane 主体 + rightPanelComponent — model-list (主体) / model-detail (右侧面板)
> **Capability**: 模型列表 + 多维筛选 + 详情查看 + JSON 元数据查看
> **来源**: [design.md §6.3](../design.md#63-依赖图查询装好-lora-缺什么) + [design.md §9.2](../design.md#92-模型-crud)
> **依赖**: c1（models / capabilities / quality_scores / recommendations / dependencies / model_tags 表）+ c2（scan_history）
> **产出**: `api/models/`（list/get/patch/delete）+ 前端 model-list.md + model-detail.md 原型

---

## 1. Capability 范围

本 capability 包含：

1. **列表 API**：GET /api/v1/models（11 个 query 维度）
2. **详情 API**：GET /api/v1/models/:id（含 4 张子表数据）
3. **编辑元数据**：PATCH /api/v1/models/:id（name / description / rating / fav）
4. **删除**：DELETE /api/v1/models/:id（软删 + 3s 解锁确认）
5. **JSON 元数据查看**：详情页 raw JSON viewer
6. **前端双视图**：网格 + 列表
7. **前端多维筛选**：类型 / 家族 / 能力 / 存储 / 框架 / 关键词 / 收藏

**不包含**：

- capabilities / quality_scores / recommendations / dependencies / model_tags 的 CRUD（c4）
- 冷热库归档（c6）
- 智能推荐查询（c5）
- 下载对话框（c7）
- 依赖图可视化（c4）

---

## 2. 前置依赖

- **c1**: 7 张表已迁移
- **c2**: scan_history 可查询
- **04-tag-system**: `tags` 主表已就绪（用于详情页展示标签）

---

## 3. BDD Scenarios

### Scenario 1: 多维筛选列表查询

```
Given DB models 表 1000 条记录
When  GET /api/v1/models?type=checkpoint&family=sdxl&storage=hot&keyword=base&page=1&page_size=20&sort_by=rating&sort_order=desc
Then  返回 200 + { items: ModelSummary[20], total: 87, page: 1, page_size: 20 }
And   items 全部 model_type='checkpoint' AND model_family='sdxl' AND storage='hot' AND name LIKE '%base%'
And   按 rating DESC 排序
And   总耗时 < 50ms
```

### Scenario 2: 详情页含 4 张子表

```
Given models 表 id=42 的记录
When  GET /api/v1/models/42
Then  返回 200 + ModelDetail:
  - 基础信息（id / name / file_path / file_size / model_type / model_family / framework / hash_* / source / storage / is_archived / rating / description / *_at）
  - capabilities[]: [ {capability: "text_to_image", confidence: 1.0}, ... ]
  - quality_scores[]: [ {dimension: "image_quality", score: 5.0, source: "manual"}, ... ]
  - recommendations[]: [ {task: "写实人像", description: "...", priority: 10}, ... ]
  - dependencies_required[]: [ {model_id, name, installed, is_required}, ... ]
  - dependencies_compatible[]: [ ... ]
  - tags[]: [ {id, name, scope, color, category_key: "model_tag"}, ... ]
```

### Scenario 3: 编辑元数据

```
Given models 表 id=42 存在
When  PATCH /api/v1/models/42 { name: "SDXL-base-别名", description: "主力 base", rating: 4.5 }
Then  返回 200 + { updated: true }
And   DB 验证：SELECT name, description, rating FROM models WHERE id=42 → 更新成功
And   触发 model:metadata_updated 事件
```

### Scenario 4: 删除（软删 + 3s 解锁）

```
Given models 表 id=42 存在，storage='hot'
When  DELETE /api/v1/models/42
Then  返回 200 + { status: "pending_delete", unlock_at: "T+3s" }
And   前端弹出确认对话框
And   用户 3s 内点击「确认」→ 实际 DELETE（硬删 + CASCADE）
And   用户 3s 内点击「取消」→ 软标记 is_archived=1（可恢复）
And   3s 内未操作 → 自动确认（避免误删）
And   publish model:index_changed
```

### Scenario 5: 按标签筛选模型

```
Given models 表 50 条记录，tag_ids=[17] 标记其中 12 条
When  GET /api/v1/models?tag_ids=17&tag_mode=all
Then  返回 12 条记录
And   tag_mode=all: 包含全部指定标签（AND 语义）
And   tag_mode=any: 包含任一指定标签（OR 语义）
```

### Scenario 6: 搜索关键词

```
Given models 表含 SDXL-1.0-base / SDXL-Turbo / Flux.1-dev 等
When  GET /api/v1/models?keyword=SDXL&page_size=10
Then  返回 200 + items 中全部 name 或 description 包含 "SDXL"（不区分大小写，LIKE %sdxl%）
And   SQL: WHERE LOWER(name) LIKE LOWER('%SDXL%') OR LOWER(description) LIKE LOWER('%SDXL%')
```

---

## 4. Invariants

### I1: file_path 唯一性

```
models 表的 file_path 列 UNIQUE 约束
应用层断言：导入 / 扫描时 ON CONFLICT(file_path) DO UPDATE
```

**为什么**: 同一文件不能产生多行；硬约束 + 软处理双保险。

### I2: 软删记录可恢复

```
is_archived=1 的记录在 list API 默认隐藏（除非 query is_archived=true）
PATCH 模型时 is_archived=false 可恢复
DELETE 时如 3s 内未确认则不删除，仅标记 is_archived=1
```

**为什么**: 给用户"误删后悔药"。

### I3: 详情 API 返回数据与 4 张子表一致

```
GET /api/v1/models/:id 返回的 capabilities / quality_scores / recommendations / dependencies 数量
  = 对应 4 张子表 WHERE model_id=:id 的 COUNT(*)
应用层断言：详情页加载时并行查 4 张子表，结果数与主记录一致
```

**为什么**: 避免"主记录存在但子表数据丢失"的不一致状态。

### I4: 列表分页参数合法

```
page >= 1, page_size 范围 [1, 100]
越界 → 400 InvalidArgument
```

**为什么**: 防止 page_size=999999 拉空 DB。

---

## 5. E2E Scenarios

### E2E-1: 模型浏览完整链路

```
1. 09 模块已扫描入库 1000 个模型
2. 用户打开 /models 页面
3. 前端 GET /api/v1/models?page=1&page_size=20&sort_by=created_at&sort_order=desc
4. 接收 20 条记录 + total=1000
5. 用户筛选 model_type=checkpoint
6. 前端 GET /api/v1/models?type=checkpoint&page=1&page_size=20
7. 接收约 200 条 checkpoint 记录
8. 用户点击第 1 个模型卡片
9. 前端 GET /api/v1/models/42
10. 详情页渲染：基础信息 + 4 张子表
11. 用户编辑 description → PATCH /api/v1/models/42
12. 收到 200 → 详情页刷新
13. 用户点击删除 → DELETE /api/v1/models/42 → 弹确认对话框
14. 3s 内点确认 → 实际删除 + 列表刷新
15. 全部通过
```

### E2E-2: 详情页 JSON 元数据查看

```
1. 用户打开 /models/42
2. 详情页默认显示「基础信息」Tab
3. 用户点击「JSON 元数据」Tab
4. 前端调用 GET /api/v1/models/42/raw-json（或内嵌在 GET /:id 响应中）
5. 返回 raw JSON 字符串（包含 aigc_meta / previews / source_metadata 等所有字段）
6. 前端用 react-json-view 渲染（折叠展开 + 复制按钮）
7. 用户点击「复制」→ navigator.clipboard.writeText
8. 全部通过
```

### E2E-3: 按标签筛选 + 排序联动

```
1. 用户在 /models 页面打开「标签筛选」侧边栏
2. 看到所有 category_key='model_tag' 的标签（来自 04 的 tags 表）
3. 勾选「写实」标签（id=17）+ 「动漫」标签（id=23）
4. 勾选「同时包含」单选 → tag_mode=all
5. 前端 GET /api/v1/models?tag_ids=17,23&tag_mode=all
6. 接收同时带这两个标签的模型（约 5 条）
7. 用户切换 tag_mode=any
8. 前端 GET /api/v1/models?tag_ids=17,23&tag_mode=any
9. 接收带任一标签的模型（约 20 条）
10. 全部通过
```

---

## 6. API Contract

| Method | Path | Request | Response |
|--------|------|---------|----------|
| GET | `/api/v1/models` | query: `type, family, capability, storage, framework, keyword, tag_ids, tag_mode, favorited, is_archived, page, page_size, sort_by, sort_order` | `200 { items: ModelSummary[], total, page, page_size }` |
| GET | `/api/v1/models/:id` | — | `200 ModelDetail` (含 4 张子表) |
| PATCH | `/api/v1/models/:id` | `{ name?, description?, rating?, is_favorite?, is_archived? }` | `200 { updated: true }` |
| DELETE | `/api/v1/models/:id` | — | `200 { status: "pending_delete", unlock_at: "T+3s" }` |
| POST | `/api/v1/models/:id/confirm-delete` | — | `200 { deleted: true }` (3s 内) |
| POST | `/api/v1/models/:id/cancel-delete` | — | `200 { is_archived: true }` (3s 内) |
| GET | `/api/v1/models/:id/raw-json` | — | `200 { raw_json: string }` |

### ModelSummary / ModelDetail 字段

```typescript
interface ModelSummary {
  id: number;
  name: string;
  file_path: string;
  file_size: number;
  model_type: string;
  model_family: string;
  framework: string;
  storage: 'hot' | 'cold' | 'external';
  is_archived: boolean;
  is_favorite: boolean;
  rating: number;
  description: string;
  last_scanned_at: string;
  created_at: string;
}

interface ModelDetail extends ModelSummary {
  blake3_hash: string | null;
  sha256_hash: string | null;
  hash_algorithm: 'blake3' | 'sha256' | null;
  hash_computed_at: string;
  source: string;
  civitai_model_id: string;
  civitai_version_id: string;
  huggingface_repo_id: string;
  modelscope_model_id: string;
  lifecycle_state: 'discovered' | 'scanned' | 'identified' | 'favorited' | 'archived' | 'soft_deleted';
  capabilities: Array<{ capability: string; confidence: number }>;
  quality_scores: Array<{ dimension: string; score: number; source: string }>;
  recommendations: Array<{ task: string; description: string; priority: number }>;
  dependencies_required: Array<{ model_id: number; name: string; installed: boolean; is_required: boolean }>;
  dependencies_compatible: Array<{ model_id: number; name: string; installed: boolean; is_required: boolean }>;
  tags: Array<{ id: number; name: string; scope: string; color: string; category_key: 'model_tag' }>;
  previews: Array<{ url: string; local_path: string }>;
}
```

---

## 7. Error Codes

| 码 | 场景 |
|----|------|
| 903001 | 模型不存在（id 未找到） |
| 903002 | page < 1 或 page_size > 100 |
| 903003 | sort_by 字段非法（只允许 name/created_at/updated_at/file_size/rating） |
| 903004 | tag_ids 格式错误（非逗号分隔数字） |
| 903005 | 3s 删除确认窗口已过 |
| 903006 | 详情页 4 张子表查询不一致（防御性错误） |

---

## 8. Out of Scope

- **能力/质量/推荐/依赖/标签的 CRUD**（c4 Organization）
- **冷热库归档**（c6 Cold Storage）
- **智能推荐查询**（c5 Recommend）
- **下载对话框**（c7 Ecosystem）
- **依赖图可视化**（c4 detail view）
- **批量操作 UI**（c4 批量打标 / c6 批量归档，本 capability 仅单条 CRUD）
- **评分 / 收藏快捷操作**（仅 PATCH 字段，无独立 API）
- **导出 CSV / JSON**（Phase 2）

---

## 9. 与 design v1.2.0-final 的对齐

| design 章节 | 引用 | 本 spec 体现 |
|------------|------|------------|
| §6.3 依赖图查询 | 详情页 dependencies_required / dependencies_compatible | Scenario 2 + ModelDetail |
| §9.2 模型 CRUD | 6 个端点 | API Contract |
| §4.1 models 字段 | 22 字段全部可读 | ModelDetail |
| §4.2-4.6 子表 | 5 张子表 | Scenario 2 + ModelDetail |
| §11 Phase 1 | F-04 列表 + F-05 搜索 + F-06 详情 | Capability 范围 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 与 design v1.2.0-final §9.2 + §6.3 对齐，6 BDD + 4 Invariants + 3 E2E + 6 错误码 |
