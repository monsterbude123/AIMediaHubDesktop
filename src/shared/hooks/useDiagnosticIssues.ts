// src/shared/hooks/useDiagnosticIssues.ts
// Phase B: 诊断问题数据获取 Hook — API 请求 + 乐观删除
//
// ponytail: 从 diagnosticApi 获取, dismiss 乐观更新 | 触发条件: 诊断子系统 Phase B | 添加日期: 2026-07-23

import { useState, useCallback, useEffect, useRef } from 'react';
import { getIssues, deleteIssue } from '@/api/diagnostic';
import type { DiagnosticIssue } from '@/types/diagnostic';

export interface UseDiagnosticIssuesReturn {
  issues: DiagnosticIssue[];
  total: number;
  unresolved: number;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  retryConnectivity: (source: string) => Promise<void>;
  dismissIssue: (id: string) => Promise<void>;
}

export interface UseDiagnosticIssuesOptions {
  resolved?: boolean;
  source?: string;
}

/**
 * Hook: 获取诊断问题列表
 * - 首次加载自动 fetch
 * - dismissIssue 乐观删除: UI 立即移除 → API 调用 → 404 静默
 * - refresh 设置 isRefreshing=true
 */
export function useDiagnosticIssues(
  options?: UseDiagnosticIssuesOptions,
): UseDiagnosticIssuesReturn {
  const [issues, setIssues] = useState<DiagnosticIssue[]>([]);
  const [total, setTotal] = useState(0);
  const [unresolved, setUnresolved] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const fetchIssues = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setIsRefreshing(true);
    }
    setError(null);
    try {
      const res = await getIssues();
      setIssues(res.issues);
      setTotal(res.total);
      setUnresolved(res.unresolved);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '未知错误';
      setError(msg);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  const refresh = useCallback(async () => {
    await fetchIssues(true);
  }, [fetchIssues]);

  const retryConnectivity = useCallback(async (_source: string) => {
    try {
      // 通过 diagnosticsApiClient 的连通性端点重试
      const { diagnosticsApi } = await import('@shared/api-client');
      await diagnosticsApi.getConnectivity();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '连通性检测失败';
      setError(msg);
    }
  }, []);

  const dismissIssue = useCallback(async (id: string) => {
    // 乐观删除: UI 立即移除
    const previousIssues = issues;
    setIssues((prev) => prev.filter((i) => i.id !== id));

    try {
      await deleteIssue(id);
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 404) {
        // 404 静默: 已删除
        return;
      }
      // 非 404: 回滚
      setIssues(previousIssues);
      const msg = err instanceof Error ? err.message : '删除失败';
      setError(msg);
    }
  }, [issues]);

  return {
    issues,
    total,
    unresolved,
    isLoading,
    isRefreshing,
    error,
    refresh,
    retryConnectivity,
    dismissIssue,
  };
}
