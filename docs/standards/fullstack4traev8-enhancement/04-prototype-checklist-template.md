# Prototype §10 可机读验收清单模板

> **依据**: [02-visual-gate-executable-protocol.md](02-visual-gate-executable-protocol.md) Step 1 + V9 升级（V3/V4 两次评审被用户截图证伪）
> **生效**: 2026-07-17 起所有 prototype 末尾必须追加本清单

---

## 模板

```markdown
## §10 验收清单（可机读）

> **生成目的**: Visual Gate vision-audit 像素/颜色/布局/状态机比对 + User Cognitive Audit
> **执行时机**: implementer 实施后 + Playwright 48 PNG 截图前

### 10.1 必含字段（Field Checklist）

| 元素 | 类型 | 必含 | 数据来源 | 示例 |
|------|------|:---:|---------|------|
| {字段名} | text/number/icon/chip/badge | ✅/❌ | API 字段 | {示例值} |

### 10.2 必含颜色（Color Hex）

| 元素 | Tailwind Class | Hex | 容差 |
|------|---------------|-----|:---:|
| {元素} | {tw-class} | #{hex} | 100% |

### 10.3 必含布局（Layout）

| 区域 | 描述 | 坐标 / 范围 | 容差 |
|------|------|------------|:---:|
| {区域} | {描述} | x,y,w,h | < 10% |

### 10.4 必含状态（State）

| 状态名 | 触发条件 | 线框图差异 | 数据需求 |
|--------|---------|-----------|---------|
| {state} | {trigger} | {diff} | {data} |

### 10.5 必含交互（Interaction）

| 元素 | 行为 | 触发条件 | 关联 spec |
|------|------|----------|-----------|
| {elem} | {behavior} | {trigger} | {spec} |

### 10.6 必不含字段（Negative Field Checklist）— V9 NEW（治本核心）

| 元素 | 类型 | 必不含 | 原因 |
|------|------|:---:|------|
| 内部枚举值 | D-11 枚举（如 `model_type: "checkpoint/lora/vae/..."`）| ✅ | 不应让用户编辑 schema 字段 |
| 文件绝对路径 | path（如 `/Users/foo/.cache/huggingface/...`）| ✅ | 暴露文件系统结构给前端 |
| 数据库主键 | id (内部自增 ID) | ✅ | 应通过 DTO 过滤 |
| 时间戳原始 | `created_at_epoch: 1721234567` | ✅ | 应格式化为 `2026-07-17` |
| JSON 原始内容 | `raw_json: {...整个对象}` | ✅ | 应通过视图层渲染 |
| 错误堆栈 | `stack_trace: "at ModelService::find..."` | ✅ | 应友好化 |

### 10.7 必含响应式（Responsive）

| 视口 | 网格列数 / 列表列 | 断点 |
|------|------------------|------|
| ≥ {N}px ({label}) | {col} | {tw-prefix} |
```

> **"必不含" 扩展项**（可选,根据 change 复杂度追加）:
> 
> | 元素 | 类型 | 必不含 | 原因 |
> |------|------|:---:|------|
> | DTO 内部字段 | `is_internal: true` | ✅ | 视图层必须过滤 |
> | 后端日志字段 | `level: "WARN"` / `thread_id: 12` | ✅ | 不属于用户视图 |
> | 调试字段 | `__v: 1` / `__typename: "Model"` | ✅ | GraphQL/ORM 元数据 |
> | 加密 token | `api_key: "sk-xxxx"` | ✅ | 永远不在前端展示 |

> **使用说明（V9 关键）**:
> - "必不含"是 V9 升级的核心 — 防止 UI 暴露后端实现细节
> - 与 [01-dimension-8-uiux-consistency.md §3.3 9.2 必不含清单](01-dimension-8-uiux-consistency.md) 双向联动
> - 与 [02-visual-gate-executable-protocol.md Step 5 第 3 步](02-visual-gate-executable-protocol.md) 联动 — User Cognitive Audit 实际扫描这些字段
> - 任一"必不含"元素被 UI 暴露 → 维度 9.2 0 分 → 维度 9 < 3.0 → REVIEW REJECT

---

## 09-model-management 8 prototype 应用

| Prototype | §10 状态 | 验收清单 |
|-----------|:---:|---------|
| model-list | TODO | 待补 |
| model-detail | TODO | 待补 |
| scanner-progress | TODO | 待补 |
| tag-management | TODO | 待补 |
| archive-dialog | TODO | 待补 |
| dependency-graph | TODO | 待补 |
| recommendation-panel | TODO | 待补 |
| model-download-dialog | TODO | 待补 |

> 8 prototype §10 清单补全见 `docs/specs/changes/09-model-management/prototypes/*.md` 各自末尾。

---

## 验收清单 PASS 标准

vision-audit 跑 4 项比对 + User Cognitive Audit 跑 1 项扫描：

| 项 | PASS 阈值 |
|---|----------|
| 必含字段 | 100% 渲染（缺一 → FAIL）|
| 必含颜色 | 100% hex 匹配（不匹配 → FAIL）|
| 必含布局 | 偏差 < 10%（≥ 10% → FAIL）|
| 必含状态 | 100% 状态覆盖（缺状态 → FAIL）|
| **必不含字段**（V9 NEW）| **0 内部字段暴露**（任一暴露 → FAIL → 维度 9.2 0 分 → 维度 9 < 3.0 → REJECT）|

任一 FAIL → **L6 返工**（V9 升级 — 见 [05-implementation-09-rescue.md](05-implementation-09-rescue.md)）。
L5 仅处理纯视觉问题（颜色/布局/字段缺失），L6 处理 UI 暴露内部实现细节 + 缺失功能补完 + 治本 7 项。

---

## 引用

- [02-visual-gate-executable-protocol.md](02-visual-gate-executable-protocol.md) — Visual Gate 6 步
- [01-dimension-8-uiux-consistency.md](01-dimension-8-uiux-consistency.md) — 第 9 维度 9.2 必不含清单
- [05-implementation-09-rescue.md](05-implementation-09-rescue.md) — L6 返工方案
- [06-spec-reset-protocol.md](06-spec-reset-protocol.md) — Spec 重置协议
- fullstack4TraeV8 §0 Phase 3.5 Prototype
- ui-ux-pro-max 技能（验收清单校对）
