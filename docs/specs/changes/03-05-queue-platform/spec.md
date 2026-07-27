---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
---

# 03-05-queue-platform — 队列平台

> 纯产品规格，不包含技术实现细节。设计决策见 `design.md`。

---

## 1. 通用队列平台

### 1.1 GenericTask 联合类型

```typescript
type TaskKind = 'task' | 'model' | 'asset' | 'diagnostic';

interface GenericTask<TaskKind, TaskPayload> {
  id: string;
  kind: TaskKind;
  payload: TaskPayload;
  status: TaskStatus;
  progress: number;       // 0-100
  createdAt: string;
  updatedAt: string;
}
```

### 1.2 4 种差异化 Payload

| Payload                 | 关键字段                                                   |
| ----------------------- | -------------------------------------------------------- |
| `TaskPayload`           | 通用任务载荷                                                |
| `ModelDownloadPayload`  | `modelId`, `size`, `speed`, `ETA`, `checksum`, `targetPath` |
| `AssetProcessPayload`   | 资产处理载荷（编码、缩略图、元数据提取）                          |
| `DiagnosticCollectPayload` | 诊断数据收集载荷                                           |

---

## 2. API 端点

### 2.1 模块任务端点（4 module × 5 端点）

| Method   | Endpoint                    | 说明        |
| -------- | --------------------------- | ---------- |
| `GET`    | `/api/{module}/tasks`       | 任务列表（支持参数过滤） |
| `POST`   | `/api/{module}/tasks`       | 创建任务      |
| `DELETE` | `/api/{module}/tasks/:id`   | 删除任务      |

其中 `module` ∈ { `task`, `model`, `asset`, `diagnostic` }。

### 2.2 单任务操作

| Method   | Endpoint                              | 说明   |
| -------- | ------------------------------------- | ---- |
| `POST`   | `/api/{module}/tasks/:id/cancel`      | 取消   |
| `POST`   | `/api/{module}/tasks/:id/retry`       | 重试   |
| `POST`   | `/api/{module}/tasks/:id/pause`       | 暂停   |
| `POST`   | `/api/{module}/tasks/clear`           | 批量清除 |

### 2.3 参数过滤

`GET /api/task/tasks` 支持以下查询参数：

- `status` — 按状态过滤
- `kind` — 按 TaskKind 过滤
- `sort` — 排序字段
- `limit` / `offset` — 分页

---

## 3. SSE 实时推送

### 3.1 事件矩阵（4 module × 8 事件 = 32 事件）

| 事件              | 说明         |
| ----------------- | ---------- |
| `created`         | 任务创建       |
| `progress`        | 进度更新       |
| `status`          | 状态变更       |
| `completed`       | 任务完成       |
| `failed`          | 任务失败       |
| `cancelled`       | 任务取消       |
| `paused`          | 任务暂停       |
| `batch-update`    | 批量状态更新     |

### 3.2 命名规范

- **主格式**：camelCase（如 `modelDownloadProgress`）
- **兼容别名**：snake_case（如 `model_download_progress`）

### 3.3 SSE 端点

- `GET /api/tasks/stream` — 聚合流，推送所有模块任务事件

---

## 4. 任务状态机

```
              ┌─────────┐
              │ pending │
              └────┬────┘
                   │
              ┌────▼────┐
        ┌─────│ running │─────┐
        │     └────┬────┘     │
   ┌────▼───┐ ┌───▼────┐ ┌───▼──────┐
   │ paused │ │completed│ │  failed  │
   └───┬────┘ └────────┘ └──────────┘
       │
       └──▶ running（恢复）
       
   running → cancelling（边界态）→ cancelled
```

**7 状态**：`pending` → `running` → `completed` / `failed` / `cancelled` / `paused`（含 `cancelling` 边界态）。

**合法转换**：
- pending → running, cancelled
- running → completed, failed, paused, cancelling
- paused → running, cancelled
- cancelling → cancelled
- cancelled → (终态)
- completed → (终态)
- failed → retry → pending

---

## 5. 前端队列视图

### 5.1 双 Store

| Store                       | 职责                              | 持久化    |
| --------------------------- | --------------------------------- | ------ |
| `useQueueStore`             | 任务数据管理 + 乐观更新（snapshot/rollback） | 否      |
| `useTaskPlatformSortStore`  | 排序/过滤状态                        | localStorage |

### 5.2 3 种视图模式

| 视图       | 行为               |
| -------- | ---------------- |
| grouped  | 按 module 分组展示    |
| switcher | 单 module 切换，一次只看一个 |
| mixed    | 统一混合列表，不区分 module |

### 5.3 6 视觉 emoji

| 状态        | emoji |
| --------- | ----- |
| running   | 🔵    |
| pending   | 🟡    |
| completed | 🟢    |
| failed    | 🔴    |
| paused    | ⏸️    |
| cancelled | ⚫    |

### 5.4 4 批量按钮

- 暂停全部
- 取消全部
- 重试失败项
- 清除已完成

### 5.5 6 视图状态（互斥派生）

per-module × 4（task/model/asset/diagnostic）+ 整体 × 4（全部视图）。

状态互斥：同一时刻仅一个状态生效。

---

## 6. 接入标准

### 6.1 标准文档 5 段必含

每个接入队列平台的模块文档必须包含：

1. 核心设计模式
2. 数据模型
3. 状态机
4. SSE 事件
5. UI 组件

### 6.2 mock-first 模式

- 后端 Accept 前 → 前端走 mock 数据
- contract test 优先使用 mock

---

## 7. 不变量

| #   | 不变量              | 说明                              |
| --- | ---------------- | ------------------------------- |
| 1   | 排序持久化            | 用户选择的排序方式在刷新后保持                |
| 2   | SSE 延迟 < 16ms    | 单事件推送延迟不超过 16ms（约一帧）           |
| 3   | 乐观更新一致性          | snapshot/rollback 机制确保失败回滚后状态一致  |
| 4   | 空数据判定            | 无任务时展示空状态，不展示空列表              |
| 5   | 切 Tab 关闭 SSE      | 离开队列视图时关闭 SSE 连接               |
| 6   | 状态机合法            | 所有状态转换必须符合状态机定义               |
| 7   | 视图状态互斥           | 同一时刻只有一个视图状态生效               |
| 8   | 跨模块命名空间隔离        | 各 module 的事件/端点命名不冲突           |
| 9   | 持久化 key 唯一性      | localStorage key 不与系统其他模块冲突     |
