// src/components/assets/AssetGrid.tsx
// CSS Grid 响应式布局 (v4.1 增量 D4/D7): 5/4/3/2/1 列 + useResponsive hook 集成

import { cn } from '@/lib/utils';
import type { AssetSummary } from '@/shared/types/asset';
import { AssetCard } from './AssetCard';
import { useAssetStore } from '@/shared/stores/assetStore';
import { useResponsive } from '@/shared/hooks/useResponsive';
import { useLayoutStore } from '@/shared/stores/layoutStore';

interface AssetGridProps {
  assets: AssetSummary[];
  onCardClick: (asset: AssetSummary) => void;
  onFavorite: (asset: AssetSummary) => void;
}

// 断点列数契约 (D4): xs(<640) 2 / sm(640-1023) 3 / md(1024-1279) 4 / xl(>=1280) 5
// v4.1 D4 §后果 段（design.md §3 D4 §后果）权威：1024-1279 4 列（不拥挤）/ 1280+ 5 列（紧凑）
// M5 增量 (T-FIX-D4): 移除 lg:grid-cols-5 — Tailwind lg 默认是 1024px+，会污染 1024-1279 区间
//  → 改用 md:grid-cols-4 覆盖 1024-1279 区间（4 列）
//  → xl:grid-cols-5 覆盖 1280+ 区间（5 列）
function getResponsiveColumnClass(breakpoint: 'mobile' | 'tablet' | 'desktop' | null | undefined): string {
  if (breakpoint === 'mobile') return 'grid-cols-2';
  if (breakpoint === 'tablet') return 'grid-cols-3';
  // desktop: md (1024-1279) = 4 列 / xl (1280+) = 5 列
  return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5';
}

export function AssetGrid({ assets, onCardClick, onFavorite }: AssetGridProps) {
  // v4.1 增量 (T4.2): 激活 useResponsive 监听 + 消费 useLayoutStore 断点
  useResponsive();
  const isMobile = useLayoutStore((s) => s.isMobile);
  const isTablet = useLayoutStore((s) => s.isTablet);
  const breakpoint: 'mobile' | 'tablet' | 'desktop' = isMobile
    ? 'mobile'
    : isTablet
    ? 'tablet'
    : 'desktop';

  const selectionMode = useAssetStore((s) => s.selectionMode);
  const selectedIds = useAssetStore((s) => s.selectedIds);
  const toggleSelection = useAssetStore((s) => s.toggleSelection);

  return (
    <div
      data-testid="asset-grid"
      data-breakpoint={breakpoint}
      className={cn(
        'grid gap-4',
        getResponsiveColumnClass(breakpoint),
      )}
    >
      {assets.map((asset) => (
        <AssetCard
          key={asset.id}
          asset={asset}
          viewMode="grid"
          isSelected={selectedIds.has(asset.id)}
          showCheckbox={selectionMode}
          onSelect={() => toggleSelection(asset.id)}
          onFavorite={() => onFavorite(asset)}
          onClick={() => onCardClick(asset)}
        />
      ))}
    </div>
  );
}
