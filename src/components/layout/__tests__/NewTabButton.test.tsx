// src/components/layout/__tests__\NewTabButton.test.tsx
// Phase 3: NewTabButton 组件测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NewTabButton from '../NewTabButton';

describe('NewTabButton (Phase 3 — ADDED)', () => {
  it('渲染 Plus 图标按钮', () => {
    render(<NewTabButton onClick={vi.fn()} />);
    expect(screen.getByTestId('new-tab-button')).toBeInTheDocument();
    expect(screen.getByLabelText('新建标签页')).toBeInTheDocument();
  });

  it('点击调用 onClick', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<NewTabButton onClick={onClick} />);
    await user.click(screen.getByTestId('new-tab-button'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('h-9 w-9 尺寸', () => {
    render(<NewTabButton onClick={vi.fn()} />);
    const btn = screen.getByTestId('new-tab-button');
    expect(btn.className).toContain('h-9');
    expect(btn.className).toContain('w-9');
  });
});
