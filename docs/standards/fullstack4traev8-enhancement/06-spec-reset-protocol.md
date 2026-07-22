# Spec 重置协议（D18 治理铁律）

> **生效**: 2026-07-17 起
> **依据**: fullstack4TraeV8 §3 Feedback Loop 缺失具体化 + V8 缺陷二次爆发（V3 4.71 + V4 4.78 两次评审被用户截图证伪）
> **优先级**: P0（治本核心 — 防止子代理形式主义评分）

---

## §1 背景与目的

### 1.1 V8 Feedback Loop 缺口

fullstack4TraeV8 §3 Feedback Loop 提到"任意阶段发现漂移 → 立即回流对应 Agent"，但**未定义**：
- 漂移到什么程度算"该重置"？
- 谁有权判定"评分作废"？
- 状态卡阶段字段如何重置？
- DECISIONS.md 如何记录？
- 如何防止子代理形式主义"自评自过"？

V3 4.71 → V4 4.78 两次评审子代理打 PASS 都被用户截图证伪，根因就是**子代理永远无"评分 PASS"权，但 V8 没明文规定**。

### 1.2 本协议目的

把"评分作废"和"spec 重置"流程化、SOP 化、可审计化：
- 明确**触发条件**（什么情况算"评分作废"）
- 明确**治理铁律**（谁有权判定 + 防形式主义）
- 明确**重置范围**（哪些工件作废 + 哪些保留）
- 明确**重置后必做 5 件事**（可机械验证）
- 与 V8 Feedback Loop 衔接（是 Feedback Loop 的具体化）

---

## §2 触发条件（D18）

### 2.1 必触发

| # | 触发 | 说明 |
|---|------|------|
| 1 | **V{N} 评分被用户/主上下文证伪（连续 2 次）** | V3 4.71 + V4 4.78 案例 |
| 2 | **子代理报告"评审 PASS"但 V{N+1} 实现暴露严重缺陷** | 子代理形式主义 |
| 3 | **用户截图与 reviewer 报告严重不符（≥ 3 处元素）** | 视觉/认知层全面偏离 |
| 4 | **contract/SPEC 与实际代码严重漂移（drift check 触发 ≥ 5 项）** | spec 写一套代码做一套 |

### 2.2 强建议触发

| # | 触发 | 说明 |
|---|------|------|
| 1 | **维度 8（UI/UX） 或 维度 9（UX） 任一 < 3.0** | 视觉/认知层不达标 |
| 2 | **User Cognitive Audit 任一任务 > 30s** | 用户体验严重不达标 |
| 3 | **必不含字段暴露 ≥ 1 处** | UI 暴露后端实现 |
| 4 | **核心 CTA 视觉权重 = 装饰元素** | 信息层级混乱 |

### 2.3 不触发（避免误重置）

| # | 场景 | 处理 |
|---|------|------|
| 1 | 用户对单元素不满（颜色/字号）| 走 L5 返工（视觉层）|
| 2 | 子代理报告与用户 1-2 处差异 | 主上下文协调 + 修订 |
| 3 | 单维度评分 3.0-3.5 | 走单维度返工,不重置整个 spec |

---

## §3 治理铁律（D18 — V9 NEW）

> **核心 — 治本最关键**: 子代理永远无"评分 PASS"权

### 3.1 D18.1 评分权归属

```
❌ 子代理（reviewer / implementer）可以给"评分"
✅ 但子代理评分不构成"评审 PASS" 
✅ "评审 PASS" 必须由主上下文 + 用户共同确认
✅ 子代理报告必含"用户/主上下文确认"字段
   → 字段缺失 = 报告自动作废（防形式主义）
```

### 3.2 D18.2 状态卡阶段字段权限

```
❌ 子代理不能改 .state-card.md 的"阶段"字段
✅ 子代理只能更新"工件进度" / "健康度" / "下一步" / "阻塞"
✅ "阶段" 字段每次 reviewer PASS 必须由主上下文手动改
   → 不允许子代理改 → 防"自评自过"
```

### 3.3 D18.3 评分作废权

