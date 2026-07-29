---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
---

# 00-05-task-queue — Spec（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-030](docs/adr.md#adr-030) + [03-05-queue-platform 标准](docs/standards/queue-integration.md)

## Requirements

### REQ-1: 任务对象状态机

7 状态联合类型：`pending | queued | processing | completed | failed | cancelled | cancelling`。
合法转换表见 [docs/standards/queue-integration.md §3](docs/standards/queue-integration.md)。

### REQ-2: 4 必需 + 3 可选 REST 端点

必需：
- `POST /api/v1/tasks` — 提交任务（body 含 Capability enum + payload）
- `GET /api/v1/tasks/{id}` — 单条查询
- `GET /api/v1/tasks` — 列表（filter by status / capability / 时间窗）
- `POST /api/v1/tasks/{id}/cancel` — 取消（只允许 pending/queued/processing）

可选：
- `POST /api/v1/tasks/{id}/retry` — 重试（只允许 failed）
- `POST /api/v1/tasks:batch-pause` — 批量暂停
- `DELETE /api/v1/tasks/completed` — 清理已完成

### REQ-3: SSE 事件流

端点：`GET /api/v1/tasks/events?session={sid}`，5 类事件：
- `task.created` / `task.status_changed` / `task.progress` / `task.output` / `task.done`

事件命名严格按 32 SSE 事件命名空间（4 module × 8 事件），EVENT_ALIAS 桥接 camelCase ↔ snake_case。

### REQ-4: 任务执行编排（agent-driven）

当 capability 是 `agent.run` 时，Worker 应：

- 调 02-01-deepagents-infra 端点 `/agent/invoke`
- 收 stream → 写回 task.progress（采样 1Hz）
- 中断：HITL cancel → `permissions[].mode="interrupt"`

## Invariants（Stub）

- **INV-TQ-01**: 7 状态机非法转换必须拒绝（自动校验，与状态机校验器共享）
- **INV-TQ-02**: agent.run 任务必须带 `task.user_id`（用于 Checkpointer thread_id 隔离）
- **INV-TQ-03**: processing 状态超过 N 分钟无 progress 视为卡死（自动 failed）

## BDD Scenarios（Stub）

#### Scenario: 提交任务 + 看 SSE 进度
Given 一个 asset_query 任务
When POST /api/v1/tasks 提交
Then SSE 收到 task.created → task.status_changed(processing) → 多次 task.progress(0.2/0.5/0.8) → task.done

#### Scenario: agent.run 任务中断
When 用户在 HITL 弹窗点 reject
Then task 状态变为 cancelled，agent 收到 `interrupt_resume={decision:"reject"}`

#### Scenario: 启动恢复
Given 上次退出时有 task 处于 processing 状态
When 应用重启
Then 这些 task 自动重置为 pending，重新入队

## E2E Checklist

- [ ] Playwright: 提交任务→UI 实时显示进度→完成后跳到 completed
- [ ] 性能：1000 并发任务 / 4 worker p95 <500ms

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E（V9.2 强制）。

---

## E2E 场景（V10 强化版）

> 来源: fullstack4TraeV10 流水线 · Spec-Enhancer 阶段产出

### E2E-1: 用户提交任务 → 队列接收 → 后台 worker 消费 → 状态更新
- 角色: 客户端 / Web UI
- 前置: 服务运行、worker pool 在线、DB 可写
- 流程:
  1. UI 触发 POST /api/v1/tasks，body 含 capability=asset_query, payload={query:...}
  2. API 返回 202 + 	ask_id，初始 status=pending
  3. 后台 worker 在 5s 内拾取，状态切到 queued → processing
  4. SSE 通道推送 	ask.status_changed(processing) → 	ask.progress(0.5) → 	ask.done(completed)
  5. UI 实时刷新列表项，状态徽章从 pending 变 completed
- 通过条件: 端到端延迟 < 5s；SSE 事件顺序与状态机一致

### E2E-2: 任务失败 → 重试 3 次 → 进入 DLQ
- 角色: Worker / DLQ
- 前置: 注入失败注入器
- 流程:
  1. 提交 task，执行器抛异常
  2. 重试 1（间隔 1s）/ 重试 2（间隔 5s）/ 重试 3（间隔 30s）
  3. 全部失败 → 状态 ailed + 写入 DLQ
  4. DLQ 提供 GET /api/v1/tasks/dlq 列出失败任务
