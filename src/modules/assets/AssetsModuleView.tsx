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
  LayoutGrid,
  List,
  Filter,
  CheckSquare,
  Square,
  Play,
  StopCircle,
  Image as ImageIcon,
  Video as VideoIcon,
  Music as MusicIcon,
  Box as BoxIcon,
  FileText as FileTextIcon,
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
import { useUrlSearchParams } from '@/shared/hooks/useUrlSearchParams';
import { useScanProgress } from '@/shared/hooks/useScanProgress';
import { apiClient } from '@/shared/api-client';
import { cn } from '@/lib/utils';
import type { AssetSummary, SortBy, AssetFileType } from '@/shared/types/asset';

// ── 类型筛选选项配置（M6 增量 T6.1）──

const FILE_TYPE_OPTIONS: Array<{ value: AssetFileType; label: string; Icon: typeof ImageIcon }> = [
  { value: 'image', label: '图片', Icon: ImageIcon },
  { value: 'video', label: '视频', Icon: VideoIcon },
  { value: 'audio', label: '音频', Icon: MusicIcon },
  { value: '3d_model', label: '3D 模型', Icon: BoxIcon },
  { value: 'text', label: '文本', Icon: FileTextIcon },
];

// ── ModuleToolbar: 嵌入 WorkbenchArea 顶部 (h-10, flex-shrink-0) ──

