# 最小业务闭环 — 16-bottom-panel-queue

> 由 doc-updater agent 从 Spec BDD Scenarios 提取（合并 Phase 5.6 Closure-Define 委派），从**用户视角**定义核心路径的连通步骤。
> 用于 implementer CLOSURE GATE 优先实现 + reviewer 业务闭环验证。
> 输入来源：[proposal.md](proposal.md) 8C+3NG + [spec.md §5 S1-S8 BDD](specs/queue-view/spec.md) + [design.md §0-6 D1-D7 决策](design.md)
> 分类依据：P0 = 16 Tab 不可用则 FAIL；P1 = 增强功能，缺也不阻断核心闭环

---

## §0 闭环元数据

| 维度 | 值 |
|------|------|
| **Change** | 16-bottom-panel-queue |
| **阶段** | Phase 5.6 Closure-Define（2026-07-12 完成） |
| **批次划分** | 批次 A [NOW] 20 任务（2-3h）立即可启 + 批次 B [BLOCKED-05] 4 任务（1-2h）等 05 Accept |
| **消费方契约** | 100% 字面消费 05-task-queue `/api/tasks/*` 端点（5 必需 + 3 可选）+ 8 SSE 事件（camelCase + snake_case 兼容） |
| **不变量** | 7 个（INV-001~007：排序持久化 / 稳定 key / SSE < 16ms / 乐观更新 / 切 Tab 关闭 / 状态机合法 / 视图状态互斥） |
| **P0 闭环数** | 5 条（核心渲染 / SSE 实时 / 取消乐观更新 / StatusBar 联动 / 空数据严格判定） |
| **P1 可选数** | 3 条（重试流程 / 批量操作 / 排序持久化） |
| **评审门禁** | 7 维度 ≥ 4.0 / 单维度 ≥ 3.0 / 安全 ≥ 4.0 / DRIFT 0 |
| **🛑 硬阻塞** | 05-task-queue Accept 前，批次 B 4 任务（联调/SSE 真实连接/E2E/性能 P95<500ms）不可启 |

---

## 闭环定义

用户从 StatusBar 看到任务计数 → 展开 BottomPanel → 看到任务列表 → 取消某个任务 → 看到乐观更新 + 失败回滚 + Toast 反馈，**最小步骤链**——每条来自 Spec BDD Scenario：

```
S1: 用户切到 queue Tab → 渲染 BottomPanelQueueView + 拉取 GET /api/tasks?status=running&pending&paused + 200ms 内建立 SSE（核心渲染路径）
S2: 后端推送 task:progress 事件 → useQueueStore upsertTask → TaskRow 进度条 500ms 内更新（核心实时性）
S3: 用户点击 task-008 行 [取消] → 立即乐观更新 status='cancelling' + 调用 POST /api/tasks/{id}/cancel + 失败回滚 + Toast（核心乐观更新）
S4: 用户点击 task-005 行 [重试] → 调用 POST /api/tasks/{id}/retry + 状态变 pending + 操作按钮变 [取消]（增强功能 P1）
S5: 用户点击 StatusBar「📋 N 任务」 → toggleBottomPanel() + setActiveBottomPanelTab('queue')（核心联动）
S6: 用户点击工具栏 [暂停全部] → 弹确认 → 批量乐观更新 + Toast「已暂停 N 个任务」（批量操作 P1）
S7: tasks=[] + loading=false + error=null → 渲染 <EmptyQueueState />「✨ 队列为空」（基础 UX）
S8: 取消 API 返回 500 → 回滚 status='running' + toast.error「取消失败」（错误处理）
```

---

## §1 不可降级的 P0 项（闭环阻断 — 5 条）

> 任一未实现则 16 Tab 不可用 → 闭环 FAIL → 总分封顶 3.0

- [ ] **P0-1: 核心渲染路径** — `BottomPanelContent` activeTab='queue' 渲染 `<BottomPanelQueueView />` 替换 `<QueuePlaceholder />`；useQueueData 拉取 GET /api/tasks?status=running&status=pending&status=paused&limit=200；loading 显示 QueueSkeleton 3 行 pulse 动画；完成显示 QueueList 按 createdAt 倒序（INV-002 稳定 key=`task.id` 无 index 兜底）；5 状态 emoji 渲染（🔄/⏳/✅/❌/⏸） + 6 操作按钮（按状态动态显示 cancel/retry/pause/resume/viewResult/viewLogs）([spec.md §5 S1](specs/queue-view/spec.md) + [design.md §0.2 D1](design.md))

