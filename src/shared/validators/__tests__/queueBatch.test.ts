// src/shared/validators/__tests__/queueBatch.test.ts
// 16-bottom-panel-queue: 批量操作计数单元测试
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §5
// M1-T3 — 4+ 用例

import { describe, it, expect } from 'vitest';
import { countBatchable } from '../queueBatch';
import type { Task } from '@shared/types/task';

function makeTask(id: string, status: Task['status']): Task {
  return {
    id,
    name: `task-${id}`,
    model: 'SD XL',
    status,
    priority: 'normal',
    progress: 0,
    createdAt: '2026-07-12T00:00:00.000Z',
  };
}

describe('countBatchable', () => {
  it('空列表: 全部 0', () => {
    expect(countBatchable([])).toEqual({
      running: 0,
      pending: 0,
      paused: 0,
      failed: 0,
      completed: 0,
      cancelled: 0,
      cancelling: 0,
    });
  });

  it('混合状态: 按状态正确分组', () => {
    const tasks = [
      makeTask('1', 'running'),
      makeTask('2', 'running'),
      makeTask('3', 'pending'),
      makeTask('4', 'failed'),
      makeTask('5', 'completed'),
      makeTask('6', 'paused'),
      makeTask('7', 'cancelled'),
    ];
    expect(countBatchable(tasks)).toEqual({
      running: 2,
      pending: 1,
      failed: 1,
      completed: 1,
      paused: 1,
      cancelled: 1,
      cancelling: 0,
    });
  });

  it('同状态: 全部计入对应字段', () => {
    const tasks = [
      makeTask('1', 'running'),
      makeTask('2', 'running'),
      makeTask('3', 'running'),
    ];
    const counts = countBatchable(tasks);
    expect(counts.running).toBe(3);
    expect(counts.pending).toBe(0);
    expect(counts.completed).toBe(0);
  });

  it('支持 Iterable 输入 (Map.values())', () => {
    const map = new Map<string, Task>();
    map.set('1', makeTask('1', 'running'));
    map.set('2', makeTask('2', 'pending'));
    const counts = countBatchable(map.values());
    expect(counts.running).toBe(1);
    expect(counts.pending).toBe(1);
  });
});
