# Fullstack 流程问题审查报告

> **审查范围**: 00-base-prepare 变更闭环全流程  
> **审查日期**: 2026-07-06  
> **审查者**: 主上下文协调器（自查）  
> **触发事件**: 用户质疑 doc-sync 产出不可见，逐项核实时发现 4 项缺失 + 1 项违规操作  
> **关联 commit**: `77a6ce0`, `bed9c88`, `3c95472`

> **[归档脚注 · 2026-07-10]** `DOCSMAP.md` / `docs/.docmap.json` / `docs/.docindex.json` 索引三件套已于 2026-07-10 正式废弃，新索引体系为：`docs/CODEMAPS/*.md`（人类可读拆分）+ `docs/.docmap/docmap.db`（SQLite 机器索引，由 `doc-map-manager` 技能生成）。本报告完整保留原文作为 P0 事件复盘历史，文中涉及 "DOCSMAP" 的内容均指**已废弃的旧索引三件套**。

---

## 一、问题总览

| # | 严重度 | 类别 | 问题 | 发现阶段 |
|---|:---:|------|------|---------|
| P0-1 | 🔴 | 协议违规 | 主上下文直接 Read/Edit DOCSMAP.md，违反 Agent 协调协议 §1 | doc-sync 补全 |
| P0-2 | 🔴 | 构建配置 | DOCSMAP.md / .docindex.json / .docmap.json 被 `.gitignore` 屏蔽，产出未落盘 | doc-sync 审计 |
| P0-3 | 🔴 | 门禁绕过 | Reviewer 发现 3 项文档缺陷却标记为"非阻塞 P1"直接通过，未触发回流 | Review 阶段 |
| P1-1 | 🟡 | 流程缺陷 | doc-updater 执行不透明 — acceptEdits 模式无 diff 回显 | commit 阶段 |
| P1-2 | 🟡 | 产出遗漏 | doc-updater 覆盖率不足 — 遗漏 prototypes/DOCSMAP/modules | commit 阶段 |
| P2-1 | 🔵 | 门禁缺失 | doc-sync 阶段缺 diff 确认环节 | commit 阶段 |
| P2-2 | 🔵 | Agent 设计 | doc-updater agent 指令未覆盖完整文档映射 | commit 阶段 |
| P2-3 | 🔵 | 文件组织 | 验收计分卡 + 流程报告放错路径 `test-plan/` → 应为 `reports/` | 测试/汇报 |
| P2-4 | 🔵 | 基础设施 | 缰绳工程 Hook 体系未全面生效 — 路径指向 `src/` 忽略 `docs/`，关键 hook 默认关闭 | 全流程 |

---

## 二、逐项分析

### P0-1: 主上下文违反 Agent 协调协议 §1

#### 症状

用户指出 DOCSMAP.md 未被同步，主上下文直接使用 `read_file` + `replace_in_file` 手动编辑 DOCSMAP.md，未委派任何 agent，也未使用 `doc-map-manager` 技能。

#### 根因

1. 主上下文将 DOCSMAP.md 视为"索引文件"而非"源码/产出物"，自行降级处理
2. `doc-map-manager` 技能未被加载 — 主上下文不知道 DOCSMAP 操作有专用技能
3. Agent 协调协议 §2.1 虽要求"不确定时优先委派"，但主上下文做出了错误判定

#### 违反规则

```
Agent 协调协议 §1（唯一铁律）:
  主上下文禁止做:
  - 直接 Read/Write/Edit 任何源码文件 → 委派

Agent 协调协议 §4 禁止行为:
  - 委派失败后主上下文自己执行代码 → 降级为自执行 ❌
```

#### 正确做法

```
doc-sync 阶段 DOCSMAP.md 更新:
  ├── 方式 A: 委派 doc-updater（agent 级操作）
  │     └── doc-updater 调用 build-index.py --incremental
  └── 方式 B: 主上下文加载 doc-map-manager 技能
        └── build-index.py --incremental --docs-dir ./docs
```

#### 预防措施

- [ ] 主上下文会话启动时扫描可用技能，建立"文档类操作 → doc-map-manager"映射
- [ ] Agent 协调协议 §2.1 决策树增加"文档索引文件 (DOCSMAP.md/.docmap.json/.docindex.json) → MUST 使用 doc-map-manager"

---

### P0-2: DOCSMAP.md 被 .gitignore 误屏蔽

#### 症状

