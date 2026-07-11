// src/components/bottom-panel/logs/__tests__/LogsView.test.tsx
// 12-bottom-panel-logs: LogsView 单元测试
// 回归：防 LogsView → LogList 传递链中 entries 变 undefined 崩溃
//
// 背景：用户反馈诊断包仍报
//   TypeError: Cannot read properties of undefined (reading 'filter')
//   at LogList (LogList.tsx:47:28 → 实际 LogList.tsx:68)
//   at LogsView (LogsView.tsx:25:3)
// 上轮 implementer 已修 useLogStream + LogsView useMemo，但传给 LogList 的 props 仍用原始 entries
// 本测试断言：当 useLogStream 返回 entries=undefined 时，
//   1. LogsView 不应崩溃（无 ErrorBoundary 触发）
//   2. LogList 应收到空数组（data-testid="log-empty" 可见）

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import LogsView from '../LogsView';
import { useLogFilterStore } from '../logFilterStore';

// Mock useLogStream — 让测试能直接控制其返回的 entries/status 等
vi.mock('../useLogStream', () => ({
  useLogStream: vi.fn(),
}));

// 19-source-health-monitor: LogsView 顶层调用 useSourceHealth，需要 mock 以免触发 getConnectivity
vi.mock('@/hooks/useSourceHealth', () => ({
  useSourceHealth: vi.fn(() => ({
    healthMap: {
      axum: 'idle', scanner: 'idle', db: 'idle', asset: 'idle', plugin: 'idle',
      aigc: 'idle', http: 'idle', diagnostic: 'idle', sse: 'idle', workbench: 'idle',
    },
    detailedHealth: {} as Record<string, never>,
    lastSeenBySource: new Map(),
    isReady: false,
    startTime: 0,
    retryConnectivity: vi.fn(),
  })),
}));

// Mock 子组件中会触发的 api-client / sse-bridge（LogsView 间接依赖）
vi.mock('@/shared/api-client', () => ({
  logsApi: {
    get: vi.fn(),
    getWithMeta: vi.fn(),
    delete: vi.fn(),
    export: vi.fn(),
    streamUrl: vi.fn(() => 'http://localhost:18080/api/logs/stream'),
  },
}));

vi.mock('@/shared/sse-bridge', () => ({
  connectLogsSSE: vi.fn(() => () => {}),
}));

// eslint-disable-next-line @typescript-eslint/no-redeclare
import { useLogStream as mockedUseLogStream } from '../useLogStream';

describe('LogsView（回归：entries=undefined 不崩）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useLogFilterStore.setState({
      level: 'all',
      sources: [],
      text: '',
      autoScroll: true,
    });
  });

  it('当 useLogStream 返回 entries=undefined 时,LogsView 不应崩溃（无 ErrorBoundary 触发）', () => {
    // 关键：useLogStream 返回 entries=undefined（模拟崩溃根因路径）
    vi.mocked(mockedUseLogStream).mockReturnValue({
      entries: undefined as unknown as never,
      status: 'connecting',
      reconnectAttempt: 0,
      bufferSize: 0,
      bufferCapacity: 10000,
      refresh: vi.fn(),
      clear: vi.fn(),
      disconnect: vi.fn(),
      reconnect: vi.fn(),
      lastError: null,
    });

    // 关键断言：render 不抛异常
    expect(() => render(<LogsView />)).not.toThrow();
  });

  it('当 useLogStream 返回 entries=undefined 时,LogList 应渲染空态（data-testid="log-empty"）', () => {
    vi.mocked(mockedUseLogStream).mockReturnValue({
      entries: undefined as unknown as never,
      status: 'connecting',
      reconnectAttempt: 0,
      bufferSize: 0,
      bufferCapacity: 10000,
      refresh: vi.fn(),
      clear: vi.fn(),
      disconnect: vi.fn(),
      reconnect: vi.fn(),
      lastError: null,
    });

    render(<LogsView />);

    // 关键断言：LogList 收到安全空数组，渲染空态
    expect(screen.getByTestId('log-empty')).toBeInTheDocument();
    expect(
      screen.getByText('暂无日志记录 — 等待后端事件...'),
    ).toBeInTheDocument();
  });

  it('当 useLogStream 返回 entries=undefined 时,data-entry-count 仍应为 0', () => {
    vi.mocked(mockedUseLogStream).mockReturnValue({
      entries: undefined as unknown as never,
      status: 'connecting',
      reconnectAttempt: 0,
      bufferSize: 0,
      bufferCapacity: 10000,
      refresh: vi.fn(),
      clear: vi.fn(),
      disconnect: vi.fn(),
      reconnect: vi.fn(),
      lastError: null,
    });

    render(<LogsView />);

    const listContainer = screen.getByTestId('log-list');
    expect(listContainer.getAttribute('data-entry-count')).toBe('0');
  });

  it('当 useLogStream 返回 entries=[]（正常空态）时,行为与 undefined 一致', () => {
    // 反向断言：正常空数组路径不应退化为不一致行为
    vi.mocked(mockedUseLogStream).mockReturnValue({
      entries: [],
      status: 'connecting',
      reconnectAttempt: 0,
      bufferSize: 0,
      bufferCapacity: 10000,
      refresh: vi.fn(),
      clear: vi.fn(),
      disconnect: vi.fn(),
      reconnect: vi.fn(),
      lastError: null,
    });

    render(<LogsView />);

    expect(screen.getByTestId('log-empty')).toBeInTheDocument();
    expect(screen.getByTestId('log-list').getAttribute('data-entry-count')).toBe('0');
  });
});
