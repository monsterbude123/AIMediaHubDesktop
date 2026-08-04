---
layer: fact
---

# 00-05-task-queue 事件契约

> 来源: fullstack4TraeV10 流水线 · Contract-Writer 阶段产出
> 关联: api-contracts.md §3.8

## 5 类事件

| Event Name | 触发时机 | Payload |
|------------|----------|---------|
| `task.created` | 任务进入队列（pending） | `{task_id, capability, created_at}` |
| `task.status_changed` | 状态机迁移 | `{task_id, from, to, at}` |
| `task.progress` | 进度更新（采样 1Hz） | `{task_id, progress, at}` |
| `task.output` | 流式输出片段 | `{task_id, chunk, at}` |
| `task.done` | 终态（completed/failed/cancelled） | `{task_id, status, result?, error?, at}` |

## 命名空间

32 事件命名空间 = 4 module × 8 events

`task.*` 前缀占 8 槽：created / status_changed / progress / output / done / error / retry / cancelled

## EVENT_ALIAS 桥接

camelCase ↔ snake_case 双向映射：

- `task.statusChanged` ↔ `task.status_changed`
- `task.createdAt` ↔ `task.created_at`

## 投递保证

- 至少一次（at-least-once）
- 客户端去重 responsibility（client-side dedup by task_id + event_name）
- 服务端保留 last-event-id 断点续传
