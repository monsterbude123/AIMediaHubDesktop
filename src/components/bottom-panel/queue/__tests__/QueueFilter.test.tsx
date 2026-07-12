// src/components/bottom-panel/queue/__tests__/QueueFilter.test.tsx
// 16-bottom-panel-queue: 状态过滤测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import QueueFilter from '../QueueFilter';

describe('QueueFilter', () => {
  it('V-QF-01: 渲染 6 状态 + 全部按钮', () => {
    render(
      <QueueFilter
        selected={new Set()}
        onToggle={vi.fn()}
        onClear={vi.fn()}
        total={15}
      />,
    );
    expect(screen.getByTestId('queue-filter-all')).toBeInTheDocument();
    expect(screen.getByTestId('queue-filter-pending')).toBeInTheDocument();
    expect(screen.getByTestId('queue-filter-running')).toBeInTheDocument();
    expect(screen.getByTestId('queue-filter-paused')).toBeInTheDocument();
    expect(screen.getByTestId('queue-filter-completed')).toBeInTheDocument();
    expect(screen.getByTestId('queue-filter-failed')).toBeInTheDocument();
    expect(screen.getByTestId('queue-filter-cancelled')).toBeInTheDocument();
  });

  it('V-QF-02: 点击状态切换 selected', () => {
    const onToggle = vi.fn();
    render(
      <QueueFilter
        selected={new Set()}
        onToggle={onToggle}
        onClear={vi.fn()}
        total={15}
      />,
    );
    fireEvent.click(screen.getByTestId('queue-filter-running'));
    expect(onToggle).toHaveBeenCalledWith('running');
  });

  it('V-QF-03: 点击 [全部] 调 onClear', () => {
    const onClear = vi.fn();
    render(
      <QueueFilter
        selected={new Set(['running'])}
        onToggle={vi.fn()}
        onClear={onClear}
        total={15}
      />,
    );
    fireEvent.click(screen.getByTestId('queue-filter-all'));
    expect(onClear).toHaveBeenCalled();
  });

  it('V-QF-04: selected 非空时显示清除按钮', () => {
    render(
      <QueueFilter
        selected={new Set(['running'])}
        onToggle={vi.fn()}
        onClear={vi.fn()}
        total={15}
      />,
    );
    expect(screen.getByTestId('queue-filter-clear')).toBeInTheDocument();
  });

  it('V-QF-05: selected 为空 (全部) 时不显示清除按钮', () => {
    render(
      <QueueFilter
        selected={new Set()}
        onToggle={vi.fn()}
        onClear={vi.fn()}
        total={15}
      />,
    );
    expect(screen.queryByTestId('queue-filter-clear')).not.toBeInTheDocument();
  });
});
