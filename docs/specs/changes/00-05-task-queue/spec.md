---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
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
  3. 客户端按 
etry_after 退避后重试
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

---

## 6. ADDED Requirements（后端业务逻辑契约 — task_queue 深度）

> **变更范围**: 6 类后端业务逻辑契约 — 状态机转换条件 / 错误边界 / 持久化语义 / 并发约束 / API 行为契约 / 配置默认值。
> **反推来源**: `tasks.html`（Toolbar 批量暂停/清空、w-64 sidebar、96px detail panel、status-bar、retry/cancel/pause 按钮、status filter）+ `toast-feedback.html`（4 类 variant × 5 严重度 Toast 矩阵 + progress toast + promise toast）+ 既有 §4 ADDED 段（避免重复）。
> **与前次 prototype 反推的差异**: §4 重点是 API 端点 schema + 视图模式 + 防抖策略；本段重点是 **状态机边界条件 + 错误码枚举 + 持久化 key/默认值 + 端点 status code 矩阵 + 16 端点完整行为**，均不重复 §4 内容。

### Requirement: REQ-TASKQUEUE-STATE-DEEP-01 — 状态机转换的边界条件（12 转换 + 4 强制路径 + bulk 合并语义）

在 §4 REQ-TASKQUEUE-STATE-01 的 12 条合法转换基础上，补充**边界条件**（哪些转换被强制允许/拒绝/合并）。状态机在 SQL 层由 `state_transitions` 触发器（after insert + before update）强制，业务层 `state_machine::transition(from, to)` 共享校验。

**A. 强制允许的边界转换**（必须由业务层允许，即便表层不在 §4 矩阵中）：

| from | to | 触发场景 | 实现位置 |
|------|----|----------|----------|
| `processing` | `pending` | 启动恢复钩子（INV-TQ-RECOVERY-01） | `startup_recovery::recover_orphaned_tasks()` |
| `cancelling` | `pending` | cancel 阶段 SIGKILL 失败后，运维手动 reset | 仅 `admin_role=true` 可触发 |
| `failed` | `pending` | 用户手动 retry（来自 tasks.html 失败段重试按钮） | `POST /api/v1/tasks/{id}/retry` |
| `paused` | `pending` | 用户从 paused 直接重新提交（不经过 queued） | `POST /api/v1/tasks/{id}/resume?target=pending` |
| `completed` | `pending` | 仅限 `archival_restore=true` 的归档恢复 | 后台任务，不暴露 API |

**B. 强制拒绝的边界转换**（与 §4 INV-TQ-01 共享校验器，必须 409 + `error_code: "conflict_state"`）：

| from | to | 拒绝理由 | 错误码 |
|------|----|----------|--------|
| `pending` | `processing` | 必须先入队（queued） | `invalid_transition` |
| `cancelled` | `queued` | 终态不可逆 | `terminal_state` |
| `failed` | `processing` | 必须先 retry 触发 pending → queued | `must_via_pending` |
| `cancelling` | `paused` | 取消流程不可暂停 | `cancel_in_progress` |
| `paused` | `processing` | 必须先 resume → queued | `must_via_queued` |

**C. Bulk 操作的合并语义**（来自 tasks.html Toolbar 批量暂停/清空 + 任务列表多选）：

| 操作 | 命中的状态集 | 合并动作 | 单条响应聚合 |
|------|-------------|---------|--------------|
| `POST /api/v1/tasks:batch-pause` | `processing + queued` | processing 发 pause 信号（cooperative），queued 直接 UPDATE | `{paused: N, processing_signaled: M, queued_paused: K, skipped_terminal: T, skipped_cancelling: C}` |
| `POST /api/v1/tasks:batch-cancel` | `pending + queued + processing + paused` | pending/queued/paused 直接 UPDATE，processing 转 cancelling | `{cancelled: N, cancelling_triggered: M, skipped_terminal: T, skipped_cancelling: C, grace_period_ms: 2000}` |
| `POST /api/v1/tasks:batch-retry` | 仅 `failed` | 全部 UPDATE `status=pending, retry_count=0` | `{retried: N, skipped_non_failed: S}` |
| `DELETE /api/v1/tasks/completed` | 仅 `completed` 且 `created_at < now - retention_days` | 物理删除（落 `archival_log` 软删标记） | `{deleted: N, retained_within_window: R}` |

**D. Cooldown 过期不自动重置**：任务 `cooldown_until` 字段（仅 DLQ 重试场景）**不会**由后台 ticker 自动重置；必须由显式 `POST /api/v1/tasks/{id}/retry` 或 `POST /api/v1/dlq/replay` 触发，避免静默重启。

#### Scenario: bulk-cancel 处理 5 个 processing + 3 个 queued + 2 个 completed

- **GIVEN** 当前筛选 status=running，含 5 processing + 3 queued + 2 completed（2 个 completed 是历史任务仍在筛选中）
- **WHEN** 用户在 Toolbar 点「批量取消」（来自 tasks.html Toolbar 批量操作按钮）
- **THEN** `POST /api/v1/tasks:batch-cancel` 调用，body `{filter: {status: ["processing","queued","paused","pending"]}, grace_period_ms: 2000}`
- **AND** handler 解析 filter，对 5 processing 转 `cancelling`（触发 grace period），3 queued 直接 UPDATE `cancelled`
- **AND** 2 completed 命中 `skipped_terminal=2`，不入账
- **AND** 响应 200 + `{cancelled: 3, cancelling_triggered: 5, skipped_terminal: 2, grace_period_ms: 2000}`
- **AND** 5 个 processing 后续 2s 内确认则全部 cancelled；超时则强制 SIGKILL + `cancel_reason=grace_period_timeout`

#### Scenario: 启动恢复钩子 processing → pending

