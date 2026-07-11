// src/components/assets/AssetGrid.tsx
// CSS Grid 响应式布局 (2-6 列)

import type { AssetSummary } from '@/shared/types/asset';
import { AssetCard } from './AssetCard';
import { useAssetStore } from '@/shared/stores/assetStore';

interface AssetGridProps {
  assets: AssetSummary[];
  onCardClick: (asset: AssetSummary) => void;
  onFavorite: (asset: AssetSummary) => void;
}

export function AssetGrid({ assets, onCardClick, onFavorite }: AssetGridProps) {
  const selectionMode = useAssetStore((s) => s.selectionMode);
  const selectedIds = useAssetStore((s) => s.selectedIds);
  const toggleSelection = useAssetStore((s) => s.toggleSelection);

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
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
