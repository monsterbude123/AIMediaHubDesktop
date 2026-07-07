# 技能侧升级需求 — Fullstack4TraeV7 v7.1

> **来源**: 02-asset-management 验收失败复盘（2026-07-06 会话工作报告）
> **触发**: 验收覆盖不全 / 缺少模拟验证 / Checklist 形式主义
> **目标版本**: v7.1

---

## 问题 → 根因 → 修复映射

| # | 用户发现的问题 | 技能侧根因 | 涉及文件 |
|---|-------------|-----------|---------|
| 1 | 验收覆盖不全，单元测试通过 ≠ 业务流程通 | Reviewer 从不打开浏览器，Phase 7 只查代码不查 UI；Phase 8 与 Phase 7 分离后 E2E 从未执行 | `agents/reviewer.md`, `references/quantitative-acceptance.md` |
| 2 | 缺少模拟验证环节，Spec/Proposal/Design 预估与生产标准错位 | Spec → Plan → Code 链条无"最小业务闭环"验证节点，实现前不确认核心路径是否可达 | `SKILL.md` §权威流水线, `agents/planner.md`, `agents/reviewer.md` |
| 3 | Checklist 形式主义，通用模板对具体业务零信息量 | `agents/reviewer.md` Phase 5.5 五项检查全是项目级基础设施检查；`templates/acceptance-scorecard.md` 7 维度无业务相关 hook | `agents/reviewer.md`, `templates/acceptance-scorecard.md`, `references/quantitative-acceptance.md` |

---

## 需求 1：Reviewer 强制浏览器验证 + 业务闭环检查

### 1.1 修改 `agents/reviewer.md` — Phase 5.5 合规性回溯验证

**当前问题**：Phase 5.5 五项检查全是项目基础设施（`__tests__/` 非空、`tests/` 非空、硬编码端口、TODO/FIXME、空目录），对任何具体业务都没有信息量。

**修改方案**：

```
当前 Phase 5.5（删除）:
  5.5.1 __tests__/ 目录非空检查
  5.5.2 tests/ 集成测试目录检查
  5.5.3 硬编码端口/地址检查
  5.5.4 占位符检查
  5.5.5 空目录检查
  
替换为 Phase 5.5（新增）:

### 阶段 5.5: 业务闭环验证（替代 V9.3 合规性回溯）

> 核心原则：**业务闭环 = Spec Scenarios 的最小连通路径**。不是查文件数、不是查空目录。

#### 5.5.1 最小业务闭环定义

从 spec 的 BDD Scenarios 中提取：用户完成核心操作的最小步骤链。

示例（02-asset-management）:
```
闭环 = S1(添加挂载点) → S2(验证连接) → S5(触发扫描) → S8(画廊展示资产) → S10(点击预览)
```

Reviewer 必须逐一验证闭环中每个步骤在浏览器中可达。

#### 5.5.2 业务闭环 Checklist（替代通用模板）

每项从 spec BDD Scenario 派生，不是写死在 reviewer.md 中：

| # | 闭环步骤 | 对应 Spec | 验证方式 | 结果 |
|---|---------|----------|---------|:---:|
| 1 | 用户能添加挂载点 | C1 S1 | 浏览器操作 + 截图 | |
| 2 | 用户能触发扫描 | C2 S1 | 浏览器操作 + 截图 | |
| 3 | 画廊展示扫描结果 | C5 S1 | 浏览器操作 + 截图 | |
| 4 | 用户能预览资产 | C6 S1 | 浏览器操作 + 截图 | |
| 5 | 用户能搜索/筛选 | C8 S1 | 浏览器操作 + 截图 | |

#### 5.5.3 验证手段

- **MUST**: 对每一步截图并保存到 `docs/reports/screenshots/{change}/`
- **MUST**: 任一步骤用户操作不可达 → **整个闭环 FAIL**
- 闭环验证与 checklist 打分独立：闭环 FAIL ≠ checklist FAIL，但闭环 FAIL → 总分封顶 3.0（不可交付）
```

### 1.2 修改 `references/quantitative-acceptance.md` — 维度 7 替换

