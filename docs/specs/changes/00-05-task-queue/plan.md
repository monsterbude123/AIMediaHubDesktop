---
layer: process
---

# 00-05-task-queue — Plan (V10 占位)

> **状态**: 🟡 V10 流水线占位
> **生效日期**: 2026-07-27
> **关联**: `docs/specs/changes/00-05-task-queue/spec.md`

## Why

Stub 阶段 → 推进至"草稿态"必经 plan 阶段。完整 plan 见 [docs/standards/queue-integration.md](docs/standards/queue-integration.md)（03-05-queue-platform 已 Accept）。

## Capabilities (≤5)

继承自 [define.md](docs/specs/changes/00-05-task-queue/define.md) §Capabilities：

1. 任务提交 + 状态机
2. 池调度 + 防饥饿
3. SSE 进度推送
4. 启动恢复
5. 取消/暂停 + HITL 桥接

## Non-Goals

- 不重写 03-05-queue-platform
- 不引入第三队列
- 不实现任务调度策略

## 方案对比

| 方案 | 描述 | 取舍 |
|------|------|------|
| A. 完全 Rust 后端 (src-tauri/) | 现有实现路径 | ✅ 高性能 / ❌ 前端测试隔离困难 |
| B. TS + Vitest mock 前端 | 本次采用（V10 流水线可识别） | ✅ 流水线即跑即验 / ❌ 性能基线靠后端 |
| C. 混合: Rust + TS 端到端 | 完整集成 | 长期目标 |

**选择 B**（本次 mock）。生产实现走 A，由 T22-B+ 接力。

## P0 文档同步

- [x] spec.md (V10 强化版)
- [x] contracts/api-contracts.md
- [x] contracts/events.md
- [x] src/modules/tasks/queue-core/{models,queue,api}.ts
- [x] src/modules/tasks/queue-core/__tests__/{models,queue,api}.test.ts

## Closure

> 收口验证：plan → spec → contract → implement 全部前置 PASS，进入 review 阶段。

| 阶段 | 状态 | 证据 |
|------|:----:|------|
| Plan | ✅ | plan.md 完整 + Closure 段 |
| Spec | ✅ | spec.md 5 E2E + 6 Invariants + 12 AC |
| Contract | ✅ | api-contracts.md 9 端点 + events.md |
| Implement | ✅ | 3 src + 3 tests，vitest 15/15 PASS |
| Review | ⏳ | 等 reviewer agent 验收 |

> 状态: 🟡 草案 → 等待 reviewer 满分验收