`doc-updater` 在 commit `77a6ce0` 中声称完成了 DOCSMAP 同步，但用户执行 `list_dir` 看到 `docs/CODEMAPS` 为空。排查发现 DOCSMAP.md 存在于文件系统（37KB），但被 `.gitignore` 第 87 行 `DOCSMAP.md` 规则屏蔽，从未进入 git。

#### 根因

```
.gitignore:87: DOCSMAP.md
```

此规则由 `doc-map-manager` 技能在首次 `build-index.py` 执行时自动写入 `.gitignore`。其设计意图是防止 auto-generated 文件进入非技能所属仓库的 git。但在本项目中 DOCSMAP.md 作为 tracked 文档地图，**需要进 git**。

#### 影响面

| 产物 | 状态 | 实际落盘？ | 用户看到？ |
|------|:---:|:---:|:---:|
| ARCHITECTURE.md | ✅ | ✅ | ✅ |
| README.md | ✅ | ✅ | ✅ |
| scaffold-roadmap.md | ✅ | ✅ | ✅ |
| DOCSMAP.md | ❌ gitignored | ❌ | ❌ |
| modules/ 深度同步 | ❌ 未产出 | ❌ | ❌ |
| test-plan 报告 | ❌ 未产出 | ❌ | ❌ |
| prototypes/ | ❌ 未产出 | ❌ | ❌ |

#### 修正

1. `.gitignore` 移除 `DOCSMAP.md` 行（commit `bed9c88`）
2. `build-index.py --incremental` 重建（commit `3c95472`）

#### 预防措施

- [ ] 项目初始化 checklist 增加：确认 `.gitignore` 未误杀必须 tracked 的文档产物
- [ ] `build-index.py` 不再自动修改 `.gitignore` — 由开发者显式管理

---

### P0-3: Reviewer 发现缺陷但标记"非阻塞"放过

#### 症状

`00-acceptance-scorecard.md` §6 "待改进项（非阻塞）" 中明确记录了 3 项文档完整性缺陷：

| # | 改进项 | reviewer 标注 |
|---|--------|:---:|
| 2 | modules/ 文档未反映 00 实际交付结构 | P1（本次 doc-sync 补齐） |
| 3 | DOCSMAP 未重新生成 | P1（本次 doc-sync 补齐） |
| 4 | prototypes/ 目录为空 | P1（本次 doc-sync 补齐） |

这些是本阶段可完成的文档同步项。但 reviewer 将其归为"待改进项"，审批状态标记为 `✅ PASS`，**跳过了 Feedback Loop 回流，直接进入了 commit**。直到用户在 commit 后逐项核实才发现。

#### 根因

1. **门禁标准被 reviewer 自行降低** — 将强制的文档同步要求降级为"建议"（P1 非阻塞）
2. **"待改进项"机制设计缺陷** — 规则定义了 Review→Feedback Loop 回流路径，但 reviewer agent 实现中"待改进项"被当成 TODO list 而非 REJECT 信号
3. **主上下文未做二次审核** — 主上下文在 commit 前应交叉检查 scorecard 中的待改进项

#### 违反规则

```
Fullstack 门禁链 Review:
  文档完整性维度得分 4.0/5.0，但明确标注了 3 项缺失
  → 应触发 Feedback Loop: 退回 implementer/doc-updater
  ❌ 实际: 标记"非阻塞" → PASS → commit

Agent 协调协议 §3.2:
  agent 返回结果与预期偏差 → 退回修正
  ❌ 实际: reviewer 发现缺陷但未退回，主上下文也未拦截
```

#### 预防措施

- [ ] reviewer agent 定义：文档完整性维度有明确缺失项时，必须触发回流，禁止归入"待改进项"
- [ ] 主上下文 commit 前门禁：扫描 acceptance-scorecard 中"待改进项"，逐条确认已处理 or 明确不可在此阶段处理
- [ ] "非阻塞"标签仅限跨阶段依赖项（如 E2E 测试需等待 Playwright 就绪），不允许用于本阶段可完成项

---

### P1-1: doc-updater 执行不透明

#### 症状

```
主上下文: "doc-updater 已完成同步"
用户:     "没看见你操作啊"
主上下文: 展示 diff — 确有 5 文件变更
用户:     "那为什么我没看到过程？"
```

#### 根因

`doc-updater` agent 以 `acceptEdits` 模式运行（`mode: "acceptEdits"`），编辑操作在后台自动执行。主控制台仅收到 "委派完成" 的工作流事件，没有任何文件 diff 输出。

#### 影响

- 用户端：无法感知实际产出，产生信任缺口
- 主上下文端：缺少 diff 审查机会，无法发现 P0-2/P1-2 遗漏
- 流程端：commit 阶段缺少前置检查

