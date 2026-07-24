// src/components/assets/AssetToolbar.tsx
// 工具栏 — 视图切换 + 搜索/筛选/排序插槽 + FilterPills + 右侧操作按钮
// 26-ui-redesign: 新增 FilterPills (6 项) + 添加资产/批量导入按钮

import { useState, type ReactNode } from 'react';
import { LayoutGrid, List, Plus, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ViewMode } from '@/shared/stores/assetStore';

/** FilterPills 选项定义 */
const FILTER_PILLS = [
  { id: 'all', label: '全部' },
  { id: 'image', label: '图片' },
  { id: 'video', label: '视频' },
  { id: 'audio', label: '音频' },
  { id: 'tagged', label: '已标签' },
  { id: 'untagged', label: '未标签' },
] as const;

export type FilterPillId = (typeof FILTER_PILLS)[number]['id'];

interface AssetToolbarProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  searchSlot?: ReactNode;
  filterSlot?: ReactNode;
  sortSlot?: ReactNode;
  /** FilterPills 选中变化回调 */
  onFilterPillChange?: (pillId: FilterPillId) => void;
  /** 添加资产按钮回调 */
  onAddAsset?: () => void;
  /** 批量导入按钮回调 */
  onBatchImport?: () => void;
  className?: string;
}

export function AssetToolbar({
  viewMode,
  onViewModeChange,
  searchSlot,
  filterSlot,
  sortSlot,
  onFilterPillChange,
  onAddAsset,
  onBatchImport,
  className,
}: AssetToolbarProps) {
  const [activePill, setActivePill] = useState<FilterPillId>('all');

  const handlePillClick = (pillId: FilterPillId) => {
    setActivePill(pillId);
    onFilterPillChange?.(pillId);
  };

  return (
    <div className={cn('flex items-center gap-3 flex-wrap', className)}>
      {/* 搜索 */}
      {searchSlot}

      {/* 视图切换 — §6.8 对齐: selected = bg-primary-muted text-primary */}
      <div className="flex items-center border border-border rounded overflow-hidden">
        <button
          onClick={() => onViewModeChange('grid')}
          className={cn(
            'p-1.5 transition-colors',
            viewMode === 'grid'
              ? 'bg-primary-muted text-primary'
              : 'text-muted-foreground hover:text-foreground',
          )}
          title="网格视图"
        >
          <LayoutGrid className="w-4 h-4" />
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
        >
          <List className="w-4 h-4" />
        </button>
      </div>

      {/* 筛选 */}
      {filterSlot}

      {/* 排序 */}
      {sortSlot}

      {/* ── FilterPills (26-ui-redesign) ── */}
      <div className="flex items-center gap-1">
        {FILTER_PILLS.map((pill) => (
          <button
            key={pill.id}
            onClick={() => handlePillClick(pill.id)}
            className={cn(
              'px-2 py-0.5 rounded-full text-xs transition-colors',
              activePill === pill.id
                ? 'bg-primary-muted text-primary font-medium'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent',
            )}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* ── 弹性间隔 ── */}
      <div className="flex-1" />

      {/* ── 右侧操作按钮 (26-ui-redesign) ── */}
      <button
        onClick={onAddAsset}
        className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border border-border text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
        添加资产
      </button>
      <button
        onClick={onBatchImport}
        className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border border-border text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
      >
        <Upload className="w-3.5 h-3.5" />
        批量导入
      </button>
    </div>
  );
}
