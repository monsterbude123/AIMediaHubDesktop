// src/components/bottom-panel/__tests__/states/ProblemsSkeleton.test.tsx
// 15-bottom-panel-problems: 骨架屏单元测试

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProblemsSkeleton from '../../ProblemsSkeleton';

describe('ProblemsSkeleton', () => {
  it('渲染 data-testid="problems-skeleton"', () => {
    render(<ProblemsSkeleton />);
    expect(screen.getByTestId('problems-skeleton')).toBeInTheDocument();
  });

  it('设置 aria-busy="true"', () => {
    render(<ProblemsSkeleton />);
    const skeleton = screen.getByTestId('problems-skeleton');
    expect(skeleton.getAttribute('aria-busy')).toBe('true');
  });

  it('渲染 5 行 shimmer 占位', () => {
    const { container } = render(<ProblemsSkeleton />);
    // 直接子元素数为 5
    const children = container.querySelector(
      '[data-testid="problems-skeleton"]',
    )?.children;
    expect(children?.length).toBe(5);
  });
});