**当前问题**：维度 7 "影响面处理"权重仅 5%，且对具体业务无意义。

**修改方案**：

```
当前维度 7（删除）:
  影响面处理（权重 5%）
  7.1 直接影响面全部处理
  7.2 间接影响面已评估

替换为:

### 维度 7: 业务闭环完整度（权重 15%，权重从 Spec 对齐/契约一致/测试质量各减 5%）

| # | Checklist 项 | 质量阈值 | 判定 |
|---|-------------|---------|:---:|
| 7.1 | 最小业务闭环所有步骤可达 | 闭环步骤 100% 浏览器可操作 | PASS/FAIL |
| 7.2 | 闭环中无阻塞性 UI 缺失 | 0 个"功能未实现 UI"阻断 | PASS/FAIL |
| 7.3 | 空状态/错误状态有用户可操作入口 | 所有空态有 CTA，所有错误态有重试 | PASS/FAIL |
| 7.4 | 闭环步骤与 Spec Scenario 1:1 对应 | 每个闭环步骤引用 1 个 BDD 场景 | PASS/FAIL |

**维度得分 = (PASS数 / 4) × 5.0**
**一票否决**：闭环步骤 7.1 或 7.2 FAIL → 总分自动封顶 3.0（不可交付，无论其他维度多高）

权重调整:
  维度 1 Spec 对齐: 20% → 15% (-5%)
  维度 2 契约一致: 20% → 15% (-5%)
  维度 3 测试质量: 20% → 15% (-5%)
  维度 4 代码质量: 15% → 15% (不变)
  维度 5 文档一致性: 10% → 10% (不变)
  维度 6 安全性: 10% → 15% (+5%)  ← 同时提升安全权重
  维度 7 业务闭环:  5% → 15% (+10%)
```

---

## 需求 2：新增"最小业务闭环定义"环节

### 2.1 修改 `SKILL.md` — 权威流水线增加 Phase

**当前问题**：Spec → Plan → Code 链条缺少"确认核心路径可达"的验证节点。

**修改方案**：

