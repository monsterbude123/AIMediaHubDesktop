// src/modules/assets/AssetsModuleView.tsx
// 资产管理模块主视图 — 嵌入 WorkbenchArea 的 Tab 内容
// v3: 移除模块自带 Sidebar/TopBar，使用框架提供的 Sidebar + ModuleToolbar 嵌入 WorkbenchArea
//
// 对齐原型: docs/specs/changes/02-asset-management/prototypes/assets-module-view.md
// 对齐契约: docs/specs/changes/02-asset-management/contracts/domain-models.md §9.1
//
// 25-asset-deduplication 增量 (T13): 接入 duplicatesOnly API 过滤
//   - query 构造: duplicatesOnly=true → 加 duplicates_only=1
//   - duplicatesOnly=true 时渲染「重复模式」顶部条 + 批量去重按钮
//   - 3 个 Dialog 走 React.lazy 懒加载 (T14/T15/T16)

import { lazy, Suspense, useCallback, useMemo, useState, useEffect, useRef } from 'react';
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
  Copy,
  Loader2,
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

// 25-asset-deduplication T14/T15/T16: 三个 Dialog 走 React.lazy 懒加载
const DedupePreviewDialog = lazy(() =>
  import('@/modules/assets/components/DedupePreviewDialog').then((m) => ({
    default: m.DedupePreviewDialog,
  })),
);
const DedupeConfirmDialog = lazy(() =>
  import('@/modules/assets/components/DedupeConfirmDialog').then((m) => ({
    default: m.DedupeConfirmDialog,
  })),
);
const DedupeResultDialog = lazy(() =>
  import('@/modules/assets/components/DedupeResultDialog').then((m) => ({
    default: m.DedupeResultDialog,
  })),
);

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
    <div className="h-10 flex items-center gap-2 px-3 border-b border-border bg-card flex-shrink-0">
      {/* 搜索框 */}
      <div className="relative w-64">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
        <input
          type="text"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="搜索资产..."
          className="w-full h-7 pl-8 pr-3 text-sm bg-input border border-border rounded-md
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
      <button
        type="button"
        onClick={() => {
          const next: SortBy =
            sortBy === 'name' ? 'date' : sortBy === 'date' ? 'size' : sortBy === 'size' ? 'type' : 'name';
          onSortByChange(next);
        }}
        className="flex items-center gap-1 h-7 px-2 rounded-md text-xs border border-border text-muted-foreground hover:text-foreground transition-colors"
        data-testid="toolbar-sort"
        title={`当前排序: ${sortBy === 'name' ? '名称' : sortBy === 'date' ? '最近添加' : sortBy === 'size' ? '大小' : '类型'}`}
      >
        {sortBy === 'name' ? '名称' : sortBy === 'date' ? '最近添加' : sortBy === 'size' ? '大小' : '类型'}
        <svg
          className="w-3 h-3"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m18 15-6-6-6 6" />
        </svg>
      </button>

      {/* 视图切换 */}
      <div className="flex items-center border border-border rounded-md overflow-hidden">
        <button
          onClick={() => onViewModeChange('grid')}
          className={cn(
            'p-1.5 transition-colors',
            viewMode === 'grid'
              ? 'bg-primary-muted text-primary'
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
              ? 'bg-primary-muted text-primary'
              : 'text-muted-foreground hover:text-foreground',
          )}
          title="列表视图"
          aria-label="列表视图"
        >
          <List className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* M6 增量 (T6.3): ScanButton / StopScanButton (动态) */}
      <button
        type="button"
        onClick={onRefresh}
        className={cn(
          'h-7 px-3 rounded-md text-xs font-medium transition-colors flex items-center gap-1',
          isScanning
            ? 'bg-destructive/10 text-destructive hover:bg-destructive/20'
            : 'bg-primary text-primary-foreground hover:bg-primary/90',
        )}
        title={isScanning ? '停止扫描' : '扫描'}
        data-testid="toolbar-scan-button"
        aria-label={isScanning ? '停止扫描' : '扫描'}
      >
        {isScanning ? (
          <>
            <StopCircle className="w-3 h-3" />
            <span>停止</span>
          </>
        ) : (
          <>
            <Play className="w-3 h-3" />
            <span>扫描</span>
          </>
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

  // 25-asset-deduplication (T13): 3 个 Dialog 状态机
  //   preview → confirm → result
  //   任意时刻仅 1 个 dialog open
  const [showPreviewDialog, setShowPreviewDialog] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [showResultDialog, setShowResultDialog] = useState(false);
  // 25 (T14→T15): 跨 dialog 传递 strategy + preview 数据
  const [dedupeStrategy, setDedupeStrategy] = useState<import('@/shared/types/asset').DedupeStrategy>('keep_newest');
  const [dedupePreviewData, setDedupePreviewData] = useState<import('@/shared/types/asset').DedupeResponse | null>(null);
  // 25 (T16): result dialog 状态
  const [dedupeResult, setDedupeResult] = useState<import('@/shared/types/asset').DedupeResponse | null>(null);
  const [dedupeError, setDedupeError] = useState<{ code: number; message: string } | null>(null);
  // 25 (T13): 正在执行去重（confirm dialog 显示中）→ 灰雾遮罩
  const [dedupeRunning, setDedupeRunning] = useState(false);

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

  // 25-asset-deduplication (T13): 构造 query — 包含 duplicates_only
  // 文档契约: api-contracts.md §2 GET /assets?duplicates_only=1
  const fileTypeCsv = filters.fileTypes.length > 0 ? filters.fileTypes.join(',') : undefined;
  const query = useMemo(
    () => ({
      page,
      page_size: pageSize,
      search: filters.search || undefined,
      file_type: fileTypeCsv,
      favorite_only: filters.favoriteOnly || undefined,
      sort_by: filters.sortBy,
      sort_order: filters.sortOrder,
      // 25: 启用重复过滤时传 duplicates_only=1（后端契约对齐）
      ...(filters.duplicatesOnly && { duplicates_only: '1' as const }),
    }),
    [filters, page, fileTypeCsv],
  );

  const { data, isLoading, isError, refetch } = useAssets(query);

  const assets = data?.assets ?? [];
  const total = data?.total ?? 0;
  const hasMore = assets.length < total;

  // 25-asset-deduplication (T13): 单独拉一次重复组用于 banner 顶部统计 + 跨盘数据
  // 不阻塞主列表 — 即使失败也不影响显示
  const duplicatesQueryEnabled = filters.duplicatesOnly;
  const [duplicatesMeta, setDuplicatesMeta] = useState<{
    totalGroups: number;
    totalDuplicates: number;
    totalSize: number;
  } | null>(null);
  useEffect(() => {
    if (!duplicatesQueryEnabled) {
      setDuplicatesMeta(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { getDuplicateGroups } = await import('@/shared/api/asset/dedupe');
        const resp = await getDuplicateGroups(fileTypeCsv, 1, 1);
        if (!cancelled) {
          setDuplicatesMeta({
            totalGroups: resp.total_groups,
            totalDuplicates: resp.total_duplicates,
            totalSize: resp.groups.reduce(
              (sum, g) => sum + (g.total_size - Math.min(...g.items.map((i) => i.file_size))),
              0,
            ),
          });
        }
      } catch {
        // 静默失败 — banner 不显示统计即可
        if (!cancelled) setDuplicatesMeta(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [duplicatesQueryEnabled, fileTypeCsv]);

  // 触底加载
  const handleLoadMore = useCallback(() => {
    if (!hasMore) return;
    setPage((p) => p + 1);
  }, [hasMore]);

  // 搜索/筛选变更时重置页码
  useEffect(() => {
    setPage(1);
  }, [filters.search, filters.fileTypes, filters.favoriteOnly, filters.sortBy, filters.sortOrder, filters.duplicatesOnly]);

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

  // 25-asset-deduplication (T13): Dialog 流转
  // preview → confirm:  保存 strategy + preview 数据
  const handlePreviewNext = useCallback(
    (strategy: import('@/shared/types/asset').DedupeStrategy, previewData: import('@/shared/types/asset').DedupeResponse) => {
      setDedupeStrategy(strategy);
      setDedupePreviewData(previewData);
      setShowPreviewDialog(false);
      // keep_all: 直接关闭，跳过 confirm
      if (strategy === 'keep_all') {
        return;
      }
      setShowConfirmDialog(true);
    },
    [],
  );

  // confirm → result: 接收执行结果
  const handleExecuted = useCallback(
    (response: import('@/shared/types/asset').DedupeResponse) => {
      setDedupeRunning(false);
      setDedupeResult(response);
      setDedupeError(null);
      setShowConfirmDialog(false);
      setShowResultDialog(true);
      // 刷新资产列表
      queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
    [queryClient],
  );

  // result → 重试：重新打开 preview
  const handleResultRetry = useCallback(() => {
    setShowResultDialog(false);
    setDedupeError(null);
    setShowPreviewDialog(true);
  }, []);

  // 「查看列表」：关闭 result，刷新并滚动到顶部
  const handleViewList = useCallback(() => {
    setShowResultDialog(false);
    queryClient.invalidateQueries({ queryKey: ['assets'] });
    // 滚动到顶部
    const gallery = document.querySelector('[data-testid="assets-gallery"]');
    if (gallery) gallery.scrollTo({ top: 0, behavior: 'smooth' });
  }, [queryClient]);

  // confirm → 返回: 回到 preview
  const handleConfirmBack = useCallback(() => {
    setShowConfirmDialog(false);
    setShowPreviewDialog(true);
  }, []);

  // 启动批量去重流程
  const handleOpenDedupe = useCallback(() => {
    setShowPreviewDialog(true);
  }, []);

  // ── 渲染 ──
  const hasAssets = assets.length > 0;
  const hasNoData = !isLoading && !isError && !hasAssets;
  // 25: 「勾选重复但无结果」空态
  const isEmptyDuplicates = filters.duplicatesOnly && hasNoData;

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
      <div
        className="flex-1 overflow-auto p-3 min-h-0 relative"
        data-testid="assets-gallery"
      >
        {/* 25-asset-deduplication (T13): 「重复模式」顶部条 + 「批量去重」按钮 */}
        {filters.duplicatesOnly && (
          <div
            className="mb-3 flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-yellow-500/10 border border-yellow-500/30"
            data-testid="duplicates-banner"
          >
            <div className="flex items-center gap-2 text-sm">
              <Copy className="w-4 h-4 text-yellow-500" />
              <span>
                显示重复模式
                {duplicatesMeta && (
                  <>
                    {' · '}
                    <strong>{duplicatesMeta.totalGroups}</strong> 个分组
                    {' · '}
                    共 <strong>{duplicatesMeta.totalDuplicates}</strong> 项
                  </>
                )}
              </span>
            </div>
            <button
              onClick={handleOpenDedupe}
              disabled={
                (duplicatesMeta !== null && duplicatesMeta.totalGroups === 0) ||
                dedupeRunning
              }
              className={cn(
                'px-3 py-1 text-xs rounded-md transition-colors',
                'bg-primary text-primary-foreground hover:bg-primary/90',
                'disabled:opacity-50 disabled:cursor-not-allowed',
              )}
              title={
                duplicatesMeta && duplicatesMeta.totalGroups === 0
                  ? '无重复可去重'
                  : '打开批量去重对话框'
              }
              data-testid="open-dedupe-button"
            >
              {dedupeRunning ? (
                <>
                  <Loader2 className="w-3 h-3 inline animate-spin mr-1" />
                  正在执行…
                </>
              ) : (
                '批量去重 →'
              )}
            </button>
          </div>
        )}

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

        {/* 25: 「重复模式」空态（区别于一般空态） */}
        {isEmptyDuplicates && (
          <div
            className="flex flex-col items-center justify-center p-12 text-center"
            data-testid="empty-duplicates-state"
          >
            <div className="p-3 rounded-full bg-green-500/10 mb-3">
              <Copy className="w-8 h-8 text-green-500" />
            </div>
            <h3 className="text-base font-medium text-foreground">没有重复资产</h3>
            <p className="text-xs text-muted-foreground mt-1">所有 file_hash 唯一</p>
          </div>
        )}

        {/* 一般空态（非重复模式） */}
        {hasNoData && !filters.duplicatesOnly && (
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
                {filters.duplicatesOnly && duplicatesMeta && (
                  <>
                    {' · 重复 '}
                    <strong>{duplicatesMeta.totalGroups}</strong>
                    {' 组'}
                    {' · 可释放 '}
                    <strong>
                      {(() => {
                        const bytes = duplicatesMeta.totalSize;
                        if (bytes === 0) return '0 B';
                        const units = ['B', 'KB', 'MB', 'GB'];
                        const i = Math.floor(Math.log(bytes) / Math.log(1024));
                        return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
                      })()}
                    </strong>
                  </>
                )}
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

      {/* 25-asset-deduplication T14/T15/T16: 三个 Dialog (React.lazy) */}
      {showPreviewDialog && (
        <Suspense fallback={null}>
          <DedupePreviewDialog
            open={showPreviewDialog}
            onOpenChange={setShowPreviewDialog}
            fileType={fileTypeCsv}
            onNext={handlePreviewNext}
          />
        </Suspense>
      )}

      {showConfirmDialog && dedupePreviewData && (
        <Suspense fallback={null}>
          <DedupeConfirmDialog
            open={showConfirmDialog}
            onOpenChange={(o) => {
              setShowConfirmDialog(o);
              if (!o) setDedupeRunning(false);
            }}
            strategy={dedupeStrategy}
            deletedIds={dedupePreviewData.deleted_ids}
            fileType={fileTypeCsv}
            onExecuted={handleExecuted}
            onBack={handleConfirmBack}
          />
        </Suspense>
      )}

      {showResultDialog && (
        <Suspense fallback={null}>
          <DedupeResultDialog
            open={showResultDialog}
            onOpenChange={setShowResultDialog}
            response={dedupeResult}
            error={dedupeError}
            onRetry={handleResultRetry}
            onViewList={handleViewList}
          />
        </Suspense>
      )}

      {/* Lightbox */}
      <AssetLightbox />
    </div>
  );
}
