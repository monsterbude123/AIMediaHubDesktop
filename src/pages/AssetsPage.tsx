// src/pages/AssetsPage.tsx
// 资产管理页面 — v4.1 增量：主区域顶部大卡片已迁移到 Sidebar 资源 Tab
// v4.1 修复: 移除 MountList 块，挂载点管理由 SidebarExplorer 负责（D1 决策）
// @deprecated: 已被 AssetsModuleView 替代 — 2026-07-10 v4.1 修复
// 保留为路由 fallback，未来可移除

import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
// @deprecated MountList/MountCard 保留导入以兼容路由 fallback
import { MountList } from '@/components/assets/MountList';
import { AssetToolbar } from '@/components/assets/AssetToolbar';
import { AssetGrid } from '@/components/assets/AssetGrid';
import { AssetList } from '@/components/assets/AssetList';
import { EmptyState } from '@/components/assets/EmptyState';
import { LoadingSkeleton } from '@/components/assets/LoadingSkeleton';
import { ErrorState } from '@/components/assets/ErrorState';
import { BatchToolbar } from '@/components/assets/BatchToolbar';
import { BatchDeleteDialog } from '@/components/assets/BatchDeleteDialog';
import { AssetLightbox } from '@/components/assets/AssetLightbox';
import { useAssets } from '@/shared/hooks/useAssets';
import { useAssetStore } from '@/shared/stores/assetStore';
import { apiClient } from '@/shared/api-client';
import type { AssetSummary } from '@/shared/types/asset';

export default function AssetsPage() {
  const queryClient = useQueryClient();

  // ── 分页状态 (B2) ──
  const [page, setPage] = useState(1);
  const pageSize = 50;

  // ── 批量删除状态 ──
  const [batchDeleting, setBatchDeleting] = useState(false);
  const [showBatchDialog, setShowBatchDialog] = useState(false);

  // ── Store ──
  const viewMode = useAssetStore((s) => s.viewMode);
  const setViewMode = useAssetStore((s) => s.setViewMode);
  const filters = useAssetStore((s) => s.filters);
  const selectionMode = useAssetStore((s) => s.selectionMode);
  const selectedIds = useAssetStore((s) => s.selectedIds);
  const exitSelectionMode = useAssetStore((s) => s.exitSelectionMode);
  const openLightbox = useAssetStore((s) => s.openLightbox);

  // ── Data ──
  const query = useMemo(() => ({
    page,
    page_size: pageSize,
    search: filters.search || undefined,
    file_type: filters.fileTypes.length === 1 ? filters.fileTypes[0] : undefined,
    favorite_only: filters.favoriteOnly || undefined,
    sort_by: filters.sortBy,
    sort_order: filters.sortOrder,
  }), [filters, page]);

  const { data, isLoading, isError, refetch } = useAssets(query);

  const assets = data?.assets ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  // ── Handlers ──
  const handleCardClick = useCallback((asset: AssetSummary) => {
    if (selectionMode) {
      useAssetStore.getState().toggleSelection(asset.id);
      return;
    }
    const allIds = assets.map((a) => a.id);
    openLightbox(asset.id, allIds);
  }, [selectionMode, assets, openLightbox]);

  const handleFavorite = useCallback(async (asset: AssetSummary) => {
    try {
      await apiClient.patch(`/assets/${asset.id}/favorite`, {
        is_favorite: !asset.is_favorite,
      });
      queryClient.invalidateQueries({ queryKey: ['assets'] });
    } catch {
      // 乐观更新回滚由 react-query 处理
    }
  }, [queryClient]);

  const handleBatchDeleteConfirm = useCallback(async () => {
    const ids = Array.from(selectedIds);
    setBatchDeleting(true);
    try {
      await apiClient.post('/assets/batch', { ids });
      exitSelectionMode();
      queryClient.invalidateQueries({ queryKey: ['assets'] });
    } catch {
      // 保持 UI 状态让用户重试
    } finally {
      setBatchDeleting(false);
      setShowBatchDialog(false);
    }
  }, [selectedIds, exitSelectionMode, queryClient]);

  const handleCancelSelection = useCallback(() => {
    exitSelectionMode();
  }, [exitSelectionMode]);

  const handlePageChange = useCallback((newPage: number) => {
    setPage(Math.max(1, Math.min(newPage, totalPages)));
  }, [totalPages]);

  // ── Render ──
  const hasAssets = assets.length > 0;
  const hasNoData = !isLoading && !isError && !hasAssets;

  return (
    <div className="h-full flex flex-col p-6 space-y-6">
      {/* 挂载点管理区域 — v4.1: 已迁移到 Sidebar 资源 Tab（SidebarExplorer） */}
      {/* @deprecated: 2026-07-10 v4.1 修复 — 挂载点管理集中在 Sidebar 资源 Tab 紧凑列表 */}
      {false && (
        <div className="bg-card/30 border border-border/50 rounded-xl p-5">
          <MountList />
        </div>
      )}

      {/* 资产画廊区域 */}
      <div className="flex-1 bg-card/20 border border-border/30 rounded-xl flex flex-col min-h-0">
        {/* 批量操作栏 */}
        {selectionMode && (
          <BatchToolbar
            selectedCount={selectedIds.size}
            onDelete={() => setShowBatchDialog(true)}
            onCancel={handleCancelSelection}
          />
        )}

        <AssetToolbar
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />

        {/* 主内容区 */}
        <div className="flex-1 overflow-auto p-4">
          {/* 加载状态 */}
          {isLoading && <LoadingSkeleton />}

          {/* 错误状态 */}
          {isError && !isLoading && (
            <ErrorState
              onRetry={() => refetch()}
            />
          )}

          {/* 空状态 */}
          {hasNoData && (
            <EmptyState
              onAction={() => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {/* 资产列表 */}
          {!isLoading && !isError && hasAssets && (
            <>
              {viewMode === 'grid' ? (
                <AssetGrid
                  assets={assets}
                  onCardClick={handleCardClick}
                  onFavorite={handleFavorite}
                />
              ) : (
                <AssetList
                  assets={assets}
                  onCardClick={handleCardClick}
                  onFavorite={handleFavorite}
                />
              )}

              {/* 分页控件 — B2 */}
              {total > pageSize && (
                <div className="flex items-center justify-center gap-4 mt-6 pt-4 border-t border-border/50">
                  <button
                    disabled={page <= 1}
                    onClick={() => handlePageChange(page - 1)}
                    aria-label="上一页"
                    className="px-3 py-1.5 text-sm rounded bg-muted text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    ← 上一页
                  </button>
                  <span className="text-sm text-muted-foreground" aria-current="page">
                    第 {page}/{totalPages} 页
                  </span>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => handlePageChange(page + 1)}
                    aria-label="下一页"
                    className="px-3 py-1.5 text-sm rounded bg-muted text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    下一页 →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* BatchDeleteDialog */}
      <BatchDeleteDialog
        open={showBatchDialog}
        count={selectedIds.size}
        onConfirm={handleBatchDeleteConfirm}
        onCancel={() => setShowBatchDialog(false)}
        loading={batchDeleting}
      />

      {/* Lightbox */}
      <AssetLightbox />
    </div>
  );
}
