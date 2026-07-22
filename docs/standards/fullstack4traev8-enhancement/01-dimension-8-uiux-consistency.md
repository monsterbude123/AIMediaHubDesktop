# Review 第 8 + 9 维度：UI/UX 一致性 + UX/可用性

> **依据**: fullstack4TraeV8 §1 阶段门禁链（Review 阶段）+ bug-report-uiux-validation-gap §结果 3 + V9 升级（V3/V4 两次 reviewer PASS 被用户截图证伪）
> **生效**: 2026-07-17 起所有涉及 UI 的 change 必须应用

---

## 1. 问题

fullstack4TraeV8 V8 Review 7 维度（Spec 对齐 / 契约一致 / 测试质量 / 代码质量 / 文档一致性 / 安全性 / 影响面处理）**完全不覆盖 UI/UX 质量**。导致 V3 reviewer 给出 4.71 高分但 UI 与 prototype 严重偏离（紫色布局 vs prototype 要求的 slate-900 + 4-6 列网格）。

**V9 升级原因**: V3 4.71 + V4 4.78 两次 reviewer 子代理打 PASS 都被用户截图证伪（评分机制本身有问题）。V8 增强层加第 8 维度（视觉层）后仍不足 — **缺第 9 维度（认知/可用性层）**。

---

## 2. 第 8 维度定义（视觉层 / Visual Layer）

### 2.1 权重与门禁

| 项 | 值 |
|----|---|
| 维度名 | UI/UX 一致性（视觉层）|
| 权重 | **15%**（V9 调整：从 20% 调到 15%，抽出 5% 给新维度 9）|
| 评分范围 | 0-5.0 |
| 一票否决 | **< 3.0 → REJECT**（与"安全 ≥ 4.0"并列硬门禁）|
| 适用 | 涉及 UI 的 change（model-list, model-detail, scanner, etc.）|
| 不适用 | 纯后端 / 数据层 change（标 N/A，需预声明）|

### 2.2 重新分配的 7 维度权重（V9）

| # | 维度 | V8 权重 | V9 权重 | Δ |
|---|------|:---:|:---:|:---:|
| 1 | Spec 对齐 | 20% | 20% | 0 |
| 2 | 契约一致 | 20% | 15% | -5% |
| 3 | 测试质量 | 20% | 15% | -5% |
| 4 | 代码质量 | 15% | 10% | -5% |
| 5 | 文档一致性 | 10% | 5% | -5% |
| 6 | 安全性 | 10% | 10% | 0 |
| 7 | 影响面处理 | 5% | 5% | 0 |
| **8** | **UI/UX 一致性（视觉层）** | — | **15%** | — |
| **9** | **UX/可用性（认知层）** | — | **15%** | **NEW** |
| **合计** | — | 100% | 100% | 0 |

### 2.3 第 8 维度 Checklist 项

每项 PASS / FAIL，**维度得分 = (PASS / 可适用项数) × 5.0**

| # | Checklist | 质量阈值 | N/A 条件 |
|---|---------|---------|----------|
| 8.1 | prototype ASCII 线框图已生成 | 1 份/页面 ≥ 6 状态 | 纯后端 |
| 8.2 | prototype §10 可机读验收清单已追加 | 必须 | 纯后端 |
| 8.3 | Visual Gate 48 PNG 全部生成 | 8 prototype × 6 状态 | 纯后端 |
| 8.4 | vision-audit 像素比对通过 | 容差 < 5% | 纯后端 |
| 8.5 | vision-audit 颜色比对通过 | 关键色 hex 匹配 | 纯后端 |
| 8.6 | vision-audit 布局比对通过 | 网格/分栏/留白 一致 | 纯后端 |
| 8.7 | vision-audit 状态机比对通过 | prototype 6 状态 = 实现 6 状态 | 纯后端 |
| 8.8 | User Check 用户人工确认 | 必须 | 纯后端 |

### 2.4 一票否决场景

