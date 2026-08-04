---
layer: fact
---

# 00-01-foundation — Tasks

> 状态: V10 流水线执行清单（基于 spec.md 10 REQ + 后端代码审计）
> 关联: [spec.md](spec.md)

## 任务清单

- [x] T01: REQ-01 AppShell 布局容器 — 前端 AppShell 5 区域实装（src/components/00-foundation/）
- [x] T02: REQ-02 模块切换 — 前端模块切换实装（src/shared/stores/）
- [x] T03: REQ-03 欢迎页 — 前端欢迎页实装（WelcomeContent.tsx）
- [x] T04: REQ-04 连接状态监控 — 前端连接状态实装（health check hook）
- [x] T05: REQ-05 注册表空态兜底 — 前端空态兜底实装（EmptyState 组件）
- [x] T06: REQ-06 后端 HTTP/SSE 基座（ADDED by 00-01-foundation 规划补全） — 后端 Axum + 18080 实装（lib.rs:245-377, 23/23 tests）
- [x] T07: REQ-07 统一错误体系 AppError 四级分类（ADDED） — 后端 AppError 4 级实装（utils/error.rs）
- [ ] T08: REQ-08 SQLite 数据基座 + 12 张核心表（ADDED） — 后端 SQLite 实装但表数 12→20 漂移（需更新 spec.md）
- [x] T09: REQ-09 PluginRegistry 内存模型 + DB 持久化（ADDED） — 后端 PluginRegistry 实装（services/plugin_registry.rs:110-664）
- [x] T10: REQ-10 SSE 事件广播 + EventBus 桥接（ADDED） — 后端 SSE 广播实装（api/events.rs + SseBroadcaster）