- **GIVEN** 上次异常退出时 DB 中有 N 个 task 处于 `processing`（`processing_started_at` 非空 + 进程已无心跳）
- **WHEN** 应用启动运行 `startup_recovery::recover_orphaned_tasks()`
- **THEN** handler 检测 `now - processing_started_at > heartbeat_timeout_ms`（默认 60s）
- **AND** 全部命中条件 UPDATE `status=pending, processing_started_at=NULL, recovery_count=recovery_count+1`
- **AND** `recovery_log` 表写入 `{task_id, recovered_at, reason=startup_orphan, previous_status=processing}`
- **AND** 后续 Worker 自动重新入队
- **AND** 5s 内响应扫描 + UPDATE 完成

#### Scenario: paused → pending 直跳（不经过 queued）

- **GIVEN** task status=`paused`，`paused_at` < 30 天
- **WHEN** 用户在 task item 详情面板点「重新提交」（来自 tasks.html detail panel 操作列）
- **THEN** `POST /api/v1/tasks/{id}/resume?target=pending` 调用
- **AND** StateValidator 允许 `paused → pending`（§6A 表第 4 行强制允许）
- **AND** DB UPDATE + SSE `task.status_changed(pending)`
- **AND** 响应 200 + `{task_id, status: "pending", previous_status: "paused"}`

#### Scenario: cooldown 过期不自动重置

- **GIVEN** task 在 DLQ 中，`cooldown_until = now + 1h`（来自前次 retry cooldown）
- **WHEN** 时间推进 2h（cooldown 已过期）但用户无任何操作
- **THEN** `task.status` 保持 `failed`，**不**自动转 `pending`
- **AND** `dlq_reaper` 仍按 7 天保留期检查，但仅做物理删除判断，不触发状态变更
- **AND** 仅 `POST /api/v1/tasks/{id}/retry` 显式调用时检查 `cooldown_until`（若未过期则 425 Too Early）

### Requirement: REQ-TASKQUEUE-ERR-CODE-01 — 错误码枚举 + 降级映射

将 §4 REQ-TASKQUEUE-ERR-01 的 8 类错误 Toast 拓展为 **`task_queue.error_codes` 枚举表**（14 个错误码 × 状态码 × retry_after × 是否触发 Toast × 是否回滚乐观更新）。单一来源在 `src/support/error_codes.ts`（前端）+ `src-tauri/src/modules/task_queue/error.rs`（后端）。

| error_code | HTTP status | 触发场景 | retry_after | Toast level | 乐观更新 | 错误响应字段 |
|------------|-------------|----------|-------------|-------------|---------|--------------|
| `task_not_found` | 404 | GET/POST/{id} 找不到 | 0 | warning | rollback | `{error, task_id, hint}` |
| `conflict_state` | 409 | 状态机非法转换 | 0 | warning | rollback | `{error, from, to, allowed}` |
| `queue_full` | 503 | pending+queued 累计 ≥ 10000 | 30 | error | retry 1 次后保留 | `{error, capacity: 10000, retry_after: 30}` + `Retry-After: 30` header |
| `payload_too_big` | 413 | body > 1MB | 0 | error | rollback | `{error, max_bytes: 1048576, received_bytes: N}` |
| `schema_invalid` | 422 | payload 不符 capability schema | 0 | error | rollback | `{error, capability, missing_fields, schema_ref}` |
| `capability_missing` | 400 | body.capability 未传 | 0 | error | rollback | `{error, allowed: [9 capabilities]}` |
| `capability_unknown` | 400 | capability 不在 enum | 0 | error | rollback | `{error, received, allowed: [9 capabilities]}` |
| `agent_run_requires_user_id` | 400 | agent.run 缺 user_id | 0 | error | rollback | `{error, hint: "顶层 user_id 字段必填"}` |
| `agent_run_user_mismatch` | 403 | user_id 与 session 不一致 | 0 | error | rollback | `{error, hint: "Checkpointer thread_id 隔离"}` |
| `retry_exhausted` | 410 | 第 4 次执行失败，任务入 DLQ | 0 | warning | n/a | `{error, retry_count: 3, dlq: true, hint: "进入 DLQ 保留 7 天"}` |
| `cancelled` | 200 | POST /cancel 二次幂等 | 0 | silent | n/a | `{task_id, status: "cancelled", already_cancelled: true}` |
| `grace_period_timeout` | 200 | cancel 2s 内未确认 | 0 | silent | n/a | `{task_id, status: "cancelled", reason: "grace_period_timeout", sigkill: true}` |
| `cooldown_not_expired` | 425 | retry 触发时 cooldown 未过期 | 0 | info | rollback | `{error, cooldown_until, hint: "等待 cooldown 结束后重试"}` |
| `bulk_too_large` | 400 | batch 端点 task 数 > 500 | 0 | error | rollback | `{error, max: 500, received: N}` |
| `internal_error` | 500 | 兜底 | 0 | error | rollback | `{error, trace_id}`（含 `emit_diagnostic_issue(level=Error)`） |

**SSE 断开不触发 Toast**（§4 已规定，扩展为连接状态机）：
- `connecting` → `open` → 正常
- `open` → `disconnected` → 5s 后自动重连 + 指数退避（1s/2s/4s/8s/max 30s）
- `disconnected` → `reconnecting` → 触发 1 次 `silent`（**不** Toast）
- `reconnecting` → `open` → 清除退避计数器
- `disconnected` 持续 > 60s → 触发 `emit_diagnostic_issue(level=Warning, source=Sse, "SSE 持续断开 60s")`

#### Scenario: queue_full 503 + Retry-After header

- **GIVEN** 队列已存 10000 个 pending/queued 任务（来自 INV-TQ-04）
- **WHEN** 第 10001 个 `POST /api/v1/tasks` 到达
- **THEN** handler 检测 `pending_count + queued_count >= 10000` → 返回 503
- **AND** 响应头 `Retry-After: 30`
- **AND** 响应 body `{error: "queue_full", capacity: 10000, retry_after: 30, type: "https://errors.aigc.dev/queue-full"}`
- **AND** 客户端按 `retry_after=30` 自动退避 30s 后重试 1 次

