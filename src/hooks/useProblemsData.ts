// src/hooks/useProblemsData.ts
// 15-bottom-panel-problems: React Query hook + sanitizeFilters
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md §1.1.4
// 复用 02 既有 React Query 实例

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getIssues,
  clearResolvedIssues,
  exportDiagnosticBundle,
  handleDiagnosticError,
} from '@/api/diagnostic';
import {
  isValidIssueLevel,
  isValidIssueSource,
  isValidISODate,
  clampLimit,
} from '@/utils/diagnostic-validation';
import type { IssueLevel, IssueSource } from '@/types/diagnostic';

export interface UseProblemsDataFilters {
  level?: IssueLevel;
  source?: IssueSource;
  resolved?: boolean;
  from?: string;
  to?: string;
  limit?: number;
}

/** sanitizeFilters：客户端 11 INV-VR-* 校验，输出 URLSearchParams */
export function sanitizeFilters(filters?: UseProblemsDataFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (!filters) return params;

  if (filters.level !== undefined) {
    if (!isValidIssueLevel(filters.level)) {
      console.warn('[useProblemsData] invalid level, ignored:', filters.level);
    } else {
      params.set('level', filters.level);
    }
  }

  if (filters.source !== undefined) {
    if (!isValidIssueSource(filters.source)) {
      console.warn('[useProblemsData] invalid source, ignored:', filters.source);
    } else {
      params.set('source', filters.source);
    }
  }

  if (filters.resolved !== undefined) {
    params.set('resolved', String(filters.resolved));
  }

  if (filters.from) {
    if (!isValidISODate(filters.from)) {
      console.warn('[useProblemsData] invalid from (not ISO 8601), ignored:', filters.from);
    } else {
      params.set('from', filters.from);
    }
  }

  if (filters.to) {
    if (!isValidISODate(filters.to)) {
      console.warn('[useProblemsData] invalid to, ignored:', filters.to);
    } else if (
      filters.from &&
      isValidISODate(filters.from) &&
      Date.parse(filters.to) < Date.parse(filters.from)
    ) {
      console.warn('[useProblemsData] to < from, ignored');
    } else {
      params.set('to', filters.to);
    }
  }

  if (filters.limit !== undefined) {
    params.set('limit', String(clampLimit(filters.limit)));
  }

  return params;
}

/** useProblemsData：30s 轮询（spec I3）+ 10s staleTime + retry 1 */
export function useProblemsData() {
  return useQuery({
    queryKey: ['diagnostic', 'issues'] as const,
    queryFn: async () => {
      try {
        return await getIssues();
      } catch (e) {
        throw handleDiagnosticError(e);
      }
    },
    refetchInterval: 30_000,
    staleTime: 10_000,
    retry: 1,
  });
}

/** useClearResolvedIssues mutation：成功后 invalidate refetch */
export function useClearResolvedIssues() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        return await clearResolvedIssues();
      } catch (e) {
        throw handleDiagnosticError(e);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['diagnostic', 'issues'] });
    },
  });
}

/** useExportDiagnosticBundle mutation */
export function useExportDiagnosticBundle() {
  return useMutation({
    mutationFn: async () => {
      try {
        return await exportDiagnosticBundle();
      } catch (e) {
        throw handleDiagnosticError(e);
      }
    },
  });
}
