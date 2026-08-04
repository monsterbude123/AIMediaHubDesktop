---
layer: fact
---

# 03-05-queue-platform — 设计决策

## 决策 1：GenericTask 泛型设计

**决策**：`GenericTask<TaskKind, TaskPayload>` 联合类型，4 种差异化 Payload。

**理由**：
- 统一任务骨架避免 4 套独立的 CRUD 逻辑
- TaskKind 作为 discriminated union 的 discriminant，TypeScript 可做 exhaustiveness check
- 差异化 Payload 按需扩展，不污染通用字段

---

## 决策 2：4 module × 5 端点结构

**决策**：`/api/{module}/tasks` 路由模式，module ∈ {task, model, asset, diagnostic}。

**理由**：
- RESTful 命名空间隔离，避免路由冲突
- 每个 module 的 handler 独立注册，便于按模块开关功能
- 单任务操作（cancel/retry/pause/clear）作为子资源挂在任务 ID 下

---

## 决策 3：32 SSE 事件 + 聚合流

**决策**：4 module × 8 事件 = 32 事件，通过单一 `GET /api/tasks/stream` 聚合推送。

**理由**：
- 前端只需维护一个 EventSource 连接，减少连接开销
- 事件类型字段区分 module 和事件类型，前端按需过滤
- 聚合流降低服务端 SSE 连接管理复杂度

---

## 决策 4：camelCase 主格式 + snake_case 兼容别名

**决策**：SSE 事件名主用 camelCase，同时推送 snake_case 别名。

**理由**：
- camelCase 与前端 JS/TS 生态一致
- snake_case 别名兼容 Python/Rust 后端消费方
- 双格式推送仅在事件名字段，payload 结构不变，开销可忽略

---

## 决策 5：双 Store 拆分（数据 vs 视图状态）

**决策**：`useQueueStore` 管任务数据，`useTaskPlatformSortStore` 管排序/过滤并 localStorage 持久化。

**理由**：
- 数据与视图关注点分离，单一 Store 过大导致不必要的 re-render
- 排序/过滤偏好需持久化，任务数据不需（每次从 SSE/API 重建）
- 乐观更新 snapshot/rollback 仅在数据 Store 中实现，不影响排序 Store

---

## 决策 6：3 种视图模式（grouped/switcher/mixed）

**决策**：提供三种队列视图模式，用户可在 UI 中切换。

**理由**：
- grouped：适合同时监控多个模块，减少切换操作
- switcher：适合专注单一模块，减少视觉干扰
- mixed：适合快速浏览全部任务（按时间排序），不关心模块归属
- 三种模式覆盖不同使用场景，不强制用户适应单一视图

---

## 决策 7：mock-first + contract test 优先

**决策**：后端未 Accept 前使用 mock 数据；contract test 优先使用 mock。

**理由**：
- 前端可独立开发，不阻塞在后端接口上
- contract test 使用 mock 确保契约稳定性，不受后端临时数据影响
- 后端就绪后切换为真实端点只需修改 base URL