// M6 增量: ModuleToolbar 拆为可独立测试组件
// export 供 __tests__/ModuleToolbar.test.tsx 使用
export function ModuleToolbar({
  searchValue,
  onSearchChange,
  viewMode,
  onViewModeChange,
  sortBy,
  onSortByChange,
  onRefresh,
  isScanning,
  // M6 增量 (T6.1): TypeDropdown props
  selectedFileTypes,
  onToggleFileType,
  // M6 增量 (T6.2): SelectionModeButton props
  selectionMode,
  onEnterSelectionMode,
  onExitSelectionMode,
}: {
  searchValue: string;
  onSearchChange: (v: string) => void;
  viewMode: 'grid' | 'list';
  onViewModeChange: (m: 'grid' | 'list') => void;
  sortBy: SortBy;
  onSortByChange: (s: SortBy) => void;
  onRefresh: () => void;
  isScanning: boolean;
  selectedFileTypes: AssetFileType[];
  onToggleFileType: (ft: AssetFileType) => void;
  selectionMode: boolean;
  onEnterSelectionMode: () => void;
  onExitSelectionMode: () => void;
}) {
  const [typeFilterOpen, setTypeFilterOpen] = useState(false);
  const typeFilterRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭 TypeDropdown
  useEffect(() => {
    if (!typeFilterOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (typeFilterRef.current && !typeFilterRef.current.contains(e.target as Node)) {
        setTypeFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [typeFilterOpen]);

  const selectedFileTypeSet = new Set(selectedFileTypes);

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

      {/* M6 增量 (T6.1): TypeDropdown — 类型多选下拉（32x32 紧凑） */}
      <div className="relative" ref={typeFilterRef}>
        <button
          type="button"
          onClick={() => setTypeFilterOpen(!typeFilterOpen)}
          className={cn(
            'p-1.5 rounded-md transition-colors',
            selectedFileTypes.length > 0
              ? 'text-primary bg-primary/10'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted',
          )}
          title="类型筛选"
          data-testid="toolbar-type-dropdown"
          aria-label="类型筛选"
        >
          <Filter className="w-3.5 h-3.5" />
        </button>
        {typeFilterOpen && (
          <div
            data-testid="type-dropdown-menu"
            className="absolute right-0 top-9 z-30 w-40 bg-card border border-border rounded-md shadow-lg py-1"
          >
            {FILE_TYPE_OPTIONS.map(({ value, label, Icon }) => {
              const checked = selectedFileTypeSet.has(value);
              return (
                <label
                  key={value}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent cursor-pointer"
                  data-testid={`type-option-${value}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleFileType(value)}
                    className="accent-primary"
                    data-testid={`type-checkbox-${value}`}
                  />
                  <Icon className="w-3 h-3 text-muted-foreground" />
                  <span>{label}</span>
                </label>
              );
            })}
            {selectedFileTypes.length > 0 && (
              <>
                <div className="border-t border-border my-1" />
                <button
                  type="button"
                  onClick={() => {
                    for (const t of [...selectedFileTypes]) onToggleFileType(t);
                    setTypeFilterOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent text-left"
                  data-testid="type-dropdown-clear"
                >
                  清除选择
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* 排序 */}
      <select
        value={sortBy}
        onChange={(e) => onSortByChange(e.target.value as SortBy)}
        className="h-8 px-2 text-xs bg-muted/50 border border-border rounded-md text-muted-foreground
                   focus:outline-none focus:ring-1 focus:ring-primary/30"
        data-testid="toolbar-sort"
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
          aria-label="网格视图"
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
          aria-label="列表视图"
        >
          <List className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* M6 增量 (T6.3): ScanButton / StopScanButton (动态) — 32x32 紧凑 */}
      <button
        type="button"
        onClick={onRefresh}
        className={cn(
          'p-1.5 rounded-md transition-colors',
          isScanning
            ? 'text-destructive hover:bg-destructive/10'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted',
        )}
        title={isScanning ? '停止扫描' : '扫描'}
        data-testid="toolbar-scan-button"
        aria-label={isScanning ? '停止扫描' : '扫描'}
      >
        {isScanning ? (
          <StopCircle className="w-3.5 h-3.5" />
        ) : (
          <Play className="w-3.5 h-3.5" />
        )}
      </button>

      {/* M6 增量 (T6.2): SelectionModeButton — 进入/退出批量选择 */}
      <button
        type="button"
        onClick={selectionMode ? onExitSelectionMode : onEnterSelectionMode}
        className={cn(
          'p-1.5 rounded-md transition-colors',
          selectionMode
            ? 'text-primary bg-primary/10'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted',
        )}
        title={selectionMode ? '退出多选' : '进入多选'}
        data-testid="toolbar-selection-mode"
        aria-label={selectionMode ? '退出多选' : '进入多选'}
      >
        {selectionMode ? (
          <CheckSquare className="w-3.5 h-3.5" />
        ) : (
          <Square className="w-3.5 h-3.5" />
        )}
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

  // M5 增量 (T5.2): 启动 URL ↔ Store 双向同步（8 param）
  useUrlSearchParams();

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
  const toggleFileType = useAssetStore((s) => s.toggleFileType);
  const selectionMode = useAssetStore((s) => s.selectionMode);
  const selectedIds = useAssetStore((s) => s.selectedIds);
  const enterSelectionMode = useAssetStore((s) => s.enterSelectionMode);
  const exitSelectionMode = useAssetStore((s) => s.exitSelectionMode);
  const openLightbox = useAssetStore((s) => s.openLightbox);

  // M6 增量 (T6.3): 接入 useScanProgress hook — 监听全局扫描状态
  const scanState = useScanProgress();
  const isScanning = scanState.phase === 'scanning';

  const handleScanToggle = useCallback(() => {
    if (isScanning) {
      // 停止扫描 — 当前是 mock（无具体 mountId），通过事件总线通知
      window.dispatchEvent(new CustomEvent('scan:cancel'));
    } else {
      // 启动扫描 — 触发 mock 进度事件
      window.dispatchEvent(new CustomEvent('scan:start'));
    }
  }, [isScanning]);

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
        onRefresh={handleScanToggle}
        isScanning={isScanning}
        // M6 增量 (T6.1): TypeDropdown 集成
        selectedFileTypes={filters.fileTypes}
        onToggleFileType={toggleFileType}
        // M6 增量 (T6.2): SelectionModeButton 集成
        selectionMode={selectionMode}
        onEnterSelectionMode={enterSelectionMode}
        onExitSelectionMode={exitSelectionMode}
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
