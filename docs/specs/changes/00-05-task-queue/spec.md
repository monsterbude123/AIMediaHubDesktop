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
