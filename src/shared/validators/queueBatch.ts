// src/shared/validators/queueBatch.ts
// 16-bottom-panel-queue: 批量操作计数
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §5

import type { Task } from '@shared/types/task';

export interface BatchCounts {
  running: number;
  pending: number;
  paused: number;
  failed: number;
  completed: number;
  cancelled: number;
  cancelling: number;
}

/**
 * 按状态分组统计任务数量
 * @param tasks 任务可迭代对象
 */
export function countBatchable(tasks: Iterable<Task>): BatchCounts {
  const counts: BatchCounts = {
    running: 0,
    pending: 0,
    paused: 0,
    failed: 0,
    completed: 0,
    cancelled: 0,
    cancelling: 0,
  };
  for (const t of tasks) {
    counts[t.status]++;
  }
  return counts;
}

/**
 * 判断是否有可批处理任务（用于工具栏按钮启用条件）
 * @param counts 批量计数
 * @param op 批量操作类型
 */
export function hasBatchable(
  counts: BatchCounts,
  op: 'pause' | 'cancel' | 'retry' | 'clear',
): boolean {
  switch (op) {
    case 'pause':
      return counts.running > 0;
    case 'cancel':
      return counts.running + counts.pending + counts.paused > 0;
    case 'retry':
      return counts.failed > 0;
    case 'clear':
      return counts.completed + counts.cancelled > 0;
  }
}