- 通过条件: 3 次重试触发且间隔严格符合 1s/5s/30s；DLQ 列表包含此 task_id

### E2E-3: 队列满 → 拒绝新任务 → 返回 503
- 角色: API 网关
- 前置: 队列容量 10000 已满
- 流程:
  1. 第 10001 个 POST /api/v1/tasks 提交
  2. API 返回 503 Service Unavailable，body { error: queue_full, retry_after: 30 }
  3. 客户端按 etry_after 退避后重试
- 通过条件: 503 响应；Retry-After 头存在；后续消费腾出容量后可接受新任务

### E2E-4: 用户取消任务 → 优雅停机 → 标记 cancelled
- 角色: 用户 / Worker
- 前置: task 处于 processing
- 流程:
  1. 用户点取消 → POST /api/v1/tasks/{id}/cancel
  2. Worker 收到 cancel 信号 → 中断当前 handler（最迟 2s 内响应）
  3. task 状态流转 processing → cancelling → cancelled
  4. SSE 推送 	ask.status_changed(cancelled)
- 通过条件: 2s 内停机；状态机合法转换；cancelled 任务不出现在 DLQ

### E2E-5: 启动恢复 — 崩溃后 processing → pending
- 角色: 系统
- 前置: 异常退出时 N 个 task 处于 processing
- 流程:
  1. 重启应用
  2. 启动恢复钩子扫表，所有 processing 重置为 pending
  3. 重新入队由 worker 消费
- 通过条件: 重启后无残留 processing 任务；任务被重新执行（不丢失）

---

## Invariants（V10 强化版）

> 继承自 Stub 阶段 3 条 + V10 追加 3 条

### INV-TQ-01（继承）: 7 状态机非法转换必须拒绝
- 拒绝: completed → processing、cancelled → running 等
- 共享校验器: state_machine.py::StateValidator

### INV-TQ-02（继承）: agent.run 任务必须带 	ask.user_id
- 用途: Checkpointer thread_id 隔离（02-01-deepagents-infra 约定）

### INV-TQ-03（继承）: processing 超时无 progress 视为卡死
- 默认 N=10 min，可通过 env TASK_PROCESSING_TIMEOUT_SEC 覆盖
- 超时后自动 ailed 并触发告警

### INV-TQ-04（V10 新增）: 队列容量上限 10000
- 硬上限由队列层强制；超限返回 503

### INV-TQ-05（V10 新增）: DLQ 任务保留 7 天后自动清理
- 由 dlq_reaper 后台任务每日 03:00 扫描
- 清理时记录审计日志

### INV-TQ-06（V10 新增）: 任务 ID 全局唯一（UUIDv7）
- 由 API 层生成；不依赖数据库自增

---

## Acceptance Criteria（V10 新增）

> 验收门禁: 全部 ok 才可进入下一阶段；任一 fail = REJECT 整个 change

- [ ] AC-1: 提交 API 接受 { capability, payload, priority? } 参数集
- [ ] AC-2: 状态查询 API 返回 { id, status, created_at, updated_at, result?, error? } 字段集
- [ ] AC-3: worker 自动消费，新任务 5s 内进入 processing
- [ ] AC-4: 失败任务自动重试 3 次（间隔 1s / 5s / 30s）
- [ ] AC-5: DLQ 提供 GET /api/v1/tasks/dlq 列表 + POST /api/v1/tasks/{id}/retry 手动重放
- [ ] AC-6: 队列满返回 503 + Retry-After 头
- [ ] AC-7: 用户取消任务 2s 内优雅停机，状态 cancelled
- [ ] AC-8: SSE 5 类事件按命名空间约定
- [ ] AC-9: 启动恢复扫描无残留 processing 任务
- [ ] AC-10: 单元测试覆盖率 >= 80%
- [ ] AC-11: 集成测试覆盖全部 5 个 E2E 场景
- [ ] AC-12: 性能基线: 1000 并发任务 / 4 worker p95 < 500ms

> 状态: ok 草案 → 等候 spec-writer agent 审签后转 ok 草稿态

## Requirements（V10 标准格式 — 满足 phase-gate.py 校验）

> 本段为 V10 phase-gate.py ### Requirement: 格式补全；与上方 REQ-1~4 一一对应。

