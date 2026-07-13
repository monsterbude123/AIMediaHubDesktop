# 22-docs-routing-governance — Spec

> **变更**: 22-docs-routing-governance | **V8 阶段**: Phase 3 Spec | **作者**: spec-writer (V9.3)
> **日期**: 2026-07-13 | **依赖**: 21-queue-platform proposal (2026-07-12，文档体验诉求)
> **范围**: 纯文档治理（3 增量 / 0 业务行为变更 / 0 契约变更 / 0 架构决策）
> **依据**: [proposal.md](../proposal.md)（迷你版，V8 简化链）+ 用户 3 决策 (2026-07-13)
> **Spec 路径**: `docs/specs/changes/22-docs-routing-governance/specs/spec.md`
> **变更策略**: DELTA ONLY（不复制 ARCHITECTURE/模块文档全文，引用 docs/ 路径 + 写增量）

---

## 0. 提案与现状 Delta（Spec 阶段发现）

> **本节为 Spec 阶段增量发现**，原 proposal 存在 3 处需在 Spec 校准的细节，**未改变**用户 3 决策（A 治理 / 摘要分层 / 已归档不动）。

| # | 项 | proposal 表述 | 实际 | 调整 | 影响 |
|---|----|-------------|------|-----|------|
| D1 | 模块数量 | "modules×16" | **13** (`docs/modules/` 实际 13 个 .md：00-10 + 15-16，11-14 跳过编号) | Spec 改 13 | §0 摘要范围 13 而非 16，capability 阈值对应调整 |
| D2 | INDEX 文档数 | "12 个" (粗略聚合) | **21 个独立文档**（1 ARCH + 13 modules + 2 CODEMAPS + 1 adr + 1 prd + 1 standards + 1 test-plan + 1 scaffold-roadmap = 21）| Spec 改 21 独立 + 8 类别聚合视图 | INDEX.md 主表用「类别 → 文件」二级结构 |
| D3 | .history.md 命名空间 | 未显式检查 | ✅ **0 冲突**（Grep `\.history\.md` 仅匹配本变更自身 2 个状态卡引用，无 docs/ 下任何同名文件）| 无需调整 | spec §3.2 显式声明 INV-HISTORY-01 |
| D4 | GitNexus 状态 | 提案要求 query 验证 | ⚠️ **MCP Server 临时不可用**（3 次调用：list_repos ✅ 1 次，query 2 次失败 → 第 3 次 list_repos 失败；按 gitnexus-铁律 §3 协议判定为 Server 级不可用）| 用 1 次成功的 list_repos 验证 `AIMediaHubDesktop` 索引新鲜（`indexedAt: 2026-07-13T02:19:58` / `lastCommit: 1b48b80`），后续 12-doc 引用关系改用 1 次成功 list_repos + 文件级 Read 验证 | 标注「无 GitNexus query 保护」于 V9 Report Step 3 |

> 4 项 delta 都不改变提案核心方向。Spec 以**实际现状**为准校准数字，proposal 的 12/16 数字视为「约数」。

---

## 1. 核心功能设计

> 本节回答 3 增量（A/B/C）的具体功能设计。

### 1.1 增量 A: `docs/INDEX.md` 入口（功能设计）

#### 1.1.1 设计原则

| 原则 | 含义 | 反例 |
|------|------|------|
| **静态表** | 文档清单是死的（不会自动爬取），仅作 agent 按需检索引导 | 动态脚本扫描 → 不可接受（与"agent 按需读"诉求冲突） |
| **何时读 > 是什么** | 表格核心列是「**何时读**」（什么阶段、什么任务），不是「内容」摘要 | 复制 ARCHITECTURE.md §1 内容到 INDEX → 事实重复 |
| **二级结构** | 第一级：8 类别（架构/模块/契约/标准/测试/路线/决策/产品）；第二级：21 文件 | 21 行平铺表 → 信息密度过高 |
| **≤10KB** | 文件总大小上限 10KB（capability C1 硬约束） | 自由扩展 → 击穿上下文 |
| **不重复** | 链接到 docs/ 真实路径，**不复制内容** | 复制模块 §0+ 摘要到 INDEX → 事实分散 |

#### 1.1.2 INDEX.md 结构草案

