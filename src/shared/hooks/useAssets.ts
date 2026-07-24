// src/shared/hooks/useAssets.ts
// React Query hook — 资产列表（分页/筛选/排序）

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api-client';
import type { AssetSummary, AssetListQuery } from '../types/asset';

function buildQueryParams(query: AssetListQuery): Record<string, string | number | undefined> {
  const params: Record<string, string | number | undefined> = {};
  if (query.page !== undefined) params.page = query.page;
  if (query.page_size !== undefined) params.page_size = query.page_size;
  if (query.file_type) params.file_type = query.file_type;
  if (query.search) params.search = query.search;
  if (query.favorite_only) params.favorite_only = 'true';
  if (query.sort_by) params.sort_by = query.sort_by;
  if (query.sort_order) params.sort_order = query.sort_order;
  if (query.mount_id) params.mount_id = query.mount_id;
  // 25-asset-deduplication: 重复过滤参数（仅 '1' 时传递）
  if (query.duplicates_only) params.duplicates_only = query.duplicates_only;
  return params;
}

export function useAssets(query: AssetListQuery) {
  return useQuery({
    queryKey: ['assets', query],
    queryFn: async (): Promise<{ assets: AssetSummary[]; total: number }> => {
      const params = buildQueryParams(query);
      const res = await apiClient.get<AssetSummary[]>('/assets', params);

      if (!res.success || !res.data) {
        throw new Error(res.error?.message ?? 'Failed to fetch assets');
      }

      return {
        assets: res.data,
        total: res.total ?? res.data.length,
      };
    },
    staleTime: 30_000,
    placeholderData: (prev) => prev, // 保持上一页数据作为 placeholder
  });
}
