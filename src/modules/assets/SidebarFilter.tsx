// src/modules/assets/SidebarFilter.tsx
// Sidebar "筛选" Tab — 类型筛选 checkbox + 标签占位
// 对齐原型: docs/specs/changes/02-asset-management/prototypes/sidebar-filter.md
// 对齐契约: validation.md §4.3 前端类型筛选图标映射

import { useCallback } from 'react';
import { Image, Video, Music, FileText, Box } from 'lucide-react';
import { useAssetStore } from '@/shared/stores/assetStore';
import { cn } from '@/lib/utils';
import type { AssetFileType } from '@/shared/types/asset';

// ── 类型筛选配置 ──

interface TypeFilterItem {
  type: AssetFileType;
  label: string;
  icon: typeof Image;
  count: number; // TODO: 从 API stats 端点获取
}

const TYPE_FILTERS: TypeFilterItem[] = [
  { type: 'image', label: '图片', icon: Image, count: 0 },
  { type: 'video', label: '视频', icon: Video, count: 0 },
  { type: 'audio', label: '音频', icon: Music, count: 0 },
  { type: 'text', label: '文档', icon: FileText, count: 0 },
  { type: '3d_model', label: '3D 模型', icon: Box, count: 0 },
];

// ── 主组件 ──

export default function SidebarFilter() {
  const fileTypes = useAssetStore((s) => s.filters.fileTypes);
  const toggleFileType = useAssetStore((s) => s.toggleFileType);
  const resetFilters = useAssetStore((s) => s.resetFilters);

  const isTypeSelected = useCallback(
    (type: AssetFileType) => fileTypes.includes(type),
    [fileTypes],
  );

  const hasActiveFilters = fileTypes.length > 0;

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* 类型筛选 */}
        <div>
          <h4 className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2">
            类型
          </h4>
          <div className="space-y-0.5">
            {TYPE_FILTERS.map((item) => {
              const Icon = item.icon;
              const active = isTypeSelected(item.type);
              return (
                <label
                  key={item.type}
                  className={cn(
                    'flex items-center gap-2 py-1.5 px-2 rounded cursor-pointer transition-colors',
                    'hover:bg-accent',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleFileType(item.type)}
                    className="accent-primary w-3.5 h-3.5 rounded"
                  />
                  <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="text-sm text-foreground flex-1">{item.label}</span>
                  {/* 计数：Phase 2 从 API stats 获取 */}
                  <span className="text-xs text-muted-foreground ml-auto">
                    {/* {item.count} */}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* 标签筛选 — Phase 2 占位 */}
        <div>
          <h4 className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2">
            标签
          </h4>
          <div className="p-3 rounded-md border border-dashed border-border">
            <p className="text-xs text-muted-foreground/50 italic text-center">
              🏷 标签筛选将在 Phase 2
              <br />
              接入标签系统后实现
            </p>
          </div>
        </div>
      </div>

      {/* 清除所有筛选 */}
      {hasActiveFilters && (
        <div className="px-3 py-2 border-t border-border">
          <button
            onClick={resetFilters}
            className="w-full text-xs text-muted-foreground hover:text-destructive transition-colors py-1"
          >
            清除所有筛选
          </button>
        </div>
      )}
    </div>
  );
}