- [ ] **P0-2: SSE 实时进度推送** — useQueueSse hook 挂载 → EventSource 连接到 GET /api/tasks/stream → 200ms 内建立连接；onmessage 解析 8 事件类型（task:created/progress/status-changed/completed/failed/cancelled/paused/batch-update） → 兼容 camelCase + snake_case 双格式 → 调 useQueueStore.upsertTask(task) → TaskRow 进度条 500ms 内更新（INV-003 P95 < 500ms）；cleanup useEffect 关闭 EventSource 避免内存泄漏 ([spec.md §5 S2](specs/queue-view/spec.md) + [design.md §0.2 D2](design.md))

- [ ] **P0-3: 取消乐观更新 + 失败回滚** — 用户点击 task-008 行 [取消] 按钮 → useQueueActions.cancelTask 立即乐观更新 status='cancelling'（snapshot 模式记录原状态 'running'）→ 调用 POST /api/tasks/{id}/cancel；API 200 → 等待 SSE `task:status-changed` 事件最终确认；API 4xx/5xx → rollback snapshot status='running' + toast.error「取消失败: {error.message}」；进度条继续从 78% 推进不重置（INV-004 乐观更新一致性）([spec.md §5 S3 + S8](specs/queue-view/spec.md) + [design.md §0.2 D3](design.md))

- [ ] **P0-4: StatusBar 联动唯一入口** — StatusBar 新增「📋 N 任务」按钮（tasks.length === 0 显示「📋 0 任务」灰色；≥ 10 显示「9+」）；点击 → toggleBottomPanel() 展开 BottomPanel + setActiveBottomPanelTab('queue') 切 Tab（15 S3 模式复用）；再次点击 → 折叠（activeTab 保持 queue）；BottomPanel 200ms 缓动展开（height 0→200）([spec.md §5 S5](specs/queue-view/spec.md) + [design.md §0.2 D4](design.md))

- [ ] **P0-5: 空数据严格判定 + 错误状态** — `deriveQueueViewState({ loading, error, tasks })` 单一来源，4 状态互斥（INV-007）；当 useQueueStore.tasks.size === 0 AND loading === false AND error === null → 渲染 `<EmptyQueueState />` 显示「✨ 队列为空」+ 副文案「提交 AIGC 任务后将自动显示」，NOT 显示表头/进度条/操作按钮；当 error !== null → 渲染 `<QueueErrorState />` 显示「🔴 加载失败」+ [重试] 按钮 → 重新调用 useQueueData 初始 fetch；loading === true → 渲染 `<QueueSkeleton />` 3 行 pulse 动画 ([spec.md §5 S7](specs/queue-view/spec.md) + [design.md §0.2 D5](design.md))

---

## §2 可降级的 P1 项（不阻断闭环 — 3 条）

> 闭环外，可后续实现；不实现不扣分但标注 P1 deferred

- [ ] **P1-1: 重试流程完整路径** — 用户点击 task-005 行 [重试] 按钮（status='failed'） → 调用 POST /api/tasks/{id}/retry → 后端将 task-005 status 变更为 'pending' → SSE 推送 `task:status-changed` 事件 → UI 更新 status emoji 为 ⏳ + 操作按钮变为 [取消]；createdAt 不更新（保持原始时间，05 接口决定）；若 API 失败 → rollback status='failed' + toast.error ([spec.md §5 S4](specs/queue-view/spec.md) + [design.md §0.2 D6](design.md))

- [ ] **P1-2: 批量操作（暂停全部/取消全部/重试失败/清除已完成）** — 工具栏 4 批量按钮（按 useQueueStore 中可批处理任务数动态启用/disabled）：
  - [暂停全部] → N=0 disabled；>0 弹 `<BatchConfirmDialog />` 风险等级提示 "确定暂停 N 个运行中任务？" → 用户确认 → 调 POST /api/tasks/batch/pause（05 提供）或单任务循环 POST /api/tasks/{id}/pause → 乐观更新所有 status='pausing' → SSE 确认 → toast.success「已暂停 N 个任务」；部分失败 → 已成功的保留 + 失败 ID 列表 toast.warning
  - [取消全部] / [重试失败] / [清除已完成] 同模式（对应不同批量端点 + 不同确认对话框）([spec.md §5 S6](specs/queue-view/spec.md) + [design.md §0.2 D6](design.md))

