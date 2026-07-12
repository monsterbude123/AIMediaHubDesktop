// src/shared/validators/queueSort.ts
// 16-bottom-panel-queue: 排序校验 + 排序函数
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §4
// 与 domain-models §3 useQueueSortStore 对齐

import type { Task } from '@shared/types/task';
import { PRIORITY_ORDER } from './task';

export type QueueSortBy = 'createdAt-desc' | 'createdAt-asc' | 'priority-desc';

export const QUEUE_SORT_OPTIONS: readonly QueueSortBy[] = [
  'createdAt-desc',
  'createdAt-asc',
  'priority-desc',
] as const;

/**
 * 类型守卫：判断 s 是否为合法 QueueSortBy
 * @param s 任意值
 */
export function isValidQueueSort(s: unknown): s is QueueSortBy {
  return typeof s === 'string' && (QUEUE_SORT_OPTIONS as readonly string[]).includes(s);
}

/**
 * 解析 raw 字符串为 QueueSortBy，非法值回退默认
 * @param raw 原始字符串（可来自 localStorage）
 */
export function parseQueueSort(raw: string | null | undefined): QueueSortBy {
  if (raw && isValidQueueSort(raw)) return raw;
  return 'createdAt-desc'; // 默认值（INV-001）
}

/**
 * 对任务数组应用指定排序（不修改原数组）
 * @param tasks 任务数组或可迭代对象
 * @param sortBy 排序方式
 */
export function sortTasks(
  tasks: Iterable<Task> | Task[],
  sortBy: QueueSortBy,
): Task[] {
  const arr = Array.from(tasks);
  switch (sortBy) {
    case 'createdAt-desc':
      return arr.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case 'createdAt-asc':
      return arr.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    case 'priority-desc':
      return arr.sort((a, b) => {
        const pa = PRIORITY_ORDER[b.priority] - PRIORITY_ORDER[a.priority];
        if (pa !== 0) return pa;
        return b.createdAt.localeCompare(a.createdAt); // 同优先级按 createdAt 倒序
      });
  }
}