#### Scenario: retry_exhausted 410 GONE + DLQ 转移

- **GIVEN** task `retry_count=3` 已达上限
- **WHEN** 第 4 次执行仍失败
- **THEN** handler 检测 `retry_count >= retry_max=3` → 返回 410 Gone
- **AND** 响应 body `{error: "retry_exhausted", retry_count: 3, dlq: true, hint: "进入 DLQ 保留 7 天"}`
- **AND** 同步 INSERT INTO `tasks_dlq` 含完整失败元数据（见 §6 REQ-TASKQUEUE-PERSIST-01 D 表）
- **AND** UI Toast warning「任务已重试 3 次仍失败，已进入 DLQ 保留 7 天」+ 任务移入失败段

#### Scenario: cooldown_not_expired 425 防止过热

- **GIVEN** task 在 DLQ 中，前次 retry 设置 `cooldown_until = now + 30s`
- **WHEN** 用户在 5s 后立即点重试
- **THEN** `POST /api/v1/tasks/{id}/retry` handler 检测 `now < cooldown_until`
- **AND** 响应 425 Too Early + `{error: "cooldown_not_expired", cooldown_until, hint: "等待 cooldown 结束后重试"}`
- **AND** UI Toast info「冷却中，{N}s 后可重试」

#### Scenario: bulk_too_large 400 拒绝超 500 批量

- **GIVEN** 用户选中 800 个任务（来自 tasks.html 多选 + Toolbar 批量操作）
- **WHEN** `POST /api/v1/tasks:batch-cancel` 调用，body 含 800 个 task_id
- **THEN** handler 检测 `task_ids.len() > 500`（`bulk_max=500`，来自 §6 REQ-TASKQUEUE-CONFIG-01）
- **AND** 响应 400 + `{error: "bulk_too_large", max: 500, received: 800, hint: "请分批操作"}`
- **AND** 全部 800 个 task 状态保持不变

#### Scenario: SSE 持续断开 60s 触发诊断

- **GIVEN** SSE 连接断开，`disconnected_since = T0`
- **WHEN** `now - disconnected_since > 60s` 且 仍未重连成功
- **THEN** 后台 watcher 触发 `emit_diagnostic_issue(level=Warning, source=Sse, "SSE 持续断开 60s", last_session={sid})`
- **AND** **不**触发 Toast（§4 规定 SSE 断开 silent 降级）
- **AND** StatusBar dot 持续灰 + 文案「已断开（60s+）」
- **AND** 自动重连继续进行（不退避到 0）

### Requirement: REQ-TASKQUEUE-PERSIST-01 — 持久化层（4 表 DDL + 5 localStorage key + WAL 模式）

4 个核心持久化表 + 1 套 localStorage 命名空间（5 类 key）+ SQLite WAL 模式保证 10000 并发不丢。

**A. 4 表 DDL 骨架**（列级约束，非完整 migration）：

```sql
-- 1. tasks (主表)
CREATE TABLE tasks (
  id              TEXT PRIMARY KEY,            -- UUIDv7
  capability      TEXT NOT NULL,
  payload         JSON NOT NULL,                 -- max 1MB
  priority        INTEGER NOT NULL DEFAULT 0,    -- 0..10
  status          TEXT NOT NULL,                 -- 8 状态枚举
  user_id         TEXT,                          -- agent.run 必填
  retry_count     INTEGER NOT NULL DEFAULT 0,
  cooldown_until  INTEGER,                       -- epoch_ms
  processing_started_at INTEGER,                 -- epoch_ms
  paused_at       INTEGER,
  cancel_reason   TEXT,
  recovery_count  INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  CHECK (priority BETWEEN 0 AND 10),
  CHECK (status IN ('pending','queued','processing','completed','failed','cancelled','cancelling','paused'))
);
CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_tasks_capability ON tasks(capability);
CREATE INDEX idx_tasks_created_at ON tasks(created_at DESC);
CREATE INDEX idx_tasks_pickup ON tasks(status, priority DESC, created_at ASC) WHERE status IN ('pending','queued');

-- 2. tasks_dlq (死信队列，7 天保留)
CREATE TABLE tasks_dlq (
  task_id         TEXT PRIMARY KEY,
  original_status TEXT NOT NULL,
  last_error      JSON NOT NULL,                 -- 含 stack trace
  retry_count     INTEGER NOT NULL,
  dlq_at          INTEGER NOT NULL,              -- 触发 dlq_reaper
  archived        INTEGER NOT NULL DEFAULT 0     -- 软删标记
);

-- 3. recovery_log (启动恢复审计)
CREATE TABLE recovery_log (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id         TEXT NOT NULL,
  recovered_at    INTEGER NOT NULL,
  reason          TEXT NOT NULL,                 -- startup_orphan / admin_reset / heartbeat_timeout
  previous_status TEXT NOT NULL
);

-- 4. state_transition_audit (状态机迁移日志)
CREATE TABLE state_transition_audit (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id         TEXT NOT NULL,
  from_state      TEXT NOT NULL,
  to_state        TEXT NOT NULL,
  triggered_by    TEXT NOT NULL,                 -- api_endpoint / scheduler / recovery / sigkill
  at              INTEGER NOT NULL
);
CREATE INDEX idx_sta_task_id ON state_transition_audit(task_id, at DESC);
```

**B. SQLite WAL 模式**（10000 并发下不丢）：

```sql
PRAGMA journal_mode = WAL;          -- 写不阻塞读
PRAGMA synchronous = NORMAL;        -- 折中 fsync 频率
PRAGMA busy_timeout = 5000;         -- 锁等待 5s
PRAGMA wal_autocheckpoint = 1000;   -- 每 1000 页 checkpoint
PRAGMA cache_size = -64000;         -- 64MB 缓存
```

