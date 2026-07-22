# 09-model-management L6 治本返工方案

> **触发**: V3 4.71 + V4 4.78 两次评审子代理 PASS 都被用户截图证伪（连续 2 次）
> **日期**: 2026-07-17
> **状态**: V9 升级 — 治本返工中
> **约束**: 不 commit 当前 staged 改动，先治本再 commit
> **关联**: [06-spec-reset-protocol.md](06-spec-reset-protocol.md)（D18 治理铁律 — 评分作废与 spec 重置 SOP）

---

## 1. 现状盘点

| 项 | V3 | V4 | V5 目标 |
|----|----|----|---------|
| HEAD commit | 703496d | 同左 | — |
| 工作区 staged | 244 文件 | 244+ 文件 | 待 L6 完成后 commit |
| Review 评分 | 4.71/5.0 | 4.78/5.0 | ≥ 4.0 (V9 公式) |
| 评分状态 | 🔴 作废（用户证伪）| 🔴 作废（用户证伪）| 走 L6 后重评 |
| UI vs prototype | 🔴 严重偏离 | 🔴 仍偏离 | ✅ 100% 匹配 |
| 9 维度 | 未评估 | 未评估 | 9 维度 ≥ 4.0 |
| Tests | 95/95 pass | 95/95 pass | 95/95 pass（保留）|
| Visual Gate | 10 PNG 形式主义 | 30 PNG | 47 PNG + User Cognitive Audit |
| dev server | Vite :1420 + Axum :18080 | 同左 | 同左 |

> **V3+V4 作废依据**: 见 [06-spec-reset-protocol.md §2 触发条件](06-spec-reset-protocol.md) — "V{N} 评分被用户截图证伪（连续 2 次）"。

---

## 2. 治本目标（V9 — 不再走 L5）

按 V8 规范 + V9 增强 + [06-spec-reset-protocol.md](06-spec-reset-protocol.md) 跑完：

```
V3+V4 评分作废
  ↓
spec-writer 重写 spec (基于 06 协议 + 用户证伪点)
  ↓
contract-writer 加 DTO 契约 (model_dto.rs 过滤内部字段)
  ↓
6 prototype §10.6 必不含字段补全
  ↓
L6 implementer 治本返工 (7 项 + 13 组件 + 5 缺失功能)
  ↓
47 PNG + vision-audit 4 项 + User Cognitive Audit
  ↓
User Check (主上下文陪同看 dev server)
  ↓
V5 评审 (9 维度 V9 公式 + 维度 8/9 硬门禁)
  ↓
Commit + Archive (走 [06-spec-reset-protocol.md §4 重置后必做 5 件事](06-spec-reset-protocol.md))
```

---

## 3. L6 治本返工范围（V9 升级 — 7 项治本 + 13 组件 + 5 缺失功能）

### 3.1 L6 触发条件（V9 升级）

| 条件 | 说明 |
|------|------|
| 连续 2 次 reviewer PASS 被用户截图证伪 | V3 4.71 + V4 4.78 |
| 走 L5 治标返工后仍未通过 | V4 跑了 30 PNG 仍被证伪 |
| 缺治本：UI 暴露内部实现 + 缺功能 | L5 只治视觉不治根 |

### 3.2 L6 返工范围（治本 7 项 — 全部必做）

| # | 治本项 | 内容 | 优先级 |
|---|--------|------|:---:|
| 1 | **13 组件再修** | 卡片美学（圆角/阴影/间距）+ 按钮布局（主次分明）| P0 |
| 2 | **5 缺失功能补完** | Civitai key 配置 / 联网同步 / 真搜索 / 筛选修复 / 预览图渲染 | P0 |
| 3 | **JSON Tab DTO 分离** | `model_dto.rs` 过滤内部字段（is_internal / __v / created_at_epoch）| P0 |
| 4 | **用户截图 7 处全部修** | V3 截图证伪的具体 7 个元素逐个修 | P0 |
| 5 | **后端 API DTO 契约加列** | API 返回过滤后的 DTO，不是 raw 表 | P0 |
| 6 | **User Cognitive Audit 5 任务** | 任务测时 + 内部字段扫描 + 操作反馈率 | P0 |
| 7 | **Spec 重置走 06 协议** | 状态卡阶段字段重置 + DECISIONS.md 加 D18 条目 | P0 |

### 3.3 13 组件再修清单（治本项 #1）

