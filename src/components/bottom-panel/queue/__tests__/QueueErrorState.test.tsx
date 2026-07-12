// src/components/bottom-panel/queue/__tests__/QueueErrorState.test.tsx
// 16-bottom-panel-queue: 错误状态测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import QueueErrorState from '../QueueErrorState';

describe('QueueErrorState', () => {
  it('V-QES-01: 显示错误信息 + 重试按钮', () => {
    const onRetry = vi.fn();
    render(<QueueErrorState error="Network Error" onRetry={onRetry} />);
    expect(screen.getByTestId('queue-error-state')).toBeInTheDocument();
    expect(screen.getByText('Network Error')).toBeInTheDocument();
    expect(screen.getByTestId('queue-retry-button')).toBeInTheDocument();
  });

  it('V-QES-02: 点击重试按钮触发 onRetry', () => {
    const onRetry = vi.fn();
    render(<QueueErrorState error="Network Error" onRetry={onRetry} />);
    fireEvent.click(screen.getByTestId('queue-retry-button'));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('V-QES-03: error=null 时显示默认错误', () => {
    render(<QueueErrorState error={null} onRetry={() => {}} />);
    expect(screen.getByText('未知错误')).toBeInTheDocument();
  });
});
