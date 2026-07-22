# Visual Gate 可执行协议

> **依据**: fullstack4TraeV8 §0 Phase 7.5 Visual Gate + bug-report-uiux-validation-gap §结果 3 + V9 升级（V3/V4 两次评审被用户证伪）
> **生效**: 2026-07-17 起所有涉及 UI 的 change 必须应用

---

## 1. 问题

V8 原 Visual Gate："截图→vision-audit→与 prototype 比对" — 缺可执行步骤：
- 无 prototype → 可机读验收清单的转换协议
- 无像素比对阈值
- 无验收模板
- prototype 作者在每份 ASCII 文档中没有标注"必须验证的 N 个元素"
- **V9 新发现：缺"用户认知审计"（V8 只看视觉层，不看认知层）**

导致 09-model-management V2 跑 10 PNG（仅验证"组件渲染不报错"），V3 看到截图就给 4.71 高分，V4 同样 4.78 仍被用户截图证伪（评分机制根本问题：只评视觉不评认知）。

---

## 2. Visual Gate 硬门禁（6 步必跑）— V9 加严

### Step 1: prototype → 验收清单（设计阶段必做）

每份 prototype 末尾追加 §10 可机读验收清单，**至少含 6 类**：

| # | 类别 | 示例（model-list prototype） |
|---|------|---------------------------|
| 1 | 必含字段 | ⭐ 评分 / 缩略图 / 名称 / 类型 / 大小 / 存储 / 能力标签 |
| 2 | 必含颜色 | 卡片 `bg-slate-900` / 边框 `border-slate-800` / 类型 chip `bg-green-500/10` |
| 3 | 必含布局 | 顶部固定筛选栏 + 4-6 列网格 + 底部分页（≥1280px xl）|
| 4 | 必含状态 | idle / loading / loaded / empty / error / batch-selected |
| 5 | 必含交互 | 搜索防抖 300ms / 网格列表切换 / 批量操作 / 分页 |
| 6 | 必含响应式 | xl: 6 列 / lg: 4 列 / md: 3 列 / sm: 2 列 |
| **7** | **必不含字段（V9 NEW）** | 内部枚举 / 文件绝对路径 / 数据库主键 / 时间戳原始 / 错误堆栈 |

模板见 [04-prototype-checklist-template.md](04-prototype-checklist-template.md)。

### Step 2: Playwright 截图生成（实施后必跑）

```
触发: dev server 启动后
命令: pnpm exec playwright test screenshots/ --reporter=list
产出: 8 prototype × 6 状态 = 48 PNG (至少)
```

| Prototype | 状态数 | 截图数 |
|-----------|:---:|:---:|
| model-list | 6 (idle/loading/loaded/empty/error/batch-selected) | 6 |
| model-detail | 6 (basic/能力/质量/依赖/标签/JSON) | 6 |
| scanner-progress | 5 (idle/scanning/completed/error/cancelled) | 5 |
| tag-management | 6 (list/CRUD-form/empty/error/loading/drag-drop) | 6 |
| archive-dialog | 6 (idle/warning/archiving/completed/error/cancel) | 6 |
| dependency-graph | 6 (idle/loaded/empty/loading/error/selected) | 6 |
| recommendation-panel | 6 (idle/empty/loading/loaded/error/filter) | 6 |
| model-download-dialog | 6 (idle/downloading/completed/error/pause/cancel) | 6 |
| **合计** | — | **47** |

> 实际总数以 prototype §10 状态数 × prototype 数为准。

### Step 3: vision-audit 像素比对

**工具**: vision-audit 技能（Qwen3-VL 本地模型）
**触发**: 48 PNG 全部生成后

```
命令: vision-audit screenshots/ --compare prototype-acceptance-checklist.json --threshold 5%
产出: vision-audit-report.md
```

| 比对项 | 容差阈值 | FAIL 触发 |
|--------|---------|-----------|
| 像素 | < 5% 偏差 | > 5% → REJECT |
| 关键色 hex | 100% 匹配 | 任一不匹配 → REJECT |
| 布局坐标 | < 10% 偏差 | > 10% → REJECT |
| 状态机 | 100% 覆盖 | 缺状态 → REJECT |
| 必含字段 | 100% 渲染 | 缺字段 → REJECT |

### Step 4: vision-audit 报告 → 评审输入

vision-audit 报告必须含：
1. 48 PNG 清单（每张截图 + 对应 prototype 状态）
2. 4 项比对结果（像素/颜色/布局/状态）
3. 偏差详情（哪个 prototype 哪个状态哪个元素）
4. PASS / FAIL 结论

### Step 5: User Check 用户人工确认

V8 §0 Phase 7.6 User Check 真正含义：**用户人工看 UI 截图 + 实际 dev server UI** 确认与 prototype 一致。

```
触发: vision-audit PASS 后
操作: 主上下文展示 48 PNG + 实际 dev server URL 给用户
用户反馈: ✅ 一致 / ❌ 不一致（具体元素）
```

### Step 6: User Cognitive Audit（用户认知审计）— V9 NEW

> **核心 — 治本关键**: V3/V4 两次视觉层 PASS 都漏掉认知层问题（用户找 LoRA 60s+、筛选报错无重试、UI 暴露 schema 字段）。Step 6 把"用户实际体验"量化成可验证清单。

**触发**: Step 5 User Check PASS 后（不是替代，是补强）

**操作（5 步）**:

