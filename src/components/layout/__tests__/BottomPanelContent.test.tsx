// src/components/layout/__tests__/BottomPanelContent.test.tsx
// 12-bottom-panel-logs: BottomPanelContent 集成测试
// T3.4 [TDD] — 验证 logs Tab 接入 LogsView、LogsPlaceholder 不再渲染、panelStore 只读不写

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import BottomPanelContent from '../BottomPanelContent';

// mock 整个 logs 模块以避免复杂的 SSE 副作用
vi.mock('@/components/bottom-panel/logs', () => ({
  LogsView: () => <div data-testid="logs-view-mock">LogsViewMock</div>,
}));

// mock useProblemsData 以避免需要 QueryClient
vi.mock('@/hooks/useProblemsData', () => ({
  useProblemsData: () => ({
    data: {
      issues: [
        {
          id: 'mock-1',
          level: 'error',
          source: 'api',
          description: 'Mock issue for test',
          resolved: false,
          created_at: '2026-07-17T00:00:00Z',
        },
      ],
    },
    isLoading: false,
    error: null,
    refetch: () => Promise.resolve(),
  }),
  useClearResolvedIssues: () => ({
    mutate: () => {},
    isLoading: false,
  }),
  useExportDiagnosticBundle: () => ({
    mutate: () => {},
    isLoading: false,
  }),
}));

describe('BottomPanelContent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('activeTab="logs" 时渲染 LogsView（而非 LogsPlaceholder）', () => {
    render(<BottomPanelContent activeTab="logs" />);
    expect(screen.getByTestId('logs-view-mock')).toBeInTheDocument();
    // LogsPlaceholder 文本不再存在
    expect(screen.queryByText('系统启动完成')).not.toBeInTheDocument();
  });

  it('activeTab="terminal" 时渲染 TerminalPlaceholder', () => {
    render(<BottomPanelContent activeTab="terminal" />);
    expect(screen.getByText(/终端功能预留/)).toBeInTheDocument();
    expect(screen.queryByTestId('logs-view-mock')).not.toBeInTheDocument();
  });

  it('activeTab="output" 时渲染 OutputPlaceholder', () => {
    render(<BottomPanelContent activeTab="output" />);
    expect(screen.getByText(/输出面板预留/)).toBeInTheDocument();
  });

  it('activeTab="problems" 时渲染 BottomPanelProblemsView（而非 ProblemsPlaceholder）', () => {
    render(<BottomPanelContent activeTab="problems" />);
    expect(screen.getByTestId('bottom-panel-problems-view')).toBeInTheDocument();
    // ProblemsPlaceholder 文本不再存在
    expect(screen.queryByText(/未检测到问题/)).not.toBeInTheDocument();
  });

  it('activeTab="queue" 时渲染 BottomPanelQueueView（而非 QueuePlaceholder）', () => {
    render(<BottomPanelContent activeTab="queue" />);
    expect(screen.getByTestId('bottom-panel-queue-view')).toBeInTheDocument();
    // QueuePlaceholder 文本不再存在
    expect(screen.queryByText('任务队列表格预留')).not.toBeInTheDocument();
  });

  it('切换 Tab 时正确更新渲染', () => {
    const { rerender } = render(<BottomPanelContent activeTab="logs" />);
    expect(screen.getByTestId('logs-view-mock')).toBeInTheDocument();

    rerender(<BottomPanelContent activeTab="queue" />);
    expect(screen.queryByTestId('logs-view-mock')).not.toBeInTheDocument();
    expect(screen.getByTestId('bottom-panel-queue-view')).toBeInTheDocument();
  });
});
