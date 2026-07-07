// src/components/assets/AssetCard.tsx
// 资产卡片 — 网格/列表双模式

import { useCallback } from 'react';
import { Image, Video, Music, Box, FileText, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import type { AssetSummary, AssetFileType } from '@/shared/types/asset';
import type { ViewMode } from '@/shared/stores/assetStore';

// ── 类型图标映射 ──

const TYPE_ICON_MAP: Record<AssetFileType, typeof Image> = {
  image: Image,
  video: Video,
  audio: Music,
  '3d_model': Box,
  text: FileText,
};

const TYPE_LABEL_MAP: Record<AssetFileType, string> = {
  image: 'image',
  video: 'video',
  audio: 'audio',
  '3d_model': '3d_model',
  text: 'text',
};

// ── 文件大小格式化 ──

function formatFileSize(bytes?: number): string {
  if (bytes === undefined || bytes === null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

// ── Props ──

interface AssetCardProps {
  asset: AssetSummary;
  viewMode: ViewMode;
  isSelected?: boolean;
  showCheckbox?: boolean;
  onSelect?: () => void;
  onFavorite?: () => void;
  onClick?: () => void;
}

export function AssetCard({
  asset,
  viewMode,
  isSelected = false,
  showCheckbox = false,
  onSelect,
  onFavorite,
  onClick,
}: AssetCardProps) {
  const TypeIcon = TYPE_ICON_MAP[asset.file_type];

  const handleFavoriteClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onFavorite?.();
    },
    [onFavorite],
  );

  const handleClick = useCallback(() => {
    if (showCheckbox) {
      onSelect?.();
    } else {
      onClick?.();
    }
  }, [showCheckbox, onSelect, onClick]);

  // ── 列表视图 ──
  if (viewMode === 'list') {
    return (
      <tr
        className={cn(
          'border-b border-border hover:bg-muted/50 cursor-pointer transition-colors',
          isSelected && 'bg-primary/10 border-primary/30',
        )}
        onClick={handleClick}
      >
        {/* 复选框列 */}
        {showCheckbox && (
          <td className="p-2 w-10">
            <Checkbox
              checked={isSelected}
              onCheckedChange={() => onSelect?.()}
              onClick={(e) => e.stopPropagation()}
            />
          </td>
        )}

        {/* 缩略图 */}
        <td className="p-2 w-12">
          {asset.thumbnail_path ? (
            <img
              src={`/api/v1/assets/${asset.id}/thumbnail`}
              alt={asset.file_name}
              className="w-10 h-10 rounded object-cover bg-muted"
            />
          ) : (
            <div className="w-10 h-10 rounded bg-muted flex items-center justify-center">
              <TypeIcon className="w-5 h-5 text-muted-foreground" />
            </div>
          )}
        </td>

        {/* 文件名 */}
        <td className="p-2">
          <span className="text-sm text-foreground/80 truncate max-w-[300px] block">
            {asset.file_name}
          </span>
        </td>

        {/* 类型 */}
        <td className="p-2">
          <span className="text-xs text-muted-foreground">{TYPE_LABEL_MAP[asset.file_type]}</span>
        </td>

        {/* 大小 */}
        <td className="p-2">
          <span className="text-xs text-muted-foreground">{formatFileSize(asset.file_size)}</span>
        </td>

        {/* 修改日期 */}
        <td className="p-2">
          <span className="text-xs text-muted-foreground">—</span>
        </td>

        {/* 收藏 */}
        <td className="p-2">
          <button
            onClick={handleFavoriteClick}
            className="p-1 rounded hover:bg-muted"
          >
            <Star
              className={cn(
                'w-4 h-4',
                asset.is_favorite
                  ? 'text-yellow-500 fill-yellow-500'
                  : 'text-muted-foreground hover:text-yellow-500',
              )}
            />
          </button>
        </td>
      </tr>
    );
  }

  // ── 网格视图 ──
  return (
    <div
      className={cn(
        'bg-card border border-border rounded-lg overflow-hidden cursor-pointer transition-all',
        'hover:border-primary/50',
        isSelected && 'ring-2 ring-primary border-primary',
      )}
      onClick={handleClick}
    >
      {/* 缩略图区域 */}
      <div className="relative w-full h-40 bg-muted flex items-center justify-center overflow-hidden">
        {asset.thumbnail_path ? (
          <img
            src={`/api/v1/assets/${asset.id}/thumbnail`}
            alt={asset.file_name}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : (
          <TypeIcon className="w-12 h-12 text-muted-foreground" />
        )}

        {/* 视频播放图标覆盖 */}
        {asset.file_type === 'video' && asset.thumbnail_path && (
          <div className="absolute bottom-2 right-2 bg-black/60 rounded-full p-1">
            <Video className="w-4 h-4 text-white" />
          </div>
        )}

        {/* 多选复选框 */}
        {showCheckbox && (
          <div className="absolute top-2 left-2">
            <Checkbox
              checked={isSelected}
              onCheckedChange={() => onSelect?.()}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}
      </div>

      {/* 信息区域 */}
      <div className="p-3 flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-foreground/80 truncate">{asset.file_name}</p>
          <p className="text-xs text-muted-foreground">{TYPE_LABEL_MAP[asset.file_type]}</p>
        </div>
        <button
          onClick={handleFavoriteClick}
          className="p-1 rounded hover:bg-muted flex-shrink-0"
        >
          <Star
            className={cn(
              'w-4 h-4',
              asset.is_favorite
                ? 'text-yellow-500 fill-yellow-500'
                : 'text-muted-foreground hover:text-yellow-500',
            )}
          />
        </button>
      </div>
    </div>
  );
}