### Requirement: 任务对象状态机（对齐 REQ-1）
- 7 状态联合类型
- 合法转换表由 StateValidator 强制
- 非法转换必须拒绝并返回 409

### Requirement: 4 必需 + 3 可选 REST 端点（对齐 REQ-2）
- POST /api/v1/tasks, GET /api/v1/tasks/{id}, GET /api/v1/tasks, POST /api/v1/tasks/{id}/cancel
- POST /api/v1/tasks/{id}/retry, POST /api/v1/tasks:batch-pause, DELETE /api/v1/tasks/completed

### Requirement: SSE 事件流（对齐 REQ-3）
- 5 类事件：task.created / task.status_changed / task.progress / task.output / task.done
- 命名空间对齐 32 events (4 module x 8 events)
- EVENT_ALIAS 桥接 camelCase ↔ snake_case

### Requirement: 任务执行编排（对齐 REQ-4）
- capability=agent.run 时 Worker 调 02-01-deepagents-infra /agent/invoke
- 流式输出写回 task.progress（采样 1Hz）
- HITL cancel 触发 permissions[].mode=interrupt

---

## 4. ADDED Requirements（prototype 反推）

> **变更范围**: 10 类需求 — 状态机转换条件 + 入参校验 + 列表分页 + 持久化语义 + 错误边界 + 队列容量 + 视图模式 + 重试/DLQ + 暂停/批量 + 取消 grace + 并发防抖
> **反推来源**: `tasks.html`（w-64 sidebar + 96px detail panel + status-bar + Toolbar 批量暂停/清空）+ `queue-platform.html`（w-56 sidebar + 4 module 分组 + view switcher grouped/switcher/mixed + module 标签色板）

### Requirement: REQ-TASKQUEUE-STATE-01 — 状态机合法转换表与守卫

8 状态联合类型 + 完整转换矩阵。原型暴露 5 类用户可见态（进行中/排队中/已完成/失败/已暂停），系统内部 8 态必须保持合法转换。

合法转换表（StateValidator 强制）：

| from | to | 触发条件 |
|------|----|---------|
| `pending` | `queued` | Worker pool 接收任务 |
| `pending` | `cancelled` | 用户在 pending 阶段取消 |
| `queued` | `processing` | Worker 拾取并开始执行 |
| `queued` | `paused` | 用户批量暂停且包含 queued |
| `queued` | `cancelled` | 用户取消 |
| `processing` | `paused` | 用户单任务暂停 |
| `processing` | `cancelling` | 用户取消（启动 graceful shutdown） |
| `processing` | `completed` | Worker 报告 success |
| `processing` | `failed` | 重试 3 次后仍失败 / INV-TQ-03 超时 |
| `cancelling` | `cancelled` | Worker 确认中断（最迟 2s 内） |
| `paused` | `queued` | 用户恢复（重新入队） |
| `paused` | `cancelled` | 用户对 paused 任务取消 |

非法转换示例（拒绝 409）：`completed → processing`、`cancelled → running`、`failed → processing`、`processing → pending`（仅启动恢复钩子允许）、`pending → processing`（跳级）。

#### Scenario: 合法转换允许

- **GIVEN** 任务当前 status=`processing`，capability=`asset_query`
- **WHEN** Worker 报告 success，handler 调用 `state_machine.transition(task_id, processing → completed)`
- **THEN** StateValidator 校验通过
- **AND** DB UPDATE 成功，`status_changed` SSE 事件触发
- **AND** 响应 200 + 新 task 记录

#### Scenario: 非法转换拒绝 409

- **GIVEN** 任务当前 status=`completed`，task_id=`abc`
- **WHEN** 客户端误发 `POST /api/v1/tasks/abc/retry`（仅允许 failed）
- **THEN** StateValidator 拒绝（completed → pending 不在合法表）
- **AND** 响应 409 Conflict + `{error: "invalid_transition", from: "completed", to: "pending", allowed: ["failed → pending"]}`
- **AND** DB 状态保持 `completed`，SSE 不触发

#### Scenario: paused → queued 恢复转换

- **GIVEN** 任务 status=`paused`，pause_reason=`user_request`
- **WHEN** 用户点「恢复」触发 `POST /api/v1/tasks/{id}/resume`
- **THEN** StateValidator 允许 `paused → queued`
- **AND** DB UPDATE + SSE `task.status_changed(queued)`
- **AND** 响应 200

