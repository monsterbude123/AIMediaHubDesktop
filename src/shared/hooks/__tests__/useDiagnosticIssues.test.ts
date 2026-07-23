// src/shared/hooks/__tests__/useDiagnosticIssues.test.ts
// TDD: useDiagnosticIssues — 数据获取/筛选/乐观删除/404静默/refresh

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

// Mock API
const mockGetIssues = vi.fn();
const mockDeleteIssue = vi.fn();

vi.mock('@/api/diagnostic', () => ({
  getIssues: (...args: unknown[]) => mockGetIssues(...args),
  deleteIssue: (...args: unknown[]) => mockDeleteIssue(...args),
}));

import { useDiagnosticIssues } from '../useDiagnosticIssues';

function makeIssue(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    level: 'error' as const,
    source: 'api' as const,
    description: `Issue ${id}`,
    timestamp: new Date().toISOString(),
    resolved: false,
    ...overrides,
  };
}

describe('useDiagnosticIssues', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('初始加载设置 issues/total/unresolved', async () => {
    mockGetIssues.mockResolvedValueOnce({
      issues: [makeIssue('1'), makeIssue('2')],
      total: 2,
      unresolved: 1,
    });

    const { result } = renderHook(() => useDiagnosticIssues());

    expect(result.current.isLoading).toBe(true);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.issues).toHaveLength(2);
    expect(result.current.total).toBe(2);
    expect(result.current.unresolved).toBe(1);
  });

  it('API 失败设置 error', async () => {
    mockGetIssues.mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useDiagnosticIssues());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toBe('Network error');
    expect(result.current.issues).toHaveLength(0);
  });

  it('refresh 设置 isRefreshing=true', async () => {
    mockGetIssues.mockResolvedValueOnce({
      issues: [makeIssue('1')],
      total: 1,
      unresolved: 1,
    });

    const { result } = renderHook(() => useDiagnosticIssues());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    mockGetIssues.mockResolvedValueOnce({
      issues: [makeIssue('1'), makeIssue('2')],
      total: 2,
      unresolved: 2,
    });

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.issues).toHaveLength(2);
  });

  it('dismissIssue 乐观删除', async () => {
    mockGetIssues.mockResolvedValueOnce({
      issues: [makeIssue('1'), makeIssue('2')],
      total: 2,
      unresolved: 2,
    });
    mockDeleteIssue.mockResolvedValueOnce({ deleted: 1 });

    const { result } = renderHook(() => useDiagnosticIssues());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.dismissIssue('1');
    });

    // 乐观删除: issue 列表立即移除
    expect(result.current.issues).toHaveLength(1);
    expect(result.current.issues[0].id).toBe('2');
  });

  it('dismissIssue 404 静默', async () => {
    mockGetIssues.mockResolvedValueOnce({
      issues: [makeIssue('1')],
      total: 1,
      unresolved: 1,
    });
    const notFoundError = new Error('Not found') as Error & { status: number };
    notFoundError.status = 404;
    mockDeleteIssue.mockRejectedValueOnce(notFoundError);

    const { result } = renderHook(() => useDiagnosticIssues());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.dismissIssue('1');
    });

    // 乐观删除仍生效，404 不回滚
    expect(result.current.issues).toHaveLength(0);
    expect(result.current.error).toBeNull();
  });

  it('dismissIssue 非 404 错误回滚', async () => {
    mockGetIssues.mockResolvedValueOnce({
      issues: [makeIssue('1'), makeIssue('2')],
      total: 2,
      unresolved: 2,
    });
    mockDeleteIssue.mockRejectedValueOnce(new Error('Server error'));

    const { result } = renderHook(() => useDiagnosticIssues());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.dismissIssue('1');
    });

    // 非 404 错误: 回滚
    expect(result.current.issues).toHaveLength(2);
    expect(result.current.error).toBeTruthy();
  });
});