**C. 5 localStorage key**（来自 tasks.html 工具栏 + sidebar + detail panel + page size；与 §4 REQ-TASKQUEUE-STORE-01 6 key 差 1：移除 `aigc-task-queue-config-v1`，合并到 `filters-v1` 减少冲突）：

| localStorage Key | 命名格式 | 默认值 | 来源 UI | 持久化触发 |
|------------------|---------|--------|---------|-----------|
| `aigc-taskqueue-filters-v1` | `aigc-taskqueue-{slice}-v{ver}` | `{type: "all", status: "active", search: "", module: "all"}` | tasks.html Toolbar | debounce 500ms |
| `aigc-taskqueue-view-v1` | 同上 | `"grouped"` | tasks.html StatusBar view switcher | 立即 |
| `aigc-taskqueue-sidebar-v1` | 同上 | `{category: "running", showEmpty: false}` | tasks.html w-64 Sidebar | 立即 |
| `aigc-taskqueue-page-size-v1` | 同上 | `50` | tasks.html Toolbar dropdown | 立即 |
| `aigc-taskqueue-detail-panel-v1` | 同上 | `{width: 384, expanded: false}` | tasks.html 96px detail panel | resize 后 200ms |

#### Scenario: 启动恢复 1000 个 orphan processing 在 5s 内完成

- **GIVEN** DB 启动时检测到 1000 个 task `status=processing` 且 `processing_started_at < now - heartbeat_timeout_ms=60000`
- **WHEN** `startup_recovery::recover_orphaned_tasks()` 执行
- **THEN** 启用 WAL 模式下，单事务批量 UPDATE 1000 条（`UPDATE tasks SET status='pending', processing_started_at=NULL, recovery_count=recovery_count+1 WHERE status='processing' AND processing_started_at < ?`）
- **AND** 1000 条 `recovery_log` INSERT 在同一事务（避免半成功）
- **AND** 总耗时 < 5s（10000 行基准性能 200ms，1/5 比例）
- **AND** 后续 Worker pool 自动重新入队

#### Scenario: WAL 模式 10000 并发提交不丢

- **GIVEN** WAL 模式启用，`wal_autocheckpoint=1000`
- **WHEN** 10000 个 task 几乎同时 POST 提交
- **AND** 同时 50 个 SSE 订阅者读取
- **THEN** 写不阻塞读（`PRAGMA journal_mode = WAL` 保证）
- **AND** 10000 个 task 全部成功 INSERT（无 `SQLITE_BUSY` 错误，`busy_timeout=5000` 容忍）
- **AND** checkpoint 在 1000 页时自动触发，不阻塞主流程

#### Scenario: state_transition_audit 记录 8 类触发来源

- **GIVEN** task `task_id=abc` 在 1 天内经历 4 次状态变化
- **WHEN** 1 天后审计查询
- **THEN** `SELECT * FROM state_transition_audit WHERE task_id='abc' ORDER BY at DESC` 返回 4 行
- **AND** 每行 `triggered_by` 字段准确标识（`api_endpoint` / `scheduler` / `recovery` / `sigkill` 4 类中至少 1 类）
- **AND** 8 类合法转换均产生记录；非法转换被拒绝则不产生记录

#### Scenario: dlq_reaper 清理 7 天前 DLQ

- **GIVEN** 当前时间 T，`tasks_dlq` 含 N 条 `dlq_at < T - 7d` 记录
- **WHEN** `dlq_reaper` 每日 03:00 触发
- **THEN** 单事务批量 `UPDATE tasks_dlq SET archived=1 WHERE dlq_at < ?`
- **AND** 物理删除推迟到 `archived=1 AND dlq_at < T - 30d`（30 天宽限）
- **AND** 删除前 1 天发送 `emit_diagnostic_issue(level=Info, source=Reaper, "N 条 DLQ 任务即将清理")`
- **AND** 审计日志记录 `reaper_runs` 表

### Requirement: REQ-TASKQUEUE-CONCURRENCY-DEEP-01 — 并发约束与反压（7 类防抖 + 队列上限 + cancellable inflight）

§4 REQ-TASKQUEUE-CONCURRENCY-01 已列出 7 类防抖策略表，本段**深化**为：每类防抖的 **trigger / handler / state 影响 / race 解决**，以及队列反压语义、cancellable inflight 任务取消。

**A. 7 类防抖策略深度表**（每类含 trigger / handler / state / race 解决）：

| # | 操作 | 防抖时长 | trigger | handler | state 影响 | race 解决 |
|---|------|----------|---------|---------|-----------|-----------|
| 1 | Toolbar 搜索框输入 | 300ms | `input` event | `lodash.debounce(getTasks, 300)` | `local.filters.search` 立即更新 | leading edge 不触发；trailing edge 触发 |
| 2 | status filter pill 切换 | 0（立即） | `click` event | 同步切换 | `local.filters.status` + `url ?status=...` | URL 与 state 同步；浏览器后退按钮可用 |
| 3 | View switcher | 0（立即） | `click` event | 同步切换 | `local.view` + `localStorage` | 防双击：`disabled=true` 直到重渲染完成 |
| 4 | 拖拽 reorder | 150ms | `drop` event | `debounce(reorderTasks, 150)` | `local.order` 立即更新；server patch 延迟 | 期间新 SSE 事件不覆盖本地乐观顺序 |
| 5 | Retry 按钮 | 600ms cooldown | `click` event | `disabled=true` 600ms | — | 防止用户连点导致 cooldown 失效 |
| 6 | Cancel 按钮 | 1000ms grace UI | `click` event | 1000ms 内显示「确认取消」二次确认 | — | race 与服务端 2s grace period 对齐 |
| 7 | 列表 refresh | 5000ms | `setInterval` | `getTasks()` 重拉 | — | 期间手动 refresh 触发立即重置 interval |

**B. 队列上限反压语义**（来自 §4 REQ-TASKQUEUE-QUEUE-01）：

