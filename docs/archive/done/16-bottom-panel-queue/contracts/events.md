# Event Contracts: 16-bottom-panel-queue

> **Change**: 16-bottom-panel-queue | **阶段**: contract
> **日期**: 2026-07-09
> **模式**: DELTA ONLY — 复用 10-app-shell CustomEvent + 消费 05-task-queue SSE
> **关联**: [api-contracts.md](api-contracts.md) §2 · [domain-models.md](domain-models.md) · [10-app-shell/events.md](../../10-app-shell/contracts/events.md)

---

## 0. 事件总览

```
16-bottom-panel-queue 事件体系

  ┌─────────────────────────────────────────────────────────────────┐
  │                  后端 SSE (05-task-queue)                        │
  │  GET /api/tasks/stream (EventSource)                            │
  │                                                                  │
  │  event: task.created     ─→ upsertTask(task)                    │
  │  event: task.progress    ─→ upsertTask({...task, progress})     │
  │  event: task.completed   ─→ upsertTask(task)                    │
  │  event: task.failed      ─→ upsertTask(task)                    │
  │  event: task.status      ─→ upsertTask({...task, status})       │
  └──────────────────────────┬──────────────────────────────────────┘
                             │
                             ▼
  ┌─────────────────────────────────────────────────────────────────┐
  │                  useQueueStore (Zustand)                         │
  │  ──→ 触发 re-render → 组件订阅                                  │
  └──────────────────────────┬──────────────────────────────────────┘
                             │
                             ▼
  ┌─────────────────────────────────────────────────────────────────┐
  │                  浏览器 CustomEvent (10-app-shell 复用)          │
  │  ─────────────────────────────────────────────────────────────  │
  │  触发: useLayoutStore / usePanelStore action 后                 │
  │  订阅: BottomPanelContent / StatusBar                           │
  │                                                                  │
  │  workbench:panel:toggle  (layoutStore.toggleBottomPanel)       │
  │  workbench:tab:change    (panelStore.setActiveBottomPanelTab)  │
  └─────────────────────────────────────────────────────────────────┘
```

> **架构约束**：本 change **不新增 CustomEvent 事件命名空间**（沿用 10-app-shell 的 `workbench:*`）；**SSE 事件名**由 05-task-queue 定义（camelCase 或 snake_case，详见 api-contracts §2）。

---

## 1. SSE 事件契约（消费 05-task-queue）

> 完整事件名、payload、错误处理见 [api-contracts.md §2](api-contracts.md)。
> 本节聚焦**消费方订阅行为契约**。

### 1.1 事件订阅表

| 事件 | 实施方 | 消费方订阅位置 | 消费动作 | 触发组件 re-render? |
|------|--------|--------------|---------|:-----------------:|
| `task.created` | 05 SSE | `useQueueSse` | `useQueueStore.upsertTask(task)` | ✅ |
| `task.progress` | 05 SSE | `useQueueSse` | `useQueueStore.upsertTask({...task, progress})` | ✅ (仅订阅该 taskId 的组件) |
| `task.completed` | 05 SSE | `useQueueSse` | `useQueueStore.upsertTask(task)` | ✅ |
| `task.failed` | 05 SSE | `useQueueSse` | `useQueueStore.upsertTask(task)` | ✅ |
| `task.status` | 05 SSE | `useQueueSse` | `useQueueStore.upsertTask({...task, status})` | ✅ |

### 1.2 事件消费生命周期

```
useQueueSse(active: boolean):
  useEffect(() => {
    if (!active) return;  // INV-005: 仅 active=true 时订阅
    const es = new EventSource('/api/tasks/stream');

    es.addEventListener('task.created', onTaskCreated);
    es.addEventListener('task.progress', onTaskProgress);
    es.addEventListener('task.completed', onTaskCompleted);
    es.addEventListener('task.failed', onTaskFailed);
    es.addEventListener('task.status', onTaskStatus);

    es.onopen = () => useQueueStore.getState().setSseConnected(true);
    es.onerror = () => useQueueStore.getState().setSseConnected(false);

    return () => {
      es.close();  // 切 Tab / 组件卸载时关闭 SSE
      useQueueStore.getState().setSseConnected(false);
    };
  }, [active]);
```