- [ ] **P1-3: 排序方式持久化（INV-001）** — 工具栏排序下拉（4 选项：newest/oldest/priority/status） → useQueueSortStore.setSortBy() 校验 enum → persist 写入 localStorage key=`amh-queue-filter` version=1；切换后列表通过 sortTasks() 应用排序；刷新页面自动恢复；非法值 console.warn 降级为 'newest'（默认 createdAt 倒序）；setSortBy 内部 enum 校验，外部 setState 注入非法值 console.warn 拒绝 ([spec.md §4 INV-001](specs/queue-view/spec.md) + [design.md §0.2 D7](design.md))

---

## §3 评审门禁（4 维 — 全部 PASS 才放行 Accept）

> V8 §0 原则二：FAIL = FAIL，不存在"非阻塞 P1"。任一不达标 → 闭环 FAIL → 总分封顶 3.0

- [ ] **门禁 1: 7 维度量化评分 ≥ 4.0**（功能性 / 性能 / 可靠性 / 安全性 / 可维护性 / 兼容性 / 文档性）— reviewer 7 维度独立评分后算术平均 ≥ 4.0
- [ ] **门禁 2: 单维度 ≥ 3.0** — 7 维度每条都 ≥ 3.0，任一 < 3.0 → 一票否决（V8 §0 原则二）
- [ ] **门禁 3: 安全 ≥ 4.0** — SEC-1~4 全过（持久化 key 命名空间 / 客户端校验 / 错误信息脱敏 / 乐观更新原子性）
- [ ] **门禁 4: DRIFT 0 严重漂移** — 实施后契约 vs 代码自检（hooks 阶段）0 严重漂移；P0/P1 闭环 5+3 全部实现；P3 性能/内存测试可推迟但不阻断

---

## §4 已知 Finding（实施后由 Reviewer 填）

> 📝 实施完成 + Review 后由 reviewer 填充。当前为空（Plan 阶段，无 Reviewer finding）。

### §4.1 P1 不阻断 Finding（占位）

| ID | 描述 | 修复方案 | 计划 |
|:--:|------|---------|------|
| _TBD_ | Reviewer 报告后填 | 1 行修复或单元 test 补 | 下轮 PR |

### §4.2 P3 推迟 Finding

| ID | 描述 | 计划 |
|:--:|------|------|
| **P3-1** | 200 任务列表滚动帧率未压测 | V2 性能加固（参考 12-logs react-virtuoso 10K ≥ 55 FPS 模式） |
| **P3-2** | EventSource 100 次重连内存泄漏测试 | V2 验收加固（实施阶段补 `perf/queueMemory.test.ts`） |

---

## §5 阻塞项（[BLOCKED-05] 4 任务 — 硬阻塞清单）

> 🛑 **铁律**: 05-task-queue Accept 前，本节 4 任务**不可启**。批次 A 20 任务独立可启，批次 B 4 任务必须等 05 Accept。

| # | 任务 | 依赖 | 阻塞原因 | 解锁条件 |
|:--:|------|------|----------|----------|
| **B-1** | **SSE 真实连接测试**（`integration/queueSse.test.ts`）| 05 `/api/tasks/stream` 真实端点 | 05 实施前无可用 SSE 端点 | 05-task-queue Accept |
| **B-2** | **API 真实联调测试**（`integration/queueApi.test.ts`）| 05 5 必需 + 3 可选真实端点 | 05 实施前端点不存在 | 05-task-queue Accept |
| **B-3** | **E2E 真实场景测试**（`e2e-16-queue-view.spec.ts`）| 05 端到端任务提交能力 | 05 实施前无任务可提交 | 05-task-queue Accept |
| **B-4** | **SSE 性能 P95 测试**（`perf/queueLatency.test.ts`）| 05 SSE 真实事件流 | INV-003 P95<500ms 需真实 100 任务并发 | 05-task-queue Accept |

详见 [design.md §0.2 批次划分](design.md) + [tasks.md §0 任务清单](tasks.md) + [.state-card.md § 时序约束](.state-card.md)。

---

## §6 状态与下一步

