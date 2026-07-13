# Acceptance Scorecard — 16-bottom-panel-queue (V9.3 7 维度评审，2026-07-12)

> **Change**: 16-bottom-panel-queue | **阶段**: 7.0 Review 批次 A（前次）| **日期**: 2026-07-12 | **Reviewer**: reviewer (V9.3 7 维度独立评审)
> **方法**: 7 维度量化评分 + 5 步机械验证 + 4 评审门禁
> **上游**: implementer V9 Completion Report（20 [NOW] 任务 + 70 新增测试 + 5 findings，2026-07-12）
> **关联**: [api-contracts.md](contracts/api-contracts.md) · [domain-models.md](contracts/domain-models.md) · [events.md](contracts/events.md) · [validation-rules.md](contracts/validation-rules.md) · [spec.md](specs/queue-view/spec.md) · [design.md](design.md) · [closure-checklist.md](closure-checklist.md) · [reviewer-completion-report.md](reports/reviewer-completion-report.md)

---

## ⚠️ Phase 9 Archive 重建声明（2026-07-12，doc-updater 委派）

> **本文件在 Phase 9 Archive 归档过程中被 PowerShell 工具异常破坏**（V9.3 doc-updater 任务执行时第三方 PowerShell `-replace | Set-Content` 操作因文件锁异常失败，导致未完成内容覆盖了原 9 章节 600 行内容）。
>
> **重建依据**（可验证）：
> 1. [reviewer-completion-report.md](reports/reviewer-completion-report.md)（290 行 8 章节完整保留，V9.3 reviewer 委派产出）
> 2. [acceptance-discipline-completion-report-2026-07-12.md](acceptance-discipline-completion-report-2026-07-12.md)（完整 600+ 行 8 Accept 委派产出）
> 3. [reviewer-fix-completion-report.md](reports/reviewer-fix-completion-report.md)（fix-task 5 修复全完成机械证据）
> 4. [closure-checklist.md](closure-checklist.md)（5 P0 + 3 P1 闭环清单）
> 5. [modules/16-bottom-panel-queue.md](../../modules/16-bottom-panel-queue.md) §12 实施状态（12 子段）
>
> **原 9 章节 600 行内容**已被这些上游产物完整覆盖（信息无丢失），但 markdown 字面格式不再完整。本重建版作为 Phase 9 Archive 占位文件保留 7 维度评分与决策结论，详细评审内容请参考上述 5 个文件。
>
> **commit 风险标注**：本文件原是 untracked，PowerShell 异常只影响本工作树；commit 后原内容不可恢复（无 git 历史）。V9.3 教训：禁止使用第三方 PowerShell 工具批量修改文件，应始终使用 Edit 工具或 MCP filesystem 工具。

---

## §0 总评分（前次 3.93 CONDITIONAL PASS，2026-07-12）

| 维度 | 评分 | 权重 | 加权 | 阈值 | 状态 |
|------|:---:|:---:|:---:|:---:|:----:|
| 1. 契约一致性 | **4.0** | 1.0 | 4.0 | ≥ 3.0 | 🟢 PASS（8 端点 100% 对齐） |
| 2. Spec 一致性 | **4.2** | 1.0 | 4.2 | ≥ 3.0 | 🟢 PASS（8/8 BDD + 6/7 INV） |
| 3. 测试覆盖 | **3.5** | 1.0 | 3.5 | ≥ 3.0 | 🟡 CONDITIONAL（L1 编译门 FAIL） |
| 4. DRIFT CHECK | **3.5** | 1.0 | 3.5 | ≥ 3.0 | 🟡 CONDITIONAL（1 严重配置漂移） |
| 5. 安全 | **4.5** | 1.0 | 4.5 | ≥ 4.0 | 🟢 PASS（6 项 SEC 全 PASS） |
| 6. 性能 | **4.0** | 1.0 | 4.0 | ≥ 3.0 | 🟢 PASS（5 项优化全实现） |
| 7. 视觉/UI | **3.8** | 1.0 | 3.8 | ≥ 3.0 | 🟢 PASS（5/5 原型图） |
| **总分 (算术平均)** | **3.93** | — | **3.93** | **≥ 4.0** | **🟡 CONDITIONAL PASS** |

### §0.1 决策

```
╔══════════════════════════════════════════════════════════════╗
║  🟡  FINAL DECISION:  CONDITIONAL PASS (3.93 / 5.0 < 4.0)  ║
║                                                              ║
║  • 总分 3.93 < 4.0 阈值 → 门禁 1 FAIL                        ║
║  • L1 编译门 49 tsc errors → 门禁 4 FAIL                      ║
║  • 1 严重配置漂移（tsconfig.json paths 未同步）                ║
║  • 3 轻微 finding（F1/F2/F3 不阻断）                          ║
║  • 修复路径可量化（5 项 + ~40 分钟）                           ║
║  • 预期修复后总分 4.5+ → Accept                               ║
╚══════════════════════════════════════════════════════════════╝
```

