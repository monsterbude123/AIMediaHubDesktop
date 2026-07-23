// src/components/layout/__tests__\TabCloseButton.test.tsx
// Phase 3: TabCloseButton 组件测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TabCloseButton from '../TabCloseButton';

describe('TabCloseButton (Phase 3 — ADDED)', () => {
  it('渲染关闭按钮', () => {
    render(<TabCloseButton onClick={vi.fn()} />);
    expect(screen.getByTestId('tab-close-button')).toBeInTheDocument();
    expect(screen.getByLabelText('关闭标签页')).toBeInTheDocument();
  });

  it('点击调用 onClick', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<TabCloseButton onClick={onClick} />);
    await user.click(screen.getByTestId('tab-close-button'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('默认隐藏 (opacity-0)，仅在 group-hover 时可见', () => {
    render(<TabCloseButton onClick={vi.fn()} />);
    const btn = screen.getByTestId('tab-close-button');
    expect(btn.className).toContain('opacity-0');
    expect(btn.className).toContain('group-hover:opacity-100');
  });
});
