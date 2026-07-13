# 24-governance-batch-2 Proposal

**Why**: 22 V10.2 + 23 V1 commit 后（`6cd7613`），working tree 新增 21-queue-platform 推进 + 23 Accept 摘要，造成新一轮项目级文档膨胀。叠加 14 个项目级文档超 §十/§十一 硬上限，ARCHITECTURE.md 第 1 行 BOM 被某编辑器重新污染。**22 V10.2 finding F-V10.1-1 残留（4 modules 超 300）本轮全部清零**。

**What**: 修剪 14 个项目级超限文档 + 修 ARCHITECTURE.md 第 1 行 BOM + 重建索引。

| # | 文件 | 当前 | 目标 | 减幅 | 严重度 | 段策略 |
|:-:|------|:---:|:---:|:---:|:---:|------|
| 1 | `docs/ARCHITECTURE.md` | 480+BOM | 480 / **0 BOM** | 0 行 / 修 BOM | 🔴 CRITICAL | 仅修第 1 行 UTF-8 BOM；21 引用行保留 |
| 2 | `docs/specs/.state-card.md` | 103 | ≤100 | -3+ | 🔴 CRITICAL | 删 22 Accept 摘要（已沉淀到 .history.md）+ 23 Accept 摘要精简（指向 reports/）|
| 3 | `docs/plans/09-model-management-design.md` | 1558 | ≤350 | -1208 | 🔴 CRITICAL | 砍 §3~§6 实施细节（5 capability × 200+ 行重复）+ 砍 §7 依赖图（已沉淀到 09 contracts/domain-models）|
| 4 | `docs/standards/queue-integration.md` | 1160 | ≤500 | -660 | 🔴 CRITICAL | 砍 §4-§7 接入示例（已沉淀到 21 contracts/api-contracts.md）；保留 §1-§3 协议 + §8-§9 5 段必含 |
| 5 | `docs/test-plan/pitfalls.md` | 944 | ≤500 | -444 | 🔴 CRITICAL | 砍 §3-§5 陷阱详解（重复章节）；保留 §1-§2 总纲 + §6-§7 索引 |
| 6 | `docs/test-plan/README.md` | 779 | ≤500 | -279 | 🔴 CRITICAL | 砍 §3-§4 G3-G5 详解（沉淀到 quality-gating.md）；保留 §0-§2 G0-G2 总纲 + §5 索引 |
| 7 | `docs/standards/module-integration.md` | 585 | ≤350 | -235 | 🟡 HIGH | 砍 §6-§8 9 段接入规范详解（沉淀到 archive/done/10-app-shell/module-integration-standard.md）；保留 §1-§5 等级 + 注册 + Sidebar + RightPanel + LazyLoad |
| 8 | `docs/adr.md` | 544 | ≤350 | -194 | 🟡 HIGH | 砍每条 ADR 的"实施状态"段（已沉淀到 22 .history.md）；保留 27 个 ADR 编号 + 标题 + 决策 + 理由 |
| 9 | `docs/modules/00-plugin-system.md` | 366 | ≤300 | -66 | 🟡 HIGH | 砍 §7 实施历史（plugin 注册进度表 + 06/10 接入记录）；保留 §1-§6 协议 + 清单 + Manifest |
| 10 | `docs/modules/03-task-queue.md` | 357 | ≤300 | -57 | 🟡 HIGH | 砍 §X 测试覆盖数字 + §X 增量记录；保留 §1-§6 接口契约 + 状态机 + 数据模型 |
| 11 | `docs/modules/08-diagnostic.md` | 338 | ≤300 | -38 | 🟡 HIGH | 砍 §X 6 子模块实施记录；保留 §1-§5 协议 + 5 接口 + 数据模型 |
| 12 | `docs/modules/10-app-shell.md` | 717 | ≤300 | -417 | 🟡 HIGH | 砍 §X Workbench 7 分区 ASCII mockup（沉淀到 ARCHITECTURE.md §3.1）+ §X C1-C16 增量记录；保留 §1-§5 AppShell + Sidebar + Tab + Workbench + Zustand |
| 13 | `docs/modules/15-bottom-panel-problems.md` | 359 | ≤300 | -59 | 🟡 HIGH | 砍 §X 实施记录 + §X Review 评分；保留 §1-§4 协议 + 4 端点 + 数据模型 |
| 14 | `docs/modules/16-bottom-panel-queue.md` | 737 | ≤300 | -437 | 🟡 HIGH | 砍 §X 5 Tab 协调详解 + §X 增量批次 A/B/C 记录 + §X Review 评分；保留 §1-§4 协议 + 5 端点 + 数据模型 |

**Capabilities**（可验证）:
- C1: ARCHITECTURE.md ≤ 500 行 + 0 BOM（head 字节 `23 20 41` 无 `EF BB BF`）
- C2: state-card ≤ 100 行
- C3: plans/09-model-management-design.md ≤ 350 行
- C4: standards/queue-integration.md ≤ 500 行
- C5: test-plan/pitfalls.md ≤ 500 行
- C6: test-plan/README.md ≤ 500 行
- C7: standards/module-integration.md ≤ 350 行
- C8: adr.md ≤ 350 行
- C9: 6 modules（00/03/08/10/15/16）≤ 300 行
- C10: 14 文件 0 archive 引用（Grep `archive/done|archive/out` = 0 命中）
- C11: 14 文件 0 BOM（head 字节校验）
- C12: 14 文件跨文件引用全有效（`[modules/XX.md]` `[standards/XX.md]` `[INDEX.md]`）
- C13: 文档索引重建（python build-index.py --incremental）

**Non-Goals**:
- 21-queue-platform/contracts/ + 21-design.md + 21-tasks.md 不动（属 change 局部，超限属施工图纸允许范围）
- 09/15/16 已 Accept 的 contracts/ 与 spec.md 不动
- `archive/done/` + `archive/out/` 不动（已沉淀）
- `src/` 代码 / `schema.sql` / `AGENTS.md` / `prd.md` 不动
- `references/REASONIX/` + `references/prd/` + `reports/` 不动（参考/历史档案）
- 21-queue-platform 推进的核心内容（21 引用、22 治理、23 治理记录）保留
- 0 协议变更 / 0 业务影响 / 0 代码变更

**链**: ponytail 简化链（§11 治理决策树：14 文件 + 严重度 🔴🟡 → 跳过 spec/contract/plan 委派 → mini proposal ≤10 行；本版本 25 行属详细版因范围广）+ 委派 doc-updater（§1 铁律主上下文不直 Edit）+ **严防编码**（V10.1/V10.2 教训：强制 Python `open(path, 'w', encoding='utf-8')` no BOM + 禁止 PowerShell/Edit/Write 工具写 .md 文件）+ **保真协议**（§13 操作前事实编目 → 操作后逐项验证 → 缺失=回退）。

**与 22/23 关系**:
- 22 V10.2 = 治理 0（首次剪 ARCHITECTURE/scaffold/state-card + 13 处 cross-ref）
- 23 V1 = 治理 1（收尾 01/05 modules）
- **24 V1 = 治理 2（本轮 14 文件扩面）**
- 24 完成后 §十/§十一 硬上限 0 超限（除 change 局部 21 contracts/）