| # | 组件 | 修复内容 |
|---|------|---------|
| 1 | ModelCard | 圆角统一 `rounded-lg` / 阴影 `shadow-sm` / 内边距 `p-4` |
| 2 | ModelTypeChip | 颜色统一（checkpoint=绿 / lora=蓝 / vae=紫）|
| 3 | ScoreBadge | 5 星制（不显示小数 4.7）|
| 4 | ActionButton | 主操作 `bg-blue-600` / 次要 `bg-slate-800` |
| 5 | FilterBar | 固定顶部 + 折叠动画 |
| 6 | Pagination | 底部分页 + 跳转输入 |
| 7 | EmptyState | 插图 + 引导文案 + 主操作按钮 |
| 8 | ErrorState | 重试按钮 + 错误详情折叠 |
| 9 | LoadingSkeleton | 卡片骨架屏（不旋转）|
| 10 | SearchInput | 防抖 300ms + 清空按钮 + 搜索结果数 |
| 11 | BatchActionBar | 选中数显示 + 批量操作按钮组 |
| 12 | SortDropdown | 当前排序字段高亮 + 升降序箭头 |
| 13 | TagChip | 颜色按标签类型映射 + 移除按钮 |

### 3.4 5 缺失功能补完（治本项 #2）

| # | 功能 | 缺失原因 | 实现要点 |
|---|------|---------|---------|
| 1 | **Civitai key 配置** | 后端没暴露配置入口 | 加设置页 + 加密存储 + 优先级 fallback |
| 2 | **联网同步** | Civitai API 未对接 | 调用 Civitai REST API + 增量同步 + 速率限制 |
| 3 | **真搜索** | 当前是 substring match | 接 Tantivy 全文检索 + 模糊匹配 + 高亮 |
| 4 | **筛选修复** | 类型筛选报错 | 重写 `applyFilter` + 加单测 + 错误态引导 |
| 5 | **预览图渲染** | 缩略图 base64 加载失败 | 改用 object URL + 懒加载 + 错误回退 |

### 3.5 JSON Tab DTO 分离（治本项 #3 — 治本核心）

**问题**: V3/V4 UI 直接展示 `raw_json` + `created_at_epoch` + `__v` + 内部枚举 → 暴露后端实现。

**修复方案**: 加 `src-tauri/src/dto/model_dto.rs`:

```rust
// 旧: 直接返回 DB row
pub struct Model {
    pub id: i64,                    // 内部自增 ID ❌ 暴露
    pub raw_json: String,           // 原始 JSON ❌ 暴露
    pub created_at_epoch: i64,      // 时间戳原始 ❌ 暴露
    pub is_internal: bool,          // DTO 内部 ❌ 暴露
    pub __v: i32,                   // ORM 元数据 ❌ 暴露
    pub model_type: ModelType,      // 内部枚举 ❌ 暴露
    pub file_path: String,          // 绝对路径 ❌ 暴露
    // ... 其他字段
}

// 新: 视图 DTO
pub struct ModelView {
    pub display_id: String,         // UUID 前 8 位（不暴露自增 ID）
    pub name: String,
    pub type_label: String,         // "Checkpoint" / "LoRA"（用户友好）
    pub score: f32,                 // 已 round 到 0.5
    pub size_display: String,       // "1.2 GB"（不暴露字节数）
    pub created_at: String,         // "2026-07-17"（已格式化）
    pub tags: Vec<TagView>,
    pub capabilities: Vec<CapabilityView>,
    // 视图层不需要的字段不出现
}

impl From<Model> for ModelView {
    fn from(m: Model) -> Self { /* 过滤 + 转换 */ }
}
```

### 3.6 用户截图 7 处全部修（治本项 #4）

V3 用户截图证伪的 7 处具体问题（**由主上下文从用户截图提取**）：

| # | 截图问题 | 修复内容 |
|---|---------|---------|
| 1 | 紫色布局（应该是 slate-900）| 改 Tailwind 主题色 |
| 2 | 3 列网格（应该是 4-6 列）| 改 xl/lg/md 断点 |
| 3 | Model type 用英文枚举 | 改 type_label 中文/英文友好 |
| 4 | 时间戳显示 `1721234567` | 格式化 `2026-07-17` |
| 5 | JSON Tab 暴露 raw_json | 改用 ModelView DTO |
| 6 | 筛选报错无重试 | 加 ErrorState 重试按钮 |
| 7 | 找 LoRA 模型 > 60s | 加类型筛选快捷入口 |

### 3.7 后端 API DTO 契约加列（治本项 #5）

在 [docs/contracts/api-contracts.md](../../../contracts/api-contracts.md) 加列：

```yaml
GET /api/models:
  request: { type?, tag?, search?, page?, pageSize? }
  response:
    type: object
    properties:
      items:
        type: array
        items: { $ref: '#/ModelView' }   # ← 用视图 DTO,不是 Model
      total: { type: integer }
      page: { type: integer }
  
  DTO 契约:
    - API 返回 ModelView（不是 Model）
    - 视图层契约由 contract-writer 维护
    - 任何 Model 内部字段不得通过 API 暴露
```

