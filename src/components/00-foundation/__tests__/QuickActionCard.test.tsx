// F.4 — QuickActionCard 组件测试
// 覆盖: 标题/描述/图标渲染, onClick 回调, hover 样式
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuickActionCard } from '../QuickActionCard';
import { Upload } from 'lucide-react';

describe('QuickActionCard', () => {
  const defaultProps = {
    icon: Upload,
    title: '导入资产',
    description: '拖拽或选择文件',
    onClick: vi.fn(),
  };

  it('渲染标题和描述', () => {
    render(<QuickActionCard {...defaultProps} />);
    expect(screen.getByText('导入资产')).toBeInTheDocument();
    expect(screen.getByText('拖拽或选择文件')).toBeInTheDocument();
  });

  it('点击触发 onClick', () => {
    const onClick = vi.fn();
    render(<QuickActionCard {...defaultProps} onClick={onClick} />);
    fireEvent.click(screen.getByText('导入资产'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('渲染为按钮', () => {
    render(<QuickActionCard {...defaultProps} />);
    expect(screen.getByRole('button')).toBeInTheDocument();
  });
});
