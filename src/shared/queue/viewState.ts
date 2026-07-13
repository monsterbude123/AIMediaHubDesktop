// src/shared/queue/viewState.ts
// 21-queue-platform: 6 视图状态派生（per-module × 4 + 整体 × 4 = 4 状态互斥）
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §5
// 扩展 16 deriveQueueViewState（4 状态 → 6 状态）

import type { GenericTask, TaskKind } from './types';
import type { TaskPlatformLoadStatus } from './storeTypes';

// ============================================================================
// 4 状态互斥类型
// ============================================================================

export type ViewStateKind = 'loading' | 'empty' | 'error' | 'ready';

export interface ViewState {
  kind: ViewStateKind;
  error?: string;
  hasTasks?: boolean;
}

export type ModuleViewStates = Record<TaskKind, ViewState>;

// ============================================================================
// per-module 视图状态派生
// ============================================================================

/**
 * per-module 视图状态派生
 * 规则:
 *  1. loadStatus='loading' → loading
 *  2. loadStatus='error' && error 非空 → error
 *  3. loadStatus='ready' && moduleTasks.length === 0 → empty
 *  4. loadStatus='idle' && moduleTasks.length === 0 → empty
 *  5. 否则 → ready
 */
export function deriveModuleViewState(
  moduleTasks: GenericTask[],
  loadStatus: TaskPlatformLoadStatus,
  error: string | null,
): ViewState {
  if (loadStatus === 'loading') return { kind: 'loading' };
  if (loadStatus === 'error' && error) return { kind: 'error', error };
  if (moduleTasks.length === 0 && (loadStatus === 'ready' || loadStatus === 'idle')) {
    return { kind: 'empty' };
  }
  return { kind: 'ready', hasTasks: moduleTasks.length > 0 };
}

// ============================================================================
// 整体视图状态派生（聚合 4 module）
// ============================================================================

/**
 * 整体视图状态派生
 * 规则（按优先级）:
 *  1. ANY module loading → 整体 loading
 *  2. ANY module error → 整体 error（取第一个 error 消息）
 *  3. ALL module empty（无 ready 任务） → 整体 empty
 *  4. 否则 → 整体 ready
 */
export function deriveOverallViewState(moduleStates: ModuleViewStates): ViewState {
  const allStates = Object.values(moduleStates);

  // 1. ANY loading
  if (allStates.some((s) => s.kind === 'loading')) {
    return { kind: 'loading' };
  }

  // 2. ANY error
  const firstError = allStates.find((s) => s.kind === 'error');
  if (firstError) {
    return { kind: 'error', error: firstError.error };
  }

  // 3. ALL ready 且无 task → empty
  const hasAnyTask = allStates.some((s) => s.kind === 'ready' && s.hasTasks);
  if (!hasAnyTask) {
    return { kind: 'empty' };
  }

  // 4. 整体 ready
  return { kind: 'ready', hasTasks: true };
}

// ============================================================================
// 跨 module 派生：从任务列表提取 per-module 状态
// ============================================================================

/**
 * 给定全量 tasks + loadStatus + error，派生 4 module × 4 状态 + 整体状态
 */
export function deriveTaskPlatformViewState(
  tasks: Iterable<GenericTask>,
  loadStatus: TaskPlatformLoadStatus,
  error: string | null,
): {
  perModule: ModuleViewStates;
  overall: ViewState;
} {
  // 1. 按 moduleKind 分组
  const groups: Record<TaskKind, GenericTask[]> = {
    task: [],
    model: [],
    asset: [],
    diagnostic: [],
  };
  for (const t of tasks) {
    groups[t.moduleKind].push(t);
  }

  // 2. per-module 状态派生
  const perModule: ModuleViewStates = {
    task: deriveModuleViewState(groups.task, loadStatus, error),
    model: deriveModuleViewState(groups.model, loadStatus, error),
    asset: deriveModuleViewState(groups.asset, loadStatus, error),
    diagnostic: deriveModuleViewState(groups.diagnostic, loadStatus, error),
  };

  // 3. 整体状态派生
  const overall = deriveOverallViewState(perModule);

  return { perModule, overall };
}
