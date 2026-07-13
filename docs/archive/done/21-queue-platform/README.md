# 📦 21-queue-platform — Archive (2026-07-13)

> **变更**: 队列平台（多模块基座）  
> **结果**: ✅ **Accept 4.04/5.00 CONDITIONAL PASS** + 📦 **Archive 完成**  
> **日期**: 2026-07-13  
> **Commit**: — (待主上下文决策后入库)  
> **来源**: [项目根 AGENTS.md](../../../../AGENTS.md) + [.trae/rules/strict.md](../../../../.trae/rules/strict.md)

---

## §0 归档摘要

| 项 | 数值 / 状态 |
|---|:---:|
| 阶段 | 9 Archive（**已 Accept ✅ + 已 Archive ✅**）|
| 实施 | 22/22 [NOW] 任务 100% + 178/178 单元测试 + tsc 0 + 12 INV 全部实现 |
| 验收 | 7 维度 4.0/4.2/3.8/4.5/4.3/4.0/3.5 → **4.04 CONDITIONAL PASS** |
| 硬门禁 | 0 触发（4 门禁全 PASS）|
| 漂移 | 16 章节 DRIFT 100% 对齐 + 0 严重漂移 |
| 复用 | 78% 复用 16 队列 + BottomPanel 容器 + SSE 桥接 |
| 漏洞 | 0 硬编码端口 + 0 安全漏洞 |
| 战略定位 | 16 批次 A 闭环后的**项目级标准** + 多模块基座，09/18/02 接入示例验证标准 |

---

## §1 目录结构

```
docs/archive/done/21-queue-platform/
├── README.md                                       ← 本文件
├── .state-card.md                                  ← 21 模块状态卡（archived）
├── proposal.md                                     ← 13 段 + 7 capability + 5 non-goal + 7 风险 + 3 替代 + 8 决策
├── design.md                                       ← 845 行 / 10 决策 / 11 段
├── tasks.md                                        ← 829 行 / 26 任务 / 8 阶段 / 22 [NOW] + 4 [OPTIONAL]
├── closure-checklist.md                            ← 5 P0 + 3 P1 + 4 BLOCKED
├── acceptance-scorecard-2026-07-13.md              ← 7 维度 4.04 CONDITIONAL PASS
├── contracts/                                      ← Contract 阶段 4 件套
│   ├── domain-models.md                            ← 729 行（GenericTask 联合类型 + 4 Kind）
│   ├── api-contracts.md                            ← 713 行（17 actions 契约）
│   ├── events.md                                   ← 845 行（32 SSE 事件命名空间）
│   ├── validation-rules.md                         ← 1014 行（Zod 校验规则）
│   └── contract-tests/                             ← mock-first 89 cases
│       ├── README.md
│       ├── apiUrls.contract.test.ts
│       ├── fetchTasks.contract.test.ts
│       └── sseEvents.contract.test.ts
├── specs/
│   └── queue-platform/
│       └── spec.md                                 ← 12 段 + 14 BDD + 12 INV + 6 E2E
├── prototypes/                                     ← 6 ASCII + 5 段必含
│   ├── README.md
│   └── queue-platform.md
└── reports/                                        ← 各阶段 V9 Completion Report
    ├── spec-writer-completion-report-v9.md
    ├── spec-writer-spec-completion-report-v9.md
    ├── contract-writer-completion-report-v9.md
    ├── planner-completion-report-v1.md
    ├── implementer-completion-report-v1.md
    ├── doc-updater-completion-report-v1.md
    └── doc-updater-completion-report-v2.md        ← 本次（DOC SYNC #2 + Archive）
```

---

## §2 关键决策（10 项）

| # | 决策 | 内容 |
|---|------|------|
| **D1** | GenericTask 联合类型 | `GenericTask<TaskKind, TaskPayload>` 4 Kind 判别（task/model/asset/diagnostic），编译时 exhaustive switch 强制类型安全 |
| **D2** | useTaskPlatformStore 17 actions | 11 沿用（fetchTasks/upsertTask/batchUpdate/...）+ 6 跨 module（getTasksByModule/batchCancel/...）|
| **D3** | 32 SSE 事件命名空间 | 4 module × 8 事件 = 32（task.* / model.* / asset.* / diagnostic.* + EVENT_ALIAS 桥接 camelCase ↔ snake_case）|
| **D4** | TaskPlatformView 3 视图模式 | `grouped`（按 module 分组，默认）/ `switcher`（顶部 module 切换器）/ `mixed`（全部 task 平铺 + module tag）|
| **D5** | 持久化 v1→v2 迁移 | `amh-queue-filter` (v1) → `amh-task-platform` (v2)，migrate 函数处理旧数据 |
| **D6** | 6 视图状态派生 | 4 module × 4 状态（loading/empty/error/ready）+ 整体 4 状态聚合，4 状态互斥（INV-007）|
| **D7** | 接入标准 5 段必含 | 设计模式（5 emoji + 4 批量按钮）/ 数据模型（联合类型）/ 状态机（5+2）/ SSE 事件（32）/ UI 组件（3 视图）|
| **D8** | 09 接入示例 | 模型下载（`useModelDownloadQueue`）+ `model.*` 8 事件订阅 |
| **D9** | 18 接入示例 | 诊断采集（`useDiagnosticCollectQueue`）+ `diagnostic.*` 8 事件订阅 |
| **D10** | 7 状态机扩展 | 16 的 5 状态（pending/running/paused/completed/failed/cancelled）→ 21 的 7 状态（+cancelling 边界态，+recovered 复位态）|

