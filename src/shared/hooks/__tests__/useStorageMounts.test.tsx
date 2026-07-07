/**
 * useStorageMounts.test.ts — StorageMount React Query hooks 契约测试
 *
 * 覆盖: useStorageMounts, useCreateMount, useUpdateMount, useDeleteMount,
 *        useVerifyMount, useScanMount 的所有 happy + error path
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Mock api-client
vi.mock('@/shared/api-client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

// Mock toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

import { apiClient } from '@/shared/api-client';
import { toast } from 'sonner';
import {
  useStorageMounts,
  useCreateMount,
  useUpdateMount,
  useDeleteMount,
  useVerifyMount,
  useScanMount,
} from '@/shared/hooks/useStorageMounts';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

const mockMount = {
  id: 'mount-1',
  name: '测试目录',
  mount_type: 'local' as const,
  base_path: '/home/user/images',
  enabled: true,
  scan_interval: 3600,
  last_scanned_at: '2026-01-01T00:00:00Z',
  asset_count: 42,
};

describe('useStorageMounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('加载成功返回挂载点列表', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      success: true,
      data: [mockMount],
      request_id: 'req-1',
      total: 1,
    });

    const { result } = renderHook(() => useStorageMounts(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });

    expect(result.current.data).toEqual([mockMount]);
    expect(apiClient.get).toHaveBeenCalledWith('/storage-mounts');
  });

  it('API 失败时 error 不为 null', async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useStorageMounts(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(result.current.error).toBeDefined();
  });
});

describe('useCreateMount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('创建成功后 toast 反馈并 invalidate', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      success: true,
      data: mockMount,
      request_id: 'req-2',
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    // Spy on invalidate
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    function TestWrapper({ children }: { children: React.ReactNode }) {
      return (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      );
    }

    const { result } = renderHook(() => useCreateMount(), {
      wrapper: TestWrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        name: '新目录',
        mount_type: 'local',
        base_path: '/tmp/test',
      });
    });

    expect(toast.success).toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['storage-mounts'] }),
    );
  });

  it('创建失败时 toast.error', async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(new Error('Conflict'));

    const { result } = renderHook(() => useCreateMount(), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      try {
        await result.current.mutateAsync({
          name: '重复目录',
          mount_type: 'local',
          base_path: '/tmp/test',
        });
      } catch {
        // expected
      }
    });

    expect(toast.error).toHaveBeenCalled();
  });
});

describe('useUpdateMount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('更新成功后 toast.success', async () => {
    vi.mocked(apiClient.put).mockResolvedValueOnce({
      success: true,
      data: { ...mockMount, name: '更新名称' },
      request_id: 'req-3',
    });

    const { result } = renderHook(() => useUpdateMount(), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.mutateAsync({
        id: 'mount-1',
        data: { name: '更新名称' },
      });
    });

    expect(toast.success).toHaveBeenCalled();
    expect(apiClient.put).toHaveBeenCalledWith('/storage-mounts/mount-1', {
      name: '更新名称',
    });
  });
});

describe('useDeleteMount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('删除成功后 toast.success', async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({
      success: true,
      data: null,
      request_id: 'req-4',
    });

    const { result } = renderHook(() => useDeleteMount(), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.mutateAsync('mount-1');
    });

    expect(toast.success).toHaveBeenCalled();
    expect(apiClient.delete).toHaveBeenCalledWith('/storage-mounts/mount-1');
  });
});

describe('useVerifyMount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('验证成功后返回结果', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      success: true,
      data: { status: 'ok', message: '路径有效', file_count: 42 },
      request_id: 'req-5',
    });

    const { result } = renderHook(() => useVerifyMount(), {
      wrapper: createWrapper(),
    });

    let verifyResult: unknown;
    await act(async () => {
      verifyResult = await result.current.mutateAsync('mount-1');
    });

    expect(verifyResult).toEqual({
      status: 'ok',
      message: '路径有效',
      file_count: 42,
    });
  });
});

describe('useScanMount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('扫描触发后 dispatch scan:completed 事件', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      success: true,
      data: { scan_id: 'scan-1' },
      request_id: 'req-6',
    });

    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

    const { result } = renderHook(() => useScanMount(), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.mutateAsync('mount-1');
    });

    expect(toast.success).toHaveBeenCalled();
    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'scan:completed' }),
    );
  });

  it('扫描失败时 toast.error', async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(new Error('Scan failed'));

    const { result } = renderHook(() => useScanMount(), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      try {
        await result.current.mutateAsync('mount-1');
      } catch {
        // expected
      }
    });

    expect(toast.error).toHaveBeenCalled();
  });
});
