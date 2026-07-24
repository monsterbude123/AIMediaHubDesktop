// src/modules/models/__tests__/useModelDetail.test.tsx
// 09-model-management T16 P0: useModelDetail hook 单元测试
// Authority: docs/specs/changes/09-model-management/tasks.md §T16
// TDD: getModel + patchModel + 软删除 3s 倒计时
//
// L8 治本 (2026-07-17): useModelDetail 现在接收 shortId (string) + 返回 ModelView (camelCase)
//   - MOCK_MODEL 改用 ModelView camelCase 字段 (shortId / displayName / typeLabel 等)
//   - mockResolvedValue 类型对齐 ModelView

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useModelDetail } from '../hooks/useModelDetail';
import * as api from '../api-client';
import type { ModelView } from '../types';

const MOCK_MODEL: ModelView = {
  shortId: '1',
  displayName: 'test_model',
  typeLabel: 'LoRA',
  storageLabel: '热库',
  sizeDisplay: '1024 B',
  ratingDisplay: 4.0,
  rating: 4.0,
  previewAvailable: false,
  previewUrl: null,
  tags: [],
  capabilities: [],
  qualityScores: [],
  lifecycleLabel: '已扫描',
  isFavorite: false,
  isArchived: false,
  modelFamily: 'sdxl',
  framework: 'safetensors',
  source: 'local_scan',
  hashPrefix: 'aaaa',
  createdAt: '2026-07-16T00:00:00Z',
  updatedAt: '2026-07-16T00:00:00Z',
};

describe('T16 P0 — useModelDetail hook (L8 D21 治本: shortId + ModelView)', () => {
  beforeEach(() => {
    // 不使用 fake timers — 让 waitFor 自然等待 Promise.resolve 链
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('V-HK-01 shortId=null → 不调用 API,model=null', async () => {
    const getModelSpy = vi.spyOn(api, 'getModel');
    const { result } = renderHook(() => useModelDetail(null));
    expect(result.current.model).toBeNull();
    expect(getModelSpy).not.toHaveBeenCalled();
  });

  it('V-HK-02 shortId="1" → 加载模型', async () => {
    const getModelSpy = vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    const { result } = renderHook(() => useModelDetail('1'));

    await waitFor(() => {
      expect(result.current.model?.shortId).toBe('1');
    });
    expect(getModelSpy).toHaveBeenCalledWith(1);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('V-HK-03 加载失败 → 设置 error,model=null', async () => {
    vi.spyOn(api, 'getModel').mockRejectedValue(new Error('Network error'));
    const { result } = renderHook(() => useModelDetail('1'));

    await waitFor(() => {
      expect(result.current.error).toBe('Network error');
    });
    expect(result.current.model).toBeNull();
  });

  it('V-HK-04 update(rating:5) → 调用 patchModel + 更新本地 model', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    const patchSpy = vi.spyOn(api, 'patchModel').mockResolvedValue({
      ...MOCK_MODEL,
      rating: 5,
    });

    const { result } = renderHook(() => useModelDetail('1'));

    await waitFor(() => {
      expect(result.current.model).not.toBeNull();
    });

    await act(async () => {
      await result.current.update({ rating: 5 });
    });

    expect(patchSpy).toHaveBeenCalledWith(1, { rating: 5 });
    expect(result.current.model?.rating).toBe(5);
  });

  it('V-HK-05 update 在 shortId=null 时抛出错误', async () => {
    const { result } = renderHook(() => useModelDetail(null));
    await expect(
      result.current.update({ rating: 5 })
    ).rejects.toThrow('no model selected');
  });

  it('V-HK-06 requestSoftDelete → 倒计时从 3 开始', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    const { result } = renderHook(() => useModelDetail('1'));

    await waitFor(() => {
      expect(result.current.model).not.toBeNull();
    });

    act(() => {
      result.current.requestSoftDelete();
    });

    expect(result.current.deleteCountdown.requested).toBe(true);
    expect(result.current.deleteCountdown.secondsLeft).toBe(3);
  });

  it('V-HK-07 倒计时每秒减 1 (3 → 2 → 1 → 0)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    const { result } = renderHook(() => useModelDetail('1'));

    await waitFor(() => {
      expect(result.current.model).not.toBeNull();
    });

    act(() => {
      result.current.requestSoftDelete();
    });

    expect(result.current.deleteCountdown.secondsLeft).toBe(3);

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.deleteCountdown.secondsLeft).toBe(2);

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.deleteCountdown.secondsLeft).toBe(1);

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.deleteCountdown.secondsLeft).toBe(0);

    vi.useRealTimers();
  });

  it('V-HK-08 cancel → 重置倒计时状态', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    const { result } = renderHook(() => useModelDetail('1'));

    await waitFor(() => {
      expect(result.current.model).not.toBeNull();
    });

    act(() => {
      result.current.requestSoftDelete();
    });
    expect(result.current.deleteCountdown.requested).toBe(true);

    act(() => {
      result.current.deleteCountdown.cancel();
    });
    expect(result.current.deleteCountdown.requested).toBe(false);
    expect(result.current.deleteCountdown.secondsLeft).toBe(3);
  });

  it('V-HK-09 refresh 重新调用 getModel', async () => {
    const getModelSpy = vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    const { result } = renderHook(() => useModelDetail('1'));

    await waitFor(() => {
      expect(result.current.model).not.toBeNull();
    });

    const initialCallCount = getModelSpy.mock.calls.length;

    await act(async () => {
      await result.current.refresh();
    });

    expect(getModelSpy.mock.calls.length).toBeGreaterThan(initialCallCount);
  });

  it('V-HK-10 executeSoftDelete → 重置倒计时状态', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    const { result } = renderHook(() => useModelDetail('1'));

    await waitFor(() => {
      expect(result.current.model).not.toBeNull();
    });

    act(() => {
      result.current.requestSoftDelete();
    });
    expect(result.current.deleteCountdown.requested).toBe(true);

    await act(async () => {
      await result.current.executeSoftDelete();
    });

    expect(result.current.deleteCountdown.requested).toBe(false);
  });
});
