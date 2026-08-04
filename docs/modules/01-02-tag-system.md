---
layer: fact
---

# 模块 4: 标签系统

> **版本**: v3.0.0-alpha.9  
> **依赖**: 资产管理、插件系统  
> **被依赖**: 共享模块（标签查询/筛选 hooks）、Workbench App Shell（00-02-app-shell — Sidebar Filter Tab 将使用标签筛选）  
> **实施状态**: 🟢 **前端 UI 已完成** — 26-ui-redesign 已交付 TagsTable + DimensionTree + TagDetail 完整 UI 组件（接入等级 B），含 DimensionTreeSidebar + AutoRulesSidebar + TagDetailPanel，通过 `module-registry.tsx` 注册为 Workbench 模块。后端表结构已创建（01-scaffold-foundation），标签系统将在 01-02-tag-system 阶段实施。  
> **00-02-app-shell 预留**: 已完成 — Sidebar Filter Tab 使用标签筛选；TagsPage 已注册为 Workbench 模块。

## §0 摘要

- **功能**: 多维标签树（维度/分类/值）+ scope 隔离 + 自动规则 + 标签 CRUD
- **职责**: 标签分类体系；独立于资产管理
- **状态**: 🟢 前端 UI 已完成（26-ui-redesign），后端待 01-02-tag-system 阶段实施
- **DoD**: 维度树 + scope 隔离 + 自动规则引擎 + 资产-标签关联

> **何时读**: 实现标签系统 / 接入多维筛选 / 实现自动标签
> **不读**: 写资产管理 / 任务队列（这些模块只引用 tag id）| [返回 INDEX](../INDEX.md)
---

## 1. 职责边界

标签系统为所有资产提供多维度的分类体系。它是后续 AIGC 应用（按角色、场景、风格等维度检索资产）的基础设施。

**做什么**:
- 管理标签分类维度（树形层次结构，支持嵌套）
- 管理标签值（叶子节点）
- 管理资产与标签的多对多关联
- 支持 scope 三级隔离（system / app:{id} / user）
- 提供按维度、按标签值的筛选查询

**不做什么**:
- 不存储 AIGC 技术参数（prompt、seed、model 等 → aigc_meta 表）
- 不自动分析图片内容打标签（Phase 2 的 AI 辅助标注才做）
- 不限制标签的增删（用户可以自由管理）

---

## 2. 设计模式

| 模式 | 场景 | 实现 |
|------|------|------|
| **组合模式** | 标签分类树（维度和子分类统一节点） | tag_categories.parent_key 自引用 |
| **享元模式** | 标签实例在内存中共享 | HashMap<String, Arc<Tag>> 缓存 |

---

## 3. 与 AIGC 元数据的分离

这是一个关键的架构决策。两个表各司其职：

| | aigc_meta | tags |
|---|---|---|
| **存什么** | prompt, seed, model_name, steps, CFG, workflow_json | "这是角色", "赛博朋克风格", "室内场景" |
| **谁写** | 扫描时自动提取 | 自动规则 + 用户标注 + AI 分析 |
| **可变性** | **不可变**（跟随源文件） | **可变**（用户可随时修改） |
| **查询场景** | "找同 seed 生成的图", "看 workflow 参数" | "找所有赛博朋克风格的角色图" |
| **关联** | 1:1 关联 asset | N:M 关联 asset |

---

## 4. 数据模型

> **Database Schema**: 完整 DDL（含 FK 约束、索引）在 [schema.sql](../contracts/schema.sql)。本节描述设计意图。

### 4.1 tag_categories — 标签维度

```sql
CREATE TABLE tag_categories (
    key         TEXT PRIMARY KEY,       -- "drama_role", "content_type"
    name        TEXT NOT NULL,          -- "剧本角色", "内容类型"
    parent_key  TEXT,                   -- 父维度 key（自引用，null=根维度）
    sort_order  INTEGER DEFAULT 0,
    icon        TEXT,                   -- 图标名称（Lucide icon）
    scope       TEXT NOT NULL DEFAULT 'system',  -- system | app:{id} | user
    description TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### 4.2 tags — 标签值

```sql
CREATE TABLE tags (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    category_key TEXT NOT NULL REFERENCES tag_categories(key),
    name         TEXT NOT NULL,          -- "主角", "赛博朋克"
    parent_tag_id INTEGER,              -- 父标签（自引用，支持值级嵌套）
    scope        TEXT NOT NULL DEFAULT 'system',
    color        TEXT,                   -- 标签颜色（hex）
    description  TEXT,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(category_key, name, scope)
);
```

### 4.3 asset_tags — 资产-标签关联

```sql
CREATE TABLE asset_tags (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id  INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    tag_id    INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    source    TEXT NOT NULL DEFAULT 'manual',  -- auto / manual / ai
    weight    REAL DEFAULT 1.0,               -- 标签权重（用于排序/搜索）
    added_at  TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(asset_id, tag_id)
);
```

---

## 5. scope 隔离体系

| scope | 含义 | 创建者 | 可见性 | 示例 |
|-------|------|--------|--------|------|
| `system` | 平台预置 | 数据库 seed | 全局可见 | content_type, quality, source_tool |
| `app:{id}` | 插件注册 | PluginRegistry 解析 manifest 时 | 该插件可见 | app:drama-bench 下的 drama_role |
| `user` | 用户自定义 | 用户在 UI 创建 | 全局可见 | 用户自己创建的标签 |

```
查询插件视图的标签:
  WHERE scope IN ('system', 'app:drama-bench', 'user')
  → 能看：平台通用维度 + 自己的维度 + 用户自定义
  → 不能看：其他插件的维度
