// src/components/assets/FilterBar.tsx
// 类型筛选 + 收藏开关

import type { AssetFileType } from '@/shared/types/asset';
import { cn } from '@/lib/utils';
import { Star } from 'lucide-react';

const FILE_TYPES: { type: AssetFileType; label: string }[] = [
  { type: 'image', label: 'image' },
  { type: 'video', label: 'video' },
  { type: 'audio', label: 'audio' },
  { type: '3d_model', label: '3d_model' },
  { type: 'text', label: 'text' },
];

interface FilterBarProps {
  fileTypes: AssetFileType[];
  favoriteOnly: boolean;
  onToggleFileType: (ft: AssetFileType) => void;
  onToggleFavoriteOnly: (v: boolean) => void;
  className?: string;
}

export function FilterBar({
  fileTypes,
  favoriteOnly,
  onToggleFileType,
  onToggleFavoriteOnly,
  className,
}: FilterBarProps) {
  return (
    <div className={cn('flex items-center gap-2 flex-wrap', className)}>
      {FILE_TYPES.map(({ type, label }) => (
        <label
          key={type}
          className={cn(
            'inline-flex items-center gap-1 px-2 py-1 rounded text-xs cursor-pointer transition-colors select-none',
            'border border-slate-700',
            fileTypes.includes(type)
              ? 'bg-green-500/10 border-green-500/50 text-green-400'
              : 'bg-slate-800 text-slate-500 hover:text-slate-300 hover:border-slate-600',
          )}
        >
          <input
            type="checkbox"
            checked={fileTypes.includes(type)}
            onChange={() => onToggleFileType(type)}
            className="sr-only"
          />
          {label}
        </label>
      ))}

      {/* 分隔 */}
      <div className="w-px h-5 bg-slate-700 mx-1" />

      {/* 仅收藏 */}
      <button
        onClick={() => onToggleFavoriteOnly(!favoriteOnly)}
        className={cn(
          'inline-flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors border',
          favoriteOnly
            ? 'bg-yellow-500/10 border-yellow-500/50 text-yellow-400'
            : 'bg-slate-800 border-slate-700 text-slate-500 hover:text-slate-300 hover:border-slate-600',
        )}
      >
        <Star className={cn('w-3 h-3', favoriteOnly && 'fill-yellow-400')} />
        仅收藏
      </button>
    </div>
  );
}