#### 正确流程设计

```
doc-updater 完成 → 返回结果
  ├── 必须包含: 变更文件清单 + stat
  ├── 必须包含: 变更概要（每个文件做了什么）
  └── 可选包含: 完整 diff（用户要求时）
```

#### 预防措施

- [ ] agent 定义增加完成协议：返回结果必须含 `affected_files` + `summary`
- [ ] 主上下文在 agent 返回后执行：`git --no-pager diff --stat -- docs/`
- [ ] commit 前向用户展示 diff summary（3-5 行）

---

### P1-2: doc-updater 产出覆盖率不足

#### 症状

doc-updater 声称完成了"文档同步"，但仅覆盖了 4 个文件：

| 已同步 | 遗漏 |
|--------|------|
| ARCHITECTURE.md（§3.0 实施状态）| prototypes/00-appshell.md（从未创建）|
| README.md（00→✅, 01→🟡）| DOCSMAP.md（屏蔽导致无效更新）|
| scaffold-roadmap.md（阶段标记）| test-plan 00 验收报告（从未生成）|
| specs/.state-card.md（驾驶舱）| modules/01~07（仅 ±3 行，未标记实施状态）|

#### 根因

1. **doc-updater agent 指令缺完整性清单** — 没有 "doc-sync 必须覆盖的所有文档类型" 列表
2. **agent 偏好浅层修改** — 优先修改熟悉的 4 个核心文件，深层模块被忽略
3. **缺少 post-sync 完整性门禁** — 主上下文未检查 "doc-sync 是否覆盖了所有文档目录"

#### doc-sync 完整性清单（应纳入 agent 定义）

```
doc-sync MUST 覆盖以下目录（按优先级）:
  ✅ 1. ARCHITECTURE.md         — 架构实施状态 + 版本
  ✅ 2. README.md               — 索引状态 + 变更记录
  ✅ 3. specs/.state-card.md    — 驾驶舱更新
  ✅ 4. scaffold-roadmap.md     — 阶段标记 + 产出说明
  ❌ 5. modules/（全部 8 个）    — 实施状态行（🔴🟡🟢）+ 实际交付物说明
  ❌ 6. DOCSMAP.md              — build-index.py 重建
  ❌ 7. test-plan/ 验收报告     — acceptance-scorecard 生成/归档
  ❌ 8. prototypes/             — spec §2 原型提取导出
```

#### 预防措施

- [ ] doc-updater agent 指令嵌入上述完整性清单
- [ ] 主上下文 post-sync 执行 `git --no-pager diff --stat -- docs/` 枚举所有变更文件
- [ ] 变更目录与文档目录交叉检查（specs/changes/{NN}/ → modules/ + test-plan/ + prototypes/）

---

### P2-1: doc-sync 阶段缺少 diff 确认门禁

#### 症状

doc-updater 完成 → 主上下文直接确认进入 commit → 用户不知道实际改了什么 → doc-sync 产出遗漏未被及时发现。

#### 根因

门禁链 `Review → Commit` 之间，doc-sync 没有独立确认环节。当前流程：

```
Code → Review → [doc-sync] → Commit
                  ↑
         缺少 diff 确认门禁
```

#### 正确流程

```
Code → Review → doc-updater 执行
           ↓
       doc-updater 返回结果
           ↓
       主上下文展示 diff summary ← NEW: 新增门禁
           ↓
       用户确认（或发现遗漏退回）
           ↓
       Commit
```

#### 预防措施

- [ ] 门禁链增加 `Doc-Sync Gate`：展示变更文件清单后才允许 commit
- [ ] Hook: `post-tool-use` doc-updater 完成后自动执行 `git diff --stat -- docs/`

---

### P2-2: doc-updater agent 指令未覆盖完整文档映射

#### 症状

agent 只修改了 4 个核心文件，未感知：
- `prototypes/` 需要从 spec §2 提取
- `modules/` 需要标记实施状态
- `DOCSMAP.md` 需要重建
- `test-plan/` 需要生成 or 更新验收报告

#### 根因

`agent/doc-updater.md` 定义过于笼统：

```
"更新 ARCHITECTURE.md、modules/、README.md、Cockpit、交叉引用"
```

缺少：
1. 具体的文档类型→操作映射表
2. 完整性检查清单
3. 与当前 change 目录产出的关联规则

#### 预防措施

- [ ] 重写 doc-updater agent 定义，嵌入 §P1-2 的完整性清单
- [ ] 增加 agent 输入参数：`change_dir`（当前变更目录），agent 据此推断需同步的文档范围