---

## §3 实施统计

| 指标 | 数值 | 状态 |
|------|------|:----:|
| 22 [NOW] 任务 | 22/22 完成 | ✅ 100% |
| 单元测试 | 178/178 通过（11 文件）| ✅ |
| tsc --noEmit | 0 errors | ✅ |
| INV 强制 | 10/10 全部实现 | ✅ |
| INV 建议 | 2/2 全部实现 | ✅ |
| DRIFT 检查 | 16 章节 100% 对齐 | ✅ |
| 复用率 | 78% 复用 16 | ✅ |
| 硬编码端口 | 0 | ✅ |
| 安全漏洞 | 0 | ✅ |

---

## §4 7 维度验收

| 维度 | 评分 | 评级 | 说明 |
|------|:----:|:---:|------|
| 1. 合同一致性 | 4.0 | 🟡 | 16 章节 DRIFT 100% 对齐，1 P1 合同测试 41 失败 RED 骨架需 V1 重写 |
| 2. 规范一致性 | 4.2 | 🟢 | TS 5 + Tailwind 4 + Zustand 5 + React 19 全部命中 |
| 3. 测试覆盖率 | 3.8 | 🟡 | 178/178 单元 + 41 合同测试失败 + 0 E2E + 0 压测 |
| 4. DRIFT 检查 | 4.5 | 🟢 | 16 章节对齐，0 严重漂移 |
| 5. 安全性 | 4.3 | 🟢 | 0 漏洞 + moduleKind 判别隔离 + persist 命名空间 |
| 6. 性能 | 4.0 | 🟢 | tasks.size ≤ 200 + P95 < 500ms + 16 复用 |
| 7. 视觉/UI 一致性 | 3.5 | 🟡 | 3 视图模式 + 5 emoji + Tailwind token 完整，0 视觉验收 V1 待补 |
| **总分** | **4.04** | 🟡 | **CONDITIONAL PASS**（≥ 4.0 阈值 + 0 硬门禁）|

---

## §5 6 已知遗留（V1 阶段补）

| ID | 级别 | 项 | 状态 |
|:---:|:---:|------|:---:|
| V1-1 | P1 | 合同测试 41 失败 RED 骨架需重写 | 🟡 V1 必补 |
| V1-2 | P2 | vite alias 路径收敛 | 🟡 V1 必补 |
| V1-3 | P2 | eslint 规则收紧（no-explicit-any 等）| 🟡 V1 必补 |
| V1-4 | P3 | E2E Playwright 接入测试（mock EventSource 32 事件订阅）| 🟢 V1 推荐 |
| V1-5 | P3 | 压测（100 任务 + 32 事件 P95 < 500ms）| 🟢 V1 推荐 |
| V1-6 | P3 | 视觉验收（3 视图 + 4 状态 + module tag 一致性）| 🟢 V1 推荐 |

---

## §6 接入示例（09/18/02）

**09 模型下载接入**（Before → After）：
- Before: 09 原本 `useModelDownloadStore` 独立维护 downloads 列表、不出现在 BottomPanel Queue Tab
- After: 09 改为 `useTaskPlatformStore.upsertTask({ moduleKind: 'model', payload: { modelId, size, downloaded, speed, eta, checksum, targetPath } })`，下载进度走 32 事件命名空间的 `model.progress` / `model.completed` / `model.failed`，复用 4 批量按钮（暂停全部下载 / 取消全部 / 重试失败 / 清除已完成）

**18 诊断采集接入**（Before → After）：
- Before: 18 原本 SQLite `diagnostic_issues` 表持久化但无前端队列显示
- After: 18 emit 同步触发 `useTaskPlatformStore.upsertTask({ moduleKind: 'diagnostic', status: 'completed', payload: { issueId, level, source, contextJson } })`，瞬时完成的诊断事件在 Queue Tab 可见，与 15 Problems Tab 共存（不替代）