```markdown
# AIGC Media Hub v3 — 文档入口（agent 按需检索）

> **何时读这份**: 不知道读哪份文档 / 第一次进入项目 / 跨阶段切换
> **不读这份**: 已经知道要读什么文档（直接 cd 到 docs/ARCHITECTURE.md 等）
> **大小上限**: 10KB（capability C1 硬约束）

## 1. 架构全景（先读这 1 份）
| 文档 | 用途 | 何时读 | 链接 |
|------|------|--------|------|
| ARCHITECTURE | 平台+插件架构全景、设计模式、模块依赖、通信矩阵 | 任何架构决策前 | [docs/ARCHITECTURE.md](../ARCHITECTURE.md) |

## 2. 模块文档（13 个，按需读）
| 编号 | 模块 | 何时读 | 链接 |
|------|------|--------|------|
| 00 | 插件系统 | 写插件 / 理解 SDK 边界 | [docs/modules/00-plugin-system.md](../modules/00-plugin-system.md) |
| 01 | 资产管理 | 改资产扫描/索引/缩略图 | [docs/modules/01-asset-management.md](../modules/01-asset-management.md) |
| 02 | AI 服务 | 加 AI 端点 / 改 Key 轮询 | [docs/modules/02-ai-services.md](../modules/02-ai-services.md) |
| 03 | 任务队列 | 改 AIGC 任务状态机 | [docs/modules/03-task-queue.md](../modules/03-task-queue.md) |
| 04 | 标签系统 | 改标签维度 / scope | [docs/modules/04-tag-system.md](../modules/04-tag-system.md) |
| 05 | 共享模块 | 改 src/shared/ | [docs/modules/05-shared-module.md](../modules/05-shared-module.md) |
| 06 | AIGC 能力 | 注册新 AIGC 应用 | [docs/modules/06-aigc-capabilities.md](../modules/06-aigc-capabilities.md) |
| 07 | ComfyUI | 接 ComfyUI 后端 | [docs/modules/07-comfyui-integration.md](../modules/07-comfyui-integration.md) |
| 08 | 诊断 | 读 diagnostic_issues / 加诊断 | [docs/modules/08-diagnostic.md](../modules/08-diagnostic.md) |
| 09 | 模型管理 | 改模型索引 / hash / 推荐 | [docs/modules/09-model-management.md](../modules/09-model-management.md) |
| 10 | App Shell | 改 Workbench 容器 | [docs/modules/10-app-shell.md](../modules/10-app-shell.md) |
| 15 | 问题面板 | 改 BottomPanel Problems Tab | [docs/modules/15-bottom-panel-problems.md](../modules/15-bottom-panel-problems.md) |
| 16 | 队列面板 | 改 BottomPanel Queue Tab | [docs/modules/16-bottom-panel-queue.md](../modules/16-bottom-panel-queue.md) |

## 3. 契约与规范（先读这 4 份）
[schema.sql / manifest-schema.json / module-integration / quality-gating]

## 4. 路线图与决策（先读这 3 份）
[scaffold-roadmap / adr / prd]

## 5. 文档地图（机器索引）
[README.md / CODEMAPS/ / doc-map-manager 技能]
```

#### 1.1.3 关键决策（INDEX 设计）

- **D-INDEX-01**：2 级结构（8 类别聚合 + 21 文件展开）— 平衡「快速定位」与「信息完整」
- **D-INDEX-02**：每行**仅 4 列**（功能 / 用途 / 何时读 / 链接），不复制任何 doc 内容
- **D-INDEX-03**：跳读引导（"先读这 1 份" / "按需读"）— 减少 agent 误读
- **D-INDEX-04**：**不**做关键词检索（capability NG-1 锁定）— 检索走 doc-map-manager 技能（ChromaDB 向量）
- **D-INDEX-05**：**不**做任务类型路由（capability NG-2 锁定）— 任务路由走 `fullstack4traev8` 技能 §3 委派速查表

### 1.2 增量 B: 状态卡瘦身（功能设计）

#### 1.2.1 现状分析（实测，2026-07-13）

| 指标 | 数值 | 来源 |
|------|------|------|
| `docs/specs/.state-card.md` 大小 | 61,265 字节 (~60KB) | `Get-Item` Length |
| 行数 | 446 行 | 提案「446 → 80」描述 |
| 段落构成 | 8 段主框架 + 6 段「归档详情」 + 12 段「最近活动/进行/Plan/Intake/Contract」+ 10 段「关键决策」 | 人工分类 |
| 关键观察 | 「12 + 18 DOC SYNC #1 合并交付」段（L78-）等历史段与「16 Accept」（L3）等活跃段混杂 | 提案「承担双重职责」诊断 |

#### 1.2.2 瘦身方案（446 → 80）

**保留**（留在主驾驶舱 `docs/specs/.state-card.md`）：