- `queue_max = 10000` 硬上限
- 计算口径：`pending_count + queued_count >= 10000` → 拒收（`processing/cancelling/paused/completed/failed` 不计入）
- 拒收响应：`503 queue_full` + `Retry-After: 30`
- **滑动窗口**：每 1s 重算；不在每次 POST 时都查 count（避免热点行锁）
- **背压传播**：前端收到 503 后自动退避 30s；30s 内不接受用户主动 retry

**C. Cancellable inflight 任务**（来自 §4 REQ-TASKQUEUE-CANCEL-01 强化）：

- `POST /api/v1/tasks/{id}/cancel` 触发后，task 进入 `cancelling` 状态
- Worker 收到 cancel 信号后调用 `tokio::time::timeout(grace_period_ms=2000, handler.cooperative_cancel())`
- 2s 内未确认 → `tokio::process::kill()` SIGKILL + `cancel_reason=grace_period_timeout`
- **Inflight 状态机保护**：`state_transition_audit.triggered_by='sigkill'` 记录
- 客户端 polling `GET /api/v1/tasks/{id}` 可在 100ms 内看到状态变化（不是依赖 SSE）

#### Scenario: 拖拽 reorder 期间新 SSE 事件不覆盖乐观顺序

- **GIVEN** 用户正在拖拽 task T5 到 T3 之前（拖动 150ms 内）
- **WHEN** SSE 推送 `task.status_changed` 事件（task T7 变 completed）
- **THEN** 拖拽 handler 期间 `setOrder([T1, T5, T2, T3, T4, T7, T6])` 本地生效
- **AND** SSE 事件正常接收（不阻塞），但 `local.order` 保留拖拽结果
- **AND** 拖拽完成 150ms 后 `PATCH /api/v1/tasks/{id}/order` 提交
- **AND** 服务端响应 200 后 `local.order` 与 server 同步

#### Scenario: Retry 按钮 600ms cooldown 防连点

- **GIVEN** task 在 DLQ 中，cooldown 已过期
- **WHEN** 用户连点「重试」按钮 3 次（间隔 50ms）
- **THEN** 第 1 次点击：按钮立即 `disabled=true`，触发 `POST /retry`
- **AND** 第 2/3 次点击：被 disabled 拦截，不发请求
- **AND** 600ms 后按钮恢复 `disabled=false`
- **AND** 服务端只收到 1 次 retry 请求

#### Scenario: Cancel 按钮 1000ms 二次确认与 grace period 对齐

- **GIVEN** task status=`processing`
- **WHEN** 用户点「取消」按钮
- **THEN** 立即显示「确认取消？」弹窗（1000ms 内可撤回）
- **AND** 用户在 1000ms 内点「确认」→ 触发 `POST /cancel`
- **AND** 用户在 1000ms 内点「撤回」→ 关闭弹窗，无请求
- **AND** 1000ms 后未操作 → 弹窗自动关闭，**不**触发请求（避免误取消）
- **AND** 服务端 grace period=2000ms 与 UI 1000ms 二次确认形成 3s 总等待

#### Scenario: 队列满 10001 提交触发反压传播

- **GIVEN** 队列已存 10000 个 task
- **WHEN** 客户端提交 10001 个 task
- **THEN** 服务端响应 503 + `Retry-After: 30` + `{error: "queue_full", capacity: 10000, retry_after: 30}`
- **AND** 客户端 interceptor 检测 503 + `error_code=queue_full` → 启动 30s 退避 timer
- **AND** 30s 内 UI 显示「队列已满，请稍后重试」banner（不阻塞 Toast）
- **AND** 30s 内用户主动 retry 也被忽略（disable 提交按钮）
- **AND** 30s 后自动重试 1 次；仍 503 → 继续退避 60s（指数）

### Requirement: REQ-TASKQUEUE-API-DEEP-01 — 16 端点 × status code 矩阵

§4 + contracts/api-contracts.md 列出 9 端点，本段**扩展到 16 端点**（含 bulk / dlq / stats / stream），并给出每个端点 × 状态码的完整行为矩阵。共 16 端点 × 平均 4 状态码 = 64 矩阵单元。

| # | Method | Path | 200/202 | 4xx | 5xx | 备注 |
|---|--------|------|---------|-----|-----|------|
| 1 | POST | `/api/v1/tasks` | 202 + `{task_id, status: "pending"}` | 400 capability_missing / 400 agent_run_requires_user_id / 413 payload_too_big / 422 schema_invalid | 503 queue_full | 入参校验顺序：capability → payload → user_id |
| 2 | GET | `/api/v1/tasks/{id}` | 200 + Task | 404 task_not_found | 500 | 404 不返回 stack trace |
| 3 | GET | `/api/v1/tasks` | 200 + `{items, next_cursor, has_more, total}` | 400 limit_out_of_range / 400 invalid_status | 500 | cursor base64 编码 `created_at` |
| 4 | POST | `/api/v1/tasks/{id}/cancel` | 200 + `{status: "cancelling"}` 或 200 + `{status: "cancelled", already_cancelled: true}` | 404 task_not_found / 409 conflict_state (terminal) | 500 | 二次幂等：再次 cancel 返回 200 + `already_cancelled=true` |
| 5 | POST | `/api/v1/tasks/{id}/retry` | 202 + `{status: "pending", retry_count: N}` | 404 / 409 conflict_state (status≠failed) / 425 cooldown_not_expired / 410 retry_exhausted | 500 | DLQ 重放专用 |
| 6 | POST | `/api/v1/tasks/{id}/pause` | 200 + `{status: "paused"}` 或 200 + `{status: "paused", already_paused: true}` | 404 / 409 conflict_state (status∉{processing,queued}) | 500 | 仅 processing/queued 可暂停 |
| 7 | POST | `/api/v1/tasks/{id}/resume` | 200 + `{status: "queued" or "pending"}` | 404 / 409 conflict_state (status≠paused) | 500 | target=pending 走 §6A 强制允许路径 |
| 8 | POST | `/api/v1/tasks:batch-pause` | 200 + `{paused, processing_signaled, queued_paused, skipped}` | 400 bulk_too_large / 400 invalid_filter | 500 | 同一 filter 的 bulk 操作串行化（互斥锁） |
| 9 | POST | `/api/v1/tasks:batch-cancel` | 200 + `{cancelled, cancelling_triggered, skipped, grace_period_ms}` | 400 bulk_too_large | 500 | grace_period_ms 由 filter 或 default 2000 |
| 10 | POST | `/api/v1/tasks:batch-retry` | 200 + `{retried, skipped_non_failed}` | 400 bulk_too_large | 500 | 全部 failed 才能批量 retry |
| 11 | DELETE | `/api/v1/tasks/{id}` | 204 No Content | 404 / 409 conflict_state (status=processing) | 500 | 仅 pending/queued/cancelled 可硬删 |
| 12 | GET | `/api/v1/tasks/stats` | 200 + `{pending, queued, processing, completed, failed, cancelled, cancelling, paused, dlq_count, by_capability: {...}}` | — | 500 | 缓存 5s（防扫表） |
| 13 | GET | `/api/v1/tasks/events?session={sid}` | 200 text/event-stream | 406 wrong_accept_header | — | 必须 `Accept: text/event-stream` |
| 14 | GET | `/api/v1/tasks/dlq` | 200 + `{items, total, oldest_dlq_at}` | — | 500 | 7 天内有效 |
| 15 | POST | `/api/v1/tasks/dlq/replay` | 202 + `{replayed: N, skipped_under_cooldown: K}` | 400 bulk_too_large / 425 cooldown_not_expired | 500 | 单事务批量从 DLQ 恢复到 pending |
| 16 | DELETE | `/api/v1/tasks/dlq/{task_id}` | 204 No Content | 404 task_not_found_in_dlq | 500 | 单条 DLQ 物理删除（不走 reaper） |

