/**
 * 契约测试: useHealth Hook
 *
 * 对应 frontend-contracts.md §5.1 + contract-test-skeleton.md §5.3
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

// Mock api-client 模块
vi.mock('../api-client', () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

import { apiClient } from '../api-client';
import { useHealth } from '../hooks/useHealth';

describe('useHealth — Contract Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('挂载后自动 fetch → loading=true → 成功后返回 health 数据', async () => {
    const mockGet = vi.mocked(apiClient.get);
    mockGet.mockResolvedValueOnce({
      success: true,
      data: { status: 'ok', version: '3.0.0-alpha', db_connected: true },
      request_id: 'uuid-1',
    });

    const { result } = renderHook(() => useHealth());

    // 初始 loading 为 true
    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.health?.status).toBe('ok');
    expect(result.current.health?.db_connected).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it('API 失败时 error 不为 null', async () => {
    const mockGet = vi.mocked(apiClient.get);
    mockGet.mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useHealth());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).not.toBeNull();
    expect(result.current.health).toBeNull();
  });

  it('refetch() 手动刷新', async () => {
    const mockGet = vi.mocked(apiClient.get);
    mockGet.mockResolvedValue({
      success: true,
      data: { status: 'ok', version: '3.0.0-alpha', db_connected: true },
      request_id: 'uuid-2',
    });

    const { result } = renderHook(() => useHealth());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // 手动刷新
    await result.current.refetch();

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(mockGet).toHaveBeenCalledTimes(2);
  });
});