- 8.3 缺 ≥ 1 PNG → **REJECT**（Visual Gate 形式主义 = FAIL）
- 8.4/8.5/8.6 任一 > 10% 偏差 → **REJECT**（UI 严重偏离 prototype）
- 8.8 用户明确反对 → **REJECT**（用户验收一票否决）
- 维度 8 总分 < 3.0 → **REJECT**（V3 案例：4.71 评分但 UI 不合格）

---

## 3. 第 9 维度定义（认知层 / Cognitive Layer）— V9 NEW

### 3.1 权重与门禁

| 项 | 值 |
|----|---|
| 维度名 | UX/可用性（Usability & Cognition）|
| 权重 | **15%**（从第 8 维度抽出 5% + 原 7 维度各抽 1% 重新分配）|
| 评分范围 | 0-5.0 |
| 一票否决 | **< 3.0 → REJECT**（与"UI/UX ≥ 3.0"、"安全 ≥ 4.0"并列硬门禁）|
| 适用 | 涉及 UI 的 change（model-list, model-detail, scanner, etc.）|
| 不适用 | 纯后端 / 数据层 change（标 N/A，需预声明）|

### 3.2 第 9 维度 5 子项（治本核心 — V9 升级关键）

每项 0-5 分，**任一子项 < 3.0 → 维度 9 < 3.0 → REJECT**。

| # | 子项 | 评分要点 | 评分 0-5 标尺 |
|---|------|---------|--------------|
| **9.1** | 任务完成度 | 用户核心 task 几秒内能完成？— 主任务测时 | 5: ≤ 5s / 4: ≤ 10s / 3: ≤ 20s / 2: ≤ 60s / 1: ≤ 120s / 0: > 120s 或无法完成 |
| **9.2** | 认知负担 | 按钮/字段是否暴露内部实现？— 必不含清单 | 5: 0 内部字段暴露 / 4: 1-2 处 / 3: 3-4 处 / 2: 5-6 处 / 1: 7-9 处 / 0: ≥ 10 处 |
| **9.3** | 信息层级 | 视觉权重是否引导用户？— 重要性排序 | 5: 核心 CTA 突出 + 次要操作弱化 / 4: 主次分明 / 3: 略有混淆 / 2: 大量平级 / 1: 反向引导 / 0: 无层级 |
| **9.4** | 反馈机制 | 用户操作后是否有视觉/文字反馈？— toast/progress/empty | 5: 100% 操作有反馈 / 4: 90%+ / 3: 80%+ / 2: 70%+ / 1: 60%+ / 0: < 60% |
| **9.5** | 错误恢复 | 错误态是否能恢复？— 重试/编辑/取消路径 | 5: 每错误态都有恢复路径 + 引导文案 / 4: 90%+ / 3: 80%+ / 2: 70%+ / 1: 60%+ / 0: < 60% 或全死路 |

**维度 9 得分 = 5 子项算术平均值**（不是 (PASS/总数)×5.0，因为子项是连续标尺不是二元）

### 3.3 9.2 必不含清单（与 [04-prototype-checklist-template.md §10.6](04-prototype-checklist-template.md) 联动）

| 元素 | 类型 | 必不含 | 原因 |
|------|------|:---:|------|
| 内部枚举值 | D-11 枚举（如 `model_type: "checkpoint/lora/vae/..."`）| ✅ | 不应让用户编辑 schema 字段 |
| 文件绝对路径 | path（如 `/Users/foo/.cache/huggingface/...`）| ✅ | 暴露文件系统结构给前端 |
| 数据库主键 | id (内部自增 ID) | ✅ | 应通过 DTO 过滤 |
| 时间戳原始 | `created_at_epoch: 1721234567` | ✅ | 应格式化为 `2026-07-17` |
| JSON 原始内容 | `raw_json: {...整个对象}` | ✅ | 应通过视图层渲染 |
| 错误堆栈 | `stack_trace: "at ModelService::find..."` | ✅ | 应友好化为"模型加载失败，请重试" |

### 3.4 一票否决场景（第 9 维度）