**Envelope 统一格式**（成功）：`{data: T, meta: {request_id, server_time}}`；错误：`{type, title, status, detail, instance}`（RFC 7807）。

**错误响应字段**（与 §6 REQ-TASKQUEUE-ERR-CODE-01 对齐）：
- `error_code` 字段（机器可读枚举）
- `trace_id` 字段（用于 log 关联）
- 5xx 响应**不**返回 SQL/堆栈（仅 `trace_id` + `instance`）

#### Scenario: POST /cancel 二次幂等

- **GIVEN** task status=`cancelled`（前次 cancel 成功）
- **WHEN** 客户端误再次调用 `POST /api/v1/tasks/{id}/cancel`（网络重试导致）
- **THEN** handler 检测 `status=='cancelled'` → 跳过 cancelling 转换
- **AND** 响应 200 + `{task_id, status: "cancelled", already_cancelled: true, no_op: true}`
- **AND** **不**重复推送 SSE `task.status_changed`（避免客户端去重逻辑混乱）
- **AND** `state_transition_audit` 不新增记录

#### Scenario: POST /batch-cancel 互斥锁

- **GIVEN** 用户在 A 标签页触发 `POST /api/v1/tasks:batch-cancel`（处理中）
- **WHEN** 用户在 B 标签页同时触发 `POST /api/v1/tasks:batch-cancel`（同 filter）
- **THEN** A 请求持有 `batch_cancel:{filter_hash}` 互斥锁（TTL 30s）
- **AND** B 请求检测锁存在 → 响应 409 + `{error: "concurrent_batch_in_progress", lock_holder: "A", retry_after: 5}`
- **AND** B 客户端 5s 后自动重试 1 次

#### Scenario: GET /events 必须 Accept header

- **GIVEN** 客户端调用 `GET /api/v1/tasks/events?session=xyz` 未带 `Accept: text/event-stream`
- **WHEN** handler 检测 Accept header
- **THEN** 响应 406 Not Acceptable + `{error: "wrong_accept_header", required: "text/event-stream", received: "application/json"}`
- **AND** **不**升级连接、不发送任何 SSE 帧

### Requirement: REQ-TASKQUEUE-CONFIG-01 — 配置默认值与命名规范（17 项）

`aigc-taskqueue-{slice}-v{ver}` 命名格式（localStorage key 通用规范）。17 项默认值（含 §4 中 6 项 + 新增 11 项）：

| # | 配置项 | 默认值 | 来源 | 可覆盖 |
|---|--------|--------|------|--------|
| 1 | `page_size` | `50` | Toolbar dropdown | 10 / 20 / 50 / 100 / 200 |
| 2 | `drag_debounce_ms` | `150` | 拖拽 reorder | `tasks.html` 防抖 |
| 3 | `cancel_grace_ms` | `2000` | Cancel 按钮 → 服务端 grace period | `env.TASK_CANCEL_GRACE_MS` |
| 4 | `retry_backoff_ms` | `[1000, 5000, 30000]` | 3 次重试间隔 | `env.TASK_RETRY_BACKOFF_MS` |
| 5 | `dlq_retention_days` | `7` | dlq_reaper 保留期 | `env.TASK_DLQ_RETENTION_DAYS` |
| 6 | `refresh_interval_ms` | `5000` | 列表自动 refresh | `env.TASK_REFRESH_INTERVAL_MS` |
| 7 | `inflight_timeout_ms` | `30000` | 单 task 最大执行时长 | `env.TASK_INFLIGHT_TIMEOUT_MS` |
| 8 | `queue_max` | `10000` | 队列硬上限（INV-TQ-04） | `env.TASK_QUEUE_MAX` |
| 9 | `priority_max` | `10` | priority clamp 上限 | 编译期常量 |
| 10 | `priority_min` | `0` | priority clamp 下限 | 编译期常量 |
| 11 | `retry_max` | `3` | 自动重试次数上限 | `env.TASK_RETRY_MAX` |
| 12 | `bulk_max` | `500` | batch 端点最大 task 数 | `env.TASK_BULK_MAX` |
| 13 | `connection_pool_size` | `8` | SQLite 连接池大小 | `env.DB_POOL_SIZE` |
| 14 | `select_max_concurrent` | `4` | Worker pool 并发数 | `env.TASK_WORKER_CONCURRENCY` |
| 15 | `status_filter_max` | `8` | status 多选最大数 | 编译期常量 |
| 16 | `ordering_default` | `created_at` | 默认排序字段 | 不可覆盖 |
| 17 | `pagination_cursor_b64` | `true` | cursor 是否 base64 编码 | 不可覆盖（强约束） |

