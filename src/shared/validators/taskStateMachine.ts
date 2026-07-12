// src/shared/validators/taskStateMachine.ts
// 16-bottom-panel-queue: 任务状态机转换校验
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §2
// 与 03-task-queue §3 状态机对齐

import type { TaskStatus } from '@shared/types/task';

/** 合法转换矩阵（与 validation-rules.md §2.1 一致） */
const VALID_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  pending: ['running', 'cancelled', 'cancelling'],
  running: ['paused', 'completed', 'failed', 'cancelled', 'cancelling'],
  paused: ['pending', 'running', 'cancelled', 'cancelling'],
  completed: [], // 终态
  failed: ['pending'], // 允许 retry
  cancelled: [], // 终态
  cancelling: ['cancelled', 'completed', 'failed'], // 取消中 → 终态
};

/**
 * 判断 from → to 是否为合法状态转换
 * 同一状态视为幂等，返回 true
 * @param from 起始状态
 * @param to 目标状态
 */
export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  if (from === to) return true;
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * 断言 from → to 合法，非法则抛 Error
 * @param from 起始状态
 * @param to 目标状态
 * @throws Error 当转换非法时
 */
export function assertTransition(from: TaskStatus, to: TaskStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Illegal state transition: ${from} → ${to}`);
  }
}
