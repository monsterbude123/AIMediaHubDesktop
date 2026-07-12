// src/hooks/__tests__/useQueueData.test.tsx
// 16-bottom-panel-queue: useQueueData Hook 单元测试
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/api-contracts.md §3.1
// M2-T3 [TDD] — 2+ 用例

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useQueueData } from '../useQueueData';
import { useQueueStore } from '@stores/queueStore';
import { setUseMockApi } from '@api-client/queue';

describe('useQueueData', () => {
  beforeEach(() => {
    setUseMockApi(true);
    useQueueStore.getState().reset();
  });

  afterEach(() => {
    setUseMockApi(true);
    vi.restoreAllMocks();
  });

  it('挂载 + active=true + autoFetch=true: 自动调用 fetchTasks', async () => {
    const spy = vi.spyOn(useQueueStore.getState(), 'fetchTasks');
    renderHook(() => useQueueData({ active: true, autoFetch: true }));
    // 让 useEffect 执行 + mock fetchTasks 异步完成
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(spy).toHaveBeenCalled();
    // store 状态应变为 ready
    expect(useQueueStore.getState().loadStatus).toBe('ready');
  });

  it('active=false: 不调用 fetchTasks', async () => {
    const spy = vi.spyOn(useQueueStore.getState(), 'fetchTasks');
    renderHook(() => useQueueData({ active: false, autoFetch: true }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(spy).not.toHaveBeenCalled();
    expect(useQueueStore.getState().loadStatus).toBe('idle');
  });

  it('autoFetch=false: 挂载时调用, 但 useEffect 内不调', async () => {
    const spy = vi.spyOn(useQueueStore.getState(), 'fetchTasks');
    renderHook(() => useQueueData({ active: true, autoFetch: false }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(spy).not.toHaveBeenCalled();
  });

  it('refresh(): 手动触发 fetchTasks', async () => {
    const { result } = renderHook(() => useQueueData({ autoFetch: false }));
    await act(async () => {
      await result.current.refresh();
    });
    expect(useQueueStore.getState().loadStatus).toBe('ready');
  });

  it('fetchTasks 失败: loadStatus=error + error msg', async () => {
    setUseMockApi(false);
    const original = global.fetch;
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ message: 'Network Error' }),
    }) as never;
    const { result } = renderHook(() => useQueueData({ autoFetch: false }));
    await act(async () => {
      await result.current.refresh();
    });
    expect(useQueueStore.getState().loadStatus).toBe('error');
    expect(useQueueStore.getState().error).toContain('Network Error');
    global.fetch = original;
    setUseMockApi(true);
  });
});