### 1.3 事件幂等性

```
SSE 事件可能因网络重传 / 后端重复推送而重复消费。
消费方必须保证幂等:
  - upsertTask(task) 用 task.id 作为 Map key，重复 upsert 仅覆盖值，不重复插入
  - 同 taskId 的重复 task.completed 事件：第二次 upsert 时 status 已为 'completed'，值不变
  - 同 taskId 的乱序事件（如先 completed 后 progress）：Map 覆盖按事件到达顺序，**最终一致性靠后端保证时序**
```

---

## 2. CustomEvent 事件契约（复用 10-app-shell）

> 本 change **不新增** CustomEvent 命名空间，仅订阅 10-app-shell 已定义的 `workbench:*` 事件。

### 2.1 `workbench:panel:toggle` — 面板折叠状态变更

**Emitter**: `layoutStore.toggleBottomPanel()` / `toggleSidebar()` / `toggleRightPanel()`（10-app-shell/contracts/events.md）

#### 2.1.1 Payload（10-app-shell 已定义）

```typescript
interface PanelToggleEvent {
  event: 'workbench:panel:toggle';
  panel: 'sidebar' | 'rightPanel' | 'bottomPanel';
  open: boolean; // 切换后状态
  timestamp: string;
}
```

#### 2.1.2 16 change 订阅行为

| 订阅者 | 行为 |
|--------|------|
| `StatusBar` | 更新 `📋 任务 N` 按钮的展开指示器（如高亮 = open） |

#### 2.1.3 16 change 触发源

| Action | 触发场景 |
|--------|---------|
| `useLayoutStore.getState().toggleBottomPanel()` | StatusBar 「📋 任务 N」点击 → 展开 BottomPanel |
| `useLayoutStore.getState().toggleBottomPanel()` | 队列 Tab 内任务被点击 → 展开（如要联动） |

---

### 2.2 `workbench:tab:change` — BottomPanel Tab 切换

**Emitter**: `panelStore.setActiveBottomPanelTab(tab)`（10-app-shell/contracts/events.md §3.4）

#### 2.2.1 Payload（10-app-shell 已定义）

```typescript
interface BottomPanelTabChangeEvent {
  event: 'workbench:tab:change';
  panel: 'bottomPanel';
  from: BottomPanelTab;
  to: BottomPanelTab;
  timestamp: string;
}
```

#### 2.2.2 16 change 订阅行为

| 订阅者 | 行为 |
|--------|------|
| `useQueueSse` | `if (to === 'queue')` → 订阅 SSE；`else` → 关闭 SSE（INV-005） |
| `BottomPanelContent` | 渲染 `<BottomPanelQueueView />` 当 `to === 'queue'` |

#### 2.2.3 16 change 触发源

| Action | 触发场景 |
|--------|---------|
| `usePanelStore.getState().setActiveBottomPanelTab('queue')` | StatusBar 「📋 任务 N」点击 → 切到 queue Tab（S5） |
| `usePanelStore.getState().setActiveBottomPanelTab('queue')` | 任务提交后联动（E2E-001） |

---

## 3. 事件名空间冲突检查

| 事件 / 命名空间 | 既有定义 | 16 change 行为 |
|----------------|---------|---------------|
| `workbench:*` (CustomEvent) | 10-app-shell/contracts/events.md | ✅ 复用，不重定义 |
| `module:*` (CustomEvent) | 10-app-shell/contracts/events.md | ❌ 不涉及 |
| `asset:*` (CustomEvent) | 02-asset-management | ❌ 不涉及 |
| `task:*` (SSE) | 03-task-queue §7.2（snake_case）| ✅ 消费（camelCase 由 05 决定）|
| `queue:*` (CustomEvent) | — | ❌ **不新增** 命名空间 |

> **架构纪律**：本 change **不新增** CustomEvent 命名空间。SSE 事件名由 05-task-queue 决定，本 change 消费侧适配。

---

## 4. 事件驱动流程图

### 4.1 S5 联动流程（StatusBar → 队列 Tab）