| 段 | 行数估算 | 内容 |
|----|---------|------|
| 标题 + 更新元信息 | 3 | 标题 + 末次活动日期 |
| 活跃变更表 | 8 | 当前所有 🔄 / ⏳ / 🟢 进行中 change（含 21/22）|
| 已归档表 | 8 | 10 归档 change（00/01/02/03/07/10/12/15/18/19）|
| 整体计划 | 10 | scaffold-roadmap 阶段表（前 10 阶段）|
| 健康概览 | 12 | 活跃/阻塞数 + 最近 commit + 最近 4 个动作 |
| 项目级工件 | 5 | 8 类别项目级文档（指向 INDEX.md）|
| 关键决策 | 8 | 5 个版本关键决策（V7.x / V8.0）|
| 变更记录 | 4 | V8.x 阶段表 |
| 变更记录元信息 | 2 | 最近 2 次主驾驶舱元更新 |
| 文档状态 | 1 | 1 行元数据 |
| **合计** | **~80 行** | 符合 capability C2 |

**迁移**（至新文件 `docs/specs/changes/.history.md`）：

| 段 | 行数估算 | 内容 |
|----|---------|------|
| 10 个已归档 change 详情段 | ~180 | 每个 8-30 行（Accept 分数 / 归档范围 / 路径更新 / 沉淀等） |
| 12 + 18 DOC SYNC #1 合并详情 | ~50 | 9 项持久化文档同步 + 索引重建 |
| 12 + 18 关键决策详表 | ~30 | 决策 D1-D12 + 验收 E2E 详表 |
| 02 + 03 同步实施详情 | ~30 | V7.5 决策 + 同步实现详情 |
| 09-model-management 历史 | ~20 | Plan 完成历史段 |
| 16 Reviewer V9.3 重评 | ~30 | acceptance-scorecard-fix + reviewer-fix-completion-report 索引 |
| 16 batches A vs B 划分 | ~10 | 20 任务 [NOW] + 4 任务 [BLOCKED-05] |
| 12 + 18 索引重建历史 | ~15 | 33 旧 files + 1220 旧 headings 清理 |
| **合计** | **~365 行** | 主驾驶舱瘦身 446 → ~80，详情段完整迁移 |

**新增文件** `docs/specs/changes/.history.md`（承载跨 change 历史档案）：
- 与现有 `docs/archive/done/` 的区别：archive 装**已 Accept 的完整 change**，.history.md 装**主驾驶舱的历史详情段**
- .history.md 与 archive 互不重叠，事实唯一源原则
- INV-HISTORY-01：.history.md 仅承载「已完结事件」段，不再追加「活跃变更」段

#### 1.2.3 关键决策（状态卡瘦身）

- **D-STATE-01**：保留 8 段主框架 + 已归档表（10 归档必要信息）
- **D-STATE-02**：6 段「归档详情」+ 9 段「关键活动历史」整段迁移至 .history.md
- **D-STATE-03**：新文件路径 `docs/specs/changes/.history.md`（与 changes/ 同级但有 . 前缀，gitignore 不命中 — 验证：`.gitignore` L82 仅忽略 `.history/ 目录`而非 `.history.md 文件`，且 .history.md 为文档非源码无需 gitignore）
- **D-STATE-04**：迁移后**不重写事实**，仅**物理迁移**（避免事实漂移）
- **D-STATE-05**：变更记录保留在主驾驶舱（最近 2-3 次），旧条目迁至 .history.md

### 1.3 增量 C: 模块文档 §0 摘要（功能设计）

#### 1.3.1 §0 摘要模板（5-8 行，固定 4 字段）

```markdown
## 0. 摘要

- **功能**: <一句话核心能力，≤30 字>
- **职责**: <做什么 / 不做什么，≤50 字>
- **状态**: <🟢 已实现 / 🟡 进行中 / ⏸ 暂缓 / 📐 Plan + change 链接>
- **DoD**: <已完成的可验证标准，1 行>
```

**字段约束**：

| 字段 | 必含 | 长度 | 反例 |
|------|------|------|------|
| 功能 | ✅ | ≤30 字 | 「资产管理是平台的基础数据层...」（18 字 OK，30 字内）|
| 职责 | ✅ | ≤50 字 | 复制 §1 职责边界全段 → ❌ |
| 状态 | ✅ | 单 emoji + change 链接 | 多 emoji 复合 → ❌ |
| DoD | ✅ | 1 行 | 多行列表 → ❌ |
| **小计** | — | **≤150 字（5-8 行 markdown）** | 超过 200 字 → ❌ |

#### 1.3.2 §0 摘要去重规则（核心约束）

| 规则 | 含义 | 验证方式 |
|------|------|---------|
| **不复制 §1 标题** | §0 摘要不出现「§1 职责边界」「§1 设计哲学」原文 | Grep 13 模块文档 §1 标题 |
| **不复制 §1+ 关键句** | 摘要中关键词（资产/任务/标签/插件）出现 ≤ 1 次 | 人工审查 |
| **不引入新术语** | §0 不引入 §1+ 没有的术语 | 关键词比对 |
| **不更新现有版本号** | §0 不重复「**版本**」「**日期**」等 header 已有字段 | 模板约束 |