#### Scenario: 启动恢复钩子 processing → pending

- **GIVEN** 上次异常退出时有 N 个 task 处于 processing
- **WHEN** 应用启动运行 `startup_recovery.py::recover_orphaned_tasks()`
- **THEN** 全部 processing 任务 UPDATE 为 pending
- **AND** `recovery_log` 表写入 audit 记录（task_id + recovered_at + reason=startup）
- **AND** 后续 Worker 自动重新入队（INV-TQ-RECOVERY-01）

### Requirement: REQ-TASKQUEUE-API-01 — POST /api/v1/tasks 入参校验

提交 API 严格校验 capability 枚举 + payload schema + priority 范围 + agent.run user_id 必填（INV-TQ-02）。

#### Scenario: capability 缺失拒绝 400

- **GIVEN** 客户端发送 `{payload: {query: "..."}}`（缺 capability）
- **WHEN** handler 校验 `body.capability.is_none()`
- **THEN** 响应 400 + `{error: "capability_required", allowed: ["asset_query", "agent.run", "model_download", "video_generate", "image_upscale", "batch_watermark", "lora_train", "model_export", "model_scan"]}`

#### Scenario: capability 非法值拒绝 400

- **GIVEN** 客户端发送 `{capability: "foo", payload: {}}`
- **WHEN** `Capability::parse("foo")` 返回 `None`
- **THEN** 响应 400 + `{error: "invalid_capability", received: "foo", allowed: [...]}`

#### Scenario: payload schema 不匹配 capability 拒绝 422

- **GIVEN** 客户端发送 `{capability: "asset_query", payload: {}}`（asset_query 要求 query 字段非空）
- **WHEN** `validate_payload_schema(capability, payload)` 检测缺失
- **THEN** 响应 422 + `{error: "payload_schema_mismatch", capability: "asset_query", missing_fields: ["query"], schema_ref: "..."}`

#### Scenario: priority 超出范围 clamp 到 [0, 10]

- **GIVEN** 客户端发送 `{capability: "asset_query", payload: {query: "..."}, priority: 100}`
- **WHEN** handler 校验
- **THEN** `priority = clamp(100, 0, 10) = 10` 接受而非拒绝
- **AND** 响应 202 + `{task_id: "uuid_v7", status: "pending", priority: 10}`

#### Scenario: agent.run 缺 user_id 拒绝 400

- **GIVEN** 客户端发送 `{capability: "agent.run", payload: {...}}`（无 user_id 顶层字段）
- **WHEN** handler 校验 INV-TQ-02 约束
- **THEN** 响应 400 + `{error: "agent.run_requires_user_id", hint: "顶层 user_id 字段必填，用于 Checkpointer thread_id 隔离"}`

### Requirement: REQ-TASKQUEUE-API-02 — GET /api/v1/tasks 列表分页与排序

列表端点支持 status/capability/module/timeWindow 5 维筛选 + cursor/limit 分页 + 稳定排序。

#### Scenario: cursor 分页下一页

- **GIVEN** 任务表存在 150 条记录，按 `created_at DESC` 排序
- **WHEN** 客户端请求 `GET /api/v1/tasks?limit=50&cursor=eyJ0IjoxNzI5OTk5OTk5fQ==`（上一页末尾 created_at 编码）
- **THEN** 响应 200 + `{tasks: [...], next_cursor: "...", has_more: true}`
- **AND** SQL `WHERE created_at < ? ORDER BY created_at DESC LIMIT 51`（多取 1 条判断 has_more）

#### Scenario: limit 边界 [1, 200]

- **GIVEN** 客户端发送 `?limit=0` 或 `?limit=1000`
- **WHEN** handler 校验 `n == 0 || n > 200`
- **THEN** 响应 400 + `{error: "limit_out_of_range", received: N, allowed_range: [1, 200]}`
- **AND** 默认 limit = 50（无参数时）

#### Scenario: status 多选过滤

- **GIVEN** 客户端发送 `?status=pending,processing,paused`
- **WHEN** handler 解析为数组并生成 SQL `IN (...)` 子句
- **THEN** 响应仅包含这 3 种状态的 task
- **AND** 非法 status 值（如 `?status=foo`）响应 400 含 allowed 列表