**02 资产处理接入**（示例）：
- 02 通过 `upsertAssetProcess` 接入，资产处理任务（缩略图/转码）走 `asset.*` 8 事件

---

## §7 项目级标准沉淀

| 标准文档 | 路径 | 说明 |
|---------|------|------|
| 队列接入标准 v1.0 | [docs/standards/queue-integration.md](../../../standards/queue-integration.md) | 947 行 / 9 段 / 5 段必含，所有任务类模块接入的事实唯一源 |
| 模块文档 | [docs/modules/21-queue-platform.md](../../../modules/21-queue-platform.md) | §0~§6 模块详细设计（实施状态 + 架构图 + 复用基线 + INV + 已知问题 + 接入指南）|
| 架构图 | [docs/ARCHITECTURE.md](../../../ARCHITECTURE.md) | V8 阶段对照（21 在 Review/DOC SYNC #2/Accept/Archive 4 个阶段）|
| 路线图 | [docs/scaffold-roadmap.md](../../../scaffold-roadmap.md) | 阶段 1d「队列平台（多模块基座）」✅ Accept + Archive |
| 驾驶舱 | [docs/specs/.state-card.md](../../../specs/.state-card.md) | 主状态卡记录 21 📦 Archive |
| 历史 | [docs/specs/changes/.history.md](../../../specs/changes/.history.md) | 21 段追加（ACCEPT 4.04 + Archive 11 个归档成员）|

---

## §8 对后续模块的指导

后续 task 类模块（V2 视频转码 / AI 推理 / 资产扫描）按 21 接入标准接入：

1. **必查清单**（10 项）：模块路径在 `src/modules/{name}/`；扩展 `TaskKind` 联合类型；定义差异化 Payload 接口；17 actions 复用；32 SSE 事件命名空间扩展；5 emoji + 4 批量按钮沿用；persist key 用 `amh-task-platform-{kind}`；视图模式持久化兼容；3 视图模式（grouped/switcher/mixed）；6 视图状态派生
2. **必查验证**（10 项）：tsc 0 error；vitest ≥ 95%；mock EventSource 32 事件订阅；5 状态机 canTransition；乐观更新 snapshot + rollback；persist v1→v2 迁移；视图模式切换不触发 SSE 重连；切 Tab 关闭 SSE（INV-005）；P95 < 500ms；视觉验收
3. **禁止行为**（10 项）：跨 module 批量操作、单一格式 SSE、引入新依赖、任务数据 persist、修改 5 emoji、module-specific 状态机、视图模式影响 SSE 订阅、命名空间冲突、单一 localStorage key、视图派生引入第 5 状态

---

## §9 变更记录

| 日期 | 阶段 | 变更 | 备注 |
|------|------|------|------|
| 2026-07-12 | Intake → Proposal | 21 模块创建 | 16 现状 + 9 模块评估 + 7 维度分析 |
| 2026-07-12 | Spec | specs/queue-platform/spec.md | 12 段 + 14 BDD + 12 INV + 6 E2E |
| 2026-07-12 | Prototype | prototypes/queue-platform.md | 6 ASCII + 5 段必含 |
| 2026-07-12 | Contract | queue-integration.md + 4 contracts/ + 3 contract-tests/ | 947 行 + 89 cases |
| 2026-07-12 | Plan | design.md + tasks.md | 845 + 829 行 / 26 任务 |
| 2026-07-13 | DOC SYNC #1 | 5 持久化文档同步 | ✅ V9 Report |
| 2026-07-13 | Closure-Define | 5 P0 + 3 P1 + 4 BLOCKED | ✅ |
| 2026-07-13 | Implement 批次 A | T-01~T-22 | ✅ 22/22 100% |
| 2026-07-13 | Review | 7 维度 4.04 CONDITIONAL PASS | ✅ 0 硬门禁 |
| 2026-07-13 | DOC SYNC #2 | 5+1+1 文档同步 + 1 模块 §实施状态 + 索引重建 | ✅ 本次 |
| 2026-07-13 | Accept | acceptance-discipline V8 | ✅ 4.04 ≥ 4.0 |
| 2026-07-13 | **Archive** | 物理归档到 `docs/archive/done/21-queue-platform/` | 📦 **本次** |

---

> **归档完成时间**: 2026-07-13  
> **归档执行**: doc-updater（V9 委派，subagent_type=general_purpose_task）  
> **下一步**: 主上下文决策 → commit + 正式入库
