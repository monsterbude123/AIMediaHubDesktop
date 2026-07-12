// src/shared/validators/queueView.ts
// 16-bottom-panel-queue: 视图状态派生（loading/empty/error/ready 4 态互斥）
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §3
// INV-007 视图状态派生唯一性

export type QueueLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export type QueueViewState =
  | { kind: 'loading' }
  | { kind: 'error'; error: string }
  | { kind: 'empty' }
  | { kind: 'ready'; hasTasks: boolean };

/**
 * 单一来源派生 4 态（互斥）
 * @param tasksSize 任务数量
 * @param loadStatus 加载状态
 * @param error 错误信息（null 表示无错误）
 */
export function deriveQueueViewState(
  tasksSize: number,
  loadStatus: QueueLoadStatus,
  error: string | null,
): QueueViewState {
  if (loadStatus === 'loading') return { kind: 'loading' };
  if (loadStatus === 'error' && error) return { kind: 'error', error };
  if (loadStatus === 'ready' && tasksSize === 0) return { kind: 'empty' };
  return { kind: 'ready', hasTasks: tasksSize > 0 };
}
