// src/components/bottom-panel/__tests__/states/ProblemsEmptyState.test.tsx
// 15-bottom-panel-problems: 空状态单元测试

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProblemsEmptyState from '../../ProblemsEmptyState';

describe('ProblemsEmptyState', () => {
  it('渲染 data-testid="problems-empty-state"', () => {
    render(<ProblemsEmptyState />);
    expect(screen.getByTestId('problems-empty-state')).toBeInTheDocument();
  });

  it('显示 ✅ emoji + 主文案「未检测到问题」', () => {
    render(<ProblemsEmptyState />);
    expect(screen.getByText('✅')).toBeInTheDocument();
    expect(screen.getByText('未检测到问题')).toBeInTheDocument();
  });

  it('副文案「应用运行正常」', () => {
    render(<ProblemsEmptyState />);
    expect(screen.getByText('应用运行正常')).toBeInTheDocument();
  });
});