```
user 点击 StatusBar 「📋 任务 N」
    │
    ├──→ StatusBar 内部 handler:
    │     1. layoutStore.toggleBottomPanel()  → bottomPanelOpen = true
    │        → dispatch workbench:panel:toggle { panel: 'bottomPanel', open: true }
    │     2. panelStore.setActiveBottomPanelTab('queue')
    │        → dispatch workbench:tab:change { from: 'logs', to: 'queue' }
    │
    ├──→ useQueueSse 订阅到 workbench:tab:change { to: 'queue' }
    │     → active=true → 新建 EventSource
    │     → onopen → useQueueStore.setSseConnected(true)
    │
    ├──→ BottomPanelContent 订阅 panelStore.activeBottomPanelTab
    │     → 渲染 <BottomPanelQueueView />
    │     → useQueueStore.fetchTasks()  → GET /api/tasks
    │     → 成功 → tasks Map 填充
    │
    └──→ SSE 推送 task.progress 事件
          → useQueueSse handler → upsertTask
          → 任务行进度条实时更新
```

### 4.2 S3 取消流程（含乐观更新 + SSE 确认）

```
user 点击 [取消] 按钮
    │
    ├──→ useQueueStore.optimisticUpdate(id, { status: 'cancelling' })
    │     → tasks.get(id).status = 'cancelling'  (UI 立即反映)
    │     → 进度条变灰 + 按钮 disabled + 文字 [取消中…]
    │
    ├──→ queueApi.cancelTask(id)
    │     → POST /api/tasks/{id}/cancel
    │     │
    │     ├── 200 OK:
    │     │   → 返回 Task { status: 'cancelling' }
    │     │   → upsertTask(task)  // 状态保持 cancelling
    │     │   → 等待 SSE 推送 task.status { status: 'cancelled' }
    │     │   → upsertTask  → status='cancelled'
    │     │
    │     └── 4xx/5xx:
    │         → snapshot = tasks.get(id)  // 保留前态
    │         → rollbackUpdate(id, snapshot)
    │         → toast.error('取消失败: {error}')
    │
    └──→ 最终状态:
          - 成功: tasks.get(id).status === 'cancelled' (SSE 推送后)
          - 失败: tasks.get(id).status === 'running' (回滚后)
```

### 4.3 S2 SSE 进度推送流程

```
后端 Worker (05)
    │
    ├──→ DB UPDATE aigc_tasks SET progress=? WHERE id=?
    │
    ├──→ broadcast::send(TaskProgress { task_id, progress, message })
    │
    └──→ Axum SSE handler 转发到 /api/tasks/stream
         │
         └──→ EventSource 客户端 (16 useQueueSse)
              │
              ├──→ onmessage('task.progress')
              │     → const { taskId, progress } = JSON.parse(data)
              │     → const task = tasks.get(taskId)
              │     → if (task) upsertTask({ ...task, progress })
              │
              └──→ Zustand selector 通知订阅者
                    │
                    └──→ <QueueTaskRow taskId={taskId} />  re-render
                         → 进度条更新到新值
```

---

## 5. 事件订阅测试契约

### 5.1 `useQueueSse` 订阅生命周期测试

```typescript
// src/__tests__/contracts/queueApi/sse.lifecycle.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useQueueSse } from '@hooks/useQueueSse';
import { usePanelStore } from '@stores/panelStore';

describe('useQueueSse Lifecycle Contract', () => {
  let mockEventSource: any;

  beforeEach(() => {
    usePanelStore.setState({ activeBottomPanelTab: 'logs' });
    mockEventSource = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      close: vi.fn(),
      onopen: null,
      onerror: null,
    };
    global.EventSource = vi.fn(() => mockEventSource) as any;
  });

  it('useQueueSse: should NOT subscribe when active=false', () => {
    renderHook(() => useQueueSse(false));
    expect(global.EventSource).not.toHaveBeenCalled();
  });

  it('useQueueSse: should subscribe when active=true', () => {
    renderHook(() => useQueueSse(true));
    expect(global.EventSource).toHaveBeenCalledWith('/api/tasks/stream');
  });

  it('useQueueSse: should close EventSource on unmount', () => {
    const { unmount } = renderHook(() => useQueueSse(true));
    unmount();
    expect(mockEventSource.close).toHaveBeenCalled();
  });

  it('useQueueSse: should set sseConnected=true on open', () => {
    const { useQueueStore } = require('@stores/queueStore');
    renderHook(() => useQueueSse(true));

    act(() => {
      mockEventSource.onopen();
    });

    expect(useQueueStore.getState().sseConnected).toBe(true);
  });

  it('useQueueSse: should set sseConnected=false on error', () => {
    const { useQueueStore } = require('@stores/queueStore');
    useQueueStore.setState({ sseConnected: true });
    renderHook(() => useQueueSse(true));

    act(() => {
      mockEventSource.onerror();
    });

    expect(useQueueStore.getState().sseConnected).toBe(false);
  });
});
```

