// src/shared/validators/task.ts
// 16-bottom-panel-queue: 任务数据校验器
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §1
// 与 03-task-queue §3-4 状态枚举对齐

import type { TaskPriority, TaskStatus } from '@shared/types/task';

/** 7 状态白名单（与 TaskStatus 联合类型一致） */
export const TASK_STATUSES = [
  'pending',
  'running',
  'paused',
  'completed',
  'failed',
  'cancelled',
  'cancelling',
] as const;

/** 4 优先级白名单 */
export const TASK_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;

/** 优先级数值映射（排序用） */
export const PRIORITY_ORDER: Record<TaskPriority, number> = {
  low: 1,
  normal: 2,
  high: 3,
  urgent: 4,
};

/** progress 范围 */
export const PROGRESS_MIN = 0;
export const PROGRESS_MAX = 100;

/** 状态 emoji 映射（spec §6.1 + prototypes §3 视觉表） */
const STATUS_EMOJI: Record<TaskStatus, string> = {
  pending: '⏳',
  running: '🔄',
  paused: '⏸',
  completed: '✅',
  failed: '❌',
  cancelled: '🚫',
  cancelling: '⟳',
};

/**
 * 类型守卫：判断 s 是否为合法 TaskStatus
 * @param s 任意值
 */
export function isValidTaskStatus(s: unknown): s is TaskStatus {
  return typeof s === 'string' && (TASK_STATUSES as readonly string[]).includes(s);
}

/**
 * 类型守卫：判断 p 是否为合法 TaskPriority
 * @param p 任意值
 */
export function isValidTaskPriority(p: unknown): p is TaskPriority {
  return typeof p === 'string' && (TASK_PRIORITIES as readonly string[]).includes(p);
}

/**
 * 类型守卫：判断 p 是否在 [0, 100] 范围内
 * @param p 任意值
 */
export function isValidProgress(p: unknown): p is number {
  return (
    typeof p === 'number' && Number.isFinite(p) && p >= PROGRESS_MIN && p <= PROGRESS_MAX
  );
}

/**
 * 钳制 progress 到 [0, 100]
 * @param p 任意数字
 */
export function clampProgress(p: number): number {
  if (Number.isNaN(p)) return PROGRESS_MIN;
  return Math.max(PROGRESS_MIN, Math.min(PROGRESS_MAX, p));
}

/**
 * 获取状态对应 emoji
 * @param status 任务状态
 */
export function getStatusEmoji(status: TaskStatus): string {
  return STATUS_EMOJI[status];
}

/** ISO 8601 时间戳正则（与 03-task-queue §3.4 一致） */
const ISO_8601_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

/**
 * 类型守卫：判断 s 是否为合法 ISO 8601 时间戳
 * @param s 任意值
 */
export function isValidISOTimestamp(s: unknown): s is string {
  return typeof s === 'string' && ISO_8601_REGEX.test(s) && !Number.isNaN(Date.parse(s));
}
