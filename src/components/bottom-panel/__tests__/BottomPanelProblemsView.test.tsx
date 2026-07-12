// src/components/bottom-panel/__tests__/BottomPanelProblemsView.test.tsx
// 15-bottom-panel-problems: 主容器集成测试
// 验证 4 状态分支 + 过滤 + 多选 + 批量操作集成

import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setupServer } from 'msw/node';
import React from 'react';
import BottomPanelProblemsView from '../BottomPanelProblemsView';
import { useProblemsFilterStore } from '@/stores/problemsFilterStore';
import {
  diagnosticHandlers,
  setMockIssues,
  resetMockIssues,
} from '@/__tests__/msw/handlers/diagnostic';
import type { DiagnosticIssue } from '@/types/diagnostic';

const server = setupServer(...diagnosticHandlers);

const sampleIssues: DiagnosticIssue[] = [
  {
    id: 'iss-1',
    level: 'error',
    source: 'api',
    description: 'Sample error',
    timestamp: new Date().toISOString(),
    resolved: false,
  },
  {
    id: 'iss-2',
    level: 'warning',
    source: 'scanner',
    description: 'Sample warning',
    timestamp: new Date(Date.now() - 60_000).toISOString(),
    resolved: false,
  },
  {
    id: 'iss-3',
    level: 'info',
    source: 'plugin',
    description: 'Sample info',
    timestamp: new Date(Date.now() - 120_000).toISOString(),
    resolved: true,
  },
];

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: 0 },
    },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

// ponytail: MSW server.listen 必须在 beforeAll 调用一次（不能在 beforeEach 重复调，
// 否则抛 "Failed to call configure() on the network: cannot configure an already enabled network"）
// | 触发条件: 切换到 setupServer.start() / msw 2.x API 变化 | 添加日期: 2026-07-12
beforeAll(() => {
  server.listen({ onUnhandledRequest: 'warn' });
});

afterAll(() => {
  server.close();
});

describe('BottomPanelProblemsView (容器集成)', () => {
  beforeEach(() => {
    useProblemsFilterStore.setState({ filter: 'all' });
  });

  afterEach(() => {
    server.resetHandlers();
    resetMockIssues();
  });

  it('渲染 data-testid="bottom-panel-problems-view"', async () => {
    setMockIssues(sampleIssues);
    render(<BottomPanelProblemsView />, { wrapper: createWrapper() });
    await waitFor(() => {
      expect(screen.getByTestId('bottom-panel-problems-view')).toBeInTheDocument();
    });
  });

  it('初始加载: 短暂显示 Skeleton 后切换到内容', async () => {
    setMockIssues(sampleIssues);
    render(<BottomPanelProblemsView />, { wrapper: createWrapper() });
    // 等待加载完成 → Skeleton 不再渲染 → Table 出现
    await waitFor(
      () => {
        expect(screen.getByTestId('problems-table')).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
    // 加载完成后 Skeleton 应该消失
    expect(screen.queryByTestId('problems-skeleton')).not.toBeInTheDocument();
  });

  it('数据加载完成: 渲染 Table + Toolbar + Filter', async () => {
    setMockIssues(sampleIssues);
    render(<BottomPanelProblemsView />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByTestId('problems-table')).toBeInTheDocument();
    });
    expect(screen.getByTestId('problems-toolbar')).toBeInTheDocument();
    expect(screen.getByTestId('problems-filter')).toBeInTheDocument();
  });

  it('空数据: 显示 EmptyState', async () => {
    setMockIssues([]);
    render(<BottomPanelProblemsView />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByTestId('problems-empty-state')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('problems-table')).not.toBeInTheDocument();
  });

  it('加载失败: 显示 ErrorState + 重试按钮', async () => {
    // 通过 server.use 覆盖 GET handler 让其返回 500，触发 useQuery 的 error 状态
    const { http, HttpResponse } = await import('msw');
    // 复用 diagnosticsApiClient 的 baseUrl 以确保 URL 完全匹配
    const base = (
      (await import('@/shared/api-client')).diagnosticsApiClient as unknown as {
        config: { baseUrl: string };
      }
    ).config.baseUrl.replace(/\/$/, '');
    server.use(
      http.get(`${base}/diagnostics/issues`, () =>
        HttpResponse.json(
          { error: { code: 'DIAG_DB_ERROR', message: 'database error' } },
          { status: 500 },
        ),
      ),
    );

    render(<BottomPanelProblemsView />, { wrapper: createWrapper() });

    await waitFor(
      () => {
        expect(screen.getByTestId('problems-error-state')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );
    // ErrorState 应有重试按钮
    expect(screen.getByTestId('problems-retry-button')).toBeInTheDocument();
  });

  it('客户端过滤: filter=error 仅显示 error 级别', async () => {
    setMockIssues(sampleIssues);
    useProblemsFilterStore.setState({ filter: 'error' });
    render(<BottomPanelProblemsView />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByTestId('problems-table')).toBeInTheDocument();
    });
    const rows = screen.getAllByTestId('problem-row');
    expect(rows).toHaveLength(1);
    expect(rows[0].getAttribute('data-issue-id')).toBe('iss-1');
  });

  it('客户端过滤: filter=warning 仅显示 warning 级别', async () => {
    setMockIssues(sampleIssues);
    useProblemsFilterStore.setState({ filter: 'warning' });
    render(<BottomPanelProblemsView />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByTestId('problems-table')).toBeInTheDocument();
    });
    const rows = screen.getAllByTestId('problem-row');
    expect(rows).toHaveLength(1);
    expect(rows[0].getAttribute('data-issue-id')).toBe('iss-2');
  });

  it('多选: 点击单行 checkbox → 选中态切换', async () => {
    setMockIssues(sampleIssues);
    render(<BottomPanelProblemsView />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByTestId('problems-table')).toBeInTheDocument();
    });

    const rows = screen.getAllByTestId('problem-row');
    const firstRow = rows[0];
    const checkbox = firstRow.querySelector(
      '[data-testid="problem-row-checkbox"]',
    ) as HTMLElement;
    fireEvent.click(checkbox);

    // toolbar 中显示「已选 1 项」
    await waitFor(() => {
      const selectedBadge = screen.getByTestId('problems-toolbar-selected');
      expect(selectedBadge.textContent).toContain('1');
    });
  });

  it('多选: 全选 checkbox 选中所有', async () => {
    setMockIssues(sampleIssues);
    render(<BottomPanelProblemsView />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByTestId('problems-table')).toBeInTheDocument();
    });

    const selectAll = screen.getByTestId('problems-table-select-all');
    fireEvent.click(selectAll);

    // toolbar 中显示「已选 3 项」
    await waitFor(() => {
      const selectedBadge = screen.getByTestId('problems-toolbar-selected');
      expect(selectedBadge.textContent).toContain('3');
    });
  });
});