### 5.2 SSE 事件处理测试

```typescript
// src/__tests__/contracts/queueApi/sse.handlers.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useQueueStore } from '@stores/queueStore';

describe('SSE Event Handlers Contract', () => {
  let mockEventSource: any;
  let handlers: Record<string, (ev: any) => void>;

  beforeEach(() => {
    useQueueStore.setState({
      tasks: new Map(), sseConnected: false, loadStatus: 'idle', error: null,
    });
    handlers = {};
    mockEventSource = {
      addEventListener: vi.fn((event, handler) => { handlers[event] = handler; }),
      close: vi.fn(),
      onopen: null,
      onerror: null,
    };
    global.EventSource = vi.fn(() => mockEventSource) as any;
  });

  it('task.created: should upsert task to store', () => {
    // given: 渲染 useQueueSse(true)
    // when: 模拟 task.created 事件
    const task = { id: 'task-001', name: '...', status: 'pending', progress: 0, ... };
    handlers['task.created']({ data: JSON.stringify(task) });

    // then: tasks.get('task-001') === task
    expect(useQueueStore.getState().tasks.get('task-001')).toEqual(task);
  });

  it('task.progress: should update progress only (preserve other fields)', () => {
    const task = { id: 'task-001', name: '...', status: 'running', progress: 0, ... };
    useQueueStore.getState().upsertTask(task);

    handlers['task.progress']({ data: JSON.stringify({ taskId: 'task-001', progress: 75 }) });

    const updated = useQueueStore.getState().tasks.get('task-001')!;
    expect(updated.progress).toBe(75);
    expect(updated.status).toBe('running');
    expect(updated.name).toBe(task.name); // 保持
  });

  it('task.completed: should upsert task with status=completed', () => {
    const task = { id: 'task-001', status: 'running', progress: 80, ... };
    useQueueStore.getState().upsertTask(task);

    const completed = { ...task, status: 'completed', progress: 100, resultAssetId: 'asset-042' };
    handlers['task.completed']({ data: JSON.stringify(completed) });

    expect(useQueueStore.getState().tasks.get('task-001')!.status).toBe('completed');
    expect(useQueueStore.getState().tasks.get('task-001')!.resultAssetId).toBe('asset-042');
  });

  it('task.failed: should upsert task with status=failed', () => {
    const task = { id: 'task-001', status: 'running', progress: 30, ... };
    useQueueStore.getState().upsertTask(task);

    const failed = { ...task, status: 'failed', errorMessage: 'OOM' };
    handlers['task.failed']({ data: JSON.stringify(failed) });

    expect(useQueueStore.getState().tasks.get('task-001')!.status).toBe('failed');
    expect(useQueueStore.getState().tasks.get('task-001')!.errorMessage).toBe('OOM');
  });

  it('task.status: should update only status field', () => {
    const task = { id: 'task-001', status: 'running', progress: 50, ... };
    useQueueStore.getState().upsertTask(task);

    handlers['task.status']({ data: JSON.stringify({ taskId: 'task-001', status: 'paused' }) });

    expect(useQueueStore.getState().tasks.get('task-001')!.status).toBe('paused');
    expect(useQueueStore.getState().tasks.get('task-001')!.progress).toBe(50);
  });
});
```

