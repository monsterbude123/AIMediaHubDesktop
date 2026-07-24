// src/components/bottom-panel/queue/__tests__/BottomPanelQueueView.integration.test.tsx
// T23-C: 底部队列面板接入 useAigcTaskStream 集成测试
//   - 验证 useTaskPlatformStore 中的 model-download 任务能被 BottomPanelQueueView 渲染
//   - 验证 useQueueStore + useTaskPlatformStore 合并后任务列表正确
//
// Authority: T23-C 任务描述 (根因 2: BottomPanelQueueView 没接 useAigcTaskStream)
// 关键断言: 用户在底部队列面板能看到 model-download 任务

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import BottomPanelQueueView from '../BottomPanelQueueView';
import { useQueueStore } from '@stores/queueStore';
import { useTaskPlatformStore } from '@stores/taskPlatformStore';
import { useQueueSortStore } from '@stores/queueSortStore';
import { usePanelStore } from '@shared/stores/panelStore';
import { createEmptyTask } from '@shared/queue/types';
import type { Task } from '@shared/types/task';

// Mock useQueueSse + useQueueData 隔离网络/SSE (沿用 BottomPanelQueueView.test.tsx 模式)
vi.mock('@/hooks/useQueueSse', () => ({
  useQueueSse: vi.fn(),
}));

vi.mock('@/hooks/useQueueData', () => ({
  useQueueData: vi.fn(() => ({
    refresh: vi.fn().mockResolvedValue(undefined),
  })),
}));

// Mock useAigcTaskStream 隔离 SSE 订阅 (测试中直接 upsert 到 store 模拟事件到达)
vi.mock('@/hooks/useAigcTaskStream', () => ({
  useAigcTaskStream: vi.fn(),
}));

function makeQueueTask(id: string, status: Task['status'], overrides: Partial<Task> = {}): Task {
  return {
    id,
    name: `queue-task-${id}`,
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
  useTaskPlatformStore.getState().reset();
  useQueueSortStore.setState({ sortBy: 'createdAt-desc' });
  usePanelStore.setState({ activeBottomPanelTab: 'queue' });
}

describe('T23-C: BottomPanelQueueView — 接入 useTaskPlatformStore (model-download 桥接)', () => {
  beforeEach(() => {
    resetAll();
    vi.clearAllMocks();
  });

  it('t23c_queue_view_shows_model_download_task: useTaskPlatformStore 中的 model pending 任务在底部队列可见', () => {
    // 模拟 useAigcTaskStream 推送 1 个 model-download pending 任务到 store
    useTaskPlatformStore.getState().upsertTask(
      createEmptyTask('model', 'm-pending-001', 'Civitai 下载 · sd_xl.safetensors'),
    );

    render(<BottomPanelQueueView />);

    // 关键断言: 队列列表渲染, 包含 1 行, task-id 匹配
    expect(screen.getByTestId('queue-list')).toBeInTheDocument();
    const rows = screen.getAllByTestId('queue-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute('data-task-id', 'm-pending-001');
    // 任务名应可见
    expect(screen.getByText('Civitai 下载 · sd_xl.safetensors')).toBeInTheDocument();
  });

  it('t23c_queue_view_shows_failed_task: model failed 任务在底部队列显示错误信息', () => {
    // 模拟 useAigcTaskStream 推送 1 个 model-download failed 任务
    useTaskPlatformStore.getState().upsertTask({
      ...createEmptyTask('model', 'm-fail-002', 'failed download'),
      status: 'failed',
      errorMessage: 'handler error: hash lookup not supported in phase 2',
    });

    render(<BottomPanelQueueView />);

    // 关键断言: 队列渲染 1 行, 状态为 failed, 错误信息可见
    const rows = screen.getAllByTestId('queue-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute('data-status', 'failed');
    expect(screen.getByTestId('queue-row-error-m-fail-002')).toHaveTextContent(
      'handler error: hash lookup not supported in phase 2',
    );
  });

  it('t23c_queue_view_merges_both_stores: useQueueStore (task) + useTaskPlatformStore (model) 合并显示', () => {
    // useQueueStore: 1 个 task 模块任务 (16-bottom-panel 原有逻辑)
    useQueueStore.getState().upsertTask(
      makeQueueTask('q-task-001', 'running', { name: '图生图 · gen_01.png' }),
    );
    // useTaskPlatformStore: 1 个 model 模块任务 (T23-C 桥接)
    useTaskPlatformStore.getState().upsertTask(
      createEmptyTask('model', 'm-model-001', 'Civitai 下载 · sd_xl.safetensors'),
    );

    render(<BottomPanelQueueView />);

    // 关键断言: 队列列表显示 2 行 (1 from queue + 1 from platform)
    const rows = screen.getAllByTestId('queue-row');
    expect(rows).toHaveLength(2);

    // 两个任务名都应可见
    expect(screen.getByText('图生图 · gen_01.png')).toBeInTheDocument();
    expect(screen.getByText('Civitai 下载 · sd_xl.safetensors')).toBeInTheDocument();

    // 验证 task-id 集合
    const taskIds = rows.map((r) => r.getAttribute('data-task-id'));
    expect(taskIds).toContain('q-task-001');
    expect(taskIds).toContain('m-model-001');
  });
});
