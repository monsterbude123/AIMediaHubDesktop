---
layer: fact
---

# 00-05-task-queue — Define（骨架）

> **状态**: 🟡 Stub，原 [05-task-queue 阶段](docs/scaffold-roadmap.md) 提级重编号
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-030](docs/adr.md#adr-030) 任务队列提级
> **所属层**: 基座层（Phase 1e，非业务模块）
> **视觉源**: [`aigc-desktop-ui.design/pages/tasks.html`](../../../../aigc-desktop-ui.design/pages/tasks.html)（标题: 任务队列 — AIGC Media Hub）← ⚠️ Designer 缺失，详见 `docs/prototypes/HANDOFF-DESIGNER.md`

## Why

任务队列原本作为"业务模块"放在阶段 3，但 SSE 管道是 02-01-deepagents-infra streaming 的物理依赖——agent 必须先有异步通道。task-queue 的真正价值是平台级基础设施，不仅是业务能力。`src-tauri/src/modules/task_queue/` 已部分落地（03-05-queue-platform 项目级标准已 Accept），需要收口为基座层交付。

## Capabilities (≤5)

1. **任务提交 + 状态机** — `POST /api/v1/tasks` → 7 状态 + SSE 广播（pending → processing → completed/failed/cancelled）
2. **池调度 + 防饥饿** — aging/priority boost，worker 池并发可配
3. **SSE 进度推送** — broadcast channel → Axum SSE，5 类事件（progress/status/output/result/error）
4. **启动恢复** — processing → pending 重置，模拟崩溃后恢复
5. **取消/暂停 + HITL 桥接** — watch channel 中断，对接 08-deepagents 的 interrupt

## Non-Goals

- 不重写 03-05-queue-platform（项目级标准已 Accept，遵循即可）
- 不实现任务调度策略（保留 21 的 standard）
- 不引入第三队列（K8s/Celery）

## Design（简略）

```
POST /api/v1/tasks ─┬─→ TaskQueue (aigc_tasks 表)
                    ├─→ Worker pool (N 并发)
                    └─→ SSE broadcaster → 前端 EventSource

agent (02-01-deepagents-infra) 调用：tasks.create() → 返回 task_id
   task events → SSE ← agent.aevents()
   task.progress → 大于 5s → agent 等队列反应（不阻塞 LLM）
```

## Closure

复用 03-05-queue-platform 的 `docs/standards/queue-integration.md`。新增：`backend/src/modules/task_queue/api/v1.rs`（4 端点）+ SSE 端点。验收：1000 tasks / 4 worker / p95 <500ms。

> Capabilities: 5 | Lines: 27 | Stub phase，待 spec-writer 完整化