#### Scenario: module 过滤（来自 queue-platform.html 4 分组）

- **GIVEN** 客户端发送 `?module=model`（task/model/asset/diagnostic 4 选 1）
- **WHEN** handler JOIN task_modules 视图
- **THEN** 响应仅返回该 module 的 task
- **AND** `module` 非法值响应 400 + `{allowed: ["task", "model", "asset", "diagnostic"]}`

### Requirement: REQ-TASKQUEUE-STORE-01 — localStorage 持久化键与默认值

UI 配置持久化使用独立命名空间 key，含配置/筛选/视图/分页/详情面板 5 类。localStorage 不可用时降级内存（INV-TASKQUEUE-STORE-02）。

| localStorage Key | 类型 | 默认值 | 用途 |
|------------------|------|--------|------|
| `aigc-task-queue-filters-v1` | JSON | `{type: "all", status: "active", search: ""}` | Toolbar 筛选条件（type/status/search） |
| `aigc-task-queue-view-v1` | string | `"grouped"` | 视图模式（grouped/switcher/mixed，来自 queue-platform.html StatusBar view switcher） |
| `aigc-task-queue-sidebar-v1` | JSON | `{category: "running", showEmpty: false}` | Sidebar 选中分类 + 是否显示空分组 |
| `aigc-task-queue-page-size-v1` | number | `50` | 列表分页大小 |
| `aigc-task-queue-detail-panel-v1` | JSON | `{width: 384, expanded: false}` | RightPanel 宽度（96px/w-96=384px 或 72px/w-72=288px）+ 展开态 |
| `aigc-task-queue-config-v1` | JSON | `{batchSize: 5, autoScroll: true, showCompleted: true}` | 行为配置：批量大小/自动滚到底部/显示已完成段 |

#### Scenario: 筛选条件持久化 reload 恢复

- **GIVEN** 用户在 Toolbar 设置 `type=aigc, status=running, search=SDXL`
- **WHEN** Zustand persist 中间件触发
- **THEN** 写入 `localStorage['aigc-task-queue-filters-v1'] = JSON.stringify({type:"aigc",status:"running",search:"SDXL"})`
- **AND** 页面刷新后从 localStorage 恢复
- **AND** localStorage 不可用（Safari private mode）→ 降级内存（不崩溃）

#### Scenario: 视图模式默认 grouped

- **GIVEN** 首次打开任务队列页面
- **WHEN** 渲染
- **THEN** 视图模式 = `grouped`（queue-platform.html StatusBar view switcher 默认选中态）
- **AND** 4 分组（AI生成/模型训练/资产处理/诊断）按 module 标签着色（task=蓝 #3B82F6, model=紫 #A855F7, asset=绿 #22C55E, diagnostic=橙 #F59E0B）

#### Scenario: 配置 schema 版本号兼容

- **GIVEN** `localStorage['aigc-task-queue-config-v1']` 已存在旧 schema（缺 batchSize 字段）
- **WHEN** Zustand persist 加载
- **THEN** 缺失字段填充默认值（`batchSize: 5`），其他字段保留
- **AND** 不抛出 schema mismatch 错误

### Requirement: REQ-TASKQUEUE-ERR-01 — 错误边界与 Toast 降级

8 类错误场景的 Toast/UI 反馈策略，避免误污染。单一来源在 `src/support/feedback.ts` 模块级 state。

| 错误类型 | 级别 | Toast 显示 | UI 行为 |
|---------|------|-----------|--------|
| 队列满 503 | error | 「队列已满，请稍后重试」+ Retry-After | 客户端按 retry_after 退避 30s 后自动重试 |
| 任务不存在 404 | warning | 「任务不存在或已被删除」 | 从本地缓存移除该项 + 刷新列表 |
| Provider 离线 | warning | 「{Provider} 离线，任务暂存队列」 | 任务保持 pending，30s 后自动重试连接 |
| SSE 断开 | silent（无 toast） | — | 列表项状态冻结在最后已知值，timer 暂停（避免误报） |
| 取消失败（race） | silent | — | 任务实际已取消，UI 乐观更新无需回滚 |
| 网络超时 | warning | 「请求超时」 | 单请求失败，重试 1 次后失败 |
| 5xx 后端错误 | error | 「后端服务异常」 | 触发 `emit_diagnostic_issue(level=Error, source=Api)` |
| 4xx 客户端错误 | warning | 「参数错误：{message}」 | 不重试，引导用户检查 |

