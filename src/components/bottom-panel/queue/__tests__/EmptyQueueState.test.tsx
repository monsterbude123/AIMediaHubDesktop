// src/components/bottom-panel/queue/__tests__/EmptyQueueState.test.tsx
// 16-bottom-panel-queue: 空数据状态测试

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import EmptyQueueState from '../EmptyQueueState';

describe('EmptyQueueState', () => {
  it('V-EQ-01: 渲染空状态主元素', () => {
    render(<EmptyQueueState />);
    expect(screen.getByTestId('queue-empty-state')).toBeInTheDocument();
    expect(screen.getByText('队列为空')).toBeInTheDocument();
    expect(screen.getByText('暂无运行中的任务')).toBeInTheDocument();
    expect(screen.getByText('✨')).toBeInTheDocument();
  });

  it('V-EQ-02: 不渲染表头 / 进度条 / 操作按钮', () => {
    render(<EmptyQueueState />);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
