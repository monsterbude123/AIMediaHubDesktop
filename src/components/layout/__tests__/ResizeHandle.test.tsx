// src/components/layout/__tests__/ResizeHandle.test.tsx
// T25 — ResizeHandle 组件测试 (≥3 tests)

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ResizeHandle from '../ResizeHandle';

describe('ResizeHandle', () => {
  it('渲染水平分隔线', () => {
    render(<ResizeHandle direction="horizontal" onResize={() => {}} />);
    const separator = screen.getByRole('separator');
    expect(separator).toBeInTheDocument();
    expect(separator.getAttribute('aria-orientation')).toBe('vertical');
  });

  it('渲染垂直分隔线', () => {
    render(<ResizeHandle direction="vertical" onResize={() => {}} />);
    const separator = screen.getByRole('separator');
    expect(separator.getAttribute('aria-orientation')).toBe('horizontal');
  });

  it('拖拽触发 onResize 回调', async () => {
    const onResize = vi.fn();
    const user = userEvent.setup();

    render(<ResizeHandle direction="horizontal" onResize={onResize} />);
    const separator = screen.getByRole('separator');

    await user.pointer({ keys: '[MouseLeft>]', target: separator });
    await user.pointer({ coords: { x: 10, y: 0 }, target: separator });
    await user.pointer({ keys: '[/MouseLeft]' });

    // onResize 应该被调用（至少一次）
    expect(onResize).toHaveBeenCalled();
  });

  it('双击触发 onResizeEnd', async () => {
    const onResizeEnd = vi.fn();
    const user = userEvent.setup();

    render(
      <ResizeHandle direction="horizontal" onResize={() => {}} onResizeEnd={onResizeEnd} />
    );
    const separator = screen.getByRole('separator');

    await user.dblClick(separator);
    expect(onResizeEnd).toHaveBeenCalled();
  });
});
