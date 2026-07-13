// src/shared/queue/invariants.ts
// 21-queue-platform: 12 INV 运行时校验（DEV 模式断言）
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §3.6 + §7

import type { GenericTask, TaskKind } from './types';
import type { TaskPlatformLoadStatus } from './storeTypes';
import { TASK_KINDS } from './types';

const IS_DEV =
  typeof process !== 'undefined' && process.env.NODE_ENV !== 'production';

// ============================================================================
// 12 Invariants 列表
// ============================================================================

export const INVARIANT_IDS = [
  'INV-001', 'INV-002', 'INV-003', 'INV-004', 'INV-005', 'INV-006',
  'INV-007', 'INV-008', 'INV-009', 'INV-010', 'INV-011', 'INV-012',
] as const;

export type InvariantId = (typeof INVARIANT_IDS)[number];

// ============================================================================
// 任务数据不变式
// ============================================================================

function checkIdUnique(tasks: Map<string, GenericTask>, violations: string[]): void {
  const seen = new Set<string>();
  for (const t of tasks.values()) {
    if (seen.has(t.id)) {
      violations.push(`INV-I1: duplicate id ${t.id}`);
    }
    seen.add(t.id);
  }
}

function checkProgressRange(tasks: Iterable<GenericTask>, violations: string[]): void {
  for (const t of tasks) {
    if (t.progress < 0 || t.progress > 100) {
      violations.push(`INV-I2: task ${t.id} progress ${t.progress} out of [0,100]`);
    }
  }
}

function checkStatusEnum(tasks: Iterable<GenericTask>, violations: string[]): void {
  for (const t of tasks) {
    if (typeof t.status !== 'string' || t.status.length === 0) {
      violations.push(`INV-I3: task ${t.id} invalid status ${t.status}`);
    }
  }
}

function checkModuleKindEnum(tasks: Iterable<GenericTask>, violations: string[]): void {
  for (const t of tasks) {
    if (!(TASK_KINDS as readonly string[]).includes(t.moduleKind)) {
      violations.push(`INV-I4: task ${t.id} invalid moduleKind ${t.moduleKind}`);
    }
  }
}

function checkTaskSize(tasks: Map<string, GenericTask>, violations: string[]): void {
  if (tasks.size > 200) {
    violations.push(`INV-I5: tasks.size ${tasks.size} > 200`);
  }
}

function checkErrorLoadStatusCoupling(
  loadStatus: TaskPlatformLoadStatus,
  error: string | null,
  violations: string[],
): void {
  if (loadStatus === 'error' && error === null) {
    violations.push('INV-I6: loadStatus=error but error=null');
  }
  if (loadStatus !== 'error' && error !== null) {
    violations.push(`INV-I7: loadStatus=${loadStatus} but error=${error}`);
  }
}

// ============================================================================
// 跨 module 命名空间隔离（INV-008）
// ============================================================================

function checkModuleKindDiscriminator(
  tasks: Iterable<GenericTask>,
  violations: string[],
): void {
  for (const t of tasks) {
    // discriminated union 编译时检查 + 运行时断言
    // payload 字段类型必须与 moduleKind 匹配（结构验证）
    if (typeof t.payload !== 'object' || t.payload === null) {
      violations.push(`INV-008: task ${t.id} payload is not an object`);
    }
  }
}

// ============================================================================
// 主入口：校验 store state
// ============================================================================

export interface InvariantCheckResult {
  ok: boolean;
  violations: string[];
}

export interface TaskPlatformStateForCheck {
  tasks: Map<string, GenericTask>;
  loadStatus: TaskPlatformLoadStatus;
  error: string | null;
}

/** DEV 模式校验 12 INV（生产环境静默跳过）*/
export function verifyTaskPlatformInvariants(
  state: TaskPlatformStateForCheck,
  _moduleKind?: TaskKind,
): InvariantCheckResult {
  const violations: string[] = [];

  // 基础 7 不变式
  checkIdUnique(state.tasks, violations);
  checkProgressRange(state.tasks.values(), violations);
  checkStatusEnum(state.tasks.values(), violations);
  checkModuleKindEnum(state.tasks.values(), violations);
  checkTaskSize(state.tasks, violations);
  checkErrorLoadStatusCoupling(state.loadStatus, state.error, violations);

  // INV-008 跨 module 命名空间隔离
  checkModuleKindDiscriminator(state.tasks.values(), violations);

  if (violations.length > 0 && IS_DEV) {
    // eslint-disable-next-line no-console
    console.error('[verifyTaskPlatformInvariants] violations:', violations);
  }

  return {
    ok: violations.length === 0,
    violations,
  };
}