### 3.8 User Cognitive Audit 5 任务（治本项 #6）

按 [02-visual-gate-executable-protocol.md Step 5](02-visual-gate-executable-protocol.md) 跑：

| # | 任务 | 期望 | 实测 |
|---|------|:---:|:---:|
| 1 | 找一个 LoRA 模型 | < 10s | 待测 |
| 2 | 筛选特定类型 | < 10s | 待测 |
| 3 | 查看模型详情 | < 10s | 待测 |
| 4 | 批量选择并归档 | < 10s | 待测 |
| 5 | 添加标签并应用 | < 10s | 待测 |

> 任一 > 10s → 维度 9.1 扣分 → 维度 9 < 3.0 → REJECT。

---

## 4. Spec 重置流程（治本项 #7 — 走 06 协议）

完整 spec 重置 SOP 见 [06-spec-reset-protocol.md](06-spec-reset-protocol.md)。**本章是 09-model-management 实例化**。

### 4.1 状态卡阶段字段重置

```yaml
# .state-card.md 变更:
阶段: Review → Code-L6 返工
V5 评审: pending
V5 trigger: "V3+V4 评分作废（用户截图证伪）"
L6 范围: 7 治本项 + 13 组件 + 5 缺失功能
用户证伪点: 7 处具体问题
```

### 4.2 DECISIONS.md 加 D18 条目

```markdown
## D18: V3+V4 评分作废, 走 L6 治本返工

- **日期**: 2026-07-17
- **触发**: V3 4.71 + V4 4.78 连续 2 次 reviewer PASS 被用户截图证伪
- **依据**: [06-spec-reset-protocol.md §2 触发条件](06-spec-reset-protocol.md)
- **决策**:
  1. V3 + V4 评分作废
  2. 走 L6 治本返工（非 L5 治标）
  3. spec-writer 重写 spec（基于用户证伪点 + 06 协议）
  4. contract-writer 加 DTO 契约
  5. implementer 跑 7 治本项
- **影响**: 09-model-management commit 推迟 6-8h
- **负责人**: 主上下文（不委派）
```

### 4.3 V4 reviewer 子代理报告显式标注作废

```
v4-report-作废
状态: 🔴 V4 评分 4.78 作废（用户截图证伪）
原因: UI 仍严重偏离 prototype + 缺第 9 维度
后续: 走 L6 治本返工,见 05-implementation-09-rescue.md
```

---

## 5. L6 实施步骤（按时间线）

### Phase A: 规范补全（已完成 V9 升级）

- [x] [01-dimension-8-uiux-consistency.md](01-dimension-8-uiux-consistency.md) — 第 8 + 9 维度
- [x] [02-visual-gate-executable-protocol.md](02-visual-gate-executable-protocol.md) — Visual Gate 6 步
- [x] [03-refactor-level-5-uiux.md](03-refactor-level-5-uiux.md) — L5 返工
- [x] [04-prototype-checklist-template.md](04-prototype-checklist-template.md) — §10.6 必不含字段
- [x] [05-implementation-09-rescue.md](05-implementation-09-rescue.md) — L6 返工（本文件）
- [x] [06-spec-reset-protocol.md](06-spec-reset-protocol.md) — Spec 重置协议（NEW）
- [x] [README.md](README.md) — 索引 + 优先级

### Phase B: spec-writer 重写 spec（30 min）

- 委派 spec-writer (subagent_type=general_purpose_task)
- 输入: 06 协议 + 用户证伪 7 处
- 输出: docs/specs/changes/09-model-management/spec.md (V2)
- 必须包含: §10 prototype 引用 + §11 BDD + §12 Invariants + §13 必不含字段

### Phase C: contract-writer 加 DTO 契约（30 min）

- 委派 contract-writer
- 输入: 06 协议 + spec V2
- 输出: docs/contracts/api-contracts.md 加 ModelView DTO 段
- 验证: API 返回 ModelView 不是 Model

### Phase D: 8 prototype §10.6 必不含字段补全（30 min）

- 主上下文直接处理
- 在 8 prototype 文件末尾追加 §10.6

### Phase E: L6 治本 implementer（异步,4-8h）

- 委派 implementer (subagent_type=general_purpose_task)
- 任务: 7 治本项 + 13 组件 + 5 缺失功能
- 输入: 06 协议 + spec V2 + 8 prototype §10.6 + 9 维度要求
- 输出: 47 PNG + completion report

### Phase F: vision-audit 4 项比对 + User Cognitive Audit（30 min）