```

---

## 6. 平台预置维度

| key | 名称 | 类型 | 预置标签值 |
|-----|------|------|-----------|
| `content_type` | 内容类型 | 单值 | 人物、场景、物品、动物、文字、抽象 |
| `style` | 风格 | 多值 | 写实、动漫、油画、水墨、赛博朋克、像素、3D渲染 |
| `quality` | 质量 | 单值 | 优秀、可用、废弃 |
| `source_tool` | 来源工具 | 多值 | ComfyUI、SD WebUI、Midjourney、DALL-E、其他 |

---

## 7. API 设计

### 7.1 标签维度

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/tag-categories` | 标签维度列表（含树形结构） |
| POST | `/api/v1/tag-categories` | 创建自定义维度 |
| PUT | `/api/v1/tag-categories/:key` | 更新维度 |
| DELETE | `/api/v1/tag-categories/:key` | 删除维度（含下级标签） |

### 7.2 标签值

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/tags?category=drama_role` | 按维度查询标签 |
| POST | `/api/v1/tags` | 创建标签 |
| PUT | `/api/v1/tags/:id` | 更新标签 |
| DELETE | `/api/v1/tags/:id` | 删除标签 |

### 7.3 资产标签关联

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/assets/:id/tags` | 获取资产的标签 |
| PUT | `/api/v1/assets/:id/tags` | 批量设置资产标签 |
| POST | `/api/v1/assets/:id/tags` | 添加单个标签 |
| DELETE | `/api/v1/assets/:id/tags/:tag_id` | 移除单个标签 |
| POST | `/api/v1/assets/tags/batch` | 批量操作：多次选择后一次性打标 |

批量操作请求体:
```json
{
  "asset_ids": [1, 2, 3],
  "tag_ids": [5, 6],
  "action": "add"   // "add" | "remove"
}
```

### 7.4 筛选查询

```
GET /api/v1/assets?tag_ids=1,2,3&tag_mode=any
GET /api/v1/assets?tag_ids=1,2,3&tag_mode=all
GET /api/v1/assets?category=drama_role&tag_value=主角
```

---

## 8. 自动标签规则

扫描资产时自动应用：

| 规则 | 条件 | 标签 |
|------|------|------|
| 模型名提取 | aigc_meta.model_name 包含已知模型 | 自动创建标签（source=auto） |
| 工具来源 | aigc_meta.source_tool 存在 | 自动关联 source_tool 维度的标签 |
| NSFW 检测 | aigc_meta 参数含 nsfw | 标记为 NSFW（source=auto） |

Phase 2 新增：
| 规则 | 条件 | 标签 |
|------|------|------|
| AI 视觉描述 | aigc_meta.vision_description 存在 | AI 自动打内容类型/风格标签（source=ai） |

---

## 9. 错误处理

| 错误码 | 场景 |
|--------|------|
| 401001 | 标签维度不存在 |
| 401002 | 标签值已存在（同维度下同名） |
| 401003 | scope 越权：插件试图修改其他 scope 的标签 |
| 401004 | 标签被资产引用时不允许删除（可选：级联删除） |

---

## 10. 与其他模块的交互

| 事件 | 来源模块 | 标签系统的响应 |
|------|----------|---------------|
| `plugin:registered` | 插件系统 | 根据 manifest.tag_dimensions 创建维度和预置标签 |
| `asset:created` | 资产管理 | 执行自动标签规则 |
| `asset:tagged` | 标签系统自身 | 更新 tag_count 统计（如果需要） |

---

## 11. Phase 范围

| 功能 | Phase 1 | 说明 |
|------|---------|------|
| 标签维度 CRUD | ✅ | |
| 标签值 CRUD | ✅ | |
| 资产标签关联 CRUD | ✅ | |
| scope 隔离 | ✅ | |
| 自动标签（模型名/工具来源） | ✅ | |
| 按标签筛选资产 | ✅ | |
| AI 视觉描述自动打标签 | Phase 2 | |
| 标签权重影响搜索排序 | Phase 3 | |
| 批量标签操作 | Phase 2 | |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-06-13 | 初始版本 |
