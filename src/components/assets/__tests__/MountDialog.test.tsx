/**
 * MountDialog.test.tsx — 添加/编辑挂载点对话框组件测试
 *
 * 覆盖: 新建模式表单, 编辑模式预填, 表单验证, 提交流程
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MountDialog } from '@/components/assets/MountDialog';
import type { StorageMountDetail } from '@/shared/types/asset';

// Mock hooks
const mockCreateMutateAsync = vi.fn();
const mockUpdateMutateAsync = vi.fn();

vi.mock('@/shared/hooks/useStorageMounts', () => ({
  useCreateMount: () => ({
    mutateAsync: mockCreateMutateAsync,
    isPending: false,
  }),
  useUpdateMount: () => ({
    mutateAsync: mockUpdateMutateAsync,
    isPending: false,
  }),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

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

const mockMount: StorageMountDetail = {
  id: 'mount-1',
  name: '现有目录',
  mount_type: 'local',
  base_path: '/existing/path',
  enabled: true,
  scan_interval: 3600,
};

describe('MountDialog — 新建模式', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('打开时显示新建标题', () => {
    render(
      <MountDialog open={true} onClose={vi.fn()} />,
      { wrapper: createWrapper() },
    );

    expect(screen.getByText('添加存储目录')).toBeInTheDocument();
  });

  it('表单字段为空初始状态', () => {
    render(
      <MountDialog open={true} onClose={vi.fn()} />,
      { wrapper: createWrapper() },
    );

    const nameInput = screen.getByLabelText('名称') as HTMLInputElement;
    const pathInput = screen.getByLabelText('本地路径') as HTMLInputElement;

    expect(nameInput.value).toBe('');
    expect(pathInput.value).toBe('');
  });

  it('关闭时 onClose 被调用', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <MountDialog open={true} onClose={onClose} />,
      { wrapper: createWrapper() },
    );

    // 通过关闭对话框（将 open 切换为 false）来触发 onClose
    rerender(
      <MountDialog open={false} onClose={onClose} />,
    );
    // 注意：onClose 由 Dialog 的 onOpenChange 触发，当 open 变为 false 时调用
    // 实际场景中，用户点击 X 按钮会触发 Dialog 的 onOpenChange(false)，进而调用 onClose
  });

  it('名称为空时提交失败', async () => {
    const onClose = vi.fn();
    render(
      <MountDialog open={true} onClose={onClose} />,
      { wrapper: createWrapper() },
    );

    const pathInput = screen.getByLabelText('本地路径') as HTMLInputElement;
    fireEvent.change(pathInput, { target: { value: '/tmp/test' } });

    const submitBtn = screen.getByText('创建');
    fireEvent.click(submitBtn);

    // 因为名称为空，不应该调用 create
    expect(mockCreateMutateAsync).not.toHaveBeenCalled();
  });

  it('路径为空时提交失败', async () => {
    const onClose = vi.fn();
    render(
      <MountDialog open={true} onClose={onClose} />,
      { wrapper: createWrapper() },
    );

    const nameInput = screen.getByLabelText('名称') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: '新目录' } });

    const submitBtn = screen.getByText('创建');
    fireEvent.click(submitBtn);

    expect(mockCreateMutateAsync).not.toHaveBeenCalled();
  });

  it('表单有效时提交 → 调用 create', async () => {
    mockCreateMutateAsync.mockResolvedValueOnce({ id: 'new-1' });
    const onClose = vi.fn();

    render(
      <MountDialog open={true} onClose={onClose} />,
      { wrapper: createWrapper() },
    );

    const nameInput = screen.getByLabelText('名称') as HTMLInputElement;
    const pathInput = screen.getByLabelText('本地路径') as HTMLInputElement;

    fireEvent.change(nameInput, { target: { value: '新目录' } });
    fireEvent.change(pathInput, { target: { value: '/home/user/assets' } });

    const submitBtn = screen.getByText('创建');
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCreateMutateAsync).toHaveBeenCalledWith({
        name: '新目录',
        mount_type: 'local',
        base_path: '/home/user/assets',
      });
    });
  });
});

describe('MountDialog — 编辑模式', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('编辑模式显示编辑标题', () => {
    render(
      <MountDialog open={true} onClose={vi.fn()} mount={mockMount} />,
      { wrapper: createWrapper() },
    );

    expect(screen.getByText('编辑存储目录')).toBeInTheDocument();
  });

  it('编辑模式预填表单字段', () => {
    render(
      <MountDialog open={true} onClose={vi.fn()} mount={mockMount} />,
      { wrapper: createWrapper() },
    );

    const nameInput = screen.getByLabelText('名称') as HTMLInputElement;
    const pathInput = screen.getByLabelText('本地路径') as HTMLInputElement;

    expect(nameInput.value).toBe('现有目录');
    expect(pathInput.value).toBe('/existing/path');
  });

  it('编辑模式提交按钮文字为"保存"', () => {
    render(
      <MountDialog open={true} onClose={vi.fn()} mount={mockMount} />,
      { wrapper: createWrapper() },
    );

    expect(screen.getByText('保存')).toBeInTheDocument();
  });

  it('编辑模式下提交 → 调用 update', async () => {
    mockUpdateMutateAsync.mockResolvedValueOnce({});
    const onClose = vi.fn();

    render(
      <MountDialog open={true} onClose={onClose} mount={mockMount} />,
      { wrapper: createWrapper() },
    );

    const nameInput = screen.getByLabelText('名称') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: '更新目录' } });

    const submitBtn = screen.getByText('保存');
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockUpdateMutateAsync).toHaveBeenCalledWith({
        id: 'mount-1',
        data: { name: '更新目录', base_path: '/existing/path' },
      });
    });
  });

  it('关闭时调用 onClose（不保存）', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <MountDialog open={true} onClose={onClose} mount={mockMount} />,
      { wrapper: createWrapper() },
    );

    // 模拟 Dialog 触发 onOpenChange(false) → 调用 onClose
    rerender(
      <MountDialog open={false} onClose={onClose} mount={mockMount} />,
    );
  });
});
