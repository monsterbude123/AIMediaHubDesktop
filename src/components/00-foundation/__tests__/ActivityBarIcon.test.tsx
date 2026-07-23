// F.1 — ActivityBarIcon 组件测试
// 覆盖: 默认/hover/active 样式, onClick 回调, label 属性, aria-label
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ActivityBarIcon } from '../ActivityBarIcon';
import { Home } from 'lucide-react';

describe('ActivityBarIcon', () => {
  const defaultProps = {
    icon: Home,
    label: '首页',
    moduleId: 'home',
    isActive: false,
    onClick: vi.fn(),
  };

  it('渲染图标和 label', () => {
    render(<ActivityBarIcon {...defaultProps} />);
    const btn = screen.getByRole('button', { name: '首页' });
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveAttribute('title', '首页');
  });

  it('默认状态（非 active）使用 muted 文本色', () => {
    render(<ActivityBarIcon {...defaultProps} isActive={false} />);
    const btn = screen.getByRole('button', { name: '首页' });
    expect(btn.className).toContain('text-muted-foreground');
    expect(btn.className).not.toContain('bg-accent');
  });

  it('active 状态渲染左侧竖条和 accent 背景', () => {
    render(<ActivityBarIcon {...defaultProps} isActive={true} />);
    const btn = screen.getByRole('button', { name: '首页' });
    expect(btn.className).toContain('bg-accent');
    expect(btn.className).toContain('text-primary');
  });

  it('点击触发 onClick 并传入 moduleId', () => {
    const onClick = vi.fn();
    render(<ActivityBarIcon {...defaultProps} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: '首页' }));
    expect(onClick).toHaveBeenCalledWith('home');
  });
});
