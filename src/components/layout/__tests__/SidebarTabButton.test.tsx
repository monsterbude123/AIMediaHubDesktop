// src/components/layout/__tests__/SidebarTabButton.test.tsx
// Phase 2: SidebarTabButton Props 接口测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SidebarTabButton from '../SidebarTabButton';

describe('SidebarTabButton (Phase 2 — ADDED)', () => {
  it('渲染 label 文本', () => {
    render(<SidebarTabButton label="浏览器" isActive={false} onClick={vi.fn()} />);
    expect(screen.getByText('浏览器')).toBeInTheDocument();
  });

  it('active 态有 text-foreground 和 border-primary', () => {
    render(<SidebarTabButton label="筛选" isActive={true} onClick={vi.fn()} />);
    const btn = screen.getByRole('tab');
    expect(btn.className).toContain('text-foreground');
    expect(btn.className).toContain('border-primary');
  });

  it('inactive 态有 text-muted-foreground 和 border-transparent', () => {
    render(<SidebarTabButton label="筛选" isActive={false} onClick={vi.fn()} />);
    const btn = screen.getByRole('tab');
    expect(btn.className).toContain('text-muted-foreground');
    expect(btn.className).toContain('border-transparent');
  });

  it('点击调用 onClick', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<SidebarTabButton label="浏览器" isActive={false} onClick={onClick} />);
    await user.click(screen.getByRole('tab'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('按钮是 flex-1 布局', () => {
    render(<SidebarTabButton label="测试" isActive={false} onClick={vi.fn()} />);
    const btn = screen.getByRole('tab');
    expect(btn.className).toContain('flex-1');
    expect(btn.className).toContain('h-9');
  });
});
