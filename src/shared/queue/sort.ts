// src/shared/queue/sort.ts
// 21-queue-platform: 排序函数（4 mode）+ 跨 module 排序
// Authority: docs/specs/changes/21-queue-platform/contracts/validation-rules.md §4
// 复用 16 sortTasksByQueue 模式

import type { GenericTask, TaskKind } from './types';
import type { TaskPriority } from '@shared/types/task';
import { PRIORITY_ORDER } from './validators';

// ============================================================================
// SortBy 枚举
// ============================================================================

export type TaskPlatformSortBy =
  | 'createdAt-desc'   // 默认
  | 'createdAt-asc'
  | 'priority-desc'
  | 'status';

export const TASK_PLATFORM_SORT_OPTIONS: readonly TaskPlatformSortBy[] = [
  'createdAt-desc', 'createdAt-asc', 'priority-desc', 'status',
] as const;

const DEFAULT_SORT_BY: TaskPlatformSortBy = 'createdAt-desc';

/** 校验合法 sortBy */
export function isValidTaskPlatformSort(s: unknown): s is TaskPlatformSortBy {
  return typeof s === 'string' && (TASK_PLATFORM_SORT_OPTIONS as readonly string[]).includes(s);
}

/** 解析 sortBy（非法值 console.warn 降级为默认）*/
export function parseTaskPlatformSort(json: unknown): TaskPlatformSortBy {
  if (isValidTaskPlatformSort(json)) return json;
  // eslint-disable-next-line no-console
  console.warn('[parseTaskPlatformSort] invalid sortBy:', json, '— fallback to', DEFAULT_SORT_BY);
  return DEFAULT_SORT_BY;
}

// ============================================================================
// 状态排序权重（status 排序时使用）
// ============================================================================

const STATUS_ORDER: Record<string, number> = {
  running: 1,
  pending: 2,
  paused: 3,
  cancelling: 4,
  failed: 5,
  cancelled: 6,
  completed: 7,
};

// ============================================================================
// 排序函数
// ============================================================================

/** 按 sortBy 排序任务列表（纯函数，不修改原数组）*/
export function sortTasksByPlatform(
  tasks: GenericTask[],
  sortBy: TaskPlatformSortBy,
): GenericTask[] {
  const result = [...tasks];
  switch (sortBy) {
    case 'createdAt-desc':
      result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return result;
    case 'createdAt-asc':
      result.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return result;
    case 'priority-desc':
      result.sort((a, b) => {
        const pa = PRIORITY_ORDER[a.priority as TaskPriority] ?? 0;
        const pb = PRIORITY_ORDER[b.priority as TaskPriority] ?? 0;
        if (pa !== pb) return pb - pa;
        // 同优先级按 createdAt desc tiebreak
        return b.createdAt.localeCompare(a.createdAt);
      });
      return result;
    case 'status':
      result.sort((a, b) => {
        const sa = STATUS_ORDER[a.status] ?? 99;
        const sb = STATUS_ORDER[b.status] ?? 99;
        if (sa !== sb) return sa - sb;
        return b.createdAt.localeCompare(a.createdAt);
      });
      return result;
  }
}

// ============================================================================
// 按 moduleKind 过滤 + 排序
// ============================================================================

/** 按 moduleKind 过滤任务 */
export function filterTasksByModule(tasks: GenericTask[], kind: TaskKind): GenericTask[] {
  return tasks.filter((t) => t.moduleKind === kind);
}
