# Contract Tests: 16-bottom-panel-queue

> **Change**: 16-bottom-panel-queue | **阶段**: contract
> **日期**: 2026-07-09
> **关联**: [api-contracts.md §4](../api-contracts.md) · [events.md §5](../events.md) · [validation-rules.md §10](../validation-rules.md) · [domain-models.md §2-3](../domain-models.md)

---

## 0. 索引

本目录是 16-bottom-panel-queue **契约测试骨架**的入口。完整契约测试在 4 个主契约文件中已分章节列出（api-contracts §4, events §5, validation-rules §10）。本目录提供：

1. **跨契约共享 mock fixtures**（`fixtures/`）— Task / TaskStatus 模拟数据
2. **跨契约共享 setup**（`setup/`）— Zustand store 初始化 + EventSource mock
3. **可执行的最小契约测试**（`smoke.test.ts`）— 启动时 sanity check 整套契约

> **🛑 实施门禁**：05-task-queue Accept 前，本目录的 contract test 仅用作契约锁定证据，**不要求**通过。05 实施后 → 由 implementer 实施完整 contract test 套件，确保本目录 + 4 主契约中的所有 test 全部通过。

---

## 1. 文件结构

```
contracts/contract-tests/
├── README.md                  ← 本文件（索引）
├── fixtures/
│   └── tasks.fixture.ts       ← Task 模拟数据（5 状态 × 3 优先级 × 边界值）
├── setup/
│   ├── store.setup.ts         ← useQueueStore / useQueueSortStore 初始化
│   └── sse.setup.ts           ← EventSource mock + handler 注册
└── smoke.test.ts              ← 跨契约 sanity check（启动期）
```

---

## 2. 完整契约测试矩阵

| 测试组 | 文件位置 | 用例数 | 关联契约 |
|--------|---------|:---:|---------|
| `queueApi.fetchTasks` | api-contracts.md §4.1 | 4 | api-contracts §1.2 |
| `queueApi.cancelTask` | api-contracts.md §4.2 | 3 | api-contracts §1.3 |
| `queueApi.retryTask` | api-contracts.md §4.3 | 2 | api-contracts §1.4 |
| `queueApi.batchPause` | api-contracts.md §4.4 | 2 | api-contracts §1.6 |
| SSE EventSource | api-contracts.md §4.5 | 5 | api-contracts §2 + events §1 |
| SSE Lifecycle | events.md §5.1 | 5 | events §1.2 |
| SSE Event Handlers | events.md §5.2 | 5 | events §1.1 |
| Optimistic + SSE Confirm | events.md §5.3 | 2 | events §1.2 + domain §2.4 |
| TaskStateMachine Validator | validation-rules.md §10.1 | 6 | validation §2 + spec §3 |
| Progress Validator | validation-rules.md §10.2 | 3 | validation §1.3 |
| QueueView State Derivation | validation-rules.md §10.3 | 4 | validation §3 + INV-004 |
| QueueSort Validator | validation-rules.md §10.4 | 5 | validation §4 + INV-001 |
| QueueBatch Counter | validation-rules.md §10.5 | 2 | validation §5 |

**总计**：46 个契约测试用例（骨架）

---

## 3. 共享 Fixtures（fixtures/tasks.fixture.ts）