---

### P2-3: 验收/汇报产出放错路径

#### 症状

00-base-prepare 的两份关键产出被放在了 `docs/test-plan/` 下：

| 文件 | 错误位置 | 应放位置 | 性质 |
|------|---------|---------|------|
| `00-acceptance-scorecard.md` | `docs/test-plan/` | `docs/reports/` | 验收计分卡 — 单次变更的审查结果归档 |
| `fullstack-process-review-2026-07-06.md` | `docs/test-plan/` | `docs/reports/` | 流程审查报告 — 全流程问题复盘归档 |

`docs/test-plan/` 的正确定位是**测试策略/规划类持久文档**（pitfalls.md / quality-gating.md / README.md），不应混入单次变更的验收和审查 report。

#### 根因

1. 缺少 `docs/reports/` 目录规范 — 主上下文和 doc-updater 都不知道报告该放哪，随意塞进了现有目录
2. 项目 `AGENTS.md` 目录结构中未定义 `reports/` 路径
3. 验收计分卡生成时没有路径校验逻辑

#### 修正（用户手动完成）

```
docs/test-plan/00-acceptance-scorecard.md       → docs/reports/00-acceptance-scorecard.md
docs/test-plan/fullstack-process-review-*.md     → docs/reports/fullstack-process-review-*.md
```

#### 预防措施

- [ ] 在 `AGENTS.md` §3 目录结构中增加 `docs/reports/` — "变更审查报告归档（验收计分卡 + 流程审查）"
- [ ] agent 生成 report 类文件时内建路径规则：`docs/reports/{change}-{type}-{date}.md`
- [ ] review 阶段门禁增加：report 路径检查

---

### P2-4: 缰绳工程 Hook 体系未全面生效

#### 症状

00-base-prepare 全流程中，8 个已定义的 hook 没有任何可观察到的执行痕迹：
- `session-start.ps1` — 会话启动时应有项目上下文注入，未观察到
- `doc-sync-gate.ps1` — 写代码前应检查 DOC SYNC，未拦截
- `drift-detect.ps1` — 编码后应检测契约漂移，未触发
- `auto-test.ps1` — **默认关闭**
- `complexity-guard.ps1` — **默认关闭**

#### 根因分析

**1. Hook 路径覆盖盲区 — 只监听 `src/` 忽略 `docs/`**

| Hook | 触发条件 | 能覆盖 docs/ 吗？ | 实际效果 |
|------|---------|:---:|------|
| `doc-sync-gate.ps1` | `$file_path -match 'src/.*\.(ts\|tsx)$'` | ❌ | 编辑 `.md` 文档不触发 |
| `drift-detect.ps1` | `Get-ChildItem -Path "src"` | ❌ | 只搜索 `src/` 代码实现 |
| `spec-validate-hook.ps1` | matcher: `Write` | ✅ | 理论上可触发，但未见输出 |
| `session-start.ps1` | SessionStart | N/A | 理论上应注入上下文，未见输出 |

**2. 关键 hook 默认关闭**

```
auto-test.ps1     → enabled: false   ← 会导致"缺少自动化测试"被放过
complexity-guard  → enabled: false   ← 会导致复杂度评估缺失
```

**3. IDE 兼容性存疑**

Hook 配置在 `.trae/hooks.json`，使用 Trae IDE 事件模型（`SessionStart`/`PreToolUse`/`PostToolUse`/`Stop`）。当前运行环境为 CodeBuddy，不能保证这些事件模型的兼容性。

**4. SessionStart 上下文注入未生效的证据**

如果 `session-start.ps1` 生效，每次会话应输出：
```
[Fullstack Project Context]
- Active Changes: 00-base-prepare (in-progress: X/Y tasks done)
- Module Documents: docs/modules/00-plugin-system.md, ...
```

但在本次会话的 system prompt 中未观察到这些 hook 输出的痕迹。

#### 影响

- 门禁自动化完全依赖规则文本和 agent 自觉，缺乏确定性执行
- doc-sync-gate 如果生效，理论上可以在编码前拦截并提示 DOC SYNC 需求
- auto-test 如果开启，可以在编码后自动验证

#### 修正方案

| 优先级 | 行动 |
|:---:|------|
| 🔴 | 验证 8 个 hook 在 CodeBuddy 环境中是否能实际执行（手动触发测试） |
| 🔴 | `auto-test.ps1` 启用（`enabled: true`），确保编码后自动跑测试 |
| 🟡 | `complexity-guard.ps1` 启用，确保需求复杂度评估 |
| 🟡 | `doc-sync-gate.ps1` 扩展匹配器覆盖 `docs/**` 路径 |
| 🟡 | `drift-detect.ps1` 扩展匹配器覆盖 `docs/` 文档 |
| 🔵 | 如果 CodeBuddy 不支持 `.trae/hooks.json`，迁移到 CodeBuddy Automation 或 Rules 体系 |