#### Scenario: SSE 断开不触发 Toast

- **GIVEN** SSE `logs:status.status !== 'open' && status !== 'connecting'`
- **WHEN** `useTaskQueue` 检测到 disconnect
- **THEN** `isPaused = true` + timer 立即清除
- **AND** **不调用** toast API（silent 降级）
- **AND** StatusBar 连接状态 dot 变灰 + 文案「已断开」

#### Scenario: 队列满 503 自动重试

- **GIVEN** 客户端提交任务，API 返回 503 + `retry_after: 30`
- **WHEN** `submitTask` 拦截器处理
- **THEN** `setTimeout(retry, 30000)` 自动重试 1 次
- **AND** 第 2 次仍 503 → 弹 error toast「队列已满，请稍后重试」+ 任务保留在客户端 pending 池

#### Scenario: 任务不存在 404 静默清理

- **GIVEN** 用户点击列表项「task_abc」
- **WHEN** `GET /api/v1/tasks/abc` 返回 404
- **THEN** toast warning「任务不存在或已被删除」弹出
- **AND** `taskStore.remove(abc)` 从本地缓存移除
- **AND** `getTasks()` 自动重新调用以刷新列表

#### Scenario: 取消请求 race 乐观更新不回滚

- **GIVEN** 用户点取消，task status=`processing`
- **WHEN** `POST /api/v1/tasks/{id}/cancel` 返回 200 但 task 实际已自然完成（race）
- **THEN** UI 保持 cancelling 视觉过渡 500ms
- **AND** 接收 SSE `task.status_changed(completed)` 后覆盖显示 completed
- **AND** **不显示** toast「取消失败」（实际任务已完成）

### Requirement: REQ-TASKQUEUE-QUEUE-01 — 队列容量与并发上限

队列层强制容量上限 10000 + Worker 并发上限由配置驱动 + 优先级 FIFO 排序。

#### Scenario: 队列满 10001 返回 503

- **GIVEN** 队列已存 10000 个 pending/queued 任务
- **WHEN** 第 10001 个 `POST /api/v1/tasks` 到达
- **THEN** handler 检测 `queue.len() >= 10000`
- **AND** 响应 503 + `Retry-After: 30` + `{error: "queue_full", capacity: 10000, retry_after: 30}`

#### Scenario: 优先级 FIFO 排序入队

- **GIVEN** 队列空，3 个任务同时提交: T1(priority=3), T2(priority=10), T3(priority=5)
- **WHEN** Worker 拾取下一个任务
- **THEN** 拾取顺序: T2(10) → T3(5) → T1(3)（按 priority DESC, created_at ASC）
- **AND** 同优先级按 created_at ASC（FIFO）

#### Scenario: Worker 并发上限配置驱动

- **GIVEN** `env.TASK_WORKER_CONCURRENCY = 4`
- **WHEN** 服务启动
- **THEN** Worker pool 启动 4 个并发 worker
- **AND** 最多 4 个 task 同时 processing，超出 queued 等待
- **AND** `env.TASK_WORKER_CONCURRENCY` 缺省 → 默认 4

### Requirement: REQ-TASKQUEUE-UI-01 — 视图模式与分组渲染

queue-platform.html StatusBar view switcher 暴露 grouped/switcher/mixed 三态，每态对应不同分组逻辑。

| 视图模式 | 分组维度 | 排序 |
|---------|---------|------|
| `grouped` | 按 module（task/model/asset/diagnostic 4 组） | 组内按 priority DESC, created_at ASC |
| `switcher` | 按 status（running/queued/completed/failed 4 组） | 组内按 created_at DESC |
| `mixed` | 按 module + status 嵌套（task/running、task/queued、model/running...） | 组内按 priority DESC |

#### Scenario: grouped 视图默认渲染

- **GIVEN** 用户首次进入任务队列页面
- **WHEN** `useTaskQueueView()` 读取默认 `view = "grouped"`
- **THEN** 列表按 4 module 分组渲染（AI生成/模型训练/资产处理/诊断）
- **AND** 每个分组 header 含 module 标签 + 计数（来自 queue-platform.html 分组设计）
- **AND** 空分组（如 资产处理/诊断）显示「此分组暂无任务」

