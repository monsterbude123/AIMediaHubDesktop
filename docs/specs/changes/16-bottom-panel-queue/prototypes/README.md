# Prototypes — 16-bottom-panel-queue

> **对应 Spec**: [`docs/specs/changes/16-bottom-panel-queue/specs/queue-view/spec.md`](../specs/queue-view/spec.md)
> **复用主原型**: [`docs/specs/changes/10-app-shell/prototypes/bottom-panel.md`](../../10-app-shell/prototypes/bottom-panel.md) **图 4（队列 Tab — 任务队列列表）**

## 文件清单

| 文件 | 用途 | 类型 | 对应 Spec Scenario |
|------|------|------|-------------------|
| [`queue-view.md`](queue-view.md) | 队列 Tab 实现增量原型（5 张子图） | 复用 + 增量 | S1-S8 + INV-001/002/003/004/005 |

## 复用声明

本 change 的**主结构、表头、5 列布局、操作按钮位置、批量工具栏**完全沿用 `10-app-shell/prototypes/bottom-panel.md` **图 4**，**禁止重画**。本地增量原型仅补充以下 5 张细节图：

1. **图 A：状态变更乐观更新** — running → cancelling → cancelled 过渡时序（Spec S3 + S8 + INV-003）
2. **图 B：空数据状态** — ✨「队列为空」视觉（Spec S7 + INV-004）
3. **图 C：StatusBar 联动** — 点击 [📋 N 任务] 后的 200ms 缓动展开（Spec S5 + INV-005）
4. **图 D：加载骨架** — 3 行 + 4 块工具栏灰色骨架
5. **图 E：错误态** — 🔴「加载失败」+ [🔄 重试] 按钮

## 4 状态矩阵（覆盖 INV-004）

| 状态 | 视觉 | 对应原型图 |
|------|------|-----------|
| 默认（列表） | 表头 + N 行任务 | 10-app-shell 图 4 |
| 加载 | 3 行灰色骨架 | 本地图 D |
| 空 | ✨「队列为空」 | 本地图 B |
| 错误 | 🔴「加载失败」+ [重试] | 本地图 E |
| 取消中（乐观） | ⟳ + 灰色 + disabled | 本地图 A |
| 失败 | ❌ + 错误信息 + [重试] | 10-app-shell 图 4 + 本地文字 |

## 移交下游

- **contract-writer**: 从本原型推导接口数据需求（Task 数据模型 + 5 状态 + 进度字段 + 操作按钮事件）
- **implementer**: 按本原型 + 10-app-shell 图 4 联合实现 `BottomPanelQueueView.tsx`
- **ui-ux-pro-max** (可选): 后续 P1 阶段做高保真视觉设计

---

> **DELTA ONLY 原则**: 本目录不复制 10-app-shell 图 4 的内容，仅在引用链接中标注「见 10-app-shell 图 4」。事实唯一原则：容器布局存在 1 个地方（10-app-shell），本 change 只写 16 增量。
