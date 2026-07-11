# doc-map-manager 查询能力覆盖缺口分析报告

> 日期: 2026-07-05 | 触发: 用户审查全栈流水线前发现 doc-map-manager 仅在 doc-updater 阶段被引用
> 结论: **QUERY 能力系统性缺失，5 个 Agent 存在文档盲区**

> **[归档脚注 · 2026-07-10]** 文中引用的 `docs/.docindex.json` / `docs/.docmap.json` 已于 2026-07-10 废弃，SQLite 索引统一在 `docs/.docmap/docmap.db`（`doc-map-manager` 技能产物）。本报告完整保留原文作为能力覆盖分析的历史快照。

---

## §1 技能能力全景

doc-map-manager 有两套独立能力：

| 能力类别 | 脚本 | 典型命令 | 耗时 | 用途 |
|---------|------|---------|------|------|
| **BUILD** | `build-index.py` | `--incremental` `--chroma` `--git-diff` | 3-30s | 构建/增量更新索引、检测 DOC SYNC 缺口 |
| **QUERY** | `query-index.py` | `--grab` `--lookup` `--fuzzy` `--semantic` `--file` | 0.2-3s | 搜索文档正文、定位章节、关键词匹配、语义搜索 |

**QUERY 优先级链**（来自 SKILL.md）：

```
P0: --grab "问题"      → 一步到位获取正文 + 交叉引用
P1: --lookup "关键词"   → 关键词精确定位
P2: --fuzzy "近似描述"  → 容错模糊搜索
P3: --semantic "自然语言" → 语义向量搜索
P4: --file xxx.md       → 浏览文件结构
P5: read_file 手动查找   → 仅当以上全不可用
```

BUILD 能力（`--git-diff`）甚至能自动发现 DOC SYNC 缺口：
```
⚠️  DOC SYNC 提醒：1 个 specs/changes/ 文件新增，
    但 docs/modules/ 无对应变更。可能需要执行 DOC SYNC 回流。
```

---

## §2 各 Agent 当前使用状态（逐项审计）

### 2.1 现状矩阵

| Agent | skills 中声明 doc-map-manager | 注入模板含 DOC-MAP-QUERY | 实际使用 QUERY | 实际使用 BUILD | 文档获取方式 |
|-------|:---:|:---:|:---:|:---:|------|
| spec-writer | ❌ | ❌ | ❌ | ❌ | 直接 read_file ARCHITECTURE.md + prd.md |
| contract-writer | ❌ | ❌ | ❌ | ❌ | 直接 read_file spec.md + schema.sql |
| planner | ❌ | 🚫 无模板 | ❌ | ❌ | 直接 read_file contracts/ + ARCHITECTURE.md |
| implementer | ❌ | ❌ | ❌ | ❌ | 直接 read_file design.md + tasks.md + 相关 modules/ |
| reviewer | ❌ | ❌ | ⚠️ 间接 | ⚠️ 间接 | 直接 read_file implementer 汇报 + grep 源码 |
| **doc-updater** | **✅** | ❌ (仅含 BUILD) | ❌ | **✅** | 直接 read_file 文档源文件 |

> 🚫 = 该 agent 在 delegation-injection-template.md 中没有对应的注入模板
> ⚠️ 间接 = reviewer 定义中提到 `build-index.py --git-diff`，但未通过 doc-map-manager 技能调用

### 2.2 各 Agent 逐项分析

#### spec-writer（需求阶段 — 影响最大）

```
当前文档获取:
  ✅ 读 ARCHITECTURE.md（单文件全量）
  ✅ 读 prd.md（只读）
  ❌ 不查 .docindex.json — 不知道 docs/ 下 44 个文件的章节分布
  ❌ 不查交叉引用 — 不知道哪个模块引用了哪个 ADR
  ❌ 不去重查询 — "30% 去重"要求知道已有 change 写了什么

缺失场景:
  - 新增能力时，无法查询 docs/modules/ 中是否已有类似描述
  - 写 BDD 场景时，无法定位 test-plan/pitfalls.md 中的已知陷阱
  - 输出 Out of Scope 时，无法交叉验证已有文档中是否覆盖
```

#### contract-writer（契约阶段）

```
当前文档获取:
  ✅ 读 spec.md（上游产出）
  ✅ 读 schema.sql（DB 权威源）
  ❌ 不查已有 domain-models — 不知道其他 change 是否已定义同名概念
  ❌ 不查 api-contracts — 不同 change 可能定义相互冲突的 API

缺失场景:
  - 定义 Asset domain model 时，不知道 module 01-asset-management.md 已描述过
  - 写 API endpoint 时，不知道 schema.sql 中已有对应的表结构在什么上下文
```

#### planner（规划阶段）

```
当前文档获取:
  ✅ 读 contracts/（上游产出）
  ✅ 读 ARCHITECTURE.md
  ❌ 不查 modules/ 各模块的实施状态
  ❌ 不查已有 design.md 的模式（导致方案对比缺乏参考）

缺失场景:
  - design.md 中"方案对比"时，无法引用 ARCHITECTURE.md 中已有设计模式
  - 文档影响清单时，手动枚举 modules/ 而非查询索引确认所有受影响的章节
```

