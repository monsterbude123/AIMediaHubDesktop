// src/components/bottom-panel/queue/__tests__/QueueList.test.tsx
// 16-bottom-panel-queue: QueueList 列表容器测试
// Authority: spec §1.1 + prototypes/queue-view.md §4

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import QueueList from '../QueueList';
import type { Task } from '@shared/types/task';

function makeTask(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    name: `task-${id}`,
    model: 'SD XL',
    status: 'running',
    priority: 'normal',
    progress: 0,
    createdAt: '2026-07-12T00:00:00.000Z',
    ...overrides,
  };
}

describe('QueueList', () => {
  it('V-QL-01: 渲染 N 个 QueueRow', () => {
    const tasks = [makeTask('t1'), makeTask('t2'), makeTask('t3')];
    render(
      <QueueList
        tasks={tasks}
        sortBy="createdAt-desc"
        onCancel={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getAllByTestId('queue-row')).toHaveLength(3);
  });

  it('V-QL-02: sortBy=createdAt-desc 排序生效', () => {
    const tasks = [
      makeTask('t1', { createdAt: '2026-07-12T00:00:00.000Z' }),
      makeTask('t2', { createdAt: '2026-07-12T00:01:00.000Z' }),
      makeTask('t3', { createdAt: '2026-07-12T00:02:00.000Z' }),
    ];
    render(
      <QueueList
        tasks={tasks}
        sortBy="createdAt-desc"
        onCancel={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    const rows = screen.getAllByTestId('queue-row');
    expect(rows[0]).toHaveAttribute('data-task-id', 't3'); // 最新在前
    expect(rows[1]).toHaveAttribute('data-task-id', 't2');
    expect(rows[2]).toHaveAttribute('data-task-id', 't1');
  });

  it('V-QL-03: sortBy=priority-desc 高优先级在前', () => {
    const tasks = [
      makeTask('t1', { priority: 'low', createdAt: '2026-07-12T00:02:00.000Z' }),
      makeTask('t2', { priority: 'urgent', createdAt: '2026-07-12T00:00:00.000Z' }),
      makeTask('t3', { priority: 'normal', createdAt: '2026-07-12T00:01:00.000Z' }),
    ];
    render(
      <QueueList
        tasks={tasks}
        sortBy="priority-desc"
        onCancel={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    const rows = screen.getAllByTestId('queue-row');
    expect(rows[0]).toHaveAttribute('data-task-id', 't2'); // urgent 第一
  });

  it('V-QL-04: key=task.id 稳定 (I4)', () => {
    const tasks = [makeTask('stable-1'), makeTask('stable-2')];
    const { container } = render(
      <QueueList
        tasks={tasks}
        sortBy="createdAt-desc"
        onCancel={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    // 通过 DOM 结构验证 key (id 在 data-task-id 中)
    const rows = container.querySelectorAll('[data-task-id]');
    const ids = Array.from(rows).map((r) => r.getAttribute('data-task-id'));
    expect(ids).toContain('stable-1');
    expect(ids).toContain('stable-2');
  });

  it('V-QL-05: 渲染表头 (5 列)', () => {
    const tasks = [makeTask('t1')];
    render(
      <QueueList
        tasks={tasks}
        sortBy="createdAt-desc"
        onCancel={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText('状态')).toBeInTheDocument();
    expect(screen.getByText('任务')).toBeInTheDocument();
    expect(screen.getByText('模型')).toBeInTheDocument();
    expect(screen.getByText('进度')).toBeInTheDocument();
    expect(screen.getByText('操作')).toBeInTheDocument();
  });

  it('V-QL-06: 回调透传 (onCancel/onRetry)', () => {
    const onCancel = vi.fn();
    const onRetry = vi.fn();
    const tasks = [makeTask('t1', { status: 'running' })];
    render(
      <QueueList
        tasks={tasks}
        sortBy="createdAt-desc"
        onCancel={onCancel}
        onRetry={onRetry}
      />,
    );
    screen.getByTestId('queue-row-cancel-t1').click();
    expect(onCancel).toHaveBeenCalledWith('t1');
  });
});
