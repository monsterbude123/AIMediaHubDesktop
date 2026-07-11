// src/components/bottom-panel/logs/__tests__/LogsDataSource.test.ts
// 12-bottom-panel-logs: TabDataSource<LogEntry> 实现测试
// T6.1 [CONTRACT_TEST T5] — 验证 11 协调 change 抽象契约

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { logsDataSource } from '../LogsDataSource';
import type { TabDataSource } from '@/shared/stores/panelStore.types';
import type { LogEntry } from '../types';

// mock api-client 模块以避免真实 HTTP 调用
vi.mock('@/shared/api-client', () => ({
  logsApi: {
    get: vi.fn(),
    getWithMeta: vi.fn(),
    delete: vi.fn(),
    export: vi.fn(),
    streamUrl: vi.fn(() => 'http://localhost:18080/api/logs/stream'),
    serializeSources: vi.fn((sources: string[] | undefined) => sources?.join(',')),
    types: {},
  },
}));

import { logsApi } from '@/shared/api-client';

describe('logsDataSource (TabDataSource<LogEntry>)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('是 TabDataSource<LogEntry> 的合法实现（类型约束）', () => {
    // 编译期类型检查
    const source: TabDataSource<LogEntry> = logsDataSource;
    expect(source).toBeDefined();
    expect(typeof source.fetch).toBe('function');
    expect(typeof source.subscribe).toBe('function');
    expect(typeof source.clear).toBe('function');
  });

  it('fetch 无参数时调用 logsApi.get()', async () => {
    const mockData: LogEntry[] = [
      { id: 1, timestamp: '2026-07-10T10:00:00Z', level: 'info', source: 'axum', message: 'hello' },
    ];
    vi.mocked(logsApi.get).mockResolvedValue(mockData);

    const result = await logsDataSource.fetch();

    expect(logsApi.get).toHaveBeenCalledTimes(1);
    expect(result).toEqual(mockData);
  });

  it('fetch 传入 level（字符串且非 all）时序列化', async () => {
    vi.mocked(logsApi.get).mockResolvedValue([]);
    await logsDataSource.fetch({ level: 'error' });
    const callArg = vi.mocked(logsApi.get).mock.calls[0][0];
    expect(callArg).toBeDefined();
    expect(callArg?.level).toBe('error');
  });

  it('fetch level = "all" 时不传递 level 字段', async () => {
    vi.mocked(logsApi.get).mockResolvedValue([]);
    await logsDataSource.fetch({ level: 'all' });
    const callArg = vi.mocked(logsApi.get).mock.calls[0][0];
    expect(callArg?.level).toBeUndefined();
  });

  it('fetch 传入 sources 数组时序列化', async () => {
    vi.mocked(logsApi.get).mockResolvedValue([]);
    await logsDataSource.fetch({ sources: ['axum', 'db'] });
    const callArg = vi.mocked(logsApi.get).mock.calls[0][0];
    expect(callArg?.source).toEqual(['axum', 'db']);
  });

  it('fetch 传入 limit 时序列化', async () => {
    vi.mocked(logsApi.get).mockResolvedValue([]);
    await logsDataSource.fetch({ limit: 100 });
    const callArg = vi.mocked(logsApi.get).mock.calls[0][0];
    expect(callArg?.limit).toBe(100);
  });

  it('fetch 传入 from/to 时序列化', async () => {
    vi.mocked(logsApi.get).mockResolvedValue([]);
    await logsDataSource.fetch({ from: '2026-07-10T00:00:00Z', to: '2026-07-11T00:00:00Z' });
    const callArg = vi.mocked(logsApi.get).mock.calls[0][0];
    expect(callArg?.from).toBe('2026-07-10T00:00:00Z');
    expect(callArg?.to).toBe('2026-07-11T00:00:00Z');
  });

  it('subscribe 触发 CustomEvent 时调用 onUpdate', () => {
    const entry: LogEntry = {
      id: 99,
      timestamp: '2026-07-10T10:00:00Z',
      level: 'info',
      source: 'axum',
      message: 'subscribed',
    };
    const onUpdate = vi.fn();
    const unsubscribe = logsDataSource.subscribe(onUpdate);
    expect(unsubscribe).toBeDefined();

    // 派发 logs:log CustomEvent
    window.dispatchEvent(new CustomEvent('logs:log', { detail: entry }));

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith(entry);

    unsubscribe?.();
  });

  it('subscribe 后 unsubscribe 取消监听', () => {
    const entry: LogEntry = {
      id: 100,
      timestamp: '2026-07-10T10:00:00Z',
      level: 'info',
      source: 'axum',
      message: 'after unsubscribe',
    };
    const onUpdate = vi.fn();
    const unsubscribe = logsDataSource.subscribe(onUpdate);
    unsubscribe?.();

    window.dispatchEvent(new CustomEvent('logs:log', { detail: entry }));

    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('clear 调用 logsApi.delete()', async () => {
    vi.mocked(logsApi.delete).mockResolvedValue({
      success: true,
      data: { cleared: 10 },
      request_id: 'test',
    });
    // clear 是 TabDataSource<T> 的可选方法
    await expect(logsDataSource.clear?.()).resolves.toBeUndefined();
    expect(logsApi.delete).toHaveBeenCalledTimes(1);
  });
});
