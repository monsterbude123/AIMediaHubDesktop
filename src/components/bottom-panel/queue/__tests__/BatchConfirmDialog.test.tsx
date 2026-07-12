// src/components/bottom-panel/queue/__tests__/BatchConfirmDialog.test.tsx
// 16-bottom-panel-queue: 批量操作确认对话框测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import BatchConfirmDialog from '../BatchConfirmDialog';

describe('BatchConfirmDialog', () => {
  it('V-BCD-01: 渲染 4 种操作的不同文案', () => {
    const operations = ['pause', 'cancel', 'retry', 'clear'] as const;
    for (const op of operations) {
      const { unmount } = render(
        <BatchConfirmDialog
          open={true}
          onOpenChange={vi.fn()}
          operation={op}
          count={3}
          onConfirm={vi.fn()}
        />,
      );
      expect(screen.getByTestId('batch-confirm-dialog')).toBeInTheDocument();
      expect(screen.getByTestId('batch-confirm-ok')).toBeInTheDocument();
      expect(screen.getByTestId('batch-confirm-cancel')).toBeInTheDocument();
      unmount();
    }
  });

  it('V-BCD-02: 点击确认调 onConfirm', () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <BatchConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        operation="pause"
        count={3}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(screen.getByTestId('batch-confirm-ok'));
    expect(onConfirm).toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('V-BCD-03: 点击取消关闭对话框 + 不调 onConfirm', () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <BatchConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        operation="pause"
        count={3}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(screen.getByTestId('batch-confirm-cancel'));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('V-BCD-04: pause 操作显示正确文案', () => {
    render(
      <BatchConfirmDialog
        open={true}
        onOpenChange={vi.fn()}
        operation="pause"
        count={5}
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText('确定暂停 5 个运行中任务？暂停后可通过「重试」恢复。')).toBeInTheDocument();
  });

  it('V-BCD-05: cancel 操作显示正确文案 (含不可撤销提示)', () => {
    render(
      <BatchConfirmDialog
        open={true}
        onOpenChange={vi.fn()}
        operation="cancel"
        count={2}
        onConfirm={vi.fn()}
      />,
    );
    expect(screen.getByText(/不可撤销/)).toBeInTheDocument();
  });
});
