// src/components/assets/AssetCard.tsx
// 资产卡片 — 网格/列表双模式
// v4.1 增量 (D3): 1:1 缩略图 + hover overlay (4 按钮) + AIGC 徽标

import { useCallback } from 'react';
import { Image, Video, Music, Box, FileText, Star, Info, Trash2, Copy } from 'lucide-react';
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

// ── 缩略图背景色按文件类型 ──
// PNG 绿 / JPG 蓝 / 视频紫 / 音频橙 / 其他灰
function thumbnailBgClass(fileType: AssetFileType, fileName?: string): string {
  switch (fileType) {
    case 'image': {
      const ext = fileName?.split('.').pop()?.toLowerCase();
      if (ext === 'png') return 'bg-state-success/15';
      if (ext === 'jpg' || ext === 'jpeg') return 'bg-state-info/15';
      return 'bg-state-info/10';
    }
    case 'video': return 'bg-purple-500/15';
    case 'audio': return 'bg-state-warning/10';
    default: return 'bg-muted';
  }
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

  // ── 网格视图 (三态: 默认 / 选中 / Hover)
  return (
    <div
      data-testid="asset-card"
      data-asset-id={asset.id}
      className={cn(
        'group bg-card border border-border rounded-md overflow-hidden cursor-pointer transition-all relative',
        'hover:border-border-strong hover:bg-elevated',
        isSelected && 'border-primary bg-elevated ring-1 ring-primary',
      )}
      onClick={handleClick}
    >
      {/* 缩略图区域 — aspect-square + 文件类型背景色 */}
      <div
        className={cn(
          'relative w-full aspect-square flex items-center justify-center overflow-hidden',
          asset.thumbnail_path ? '' : thumbnailBgClass(asset.file_type, asset.file_name),
        )}
      >
        {asset.thumbnail_path ? (
          <img
            src={`/api/v1/assets/${asset.id}/thumbnail`}
            alt={asset.file_name}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : (
          <TypeIcon className="w-8 h-8 text-muted-foreground" />
        )}

        {/* 视频播放图标覆盖 */}
        {asset.file_type === 'video' && asset.thumbnail_path && (
          <div className="absolute bottom-2 right-2 bg-black/60 rounded-full p-1">
            <Video className="w-4 h-4 text-white" />
          </div>
        )}

        {/* 多选复选框 */}
        {showCheckbox && (
          <div className="absolute top-2 left-2 z-10">
            <Checkbox
              checked={isSelected}
              onCheckedChange={() => onSelect?.()}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}

        {/* v4.1 增量 (T3.3): AIGC 徽标 — 仅 technical_meta.source_tool 存在时显示 */}
        {asset.technical_meta?.source_tool && (
          <div
            data-testid="aigc-badge"
            className="absolute top-2 right-2 z-10 px-1.5 py-0.5 text-[10px] bg-primary/20 text-primary rounded"
          >
            AIGC
          </div>
        )}

        {/* v4.1 增量 (T3.2): hover overlay (4 图标按钮) — 200ms 淡入 */}
        <div
          data-testid="hover-overlay"
          className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-2"
        >
          <button
            type="button"
            data-testid="overlay-favorite"
            aria-label="收藏"
            onClick={(e) => {
              e.stopPropagation();
              onFavorite?.();
            }}
            className="p-2 rounded-md bg-black/30 hover:bg-primary/60 text-white transition-colors"
            title="收藏"
          >
            <Star
              className={cn(
                'w-4 h-4',
                asset.is_favorite
                  ? 'fill-yellow-500 text-yellow-500'
                  : 'text-white hover:text-yellow-300',
              )}
            />
          </button>
          <button
            type="button"
            data-testid="overlay-info"
            aria-label="详情"
            onClick={(e) => {
              e.stopPropagation();
              onClick?.();
            }}
            className="p-2 rounded-md bg-black/30 hover:bg-primary/60 text-white transition-colors"
            title="详情"
          >
            <Info className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="overlay-copy"
            aria-label="复制路径"
            onClick={(e) => {
              e.stopPropagation();
              if (typeof navigator !== 'undefined' && navigator.clipboard) {
                navigator.clipboard.writeText(asset.file_path).catch(() => {});
              }
            }}
            className="p-2 rounded-md bg-black/30 hover:bg-primary/60 text-white transition-colors"
            title="复制路径"
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="overlay-delete"
            aria-label="删除"
            onClick={(e) => {
              e.stopPropagation();
              // 删除逻辑由 onClick 触发 (后续 M5/M6 接入批处理) — 此处先占位触发
              onClick?.();
            }}
            className="p-2 rounded-md bg-black/30 hover:bg-destructive/80 text-white transition-colors"
            title="删除"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 信息区域 */}
      <div className="px-2 py-1.5 flex items-center justify-between gap-1.5">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-foreground truncate">{asset.file_name}</p>
          <p className="text-[10px] text-muted-foreground">{formatFileSize(asset.file_size)}</p>
        </div>
        <button
          onClick={handleFavoriteClick}
          className="p-1 rounded hover:bg-muted flex-shrink-0"
        >
          <Star
            className={cn(
              'w-3.5 h-3.5',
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
