/**
 * 契约测试: useStorageMounts Hook — React Query 封装
 *
 * 验证 API endpoint 行为：GET/POST/DELETE /storage-mounts
 * [ADDITIVE 03] is_default 字段从 API 响应正确解析
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// Mock api-client
vi.mock('@/shared/api-client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

import { apiClient } from '@/shared/api-client';
import { useStorageMounts, useCreateMount, useDeleteMount } from '@/shared/hooks/useStorageMounts';

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return React.createElement(QueryClientProvider, { client: qc }, children);
}

describe('useStorageMounts — Contract Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /storage-mounts 返回包含 is_default 字段的列表', async () => {
    const mockGet = vi.mocked(apiClient.get);
    mockGet.mockResolvedValueOnce({
      success: true,
      data: [
        {
          id: 'm-1',
          name: 'Default Assets',
          mount_type: 'local',
          base_path: '/default',
          enabled: true,
          scan_interval: 0,
          is_default: true,
        },
      ],
      request_id: 'uuid-1',
    });

    const { result } = renderHook(() => useStorageMounts(), { wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockGet).toHaveBeenCalledWith('/storage-mounts');
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data?.[0].is_default).toBe(true);
  });

  it('POST /storage-mounts 创建挂载点，is_default 默认 false', async () => {
    const mockPost = vi.mocked(apiClient.post);
    mockPost.mockResolvedValueOnce({
      success: true,
      data: {
        id: 'new',
        name: 'New Mount',
        mount_type: 'local',
        base_path: '/new',
        enabled: true,
        scan_interval: 0,
        is_default: false,
      },
      request_id: 'uuid-2',
    });

    const { result } = renderHook(() => useCreateMount(), { wrapper });

    // useMutation 需要通过 mutateAsync 触发
    const detail = await result.current.mutateAsync({
      name: 'New Mount',
      mount_type: 'local',
      base_path: '/new',
    });

    expect(mockPost).toHaveBeenCalledWith('/storage-mounts', {
      name: 'New Mount',
      mount_type: 'local',
      base_path: '/new',
    });
    expect(detail.is_default).toBe(false);
  });

  it('DELETE /storage-mounts/:id 删除非默认挂载点', async () => {
    const mockDelete = vi.mocked(apiClient.delete);
    mockDelete.mockResolvedValueOnce({
      success: true,
      data: null,
      request_id: 'uuid-3',
    });

    const { result } = renderHook(() => useDeleteMount(), { wrapper });

    await result.current.mutateAsync('m-to-delete');

    expect(mockDelete).toHaveBeenCalledWith('/storage-mounts/m-to-delete');
  });
});
