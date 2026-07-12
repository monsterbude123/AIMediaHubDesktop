// src/components/bottom-panel/queue/__tests__/QueueToolbar.test.tsx
// 16-bottom-panel-queue: 工具栏测试

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import QueueToolbar from '../QueueToolbar';
import { useQueueSortStore } from '@stores/queueSortStore';
import type { Task } from '@shared/types/task';

function makeTask(id: string, status: Task['status']): Task {
  return {
    id,
    name: `task-${id}`,
    model: 'SD XL',
    status,
    priority: 'normal',
    progress: 0,
    createdAt: '2026-07-12T00:00:00.000Z',
  };
}

describe('QueueToolbar', () => {
  beforeEach(() => {
    useQueueSortStore.setState({ sortBy: 'createdAt-desc' });
  });

  it('V-QTB-01: 渲染计数 + 排序 + 4 批量按钮', () => {
    const tasks = [makeTask('t1', 'running'), makeTask('t2', 'running'), makeTask('t3', 'completed')];
    render(
      <QueueToolbar
        tasks={tasks}
        totalCount={3}
        filteredCount={3}
        sortBy="createdAt-desc"
        onBatchPause={vi.fn()}
        onBatchCancel={vi.fn()}
        onBatchRetry={vi.fn()}
        onDeleteCompleted={vi.fn()}
        onRefresh={vi.fn()}
      />,
    );
    expect(screen.getByTestId('queue-toolbar-count')).toHaveTextContent('3');
    expect(screen.getByTestId('queue-toolbar-pause-all')).toBeInTheDocument();
    expect(screen.getByTestId('queue-toolbar-cancel-all')).toBeInTheDocument();
    expect(screen.getByTestId('queue-toolbar-retry-failed')).toBeInTheDocument();
    expect(screen.getByTestId('queue-toolbar-clear-completed')).toBeInTheDocument();
  });

  it('V-QTB-02: 排序下拉选 priority-desc 写入 store', () => {
    const tasks: Task[] = [];
    render(
      <QueueToolbar
        tasks={tasks}
        totalCount={0}
        filteredCount={0}
        sortBy="createdAt-desc"
        onBatchPause={vi.fn()}
        onBatchCancel={vi.fn()}
        onBatchRetry={vi.fn()}
        onDeleteCompleted={vi.fn()}
        onRefresh={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId('queue-sort-toggle'));
    fireEvent.click(screen.getByTestId('queue-sort-priority-desc'));
    expect(useQueueSortStore.getState().sortBy).toBe('priority-desc');
  });

  it('V-QTB-03: 暂停全部 N=0 时 disabled', () => {
    const tasks: Task[] = [makeTask('t1', 'completed')];
    render(
      <QueueToolbar
        tasks={tasks}
        totalCount={1}
        filteredCount={1}
        sortBy="createdAt-desc"
        onBatchPause={vi.fn()}
        onBatchCancel={vi.fn()}
        onBatchRetry={vi.fn()}
        onDeleteCompleted={vi.fn()}
        onRefresh={vi.fn()}
      />,
    );
    expect(screen.getByTestId('queue-toolbar-pause-all')).toBeDisabled();
  });

  it('V-QTB-04: 暂停全部 N=3 时 enabled + 显示「暂停全部 (3)」', () => {
    const tasks = [makeTask('t1', 'running'), makeTask('t2', 'running'), makeTask('t3', 'running')];
    render(
      <QueueToolbar
        tasks={tasks}
        totalCount={3}
        filteredCount={3}
        sortBy="createdAt-desc"
        onBatchPause={vi.fn()}
        onBatchCancel={vi.fn()}
        onBatchRetry={vi.fn()}
        onDeleteCompleted={vi.fn()}
        onRefresh={vi.fn()}
      />,
    );
    const btn = screen.getByTestId('queue-toolbar-pause-all');
    expect(btn).toBeEnabled();
    expect(btn).toHaveTextContent('暂停全部 (3)');
  });

  it('V-QTB-05: 点击 [暂停全部] 调 onBatchPause', () => {
    const onBatchPause = vi.fn();
    const tasks = [makeTask('t1', 'running')];
    render(
      <QueueToolbar
        tasks={tasks}
        totalCount={1}
        filteredCount={1}
        sortBy="createdAt-desc"
        onBatchPause={onBatchPause}
        onBatchCancel={vi.fn()}
        onBatchRetry={vi.fn()}
        onDeleteCompleted={vi.fn()}
        onRefresh={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId('queue-toolbar-pause-all'));
    expect(onBatchPause).toHaveBeenCalled();
  });
});
