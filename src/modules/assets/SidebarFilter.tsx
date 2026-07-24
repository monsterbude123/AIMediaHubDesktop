// src/modules/assets/SidebarFilter.tsx
// Sidebar "筛选" Tab — 类型筛选 checkbox + 标签占位
// 对齐原型: docs/specs/changes/02-asset-management/prototypes/sidebar-filter.md
// 对齐契约: validation.md §4.3 前端类型筛选图标映射
// 25-asset-deduplication 增量: 「显示重复」复选框 (T12)
// 对齐原型: docs/specs/changes/25-asset-deduplication/prototypes/sidebar-filter.md
// 4 状态机: idle / loading / active / error
// 数据源: GET /api/v1/assets/duplicates → total_groups

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Image, Video, Music, FileText, Box, Copy, AlertCircle, RefreshCw } from 'lucide-react';
import { useAssetStore } from '@/shared/stores/assetStore';
import { getDuplicateGroups } from '@/shared/api/asset/dedupe';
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

// ── 25-asset-deduplication T12: 重复过滤子组件 ──
//
// 4 状态机：
//   - idle    → 未加载 (模块刚挂载，尚未发起请求)
//   - loading → 加载中（skeleton + spinner）
//   - active  → 加载成功 (展示 total_groups + 复选框 + 去重按钮)
//   - error   → 加载失败（红色 + [重试] 按钮 + 复选框 disabled）
//
// 数据流:
//   useQuery(['duplicate-groups', fileType]) → getDuplicateGroups(fileType)
//   total_groups 来自 DuplicateGroupList.total_groups
function DuplicatesFilterRow() {
  const duplicatesOnly = useAssetStore((s) => s.filters.duplicatesOnly);
  const setDuplicatesOnly = useAssetStore((s) => s.setDuplicatesOnly);

  // 25 增量: 跟随 fileTypes 过滤（与「仅显示图片」叠加）
  // 但 T12 阶段不强制叠加 — 后端默认走 image,video，UI 暂不感知
  const query = useQuery({
    queryKey: ['duplicate-groups'],
    queryFn: () => getDuplicateGroups('image,video', 1, 1),
    staleTime: 30_000,
    retry: 1,
  });

  const totalGroups = query.data?.total_groups ?? 0;
  const isError = query.isError;
  const isLoading = query.isLoading;

  const handleToggle = useCallback(() => {
    // disabled 时仍允许 toggle（不阻拦，只是不期望）
    setDuplicatesOnly(!duplicatesOnly);
  }, [duplicatesOnly, setDuplicatesOnly]);

  const handleRetry = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      query.refetch();
    },
    [query],
  );

  // ── 渲染: 4 状态 ──
  return (
    <div className="space-y-0.5">
      {/* loading 态: skeleton placeholder */}
      {isLoading && (
        <div className="flex items-center gap-2 py-1.5 px-2" data-testid="duplicates-filter-loading">
          <RefreshCw className="w-3.5 h-3.5 text-muted-foreground animate-spin" />
          <span className="text-sm text-muted-foreground flex-1">显示重复...</span>
          <div className="h-3 w-6 bg-muted rounded animate-pulse" />
        </div>
      )}

      {/* error 态: 红色感叹号 + [重试] 按钮 */}
      {!isLoading && isError && (
        <div
          className="flex items-center gap-2 py-1.5 px-2 text-destructive"
          data-testid="duplicates-filter-error"
        >
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
          <span
            className="text-sm flex-1 truncate"
            title="无法连接到去重服务"
          >
            显示重复 (无法获取)
          </span>
          <button
            onClick={handleRetry}
            className="text-xs underline hover:no-underline"
            data-testid="duplicates-filter-retry"
          >
            重试
          </button>
        </div>
      )}

      {/* active/idle 态: checkbox + count */}
      {!isLoading && !isError && (
        <label
          className={cn(
            'flex items-center gap-2 py-1.5 px-2 rounded cursor-pointer transition-colors',
            'hover:bg-accent',
            totalGroups === 0 && 'opacity-60 cursor-not-allowed',
            duplicatesOnly && 'bg-primary/5',
          )}
          title={
            totalGroups === 0
              ? '暂无重复资产'
              : duplicatesOnly
                ? '取消显示重复'
                : '仅显示重复资产'
          }
          data-testid="duplicates-filter-row"
        >
          <input
            type="checkbox"
            checked={duplicatesOnly}
            onChange={handleToggle}
            disabled={totalGroups === 0}
            className="accent-primary w-3.5 h-3.5 rounded"
            data-testid="duplicates-filter-checkbox"
          />
          <Copy
            className={cn(
              'w-3.5 h-3.5',
              duplicatesOnly ? 'text-primary' : 'text-muted-foreground',
            )}
          />
          <span className="text-sm text-foreground flex-1">显示重复</span>
          {/* count badge — 仅在有重复时高亮 */}
          <span
            className={cn(
              'text-xs ml-auto tabular-nums',
              duplicatesOnly ? 'text-primary font-medium' : 'text-muted-foreground',
            )}
            data-testid="duplicates-filter-count"
          >
            ({totalGroups})
          </span>
        </label>
      )}
    </div>
  );
}

// ── 主组件 ──

export default function SidebarFilter() {
  const fileTypes = useAssetStore((s) => s.filters.fileTypes);
  const toggleFileType = useAssetStore((s) => s.toggleFileType);
  const duplicatesOnly = useAssetStore((s) => s.filters.duplicatesOnly);
  const resetFilters = useAssetStore((s) => s.resetFilters);

  const isTypeSelected = useCallback(
    (type: AssetFileType) => fileTypes.includes(type),
    [fileTypes],
  );

  const hasActiveFilters = fileTypes.length > 0 || duplicatesOnly;

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* 25-asset-deduplication T12: 「显示重复」筛选 — 紧贴类型筛选上方，作为强相关能力 */}
        <div>
          <h4 className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2">
            重复检测
          </h4>
          <DuplicatesFilterRow />
        </div>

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
