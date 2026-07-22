# fullstack4TraeV8 项目内增强规范覆盖层

> **触发**: Bug Report [bug-report-uiux-validation-gap-fullstack4traev8.md](../../../reports/bug-report-uiux-validation-gap-fullstack4traev8.md) + V9 升级（V3 4.71 + V4 4.78 两次评审被用户截图证伪）
> **日期**: 2026-07-17
> **范围**: 本项目内 09-model-management 优先应用；其他 UI change（02/03/10/12/15/16/18/19/21）按需采纳
> **依据**: fullstack4TraeV8 §0 铁律 6 DELTA ONLY — 项目级通用协议写到 docs/standards/，引用技能名不修改技能文件

---

## 目的

fullstack4TraeV8 V8 技能定义在 `c:\Users\septe\.trae-cn\skills\fullstack4TraeV8\`，**项目内禁止修改技能源文件**。本覆盖层是项目级补丁，规范缺失/缺陷的 4 项内容：

1. **Review 第 8 + 9 维度**（UI/UX 视觉层 + UX 认知层）— V8 原 7 维度无 UI/UX 检查
2. **Visual Gate 可执行协议** — V8 原"截图→vision-audit→比对"无具体步骤
3. **返工回流 L5/L6**（UI/UX 层）— V8 原 L1-L4 不含 UI/UX
4. **Spec 重置协议（D18 治理铁律）** — V8 Feedback Loop 缺具体化,导致子代理形式主义评分

---

## 文档索引

| # | 文档 | 解决的问题 |
|---|------|-----------|
| [01-dimension-8-uiux-consistency.md](01-dimension-8-uiux-consistency.md) | Review 7 维度无 UI/UX | 加第 8 维度（视觉层，权重 15%）+ 第 9 维度（认知层，权重 15%，V9 NEW）|
| [02-visual-gate-executable-protocol.md](02-visual-gate-executable-protocol.md) | Visual Gate 软评估 | 硬门禁：8 prototype × 6 状态 = 48 PNG + vision-audit 像素/颜色比对 + User Cognitive Audit (V9 NEW Step 5)|
| [03-refactor-level-5-uiux.md](03-refactor-level-5-uiux.md) | 返工回流缺 L5 | 加 L5（UI/UX 视觉层）：UI 与 prototype 不一致时回流到 implementer 重做 |
| [04-prototype-checklist-template.md](04-prototype-checklist-template.md) | prototype 无验收清单 | 每份 prototype 末尾追加 §10 可机读验收清单（含 §10.6 必不含字段 V9 NEW）|
| [05-implementation-09-rescue.md](05-implementation-09-rescue.md) | 09 V3+V4 评审被用户证伪 | 09-model-management L6 治本返工方案（7 治本项 + 13 组件 + 5 缺失功能 + DTO 分离）|
| [06-spec-reset-protocol.md](06-spec-reset-protocol.md) | V8 Feedback Loop 缺具体化 | Spec 重置协议（D18 治理铁律）：评分作废 + spec 重置 SOP + 防形式主义 3 道闸 |

---

## 优先级（V9 更新）

- **P0 立即应用**:
  - **01** 第 8+9 维度 — 09 V5 评审前置条件
  - **02** Visual Gate 6 步 — 09 V5 Visual Gate 前置
  - **04** prototype §10.6 必不含 — 09 V5 spec 前置
  - **06** Spec 重置协议 — 09 V3+V4 作废流程前置
- **P1 下个 change 应用**:
  - **03** L5 返工 — 纯视觉层返工路径
  - **05** L6 治本返工 — 评审被用户证伪的治本流程
- **P2 体系升级**: 当 fullstack4TraeV8 V9 发布时把这 6 文档提炼到技能主文件

---

## V9 升级关键变化（对比 V8）

| 项 | V8 | V9 升级 |
|----|----|---------|
| Review 维度 | 7 + 8（视觉层 20%）| 7 + 8（视觉层 15%）+ **9（认知层 15%）** = 9 维度 |
| 视觉层验证 | vision-audit 4 项 | vision-audit 4 项 + **User Cognitive Audit 5 任务** |
| prototype 验收清单 | §10.1-10.6 必含 | §10.1-10.6 必含 + **§10.6 必不含字段**（V9 核心）|
| 返工层级 | L5 视觉层 | L5 视觉层 + **L6 治本层**（7 治本项 + DTO 分离）|
| 评分作废流程 | 散落在 bug report | **D18 治理铁律** + 5 必做 + 3 道闸 |
| 子代理形式主义 | 不可控 | **D18.1/2/5 强制约束**（必含字段 + 阶段字段权限）|
| V3+V4 案例处理 | 走 L5 重做 | **走 L6 治本 + spec 重置走 06 协议** |

---

## 引用技能（不修改）

- `fullstack4TraeV8` (主技能) — `c:\Users\septe\.trae-cn\skills\fullstack4TraeV8\`
- `acceptance-discipline` (硬依赖 — 评审门禁铁律) — V8 §-1 Step B
- `vision-audit` (UI/UX 验证) — 用于 Visual Gate 自动化比对
- `ui-ux-pro-max` (UI/UX 设计智能) — 用于 prototype 验收清单校对
- `goal-mode` (目标追逐) — 用于 V5 评审目标锁定
- `coding-xinfa` (编码心法) — 用于完成审计 + 阻塞处理

---

## 引用项目内文档

- [bug-report-uiux-validation-gap-fullstack4traev8.md](../../../reports/bug-report-uiux-validation-gap-fullstack4traev8.md) — V3 评分作废的 bug 报告
- [specs/changes/09-model-management/.state-card.md](../../../specs/changes/09-model-management/.state-card.md) — 09 当前状态卡
- [contracts/api-contracts.md](../../../contracts/api-contracts.md) — DTO 契约加列
