# Event Contracts Patch: 03-default-asset-mount

> **Change**: 03-default-asset-mount | **类型**: [ADDITIVE] 增量 — 对 02-asset-management 的补充  
> **父契约**: [02-asset-management/contracts/events.md](../../02-asset-management/contracts/events.md)  
> **阶段**: contract | **日期**: 2026-07-06

---

## 无新事件类型

本变更**不引入新的事件类型**。原因如下：

| 行为 | 复用事件 | 说明 |
|------|----------|------|
| `init_default_mount()` 创建默认挂载点 | `mount:created`（已有） | 默认挂载点的创建与普通挂载点使用相同的 `StorageMountService`，自动 emit `mount:created` 事件。前端通过该事件的 `is_default` 字段（由 `StorageMountDetail` 携带）区分默认/普通挂载点 |
| 默认挂载点被编辑（PUT） | `mount:updated`（已有） | 复用已有事件 |
| 默认挂载点删除被阻止 | **无事件** | 403 响应直接返回给调用方，不经过事件系统 |

### 前端事件消费说明

前端订阅 `mount:created` 事件时，可通过 payload 中的 `is_default` 字段判断是否需要渲染「默认」badge：

```typescript
// src/shared/events.ts — 无需修改，已有 CustomEvent 桥接自动携带 is_default
window.addEventListener('mount:created', (e: CustomEvent<StorageMountDetail>) => {
  if (e.detail.is_default) {
    // 渲染默认 badge
  }
});
```

### SSE 事件

本变更不修改 `GET /api/v1/assets/stream` SSE 端点。扫描进度事件（`scan:progress` / `scan:completed` 等）对默认挂载点和普通挂载点的行为完全一致。

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | [ADDITIVE] 初始版本 — 声明无新事件类型，复用 mount:created/mount:updated |
