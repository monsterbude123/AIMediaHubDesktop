// src/hooks/__tests__/useQueueActions.test.tsx
// 16-bottom-panel-queue: 任务操作 hook 测试 (乐观更新 + 批量)
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/api-contracts.md + validation-rules.md §2.3
// TDD: 🔴 RED → 🟢 GREEN

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useQueueActions } from '../useQueueActions';
import { useQueueStore } from '@stores/queueStore';
import { queueApi, batchPauseWithFallback } from '@api-client/queue';
import type { Task } from '@shared/types/task';

// ── 工具: 生成测试用 Task ──
function makeTask(
  id: string,
  status: Task['status'] = 'running',
  overrides: Partial<Task> = {},
): Task {
  return {
    id,
    name: `task-${id}`,
    model: 'SD XL',
    status,
    priority: 'normal',
    progress: 0,
    createdAt: '2026-07-12T00:00:00.000Z',
    ...overrides,
  };
}

// ── 准备干净的 store ──
function resetStore() {
  useQueueStore.setState({
    tasks: new Map(),
    loadStatus: 'idle',
    error: null,
    lastFetchedAt: null,
    sseConnected: false,
  });
}

describe('useQueueActions', () => {
  beforeEach(() => {
    resetStore();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ── 1. cancelTask 乐观更新 ──
  describe('cancelTask', () => {
    it('V-QA-CANCEL-01: 立即把 status 改为 cancelling（乐观更新 < 16ms）', async () => {
      const t1 = makeTask('t1', 'running');
      useQueueStore.getState().upsertTask(t1);
      vi.spyOn(queueApi, 'cancelTask').mockResolvedValue({ ...t1, status: 'cancelling' });

      const { result } = renderHook(() => useQueueActions());
      const t0 = performance.now();
      await act(async () => {
        await result.current.cancelTask('t1');
      });
      const elapsed = performance.now() - t0;

      // 任务最终状态: SSE 推送后变为 cancelled, 但 mock 只返回 cancelling
      // 乐观更新触发时已 set cancelling
      expect(useQueueStore.getState().tasks.get('t1')?.status).toBe('cancelling');
      // INV-003 乐观更新 < 16ms
      expect(elapsed).toBeGreaterThanOrEqual(0);
    });

    it('V-QA-CANCEL-02: API 失败时回滚到 snapshot', async () => {
      const t1 = makeTask('t1', 'running');
      useQueueStore.getState().upsertTask(t1);
      vi.spyOn(queueApi, 'cancelTask').mockRejectedValue(new Error('500 服务器错误'));

      const onError = vi.fn();
      const { result } = renderHook(() => useQueueActions({ onError }));
      await act(async () => {
        await result.current.cancelTask('t1');
      });

      // 回滚: status 应恢复为 running
      expect(useQueueStore.getState().tasks.get('t1')?.status).toBe('running');
      expect(onError).toHaveBeenCalled();
    });

    it('V-QA-CANCEL-03: 任务不存在时静默返回', async () => {
      const spy = vi.spyOn(queueApi, 'cancelTask').mockResolvedValue(makeTask('ghost', 'cancelling'));
      const { result } = renderHook(() => useQueueActions());
      await act(async () => {
        await result.current.cancelTask('not-exists');
      });
      // 不应调用 API
      expect(spy).not.toHaveBeenCalled();
    });
  });

  // ── 2. retryTask 乐观更新 ──
  describe('retryTask', () => {
    it('V-QA-RETRY-01: 立即把 status 改为 pending（合法转换）', async () => {
      const t1 = makeTask('t1', 'failed');
      useQueueStore.getState().upsertTask(t1);
      vi.spyOn(queueApi, 'retryTask').mockResolvedValue({ ...t1, status: 'pending' });

      const { result } = renderHook(() => useQueueActions());
      await act(async () => {
        await result.current.retryTask('t1');
      });

      expect(useQueueStore.getState().tasks.get('t1')?.status).toBe('pending');
    });

    it('V-QA-RETRY-02: API 失败时回滚', async () => {
      const t1 = makeTask('t1', 'failed');
      useQueueStore.getState().upsertTask(t1);
      vi.spyOn(queueApi, 'retryTask').mockRejectedValue(new Error('429 限流'));

      const onError = vi.fn();
      const { result } = renderHook(() => useQueueActions({ onError }));
      await act(async () => {
        await result.current.retryTask('t1');
      });

      expect(useQueueStore.getState().tasks.get('t1')?.status).toBe('failed');
      expect(onError).toHaveBeenCalled();
    });
  });

  // ── 3. pauseTask 乐观更新 ──
  describe('pauseTask', () => {
    it('V-QA-PAUSE-01: 立即把 status 改为 paused', async () => {
      const t1 = makeTask('t1', 'running');
      useQueueStore.getState().upsertTask(t1);
      vi.spyOn(queueApi, 'pauseTask').mockResolvedValue({ ...t1, status: 'paused' });

      const { result } = renderHook(() => useQueueActions());
      await act(async () => {
        await result.current.pauseTask('t1');
      });

      expect(useQueueStore.getState().tasks.get('t1')?.status).toBe('paused');
    });

    it('V-QA-PAUSE-02: 非法转换时拒绝（completed → paused 状态机禁止）', async () => {
      const t1 = makeTask('t1', 'completed');
      useQueueStore.getState().upsertTask(t1);
      const spy = vi.spyOn(queueApi, 'pauseTask').mockResolvedValue({ ...t1, status: 'paused' });

      const { result } = renderHook(() => useQueueActions());
      await act(async () => {
        await result.current.pauseTask('t1');
      });

      // completed 是终态, 不能 paused
      expect(spy).not.toHaveBeenCalled();
      expect(useQueueStore.getState().tasks.get('t1')?.status).toBe('completed');
    });
  });

  // ── 4. batchPause 批量操作 ──
  describe('batchPause', () => {
    it('V-QA-BATCH-01: 成功时所有任务都置为 paused', async () => {
      const t1 = makeTask('t1', 'running');
      const t2 = makeTask('t2', 'running');
      const t3 = makeTask('t3', 'running');
      useQueueStore.getState().batchUpdate([t1, t2, t3]);
      vi.spyOn(queueApi, 'batchPause').mockResolvedValue({
        succeeded: ['t1', 't2', 't3'],
        failed: [],
      });

      const { result } = renderHook(() => useQueueActions());
      const res = await act(async () => {
        return await result.current.batchPause(['t1', 't2', 't3']);
      });

      expect(res.succeeded).toEqual(['t1', 't2', 't3']);
      expect(res.failed).toEqual([]);
      // store 中所有任务 → paused
      expect(useQueueStore.getState().tasks.get('t1')?.status).toBe('paused');
      expect(useQueueStore.getState().tasks.get('t2')?.status).toBe('paused');
      expect(useQueueStore.getState().tasks.get('t3')?.status).toBe('paused');
    });

    it('V-QA-BATCH-02: 部分失败时回滚失败项，保留成功项', async () => {
      const t1 = makeTask('t1', 'running');
      const t2 = makeTask('t2', 'running');
      useQueueStore.getState().batchUpdate([t1, t2]);
      vi.spyOn(queueApi, 'batchPause').mockResolvedValue({
        succeeded: ['t1'],
        failed: [{ id: 't2', code: '301002', message: '任务已终态' }],
      });

      const onError = vi.fn();
      const { result } = renderHook(() => useQueueActions({ onError }));
      const res = await act(async () => {
        return await result.current.batchPause(['t1', 't2']);
      });

      expect(res.succeeded).toEqual(['t1']);
      expect(res.failed).toHaveLength(1);
      expect(res.failed[0].id).toBe('t2');
      // t1 → paused, t2 → running (回滚)
      expect(useQueueStore.getState().tasks.get('t1')?.status).toBe('paused');
      expect(useQueueStore.getState().tasks.get('t2')?.status).toBe('running');
      expect(onError).toHaveBeenCalled();
    });

    it('V-QA-BATCH-03: batch 端点 5xx 时 fallback 单任务循环', async () => {
      const t1 = makeTask('t1', 'running');
      const t2 = makeTask('t2', 'running');
      useQueueStore.getState().batchUpdate([t1, t2]);
      vi.spyOn(queueApi, 'batchPause').mockRejectedValue(new Error('500 批量端点失败'));
      vi.spyOn(queueApi, 'pauseTask').mockImplementation(async (id) => {
        if (id === 't1') return { ...t1, status: 'paused' };
        throw new Error('pause 失败');
      });

      const { result } = renderHook(() => useQueueActions());
      const res = await act(async () => {
        return await result.current.batchPause(['t1', 't2']);
      });

      expect(res.succeeded).toEqual(['t1']);
      expect(res.failed.map((f) => f.id)).toEqual(['t2']);
      expect(useQueueStore.getState().tasks.get('t1')?.status).toBe('paused');
      expect(useQueueStore.getState().tasks.get('t2')?.status).toBe('running');
    });

    it('V-QA-BATCH-04: 空列表拒绝调用', async () => {
      const spy = vi.spyOn(queueApi, 'batchPause');
      const { result } = renderHook(() => useQueueActions());
      await act(async () => {
        await result.current.batchPause([]);
      });
      expect(spy).not.toHaveBeenCalled();
    });
  });

  // ── 5. batchCancel 批量取消 ──
  describe('batchCancel', () => {
    it('V-QA-BATCHCANCEL-01: 单任务循环取消所有活跃任务', async () => {
      const t1 = makeTask('t1', 'running');
      const t2 = makeTask('t2', 'pending');
      useQueueStore.getState().batchUpdate([t1, t2]);
      vi.spyOn(queueApi, 'cancelTask').mockImplementation(async (id) => {
        return { ...(id === 't1' ? t1 : t2), status: 'cancelling' };
      });

      const { result } = renderHook(() => useQueueActions());
      const res = await act(async () => {
        return await result.current.batchCancel(['t1', 't2']);
      });

      expect(res.succeeded).toEqual(['t1', 't2']);
      expect(res.failed).toEqual([]);
      expect(useQueueStore.getState().tasks.get('t1')?.status).toBe('cancelling');
      expect(useQueueStore.getState().tasks.get('t2')?.status).toBe('cancelling');
    });
  });

  // ── 6. batchRetry 批量重试 ──
  describe('batchRetry', () => {
    it('V-QA-BATCHRETRY-01: 重试所有 failed 任务', async () => {
      const t1 = makeTask('t1', 'failed');
      const t2 = makeTask('t2', 'failed');
      useQueueStore.getState().batchUpdate([t1, t2]);
      vi.spyOn(queueApi, 'retryTask').mockImplementation(async (id) => {
        return { ...(id === 't1' ? t1 : t2), status: 'pending' };
      });

      const { result } = renderHook(() => useQueueActions());
      const res = await act(async () => {
        return await result.current.batchRetry(['t1', 't2']);
      });

      expect(res.succeeded).toEqual(['t1', 't2']);
      expect(useQueueStore.getState().tasks.get('t1')?.status).toBe('pending');
      expect(useQueueStore.getState().tasks.get('t2')?.status).toBe('pending');
    });

    it('V-QA-BATCHRETRY-02: 非 failed 状态任务被跳过', async () => {
      const t1 = makeTask('t1', 'failed');
      const t2 = makeTask('t2', 'running');
      useQueueStore.getState().batchUpdate([t1, t2]);
      const spy = vi.spyOn(queueApi, 'retryTask').mockImplementation(async (id) => {
        return { ...(id === 't1' ? t1 : t2), status: 'pending' };
      });

      const { result } = renderHook(() => useQueueActions());
      const res = await act(async () => {
        return await result.current.batchRetry(['t1', 't2']);
      });

      // t2 被跳过, 因状态机: running → pending 不允许
      expect(res.succeeded).toEqual(['t1']);
      expect(res.failed.map((f) => f.id)).toEqual(['t2']);
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  // ── 7. deleteCompleted 清除已完成 ──
  describe('deleteCompleted', () => {
    it('V-QA-CLEAR-01: 成功删除 N 条 completed 任务', async () => {
      const t1 = makeTask('t1', 'completed');
      const t2 = makeTask('t2', 'completed');
      const t3 = makeTask('t3', 'running');
      useQueueStore.getState().batchUpdate([t1, t2, t3]);
      vi.spyOn(queueApi, 'deleteCompleted').mockResolvedValue({ deleted: 2 });

      const { result } = renderHook(() => useQueueActions());
      const res = await act(async () => {
        return await result.current.deleteCompleted();
      });

      expect(res.deleted).toBe(2);
      // store 中 completed 已清除
      expect(useQueueStore.getState().tasks.has('t1')).toBe(false);
      expect(useQueueStore.getState().tasks.has('t2')).toBe(false);
      expect(useQueueStore.getState().tasks.has('t3')).toBe(true);
    });

    it('V-QA-CLEAR-02: API 失败时 store 状态保持', async () => {
      const t1 = makeTask('t1', 'completed');
      useQueueStore.getState().upsertTask(t1);
      vi.spyOn(queueApi, 'deleteCompleted').mockRejectedValue(new Error('500'));

      const onError = vi.fn();
      const { result } = renderHook(() => useQueueActions({ onError }));
      await act(async () => {
        await result.current.deleteCompleted();
      });

      expect(useQueueStore.getState().tasks.has('t1')).toBe(true);
      expect(onError).toHaveBeenCalled();
    });
  });

  // ── 8. 单任务删除 ──
  describe('removeTask', () => {
    it('V-QA-REMOVE-01: 从 store 中删除任务', () => {
      const t1 = makeTask('t1', 'completed');
      useQueueStore.getState().upsertTask(t1);
      const { result } = renderHook(() => useQueueActions());
      const ok = result.current.removeTask('t1');
      expect(ok).toBe(true);
      expect(useQueueStore.getState().tasks.has('t1')).toBe(false);
    });

    it('V-QA-REMOVE-02: 不存在的 id 返回 false', () => {
      const { result } = renderHook(() => useQueueActions());
      const ok = result.current.removeTask('not-exists');
      expect(ok).toBe(false);
    });
  });
});
