// src/hooks/useQueueActions.ts
// 16-bottom-panel-queue: 任务操作 Hook (乐观更新 + 批量)
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/api-contracts.md + validation-rules.md §2.3
// INV-003: 乐观更新 < 16ms UI 响应
// 失败时: rollbackUpdate + toast.error

import { useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { useQueueStore } from '@stores/queueStore';
import { queueApi, batchPauseWithFallback } from '@api-client/queue';
import type { BatchPauseResponse, BatchPauseFailure } from '@api-client/queue';
import { canTransition } from '@shared/validators/taskStateMachine';
import type { Task } from '@shared/types/task';

export interface UseQueueActionsOptions {
  /** 失败时的回调 (默认 toast.error) */
  onError?: (action: QueueAction, error: Error) => void;
  /** 成功时的回调 */
  onSuccess?: (action: QueueAction, payload?: unknown) => void;
}

export type QueueAction =
  | 'cancel'
  | 'retry'
  | 'pause'
  | 'batchPause'
  | 'batchCancel'
  | 'batchRetry'
  | 'deleteCompleted'
  | 'remove';

export interface UseQueueActionsReturn {
  /** 取消单任务 (running/pending/paused → cancelling) */
  cancelTask: (id: string) => Promise<Task | null>;
  /** 重试单任务 (failed → pending) */
  retryTask: (id: string) => Promise<Task | null>;
  /** 暂停单任务 (running → paused) */
  pauseTask: (id: string) => Promise<Task | null>;
  /** 批量暂停 (running → paused) — 优先 batch 端点, fallback 单任务循环 */
  batchPause: (taskIds: string[]) => Promise<BatchPauseResponse>;
  /** 批量取消 (active → cancelling) — 单任务循环 */
  batchCancel: (taskIds: string[]) => Promise<BatchPauseResponse>;
  /** 批量重试 (failed → pending) — 单任务循环 + 状态机守卫 */
  batchRetry: (taskIds: string[]) => Promise<BatchPauseResponse>;
  /** 清除已完成任务 */
  deleteCompleted: () => Promise<{ deleted: number }>;
  /** 单任务移除 (本地) */
  removeTask: (id: string) => boolean;
}

/**
 * 任务操作 Hook — 乐观更新 + 失败回滚 + 批量操作
 *
 * 设计原则:
 * - 乐观更新: 立即 set status (UI < 16ms 响应)
 * - 失败回滚: snapshot 恢复 + toast.error
 * - 状态机守卫: canTransition 防止非法转换
 * - 批量 fallback: batch 端点 5xx → 单任务循环
 */
export function useQueueActions(options: UseQueueActionsOptions = {}): UseQueueActionsReturn {
  const { onError, onSuccess } = options;

  const handleError = useCallback(
    (action: QueueAction, err: unknown) => {
      const error = err instanceof Error ? err : new Error(String(err));
      if (onError) {
        onError(action, error);
      } else {
        toast.error(`${actionLabel(action)}失败: ${error.message}`);
      }
    },
    [onError],
  );

  const handleSuccess = useCallback(
    (action: QueueAction, payload?: unknown) => {
      onSuccess?.(action, payload);
    },
    [onSuccess],
  );

  // ── cancelTask: 乐观更新 cancelling ──
  const cancelTask = useCallback(
    async (id: string): Promise<Task | null> => {
      const store = useQueueStore.getState();
      const task = store.tasks.get(id);
      if (!task) return null;
      // 状态机守卫: cancelled/completed → cancelling 非法, 但 cancelling → cancelling 合法
      if (!canTransition(task.status, 'cancelling')) {
        handleError('cancel', new Error(`非法状态转换: ${task.status} → cancelling`));
        return null;
      }
      const snapshot = { ...task };
      // 乐观更新
      store.optimisticUpdate(id, { status: 'cancelling' });
      try {
        const updated = await queueApi.cancelTask(id);
        // 同步 API 返回 (通常 status='cancelling'), SSE 后端会推送 'cancelled'
        useQueueStore.getState().upsertTask(updated);
        handleSuccess('cancel', updated);
        return updated;
      } catch (err) {
        // 回滚
        useQueueStore.getState().rollbackUpdate(id, snapshot);
        handleError('cancel', err);
        return null;
      }
    },
    [handleError, handleSuccess],
  );

  // ── retryTask: 乐观更新 pending ──
  const retryTask = useCallback(
    async (id: string): Promise<Task | null> => {
      const store = useQueueStore.getState();
      const task = store.tasks.get(id);
      if (!task) return null;
      if (!canTransition(task.status, 'pending')) {
        handleError('retry', new Error(`非法状态转换: ${task.status} → pending`));
        return null;
      }
      const snapshot = { ...task };
      // 乐观更新
      store.optimisticUpdate(id, { status: 'pending' });
      try {
        const updated = await queueApi.retryTask(id);
        useQueueStore.getState().upsertTask(updated);
        handleSuccess('retry', updated);
        return updated;
      } catch (err) {
        useQueueStore.getState().rollbackUpdate(id, snapshot);
        handleError('retry', err);
        return null;
      }
    },
    [handleError, handleSuccess],
  );

  // ── pauseTask: 乐观更新 paused ──
  const pauseTask = useCallback(
    async (id: string): Promise<Task | null> => {
      const store = useQueueStore.getState();
      const task = store.tasks.get(id);
      if (!task) return null;
      if (!canTransition(task.status, 'paused')) {
        handleError('pause', new Error(`非法状态转换: ${task.status} → paused`));
        return null;
      }
      const snapshot = { ...task };
      // 乐观更新
      store.optimisticUpdate(id, { status: 'paused' });
      try {
        const updated = await queueApi.pauseTask(id);
        useQueueStore.getState().upsertTask(updated);
        handleSuccess('pause', updated);
        return updated;
      } catch (err) {
        useQueueStore.getState().rollbackUpdate(id, snapshot);
        handleError('pause', err);
        return null;
      }
    },
    [handleError, handleSuccess],
  );

  // ── batchPause: 优先 batch 端点, fallback 单任务循环 ──
  const batchPause = useCallback(
    async (taskIds: string[]): Promise<BatchPauseResponse> => {
      if (taskIds.length === 0) {
        return { succeeded: [], failed: [] };
      }
      // 收集快照 (用于回滚)
      const store = useQueueStore.getState();
      const snapshots = new Map<string, Task>();
      for (const id of taskIds) {
        const t = store.tasks.get(id);
        if (t) snapshots.set(id, { ...t });
      }
      // 乐观更新: 全部置为 paused
      for (const id of taskIds) {
        if (snapshots.has(id)) {
          store.optimisticUpdate(id, { status: 'paused' });
        }
      }
      try {
        // 优先 batch 端点, 失败时 fallback 单任务循环
        const res = await batchPauseWithFallback(taskIds);
        // 回滚失败项到原状态
        for (const failure of res.failed) {
          const snap = snapshots.get(failure.id);
          if (snap) {
            useQueueStore.getState().rollbackUpdate(failure.id, snap);
          }
        }
        if (res.failed.length > 0) {
          const failedIds = res.failed.map((f) => f.id).join(', ');
          handleError('batchPause', new Error(`部分任务失败: ${failedIds}`));
        }
        handleSuccess('batchPause', res);
        return res;
      } catch (err) {
        // 全部失败: 回滚所有
        for (const [id, snap] of snapshots) {
          useQueueStore.getState().rollbackUpdate(id, snap);
        }
        handleError('batchPause', err);
        return { succeeded: [], failed: taskIds.map((id) => ({ id, code: '301005', message: '批量暂停失败' })) };
      }
    },
    [handleError, handleSuccess],
  );

  // ── batchCancel: 单任务循环 ──
  const batchCancel = useCallback(
    async (taskIds: string[]): Promise<BatchPauseResponse> => {
      const succeeded: string[] = [];
      const failed: BatchPauseFailure[] = [];
      for (const id of taskIds) {
        const result = await cancelTask(id);
        if (result) {
          succeeded.push(id);
        } else {
          failed.push({ id, code: '301002', message: '取消失败' });
        }
      }
      handleSuccess('batchCancel', { succeeded, failed });
      return { succeeded, failed };
    },
    [cancelTask, handleSuccess],
  );

  // ── batchRetry: 单任务循环 + 状态机守卫 ──
  const batchRetry = useCallback(
    async (taskIds: string[]): Promise<BatchPauseResponse> => {
      const succeeded: string[] = [];
      const failed: BatchPauseFailure[] = [];
      for (const id of taskIds) {
        const task = useQueueStore.getState().tasks.get(id);
        if (!task) {
          failed.push({ id, code: '301001', message: '任务不存在' });
          continue;
        }
        // 状态机守卫: 仅 failed → pending 允许
        if (!canTransition(task.status, 'pending')) {
          failed.push({ id, code: '301002', message: `非法状态: ${task.status}` });
          continue;
        }
        const result = await retryTask(id);
        if (result) {
          succeeded.push(id);
        } else {
          failed.push({ id, code: '301003', message: '重试失败' });
        }
      }
      handleSuccess('batchRetry', { succeeded, failed });
      return { succeeded, failed };
    },
    [retryTask, handleSuccess],
  );

  // ── deleteCompleted: 清除已完成任务 (含失败回滚) ──
  const deleteCompleted = useCallback(async (): Promise<{ deleted: number }> => {
    // 收集快照 (用于回滚)
    const store = useQueueStore.getState();
    const snapshots: Task[] = [];
    for (const t of store.tasks.values()) {
      if (t.status === 'completed') {
        snapshots.push({ ...t });
      }
    }
    if (snapshots.length === 0) {
      return { deleted: 0 };
    }
    // 乐观删除
    store.clearCompleted();
    try {
      const res = await queueApi.deleteCompleted();
      handleSuccess('deleteCompleted', res);
      return { deleted: res.deleted > 0 ? res.deleted : snapshots.length };
    } catch (err) {
      // 回滚: 重新插入快照
      useQueueStore.getState().batchUpdate(snapshots);
      handleError('deleteCompleted', err);
      return { deleted: 0 };
    }
  }, [handleError, handleSuccess]);

  // ── removeTask: 本地删除 ──
  const removeTask = useCallback((id: string): boolean => {
    const ok = useQueueStore.getState().removeTask(id);
    if (ok) handleSuccess('remove', id);
    return ok;
  }, [handleSuccess]);

  return useMemo(
    () => ({
      cancelTask,
      retryTask,
      pauseTask,
      batchPause,
      batchCancel,
      batchRetry,
      deleteCompleted,
      removeTask,
    }),
    [cancelTask, retryTask, pauseTask, batchPause, batchCancel, batchRetry, deleteCompleted, removeTask],
  );
}

// ── 工具: 动作标签 (用于 toast) ──
function actionLabel(action: QueueAction): string {
  switch (action) {
    case 'cancel':
      return '取消';
    case 'retry':
      return '重试';
    case 'pause':
      return '暂停';
    case 'batchPause':
      return '批量暂停';
    case 'batchCancel':
      return '批量取消';
    case 'batchRetry':
      return '批量重试';
    case 'deleteCompleted':
      return '清除已完成';
    case 'remove':
      return '删除';
  }
}