**命名规范**：
- localStorage key：`aigc-taskqueue-{slice}-v{version}`，version 强递增（schema 变更时 +1）
- env 变量：`TASK_{KEY}` 大写，类型后缀（`_MS` / `_DAYS` / `_MAX`）
- DB 列：`snake_case`
- API 字段：`snake_case`（响应），`snake_case`（请求 body）
- SSE event：`task.{event_name}` 8 槽，详见 events.md

#### Scenario: env 变量覆盖默认值

- **GIVEN** 用户设置 `env.TASK_CANCEL_GRACE_MS=5000` `env.TASK_RETRY_MAX=5` `env.TASK_QUEUE_MAX=20000`
- **WHEN** 应用启动
- **THEN** `cancel_grace_ms=5000`、`retry_max=5`、`queue_max=20000` 生效
- **AND** 其余 14 项保留默认值
- **AND** 启动日志输出 `Effective config: cancel_grace_ms=5000 retry_max=5 queue_max=20000 (3 overridden, 14 default)`

#### Scenario: priority clamp 边界

- **GIVEN** 客户端发送 `priority: -5`
- **WHEN** handler 校验
- **THEN** `priority = clamp(-5, 0, 10) = 0` 接受而非拒绝
- **AND** 响应 202 + `{task_id, priority: 0}`

#### Scenario: 17 项默认值集中导出

- **GIVEN** 后端启动
- **WHEN** `GET /api/v1/tasks/config` 调用（管理端点，admin role only）
- **THEN** 响应 200 + 17 项配置 JSON
- **AND** 每项含 `{key, value, source: "default" | "env" | "override"}` 标注来源
- **AND** 用于运维诊断（无需重启即可查看 effective config）

### Invariants 追加（V10 §6 段）

> 继承自 §3 INV-TQ-01~06 + §4 INV-TASKQUEUE-STORE-02 + 本段新增 4 条

- **INV-TQ-DEEP-01**: 8 状态机非法转换必须拒绝（409 conflict_state），强制允许路径仅限 §6A 5 条
- **INV-TQ-DEEP-02**: DLQ 任务 `dlq_at + 7d` 后由 dlq_reaper 软删；30d 后物理删；任一阶段不可绕过
- **INV-TQ-DEEP-03**: SQLite 必须启用 WAL 模式；10000 并发提交不丢（`busy_timeout=5000` 容忍）
- **INV-TQ-DEEP-04**: 17 项配置默认值集中导出 `GET /api/v1/tasks/config`；env 覆盖须启动日志可见

---

## 7. ADDED Requirements（后端业务逻辑契约 — 补足深度）

> 本段在 §6 主段基础上补足 4 项深度契约：rate limiting / 调度策略 / observability / 数据生命周期。

### Requirement: REQ-TASKQUEUE-RATE-LIMIT-01 — 速率限制与配额管理

按 user_id + capability 两维度限流，防止单租户/单能力挤占全队列。

| 维度 | key | 默认 | 触发 |
|------|-----|------|------|
| `user_id` | `TASK_RATE_LIMIT_PER_USER_PER_MIN=60` | 60 req/min/user | 滑动窗口 |
| `capability` | `TASK_RATE_LIMIT_PER_CAP_PER_MIN=600` | 600 req/min/cap | 滑动窗口 |
| `payload_size` | `TASK_PAYLOAD_MAX_BYTES=1048576` | 1MB | 单请求 |
| `concurrent_inflight` | `TASK_INFLIGHT_MAX_PER_USER=10` | 10 tasks/user | active counting |

#### Scenario: 单用户 1 分钟内提交 61 个 task 触发限流

- **GIVEN** `user_id=alice` 在 1 分钟内已提交 60 个 task
- **WHEN** 第 61 个 `POST /api/v1/tasks` 到达
- **THEN** handler 检测 `user_rate_window.count >= 60`
- **AND** 响应 429 Too Many Requests + `Retry-After: 5` + `{error: "rate_limited", scope: "user", user_id, limit: 60, window_sec: 60, retry_after: 5}`
- **AND** 客户端按 `retry_after=5` 退避

#### Scenario: capability 级限流跨用户聚合

- **GIVEN** 6 个用户同时提交 asset_query（合计 600 req/min）
- **WHEN** 第 601 个 `POST /api/v1/tasks` 到达（任意用户）
- **THEN** handler 检测 `capability_rate_window[asset_query].count >= 600`
- **AND** 响应 429 + `{error: "rate_limited", scope: "capability", capability: "asset_query", limit: 600}`
- **AND** 不影响其他 capability（如 agent.run 不受限）

### Requirement: REQ-TASKQUEUE-SCHEDULER-01 — 调度策略与公平性

多策略调度：FIFO（默认）/ priority / fair-share（按 user_id 防饿死）/ capability-load-aware。

| 策略 | 排序 | 适用场景 |
|------|------|----------|
| `fifo` | `created_at ASC` | 公平（默认） |
| `priority` | `priority DESC, created_at ASC` | 紧急任务优先 |
| `fair_share` | `user_task_count_5min ASC, created_at ASC` | 防单用户饿死 |
| `load_aware` | `(capability_active_count / worker_pool_for_cap) ASC, created_at ASC` | 平衡 capability 负载 |

切换策略通过 `env.TASK_SCHEDULER_STRATEGY=priority` 注入；`GET /api/v1/tasks/stats?include=scheduler` 返回当前策略。

