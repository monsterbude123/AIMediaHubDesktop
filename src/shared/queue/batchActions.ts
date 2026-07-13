// src/shared/queue/batchActions.ts
// 21-queue-platform: 批量按钮 + 批量计数（4 module 复用）
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §6
// 复用 16 countBatchable + 4 按钮规则（扩展 7 状态）

import type { GenericTask, TaskKind } from './types';

// ============================================================================
// BatchCounts 类型
// ============================================================================

export interface BatchCounts {
  pending: number;
  running: number;
  paused: number;
  completed: number;
  failed: number;
  cancelled: number;
  cancelling: number;
}

const ZERO_COUNTS: BatchCounts = {
  pending: 0,
  running: 0,
  paused: 0,
  completed: 0,
  failed: 0,
  cancelled: 0,
  cancelling: 0,
};

// ============================================================================
// 批量计数（4 module 共享 + 按 moduleKind 过滤）
// ============================================================================

/** 统计所有 task 按状态分组的数量 */
export function countBatchable(tasks: Iterable<GenericTask>): BatchCounts {
  const counts: BatchCounts = { ...ZERO_COUNTS };
  for (const t of tasks) {
    const key = t.status as keyof BatchCounts;
    if (key in counts) {
      counts[key]++;
    }
  }
  return counts;
}

/** 按 moduleKind 统计（单 module 内 NG-5 限制）*/
export function countBatchableByModule(tasks: Iterable<GenericTask>, kind: TaskKind): BatchCounts {
  const counts: BatchCounts = { ...ZERO_COUNTS };
  for (const t of tasks) {
    if (t.moduleKind !== kind) continue;
    const key = t.status as keyof BatchCounts;
    if (key in counts) {
      counts[key]++;
    }
  }
  return counts;
}

// ============================================================================
// 4 按钮启用条件
// ============================================================================

/** 批量暂停：仅当有 running 任务时启用 */
export function canBatchPause(counts: BatchCounts): boolean {
  return counts.running > 0;
}

/** 批量取消：当 pending + running + paused + cancelling > 0 时启用 */
export function canBatchCancel(counts: BatchCounts): boolean {
  return counts.pending + counts.running + counts.paused + counts.cancelling > 0;
}

/** 批量重试：仅当有 failed 任务时启用 */
export function canBatchRetry(counts: BatchCounts): boolean {
  return counts.failed > 0;
}

/** 清除已完成：当 completed + cancelled > 0 时启用 */
export function canClearCompleted(counts: BatchCounts): boolean {
  return counts.completed + counts.cancelled > 0;
}

// ============================================================================
// 跨 module 汇总（用于 StatusBar「N 项」计数）
// ============================================================================

/** 全模块任务总数 */
export function countTotalTasks(tasks: Iterable<GenericTask>): number {
  let n = 0;
  for (const _t of tasks) n++; // eslint-disable-line @typescript-eslint/no-unused-vars
  return n;
}

/** 按 module 分组计数（per-module 计数）*/
export function countByModule(tasks: Iterable<GenericTask>): Record<TaskKind, number> {
  const result: Record<TaskKind, number> = { task: 0, model: 0, asset: 0, diagnostic: 0 };
  for (const t of tasks) {
    result[t.moduleKind]++;
  }
  return result;
}
