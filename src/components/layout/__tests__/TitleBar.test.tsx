// src/components/layout/__tests__/TitleBar.test.tsx
// Phase 2: TitleBar Props 接口测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TitleBar from '../TitleBar';

describe('TitleBar (Phase 2 — Props)', () => {
  it('渲染 AIGC Media Hub 标题', () => {
    render(<TitleBar version="1.0.0" onSearchFocus={vi.fn()} />);
    expect(screen.getByText('AIGC Media Hub')).toBeInTheDocument();
  });

  it('显示版本号', () => {
    render(<TitleBar version="2.3.1" onSearchFocus={vi.fn()} />);
    expect(screen.getByText('v2.3.1')).toBeInTheDocument();
  });

  it('渲染搜索触发器按钮（含 kbd ⌘K）', () => {
    render(<TitleBar version="1.0.0" onSearchFocus={vi.fn()} />);
    expect(screen.getByText('搜索...')).toBeInTheDocument();
    expect(screen.getByText('⌘K')).toBeInTheDocument();
  });

  it('点击搜索触发器调用 onSearchFocus', async () => {
    const onSearchFocus = vi.fn();
    const user = userEvent.setup();
    render(<TitleBar version="1.0.0" onSearchFocus={onSearchFocus} />);
    await user.click(screen.getByLabelText('打开搜索面板'));
    expect(onSearchFocus).toHaveBeenCalledOnce();
  });

  it('渲染 AppIcon (Cpu 图标按钮)', () => {
    render(<TitleBar version="1.0.0" onSearchFocus={vi.fn()} />);
    const iconButton = document.querySelector('.bg-primary');
    expect(iconButton).toBeInTheDocument();
    expect(iconButton?.tagName).toBe('BUTTON');
  });

  it('header 有正确的固定高度和样式类', () => {
    render(<TitleBar version="1.0.0" onSearchFocus={vi.fn()} />);
    const header = screen.getByRole('banner');
    expect(header.className).toContain('h-11');
    expect(header.className).toContain('shrink-0');
    expect(header.className).toContain('bg-card');
    expect(header.className).toContain('border-b');
  });
});