```
✅ 任何形式的"评分证伪" → 评分作废
   - 用户截图证伪
   - 主上下文人工检查证伪
   - User Cognitive Audit 阈值不达
   - 必不含字段扫描发现 ≥ 1 处
✅ 证伪不需主上下文审批（主上下文自身可触发）
✅ 但 DECISIONS.md 必须加 D{N} 条目（可审计）
```

### 3.4 D18.4 Spec 重置权

```
✅ 谁做 spec 重置: 主上下文（不委派）
❌ 子代理不能 reset spec（防"自评自过"+"自重置"）
❌ 子代理不能改 state card "阶段" 字段
✅ 但子代理可以做"差距分析报告"（输入给主上下文）
```

### 3.5 D18.5 子代理报告必含字段

任何 reviewer 子代理报告必须含：

```yaml
reviewer_report:
  version: V{N+1}  # 评审版本
  target_change: {change-id}
  scoring_dimensions:
    - dim_1_spec: {score}
    - dim_2_contract: {score}
    - ...
    - dim_8_uiux: {score}
    - dim_9_usability: {score}
  total_score: {score}
  pass_gate: {true|false}
  
  # ↓↓↓ 以下字段缺失 = 报告自动作废（D18.1）↓↓↓
  user_confirmation:
    user_viewed: {true|false}  # 用户是否实际看 dev server
    user_screenshot_evidence: {path|None}  # 用户截图证据
    user_approval: {approved|rejected|pending}  # 用户审批
    user_notes: "{用户的具体反馈}"
  main_context_confirmation:
    main_context_reviewed: {true|false}
    main_context_approval: {approved|rejected|pending}
    main_context_notes: "{主上下文的确认意见}"
  
  # ↓↓↓ 必含字段↓↓↓
  修复_证伪项:  # 仅当本版本是 V{N+1} (V{N} 被证伪后)
    from_v{N}_failures:
      - "{V{N} 被证伪的具体点}"
    fix_evidence: "{本版本如何修复}"
    verification: "{如何证明已修复}"
```

> **Critical**: 字段缺失 → 报告作废 → 退回 reviewer 补全 → 不可计入评审。

---

## §4 重置范围（D18）

### 4.1 必作废的工件

| 工件 | 作废原因 |
|------|---------|
| Review 报告 V{N} | 评分证伪,作废 |
| 子代理声称的"评审 PASS" | 形式主义,作废 |
| reviewer 报告 V{N} | 同上 |
| 任何基于 V{N} PASS 的下游决策 | 链式作废 |

### 4.2 视情况保留的工件

| 工件 | 保留条件 |
|------|---------|
| Spec | 视 V{N+1} 差距分析结果,可能需重写（spec-writer 接手）|
| Contract | 视 spec 变更情况,可能需修订（contract-writer 接手）|
| Plan / Design / Tasks | 视 spec/contract 修订后更新 |
| Implementer 产出代码 | 部分可保留（已通过的 95 tests 保留）|

### 4.3 必更新的工件

| 工件 | 更新内容 |
|------|---------|
| **.state-card.md 阶段字段** | Review → Code-L{N+1} 返工 |
| **DECISIONS.md** | 加 D{N} "V{N-1} 评分作废" 条目 |
| **子代理报告** | 显式标注 "{v{N-1}-report-作废}" 状态 |
| **acceptance-scorecard.md** | 重置 V{N+1} 评分 |

---

## §5 重置后必做 5 件事（D18 — 可机械验证）

### 5.1 5 件事清单

| # | 必做 | 谁做 | 验证方式 |
|---|------|------|---------|
| 1 | 状态卡阶段字段更新 + DECISIONS 加 D{N} 条目 | 主上下文 | git diff .state-card.md + DECISIONS.md |
| 2 | implementer 拿到新任务（差距分析 + prototype §10.6 必不含 + 第 9 维度）| 主上下文 → 委派 implementer | implementer 报告含 "差距分析" 段 |
| 3 | V{N+1} 评审必须包含"修复证伪项"专项检查 | reviewer | reviewer 报告含 `修复_证伪项` 字段（D18.5）|
| 4 | V{N+1} 评审必须用第 9 维度（UX）替代原 7 维度 | reviewer | reviewer 报告含 `dim_9_usability` 评分 |
| 5 | User Check 必须用户在主上下文陪同下看实际 dev server | 主上下文 + 用户 | reviewer 报告 `user_confirmation.user_viewed = true` |

