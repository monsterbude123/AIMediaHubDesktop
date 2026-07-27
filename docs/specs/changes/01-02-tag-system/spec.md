---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
---

# 01-02-tag-system — Spec（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-030](docs/adr.md#adr-030) + [01-01-ai-services 模型识别能力](docs/specs/changes/01-01-ai-services)

## Requirements

### REQ-1: 维度树管理

`tag_categories` 表结构（已存在）：
- `id`, `name`, `parent_id`, `scope` (system|app:{id}|user), `description`, `order_index`

API：
- `GET /api/v1/tag-categories?scope=...` — 树形返回
- `POST /api/v1/tag-categories` — 新增维度
- `PUT /api/v1/tag-categories/{id}` — 更新（仅 owner scope）
- `DELETE /api/v1/tag-categories/{id}` — 删除（含 cascade tags + asset_tags）

### REQ-2: 标签实例 CRUD

`tags` 表结构（已存在）：
- `id`, `category_id`, `name`, `metadata` (JSON), `created_at`

API：
- `GET /api/v1/tags?category_id=...`
- `POST /api/v1/tags` (含 category_id 必填)
- `PUT /api/v1/tags/{id}`
- `DELETE /api/v1/tags/{id}`（含 cascade asset_tags）

### REQ-3: 资产打标

`asset_tags` 表结构（已存在）：
- `asset_id`, `tag_id`, `source` (manual|auto_rule|ai|plugin), `confidence` (float, only for ai)

API：
- `POST /api/v1/assets/{id}/tags` — 打标（body: tag_ids[] 或新建 tag）
- `DELETE /api/v1/assets/{id}/tags/{tag_id}`
- `GET /api/v1/assets/{id}/tags`

### REQ-4: 维度筛选

`GET /api/v1/tags/query?dim=character&value=主角&page=...&page_size=...`：

- 返回 `{asset_ids: [...], total: N}` 
- 支持多维度：`?dim=character&value=主角&dim=model&value=SD_XL` (AND)
- 支持 OR：`?match=any`

### REQ-5: 自动规则

`tag_rules` 表（待建）：
- `id`, `matcher_type` (file_path_regex|prompt_keyword|model_name), `matcher_value`, `action` (add_tag), `tag_target`

引擎：扫描器、模型推理任务、导入脚本完成后批量触发。
API：
- `GET /api/v1/tag-rules`
- `POST /api/v1/tag-rules`

## Invariants（Stub）

- **INV-TAG-01**: scope 不能从低升（user → app / app → system）— 防止插件提权
- **INV-TAG-02**: 删除 scope=system 维度必须 owner=platform
- **INV-TAG-03**: 同一维度下标签 name 唯一（不区分大小写）

## BDD Scenarios（Stub）

#### Scenario: scope 隔离 — 插件不能改 system 维度
Given 插件 P 注册 scope=app:P
When 试图 PUT /api/v1/tag-categories/{system_id}
Then 403（系统维度保护）

#### Scenario: 多维筛选
Given 资产 A 有 tag.character=主角, tag.model=SD_XL
When GET /api/v1/tags/query?dim=character&value=主角&dim=model&value=SD_XL
Then 返回含 A

#### Scenario: 自动规则触发
Given 扫描器发现 file 路径含 `character_主角_v1.png`
And 规则 matcher = `file_path_regex` value = `character_(\w+)_v\d`
When 文件入库
Then 自动打 tag.category=character, tag.name=`主角`

## E2E Checklist

- [ ] Playwright: 创建维度 → 添加标签 → 打标资产 → 多维筛选验证
- [ ] 性能：10 万资产 × 8 维度筛选 p95 <100ms

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。
