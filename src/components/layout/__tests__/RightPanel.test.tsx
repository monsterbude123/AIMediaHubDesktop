// src/components/layout/__tests__/RightPanel.test.tsx
// Phase 2: RightPanel Props 接口测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RightPanel from '../RightPanel';
import type { AssetSummary } from '@shared/types/asset';

const mockAsset: AssetSummary = {
  id: 1,
  file_name: 'test-image.png',
  file_path: '/assets/test-image.png',
  file_size: 1024000,
  mime_type: 'image/png',
  file_type: 'image',
  is_favorite: false,
};

describe('RightPanel (Phase 2 — Props)', () => {
  it('visible=false 时不渲染', () => {
    const { container } = render(
      <RightPanel asset={null} visible={false} width={384} onClose={vi.fn()} onResize={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('显示"属性"标题', () => {
    render(
      <RightPanel asset={null} visible={true} width={384} onClose={vi.fn()} onResize={vi.fn()} />
    );
    expect(screen.getByText('属性')).toBeInTheDocument();
  });

  it('空态（无 asset）显示"未选择资产"', () => {
    render(
      <RightPanel asset={null} visible={true} width={384} onClose={vi.fn()} onResize={vi.fn()} />
    );
    expect(screen.getByText('未选择资产')).toBeInTheDocument();
  });

  it('有 asset 时显示文件名（header + 属性列表）', () => {
    render(
      <RightPanel asset={mockAsset} visible={true} width={384} onClose={vi.fn()} onResize={vi.fn()} />
    );
    const matches = screen.getAllByText('test-image.png');
    expect(matches.length).toBe(2); // header + 属性列表各一次
  });

  it('有 asset 时显示文件路径', () => {
    render(
      <RightPanel asset={mockAsset} visible={true} width={384} onClose={vi.fn()} onResize={vi.fn()} />
    );
    expect(screen.getByText('/assets/test-image.png')).toBeInTheDocument();
  });

  it('有 asset 时显示文件大小', () => {
    render(
      <RightPanel asset={mockAsset} visible={true} width={384} onClose={vi.fn()} onResize={vi.fn()} />
    );
    expect(screen.getByText('1000.00 KB')).toBeInTheDocument();
  });

  it('有 asset 时显示类型', () => {
    render(
      <RightPanel asset={mockAsset} visible={true} width={384} onClose={vi.fn()} onResize={vi.fn()} />
    );
    expect(screen.getByText('image/png')).toBeInTheDocument();
  });

  it('关闭按钮调用 onClose', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <RightPanel asset={null} visible={true} width={384} onClose={onClose} onResize={vi.fn()} />
    );
    await user.click(screen.getByLabelText('关闭'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('宽度通过 style 属性设置', () => {
    render(
      <RightPanel asset={null} visible={true} width={320} onClose={vi.fn()} onResize={vi.fn()} />
    );
    const aside = screen.getByRole('complementary');
    expect(aside.style.width).toBe('320px');
  });
});