1. **列出 5 个核心任务**（每个 change 自定义，model-management 示例）：
   - 任务 1: "找一个 LoRA 模型"
   - 任务 2: "筛选特定类型的模型（如 checkpoint）"
   - 任务 3: "查看模型详情（含能力标签 + 依赖图）"
   - 任务 4: "批量选择并归档模型"
   - 任务 5: "添加新标签并应用到模型"

2. **计时每个任务完成时间**（用户实际操作，主上下文用秒表记录）：
   ```
   任务 N: 实际耗时 {X}s（从点开页面到完成核心动作）
   期望: < 10s
   ```

3. **检查每个任务路径上是否暴露内部字段**：
   - 内部枚举值（model_type: "checkpoint/lora/..."）
   - 文件绝对路径（/Users/foo/.cache/...）
   - 数据库主键（id: 12345）
   - 时间戳原始（created_at_epoch: 1721234567）
   - JSON 原始内容
   - 错误堆栈

4. **检查每个操作是否有反馈**：
   - 点击按钮 → toast / 进度条 / 状态变化
   - 搜索 → 加载动画 + 结果数
   - 筛选 → 筛选结果 + 清空按钮
   - 提交 → 成功/失败 toast
   - 错误 → 错误信息 + 重试入口

5. **输出 user-cognitive-audit 报告**（每任务 1 行 + 时长 + 偏差）：

```markdown
## User Cognitive Audit Report

| 任务 | 描述 | 期望时长 | 实际时长 | 偏差 | 内部字段 | 操作反馈 | 错误恢复 | 通过 |
|------|------|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| 1 | 找 LoRA 模型 | < 10s | 65s | 🔴 | 0 暴露 | ✅ 有 | ✅ 有 | ❌ |
| 2 | 筛选 checkpoint | < 10s | 8s | 🟢 | 0 暴露 | ✅ 有 | ✅ 有 | ✅ |
| ... |
```

**阈值（V9 硬门禁）**:
- 5 任务全部 < 10s 完成（任一 > 10s → 维度 9.1 扣分）
- 0 内部字段暴露（任一暴露 ≥ 1 处 → 维度 9.2 0 分 → 维度 9 < 3.0 → REJECT）
- 100% 操作有反馈（任一操作无反馈 → 维度 9.4 扣分）
- 错误态 100% 有恢复路径（任一死路 → 维度 9.5 0 分）

**不通过处理**:
- 阈值任一不满足 → **REVIEW REJECT → 回流 L6 implementer 返工**（见 [05-implementation-09-rescue.md §3 L6 章节](05-implementation-09-rescue.md)）
- 不再走 L5 返工（V3/V4 已证明 L5 治标不治本）→ **L6 治本返工**（含 7 项治本 + 13 组件再修 + 5 缺失功能）

---

## 3. Visual Gate 状态机（V9 含 Step 6）

```
设计阶段
  prototype.md
    ↓
  prototype §10 验收清单（含 10.6 必不含字段）
    ↓
实施阶段
  实施代码
    ↓
  dev server 启动
    ↓
Visual Gate Step 1: Playwright 48 PNG
  ↓ 全部生成
Visual Gate Step 2: vision-audit 4 项比对
  ↓ 全部 PASS
Visual Gate Step 3: vision-audit 报告
  ↓ 报告完整
Visual Gate Step 4: User Check (用户人工确认 UI)
  ↓ 用户 ✅
Visual Gate Step 5: User Cognitive Audit (用户认知审计) ← V9 NEW
  ↓ 5 任务 < 10s + 0 内部字段 + 100% 反馈
Review V5 (加 9 维度 — V9 公式)
  ↓ PASS (≥ 4.0 + 维度 8 ≥ 3.0 + 维度 9 ≥ 3.0)
Commit + Archive
```

---

## 4. FAIL 返工路径

任一 Visual Gate Step FAIL → 走 **L6 返工**（V9 升级 — 见 [05-implementation-09-rescue.md](05-implementation-09-rescue.md)）：

- Step 1 FAIL → implementer 重做（按 prototype §10.1-10.6 全清单）
- Step 2 FAIL → 修具体元素（颜色/布局/字段）
- Step 3 FAIL → 重新生成 PNG
- Step 4 (User Check) FAIL → L6 返工 implementer
- **Step 5 (User Cognitive Audit) FAIL → L6 返工 implementer** ← V9 NEW（不再走 L5）

---

## 5. 09-model-management 应用

- V1 跑了 3 PNG（仅 scanner 状态）
- V2 跑了 10 PNG（3 spec × 状态）— **形式主义**
- V3 跑了 Visual Gate 但用户截图证伪 → 缺第 9 维度
- V4 跑了 Visual Gate + User Check 但用户截图证伪 → 缺 Step 5
- **V5 必跑**: 8 prototype × 6 状态 = 47 PNG + vision-audit 4 项比对 + User Check + **User Cognitive Audit 5 任务测时** + **9 维度评分**

---

## 6. 引用

- fullstack4TraeV8 §0 Phase 7.5 Visual Gate
- vision-audit 技能（Qwen3-VL）
- bug-report-uiux-validation-gap-fullstack4traev8.md §结果 3
- [01-dimension-8-uiux-consistency.md](01-dimension-8-uiux-consistency.md) — 第 8 + 9 维度
- [04-prototype-checklist-template.md](04-prototype-checklist-template.md) — §10.6 必不含字段
- [05-implementation-09-rescue.md](05-implementation-09-rescue.md) — L6 返工方案
- [06-spec-reset-protocol.md](06-spec-reset-protocol.md) — Spec 重置协议（D18 治理铁律）
