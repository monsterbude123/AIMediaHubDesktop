// src/components/bottom-panel/queue/__tests__/TopTaskStatusBar.stream.test.tsx
// T23-B: TopTaskStatusBar 单元测试 — useAigcTaskStream 注入任务后正确显示统计
//   - 1 个 pending/running 任务 → "1 活跃"
//   - 1 个 completed 任务 → "1 完成"
//   - 1 个 failed 任务 → "1 失败"
//   - 0 任务 → "暂无任务"
//
// Authority: T23-B 任务描述 + TopTaskStatusBar.tsx 已有逻辑 (复用, 仅替换 useTaskPlatformSse → useAigcTaskStream)

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import TopTaskStatusBar from '../TopTaskStatusBar';
import { useTaskPlatformStore } from '@stores/taskPlatformStore';
import { createEmptyTask } from '@shared/queue/types';
import {
  __resetAigcTaskStreamMockSource,
} from '@/hooks/useAigcTaskStream';

describe('T23-B: TopTaskStatusBar — 注入任务渲染', () => {
  beforeEach(() => {
    useTaskPlatformStore.getState().reset();
    __resetAigcTaskStreamMockSource();
  });

  it('t23b_status_bar_empty: 0 任务 → "暂无任务"', () => {
    render(<TopTaskStatusBar moduleKind="model" />);
    expect(screen.getByTestId('top-task-status-bar')).toBeInTheDocument();
    expect(screen.getByText('暂无任务')).toBeInTheDocument();
  });

  it('t23b_status_bar_renders_pending_task: pending 任务 → "1 活跃"', () => {
    useTaskPlatformStore.getState().upsertTask(
      createEmptyTask('model', 'm-pending', 'pending task')
    );
    render(<TopTaskStatusBar moduleKind="model" />);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('活跃')).toBeInTheDocument();
  });

  it('t23b_status_bar_renders_completed: completed 任务 → "1 完成"', () => {
    useTaskPlatformStore.getState().upsertTask({
      ...createEmptyTask('model', 'm-done', 'done task'),
      status: 'completed',
    });
    render(<TopTaskStatusBar moduleKind="model" />);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('完成')).toBeInTheDocument();
  });

  it('t23b_status_bar_renders_failed: failed 任务 → "1 失败"', () => {
    useTaskPlatformStore.getState().upsertTask({
      ...createEmptyTask('model', 'm-fail', 'failed task'),
      status: 'failed',
    });
    render(<TopTaskStatusBar moduleKind="model" />);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('失败')).toBeInTheDocument();
  });

  it('t23b_status_bar_running_counts_as_active: running 任务也算活跃', () => {
    useTaskPlatformStore.getState().upsertTask({
      ...createEmptyTask('model', 'm-run', 'running task'),
      status: 'running',
    });
    render(<TopTaskStatusBar moduleKind="model" />);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('活跃')).toBeInTheDocument();
  });

  it('t23b_status_bar_filters_by_module: 不同 moduleKind 不被统计', () => {
    useTaskPlatformStore.getState().upsertTask(
      createEmptyTask('asset', 'a1', 'asset task')
    );
    render(<TopTaskStatusBar moduleKind="model" />);
    // asset 任务不应被 model bar 统计
    expect(screen.getByText('暂无任务')).toBeInTheDocument();
  });

  it('t23b_status_bar_mixed_counts: 1 活跃 + 1 完成 + 1 失败 同时显示', () => {
    act(() => {
      useTaskPlatformStore.getState().batchUpdate([
        { ...createEmptyTask('model', 'm-act', 'active'), status: 'running' },
        { ...createEmptyTask('model', 'm-done', 'done'), status: 'completed' },
        { ...createEmptyTask('model', 'm-fail', 'failed'), status: 'failed' },
      ]);
    });
    render(<TopTaskStatusBar moduleKind="model" />);
    // 3 个数字 + 3 个标签
    expect(screen.getAllByText('1').length).toBe(3);
    expect(screen.getByText('活跃')).toBeInTheDocument();
    expect(screen.getByText('完成')).toBeInTheDocument();
    expect(screen.getByText('失败')).toBeInTheDocument();
  });
});
