/**
 * MountList.test.tsx — 挂载点列表页面组件测试
 *
 * 覆盖: 列表渲染, 空状态提示, 添加按钮打开对话框
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MountList } from '@/components/assets/MountList';
import type { StorageMountDetail } from '@/shared/types/asset';

// Mock useStorageMounts
const mockMounts: StorageMountDetail[] = [
  {
    id: 'mount-1',
    name: '图片目录',
    mount_type: 'local',
    base_path: '/home/images',
    enabled: true,
    scan_interval: 3600,
    last_scanned_at: '2026-01-01T00:00:00Z',
    asset_count: 42,
  },
  {
    id: 'mount-2',
    name: '视频目录',
    mount_type: 'local',
    base_path: '/home/videos',
    enabled: true,
    scan_interval: 7200,
    last_scanned_at: undefined,
    asset_count: 0,
  },
];

vi.mock('@/shared/hooks/useStorageMounts', () => ({
  useStorageMounts: vi.fn(() => ({
    data: mockMounts,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  })),
  useCreateMount: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
  useUpdateMount: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
  useDeleteMount: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
  useVerifyMount: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
  useScanMount: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { useStorageMounts } from '@/shared/hooks/useStorageMounts';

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

describe('MountList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('渲染页面标题', () => {
    render(<MountList />, { wrapper: createWrapper() });

    expect(screen.getByText('存储目录管理')).toBeInTheDocument();
  });

  it('渲染"添加目录"按钮', () => {
    render(<MountList />, { wrapper: createWrapper() });

    expect(screen.getByText('添加目录')).toBeInTheDocument();
  });

  it('渲染挂载点列表', () => {
    render(<MountList />, { wrapper: createWrapper() });

    expect(screen.getByText('图片目录')).toBeInTheDocument();
    expect(screen.getByText('视频目录')).toBeInTheDocument();
  });

  it('点击添加按钮打开对话框', async () => {
    render(<MountList />, { wrapper: createWrapper() });

    const addBtn = screen.getByText('添加目录');
    fireEvent.click(addBtn);

    await waitFor(() => {
      expect(screen.getByText('添加存储目录')).toBeInTheDocument();
    });
  });

  it('空列表显示提示信息', () => {
    vi.mocked(useStorageMounts).mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useStorageMounts>);

    render(<MountList />, { wrapper: createWrapper() });

    expect(screen.getByText('暂无存储目录，点击上方按钮添加')).toBeInTheDocument();
  });

  it('加载中显示加载状态', () => {
    vi.mocked(useStorageMounts).mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useStorageMounts>);

    const { container } = render(<MountList />, { wrapper: createWrapper() });

    // 应该有骨架或加载指示器
    expect(container.querySelector('.animate-pulse')).toBeTruthy();
  });
});
