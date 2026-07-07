// src/shared/hooks/useAssetDetail.ts
// React Query hook — 单个资产详情

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api-client';
import type { AssetDetail } from '../types/asset';

export function useAssetDetail(id: number | null) {
  return useQuery({
    queryKey: ['asset-detail', id],
    queryFn: async (): Promise<AssetDetail> => {
      if (id === null) throw new Error('No asset id');
      const res = await apiClient.get<AssetDetail>(`/assets/${id}`);

      if (!res.success || !res.data) {
        throw new Error(res.error?.message ?? 'Failed to fetch asset detail');
      }

      return res.data;
    },
    enabled: id !== null,
    staleTime: 30_000,
  });
}
