// src/stores/__tests__/taskPlatformStore.test.ts
// 21-queue-platform: useTaskPlatformStore 17 actions 单元测试
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §3

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  useTaskPlatformStore,
  selectTasksByModule,
  selectTasksCount,
  TASKS_MAX,
} from '../taskPlatformStore';
import type { GenericTask } from '@shared/queue/types';
import { createEmptyTask } from '@shared/queue/types';

function makeTask(
  id: string,
  overrides: Partial<{
    moduleKind: 'task' | 'model' | 'asset' | 'diagnostic';
    status: 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'cancelling';
    progress: number;
  }> = {},
): GenericTask {
  const moduleKind = overrides.moduleKind ?? 'task';
  return {
    ...createEmptyTask(moduleKind, id, id),
    ...overrides,
  } as GenericTask;
}

describe('useTaskPlatformStore 基础', () => {
  beforeEach(() => {
    useTaskPlatformStore.getState().reset();
  });

  it('初始 state: tasks 空 + idle + error null', () => {
    const s = useTaskPlatformStore.getState();
    expect(s.tasks.size).toBe(0);
    expect(s.loadStatus).toBe('idle');
    expect(s.error).toBeNull();
    expect(s.sseConnected).toBe(false);
  });

  it('upsertTask: 插入 task', () => {
    useTaskPlatformStore.getState().upsertTask(makeTask('1'));
    expect(useTaskPlatformStore.getState().tasks.get('1')).toBeDefined();
  });

  it('upsertTask: 已存在则覆盖', () => {
    useTaskPlatformStore.getState().upsertTask(makeTask('1', { progress: 10 }));
    useTaskPlatformStore.getState().upsertTask(makeTask('1', { progress: 50 }));
    expect(useTaskPlatformStore.getState().tasks.get('1')?.progress).toBe(50);
  });

  it('batchUpdate: 批量插入', () => {
    useTaskPlatformStore.getState().batchUpdate([makeTask('1'), makeTask('2'), makeTask('3')]);
    expect(useTaskPlatformStore.getState().tasks.size).toBe(3);
  });

  it('optimisticUpdate: 合法状态合并', () => {
    useTaskPlatformStore.getState().upsertTask(makeTask('1', { status: 'running', progress: 30 }));
    useTaskPlatformStore.getState().optimisticUpdate('1', { status: 'cancelling' });
    expect(useTaskPlatformStore.getState().tasks.get('1')?.status).toBe('cancelling');
  });

  it('optimisticUpdate: 任务不存在 → console.warn + no-op', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useTaskPlatformStore.getState().optimisticUpdate('nonexistent', { status: 'cancelling' });
    expect(useTaskPlatformStore.getState().tasks.size).toBe(0);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('optimisticUpdate: 非法状态转换拒绝', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    useTaskPlatformStore.getState().upsertTask(makeTask('1', { status: 'completed' }));
    useTaskPlatformStore.getState().optimisticUpdate('1', { status: 'running' });
    expect(useTaskPlatformStore.getState().tasks.get('1')?.status).toBe('completed');
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('rollbackUpdate: snapshot.id 匹配 → 恢复', () => {
    useTaskPlatformStore.getState().upsertTask(makeTask('1', { progress: 30 }));
    const snapshot = makeTask('1', { progress: 100 });
    useTaskPlatformStore.getState().upsertTask(makeTask('1', { progress: 50 }));
    useTaskPlatformStore.getState().rollbackUpdate('1', snapshot);
    expect(useTaskPlatformStore.getState().tasks.get('1')?.progress).toBe(100);
  });

  it('rollbackUpdate: snapshot.id 不匹配 → throw', () => {
    expect(() => {
      useTaskPlatformStore.getState().rollbackUpdate('1', makeTask('2'));
    }).toThrow();
  });

  it('setSseConnected: 更新状态', () => {
    useTaskPlatformStore.getState().setSseConnected(true);
    expect(useTaskPlatformStore.getState().sseConnected).toBe(true);
  });

  it('clearCompleted: 仅删除 completed + cancelled', () => {
    useTaskPlatformStore.getState().batchUpdate([
      makeTask('1', { status: 'completed' }),
      makeTask('2', { status: 'cancelled' }),
      makeTask('3', { status: 'running' }),
    ]);
    const removed = useTaskPlatformStore.getState().clearCompleted();
    expect(removed).toBe(2);
    expect(useTaskPlatformStore.getState().tasks.size).toBe(1);
    expect(useTaskPlatformStore.getState().tasks.has('3')).toBe(true);
  });

  it('removeTask: 存在则删除', () => {
    useTaskPlatformStore.getState().upsertTask(makeTask('1'));
    expect(useTaskPlatformStore.getState().removeTask('1')).toBe(true);
    expect(useTaskPlatformStore.getState().tasks.size).toBe(0);
  });

  it('removeTask: 不存在 → false', () => {
    expect(useTaskPlatformStore.getState().removeTask('nonexistent')).toBe(false);
  });

  it('reset: 清空 state', () => {
    useTaskPlatformStore.getState().upsertTask(makeTask('1'));
    useTaskPlatformStore.getState().reset();
    expect(useTaskPlatformStore.getState().tasks.size).toBe(0);
    expect(useTaskPlatformStore.getState().loadStatus).toBe('idle');
  });
});

describe('useTaskPlatformStore 6 跨 module actions', () => {
  beforeEach(() => {
    useTaskPlatformStore.getState().reset();
  });

  it('getTasksByModule: 仅返回指定 module', () => {
    useTaskPlatformStore.getState().batchUpdate([
      makeTask('t1', { moduleKind: 'task' }),
      makeTask('m1', { moduleKind: 'model' }),
      makeTask('a1', { moduleKind: 'asset' }),
      makeTask('d1', { moduleKind: 'diagnostic' }),
    ]);
    const tasks = useTaskPlatformStore.getState().getTasksByModule('model');
    expect(tasks.length).toBe(1);
    expect(tasks[0].id).toBe('m1');
  });

  it('getTasksByModule: 无效 kind → 空', () => {
    useTaskPlatformStore.getState().upsertTask(makeTask('1'));
    const tasks = useTaskPlatformStore.getState().getTasksByModule('video' as never);
    expect(tasks).toEqual([]);
  });

  it('selectTasksByModule: selector 正确性', () => {
    useTaskPlatformStore.getState().batchUpdate([
      makeTask('t1', { moduleKind: 'task' }),
      makeTask('m1', { moduleKind: 'model' }),
    ]);
    const tasks = selectTasksByModule('model')(useTaskPlatformStore.getState());
    expect(tasks.length).toBe(1);
  });

  it('selectTasksCount: tasks.size', () => {
    useTaskPlatformStore.getState().batchUpdate([makeTask('1'), makeTask('2')]);
    expect(selectTasksCount(useTaskPlatformStore.getState())).toBe(2);
  });

  it('clearModuleTasks: 本地同步删除单 module', async () => {
    useTaskPlatformStore.getState().batchUpdate([
      makeTask('t1', { moduleKind: 'task' }),
      makeTask('m1', { moduleKind: 'model' }),
      makeTask('m2', { moduleKind: 'model' }),
    ]);
    await useTaskPlatformStore.getState().clearModuleTasks('model');
    const remaining = useTaskPlatformStore.getState().tasks;
    expect(remaining.size).toBe(1);
    expect(remaining.has('t1')).toBe(true);
    expect(remaining.has('m1')).toBe(false);
  });
});

describe('useTaskPlatformStore Module-specific upsert (09/18 接入)', () => {
  beforeEach(() => {
    useTaskPlatformStore.getState().reset();
  });

  it('upsertModelDownload: moduleKind=model 写入', () => {
    const t = createEmptyTask('model', 'm1', 'm1') as Extract<GenericTask, { moduleKind: 'model' }>;
    useTaskPlatformStore.getState().upsertModelDownload(t);
    expect(useTaskPlatformStore.getState().tasks.get('m1')).toBeDefined();
  });

  it('upsertModelDownload: moduleKind=task 拒绝 + console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = createEmptyTask('task', 't1', 't1') as unknown as Extract<GenericTask, { moduleKind: 'model' }>;
    useTaskPlatformStore.getState().upsertModelDownload(t);
    expect(useTaskPlatformStore.getState().tasks.size).toBe(0);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('upsertDiagnosticCollect: moduleKind=diagnostic 写入', () => {
    const t = createEmptyTask('diagnostic', 'd1', 'd1') as Extract<GenericTask, { moduleKind: 'diagnostic' }>;
    useTaskPlatformStore.getState().upsertDiagnosticCollect(t);
    expect(useTaskPlatformStore.getState().tasks.get('d1')).toBeDefined();
  });

  it('upsertDiagnosticCollect: moduleKind=task 拒绝', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = createEmptyTask('task', 't1', 't1') as unknown as Extract<GenericTask, { moduleKind: 'diagnostic' }>;
    useTaskPlatformStore.getState().upsertDiagnosticCollect(t);
    expect(useTaskPlatformStore.getState().tasks.size).toBe(0);
    warnSpy.mockRestore();
  });

  it('upsertAssetProcess: moduleKind=asset 写入', () => {
    const t = createEmptyTask('asset', 'a1', 'a1') as Extract<GenericTask, { moduleKind: 'asset' }>;
    useTaskPlatformStore.getState().upsertAssetProcess(t);
    expect(useTaskPlatformStore.getState().tasks.get('a1')).toBeDefined();
  });
});

describe('useTaskPlatformStore 容量保护 (TASKS_MAX)', () => {
  beforeEach(() => {
    useTaskPlatformStore.getState().reset();
  });

  it('TASKS_MAX = 200', () => {
    expect(TASKS_MAX).toBe(200);
  });

  it('batchUpdate 超过 200 → 截断', () => {
    const tasks: GenericTask[] = [];
    for (let i = 0; i < 250; i++) {
      tasks.push(makeTask(`t${i}`));
    }
    useTaskPlatformStore.getState().batchUpdate(tasks);
    expect(useTaskPlatformStore.getState().tasks.size).toBe(200);
  });
});
