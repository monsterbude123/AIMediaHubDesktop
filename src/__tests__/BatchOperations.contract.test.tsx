/**
 * BatchOperations.contract.test.tsx — C10 Batch 契约测试
 *
 * 覆盖: BDD S1 (多选模式), S3 (批量删除), S4 (取消多选)
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BatchToolbar } from '@/components/assets/BatchToolbar';
import { BatchDeleteDialog } from '@/components/assets/BatchDeleteDialog';

describe('BatchToolbar', () => {
  it('显示已选数量', () => {
    render(
      <BatchToolbar selectedCount={5} onDelete={vi.fn()} onCancel={vi.fn()} />,
    );
    expect(screen.getByText('已选 5 项')).toBeInTheDocument();
  });

  it('已选 0 项时删除按钮 disabled', () => {
    render(
      <BatchToolbar selectedCount={0} onDelete={vi.fn()} onCancel={vi.fn()} />,
    );
    const deleteBtn = screen.getByText('删除').closest('button');
    expect(deleteBtn?.disabled).toBe(true);
  });

  it('已选 >0 时删除按钮可用', () => {
    render(
      <BatchToolbar selectedCount={3} onDelete={vi.fn()} onCancel={vi.fn()} />,
    );
    const deleteBtn = screen.getByText('删除').closest('button');
    expect(deleteBtn?.disabled).toBe(false);
  });

  it('点击删除触发 onDelete', () => {
    const onDelete = vi.fn();
    render(
      <BatchToolbar selectedCount={3} onDelete={onDelete} onCancel={vi.fn()} />,
    );
    fireEvent.click(screen.getByText('删除'));
    expect(onDelete).toHaveBeenCalled();
  });

  it('点击取消触发 onCancel', () => {
    const onCancel = vi.fn();
    render(
      <BatchToolbar selectedCount={3} onDelete={vi.fn()} onCancel={onCancel} />,
    );
    fireEvent.click(screen.getByText('取消'));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('BatchDeleteDialog', () => {
  it('显示确认对话框', () => {
    render(
      <BatchDeleteDialog
        open
        count={5}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    // 使用 getAllByText 因为 title 和 button 都包含"确认删除"
    const elements = screen.getAllByText('确认删除');
    expect(elements.length).toBeGreaterThanOrEqual(2);
    // 描述文本中 count 被渲染为独立节点，使用 querySelector 检查
    const dialogDesc = document.querySelector('[data-slot="dialog-description"]');
    expect(dialogDesc).toBeTruthy();
    expect(dialogDesc?.textContent).toContain('确定要删除选中的');
    expect(dialogDesc?.textContent).toContain('此操作不会删除源文件');
  });

  it('点击确认触发 onConfirm', () => {
    const onConfirm = vi.fn();
    render(
      <BatchDeleteDialog
        open
        count={5}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );
    // 找到确认删除按钮
    const confirmBtns = screen.getAllByText('确认删除');
    const confirmBtn = confirmBtns[confirmBtns.length - 1];
    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalled();
  });

  it('点击取消触发 onCancel', () => {
    const onCancel = vi.fn();
    render(
      <BatchDeleteDialog
        open
        count={5}
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );
    const cancelBtn = screen.getByText('取消');
    fireEvent.click(cancelBtn);
    expect(onCancel).toHaveBeenCalled();
  });

  it('loading 时按钮 disabled', () => {
    render(
      <BatchDeleteDialog
        open
        count={5}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        loading
      />,
    );
    const confirmBtn = screen.getByText('删除中...');
    expect(confirmBtn).toBeInTheDocument();
    expect(confirmBtn.closest('button')?.disabled).toBe(true);
  });
});
