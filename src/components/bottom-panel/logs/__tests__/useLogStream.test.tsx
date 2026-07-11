// src/components/bottom-panel/logs/__tests__/useLogStream.test.tsx
// 12-bottom-panel-logs: useLogStream Hook 单元测试
// T3.2 [TDD] — 验证 SSE 订阅 + 历史拉取 + 去重 + 容量上限

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useLogStream } from '../useLogStream';
import type { LogEntry } from '../types';

// Mock sse-bridge 模块以避免真实 EventSource
vi.mock('@/shared/sse-bridge', () => ({
  connectLogsSSE: vi.fn(() => {
    return vi.fn();
  }),
}));

// Mock api-client
vi.mock('@/shared/api-client', () => ({
  logsApi: {
    get: vi.fn(),
    getWithMeta: vi.fn(),
    delete: vi.fn(),
    export: vi.fn(),
    streamUrl: vi.fn(() => 'http://localhost:18080/api/logs/stream'),
  },
}));

import { connectLogsSSE } from '@/shared/sse-bridge';
import { logsApi } from '@/shared/api-client';

const makeEntry = (id: number, level: LogEntry['level'] = 'info'): LogEntry => ({
  id,
  timestamp: `2026-07-10T10:00:0${id % 10}.000Z`,
  level,
  source: 'axum',
  message: `message ${id}`,
});

