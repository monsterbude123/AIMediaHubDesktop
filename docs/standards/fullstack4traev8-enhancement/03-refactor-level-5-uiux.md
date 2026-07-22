# 返工回流 L5：UI/UX 层

> **依据**: fullstack4TraeV8 §0 Refactor Path + bug-report-uiux-validation-gap §结果 3
> **生效**: 2026-07-17 起所有涉及 UI 的 change 必须应用

---

## 1. 问题

V8 原 Refactor Path 只定义 L1-L4 四层返工：
- L1: 实现层（端点/字段）
- L2: 契约层（API 协议）
- L3: 规格层（Spec 漂移）
- L4: 目标层（proposal 漂移）

UI 与 prototype 不一致的问题**无法归类**到这 4 层，导致 reviewer 不知道该回流到 implementer 重做还是 spec-writer 改 prototype。

---

## 2. L5 定义

### 2.1 触发条件

| 触发 | 描述 | 严重度 |
|------|------|:---:|
| A | UI 实现与 prototype §10 验收清单偏差 > 10% | 🔴 严重 |
| B | UI 缺 prototype 必含字段（如无 ⭐ 评分）| 🔴 严重 |
| C | UI 颜色/布局/状态与 prototype 严重不符 | 🟡 中等 |
| D | vision-audit 4 项比对（像素/颜色/布局/状态）任一 FAIL | 🔴 严重 |

### 2.2 返工路径

L5 触发 → 回流到 **implementer** 重做 UI：
- 委派 implementer（不切换 agent 类型）
- 任务描述明确："按 prototype §10 验收清单重做 X 组件"
- 不修改 prototype（prototype 是事实唯一源）
- 不修改 spec（除非 prototype 本身有错）
- 重做后必须重跑 Visual Gate 全 5 步

### 2.3 不回流 L5 的情况

| 情况 | 处理 | 去向 |
|------|------|------|
| Prototype §10 验收清单有错 | 修 prototype | spec-writer |
| Spec 与 prototype 矛盾 | 修 spec | spec-writer |
| 实现正确但用户期望不同 | 改 prototype 反映新期望 | spec-writer → planner |

### 2.4 L5 返工与原 4 层关系

```
原 V8 返工层级 (实现→契约→规格→目标):
  L1: 实现层
  L2: 契约层
  L3: 规格层
  L4: 目标层

新增 L5:
  L5: UI/UX 层（独立维度，与 L1-L4 正交）

判定顺序:
  1. UI 偏离 prototype? → L5
  2. 端点/字段/契约缺失? → L1
  3. Spec 本身漂移? → L3
  4. Proposal 目标漂移? → L4
```

---

## 3. 09-model-management L5 返工

V3 评审 4.71 但 UI 严重偏离 → **L5 返工触发**。

L5 返工任务清单：
1. implementer 按 8 prototype §10 验收清单重做 69 个前端组件
2. 重做后跑 Visual Gate 全 5 步（48 PNG + vision-audit + User Check）
3. V4 评审加第 8 维度
4. 9 维度重新打分（总分 ≥ 4.0 + UI/UX ≥ 3.0）

L5 返工前置条件：
- 8 prototype §10 验收清单已建立
- 用户已确认 V3 评分作废
- dev server 持续运行（Vite :1420 + Axum :18080）

---

## 4. L5 返工报告模板

implementer L5 返工必须输出：

```markdown
# L5 返工报告 — {change-name}

## 触发
- Reviewer: V{N} 评分 X.XX
- L5 触发: {A/B/C/D 哪一项}
- 偏差详情: {具体哪个 prototype 哪个状态哪个元素}

## 返工范围
- 修改组件: {N} 个
- 新增测试: {N} 个
- 新增 PNG: {N} 个

## 验证
- prototype §10 验收清单: {PASS 项}/{总项}
- Playwright PNG: {N}/{M}
- vision-audit 4 项: {PASS/FAIL × 4}

## Completion Report
status: COMPLETED | FAILED
next_phase: V{N+1} Reviewer
```

---

## 5. 引用

- fullstack4TraeV8 §0 Refactor Path
- fullstack4TraeV8 §0 Phase 7.5 Visual Gate
- bug-report-uiux-validation-gap-fullstack4traev8.md §结果 3
- [02-visual-gate-executable-protocol.md](02-visual-gate-executable-protocol.md)
- [01-dimension-8-uiux-consistency.md](01-dimension-8-uiux-consistency.md)