| 阶段 | 状态 | 备注 |
|------|:----:|------|
| Plan | ✅ 完成 | design.md + tasks.md 24 任务 7 阶段 5.0h（2026-07-12）|
| **5.5 DOC SYNC #1** | ✅ **完成（2026-07-12，5 步机械验证全 PASS）** | 5 持久化文档 + 1 模块文档 + 2 状态卡 + 索引重建 + V9 Report |
| **5.6 Closure-Define（本文件）** | ✅ **完成（2026-07-12）** | 5 P0 + 3 P1 + 4 评审门禁 + [BLOCKED-05] 4 任务清单 |
| 6 Implement 批次 A | 🟢 立即可启 | 20 任务 [NOW]，委派 implementer，TDD 先行 |
| 6 Implement 批次 B | 🚫 硬阻塞 | 4 任务 [BLOCKED-05]，等 05 Accept |
| 7 Review | ⏳ 待启动 | 实施后委派 reviewer |
| 7.5 DOC SYNC #2 | ⏳ 待启动 | Review APPROVE 后知识回流 |
| 8 Accept | ⏳ 待启动 | 委派 acceptance-discipline |

**下一步行动**:
1. 委派 implementer 执行批次 A 20 任务（[NOW] 立即可启）
2. 监控 05-task-queue 进度，Accept 后立即解锁批次 B 4 任务
3. 实施完成后委派 reviewer 按 §3 4 维门禁验证

---

## §7 验收标准

- 闭环中每个步骤在浏览器中**可达且可操作**（手动 + Playwright 双重验证）
- P0 项（5 条）全部实现 → 闭环 PASS；任一 P0 FAIL → 闭环 FAIL → 总分封顶 3.0
- P1 项（3 条）至少实现 1 条才达及格线；全部未实现不阻断 PASS，但 reviewer 需在 scorecard 标注 P1 deferred
- 不变式（spec §4 INV-001~007）作为 P0 实施的硬约束同步验证：
  - **INV-001** 排序持久化（queueSortStore key=`amh-queue-filter` + 非法值降级）
  - **INV-002** 稳定 key=`task.id`（无 index 兜底，QueueList L24-30 useMemo）
  - **INV-003** SSE 增量更新 < 16ms（60 FPS，useQueueData 增量更新路径）
  - **INV-004** 乐观更新一致性（snapshot 模式 + rollback on failure）
  - **INV-005** 切 Tab 关闭 SSE（useQueueSse active=false 时 cleanup EventSource）
  - **INV-006** 状态机合法性（canTransition 拒绝非法转换）
  - **INV-007** 视图状态派生唯一性（deriveQueueViewState 单一来源，4 状态互斥）
- 验收测试：spec §7 E2E-001~004 场景（任务提交/进度 → 完成 / 失败重试 / 批量暂停 / StatusBar 联动）
- 性能预算：
  - 首次渲染 < 200ms（200 任务数据）
  - SSE 端到端 P95 < 500ms（100 任务并发）
  - 状态切换 < 16ms（1 帧）
  - 包体积增量 < 25KB gzip（29 文件）
- 安全约束：SEC-1~4 全部 PASS（持久化 key 命名空间隔离 / 客户端校验 / 错误信息脱敏 / 乐观更新原子性）

**截图存档路径**：`docs/reports/screenshots/16-bottom-panel-queue/`

> **截图清单**（与 spec §7 E2E-001~004 一一对应）：
> - `E1-default-view.png` — 启动后 StatusBar「📋 0 任务」+ BottomPanel 切到 queue 显示 3 行 QueueSkeleton
> - `E2-1-collapsed.png` / `E2-2-expanded-queue.png` / `E2-3-collapsed-again.png` — StatusBar 联动完整路径
> - `E3-1-default-5-tasks.png` / `E3-2-cancel-optimistic.png` / `E3-3-cancel-failed-rollback.png` / `E3-4-retry-success.png` — 取消乐观更新 + 重试完整流程
> - `E4-batch-pause.png` — 批量暂停 3 个 running 任务 → 全部 paused + Toast
> - `E5-empty-state.png`（可选）— 启动后无任务即触发 ✨「队列为空」

---

## 变更记录

| 日期 | 变更 | 作者 |
|------|------|------|
| 2026-07-12 | 初稿 — 从 spec.md §5 S1-S8 BDD + §4 INV-001~007 提取 5 P0 + 3 P1 闭环清单 + 4 评审门禁 + [BLOCKED-05] 4 任务清单；引用 proposal 8C + design D1-D7 决策 | doc-updater (V9 合并 Phase 5.6 Closure-Define 委派) |