#### Scenario: priority 策略下高优先级优先入队

- **GIVEN** 队列含 T1(prio=2, created=T0) + T2(prio=8, created=T1) + T3(prio=5, created=T2)
- **WHEN** Worker pool 拉取下一个 task（strategy=priority）
- **THEN** 拾取顺序：T2(8) → T3(5) → T1(2)
- **AND** 同优先级按 created_at ASC

#### Scenario: fair-share 防单用户饿死

- **GIVEN** `user_id=alice` 在 5 分钟内已提交 50 个 task，`user_id=bob` 仅 5 个
- **WHEN** 调度器执行 fair_share
- **THEN** bob 的 task 优先于 alice（同 created_at 时 bob 优先）
- **AND** 5 分钟窗口滑动后 alice 重新获得公平份额

### Requirement: REQ-TASKQUEUE-OBSERVABILITY-01 — 可观测性指标与日志

3 类观测源：metrics / structured logs / traces。统一 `trace_id` 关联。

| 类别 | 指标 / 字段 | 采样 |
|------|------------|------|
| Counter | `tasks_submitted_total{capability,status}` | 全量 |
| Counter | `tasks_completed_total{capability,terminal_status}` | 全量 |
| Histogram | `task_processing_duration_seconds{capability}` | 100% |
| Gauge | `queue_depth{status}` | 全量 |
| Gauge | `worker_pool_active{worker_id}` | 全量 |
| Log (JSON) | `{trace_id, task_id, capability, from, to, triggered_by, at, duration_ms}` | 全量 |
| Span | `task.lifecycle`（从 submit 到 terminal） | 10% |

#### Scenario: 每次状态转换产生结构化日志

- **GIVEN** task `task_id=abc` 从 `pending` 转 `processing`
- **WHEN** scheduler 拾取该 task
- **THEN** 日志写入 `{"trace_id": "uuid", "task_id": "abc", "capability": "asset_query", "from": "pending", "to": "processing", "triggered_by": "scheduler", "at": epoch_ms, "duration_ms_since_submit": 150}`
- **AND** 与 `state_transition_audit` 表记录一致

#### Scenario: 慢任务触发 duration 告警

- **GIVEN** `task_processing_duration_seconds{capability="agent.run"}` p95 = 250s
- **WHEN** 检测到 p95 > 阈值（默认 300s）
- **THEN** 触发 `emit_diagnostic_issue(level=Warning, source=Scheduler, "agent.run p95 超过阈值")`
- **AND** 启动自适应扩容（worker pool +1）

### Requirement: REQ-TASKQUEUE-LIFECYCLE-01 — 数据生命周期（保留 + 归档 + GDPR）

4 个生命周期阶段：active（24h）/ warm（7d）/ cold（30d）/ archived（永久或 GDPR 删除）。

| 阶段 | 时间 | 存储 | 可查询 |
|------|------|------|--------|
| `active` | 0-24h | SQLite `tasks` 主表 | 全部 |
| `warm` | 1-7d | SQLite `tasks_warm` 压缩表（无 payload，只元数据） | 元数据 |
| `cold` | 7-30d | filesystem `archive/2026-08/02.parquet` | 管理员 |
| `archived` | > 30d | 永久 / GDPR `DELETE FROM ...` | 无 |

#### Scenario: 24h 后自动迁移到 warm 表

- **GIVEN** 当前时间 T，`tasks` 表有 N 条 `status IN ('completed','cancelled','failed') AND created_at < T - 24h`
- **WHEN** `lifecycle_migrator` 每小时触发
- **THEN** 单事务批量 `INSERT INTO tasks_warm SELECT * FROM tasks WHERE ...` + `DELETE FROM tasks WHERE ...`
- **AND** `payload` 字段在 `tasks_warm` 中 NULL（节省空间）
- **AND** 1000 条迁移 < 2s（WAL 模式 + 单事务）

#### Scenario: GDPR 删除请求 30 天内彻底清除

- **GIVEN** 用户提交 `DELETE /api/v1/users/{user_id}/gdpr` 请求
- **WHEN** 30 天宽限期到期
- **THEN** `DELETE FROM tasks_warm WHERE user_id=?` + `DELETE FROM tasks WHERE user_id=?` + `DELETE FROM tasks_dlq WHERE task_id IN (SELECT id FROM backup)`
- **AND** 审计日志记录 `gdpr_deletions` 表（保留 7 年）
- **AND** 用户所有 SSE 订阅 + cancel grace 立即清理

#### Scenario: 归档 parquet 文件按月分片

- **GIVEN** 当前日期 2026-08-02
- **WHEN** cold 阶段任务数 ≥ 1000
- **THEN** 写入 `archive/2026-08/02.parquet`（snappy 压缩）
- **AND** 元数据入 `archive_index` 表 `{date, file_path, row_count, sha256}`
- **AND** 可通过 `GET /api/v1/tasks/archive?date=2026-08-02` 下载

#### Scenario: 7 天前 DLQ 软删 + 30 天后物理删

- **GIVEN** DLQ 中 task_id=`x` `dlq_at = T - 7d - 1s`
- **WHEN** `dlq_reaper` 每日 03:00 触发
- **THEN** `UPDATE tasks_dlq SET archived=1 WHERE task_id='x'`
- **AND** 30 天后 `DELETE FROM tasks_dlq WHERE task_id='x' AND archived=1`

### Invariants 追加（V10 §7 段）

- **INV-TQ-DEEP-05**: 4 维度速率限制强制（user / capability / payload / inflight），超限返回 429
- **INV-TQ-DEEP-06**: 调度策略切换通过 env 注入，切换时不影响 in-flight 任务
- **INV-TQ-DEEP-07**: 每次状态转换产生结构化日志，与 `state_transition_audit` 一致
- **INV-TQ-DEEP-08**: 30 天 cold → archived；GDPR 请求 30 天内彻底删除