#### implementer（编码阶段）

```
当前文档获取:
  ✅ 读 contracts/ + design.md + tasks.md + ARCHITECTURE.md
  ✅ 读相关 modules/
  ❌ 不查 test-plan/pitfalls.md — 不知道已知测试陷阱
  ❌ 不查 adr.md 相关决策 — 可能违反已有架构决策

缺失场景:
  - 写异步测试时，不知道 test-plan/pitfalls.md 中有"pytest + asyncio 超时规避"
  - 引入新依赖时，不知道 adr.md 中已有决策限制了该依赖
  - 选择技术方案时，不知道 ARCHITECTURE.md 中已规定的模式
```

#### reviewer（审查阶段）

```
当前文档获取:
  ✅ 读 implementer 汇报 + grep 源码
  ✅ 读 contracts/ + schema.sql
  ⚠️ 定义中有 DOC SYNC VERIFY → build-index.py --git-diff（但通过裸命令而非技能）
  ❌ 不查 .docindex.json — 无法交叉验证 implementer 声称的文档更新是否覆盖了所有引用

缺失场景:
  - 检查 DOC SYNC 时，手动跑 build-index.py 而非通过技能规范化调用
  - 验证 implementer 的文档影响清单时，无法用 query-index.py 反向查交叉引用
```

---

## §3 根因分析

### 规则链断裂图

```
doc-map-manager SKILL.md
  │
  ├── BUILD 能力 (build-index.py) 
  │     └── ✅ 被引用: doc-updater agent + reviewer DOC SYNC VERIFY + 注入模板 doc-updater
  │
  └── QUERY 能力 (query-index.py)  
        └── ❌ 无人引用 — 全链路断在 SKILL.md 的定义层
              │
              ├── spec-writer     → 不知有此能力
              ├── contract-writer → 不知有此能力
              ├── planner         → 不知有此能力
              ├── implementer     → 不知有此能力
              ├── reviewer        → 不知有此能力（只知道 BUILD）
              └── doc-updater     → 只用 BUILD，不用 QUERY
```

### 三个断裂点

| 断裂点 | 位置 | 说明 |
|--------|------|------|
| **Agent skills 声明** | `.codebuddy/agents/*.md` 的 `skills:` 字段 | 仅 doc-updater 声明了 doc-map-manager |
| **注入模板** | `delegation-injection-template.md` | 仅 doc-updater 模板提到 doc-map-manager（且只限 BUILD） |
| **Agent 内部流程** | 各 agent 的"编码前必读"段落 | 列出具体的 `.md` 文件名，而非"通过 doc-map-manager 查询" |

---

## §4 影响面评估

### 4.1 直接影响（当前流水线中的已知问题）

| 问题 | 影响阶段 | 严重度 |
|------|---------|:---:|
| spec-writer 不知道已有文档中哪些内容与本次变更相关 | Spec → 下游全链路 | 🔴 HIGH |
| contract-writer 不知道其他 change 是否已定义同名领域模型 | Contract → Plan → Code | 🔴 HIGH |
| planner 方案对比时无法引用已有架构决策作为论据 | Plan → Code | 🟡 MEDIUM |
| implementer 编码时未查询 test-plan/pitfalls 避坑 | Code | 🟡 MEDIUM |
| reviewer DOC SYNC VERIFY 通过裸命令而非技能调用 | Review → Commit | 🟡 MEDIUM |
| 所有 agent 文档获取都走 read_file 全量读取 → Token 浪费 | 全局 | 🟡 MEDIUM |

### 4.2 间接影响

1. **增量 vs 新建判定失准**：不知道文档覆盖范围 → 可能把已有功能当成新需求来写 spec
2. **交叉引用断裂**：新 spec/contract/design 不引用已有文档 → DOCSMAP.md 更新后断链
3. **DOC SYNC 缺口**：`--git-diff` 的自动缺口检测能力完全未利用 → P2-1/P2-2/P2-3 类问题复现风险
4. **Token 浪费**：每个 agent 都用 read_file 读整个 ARCHITECTURE.md（长文件），而 `--grab` 可以只取相关段落

---

## §5 修复方案

### 5.1 修改清单