### 5.2 机械验证协议

主上下文执行以下机械验证（agent 委派纪律 §6 Step 0-5）：

```
Step 0 — 子代理报告 Completion Report 存在性
  ↓ 子代理报告含 D18.5 必含字段
  ↓ 缺字段 → 🛑 REJECT（防形式主义）
Step 1 — 文件存在性验证
  ↓ DECISIONS.md D{N} 条目存在
  ↓ .state-card.md 阶段字段已更新
Step 2 — 变更非空验证
  ↓ git diff --stat -- .state-card.md DECISIONS.md 非空
Step 3 — 完整性验证
  ↓ D18.5 必含字段全部存在
  ↓ 修复_证伪项 段非空
Step 4 — gitignore 误杀检查
  ↓ .state-card.md / DECISIONS.md 不被忽略
Step 5 — 路径规范检查
  ↓ DECISIONS.md 在 docs/decisions/ 或项目根
全部通过 → 🟢 进 V{N+1} 评审
```

---

## §6 防形式主义 3 道闸（D18）

### 6.1 道闸 1: 子代理报告必含"用户/主上下文确认"字段

- 见 §3.5 D18.5
- 字段缺失 = 报告自动作废
- 强制子代理不能"自评自过"

### 6.2 道闸 2: 子代理不能改 state card 阶段字段

- 见 §3.2 D18.2
- 子代理只能更新"工件进度" / "健康度" / "下一步" / "阻塞"
- 阶段字段必须由主上下文手动改

### 6.3 道闸 3: 状态卡"阶段"字段每次 reviewer PASS 必须由主上下文手动改

- 不允许子代理改（见 §3.2）
- 主上下文修改时必须附带：
  - reviewer 报告链接
  - 用户确认证据
  - DECISIONS 条目链接

---

## §7 V8 Feedback Loop 关系

### 7.1 V8 Feedback Loop 缺口

V8 §3 Feedback Loop 提到"任意阶段发现漂移 → 立即回流对应 Agent"，但**没说**：
- 漂移到什么程度算"该重置整个 spec"？
- 谁有权判定"该重置"？
- 重置的范围和 SOP 是什么？

### 7.2 本协议定位

本协议是 V8 Feedback Loop 的**具体化**：
- V8 Feedback Loop = 概念层（"发现漂移 → 回流"）
- 本协议 = SOP 层（"怎么判定 + 怎么重置 + 防形式主义"）
- 本协议不修改 V8 Feedback Loop,而是补充具体化

### 7.3 与 V8 现有协议关系

| V8 协议 | 本协议补充 |
|---------|------------|
| §3 Feedback Loop | 漂移判定 + 重置 SOP |
| §6 阶段切换机械验证 | 加 Step 0 子代理报告必含字段验证 |
| §2 委派协议 | 主上下文保留 spec 重置权,不委派 |
| §4 禁止行为清单 | 加"子代理不能 reset spec" / "子代理不能改阶段字段" |

---

## §8 09-model-management 应用（D18 实例化）

### 8.1 V3+V4 作废依据

- V3 4.71 被用户截图证伪（视觉/认知层全面偏离）
- V4 4.78 被用户截图证伪（仍偏离 + 缺第 9 维度）
- 连续 2 次 → 触发 §2.1 必触发条件 #1
- → V3 + V4 评分作废

### 8.2 V5 重置流程

按 §4 重置范围 + §5 必做 5 件事 跑：

```
主上下文:
  1. .state-card.md 阶段: Review → Code-L6 返工
  2. DECISIONS.md 加 D18 条目
  3. reviewer V4 报告标 "v4-report-作废"
  4. acceptance-scorecard.md 重置 V5 评分

主上下文委派:
  5. spec-writer: 重写 spec (V2) — 含 §13 必不含字段
  6. contract-writer: 加 ModelView DTO 契约
  7. implementer: L6 治本返工 (7 项 + 13 组件 + 5 缺失功能)
  8. reviewer: V5 评审 (9 维度 V9 公式 + 修复_证伪项 专项检查)

主上下文 + 用户:
  9. User Check (主上下文陪同用户看 dev server)
  10. V5 评审 PASS 后主上下文手动改 state card 阶段: Code-L6 → Commit
```

