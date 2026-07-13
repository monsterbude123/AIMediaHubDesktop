// src/shared/queue/__tests__/sort.test.ts
// 21-queue-platform: 排序 + 跨 module 过滤
// Authority: docs/specs/changes/21-queue-platform/contracts/validation-rules.md §4

import { describe, it, expect, vi } from 'vitest';
import {
  sortTasksByPlatform,
  isValidTaskPlatformSort,
  parseTaskPlatformSort,
  filterTasksByModule,
} from '../sort';
import { createEmptyTask, type GenericTask } from '../types';

function makeTask(
  id: string,
  overrides: Partial<{
    createdAt: string;
    priority: 'low' | 'normal' | 'high' | 'urgent';
    status: 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'cancelling';
    moduleKind: 'task' | 'model' | 'asset' | 'diagnostic';
  }> = {},
): GenericTask {
  return {
    ...createEmptyTask('task', id, id),
    createdAt: '2026-07-13T00:00:00.000Z',
    ...overrides,
  } as GenericTask;
}

describe('isValidTaskPlatformSort', () => {
  it('4 sortBy 全合法', () => {
    expect(isValidTaskPlatformSort('createdAt-desc')).toBe(true);
    expect(isValidTaskPlatformSort('createdAt-asc')).toBe(true);
    expect(isValidTaskPlatformSort('priority-desc')).toBe(true);
    expect(isValidTaskPlatformSort('status')).toBe(true);
  });

  it('非法 sortBy 拒绝', () => {
    expect(isValidTaskPlatformSort('unknown')).toBe(false);
    expect(isValidTaskPlatformSort('')).toBe(false);
  });
});

describe('parseTaskPlatformSort (降级)', () => {
  it('合法值透传', () => {
    expect(parseTaskPlatformSort('priority-desc')).toBe('priority-desc');
  });

  it('非法值 → console.warn + 默认 createdAt-desc', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(parseTaskPlatformSort('unknown')).toBe('createdAt-desc');
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});

describe('sortTasksByPlatform', () => {
  it('createdAt-desc: 最新在前', () => {
    const tasks = [
      makeTask('1', { createdAt: '2026-07-13T01:00:00.000Z' }),
      makeTask('2', { createdAt: '2026-07-13T03:00:00.000Z' }),
      makeTask('3', { createdAt: '2026-07-13T02:00:00.000Z' }),
    ];
    const sorted = sortTasksByPlatform(tasks, 'createdAt-desc');
    expect(sorted.map((t) => t.id)).toEqual(['2', '3', '1']);
  });

  it('createdAt-asc: 最早在前', () => {
    const tasks = [
      makeTask('1', { createdAt: '2026-07-13T03:00:00.000Z' }),
      makeTask('2', { createdAt: '2026-07-13T01:00:00.000Z' }),
    ];
    const sorted = sortTasksByPlatform(tasks, 'createdAt-asc');
    expect(sorted.map((t) => t.id)).toEqual(['2', '1']);
  });

  it('priority-desc: urgent 在前', () => {
    const tasks = [
      makeTask('1', { priority: 'low' }),
      makeTask('2', { priority: 'urgent' }),
      makeTask('3', { priority: 'high' }),
      makeTask('4', { priority: 'normal' }),
    ];
    const sorted = sortTasksByPlatform(tasks, 'priority-desc');
    expect(sorted.map((t) => t.id)).toEqual(['2', '3', '4', '1']);
  });

  it('priority-desc: 同优先级按 createdAt desc tiebreak', () => {
    const tasks = [
      makeTask('1', { priority: 'urgent', createdAt: '2026-07-13T01:00:00.000Z' }),
      makeTask('2', { priority: 'urgent', createdAt: '2026-07-13T02:00:00.000Z' }),
    ];
    const sorted = sortTasksByPlatform(tasks, 'priority-desc');
    expect(sorted.map((t) => t.id)).toEqual(['2', '1']);
  });

  it('status: running 优先于 pending 优先于 completed', () => {
    const tasks = [
      makeTask('1', { status: 'completed' }),
      makeTask('2', { status: 'running' }),
      makeTask('3', { status: 'pending' }),
    ];
    const sorted = sortTasksByPlatform(tasks, 'status');
    expect(sorted.map((t) => t.id)).toEqual(['2', '3', '1']);
  });

  it('原数组不被修改（纯函数）', () => {
    const tasks = [
      makeTask('1', { createdAt: '2026-07-13T02:00:00.000Z' }),
      makeTask('2', { createdAt: '2026-07-13T01:00:00.000Z' }),
    ];
    const originalIds = tasks.map((t) => t.id);
    sortTasksByPlatform(tasks, 'createdAt-asc');
    expect(tasks.map((t) => t.id)).toEqual(originalIds);
  });
});

describe('filterTasksByModule', () => {
  it('按 moduleKind 过滤', () => {
    const tasks: GenericTask[] = [
      makeTask('t1', { moduleKind: 'task' }),
      makeTask('m1', { moduleKind: 'model' }),
      makeTask('a1', { moduleKind: 'asset' }),
      makeTask('d1', { moduleKind: 'diagnostic' }),
    ];
    expect(filterTasksByModule(tasks, 'task').map((t) => t.id)).toEqual(['t1']);
    expect(filterTasksByModule(tasks, 'model').map((t) => t.id)).toEqual(['m1']);
    expect(filterTasksByModule(tasks, 'asset').map((t) => t.id)).toEqual(['a1']);
    expect(filterTasksByModule(tasks, 'diagnostic').map((t) => t.id)).toEqual(['d1']);
  });

  it('无匹配 → 空数组', () => {
    const tasks: GenericTask[] = [makeTask('t1', { moduleKind: 'task' })];
    expect(filterTasksByModule(tasks, 'model')).toEqual([]);
  });
});
