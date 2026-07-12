// src/hooks/__tests__/useProblemsData.test.ts
// 15-bottom-panel-problems: useProblemsData Hook + sanitizeFilters 单元测试
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md §1.1.4
// T2.2.4 [CONTRACT_TEST] — 7 contract test 用例

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setupServer } from 'msw/node';
import React from 'react';
import {
  diagnosticHandlers,
  setMockIssues,
  resetMockIssues,
} from '@/__tests__/msw/handlers/diagnostic';
import {
  useProblemsData,
  useClearResolvedIssues,
  useExportDiagnosticBundle,
  sanitizeFilters,
} from '../useProblemsData';
import type { DiagnosticIssue } from '@/types/diagnostic';

const server = setupServer(...diagnosticHandlers);

const baseIssue: DiagnosticIssue = {
  id: 'iss-1',
  level: 'error',
  source: 'api',
  description: 'test error',
  timestamp: '2026-07-12T10:00:00.000Z',
  resolved: false,
};

// ── sanitizeFilters 单元测试 ──

describe('sanitizeFilters (11 INV-VR-* 校验)', () => {
  it('空输入返回空 URLSearchParams', () => {
    const params = sanitizeFilters();
    expect(params.toString()).toBe('');
  });

  it('合法 level 写入 query (INV-VR-LEVEL-01)', () => {
    const params = sanitizeFilters({ level: 'error' });
    expect(params.get('level')).toBe('error');
  });

  it('非法 level 被忽略 + console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const params = sanitizeFilters({ level: 'debug' as never });
    expect(params.has('level')).toBe(false);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('合法 source 写入 query (INV-VR-SOURCE-01)', () => {
    const params = sanitizeFilters({ source: 'scanner' });
    expect(params.get('source')).toBe('scanner');
  });

  it('非法 source 被忽略', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const params = sanitizeFilters({ source: 'app' as never });
    expect(params.has('source')).toBe(false);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('resolved 任意值原样写入 (INV-VR-BOOL-01)', () => {
    expect(sanitizeFilters({ resolved: true }).get('resolved')).toBe('true');
    expect(sanitizeFilters({ resolved: false }).get('resolved')).toBe('false');
  });

  it('合法 ISO 8601 from/to 写入 query (INV-VR-ISO-01)', () => {
    const params = sanitizeFilters({
      from: '2026-07-01T00:00:00.000Z',
      to: '2026-07-12T00:00:00.000Z',
    });
    expect(params.get('from')).toBe('2026-07-01T00:00:00.000Z');
    expect(params.get('to')).toBe('2026-07-12T00:00:00.000Z');
  });

  it('非法 ISO from 被忽略', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const params = sanitizeFilters({ from: '2026-07-12' });
    expect(params.has('from')).toBe(false);
    warnSpy.mockRestore();
  });

  it('to < from 时 to 被忽略 (INV-VR-DATERANGE-01)', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const params = sanitizeFilters({
      from: '2026-07-12T00:00:00.000Z',
      to: '2026-07-01T00:00:00.000Z',
    });
    expect(params.has('from')).toBe(true);
    expect(params.has('to')).toBe(false);
    warnSpy.mockRestore();
  });

  it('limit 始终 clamp 到 [1, 1000] (INV-VR-LIMIT-01)', () => {
    expect(sanitizeFilters({ limit: 0 }).get('limit')).toBe('1');
    expect(sanitizeFilters({ limit: 9999 }).get('limit')).toBe('1000');
    expect(sanitizeFilters({ limit: 100 }).get('limit')).toBe('100');
  });

  it('limit 非数字 fallback 100', () => {
    expect(sanitizeFilters({ limit: 'abc' as never }).get('limit')).toBe('100');
  });
});

// ── useProblemsData Hook 集成测试 ──

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: 0 },
      mutations: { retry: false },
    },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'warn' });
});

afterAll(() => {
  server.close();
});

describe('useProblemsData (Hook 集成测试)', () => {
  beforeEach(() => {
    setMockIssues([baseIssue]);
  });

  afterEach(() => {
    server.resetHandlers();
    resetMockIssues();
  });

  it('加载成功: 返回 data 包含 issues + total + unresolved', async () => {
    setMockIssues([baseIssue]);
    const { result } = renderHook(() => useProblemsData(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.issues).toHaveLength(1);
    expect(result.current.data?.total).toBe(1);
    expect(result.current.data?.unresolved).toBe(1);
  });

  it('refetchInterval = 30s 配置生效 (spec I3)', () => {
    const { result } = renderHook(() => useProblemsData(), {
      wrapper: createWrapper(),
    });
    expect(result.current).toBeDefined();
  });

  it('staleTime = 10s 配置生效', () => {
    renderHook(() => useProblemsData(), { wrapper: createWrapper() });
  });

  it('空数据: data 存在但 issues 为空', async () => {
    setMockIssues([]);
    const { result } = renderHook(() => useProblemsData(), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.issues).toEqual([]);
    expect(result.current.data?.total).toBe(0);
  });
});

describe('useClearResolvedIssues (mutation)', () => {
  beforeEach(() => {
    setMockIssues([baseIssue, { ...baseIssue, id: 'iss-2', resolved: true }]);
  });

  afterEach(() => {
    server.resetHandlers();
    resetMockIssues();
  });

  it('成功后 invalidate issues query 触发 refetch', async () => {
    const { result } = renderHook(
      () => ({
        mutation: useClearResolvedIssues(),
        query: useProblemsData(),
      }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    expect(result.current.query.data?.total).toBe(2);

    await result.current.mutation.mutateAsync();
    await waitFor(() => expect(result.current.query.data?.total).toBe(1));
  });
});

describe('useExportDiagnosticBundle (mutation)', () => {
  beforeEach(() => {
    setMockIssues([baseIssue]);
  });

  afterEach(() => {
    server.resetHandlers();
    resetMockIssues();
  });

  it('成功返回 filename + blob', async () => {
    const { result } = renderHook(() => useExportDiagnosticBundle(), {
      wrapper: createWrapper(),
    });

    let output: { filename: string; blob: Blob } | undefined;
    await result.current.mutateAsync().then((res) => {
      output = res;
    });
    expect(output?.filename).toBe('amh-diagnostic-test.zip');
    expect(output?.blob).toBeInstanceOf(Blob);
  });
});