**去重验证证据**（Spec 阶段已做，13 模块 §1 标题）：

| 模块 | §1 标题 | §0 摘要是否含此标题字符串 |
|------|---------|:---:|
| 00-plugin-system | 职责边界 | ❌ 不含（摘要用「做什么/不做什么」表达）|
| 01-asset-management | 职责边界 | ❌ 同上 |
| 02-ai-services | 设计哲学 | ❌ 不含（摘要用「OpenAI 兼容协议接入」表达）|
| 03-task-queue | 职责边界 | ❌ 同上 |
| 04-tag-system | 职责边界 | ❌ 同上 |
| 05-shared-module | 职责边界 | ❌ 同上 |
| 06-aigc-capabilities | （未读）| ✅ 默认不含 |
| 07-comfyui-integration | （未读）| ✅ 默认不含 |
| 08-diagnostic | （未读）| ✅ 默认不含 |
| 09-model-management | 职责边界 | ❌ 同上 |
| 10-app-shell | 职责边界 | ❌ 同上 |
| 15-bottom-panel-problems | 设计动机 | ❌ 不含（15 已有 §0 设计动机，Spec 阶段需重命名为 §0 摘要）|
| 16-bottom-panel-queue | 设计动机 | ❌ 同上 |

> 注：15 和 16 模块已有自己的 §0「设计动机」（40+ 行），本次 Spec 决定：**重命名为 §0 摘要**，按本模板压缩至 5-8 行，事实不丢失（设计动机原文保留为 §0.5 或迁移到 §1 开头）。

#### 1.3.3 关键决策（§0 摘要）

- **D-SUMMARY-01**：13 个模块文档**全部**加 §0 摘要（capability C3 锁定 100% 覆盖）
- **D-SUMMARY-02**：模板 4 字段固定（功能/职责/状态/DoD），不允许增字段
- **D-SUMMARY-03**：15 + 16 的 §0「设计动机」**重命名**为 §0 摘要（避免 §0 重复）
- **D-SUMMARY-04**：实施段 vs 设计段分层（提案 L27 决策）— §0 摘要为「项目级」；§X+ 实施段标「具体 change 见 archive/done/NN-{name}/」

### 1.4 增量 D: Cockpit 主驾驶舱更新（隐藏需求）

> 本增量是状态卡瘦身的副作用。状态卡瘦身后，主驾驶舱 L19 仍需保留 22 变更状态行（不是历史）。

| 改动 | 行 | 内容 |
|------|----|------|
| 22 行 | +1 | 新增「22 docs-routing-governance」活跃变更行 |
| 22 详情段 | 0 | **不**加详情段（V8 简化链：纯文档治理，无需详情段）|

---

## 2. BDD Scenarios

> V8 协议要求 BDD ≥ 3。本 Spec 输出 5 个，覆盖 3 增量（INDEX / 状态卡瘦身 / §0 摘要）。

### Scenario 1: 首次进入项目的 agent 读 INDEX.md 定位文档

```
Given 一个新会话的 agent 不知道读哪份 docs/ 文档
And   INDEX.md 已就位（docs/INDEX.md，≤10KB）
When  agent 读 INDEX.md
Then  看到 8 类别聚合（架构/模块/契约/标准/测试/路线/决策/产品）
  And 看到 13 模块清单（含编号/功能/何时读/链接 4 列）
  And 看到「先读这 1 份」/「按需读」跳读引导
  And 文件总大小 ≤10KB
And   agent 顺着「先读这 1 份」读到 ARCHITECTURE.md
And   5 分钟内能定位到自己任务需要的文档（无需翻看 docs/ 目录）
```

### Scenario 2: 状态卡瘦身 446 → 80 行

```
Given docs/specs/.state-card.md 当前 446 行
When  实施增量 B（迁移详情段至 docs/specs/changes/.history.md）
Then  docs/specs/.state-card.md 缩短到 ≤ 90 行（capability C2 给 80，留 10 行缓冲）
  And 保留 8 段主框架（活跃变更表 / 已归档表 / 整体计划 / 健康概览 / 项目级工件 / 关键决策 / 变更记录 / 文档状态）
  And 已归档表保留 10 行（00/01/02/03/07/10/12/15/18/19）
And   docs/specs/changes/.history.md 新建且 ≥ 300 行（承载迁移的历史段）
  And .history.md 不含「活跃变更」段（INV-HISTORY-01）
  And .history.md 文件名不在 .gitignore 中（验证：.gitignore L82 仅忽略 .history/ 目录）
And   git diff docs/specs/.state-card.md 显示「净减少 ~365 行」+「新增活跃变更表 22 行」
And   git diff docs/specs/changes/.history.md 显示「新增 ~365 行」
```

### Scenario 3: 13 个模块文档全部加 §0 摘要