```typescript
// src/__tests__/contracts/queueApi/fixtures/tasks.fixture.ts
import type { Task } from '@shared/types/task';

/** 5 状态 × 标准 task */
export const TASK_FIXTURES: Record<string, Task> = {
  pending: {
    id: 'task-pending-001',
    name: '图生图 · gen_01.png → AI 增强放大',
    model: 'SD XL',
    status: 'pending',
    priority: 'normal',
    progress: 0,
    createdAt: '2026-07-09T21:50:00.000Z',
    queuePosition: 1,
  },
  running: {
    id: 'task-running-001',
    name: '风格迁移 · gen_05 → 动漫风格',
    model: 'SD Turbo',
    status: 'running',
    priority: 'high',
    progress: 78,
    createdAt: '2026-07-09T21:47:00.000Z',
    startedAt: '2026-07-09T21:47:15.000Z',
  },
  paused: {
    id: 'task-paused-001',
    name: '文生图 · 赛博朋克城市',
    model: 'DALL-E 3',
    status: 'paused',
    priority: 'normal',
    progress: 45,
    createdAt: '2026-07-09T20:00:00.000Z',
    startedAt: '2026-07-09T20:00:30.000Z',
  },
  completed: {
    id: 'task-completed-001',
    name: '背景移除 · gen_03',
    model: 'RemBG',
    status: 'completed',
    priority: 'low',
    progress: 100,
    createdAt: '2026-07-09T21:46:00.000Z',
    startedAt: '2026-07-09T21:46:10.000Z',
    completedAt: '2026-07-09T21:46:30.000Z',
    resultAssetId: 'asset-042',
  },
  failed: {
    id: 'task-failed-001',
    name: '超分辨率 · 8K 放大',
    model: 'Real-ESRGAN',
    status: 'failed',
    priority: 'urgent',
    progress: 0,
    createdAt: '2026-07-09T21:47:00.000Z',
    startedAt: '2026-07-09T21:47:15.000Z',
    completedAt: '2026-07-09T21:48:30.000Z',
    errorMessage: 'OOM: VRAM exceeded (8GB)',
  },
  cancelled: {
    id: 'task-cancelled-001',
    name: '已取消的草稿',
    model: 'SD XL',
    status: 'cancelled',
    priority: 'low',
    progress: 30,
    createdAt: '2026-07-09T20:00:00.000Z',
    startedAt: '2026-07-09T20:00:10.000Z',
    completedAt: '2026-07-09T20:01:00.000Z',
  },
};

/** 边界值 fixture */
export const PROGRESS_EDGE_CASES = {
  zero: { ...TASK_FIXTURES.pending, progress: 0 },
  fifty: { ...TASK_FIXTURES.running, progress: 50 },
  hundred: { ...TASK_FIXTURES.completed, progress: 100 },
  // 异常值（应被 clamp 或拒绝）
  negative: { ...TASK_FIXTURES.running, id: 'task-edge-neg', progress: -10 },
  overflow: { ...TASK_FIXTURES.running, id: 'task-edge-over', progress: 120 },
  nan: { ...TASK_FIXTURES.running, id: 'task-edge-nan', progress: NaN },
};

/** 列表 fixture（多任务）*/
export const TASK_LIST_5 = [
  TASK_FIXTURES.running,
  TASK_FIXTURES.pending,
  TASK_FIXTURES.failed,
  TASK_FIXTURES.completed,
  TASK_FIXTURES.paused,
];
```

---

## 4. 共享 Setup（setup/）

### 4.1 store.setup.ts

```typescript
// src/__tests__/contracts/queueApi/setup/store.setup.ts
import { useQueueStore } from '@stores/queueStore';
import { useQueueSortStore } from '@stores/queueSortStore';

/** 重置 useQueueStore 到初始态（每次测试 beforeEach 调用） */
export function resetQueueStore(): void {
  useQueueStore.setState({
    tasks: new Map(),
    loadStatus: 'idle',
    error: null,
    lastFetchedAt: null,
    sseConnected: false,
  });
}

/** 重置 useQueueSortStore 到初始态（不重置 localStorage） */
export function resetQueueSortStore(): void {
  useQueueSortStore.setState({ sortBy: 'createdAt-desc' });
}

/** 重置所有 queue 相关 store */
export function resetAllQueueStores(): void {
  resetQueueStore();
  resetQueueSortStore();
}
```

### 4.2 sse.setup.ts

```typescript
// src/__tests__/contracts/queueApi/setup/sse.setup.ts

export interface MockEventSource {
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  onopen: ((ev?: any) => void) | null;
  onerror: ((ev?: any) => void) | null;
  /** 内部 handlers（事件名 → callback） */
  __handlers: Map<string, (ev: any) => void>;
}

/** 模拟 EventSource，记录所有订阅事件 */
export function createMockEventSource(): MockEventSource {
  const handlers = new Map<string, (ev: any) => void>();
  return {
    __handlers: handlers,
    addEventListener: vi.fn((event: string, handler: (ev: any) => void) => {
      handlers.set(event, handler);
    }),
    removeEventListener: vi.fn((event: string) => {
      handlers.delete(event);
    }),
    close: vi.fn(),
    onopen: null,
    onerror: null,
  };
}

/** 安装 EventSource mock 到 global */
export function installEventSourceMock(): MockEventSource {
  const mock = createMockEventSource();
  global.EventSource = vi.fn(() => mock) as any;
  return mock;
}

/** 触发 mock 事件（用于测试 SSE handler） */
export function triggerMockEvent(
  mock: MockEventSource,
  event: string,
  data: unknown
): void {
  const handler = mock.__handlers.get(event);
  if (handler) {
    handler({ data: typeof data === 'string' ? data : JSON.stringify(data) });
  }
}

/** 触发 EventSource onopen / onerror */
export function triggerMockOpen(mock: MockEventSource): void {
  mock.onopen?.();
}
export function triggerMockError(mock: MockEventSource): void {
  mock.onerror?.();
}
```

