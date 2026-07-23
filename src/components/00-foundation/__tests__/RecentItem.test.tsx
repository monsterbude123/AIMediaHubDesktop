// F.8b — RecentItem 组件测试
// 覆盖: 文件名/路径/时间格式化/点击回调
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RecentItem } from '../RecentItem';
import type { RecentItem as RecentItemType } from '@shared/types/recentItem';

const mockItem: RecentItemType = {
  id: 'item-1',
  name: 'test.png',
  path: '/assets/images/test.png',
  type: 'asset',
  accessedAt: new Date(Date.now() - 5 * 60000).toISOString(), // 5 分钟前
};

describe('RecentItem', () => {
  it('渲染文件名', () => {
    render(<RecentItem item={mockItem} onClick={vi.fn()} />);
    expect(screen.getByText('test.png')).toBeInTheDocument();
  });

  it('渲染路径', () => {
    render(<RecentItem item={mockItem} onClick={vi.fn()} />);
    expect(screen.getByText('/assets/images/test.png')).toBeInTheDocument();
  });

  it('渲染相对时间', () => {
    render(<RecentItem item={mockItem} onClick={vi.fn()} />);
    expect(screen.getByText(/分钟前/)).toBeInTheDocument();
  });

  it('点击触发 onClick 并传入 item', () => {
    const onClick = vi.fn();
    render(<RecentItem item={mockItem} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledWith(mockItem);
  });

  it('title 属性为路径', () => {
    render(<RecentItem item={mockItem} onClick={vi.fn()} />);
    const btn = screen.getByRole('button');
    expect(btn).toHaveAttribute('title', '/assets/images/test.png');
  });
});
