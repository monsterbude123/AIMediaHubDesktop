// src/components/assets/AssetList.tsx
// 表格列表视图

import type { AssetSummary } from '@/shared/types/asset';
import { AssetCard } from './AssetCard';
import { useAssetStore } from '@/shared/stores/assetStore';
import { Table, TableHeader, TableBody, TableHead, TableRow } from '@/components/ui/table';

interface AssetListProps {
  assets: AssetSummary[];
  onCardClick: (asset: AssetSummary) => void;
  onFavorite: (asset: AssetSummary) => void;
}

export function AssetList({ assets, onCardClick, onFavorite }: AssetListProps) {
  const selectionMode = useAssetStore((s) => s.selectionMode);
  const selectedIds = useAssetStore((s) => s.selectedIds);
  const toggleSelection = useAssetStore((s) => s.toggleSelection);

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {selectionMode && <TableHead className="w-10"></TableHead>}
            <TableHead className="w-12">缩略图</TableHead>
            <TableHead>文件名</TableHead>
            <TableHead>类型</TableHead>
            <TableHead>大小</TableHead>
            <TableHead>修改日期</TableHead>
            <TableHead>收藏</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {assets.map((asset) => (
            <AssetCard
              key={asset.id}
              asset={asset}
              viewMode="list"
              isSelected={selectedIds.has(asset.id)}
              showCheckbox={selectionMode}
              onSelect={() => toggleSelection(asset.id)}
              onFavorite={() => onFavorite(asset)}
              onClick={() => onCardClick(asset)}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