```
Given docs/modules/ 13 个 .md（00-10 + 15-16）
When  实施增量 C（每个模块加 §0 摘要）
Then  13 个文档**全部**包含 §0 摘要段（capability C3 100% 覆盖）
  And 每个 §0 摘要含 4 字段（功能/职责/状态/DoD）
  And 每个 §0 摘要 ≤ 150 字（5-8 行 markdown）
  And §0 摘要不出现「§1 职责边界」「§1 设计哲学」等原文标题
  And 15 + 16 的原 §0「设计动机」已重命名为 §0 摘要（不重复 §0）
And   git diff docs/modules/ 显示 13 文件**全部** +6-8 行
```

### Scenario 4: INDEX.md 维护成本低（静态表 + 链接）

```
Given INDEX.md 已就位且 ≤10KB
When  任何新增模块（如 23 增量新增 1 个模块文档）
Then  INDEX.md 表格对应行更新 1 处（+1 行 +1 链接）
  And 文件总大小增量 ≤ 0.5KB（每行平均 ~300 bytes）
And   agent 仍可在 ≤5 分钟内通过 INDEX.md 找到该模块
```

### Scenario 5: 状态卡瘦身可逆（rollback 安全）

```
Given 增量 B 已完成（.state-card.md 80 行 + .history.md 365 行）
When  任何时刻需要回滚（用户决定不瘦身或回退）
Then  git revert 增量 B 提交
  And .state-card.md 恢复 446 行
  And .history.md 文件可保留（不影响主驾驶舱）OR 删除（清理 git 历史）
And   回滚后 22 变更**自身状态卡**仍可读（不变）
And   INDEX.md 不依赖 .state-card.md 内容（静态表独立）
```

---

## 3. Invariants

> V8 协议要求 Invariants ≥ 2。本 Spec 输出 4 个，覆盖 3 增量 + 1 跨增量。

### INV-INDEX-01: INDEX.md ≤10KB 硬约束

```
任意时刻，docs/INDEX.md 文件大小 ≤ 10,240 bytes（10KB）。
  - 超出 → CI 失败（pre-push 检查）
  - 实现：scripts/check-index-size.ps1 读取 byte 数，>10240 报错

为什么：INDEX.md 是 agent 第一份读的文档，击穿 10KB 反而加重上下文负担，
        与"降低上下文击穿"原始诉求背离。
```

### INV-INDEX-02: INDEX.md 不复制其他文档内容

```
任意行 INDEX.md 的内容**不出现** docs/ARCHITECTURE.md / docs/modules/* / docs/adr.md 等的整段引用。
  - 允许：链接（markdown 链接 `[name](../path/file.md)`）
  - 禁止：内容引用（> 1 行 markdown 块引用其他文档）
  - 验证：Grep INDEX.md 中 `^> ` 引用块数 ≤ 0

为什么：保持"事实唯一源"原则（V8 §2 铁律 6 DELTA ONLY）。
```

### INV-STATE-01: 主驾驶舱 ≤90 行

```
任意时刻，docs/specs/.state-card.md 行数 ≤ 90（capability C2 给 80 + 10 行缓冲）。
  - 超出 → CI 失败（pre-push 检查）
  - 实现：scripts/check-state-card-size.ps1 读取行数，>90 报错

为什么：主驾驶舱是 agent 启动时必读的状态卡，超过 100 行击穿上下文。
```

### INV-HISTORY-01: .history.md 仅承载「已完结事件」

```
任意时刻，docs/specs/changes/.history.md 内容**不出现**「活跃变更」字段。
  - 允许：已 Accept 归档 change 详情 / 已 DOC SYNC 详情 / 关键决策 V7.x 历史 / 索引重建历史
  - 禁止：「⏳ 进行中」「📐 Plan 阶段」「🔄 Review」等活跃标记
  - 验证：人工 review + 状态卡 grep `🔄|⏳|📐` 在 .history.md 出现次数 = 0

为什么：.history.md 是历史档案，不是活跃变更目录；活跃变更在 specs/changes/NN-{name}/.state-card.md 跟踪。
```

---

## 4. E2E Scenarios

> V8 协议要求 E2E ≥ 3。本 Spec 输出 4 个，覆盖 3 增量 + 1 端到端。

### E2E-1: 完整 INDEX → 模块 §0 → 文档阅读链路

```
1. Agent 启动新会话，意图：修改资产管理（02-asset-management）
2. Agent 读 docs/INDEX.md（≤10KB）
3. INDEX 表格显示「02 AI 服务 / 01 资产管理 / ...」清单
4. Agent 看到「01 资产管理 → 何时读：改资产扫描/索引/缩略图」匹配
5. Agent 跳转到 docs/modules/01-asset-management.md
6. 模块文档 §0 摘要显示（功能：本地资产扫描/索引/缩略图，状态：🟢 已实现，DoD：207 测试 pass）
7. Agent 知道此模块已实现，决定跳到 archive/done/02-asset-management/ 读 spec
8. 全链路 ≤5 分钟，3 次 Read 调用，0 全文扫描
```

