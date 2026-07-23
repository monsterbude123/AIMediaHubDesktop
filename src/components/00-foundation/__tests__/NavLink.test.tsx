// F.2 — NavLink 组件测试
// 覆盖: 默认/active 样式, badge, onClick 回调, aria-label
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NavLink } from '../NavLink';
import { Home } from 'lucide-react';

describe('NavLink', () => {
  const defaultProps = {
    icon: Home,
    label: '首页',
    href: '/',
    isActive: false,
    onClick: vi.fn(),
  };

  it('渲染 label 和 aria-label', () => {
    render(<NavLink {...defaultProps} />);
    expect(screen.getByRole('button', { name: '首页' })).toBeInTheDocument();
    expect(screen.getByText('首页')).toBeInTheDocument();
  });

  it('默认（非 active）使用 sidebar-foreground 色', () => {
    render(<NavLink {...defaultProps} isActive={false} />);
    const btn = screen.getByRole('button', { name: '首页' });
    expect(btn.className).toContain('text-sidebar-foreground');
    expect(btn.className).not.toContain('bg-sidebar-accent');
  });

  it('active 状态使用 sidebar-accent 背景', () => {
    render(<NavLink {...defaultProps} isActive={true} />);
    const btn = screen.getByRole('button', { name: '首页' });
    expect(btn.className).toContain('bg-sidebar-accent');
    expect(btn.className).toContain('text-foreground');
  });

  it('badge 数字渲染', () => {
    render(<NavLink {...defaultProps} badge={5} />);
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('badge=0 时不渲染', () => {
    render(<NavLink {...defaultProps} badge={0} />);
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('点击触发 onClick 并传入 href', () => {
    const onClick = vi.fn();
    render(<NavLink {...defaultProps} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: '首页' }));
    expect(onClick).toHaveBeenCalledWith('/');
  });
});
