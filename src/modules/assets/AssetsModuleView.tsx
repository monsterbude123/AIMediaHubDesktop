// src/modules/assets/AssetsModuleView.tsx
// 资产管理模块主视图 — 嵌入 WorkbenchArea 的 Tab 内容
// v3: 移除模块自带 Sidebar/TopBar，使用框架提供的 Sidebar + ModuleToolbar 嵌入 WorkbenchArea
//
// 对齐原型: docs/specs/changes/02-asset-management/prototypes/assets-module-view.md
// 对齐契约: docs/specs/changes/02-asset-management/contracts/domain-models.md §9.1

import { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Search,
  RefreshCw,
  LayoutGrid,
  List,
} from 'lucide-react';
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
import { cn } from '@/lib/utils';
import type { AssetSummary, SortBy } from '@/shared/types/asset';

// ── ModuleToolbar: 嵌入 WorkbenchArea 顶部 (h-10, flex-shrink-0) ──

function ModuleToolbar({
  searchValue,
  onSearchChange,
  viewMode,
  onViewModeChange,
  sortBy,
  onSortByChange,
  onRefresh,
  isScanning,
}: {
  searchValue: string;
  onSearchChange: (v: string) => void;
  viewMode: 'grid' | 'list';
  onViewModeChange: (m: 'grid' | 'list') => void;
  sortBy: SortBy;
  onSortByChange: (s: SortBy) => void;
  onRefresh: () => void;
  isScanning: boolean;
}) {
  return (
    <div className="h-10 flex items-center gap-2 px-3 border-b border-border bg-card/50 flex-shrink-0">
      {/* 搜索框 */}
      <div className="relative flex-1 max-w-sm">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
        <input
          type="text"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="搜索资产..."
          className="w-full h-8 pl-8 pr-3 text-sm bg-muted/50 border border-border rounded-md
                     text-foreground placeholder:text-muted-foreground/50
                     focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary/50"
        />
      </div>

      {/* 排序 */}
      <select
        value={sortBy}
        onChange={(e) => onSortByChange(e.target.value as SortBy)}
        className="h-8 px-2 text-xs bg-muted/50 border border-border rounded-md text-muted-foreground
                   focus:outline-none focus:ring-1 focus:ring-primary/30"
      >
        <option value="date">最近添加</option>
        <option value="name">名称</option>
        <option value="size">大小</option>
        <option value="type">类型</option>
      </select>

      {/* 视图切换 */}
      <div className="flex items-center border border-border rounded-md overflow-hidden">
        <button
          onClick={() => onViewModeChange('grid')}
          className={cn(
            'p-1.5 transition-colors',
            viewMode === 'grid'
              ? 'bg-muted text-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
          title="网格视图"
        >
          <LayoutGrid className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => onViewModeChange('list')}
          className={cn(
            'p-1.5 transition-colors',
            viewMode === 'list'
              ? 'bg-muted text-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
          title="列表视图"
        >
          <List className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 刷新 / 停止扫描 */}
      <button
        onClick={onRefresh}
        className={cn(
          'p-1.5 rounded-md transition-colors',
          isScanning
            ? 'text-destructive hover:bg-destructive/10'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted',
        )}
        title={isScanning ? '停止扫描' : '刷新'}
      >
        <RefreshCw className={cn('w-3.5 h-3.5', isScanning && 'animate-spin')} />
      </button>
    </div>
  );
}

// ── LoadMoreTrigger: 触底加载 ──

function LoadMoreTrigger({
  onLoadMore,
  hasMore,
  isLoading,
}: {
  onLoadMore: () => void;
  hasMore: boolean;
  isLoading: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hasMore || isLoading) return;
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: '200px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, isLoading, onLoadMore]);

  if (!hasMore) return null;

  return (
    <div ref={ref} className="flex items-center justify-center py-6">
      <span className="text-xs text-muted-foreground">
        {isLoading ? '加载中...' : '滚动加载更多...'}
      </span>
    </div>
  );
}

// ── 主组件 ──

export default function AssetsModuleView() {
  const queryClient = useQueryClient();

  // 分页 + 触底加载
  const [page, setPage] = useState(1);
  const pageSize = 50;

  // 批量删除
  const [batchDeleting, setBatchDeleting] = useState(false);
  const [showBatchDialog, setShowBatchDialog] = useState(false);

  // Store
  const viewMode = useAssetStore((s) => s.viewMode);
  const setViewMode = useAssetStore((s) => s.setViewMode);
  const filters = useAssetStore((s) => s.filters);
  const setSearch = useAssetStore((s) => s.setSearch);
  const setSortBy = useAssetStore((s) => s.setSortBy);
  const selectionMode = useAssetStore((s) => s.selectionMode);
  const selectedIds = useAssetStore((s) => s.selectedIds);
  const exitSelectionMode = useAssetStore((s) => s.exitSelectionMode);
  const openLightbox = useAssetStore((s) => s.openLightbox);

  // 数据查询
  const query = useMemo(
    () => ({
      page,
      page_size: pageSize,
      search: filters.search || undefined,
      file_type: filters.fileTypes.length > 0 ? filters.fileTypes.join(',') : undefined,
      favorite_only: filters.favoriteOnly || undefined,
      sort_by: filters.sortBy,
      sort_order: filters.sortOrder,
    }),
    [filters, page],
  );

  const { data, isLoading, isError, refetch } = useAssets(query);

  const assets = data?.assets ?? [];
  const total = data?.total ?? 0;
  const hasMore = assets.length < total;

  // 触底加载
  const handleLoadMore = useCallback(() => {
    if (!hasMore) return;
    setPage((p) => p + 1);
  }, [hasMore]);

  // 搜索/筛选变更时重置页码
  useEffect(() => {
    setPage(1);
  }, [filters.search, filters.fileTypes, filters.favoriteOnly, filters.sortBy, filters.sortOrder]);

  // 卡片点击
  const handleCardClick = useCallback(
    (asset: AssetSummary) => {
      if (selectionMode) {
        useAssetStore.getState().toggleSelection(asset.id);
        return;
      }
      const allIds = assets.map((a) => a.id);
      openLightbox(asset.id, allIds);
    },
    [selectionMode, assets, openLightbox],
  );

  // 收藏切换
  const handleFavorite = useCallback(
    async (asset: AssetSummary) => {
      try {
        await apiClient.patch(`/assets/${asset.id}/favorite`, {
          is_favorite: !asset.is_favorite,
        });
        queryClient.invalidateQueries({ queryKey: ['assets'] });
      } catch {
        // 乐观更新回滚由 react-query 处理
      }
    },
    [queryClient],
  );

  // 批量删除确认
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

  // ── 渲染 ──
  const hasAssets = assets.length > 0;
  const hasNoData = !isLoading && !isError && !hasAssets;

  return (
    <div className="h-full flex flex-col">
      {/* ModuleToolbar — 嵌入 WorkbenchArea 顶部 */}
      <ModuleToolbar
        searchValue={filters.search}
        onSearchChange={setSearch}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        sortBy={filters.sortBy}
        onSortByChange={setSortBy}
        onRefresh={() => refetch()}
        isScanning={false}
      />

      {/* Gallery 区域 */}
      <div className="flex-1 overflow-auto p-4 min-h-0 relative">
        {/* 批量操作栏 */}
        {selectionMode && (
          <BatchToolbar
            selectedCount={selectedIds.size}
            onDelete={() => setShowBatchDialog(true)}
            onCancel={handleCancelSelection}
          />
        )}

        {/* 加载状态 */}
        {isLoading && page === 1 && <LoadingSkeleton />}

        {/* 错误状态 */}
        {isError && !isLoading && <ErrorState onRetry={() => refetch()} />}

        {/* 空状态 */}
        {hasNoData && (
          <EmptyState
            onAction={() => {
              // 聚焦到 Sidebar Explorer 的添加挂载点按钮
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

            {/* 触底加载 */}
            <LoadMoreTrigger
              onLoadMore={handleLoadMore}
              hasMore={hasMore}
              isLoading={isLoading}
            />

            {/* 已加载计数 */}
            <div className="flex items-center justify-center py-2">
              <span className="text-xs text-muted-foreground">
                已加载 {assets.length} / {total} 项
              </span>
            </div>
          </>
        )}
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
