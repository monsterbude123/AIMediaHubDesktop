---
layer: fact
---

# 01-02-tag-system — Define（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-030](docs/adr.md#adr-030) 标签系统作为编排层上游
> **所属层**: 平台能力层（Phase 2b）
> **视觉源**: [`aigc-desktop-ui.design/pages/tags.html`](../../../../aigc-desktop-ui.design/pages/tags.html)（标题: 标签管理 — AIGC Media Hub）← ⚠️ Designer 缺失，详见 `docs/prototypes/HANDOFF-DESIGNER.md`

## Why

标签系统是 agent 筛选资产的必要工具（按 category / model / character 等维度）。`tag_categories` / `tags` / `asset_tags` 表已存在但后端 CRUD 未实施，scope 隔离机制设计已完整。编排层 agent 调用 `/api/v1/tags/query?dim=character&value=主角` 即可获得过滤后的资产集。

## Capabilities (≤5)

1. **维度树 + scope 隔离** — `tag_categories` 树形结构 + scope = system / app:{id} / user
2. **标签 CRUD** — 标签实例 + 维度绑定，scoped 查询
3. **资产多维打标** — `asset_tags` 表手动打 / 自动规则打
4. **自动标签规则** — 模型名 → 自动 tag、扫描器识别工具来源
5. **维度筛选 API** — `GET /api/v1/tags/query?dim=...` 返回资产 ID 集

## Non-Goals

- 不实现 AI 自动标签（Phase 2b 后引入，agent 通过 06 即可）
- 不修改 01-03-asset-management 的 asset 表结构
- 不引入图数据库（保持 SQLite 三范式）

## Design（简略）

```
tag_categories (树) ─→ scope: system / app:{plugin_id} / user
                  ─→ tags (实例)
                  ─→ asset_tags (N:N)
                  
filter pipeline: dim + value → SQL JOIN assets + tag JOIN → 资产 ID list
```

## Closure

`backend/src/modules/tag-system/` 下 4 文件（categories/tags/asset_tags/endpoints）。前端 UI 已完成（26-ui-redesign，B 级）。验收：10 万资产 × 8 维度筛选 p95 <100ms。

> Capabilities: 5 | Lines: 25 | Stub phase