#### Scenario: 切换 switcher 视图触发持久化

- **GIVEN** 当前视图 = `grouped`
- **WHEN** 用户在 StatusBar view switcher 点「switcher」
- **THEN** `view = "switcher"` 立即生效（无防抖）
- **AND** `localStorage['aigc-task-queue-view-v1'] = "switcher"` 写入
- **AND** 列表重新分组为按 status（4 组：running/queued/completed/failed）

#### Scenario: mixed 视图二级分组

- **GIVEN** 视图 = `mixed`，任务含 task×5, model×2
- **WHEN** 渲染
- **THEN** 一级分组：task(5)、model(2)
- **AND** task 组内二级分组：running、queued、completed
- **AND** 空二级组不渲染（如 model 组无 queued 则跳过 queued 子标题）

### Requirement: REQ-TASKQUEUE-RETRY-01 — 重试策略与 DLQ 行为

失败任务自动重试 3 次（间隔 1s/5s/30s），全部失败入 DLQ，提供手动重放入口。

#### Scenario: 首次失败立即重试 1s

- **GIVEN** task 执行抛出异常，status=`processing`
- **WHEN** Worker 捕获异常
- **THEN** `task_store.transition(task_id, processing → pending)` + `retry_count = 1`
- **AND** `setTimeout(resume, 1000)` 1 秒后重新入队
- **AND** SSE `task.status_changed(pending)` 触发

#### Scenario: 重试 3 次仍失败入 DLQ

- **GIVEN** task 重试次数已达 3（`retry_count = 3`）
- **WHEN** 第 4 次执行仍失败
- **THEN** status → `failed` + INSERT INTO `tasks_dlq`
- **AND** DLQ 保留 7 天（INV-TASKQUEUE-DLQ-01，dlq_reaper 每日 03:00 扫描）
- **AND** UI 列表项移入「失败」分组（来自 tasks.html 失败段）

#### Scenario: DLQ 列表端点

- **GIVEN** DLQ 含 5 条 task
- **WHEN** 客户端请求 `GET /api/v1/tasks/dlq?limit=50`
- **THEN** 响应 200 + `{dlq: [...], total: 5}`
- **AND** 每条含 `{task_id, original_status, last_error, retry_count, dlq_at}`

#### Scenario: 手动重放 DLQ 单条

- **GIVEN** DLQ 含 task_id=`abc`，status=`failed`
- **WHEN** 用户在失败分组点「重试」（来自 tasks.html failed item 重试按钮）
- **THEN** `POST /api/v1/tasks/abc/retry` 调用
- **AND** DB DELETE FROM tasks_dlq WHERE task_id=abc + UPDATE tasks SET status=pending, retry_count=0
- **AND** 响应 200 + `{task_id: "abc", status: "pending"}`

### Requirement: REQ-TASKQUEUE-PAUSE-01 — 单任务暂停与批量暂停

单任务暂停仅作用于 processing 状态；批量暂停作用于 running + queued 全集。

#### Scenario: 单任务暂停 processing → paused

- **GIVEN** task status=`processing`，worker 正在执行
- **WHEN** 用户点任务项「暂停」按钮（来自 tasks.html 进行中 item 操作列）
- **THEN** `POST /api/v1/tasks/{id}/pause` 调用
- **AND** handler 发送 cooperative cancellation 信号到 Worker
- **AND** status → `paused`（Worker 在下一个 checkpoint 确认）
- **AND** SSE `task.status_changed(paused)` 触发

#### Scenario: 批量暂停筛选范围内的全部任务

- **GIVEN** 当前筛选 status=running，含 3 个 processing + 5 个 queued
- **WHEN** 用户点 Toolbar「批量暂停」（来自 tasks.html Toolbar）
- **THEN** `POST /api/v1/tasks:batch-pause` 调用，body `{filter: {status: "running"}}`
- **AND** handler 解析 filter 并对 3 个 processing 发送 pause 信号
- **AND** 对 5 个 queued 直接 UPDATE status=paused（无需信号）
- **AND** 响应 200 + `{paused: 8, processing_signaled: 3, queued_paused: 5}`

#### Scenario: 暂停后任务保持 SSE 订阅