完整 09 实例化见 [05-implementation-09-rescue.md §4](05-implementation-09-rescue.md)。

---

## §9 引用

- fullstack4TraeV8 §3 Feedback Loop（本协议的具体化对象）
- fullstack4TraeV8 §6 阶段切换机械验证协议
- fullstack4TraeV8 §2 委派协议
- [01-dimension-8-uiux-consistency.md](01-dimension-8-uiux-consistency.md) — 第 9 维度（V5 评审必含）
- [02-visual-gate-executable-protocol.md](02-visual-gate-executable-protocol.md) — Visual Gate 6 步
- [04-prototype-checklist-template.md](04-prototype-checklist-template.md) — §10.6 必不含字段
- [05-implementation-09-rescue.md](05-implementation-09-rescue.md) — L6 返工方案（V3+V4 实例化）
- agent协调协议 §6 阶段切换机械验证
- agent-机械验证.md Step 0-5

---

## §10 模板：DECISIONS.md D{N} 条目

```markdown
## D{N}: {标题}（V{N-1} 评分作废 + Spec 重置）

- **日期**: {YYYY-MM-DD}
- **触发**: V{N-1} 评分 {X.XX} 被{用户/主上下文}证伪（连续 {N} 次）
- **依据**: [06-spec-reset-protocol.md §2 触发条件](06-spec-reset-protocol.md)
- **决策**:
  1. V{N-1} 评分作废
  2. 走 L{N+1} 治本返工（非 L{N} 治标）
  3. spec-writer 重写 spec（V2）
  4. contract-writer 修订契约
  5. implementer 跑 {N} 治本项
- **影响**: {change-id} commit 推迟 {time}
- **负责人**: 主上下文（不委派）
- **D18 引用**: §{section}
```

---

## §11 模板：reviewer V{N+1} 报告

```yaml
reviewer_report:
  version: V{N+1}
  target_change: {change-id}
  prior_v{N}_status: 作废（{reason}）
  
  scoring_dimensions:
    - dim_1_spec: {0-5}
    - dim_2_contract: {0-5}
    - dim_3_test: {0-5}
    - dim_4_code: {0-5}
    - dim_5_doc: {0-5}
    - dim_6_security: {0-5}  # 必 ≥ 4.0
    - dim_7_impact: {0-5}
    - dim_8_uiux: {0-5}  # 必 ≥ 3.0
    - dim_9_usability: {0-5}  # 必 ≥ 3.0
  
  total_score: {Σ(dim×weight)}
  pass_gate: {true|false}  # 总分 ≥ 4.0 + 维度 6 ≥ 4.0 + 维度 8 ≥ 3.0 + 维度 9 ≥ 3.0
  
  # ↓↓↓ D18.5 必含字段 — 缺一不可 ↓↓↓
  user_confirmation:
    user_viewed: {true|false}
    user_screenshot_evidence: {path|None}
    user_approval: {approved|rejected|pending}
    user_notes: "..."
  main_context_confirmation:
    main_context_reviewed: {true|false}
    main_context_approval: {approved|rejected|pending}
    main_context_notes: "..."
  
  # ↓↓↓ 修复证伪项专项 ↓↓↓
  修复_证伪项:
    from_v{N}_failures:
      - "V{N} 被证伪的具体点 1"
      - "V{N} 被证伪的具体点 2"
    fix_evidence:
      - "本版本如何修复 1"
      - "本版本如何修复 2"
    verification:
      - "如何证明已修复 1（截图/PNG/单测）"
      - "如何证明已修复 2"
  
  # ↓↓↓ 第 9 维度专项 ↓↓↓
  user_cognitive_audit:
    task_1_find_lora: {duration_s}/{pass}
    task_2_filter: {duration_s}/{pass}
    task_3_detail: {duration_s}/{pass}
    task_4_batch: {duration_s}/{pass}
    task_5_tag: {duration_s}/{pass}
    internal_field_exposure: 0
    operation_feedback_rate: "100%"
    error_recovery_rate: "100%"
```