### 5.3 乐观更新 + SSE 确认集成测试

```typescript
// src/__tests__/contracts/queueApi/optimisticSse.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useQueueStore } from '@stores/queueStore';
import { queueApi } from '@api-client/queue';

describe('Optimistic Update + SSE Confirm Contract', () => {
  beforeEach(() => {
    useQueueStore.setState({ tasks: new Map() });
  });

  it('S3 (cancel): optimistic cancelling → API success → SSE cancelled', async () => {
    // given: task-001 running
    const task = { id: 'task-001', status: 'running', progress: 80, ... };
    useQueueStore.getState().upsertTask(task);

    // mock API success
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ ...task, status: 'cancelling' }),
    }) as any;

    // when: 调用 cancelTask + optimistic update
    const snapshot = useQueueStore.getState().tasks.get('task-001')!;
    useQueueStore.getState().optimisticUpdate('task-001', { status: 'cancelling' });

    // 立即: tasks.get('task-001').status === 'cancelling'
    expect(useQueueStore.getState().tasks.get('task-001')!.status).toBe('cancelling');

    // 模拟 SSE 推送 cancelled
    useQueueStore.getState().upsertTask({ ...task, status: 'cancelled' });

    // then: 最终状态 = cancelled
    expect(useQueueStore.getState().tasks.get('task-001')!.status).toBe('cancelled');
  });

  it('S8 (cancel fail): optimistic cancelling → API 500 → rollback', async () => {
    // given: task-001 running
    const task = { id: 'task-001', status: 'running', progress: 80, ... };
    useQueueStore.getState().upsertTask(task);

    // mock API failure
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false, status: 500,
      json: async () => ({ message: 'Internal Server Error' }),
    }) as any;

    const snapshot = useQueueStore.getState().tasks.get('task-001')!;
    useQueueStore.getState().optimisticUpdate('task-001', { status: 'cancelling' });

    // 立即反映
    expect(useQueueStore.getState().tasks.get('task-001')!.status).toBe('cancelling');

    // 模拟 API 失败 → 回滚
    try {
      await queueApi.cancelTask('task-001');
    } catch (e) {
      useQueueStore.getState().rollbackUpdate('task-001', snapshot);
    }

    // then: 状态回到 running
    expect(useQueueStore.getState().tasks.get('task-001')!.status).toBe('running');
  });
});
```

---

## 6. 三栏对照（Spec ↔ Events ↔ Validation）

| Spec 引用 | 事件 / 触发 | Validation |
|----------|-------------|------------|
| S2（SSE 实时）| `task.progress` 事件 | upsertTask 幂等；P95 < 500ms |
| S3（取消）| `task.status` 事件 | 状态机合法转换 |
| S4（重试）| `task.created` / `task.status` | 状态机: failed → pending |
| S5（StatusBar 联动）| `workbench:tab:change` + `workbench:panel:toggle` | 10-app-shell 契约 |
| S6（批量暂停）| `task.status` × N | 状态机: running → paused |
| INV-002 | `task.progress` + upsertTask | P95 < 500ms（性能测试）|
| INV-005 | `workbench:tab:change` 切换 | active=true 时订阅；false 时关闭 |

---

## 7. 去重声明

经 doc-map-manager 查询验证（grep + glob 等价查询）：

| 事件 / 命名空间 | 查询结果 |
|----------------|---------|
| `workbench:panel:toggle` | ✅ 10-app-shell/events.md §2 已定义 |
| `workbench:tab:change` | ✅ 10-app-shell/events.md §3 已定义 |
| `task.created` / `task.progress` / `task.completed` / `task.failed` | ✅ 03-task-queue §7.2 有 snake_case 等价 |
| `task.status` | ✅ 16 spec 扩展事件（camelCase 格式由 05 决定）|
| `useQueueSse` | ✅ 无既有实现 |
| `*` 新增命名空间 | ✅ 16 不新增 CustomEvent 命名空间 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始版本：SSE 5 事件 + CustomEvent 2 事件（复用 10）+ 3 流程图 + 3 组 contract test 骨架 |