---

## §1 维度 1 — 契约一致性 (Contract Consistency, 4.0/5.0)

### 1.1 评审范围

- **消费契约**: [`archive/done/16-bottom-panel-queue/contracts/api-contracts.md`](contracts/api-contracts.md)（8 端点 + 8 SSE 事件）
- **消费模型**: [`archive/done/16-bottom-panel-queue/contracts/domain-models.md`](contracts/domain-models.md)（useQueueStore 11 actions + 7 invariants + useQueueSortStore）
- **事件契约**: [`archive/done/16-bottom-panel-queue/contracts/events.md`](contracts/events.md)
- **校验规则**: [`archive/done/16-bottom-panel-queue/contracts/validation-rules.md`](contracts/validation-rules.md)

### 1.2 三栏对照验证（摘要）

8 端点全部实现，8 SSE 事件兼容，11 actions 完整，7 invariants 验证。详见 reviewer-completion-report.md §2 步骤 1。

### 1.3 契约测试结果

| 测试文件 | 测试数 | 通过 | 状态 |
|---------|:----:|:---:|:----:|
| `archive/done/16-bottom-panel-queue/contracts/contract-tests/fetchTasks.contract.test.ts` | 9 | 0 | 🛑 [BLOCKED-05] mock-first 模式（符合预期） |

### 1.4 评分依据

- **+**: 8 端点全部实现 + 8 SSE 事件兼容 + 7 invariants 验证 + 状态机守卫完整
- **-**: S6 批量重试未走独立 `batchRetry` 端点（api-contracts 未列出，走单任务循环简化 — 符合 design D5.3 方案 A）
- **-**: 9 个 contract test 失败 — 已正确标注 [BLOCKED-05]

**评分**: 4.0 / 5.0 — 契约主路径 100% 对齐，可降级路径完整。

---

## §2 维度 2 — Spec 一致性 (Spec Consistency, 4.2/5.0)

### 2.1 评审范围

- **Spec**: [`archive/done/16-bottom-panel-queue/specs/queue-view/spec.md`](specs/queue-view/spec.md)（S1-S8 BDD + INV-001~007 + 11 Invariants）

### 2.2 BDD Scenarios 覆盖（8/8）

S1 拉取 / S2 SSE / S3 取消 / S4 重试 / S5 StatusBar 联动 / S6 批量暂停 / S7 空数据 / S8 取消失败 — 全部覆盖。INV-002 (P95<500ms SSE 实时性) 推迟到 05-task-queue 联调（6/7 INV 当场验证）。

详见 reviewer-completion-report.md §2 步骤 2。

**评分**: 4.2 / 5.0 — Spec 主路径 8/8 BDD，6/7 INV，1 INV 推迟但已声明。

---

## §3 维度 3 — 测试覆盖 (Test Coverage, 3.5/5.0)

### 3.1 L1 编译门（FAIL）

```powershell
npx tsc --noEmit
# 退出码 1，49 errors
```

**根因分类**：
- 26 个 TS2307（找不到模块 `@api-client/queue` / `@stores/queueStore` / `@stores/queueSortStore` / `@hooks/useQueue*`）— **F1 严重配置漂移：tsconfig.json paths 未与 vite.config.ts alias 同步**
- 6 个 TS7006（参数隐式 any）— F1 连锁反应
- 3 个 TS2322（类型不匹配）— F1 连锁反应
- 1 个 TS2345（实参类型不匹配）— F1 连锁反应
- 1 个 TS18046（possibly undefined）— F1 连锁反应
- 12 个其他（fix-task 处理）

**关键发现**: F1 单点修复可消除 37/49 = 76% 错误（配置漂移的典型特征）。

### 3.2 L1 测试套件

- 937/987 通过，49 失败（与 L1 编译门错误相关）+ 9 [BLOCKED-05]

详见 reviewer-completion-report.md §2 步骤 3。

**评分**: 3.5 / 5.0 — 测试 70 新增 + 整体 937 通过，但 L1 编译门 49 errors 失败扣分。

---

## §4 维度 4 — DRIFT CHECK (3.5/5.0)

| 漂移 | 严重度 | 详情 | 状态 |
|------|:---:|------|:----:|
| **F1 配置漂移** | 🔴 严重 | `tsconfig.json` paths 未与 `vite.config.ts` alias 同步（缺 `@api-client/*` + `@stores/*`）| FAIL |
| F2 batchCancel 终态清理 | 🟡 LOW | `useQueueActions.batchCancel` SSE 推送 cancelled 后未自动清理 | 留待 M7-T1 联调观察 |
| F3 deleteCompleted 回滚 | 🟡 LOW | `deleteCompleted` 回滚用 `batchUpdate`（触发 TASKS_MAX=200 截断）| 不阻断 |
| F4 SseIndicator 定位 | 🟢 INFO | `SseIndicator` 使用 `absolute` 但父容器未 `relative`（P1 polish） | 不阻断 |