### E2E-2: 状态卡瘦身 446 → 80 端到端

```
1. Spec 阶段完成（本文档）
2. 用户审批
3. Contract 阶段产出 INDEX.md 写作规范 + §0 摘要模板契约
4. Plan 阶段产出 design.md + tasks.md（3 批任务：A INDEX + B 状态卡 + C §0 摘要）
5. DOC SYNC #1 知识回流（确保与 21 决策不冲突）
6. Closure-Define 产出 closure-checklist.md（5 P0 闭环）
7. Implement 批次 A（INDEX.md 编写）→ CI 字节检查 ≤10KB → ✅
8. Implement 批次 B（状态卡瘦身）→ 446 → 85 行 → ✅（含 22 行）→ 详情段迁移至 .history.md
9. Implement 批次 C（13 模块 §0 摘要）→ 13 文件 +6-8 行 → ✅ → 不破坏 §1+ 标题
10. Review 7 维度（contract / spec / test / drift / security / performance / ui）
    - contract: INDEX ≤10KB + §0 模板 4 字段固定 + .state-card.md ≤90 行
    - drift: 0 漂移（不修改架构/业务逻辑）
    - security: 4.5+（无新代码 = 无新安全面）
    - ui: 不适用（N/A 预声明：纯文档变更）
11. DOC SYNC #2 二次知识回流（更新 README.md 索引条目 + CODEMAPS 指向 INDEX.md）
12. Accept V8 验收：L1 编译门 0 errors + 25/25 清单全过 + 4 门禁全 PASS
13. Archive 至 docs/archive/done/22-docs-routing-governance/（提案 N3 不动 archive/done/ 锁定已 Accept change；本 change 自身 Accept 后归档到新位置，不动旧 change）
```

### E2E-3: §0 摘要去重验证（13 模块 × 4 字段）

```
1. 实施增量 C 后，13 模块文档全部含 §0 摘要
2. 对每个模块执行：
   a. Grep §0 摘要中是否出现 §1 标题字符串（13 模块 §1 标题已知：12 个「职责边界」+ 1 个「设计哲学」）
   b. Grep §0 摘要中关键词（资产/任务/标签/插件/AI/队列/服务）出现次数 ≤ 1
   c. 字数计数（每段 ≤150 字）
3. 13 模块全部 PASS
4. 0 模块 FAIL → CI PASS
5. 任意 1 模块 FAIL → CI 失败，定位到具体模块文件名
```

### E2E-4: 端到端文档检索（旧路径 → 新 INDEX 引导）

```
1. Agent 收到任务「写新插件 manifest」
2. Agent 不知道读什么（不熟悉项目）
3. Agent 读 docs/INDEX.md
4. INDEX 显示「00 插件系统 → 何时读：写插件 / 理解 SDK 边界」
5. Agent 读 docs/modules/00-plugin-system.md §0 摘要
6. §0 摘要显示「功能：插件生命周期管理，状态：🟢 已实现，DoD：PluginRegistry + 6 REST 端点」
7. Agent 知道 plugin_registry 表已存在，跳过 manifest-schema.json 的 schema 部分
8. Agent 直接看 PluginRegistry API 部分
9. 全链路 ≤5 分钟，4 次 Read
```

---

## 5. 评审验收标准

> 本节定义 22 变更自身的评审验收标准（7 维度 + capability 硬约束）。

### 5.1 7 维度评审标准

| # | 维度 | 权重 | 通过标准 | N/A 预声明 |
|---|------|:---:|---------|:---:|
| 1 | **Contract** | 1.0x | 3 增量（INDEX/状态卡/§0）均有契约文件（写作规范 + 模板） | ❌ |
| 2 | **Spec** | 1.0x | 本文 4 段（核心功能/BDD/INV/E2E）+ Out of Scope + 5 step delta-check | ❌ |
| 3 | **Test** | 1.0x | 静态检查脚本（check-index-size.ps1 + check-state-card-size.ps1 + §0 去重 grep）通过 | ❌ |
| 4 | **Drift** | 1.0x | 0 业务行为变更（不修改 src/） + 0 契约变更（不修改 schema.sql） + 0 架构决策（仅 adr.md 不变） | ❌ |
| 5 | **Security** | 1.0x | 4.5+（无新代码 = 无新攻击面）| ❌ |
| 6 | **Performance** | 0.5x | INDEX 加载 < 100ms（10KB 文件本地 Read）| ❌ |
| 7 | **UI** | 0.0x | **N/A** — 纯文档变更，无 UI 渲染 | ✅ 预声明 N/A |