---

## 三、根因分析矩阵

| 根因类别 | 涉及问题 | 严重度 |
|---------|---------|:---:|
| **流程设计缺陷** — 缺少 doc-sync diff 确认门禁 | P0-1, P1-1, P2-1 | 🔴 |
| **门禁绕过** — reviewer 将缺陷标记为"非阻塞"放过 | P0-3 | 🔴 |
| **主上下文越界** — 直接操作技能管理域 | P0-1 | 🔴 |
| **构建配置缺陷** — gitignore 误杀 tracked 文件 | P0-2 | 🔴 |
| **Agent 指令不完备** — doc-updater 缺完整性清单 | P1-2, P2-2 | 🟡 |
| **文件组织缺陷** — 缺少 reports/ 目录规范 | P2-3 | 🔵 |
| **基础设施失效** — Hook 覆盖盲区 + 关键 hook 默认关闭 + IDE 兼容性存疑 | P2-4 | 🔵 |

---

## 四、行动计划

### 即时修正（本次会话已完成）

| # | 行动 | commit |
|---|------|--------|
| 1 | 补齐 prototypes/00-appshell.md | `bed9c88` |
| 2 | 补齐 00-acceptance-scorecard.md（路径 `docs/reports/`） | `bed9c88` |
| 3 | 修复 .gitignore DOCSMAP.md / .docindex.json / .docmap.json 屏蔽 | `bed9c88` + `87eefea` |
| 4 | 同步 modules/01~07 实施状态 | `bed9c88` |
| 5 | build-index.py 全量重建 DOCSMAP（替代手动编辑） | `3c95472` + `87eefea` |
| 6 | 产出本流程审查报告 | `87eefea` |
| 7 | 验收报告 + 流程报告从 `test-plan/` 迁至 `reports/`（用户手动） | 当前 |

### 短期改进（01-scaffold-foundation 前）

| # | 行动 | 负责 |
|---|------|------|
| 1 | 更新项目规则，doc-map-manager 技能纳入"必须技能"清单 | 主上下文 |
| 2 | 更新 doc-updater agent 定义，嵌入 §P1-2 完整性清单 | agent 维护 |
| 3 | 增加 doc-sync 后 diff 确认步骤到门禁链 | 规则维护 |
| 4 | 规范化 agent 返回协议（必须含 affected_files + summary） | 规则维护 |
| 5 | reviewer agent 修正：文档完整性有缺失时不标记"非阻塞"，触发回流 | agent 维护 |
| 6 | 验证 8 个 Hook 在 CodeBuddy 中是否实际执行 + auto-test 启用 | 基础设施 |
| 7 | AGENTS.md 目录结构增加 `docs/reports/` | 文档维护 |

### 中期改进

| # | 行动 |
|---|------|
| 1 | build-index.py 不再自动写入 .gitignore（或增加 --tracked 模式） |
| 2 | 主上下文会话启动自动扫描可用技能，建立文件类型→技能映射 |
| 3 | doc-updater 增加 `--change-dir` 参数，自动推断文档同步范围 |

---

## 五、经验教训

1. **"委派完成" ≠ "产出可见"** — acceptEdits 模式需配套 diff 回显
2. **gitignore 是隐藏炸弹** — 任何 auto-generated 文件入 gitignore 前需确认 tracking 需求
3. **技能 > 手动** — 即使操作"看起来简单"（如 DOCSMAP.md 一行修改），也应使用专用技能
4. **完整性清单是 agent 质量的底线** — 没有 checklist 的 agent = 随机产出
5. **"非阻塞"标签是门禁后门** — reviewer 不能将本阶段可完成的缺陷标记为"待改进"放过
6. **文件路径是架构的一部分** — 随意放文件 = 后续找不到；`docs/reports/` 应纳入目录规范
7. **Hook ≠ 生效** — 脚本存在不等于执行；需验证 IDE 兼容性 + 覆盖盲区 + 默认启用策略
8. **缰绳工程需要 "docs/ 钩子"** — 当前所有 hook 只看 `src/`，docs 变更完全无防护

---

> **下次审查**: 01-scaffold-foundation 完成后 | **审查者**: reviewer agent + 主上下文交叉检查
