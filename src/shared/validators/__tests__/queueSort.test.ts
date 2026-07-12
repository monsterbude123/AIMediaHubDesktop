// src/shared/validators/__tests__/queueSort.test.ts
// 16-bottom-panel-queue: 排序校验器单元测试
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §4
// M1-T3 — 5+ 用例

import { describe, it, expect } from 'vitest';
import {
  isValidQueueSort,
  parseQueueSort,
  sortTasks,
  QUEUE_SORT_OPTIONS,
} from '../queueSort';
import type { Task } from '@shared/types/task';

function makeTask(id: string, createdAt: string, priority: Task['priority'] = 'normal'): Task {
  return {
    id,
    name: `task-${id}`,
    model: 'SD XL',
    status: 'pending',
    priority,
    progress: 0,
    createdAt,
  };
}

describe('isValidQueueSort', () => {
  it('合法 sortBy 全部通过', () => {
    expect(isValidQueueSort('createdAt-desc')).toBe(true);
    expect(isValidQueueSort('createdAt-asc')).toBe(true);
    expect(isValidQueueSort('priority-desc')).toBe(true);
  });

  it('非法 sortBy 全部拒绝', () => {
    expect(isValidQueueSort('invalid')).toBe(false);
    expect(isValidQueueSort(null)).toBe(false);
    expect(isValidQueueSort(123)).toBe(false);
  });

  it('QUEUE_SORT_OPTIONS 暴露完整字面量列表', () => {
    expect(QUEUE_SORT_OPTIONS).toEqual(['createdAt-desc', 'createdAt-asc', 'priority-desc']);
  });
});

describe('parseQueueSort', () => {
  it('合法值: 原样返回', () => {
    expect(parseQueueSort('priority-desc')).toBe('priority-desc');
    expect(parseQueueSort('createdAt-asc')).toBe('createdAt-asc');
  });

  it('非法值: 降级为 createdAt-desc', () => {
    expect(parseQueueSort('invalid')).toBe('createdAt-desc');
    expect(parseQueueSort(null)).toBe('createdAt-desc');
    expect(parseQueueSort(undefined)).toBe('createdAt-desc');
    expect(parseQueueSort('')).toBe('createdAt-desc');
  });
});

describe('sortTasks', () => {
  it('createdAt-desc: 最新任务在前', () => {
    const tasks = [
      makeTask('a', '2026-07-09T10:00:00.000Z'),
      makeTask('b', '2026-07-09T12:00:00.000Z'),
      makeTask('c', '2026-07-09T11:00:00.000Z'),
    ];
    const sorted = sortTasks(tasks, 'createdAt-desc');
    expect(sorted.map((t) => t.id)).toEqual(['b', 'c', 'a']);
  });

  it('createdAt-asc: 最旧任务在前', () => {
    const tasks = [
      makeTask('a', '2026-07-09T10:00:00.000Z'),
      makeTask('b', '2026-07-09T12:00:00.000Z'),
      makeTask('c', '2026-07-09T11:00:00.000Z'),
    ];
    const sorted = sortTasks(tasks, 'createdAt-asc');
    expect(sorted.map((t) => t.id)).toEqual(['a', 'c', 'b']);
  });

  it('priority-desc: urgent 在前, 同优先级按 createdAt 倒序 tiebreak', () => {
    const tasks = [
      makeTask('a', '2026-07-09T10:00:00.000Z', 'low'),
      makeTask('b', '2026-07-09T12:00:00.000Z', 'urgent'),
      makeTask('c', '2026-07-09T11:00:00.000Z', 'normal'),
      makeTask('d', '2026-07-09T13:00:00.000Z', 'urgent'),
      makeTask('e', '2026-07-09T09:00:00.000Z', 'urgent'),
    ];
    const sorted = sortTasks(tasks, 'priority-desc');
    // urgent 优先 (e/b/d 三个, 倒序), 然后 normal (c), 最后 low (a)
    expect(sorted.map((t) => t.id)).toEqual(['d', 'b', 'e', 'c', 'a']);
  });

  it('不修改原数组', () => {
    const tasks = [
      makeTask('a', '2026-07-09T10:00:00.000Z'),
      makeTask('b', '2026-07-09T12:00:00.000Z'),
    ];
    const original = [...tasks];
    sortTasks(tasks, 'createdAt-desc');
    expect(tasks).toEqual(original);
  });
});
