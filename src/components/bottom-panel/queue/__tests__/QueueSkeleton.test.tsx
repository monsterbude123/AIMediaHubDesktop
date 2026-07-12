// src/components/bottom-panel/queue/__tests__/QueueSkeleton.test.tsx
// 16-bottom-panel-queue: 加载骨架测试

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import QueueSkeleton from '../QueueSkeleton';

describe('QueueSkeleton', () => {
  it('V-QS-01: 渲染骨架容器 + aria-busy', () => {
    render(<QueueSkeleton />);
    const skel = screen.getByTestId('queue-skeleton');
    expect(skel).toBeInTheDocument();
    expect(skel).toHaveAttribute('aria-busy', 'true');
  });

  it('V-QS-02: 包含 3 行列表骨架 + 工具栏骨架元素', () => {
    const { container } = render(<QueueSkeleton />);
    // 找到所有 animate-pulse 元素
    const pulseElements = container.querySelectorAll('.animate-pulse');
    expect(pulseElements.length).toBeGreaterThanOrEqual(7); // 工具栏 6 + 列表 3
  });
});