- **GIVEN** task 暂停前 SSE 已订阅
- **WHEN** status → paused
- **THEN** SSE 连接保持不断开
- **AND** 用户后续点「恢复」时无需重新订阅

### Requirement: REQ-TASKQUEUE-CANCEL-01 — 取消语义与 grace period

单任务取消触发 graceful shutdown（cancelling 中间态），2s 内未响应则强制 kill。

#### Scenario: 用户取消 processing 任务 → cancelling → cancelled

- **GIVEN** task status=`processing`
- **WHEN** 用户点任务项「取消」（来自 tasks.html 进行中 item X 按钮）
- **THEN** `POST /api/v1/tasks/{id}/cancel` 调用
- **AND** 立即 status → `cancelling`（不是直接 cancelled）
- **AND** Worker 收到 cancel 信号，在最迟 2s 内确认中断
- **AND** 确认后 status → `cancelled` + SSE 推送

#### Scenario: 2s grace period 超时强制 kill

- **GIVEN** task 已进入 cancelling 状态
- **WHEN** 2s 内 Worker 未确认（handler `tokio::time::timeout(2s)` 触发）
- **THEN** 强制 SIGKILL Worker 进程
- **AND** status → `cancelled` + `cancel_reason = "grace_period_timeout"`
- **AND** 记录诊断日志：`emit_diagnostic_issue(warning, source=Scanner, "Task {id} cancel grace period timeout")`

#### Scenario: 取消 queued 任务直接 cancelled

- **GIVEN** task status=`queued`（尚未被 Worker 拾取）
- **WHEN** 用户取消
- **THEN** 直接 status → `cancelled`（无需 cancelling 中间态）
- **AND** SSE 推送 `task.status_changed(cancelled)`

### Requirement: REQ-TASKQUEUE-CONCURRENCY-01 — 并发约束与防抖策略

7 类并发操作防抖 + SSE 重连退避 + 乐观更新 snapshot/rollback。

| 操作 | 防抖策略 | 防抖时长 |
|------|---------|---------|
| Toolbar 搜索框输入 | debounce | 300ms |
| 切换 status filter pill | throttle | 立即生效（无防抖） |
| View switcher 切换 | 无防抖 | — |
| 批量操作（暂停/清除） | 互斥锁 | 同一操作进行中 disable 按钮 |
| SSE 重连 | 指数退避 | 1s → 2s → 4s → 8s（max 30s） |
| 任务控制按钮（暂停/取消/重试） | 防双击 | 100ms |
| localStorage 写入 | 防抖（合并连续写入） | 500ms |

#### Scenario: 搜索框 debounce 300ms

- **GIVEN** Toolbar 搜索框为空
- **WHEN** 用户连续输入「S」「D」「X」「L」（间隔 <300ms）
- **THEN** 前 3 次输入触发本地状态更新但不触发 API 请求
- **AND** 输入停顿 300ms 后触发 `GET /api/v1/tasks?search=SDXL`

#### Scenario: 批量操作互斥锁

- **GIVEN** 用户点「批量暂停」请求进行中
- **WHEN** 用户在请求未完成前再次点「批量暂停」
- **THEN** 第 2 次点击被忽略（按钮 `disabled` + opacity-50）
- **AND** 请求完成后恢复可点击
- **AND** 响应 `{paused: N}` 后刷新列表

#### Scenario: SSE 重连指数退避

- **GIVEN** SSE 连接断开
- **WHEN** `reconnect_sse()` 执行
- **THEN** 重试间隔: 第 1 次 1s → 第 2 次 2s → 第 3 次 4s → 第 4 次 8s → max 30s 持续重试
- **AND** 重连成功后清除退避计数器

#### Scenario: 乐观更新 snapshot/rollback

- **GIVEN** 用户点某任务项「暂停」按钮
- **WHEN** `pauseTask(id)` 调用
- **THEN** Step 1: 立即保存 `snapshot = tasks[id]` 到本地
- **AND** Step 2: UI 立即更新该任务 status 为 `paused`（乐观）
- **AND** Step 3: 后台调用 `POST /api/v1/tasks/{id}/pause`
- **AND** Step 4a: 2xx 响应 → 完成
- **AND** Step 4b: 5xx 响应 → 回滚 status 为 snapshot + toast error「暂停失败」