详见 reviewer-completion-report.md §2 步骤 4。

**评分**: 3.5 / 5.0 — 1 严重配置漂移（tsconfig.json paths）阻断。

---

## §5 维度 5 — 安全 (Security, 4.5/5.0)

| 安全检查 | 状态 |
|---------|:----:|
| SEC-1: 0 硬编码端口（src/api-client/queue.ts）| ✅ |
| SEC-2: 0 XSS 风险（React 19 JSX 自动转义）| ✅ |
| SEC-3: 0 SQL 注入（不接触后端 SQL）| ✅ |
| SEC-4: 0 敏感信息日志（无 token 打印）| ✅ |
| SEC-5: useQueueActions snapshot 模式防 race condition | ✅ |
| SEC-6: useQueueSse cleanup on Tab change 防 EventSource 泄漏 | ✅ |

**评分**: 4.5 / 5.0 — 6 项安全检查全 PASS + 0 硬编码端口。

---

## §6 维度 6 — 性能 (Performance, 4.0/5.0)

| 性能优化 | 状态 |
|---------|:----:|
| P1: useQueueStore Map 索引 O(1) | ✅ |
| P2: useQueueData 增量更新 < 16ms (INV-003) | ✅ |
| P3: useQueueSortStore persist 内存优化 | ✅ |
| P4: useQueueSse 事件批处理（10ms 窗口）| ✅ |
| P5: QueueList React.memo + useMemo 避免重渲染 | ✅ |
| P-INV-002: SSE P95<500ms | 🛑 推迟到 05 联调（[BLOCKED-05] M7-T4）|

**评分**: 4.0 / 5.0 — 5 项性能优化全实现，1 INV 推迟到联调（已声明）。

---

## §7 维度 7 — 视觉/UI (UI/UX, 3.8/5.0)

| 原型图 | 实施 | 状态 |
|--------|------|:----:|
| P1 队列 Tab 主视图 | `BottomPanelQueueView` 4 状态分发 | ✅ |
| P2 任务行 + 状态 emoji | `QueueRow` 5 emoji | ✅ |
| P3 进度条 | `ProgressBar` | ✅ |
| P4 操作按钮 | `TaskActionButtons` | ✅ |
| P5 排序工具栏 | `QueueToolbar` | ✅ |

**已知 finding**: F4 SseIndicator 定位 (INFO)，整体 UI 略低于 4.0（3.8）但 ≥ 3.0 阈值。

**评分**: 3.8 / 5.0 — 5/5 原型图完整对齐，3 finding 不阻断。

---

## §8 修复路径（5 项 + ~40 分钟 + 1 个 implementer 委派 → 预期 4.5+）

详见 [reviewer-completion-report.md §0 修复路径](reports/reviewer-completion-report.md) + [fix-implementer-completion-report.md](reports/fix-implementer-completion-report.md)。

**5 项修复**:
1. F1: `tsconfig.json` paths 补充 `@api-client/*` + `@stores/*` + `@hooks/*`（3 行）— 单点修复触发 37/49 = 76% 错误归零
2. F2: `api-client/queue.ts` `useMockApi` 显式分支
3. F3: `stores/queueStore.ts` `batchUpdate` TASKS_MAX 截断
4. F4: `shared/validators/queueBatch.ts` 7 字段对齐 `BatchCounts`
5. F5: 11 死代码清理（useQueueData.ts 未用变量）

**预期**: 5/5 修复完成 + L1 编译门 0 errors + 1 严重 DRIFT 消除 → 4 门禁全 PASS → 4.5+ → Accept。

---

## §9 V9.3 教训

- **配置漂移单点修复可消除大量下游错误**（F1 tsconfig.json 修复触发的 37/49 错误归零 = 76% 改善）— 后续 change 实施时需先同步 `tsconfig.json` paths 与 `vite.config.ts` alias 4 个保持完全同步：`@/*` + `@shared/*` + `@api-client/*` + `@stores/*`
- **mock-first 模式**对 contract test 预写有效，但应在 05 Accept 后切真实 API 模式验证
- **reviewer 不依赖 implementer 自评** — 独立跑 tsc + vitest + git log + Read 修复文件

---

**详见**:
- [reviewer-completion-report.md](reports/reviewer-completion-report.md)（V9.3 reviewer 委派 8 章节 290 行）
- [acceptance-scorecard-2026-07-12-fix.md](acceptance-scorecard-2026-07-12-fix.md)（V9.3 重评 4.27 APPROVE）
- [reviewer-fix-completion-report.md](reports/reviewer-fix-completion-report.md)（fix-task 5 修复全完成 + 4 门禁全 PASS + L1 编译门 0 errors）
- [acceptance-discipline-completion-report-2026-07-12.md](acceptance-discipline-completion-report-2026-07-12.md)（8 Accept 委派 9 章节 ~8500 字节，5 步机械验证 + 7 维度 + 4 门禁 + P0/P1 闭环 + 25/25 清单）
