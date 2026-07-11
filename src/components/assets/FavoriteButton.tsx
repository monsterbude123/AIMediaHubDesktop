// src/components/assets/FavoriteButton.tsx
// 收藏星标按钮 — 乐观更新

import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api-client';
import { useAssetStore } from '@/shared/stores/assetStore';
import { toast } from 'sonner';

interface FavoriteButtonProps {
  assetId: number;
  isFavorite: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export function FavoriteButton({
  assetId,
  isFavorite,
  size = 'md',
  className,
}: FavoriteButtonProps) {
  const queryClient = useQueryClient();
  const updateAssetInCache = useAssetStore((s) => s.updateAssetInCache);

  const mutation = useMutation({
    mutationFn: async () => {
      const newFavorite = !isFavorite;
      const res = await apiClient.patch<{ is_favorite: boolean }>(
        `/assets/${assetId}/favorite`,
        { is_favorite: newFavorite },
      );
      if (!res.success) {
        throw new Error(res.error?.message ?? 'Failed to toggle favorite');
      }
      return res.data!;
    },
    onMutate: async () => {
      // 乐观更新：立即切换 UI
      const newValue = !isFavorite;
      updateAssetInCache({
        id: assetId,
        is_favorite: newValue,
      } as never);
      return { prevFavorite: isFavorite };
    },
    onError: (_err, _vars, context) => {
      // 回滚
      if (context?.prevFavorite !== undefined) {
        updateAssetInCache({
          id: assetId,
          is_favorite: context.prevFavorite,
        } as never);
      }
      toast.error('收藏失败，请检查网络');
    },
    onSuccess: () => {
      // 刷新相关查询
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['asset-detail', assetId] });
    },
  });

  const iconSize = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  return (
    <button
      onClick={() => mutation.mutate()}
      disabled={mutation.isPending}
      className={cn(
        'p-1 rounded transition-colors',
        isFavorite
          ? 'text-yellow-500 hover:text-yellow-400'
          : 'text-slate-500 hover:text-yellow-500',
        className,
      )}
      title={isFavorite ? '取消收藏' : '收藏'}
    >
      <Star className={cn(iconSize, isFavorite && 'fill-yellow-500')} />
    </button>
  );
}
