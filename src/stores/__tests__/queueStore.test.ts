// src/stores/__tests__/queueStore.test.ts
// 16-bottom-panel-queue: useQueueStore 业务态单元测试
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/domain-models.md §2.4
// M2-T2 [TDD] — 7+ 用例覆盖 11 actions + 7 invariants

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useQueueStore, TASKS_MAX, selectTasksCount } from '../queueStore';
import { setUseMockApi } from '@api-client/queue';
import type { Task } from '@shared/types/task';

function makeTask(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    name: `task-${id}`,
    model: 'SD XL',
    status: 'pending',
    priority: 'normal',
    progress: 0,
    createdAt: '2026-07-12T00:00:00.000Z',
    ...overrides,
  };
}

describe('useQueueStore (基础)', () => {
  beforeEach(() => {
    useQueueStore.getState().reset();
  });

  it('初始 state: tasks=空 Map, loadStatus=idle, error=null', () => {
    const s = useQueueStore.getState();
    expect(s.tasks.size).toBe(0);
    expect(s.loadStatus).toBe('idle');
    expect(s.error).toBeNull();
    expect(s.lastFetchedAt).toBeNull();
    expect(s.sseConnected).toBe(false);
  });

  it('upsertTask: 插入新 task', () => {
    const t = makeTask('1');
    useQueueStore.getState().upsertTask(t);
    expect(useQueueStore.getState().tasks.get('1')).toEqual(t);
  });

  it('upsertTask: 已存在则覆盖 (I1 幂等)', () => {
    useQueueStore.getState().upsertTask(makeTask('1', { progress: 10 }));
    useQueueStore.getState().upsertTask(makeTask('1', { progress: 50 }));
    expect(useQueueStore.getState().tasks.get('1')?.progress).toBe(50);
    expect(useQueueStore.getState().tasks.size).toBe(1);
  });

  it('upsertTask: progress 越界 → clamp', () => {
    useQueueStore.getState().upsertTask(makeTask('1', { progress: 150 }));
    expect(useQueueStore.getState().tasks.get('1')?.progress).toBe(100);
  });

  it('upsertTask: 非法 status → 拒绝 + console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useQueueStore.getState().upsertTask(makeTask('1', { status: 'invalid' as never }));
    expect(useQueueStore.getState().tasks.size).toBe(0);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('upsertTask: 缺 id → 拒绝 + console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useQueueStore.getState().upsertTask({ ...makeTask('1'), id: '' });
    expect(useQueueStore.getState().tasks.size).toBe(0);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('batchUpdate: 多个 task 一次插入', () => {
    useQueueStore.getState().batchUpdate([
      makeTask('1', { progress: 10 }),
      makeTask('2', { progress: 20 }),
      makeTask('3', { progress: 30 }),
    ]);
    expect(useQueueStore.getState().tasks.size).toBe(3);
  });

  it('optimisticUpdate: 合并 patch (I7)', () => {
    useQueueStore.getState().upsertTask(makeTask('1', { status: 'running', progress: 30 }));
    useQueueStore.getState().optimisticUpdate('1', { status: 'cancelling' });
    const t = useQueueStore.getState().tasks.get('1');
    expect(t?.status).toBe('cancelling');
    expect(t?.progress).toBe(30); // 其他字段保持
  });

  it('optimisticUpdate: 任务不存在 → no-op + console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useQueueStore.getState().optimisticUpdate('nonexistent', { status: 'cancelled' });
    expect(useQueueStore.getState().tasks.size).toBe(0);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('optimisticUpdate: 非法状态转换 → 拒绝', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useQueueStore.getState().upsertTask(makeTask('1', { status: 'completed' }));
    useQueueStore.getState().optimisticUpdate('1', { status: 'running' });
    expect(useQueueStore.getState().tasks.get('1')?.status).toBe('completed'); // 未变
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('rollbackUpdate: 恢复 snapshot', () => {
    const snapshot = makeTask('1', { status: 'running', progress: 50 });
    useQueueStore.getState().upsertTask(snapshot);
    useQueueStore.getState().optimisticUpdate('1', { status: 'cancelling', progress: 0 });
    useQueueStore.getState().rollbackUpdate('1', snapshot);
    expect(useQueueStore.getState().tasks.get('1')).toEqual(snapshot);
  });

  it('rollbackUpdate: snapshot.id !== id → throws', () => {
    useQueueStore.getState().upsertTask(makeTask('1'));
    const wrong = makeTask('2');
    expect(() => useQueueStore.getState().rollbackUpdate('1', wrong)).toThrow(
      /snapshot.id/,
    );
  });

  it('setSseConnected: 更新 sseConnected', () => {
    useQueueStore.getState().setSseConnected(true);
    expect(useQueueStore.getState().sseConnected).toBe(true);
    useQueueStore.getState().setSseConnected(false);
    expect(useQueueStore.getState().sseConnected).toBe(false);
  });

  it('clearCompleted: 仅删除 completed 状态 (返回删除数)', () => {
    useQueueStore.getState().upsertTask(makeTask('1', { status: 'completed' }));
    useQueueStore.getState().upsertTask(makeTask('2', { status: 'running' }));
    useQueueStore.getState().upsertTask(makeTask('3', { status: 'completed' }));
    useQueueStore.getState().upsertTask(makeTask('4', { status: 'failed' }));
    const removed = useQueueStore.getState().clearCompleted();
    expect(removed).toBe(2);
    expect(useQueueStore.getState().tasks.size).toBe(2);
    expect(useQueueStore.getState().tasks.has('1')).toBe(false);
    expect(useQueueStore.getState().tasks.has('2')).toBe(true);
  });

  it('removeTask: 删除指定 id (返回是否成功)', () => {
    useQueueStore.getState().upsertTask(makeTask('1'));
    useQueueStore.getState().upsertTask(makeTask('2'));
    expect(useQueueStore.getState().removeTask('1')).toBe(true);
    expect(useQueueStore.getState().removeTask('999')).toBe(false);
    expect(useQueueStore.getState().tasks.size).toBe(1);
    expect(useQueueStore.getState().tasks.has('1')).toBe(false);
  });

  it('reset: 清空全部', () => {
    useQueueStore.getState().upsertTask(makeTask('1'));
    useQueueStore.getState().setSseConnected(true);
    useQueueStore.getState().reset();
    expect(useQueueStore.getState().tasks.size).toBe(0);
    expect(useQueueStore.getState().sseConnected).toBe(false);
    expect(useQueueStore.getState().loadStatus).toBe('idle');
  });
});

describe('useQueueStore.fetchTasks (mock 模式)', () => {
  beforeEach(() => {
    setUseMockApi(true);
    useQueueStore.getState().reset();
  });

  it('成功: loadStatus=ready + tasks 填充 + lastFetchedAt 更新', async () => {
    const res = await useQueueStore.getState().fetchTasks();
    const s = useQueueStore.getState();
    expect(s.loadStatus).toBe('ready');
    expect(s.error).toBeNull();
    expect(s.tasks.size).toBeGreaterThan(0);
    expect(s.lastFetchedAt).not.toBeNull();
    expect(res.tasks.length).toBeGreaterThan(0);
  });

  it('失败: loadStatus=error + error msg', async () => {
    // 临时切换到 real 模式 + mock fetch 失败
    setUseMockApi(false);
    const original = global.fetch;
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ message: 'DB connection lost' }),
    }) as never;
    try {
      await expect(useQueueStore.getState().fetchTasks()).rejects.toThrow('DB connection lost');
      const s = useQueueStore.getState();
      expect(s.loadStatus).toBe('error');
      expect(s.error).toContain('DB connection lost');
    } finally {
      global.fetch = original;
      setUseMockApi(true);
    }
  });

  it('并发防护: 第二次调用在 loading 中直接返回空', async () => {
    const p1 = useQueueStore.getState().fetchTasks();
    // loading 期间再调一次
    const p2 = useQueueStore.getState().fetchTasks();
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.tasks.length).toBeGreaterThan(0);
    expect(r2.tasks).toEqual([]); // 第二次被拦截
  });
});

describe('useQueueStore TASKS_MAX (I4 不变式)', () => {
  beforeEach(() => {
    useQueueStore.getState().reset();
  });

  it('TASKS_MAX = 200', () => {
    expect(TASKS_MAX).toBe(200);
  });

  it('batchUpdate 超 200 时截断', () => {
    const tasks: Task[] = [];
    for (let i = 0; i < 250; i++) {
      tasks.push(makeTask(`t${i}`));
    }
    useQueueStore.getState().batchUpdate(tasks);
    expect(useQueueStore.getState().tasks.size).toBeLessThanOrEqual(200);
  });
});

describe('selectors', () => {
  beforeEach(() => {
    useQueueStore.getState().reset();
  });

  it('selectTasksCount: 返回 tasks.size', () => {
    useQueueStore.getState().upsertTask(makeTask('1'));
    useQueueStore.getState().upsertTask(makeTask('2'));
    const state = useQueueStore.getState();
    expect(selectTasksCount(state)).toBe(2);
  });
});
