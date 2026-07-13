// src/shared/queue/__tests__/batchActions.test.ts
// 21-queue-platform: 批量按钮 + 跨 module 计数
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §6

import { describe, it, expect } from 'vitest';
import {
  countBatchable,
  countBatchableByModule,
  canBatchPause,
  canBatchCancel,
  canBatchRetry,
  canClearCompleted,
  countByModule,
  countTotalTasks,
} from '../batchActions';
import { createEmptyTask, type GenericTask } from '../types';

function makeTask(
  id: string,
  overrides: Partial<{
    status: 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'cancelling';
    moduleKind: 'task' | 'model' | 'asset' | 'diagnostic';
  }> = {},
): GenericTask {
  return {
    ...createEmptyTask('task', id, id),
    ...overrides,
  } as GenericTask;
}

describe('countBatchable (7 状态分组)', () => {
  it('空集合 → 全 0', () => {
    const counts = countBatchable([]);
    expect(counts).toEqual({
      pending: 0, running: 0, paused: 0, completed: 0,
      failed: 0, cancelled: 0, cancelling: 0,
    });
  });

  it('多状态混合计数', () => {
    const tasks: GenericTask[] = [
      makeTask('1', { status: 'running' }),
      makeTask('2', { status: 'running' }),
      makeTask('3', { status: 'pending' }),
      makeTask('4', { status: 'completed' }),
      makeTask('5', { status: 'failed' }),
    ];
    const counts = countBatchable(tasks);
    expect(counts.running).toBe(2);
    expect(counts.pending).toBe(1);
    expect(counts.completed).toBe(1);
    expect(counts.failed).toBe(1);
  });
});

describe('countBatchableByModule (单 module 隔离)', () => {
  it('只统计指定 module', () => {
    const tasks: GenericTask[] = [
      makeTask('t1', { status: 'running', moduleKind: 'task' }),
      makeTask('m1', { status: 'running', moduleKind: 'model' }),
      makeTask('m2', { status: 'pending', moduleKind: 'model' }),
    ];
    const counts = countBatchableByModule(tasks, 'model');
    expect(counts.running).toBe(1);
    expect(counts.pending).toBe(1);
  });

  it('其他 module 不计入', () => {
    const tasks: GenericTask[] = [
      makeTask('t1', { status: 'running', moduleKind: 'task' }),
    ];
    const counts = countBatchableByModule(tasks, 'model');
    expect(counts.running).toBe(0);
  });
});

describe('4 按钮启用条件', () => {
  it('canBatchPause: 有 running 才启用', () => {
    expect(canBatchPause(countBatchable([]))).toBe(false);
    expect(canBatchPause({ ...countBatchable([]), running: 1 })).toBe(true);
  });

  it('canBatchCancel: pending/running/paused/cancelling 任一', () => {
    expect(canBatchCancel(countBatchable([]))).toBe(false);
    expect(canBatchCancel({ ...countBatchable([]), pending: 1 })).toBe(true);
    expect(canBatchCancel({ ...countBatchable([]), running: 1 })).toBe(true);
    expect(canBatchCancel({ ...countBatchable([]), paused: 1 })).toBe(true);
    expect(canBatchCancel({ ...countBatchable([]), cancelling: 1 })).toBe(true);
  });

  it('canBatchRetry: 仅 failed', () => {
    expect(canBatchRetry(countBatchable([]))).toBe(false);
    expect(canBatchRetry({ ...countBatchable([]), failed: 1 })).toBe(true);
  });

  it('canClearCompleted: completed + cancelled', () => {
    expect(canClearCompleted(countBatchable([]))).toBe(false);
    expect(canClearCompleted({ ...countBatchable([]), completed: 1 })).toBe(true);
    expect(canClearCompleted({ ...countBatchable([]), cancelled: 1 })).toBe(true);
  });
});

describe('countByModule / countTotalTasks', () => {
  it('countByModule: 按 4 Kind 分组', () => {
    const tasks: GenericTask[] = [
      makeTask('t1', { moduleKind: 'task' }),
      makeTask('t2', { moduleKind: 'task' }),
      makeTask('m1', { moduleKind: 'model' }),
    ];
    const counts = countByModule(tasks);
    expect(counts.task).toBe(2);
    expect(counts.model).toBe(1);
    expect(counts.asset).toBe(0);
    expect(counts.diagnostic).toBe(0);
  });

  it('countTotalTasks: 全模块总数', () => {
    const tasks: GenericTask[] = [
      makeTask('t1', { moduleKind: 'task' }),
      makeTask('m1', { moduleKind: 'model' }),
      makeTask('a1', { moduleKind: 'asset' }),
      makeTask('d1', { moduleKind: 'diagnostic' }),
    ];
    expect(countTotalTasks(tasks)).toBe(4);
  });
});