在 Phase 5.5 (DOC SYNC #1) 之后、Phase 6 (Implement) 之前插入新阶段：

```
Phase 5.6: Closure-Define  ★ 新增，不可跳过
  planner agent（扩展职责）
  从 Spec BDD Scenarios 中提取最小业务闭环链
  输出: closure-checklist.md（闭环步骤清单 + 验收标准）
  └→ 闭环定义完成 → Phase 6

Phase 6: Implement  — implementer agent
  [现有流程不变，但增加前置]
  CLOSURE GATE: closure-checklist.md 存在 → 实现时优先完成闭环步骤
```

closure-checklist.md 格式：
```markdown
# 最小业务闭环 — 02-asset-management

## 闭环定义
用户完成一次完整的资产入库+浏览的最小步骤链：

S1: 打开应用 → 看到空状态 → 点击"添加资产目录"
S2: 填写挂载点信息 → 提交 → 挂载点出现在列表
S3: 点击"扫描" → 进度条推进 → 扫描完成
S4: 画廊刷新 → 资产卡片出现
S5: 点击资产 → Lightbox 全屏预览 → 元数据侧边栏正确展示
S6: 关闭 Lightbox → 回到画廊

## 不可降级的 P0 项（闭环阻断）
- [ ] 挂载点管理 UI（C1 前端）
- [ ] 空状态 CTA 按钮（C5 EmptyState）
- [ ] 扫描触发入口（C2 前端）
- [ ] 资产画廊渲染（C5 Gallery）

## 可降级的 P1 项（不阻断闭环）
- [ ] 搜索/筛选（C8）
- [ ] 批量操作（C10）
- [ ] 收藏（C9）
```

### 2.2 修改 `agents/implementer.md` — 前置 CLOSURE GATE

在 implementer 的现有 DOC SYNC GATE → CONTRACT GATE 之后，增加：

```
Phase 6.0: CLOSURE GATE（新增前置门禁）
  检查 closure-checklist.md 存在
  └→ 不存在 → 🛑 回流 planner 生成
  标记 P0 闭环步骤为最高优先实现
  └→ P0 步骤未全部实现 → 不可进入 Phase 7 Review
```

---

## 需求 3：Checklist 模板按业务生成

### 3.1 修改 `templates/acceptance-scorecard.md` — 增加业务维度 placeholder

在模板中增加业务闭环标准占位符，reviewer 执行时必须用实际 spec 填充：

```markdown
### 维度 7: 业务闭环完整度（权重 15%）

> ⚠️ 以下 checklist 项必须从 closure-checklist.md 生成，禁止使用此模板默认值。

| # | 闭环步骤 | 对应 Spec | 阈值 | 结果 | 截图 |
|---|---------|----------|------|:---:|------|
| 7.1 | {步骤1描述} | {spec引用} | 浏览器可操作 | | {path} |
| 7.2 | {步骤2描述} | {spec引用} | 浏览器可操作 | | {path} |
| ... | ... | ... | ... | ... | ... |

**验证手段**:
- 截图存放: docs/reports/screenshots/{change}/
- 每步截图数量 ≥ 1
- 任一 FAIL → 一票否决
```

### 3.2 修改 `references/quantitative-acceptance.md` — 增加反面范例

在 §九 反面范例中增加：

```markdown
| 反面（禁止） | 正确（必须） |
|--------------|-------------|
| checklist 查 `__tests__/` 非空 | checklist 查"用户能否添加挂载点" |
| 验收只看测试通过数 | 验收跑浏览器操作 + 截图 |
| 通用模板应用于任何业务 | 每个 change 生成自己的闭环 checklist |
| 闭环断了仍 APPROVED（如 StorageMount UI 缺失） | 闭环断了 → 总分封顶 3.0 → REJECT |
```

---

## 需求 4：闭环验证与 Phase 8 Accept 的桥接

### 4.1 修改 `agents/reviewer.md` Phase 10 — 转交 acceptance-discipline 时传递闭环结果

```
Phase 10 增加:
转交 acceptance-discipline 时附加:
  ├── 业务闭环验证结果（Phase 5.5 截图 + 每步结论）
  ├── 闭环 FAIL 列表
  └── 闭环截图目录: docs/reports/screenshots/{change}/
```

---

## 变更文件清单

| # | 文件 | 变更类型 | 变更内容 |
|---|------|---------|---------|
| 1 | `agents/reviewer.md` | 重写 Phase 5.5 | 替换 5 项通用检查为业务闭环验证 |
| 2 | `references/quantitative-acceptance.md` | 修改维度 7 | 替换"影响面处理"为"业务闭环完整度"+示例 |
| 3 | `SKILL.md` | 流水线新增 | 插入 Phase 5.6 Closure-Define |
| 4 | `SKILL.md` | 权重调整 | 7 维度权重重新分配 |
| 5 | `agents/planner.md` | 扩展职责 | 增加 closure-checklist.md 产出 |
| 6 | `agents/implementer.md` | 新增前置 | CLOSURE GATE |
| 7 | `templates/acceptance-scorecard.md` | 增加占位 | 维度 7 业务闭环 checklist |
| 8 | `templates/closure-checklist.md` | **新文件** | 闭环定义模板 |

---

## 优先级

| 优先级 | 需求 | 理由 |
|--------|------|------|
| P0 | 需求 1 (Reviewer 浏览器验证) | 直接修复"验收不看 UI"的致命缺陷 |
| P0 | 需求 2 (Closure-Define 环节) | 消除 spec 预估与实际生产标准错位 |
| P1 | 需求 3 (模板按业务生成) | 消除 checklist 形式主义 |
| P2 | 需求 4 (闭环结果桥接) | 跨技能包协调，可渐进实施 |

---

## 影响范围

- **破坏性变更**: 是。现有 change（如 02-asset-management）的 acceptance scorecard 需按新标准重新评定
- **向下兼容**: 否。Reviewer 不再接受通用 checklist，已有 APPROVED 的 change 需回溯验证
- **需要更新的现有工件**: `agents/reviewer.md`, `references/quantitative-acceptance.md`, `SKILL.md`, `templates/acceptance-scorecard.md`
- **新增文件**: `templates/closure-checklist.md`