describe('useLogStream', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('初始状态: status=connecting, entries=[]', () => {
    vi.mocked(logsApi.getWithMeta).mockResolvedValue({
      success: true,
      data: [],
      count: 0,
      buffer_size: 0,
      buffer_capacity: 10000,
      request_id: 'init',
    });

    const { result } = renderHook(() => useLogStream());

    expect(result.current.status).toBe('connecting');
    expect(result.current.entries).toEqual([]);
    expect(result.current.reconnectAttempt).toBe(0);
  });

  it('disabled=true 时 status=closed', () => {
    const { result } = renderHook(() => useLogStream({ enabled: false }));
    expect(result.current.status).toBe('closed');
  });

  it('挂载时调用 connectLogsSSE', () => {
    renderHook(() => useLogStream());
    expect(connectLogsSSE).toHaveBeenCalled();
  });

  it('派发 logs:log 事件 → entries 头部新增', async () => {
    vi.mocked(logsApi.getWithMeta).mockResolvedValue({
      success: true,
      data: [],
      count: 0,
      buffer_size: 0,
      buffer_capacity: 10000,
      request_id: 'init',
    });

    const { result } = renderHook(() => useLogStream());

    act(() => {
      window.dispatchEvent(new CustomEvent('logs:log', { detail: makeEntry(5) }));
    });

    await waitFor(() => {
      expect(result.current.entries.length).toBe(1);
    });
    expect(result.current.entries[0].id).toBe(5);
  });

  it('派发重复 id 不重复添加（去重）', async () => {
    vi.mocked(logsApi.getWithMeta).mockResolvedValue({
      success: true,
      data: [],
      count: 0,
      buffer_size: 0,
      buffer_capacity: 10000,
      request_id: 'init',
    });

    const { result } = renderHook(() => useLogStream());

    act(() => {
      window.dispatchEvent(new CustomEvent('logs:log', { detail: makeEntry(7) }));
    });

    await waitFor(() => {
      expect(result.current.entries.length).toBe(1);
    });

    // 再次派发同 id
    act(() => {
      window.dispatchEvent(new CustomEvent('logs:log', { detail: makeEntry(7) }));
    });

    await waitFor(() => {
      expect(result.current.entries.length).toBe(1);
    });
  });

  it('派发 logs:clear → entries 清空 + bufferSize=0', async () => {
    vi.mocked(logsApi.getWithMeta).mockResolvedValue({
      success: true,
      data: [makeEntry(1), makeEntry(2)],
      count: 2,
      buffer_size: 2,
      buffer_capacity: 10000,
      request_id: 'init',
    });

    const { result } = renderHook(() => useLogStream());

    await waitFor(() => {
      expect(result.current.entries.length).toBe(2);
    });

    act(() => {
      window.dispatchEvent(
        new CustomEvent('logs:clear', {
          detail: { cleared_at: '2026-07-10T10:00:00Z', previous_count: 2, trigger: 'user' },
        }),
      );
    });

    await waitFor(() => {
      expect(result.current.entries.length).toBe(0);
      expect(result.current.bufferSize).toBe(0);
    });
  });

  it('派发 logs:status {status:"open"} → status=open + 重置 reconnectAttempt', async () => {
    vi.mocked(logsApi.getWithMeta).mockResolvedValue({
      success: true,
      data: [],
      count: 0,
      buffer_size: 0,
      buffer_capacity: 10000,
      request_id: 'init',
    });

    const { result } = renderHook(() => useLogStream());

    act(() => {
      window.dispatchEvent(new CustomEvent('logs:status', { detail: { status: 'open' } }));
    });

    await waitFor(() => {
      expect(result.current.status).toBe('open');
      expect(result.current.reconnectAttempt).toBe(0);
    });
  });

  it('派发 logs:status {status:"closed"} → status=closed', async () => {
    vi.mocked(logsApi.getWithMeta).mockResolvedValue({
      success: true,
      data: [],
      count: 0,
      buffer_size: 0,
      buffer_capacity: 10000,
      request_id: 'init',
    });

    const { result } = renderHook(() => useLogStream());

    act(() => {
      window.dispatchEvent(new CustomEvent('logs:status', { detail: { status: 'closed' } }));
    });

    await waitFor(() => {
      expect(result.current.status).toBe('closed');
    });
  });

  it('clear() 调用 logsApi.delete + 本地清空', async () => {
    vi.mocked(logsApi.getWithMeta).mockResolvedValue({
      success: true,
      data: [makeEntry(1)],
      count: 1,
      buffer_size: 1,
      buffer_capacity: 10000,
      request_id: 'init',
    });
    vi.mocked(logsApi.delete).mockResolvedValue({
      success: true,
      data: { cleared: 1 },
      request_id: 'del',
    });

    const { result } = renderHook(() => useLogStream());

    await waitFor(() => {
      expect(result.current.entries.length).toBe(1);
    });

    await act(async () => {
      await result.current.clear();
    });

    expect(logsApi.delete).toHaveBeenCalled();
    expect(result.current.entries.length).toBe(0);
  });

  it('refresh() 调用 logsApi.getWithMeta', async () => {
    vi.mocked(logsApi.getWithMeta)
      .mockResolvedValueOnce({
        success: true,
        data: [],
        count: 0,
        buffer_size: 0,
        buffer_capacity: 10000,
        request_id: 'init',
      })
      .mockResolvedValueOnce({
        success: true,
        data: [makeEntry(100)],
        count: 1,
        buffer_size: 1,
        buffer_capacity: 10000,
        request_id: 'refresh',
      });

    const { result } = renderHook(() => useLogStream());

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.entries[0].id).toBe(100);
    expect(result.current.bufferSize).toBe(1);
    expect(result.current.bufferCapacity).toBe(10000);
  });

  it('disconnect() 后 status=closed', async () => {
    vi.mocked(logsApi.getWithMeta).mockResolvedValue({
      success: true,
      data: [],
      count: 0,
      buffer_size: 0,
      buffer_capacity: 10000,
      request_id: 'init',
    });

    const { result } = renderHook(() => useLogStream());

    act(() => {
      result.current.disconnect();
    });

    expect(result.current.status).toBe('closed');
  });

  // 回归：LogsView 崩溃修复
  // 当 LogsView 把 initialEntries={undefined} 透传到 useLogStream 时，
  // 必须保证 entries 是数组（[]），不能是 undefined，
  // 否则 LogsView line 65 的 entries.length 会抛 TypeError。
  it('回归: initialEntries=undefined 时 entries 必须是 []（防 LogsView 崩溃）', () => {
    vi.mocked(logsApi.getWithMeta).mockResolvedValue({
      success: true,
      data: [],
      count: 0,
      buffer_size: 0,
      buffer_capacity: 10000,
      request_id: 'init',
    });

    const { result } = renderHook(() => useLogStream({ initialEntries: undefined }));

    // 显式断言是数组，且不是 undefined/null
    expect(Array.isArray(result.current.entries)).toBe(true);
    expect(result.current.entries).toEqual([]);
    // 反向断言：绝不能是 undefined（这是崩溃根因）
    expect(result.current.entries).not.toBeUndefined();
  });

  it('卸载时 cleanup 调用 connectLogsSSE 返回的 unsubscribe', async () => {
    const unsubscribe = vi.fn();
    vi.mocked(connectLogsSSE).mockReturnValue(unsubscribe);
    vi.mocked(logsApi.getWithMeta).mockResolvedValue({
      success: true,
      data: [],
      count: 0,
      buffer_size: 0,
      buffer_capacity: 10000,
      request_id: 'init',
    });

    const { unmount } = renderHook(() => useLogStream());

    unmount();

    expect(unsubscribe).toHaveBeenCalled();
  });

  // 回归：LogToolbar bufferSize/bufferCapacity undefined 崩溃修复（Round 3, 2026-07-10）
  // 背景：用户最新诊断包报 TypeError: Cannot read properties of undefined
  // (reading 'toLocaleString') at LogToolbar.tsx:95/97。
  // 根因：useLogStream 的 refresh() 直接 `setBufferSize(res.buffer_size)`，
  // 当后端响应缺 buffer_size/buffer_capacity 字段时，state 变 undefined，
  // 经 LogsView 透传到 LogToolbar 触发 .toLocaleString() 崩溃。
  // 期望：refresh 内部做兜底（?? 0），缺字段时 state 仍为 0。
  it('回归: getWithMeta 响应缺 buffer_size/buffer_capacity 字段时,state 应为 0（非 undefined）', async () => {
    // 关键 mock：响应**故意不含** buffer_size / buffer_capacity 字段
    vi.mocked(logsApi.getWithMeta).mockResolvedValue({
      success: true,
      data: [makeEntry(1)],
      count: 1,
      request_id: 'no-meta',
    } as unknown as never);

    const { result } = renderHook(() => useLogStream());

    await waitFor(() => {
      expect(result.current.entries.length).toBe(1);
    });

    // 关键断言：bufferSize / bufferCapacity 必须是 0（兜底），不能是 undefined
    expect(result.current.bufferSize).toBe(0);
    expect(result.current.bufferCapacity).toBe(0);
    // 反向断言：绝不能是 undefined（这是 LogToolbar 崩溃的根因）
    expect(result.current.bufferSize).not.toBeUndefined();
    expect(result.current.bufferCapacity).not.toBeUndefined();
  });
});