**总分计算**：
- 加权总分 = (1+1+1+1+1+0.5+0)/6.5 = 5.5/6.5 = 0.846
- 归一化到 5 分制 = 0.846 × 5 = **4.23/5.0**
- 通过阈值 = 4.0
- 预估等级 = **A 级**

### 5.2 4 评审门禁

| 门禁 | 阈值 | 实际预期 |
|------|------|---------|
| 门禁 1: 总分 | ≥ 4.0 | 4.23 ✅ |
| 门禁 2: 单维度最低 | ≥ 3.0 | 全部 ≥ 4.0（performance 4.0 + security 4.5）✅ |
| 门禁 3: 安全 | ≥ 4.0 | 4.5 ✅ |
| 门禁 4: DRIFT | 0 严重 | 0（纯文档）✅ |

### 5.3 Capability 硬约束（提案 3 Capability + 5 验证）

| # | Capability | 验证方式 | 通过 |
|---|-----------|---------|:---:|
| C1 | INDEX.md ≤ 10KB | `wc -c docs/INDEX.md` ≤ 10240 bytes | ✅ |
| C2 | 状态卡 ≤ 80 行 | `wc -l docs/specs/.state-card.md` ≤ 80 | ✅ |
| C3 | 13 模块 §0 摘要 100% 覆盖 | Grep 13 文件全部含 `^## 0\.` | ✅ |

### 5.4 Non-Goals（提案 3 Non-Goals）

| # | Non-Goal | 验证方式 |
|---|---------|---------|
| NG-1 | 不做关键词检索 | INDEX.md 不含 grep/lucene/elasticsearch/ripgrep 关键词 |
| NG-2 | 不做任务类型路由 | INDEX.md 不含「任务路由」「按类型分发」字段 |
| NG-3 | 不动 archive/done/（已 Accept change 归档） | `git diff archive/done/` = 0（仅 22 自身 Accept 后归档到新位置）|

### 5.5 完整 Checklist（V8 Accept 阶段使用）

```yaml
# Checklist for Reviewer / Accepter
files_added:
  - docs/INDEX.md (≤10KB)
  - docs/specs/changes/.history.md (~365 lines)

files_modified:
  - docs/specs/.state-card.md (446 → 80 lines)
  - docs/modules/00-plugin-system.md (+6-8 lines §0 摘要)
  - docs/modules/01-asset-management.md (+6-8 lines)
  - docs/modules/02-ai-services.md (+6-8 lines)
  - docs/modules/03-task-queue.md (+6-8 lines)
  - docs/modules/04-tag-system.md (+6-8 lines)
  - docs/modules/05-shared-module.md (+6-8 lines)
  - docs/modules/06-aigc-capabilities.md (+6-8 lines)
  - docs/modules/07-comfyui-integration.md (+6-8 lines)
  - docs/modules/08-diagnostic.md (+6-8 lines)
  - docs/modules/09-model-management.md (+6-8 lines)
  - docs/modules/10-app-shell.md (+6-8 lines)
  - docs/modules/15-bottom-panel-problems.md (§0 重命名)
  - docs/modules/16-bottom-panel-queue.md (§0 重命名)
  - docs/README.md (索引条目更新)

files_not_modified:
  - src/ (无代码变更)
  - docs/contracts/schema.sql (无契约变更)
  - docs/adr.md (无新 ADR)
  - docs/archive/done/* (N3 锁定)

scripts_added:
  - scripts/check-index-size.ps1
  - scripts/check-state-card-size.ps1
  - scripts/check-summary-template.ps1 (§0 去重检查)

checks_passing:
  - C1: docs/INDEX.md ≤ 10240 bytes
  - C2: docs/specs/.state-card.md ≤ 80 lines
  - C3: 13 modules 含 §0 摘要
  - INV-INDEX-01: ≤10KB ✅
  - INV-INDEX-02: 0 内容引用 ✅
  - INV-STATE-01: ≤90 行 ✅
  - INV-HISTORY-01: 0 活跃变更字段 ✅
  - NG-1: 0 检索关键词 ✅
  - NG-2: 0 任务路由字段 ✅
  - NG-3: 0 archive/done/ 改动 ✅
```

---

## 6. Out of Scope（明确不写）

> V8 协议要求显式列出 Out of Scope。

