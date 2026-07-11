// src/components/assets/AssetToolbar.tsx
// 工具栏 — 视图切换 + 搜索/筛选/排序插槽

import type { ReactNode } from 'react';
import { LayoutGrid, List } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ViewMode } from '@/shared/stores/assetStore';

interface AssetToolbarProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  searchSlot?: ReactNode;
  filterSlot?: ReactNode;
  sortSlot?: ReactNode;
  className?: string;
}

export function AssetToolbar({
  viewMode,
  onViewModeChange,
  searchSlot,
  filterSlot,
  sortSlot,
  className,
}: AssetToolbarProps) {
  return (
    <div className={cn('flex items-center gap-3 flex-wrap', className)}>
      {/* 搜索 */}
      {searchSlot}

      {/* 视图切换 */}
      <div className="flex items-center border border-border rounded overflow-hidden">
        <button
          onClick={() => onViewModeChange('grid')}
          className={cn(
            'p-1.5 transition-colors',
            viewMode === 'grid'
              ? 'bg-muted text-foreground/80'
              : 'text-muted-foreground hover:text-foreground/70',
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
              ? 'bg-muted text-foreground/80'
              : 'text-muted-foreground hover:text-foreground/70',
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
    </div>
  );
}