- 9.1 任一主任务 > 30s → **REJECT**（V3/V4 案例：用户找 LoRA 实际耗时 > 60s）
- 9.2 内部字段暴露 ≥ 3 处 → **REJECT**（治本核心：UI 暴露 schema 字段 = 必返工）
- 9.3 核心 CTA 与装饰元素视觉权重相同 → **REJECT**
- 9.4 操作反馈 < 80% → **REJECT**（用户操作无反馈 = 不可用）
- 9.5 错误态无恢复路径 → **REJECT**（V3/V4 案例：筛选报错用户无重试入口）
- 维度 9 总分 < 3.0 → **REJECT**

---

## 4. 9 维度评分总览（V9 公式）

```
总分 = Σ(维度得分 × 权重)

权重分配（V9）:
  维度 1-7 原始 7 维度 权重 70%
  维度 8 UI/UX 视觉层 权重 15%
  维度 9 UX/可用性 认知层 权重 15%
  合计 100%

门禁（V9 加严）:
  总分 ≥ 4.0
  单维度 ≥ 3.0 (8 维度硬 ≥ 3.0)
  维度 6 安全性 ≥ 4.0
  维度 8 UI/UX 一致性 ≥ 3.0
  维度 9 UX/可用性 ≥ 3.0 ← NEW（V9 关键）
  Visual Gate 48 PNG 100% 生成
  vision-audit 4 项 (像素/颜色/布局/状态) 全通过
  User Check 用户显式确认
  User Cognitive Audit 5 任务全部 < 10s + 0 内部字段暴露 + 100% 操作反馈 ← NEW（V9 关键）
```

### 4.1 V8 vs V9 公式对比

| 维度 | V8 权重 | V9 权重 | 差异 |
|------|:---:|:---:|------|
| 1-7 原始维度 | 100% | 70% | -30% |
| 8 UI/UX 视觉层 | — | 15% | +15% |
| 9 UX/可用性 认知层 | — | 15% | +15% |
| 合计 | 100% | 100% | 0 |

> **关键变化**: 原始 7 维度从 100% 降到 70%（每个 -5% 或持平），给视觉层 + 认知层各 15% 空间。
> V3 4.71 评分在 V9 公式下大概率 < 4.0（因为缺维度 8+9 = 30% 评估）。**这是治本的关键**。

---

## 5. 09-model-management V4/V5 评审应用

V3 评分 4.71 + V4 评分 4.78 两次 reviewer PASS 都被用户截图证伪 → **V3+V4 评分作废**。

V5 评审必须：
1. 跑完 48 PNG 视觉 diff（vision-audit）
2. 加第 8 维度（视觉层）评分
3. **加第 9 维度（认知层）评分** ← V9 NEW
4. 9 维度重新计算总分（V9 公式）
5. 跑 User Check（用户人工确认 UI 与 prototype 一致）
6. **跑 User Cognitive Audit**（5 任务测时 + 内部字段扫描 + 操作反馈率）← V9 NEW
7. 6 项归档门禁（tasks / V2 / src / DECISIONS / mock / 用户确认）

只有 V5 PASS 才进 Commit + Archive。

> **V5 触发条件**: 见 [06-spec-reset-protocol.md](06-spec-reset-protocol.md) — V3/V4 连续 2 次评审被用户证伪 → V5 强制走 L6 返工流程。

---

## 6. 引用

- fullstack4TraeV8 §0 铁律 3 DOC FIRST
- fullstack4TraeV8 §0 Phase 7 Review
- fullstack4TraeV8 §0 Phase 7.5 Visual Gate
- fullstack4TraeV8 §0 Phase 7.6 User Check
- bug-report-uiux-validation-gap-fullstack4traev8.md §结果 3
- [02-visual-gate-executable-protocol.md](02-visual-gate-executable-protocol.md) — Visual Gate 6 步
- [04-prototype-checklist-template.md](04-prototype-checklist-template.md) — §10.6 必不含字段
- [06-spec-reset-protocol.md](06-spec-reset-protocol.md) — Spec 重置协议（D18 治理铁律）