| # | 文件 | 修改内容 | 优先级 |
|---|------|---------|:---:|
| 1 | `delegation-injection-template.md` | 为 spec-writer/contract-writer/planner/implementer/reviewer 各新增 DOC-MAP-QUERY 注入项 | 🔴 P0 |
| 2 | `.codebuddy/agents/spec-writer.md` | `skills:` 增加 `doc-map-manager`，在"V7 关键约束"中增加"文档查询优先"条 | 🔴 P0 |
| 3 | `.codebuddy/agents/contract-writer.md` | `skills:` 增加 `doc-map-manager`，在"项目上下文"中增加查询步骤 | 🔴 P0 |
| 4 | `.codebuddy/agents/planner.md` | `skills:` 增加 `doc-map-manager`，在"文档上下文"中增加查询步骤 | 🔴 P0 |
| 5 | `.codebuddy/agents/implementer.md` | `skills:` 增加 `doc-map-manager`，在"编码前必读"中增加查询步骤 | 🔴 P0 |
| 6 | `.codebuddy/agents/reviewer.md` | `skills:` 增加 `doc-map-manager`，DOC SYNC VERIFY 改为技能调用 | 🟡 P1 |
| 7 | `strict.md` | 新增铁律：文档产出前必须通过 doc-map-manager 查询已有文档 | 🟡 P1 |

### 5.2 各 Agent 注入模板增量（草案）

#### spec-writer 新增注入项

```
[MUST] 编写 spec 前，加载 doc-map-manager 技能并查询:
  ├── query-index.py --grab "{能力名/概念}" → 确认已有文档中是否存在相关描述
  ├── query-index.py --lookup "{关键词1} {关键词2}" → 发现分散在多个文件中的相关内容
  └── query-index.py --file ARCHITECTURE.md → 定位与本次变更相关的架构章节
[MUST] 若 --grab 返回已有内容 → 判定增量/扩展关系，在 proposal.md 中标注复用引用
[MUST] 若 --grab 无结果 + --lookup 无结果 → 标注为全新能力，在 spec.md Out of Scope 中记录
```

#### contract-writer 新增注入项

```
[MUST] 编写契约前，加载 doc-map-manager 技能并查询:
  ├── query-index.py --grab "{领域模型名}" → 确认无同名/冲突的 domain model
  ├── query-index.py --lookup "domain-models" → 发现所有已有的领域模型定义
  └── query-index.py --grab "{API 概念}" → 确认无冲突的 API endpoint 定义
[MUST] 发现已有同名 domain model → 引用复用，非重复定义
[MUST] 发现冲突 → 回流 spec-writer 而非自行裁决
```

#### planner 新增注入项

```
[MUST] 编写 design.md 前，加载 doc-map-manager 技能并查询:
  ├── query-index.py --grab "{架构模式}" → 引用已有设计模式作为方案对比论据
  ├── query-index.py --lookup "{技术选型关键词}" → 确认 ADR 决策不冲突
  └── query-index.py --file MODULES.md → 获取所有模块实施状态
```

#### implementer 新增注入项

```
[MUST] 编码前，加载 doc-map-manager 技能并查询:
  └── query-index.py --grab "测试陷阱" → 读取 test-plan/pitfalls.md 的已知问题
```

#### reviewer 新增注入项

```
[MUST] 审查时，加载 doc-map-manager 技能:
  ├── build-index.py --git-diff → 检测 DOC SYNC 缺口（替代裸命令）
  └── query-index.py --grab "{变更概念}" → 反向查交叉引用，验证 implementer 文档影响清单完整性
```

### 5.3 新增铁律（strict.md）

```markdown
## doc-map-manager QUERY 铁律

MUST: 任何 Agent 产出的文档（spec/contract/design）在写入前，必须通过 doc-map-manager query-index.py 查询已有文档
MUST: --grab 返回结果 → 必须在产出中标注引用关系（如"继承自 ARCHITECTURE.md §X.Y"）
MUST: --grab 无结果 → 标注"已确认无已有文档覆盖"
NEVER: 在未查询索引的情况下，基于单文件 read_file 就判定"不存在"
```

---

## §6 修复执行计划

| 步骤 | 内容 | 负责 |
|------|------|------|
| 1 | 修复 `delegation-injection-template.md` — 为 5 个 agent 新增 DOC-MAP-QUERY 注入项 | 用户确认后执行 |
| 2 | 修复 5 个 agent 定义 — `skills:` 增加 `doc-map-manager` + 内部流程增加查询步骤 | 同上 |
| 3 | 修复 `strict.md` — 新增 doc-map-manager QUERY 铁律 | 同上 |
| 4 | 验证 — 下一轮流水线中观察各 agent 是否实际调用了 query-index.py | 运行时验证 |

---

## §7 附录：doc-map-manager 查询能力速查

| 场景 | 命令 | 示例 |
|------|------|------|
| Agent 想知道"XX 机制怎么设计的" | `--grab` | `query-index.py --grab "插件事件通信"` |
| Agent 想知道"哪些文档提到了 gRPC" | `--lookup` | `query-index.py --lookup "gRPC"` |
| Agent 想浏览某个文件的章节结构 | `--file` | `query-index.py --file ARCHITECTURE.md` |
| Agent 想检查文档变更 | `--git-diff` | `build-index.py --git-diff` |
| Agent 不确定关键词 | `--semantic` | `query-index.py --semantic "多Agent之间怎么发消息"` |

> **铁律**：`--grab` 是最佳首选（0.3s，一步到位获取正文+交叉引用），禁止跳过索引直接用 grep/glob/read_file 瞎找。