---

## 5. Smoke Test（sanity check）

```typescript
// src/__tests__/contracts/queueApi/smoke.test.ts
/**
 * 跨契约 Sanity Check
 *
 * 目的：启动期验证 4 个主契约 + 3 个 setup 的导出 + fixture 完整性
 * 失败 = 契约文件导出与 contract test 期望不一致
 */
import { describe, it, expect } from 'vitest';

describe('16-bottom-panel-queue Contract Sanity Check', () => {
  it('domain-models: should export useQueueStore types', async () => {
    const types = await import('@shared/stores/queueStore');
    expect(types.useQueueStore).toBeDefined();
  });

  it('domain-models: should export useQueueSortStore', async () => {
    const types = await import('@shared/stores/queueSortStore');
    expect(types.useQueueSortStore).toBeDefined();
  });

  it('api-contracts: should export queueApi module', async () => {
    const api = await import('@api-client/queue');
    expect(api.queueApi).toBeDefined();
    expect(api.queueApi.fetchTasks).toBeInstanceOf(Function);
    expect(api.queueApi.cancelTask).toBeInstanceOf(Function);
    expect(api.queueApi.retryTask).toBeInstanceOf(Function);
    expect(api.queueApi.batchPause).toBeInstanceOf(Function);
  });

  it('events: should export useQueueSse hook', async () => {
    const hooks = await import('@hooks/useQueueSse');
    expect(hooks.useQueueSse).toBeInstanceOf(Function);
  });

  it('validators: should export state machine functions', async () => {
    const v = await import('@shared/validators/taskStateMachine');
    expect(v.canTransition).toBeInstanceOf(Function);
    expect(v.assertTransition).toBeInstanceOf(Function);
  });

  it('validators: should export progress validators', async () => {
    const v = await import('@shared/validators/task');
    expect(v.isValidProgress).toBeInstanceOf(Function);
    expect(v.clampProgress).toBeInstanceOf(Function);
  });

  it('validators: should export queueView state derivation', async () => {
    const v = await import('@shared/validators/queueView');
    expect(v.deriveQueueViewState).toBeInstanceOf(Function);
  });

  it('fixtures: should export 5 status fixtures', async () => {
    const f = await import('./fixtures/tasks.fixture');
    expect(f.TASK_FIXTURES.pending).toBeDefined();
    expect(f.TASK_FIXTURES.running).toBeDefined();
    expect(f.TASK_FIXTURES.paused).toBeDefined();
    expect(f.TASK_FIXTURES.completed).toBeDefined();
    expect(f.TASK_FIXTURES.failed).toBeDefined();
    expect(f.TASK_FIXTURES.cancelled).toBeDefined();
  });
});
```

---

## 6. 实施迁移（05 实施后）

### 6.1 实施步骤

```
05-task-queue Accept (后端 + types 产出)
  ↓
16 implementer 启动
  ↓
步骤 1: 验证 4 主契约与 05 实际产出
  - Task 字段一致?
  - 端点路径一致?
  - SSE 事件名 + payload 字段一致?
  - 漂移发现 → feedback-loop
  ↓
步骤 2: 实施 src/api-client/queue.ts
  ↓
步骤 3: 实施 src/stores/queueStore.ts
  ↓
步骤 4: 实施 src/stores/queueSortStore.ts
  ↓
步骤 5: 实施 src/hooks/useQueueSse.ts
  ↓
步骤 6: 实施 src/shared/validators/*
  ↓
步骤 7: 实施本目录全部 46 个 contract test
  ↓
步骤 8: npm run test:contracts
  ↓
步骤 9: 全部通过 → 进入 Review 阶段
```

### 6.2 漂移检测

```
本目录 contract test 是契约锁定的物理证据。
05 实施后若:
  - API 路径漂移 → queueApi 内部 URL 更新；测试用 mock URL 调整
  - SSE 事件名漂移 → useQueueSse listener 适配；测试 handler 名调整
  - Task 字段增减 → 类型 import 调整；fixture 更新

任何漂移必须先回流到 4 主契约文件更新（保持契约与测试一致）
禁止: 静默修改 contract test 通过测试但契约文件不更新
```

---

## 7. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始版本：契约测试索引 + 共享 fixtures + 共享 setup + smoke test + 完整测试矩阵（46 用例）|