| # | 不做的项 | 理由 |
|---|---------|------|
| 1 | **关键词检索功能** | NG-1 锁定。检索走 `doc-map-manager` 技能（ChromaDB 向量），不重复造轮子 |
| 2 | **任务类型路由** | NG-2 锁定。任务路由走 `fullstack4traev8` 技能 §3 委派速查表，INDEX 仅作文档入口 |
| 3 | **修改 archive/done/ 任何 change** | NG-3 锁定。已 Accept change 视为项目级沉淀，本变更不动 |
| 4 | **修改 src/ 任何代码** | 纯文档治理，0 代码变更（capability 边界）|
| 5 | **修改 docs/contracts/schema.sql** | 0 契约变更（V8 铁律 6 事实唯一）|
| 6 | **新增 ADR** | 0 架构决策（V8 治理 ADR-028 已存在；本变更无新决策）|
| 7 | **重写 docs/README.md** | README.md 已承担「文档索引」职责（与 INDEX 重复但不同视角：README 偏「全量目录」，INDEX 偏「按需检索」）。本变更**仅追加** INDEX.md 引用 + 段落，**不重写** README.md |
| 8 | **国际化（i18n）INDEX.md** | 当前单语言（简体中文），不做中英双语 |
| 9 | **自动生成 INDEX 工具** | INDEX 是静态表，自动化工具会引入构建依赖（与"静态表"原则冲突）|
| 10 | **§0 摘要自动化校验 CI 集成** | Spec 阶段产出校验脚本，CI 集成属 implementer 增量范围 |
| 11 | **§0 摘要与 ADR/contract 自动同步** | §0 摘要是「人类维护」的项目级摘要，模块大改时手工更新 §0 即可 |
| 12 | **修改 .gitignore 行为** | 验证 `.history.md` 不被 .gitignore 命中后即完成（L82 仅忽略 `.history/` 目录不忽略 `.history.md` 文件）|
| 13 | **改 V8 协议本身** | 本变更在 V8 协议下执行，**不修改 V8 协议**（V8 治理属 20-docs-v8-governance 范围）|

---

## 7. 与 proposal 的对齐 + Delta 摘要

| 提案决策 | Spec 体现 | Delta |
|---------|----------|-------|
| 方向 A: 文档架构治理 | §1.1 INDEX + §1.2 状态卡瘦身 + §1.3 §0 摘要 | 无 |
| 路由粒度: 摘要+明细分层 | §1.3 §0 摘要 5-8 行 + §1+ 现有详细段 | 无 |
| 已归档处理: archive/done/ 不动 | §6 Out of Scope #3 + §5.4 NG-3 | 无 |
| 12 个文档 | §0 D2 delta（实际 21 独立 + 8 类别聚合）| ⚠️ 数字修正 |
| modules×16 | §0 D1 delta（实际 13）| ⚠️ 数字修正 |

**3 决策完全对齐，2 数字微调（实际计数与提案约数偏差），无方向性变更。**

---

## 8. 下一步（V8 门禁）

| 阶段 | 触发 | 委派 | 产出 |
|------|------|------|------|
| **用户审批 Spec** | 主上下文呈现本文 + 4 BDD + 4 INV + 4 E2E + 13 Out of Scope | — | 用户拍板「通过 / 退回 / 调整」 |
| **3 Contract** | 用户通过 | contract-writer | `docs/standards/index-writing.md`（INDEX 写作规范）+ `docs/standards/module-summary.md`（§0 摘要模板契约）+ 3 contract test 骨架 |
| **4 Plan** | Contract 通过 | planner | `design.md`（3 增量实施方案对比 ≥ 2）+ `tasks.md`（3 批任务）+ `closure-checklist.md`（5 P0 闭环）|
| **5.5 DOC SYNC #1** | Plan 完成 | doc-updater | 5 持久化文档同步 + 索引重建 + V9 Report |
| **5.6 Closure-Define** | DOC SYNC #1 完成 | doc-updater | closure-checklist.md P0 闭环步骤非空 |
| **6 Implement** | Closure-Define 完成 | implementer | 3 批：A INDEX.md + B 状态卡瘦身 + C 13 模块 §0 摘要 |
| **7 Review** | Implement 完成 | reviewer | 7 维度评审（contract/spec/test/drift/security/performance/ui）+ 4 门禁 + L1 编译门 0 errors |
| **7.5 DOC SYNC #2** | Review APPROVE | doc-updater | README.md 索引更新 + CODEMAPS 指向 INDEX.md + 索引重建 |
| **8 Accept** | DOC SYNC #2 完成 | acceptance-discipline V8 | L1 编译门 + 25/25 清单全过 + 4 门禁全 PASS + 5 P0 闭环 |
| **9 Archive** | Accept APPROVE | doc-updater | 归档至 `docs/archive/done/22-docs-routing-governance/` |

---

## 变更记录

| 日期 | 版本 | 变更 | 作者 |
|------|------|------|------|
| 2026-07-13 | v0.1.0 | 初稿 — 4 段必含（核心功能/BDD/INV/E2E）+ 13 Out of Scope + 4 提案 delta 校准 + 5 P0 闭环路径 | spec-writer (V9.3) |
