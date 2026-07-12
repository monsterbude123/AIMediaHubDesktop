// src/components/bottom-panel/queue/__tests__/BottomPanelQueueView.test.tsx
// 16-bottom-panel-queue: 容器测试
// Authority: spec §S1 + §S7 + prototypes/queue-view.md

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import BottomPanelQueueView from '../BottomPanelQueueView';
import { useQueueStore } from '@stores/queueStore';
import { useQueueSortStore } from '@stores/queueSortStore';
import { usePanelStore } from '@shared/stores/panelStore';
import { queueApi } from '@api-client/queue';
import type { Task } from '@shared/types/task';

// Mock useQueueSse + useQueueData to isolate component from network/SSE
vi.mock('@/hooks/useQueueSse', () => ({
  useQueueSse: vi.fn(),
}));

vi.mock('@/hooks/useQueueData', () => ({
  useQueueData: vi.fn(() => ({
    refresh: vi.fn().mockResolvedValue(undefined),
  })),
}));

function makeTask(id: string, status: Task['status'], overrides: Partial<Task> = {}): Task {
  return {
    id,
    name: `task-${id}`,
    model: 'SD XL',
    status,
    priority: 'normal',
    progress: 0,
    createdAt: '2026-07-12T00:00:00.000Z',
    ...overrides,
  };
}

function resetAll() {
  useQueueStore.setState({
    tasks: new Map(),
    loadStatus: 'idle',
    error: null,
    lastFetchedAt: null,
    sseConnected: false,
  });
  useQueueSortStore.setState({ sortBy: 'createdAt-desc' });
  usePanelStore.setState({ activeBottomPanelTab: 'queue' });
}

describe('BottomPanelQueueView', () => {
  beforeEach(() => {
    resetAll();
    vi.clearAllMocks();
  });

  it('V-BPQV-01: 渲染容器 (data-testid)', () => {
    render(<BottomPanelQueueView />);
    expect(screen.getByTestId('bottom-panel-queue-view')).toBeInTheDocument();
  });

  it('V-BPQV-02: loadStatus=loading 渲染 QueueSkeleton', () => {
    useQueueStore.setState({ loadStatus: 'loading' });
    render(<BottomPanelQueueView />);
    expect(screen.getByTestId('queue-skeleton')).toBeInTheDocument();
  });

  it('V-BPQV-03: loadStatus=error 渲染 QueueErrorState', () => {
    useQueueStore.setState({ loadStatus: 'error', error: 'Network failed' });
    render(<BottomPanelQueueView />);
    expect(screen.getByTestId('queue-error-state')).toBeInTheDocument();
    expect(screen.getByText('Network failed')).toBeInTheDocument();
  });

  it('V-BPQV-04: tasks 空 + ready + 无 error 渲染 EmptyQueueState', () => {
    useQueueStore.setState({ loadStatus: 'ready', tasks: new Map() });
    render(<BottomPanelQueueView />);
    expect(screen.getByTestId('queue-empty-state')).toBeInTheDocument();
  });

  it('V-BPQV-05: tasks 非空 + ready 渲染 QueueList', () => {
    const t1 = makeTask('t1', 'running');
    useQueueStore.getState().upsertTask(t1);
    render(<BottomPanelQueueView />);
    expect(screen.getByTestId('queue-list')).toBeInTheDocument();
    expect(screen.getAllByTestId('queue-row')).toHaveLength(1);
  });

  it('V-BPQV-06: 渲染工具栏 + 过滤栏 (ready 状态)', () => {
    const t1 = makeTask('t1', 'running');
    useQueueStore.getState().upsertTask(t1);
    render(<BottomPanelQueueView />);
    expect(screen.getByTestId('queue-toolbar')).toBeInTheDocument();
    expect(screen.getByTestId('queue-filter')).toBeInTheDocument();
  });

  it('V-BPQV-07: SSE 指示器显示连接状态', () => {
    useQueueStore.setState({ sseConnected: true });
    const t1 = makeTask('t1', 'running');
    useQueueStore.getState().upsertTask(t1);
    render(<BottomPanelQueueView />);
    const indicator = screen.getByTestId('queue-sse-indicator');
    expect(indicator).toHaveAttribute('data-connected', 'true');
  });

  it('V-BPQV-08: 点击重试按钮调 refresh', async () => {
    useQueueStore.setState({ loadStatus: 'error', error: 'fail' });
    const mockRefresh = vi.fn().mockResolvedValue(undefined);
    const useQueueDataModule = await import('@/hooks/useQueueData');
    vi.mocked(useQueueDataModule.useQueueData).mockReturnValue({
      refresh: mockRefresh,
    });
    render(<BottomPanelQueueView />);
    const retryBtn = screen.getByTestId('queue-retry-button');
    await act(async () => {
      retryBtn.click();
    });
    // refresh 由 useQueueData 返回, 容器在 onRetry 中调
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('V-BPQV-09: 过滤状态下过滤栏显示过滤任务', () => {
    const t1 = makeTask('t1', 'running');
    const t2 = makeTask('t2', 'completed');
    useQueueStore.getState().batchUpdate([t1, t2]);
    render(<BottomPanelQueueView />);
    // 默认 filter.size=0 → 全部
    expect(screen.getAllByTestId('queue-row')).toHaveLength(2);
  });
});
