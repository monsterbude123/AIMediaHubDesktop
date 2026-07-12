// src/components/bottom-panel/__tests__/states/ProblemsErrorState.test.tsx
// 15-bottom-panel-problems: 错误状态单元测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ProblemsErrorState from '../../ProblemsErrorState';

describe('ProblemsErrorState', () => {
  it('渲染 data-testid="problems-error-state"', () => {
    render(<ProblemsErrorState error={new Error('test')} onRetry={vi.fn()} />);
    expect(screen.getByTestId('problems-error-state')).toBeInTheDocument();
  });

  it('显示错误 emoji + 主文案「加载问题失败」', () => {
    render(<ProblemsErrorState error={new Error('test')} onRetry={vi.fn()} />);
    expect(screen.getByText('⚠️ 加载问题失败')).toBeInTheDocument();
  });

  it('显示错误消息', () => {
    render(
      <ProblemsErrorState
        error={new Error('Network timeout')}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText('Network timeout')).toBeInTheDocument();
  });

  it('error 为 null 时显示「未知错误」', () => {
    render(<ProblemsErrorState error={null} onRetry={vi.fn()} />);
    expect(screen.getByText('未知错误')).toBeInTheDocument();
  });

  it('点击重试按钮调用 onRetry', () => {
    const onRetry = vi.fn();
    render(<ProblemsErrorState error={new Error('test')} onRetry={onRetry} />);
    fireEvent.click(screen.getByTestId('problems-retry-button'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