- 工具: vision-audit + User Cognitive Audit
- 不通过 → 回 L6 返工（不再走 L5）

### Phase G: V5 评审 (9 维度 V9 公式 + 维度 8/9 硬门禁)（1h）

- 委派 reviewer
- 必含: 第 9 维度评分 + User Cognitive Audit 报告 + 修复证伪项专项检查
- 通过条件: ≥ 4.0 + 维度 8 ≥ 3.0 + 维度 9 ≥ 3.0 + 0 内部字段暴露

### Phase H: User Check（用户人工确认 + 主上下文陪同）（10 min）

- 主上下文陪同用户看 dev server
- 用户显式确认 ✅
- 不通过 → 回到 Phase E L6 返工

### Phase I: Commit + Archive（10 min）

- 6 项归档硬门禁 + 用户显式确认
- 9 → `archive/done/09-model-management/`

---

## 6. 时间估算

| Phase | 工时 | 备注 |
|-------|:---:|------|
| A 规范补全 | 30 min | ✅ 已完成（含 06 协议新建）|
| B spec-writer | 30 min | spec V2 |
| C contract-writer | 30 min | ModelView DTO |
| D 8 prototype §10.6 | 30 min | 主上下文 |
| E L6 implementer | 4-8 h | 治本 7 项 |
| F vision-audit + UCA | 30 min | 自动化 + 用户实测 |
| G V5 评审 | 1 h | reviewer |
| H User Check | 10 min | 用户 |
| I Commit + Archive | 10 min | 主上下文 |
| **合计** | **8-12 h** | V5 评审 V9 公式加严 |

---

## 7. 不 commit 状态

L6 返工期间所有 staged 改动**保留不 commit**：
- 244 文件 staged（V3 阶段 implementer 产出）
- 9 文件已 git add（V3 scorecard + reviewer report + L1 续返工 + contract-writer 报告）
- 0 文件 commit

理由：
1. L6 治本返工可能需要回滚部分 staged 改动
2. V5 评审 + User Check 前不 commit
3. Commit 前必须确认: 7 治本项全完成 + 9 维度 PASS + User Check PASS

---

## 8. 风险与缓解

| 风险 | 缓解 |
|------|------|
| L6 治本 implementer 8h+ 超时 | 拆分为 3 批：① DTO 分离 + 后端契约 ② 13 组件 ③ 5 缺失功能，并行委派 |
| User Cognitive Audit 任一任务 > 30s | 回到 Phase E 治本 implementer 重做 |
| V5 评审仍 FAIL（用户证伪第 3 次）| 走 V6 评审 + 极端治本（全量重写 UI 层 + 用户深度访谈）|
| 必不含字段实施不彻底 | 加单元测试：每个视图 DTO 测试 "无 Model 内部字段泄漏" |
| 影响 02/03/10/12/15/16/18/19/21 change | 暂不主动回滚，记录风险，09 V5 PASS 后再处理 |
| 06 协议实施阻力 | 主上下文亲自推（治本铁律 — 不委派）|

---

## 9. L5 vs L6 返工对照

| 维度 | L5 返工（V8）| L6 返工（V9 治本）|
|------|--------------|---------------------|
| 触发 | UI 视觉偏离 prototype | V{N} 评审被用户截图证伪（连续 2 次）|
| 范围 | 修具体元素（颜色/布局/字段）| 7 治本项 + 13 组件 + 5 缺失功能 + DTO 分离 |
| 返工层 | 视觉层 | 视觉层 + 认知层 + 数据层 + 治理层 |
| 验证 | vision-audit 4 项 | vision-audit 4 项 + User Cognitive Audit + DTO 契约 |
| 评审 | V{N+1} 7 维度 + 维度 8 | V{N+1} 9 维度（V9 公式）|
| 文档 | 仅 prototype | spec V2 + contract + DECISIONS D18 |
| 治本 | ❌ 治标 | ✅ 治本 |

---

## 10. 引用

- [01-dimension-8-uiux-consistency.md](01-dimension-8-uiux-consistency.md) — 第 8 + 9 维度
- [02-visual-gate-executable-protocol.md](02-visual-gate-executable-protocol.md) — Visual Gate 6 步
- [03-refactor-level-5-uiux.md](03-refactor-level-5-uiux.md) — L5 返工（V8 治标）
- [04-prototype-checklist-template.md](04-prototype-checklist-template.md) — §10.6 必不含字段
- [06-spec-reset-protocol.md](06-spec-reset-protocol.md) — Spec 重置协议（D18 治理铁律）
- fullstack4TraeV8 §0 11 阶段骨架
- fullstack4TraeV8 §1 阶段门禁链
- bug-report-uiux-validation-gap-fullstack4traev8.md
