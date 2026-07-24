// ── ModelCard (L5 UI/UX 返工 — 2026-07-17, L7 D21 治本 — 2026-07-17, T7 token 对齐 — 2026-07-21) ──
// T13 P0: 单个模型卡片 (grid/list/grouped 通用)
// T7 视觉对齐: 颜色 Token 语义化 (text-foreground / text-muted-foreground / border-border / bg-card / border-primary/50)
//
// ponytail: 纯展示组件,无业务副作用 | 触发条件: 新增展示字段时复用
// 添加日期: 2026-07-16 (L5 2026-07-17 重做) (L7 2026-07-17 D21) (T7 2026-07-21 color-token)

import { memo, useState } from 'react';
import type { ModelView } from '../../types';
import { StarRating } from '../model-detail/StarRating';

/** 扩展字段: 来自外部数据源的模型统计信息（当前 ModelView 暂不含这些字段） */
interface ModelCardFields {
  author?: string;
  downloadCount?: number;
  likes?: number;
}

export interface ModelCardProps {
  model: ModelView;
  selected: boolean;
  mode: 'grid' | 'list';
  onClick: (model: ModelView) => void;
  /** T16 D-5: 附属文件预览（可空,空时不渲染缩略图占位） */
  hasPreview?: boolean;
}

/** Hash 截断 12 位（统一格式 B5-2）— L7 D21: 用 modelView.hashPrefix */
function hashPrefix(m: ModelView): string {
  return m.hashPrefix ?? '—';
}

/** L7 D21: 直接使用 modelView.sizeDisplay（D21 治本） */
function formatSize(m: ModelView): string {
  return m.sizeDisplay || '—';
}

/** 存储状态样式 (L7 D21: 用 storageLabel 字符串判断, T7: 语义 Token) */
function storageClass(storageLabel: string): string {
  if (storageLabel === '热库') return 'text-state-success';
  if (storageLabel === '冷库') return 'text-muted-foreground';
  if (storageLabel === '外部') return 'text-state-warning';
  return 'text-muted-foreground';
}

/** T13 P0 + L5 返工: ModelCard 卡片组件
 *  - grid: 网格卡 (4-6 列由 ModelList 控制)
 *  - list: 单行紧凑
 *  React.memo: 视图模式切换时父组件不重渲染
 *
 *  L7 D21 治本: 全部字段用 camelCase (displayName / typeLabel / sizeDisplay / modelFamily)
 */
function ModelCardImpl({ model, selected, mode, onClick, hasPreview }: ModelCardProps) {
  const handleClick = () => onClick(model);
  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick(model);
    }
  };

  const rating = model.rating ?? null;
  // 能力数据来自 modelView.capabilities (已 camelCase)
  const capabilities: { capability: string; label: string }[] = model.capabilities ?? [];

  // 选中态样式 (T7: 语义 Token)
  const selectedClass = selected
    ? 'border-primary/50 bg-elevated'
    : 'border-border bg-card hover:border-primary/50';

  if (mode === 'grid') {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={handleKey}
        className={`group cursor-pointer rounded border p-2 transition-colors ${selectedClass}`}
        data-testid={`model-card-${model.shortId}`}
        data-view-mode="grid"
        aria-pressed={selected}
      >
        {hasPreview && model.previewUrl ? (
          <PreviewImage url={model.previewUrl} alt={model.displayName} variant="grid" typeLabel={model.typeLabel || undefined} />
        ) : (
          model.typeLabel && (
            <div className="mb-1 aspect-square w-full rounded bg-gradient-to-br from-muted to-card flex items-end justify-end p-1">
              <span className="rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-foreground/80">{model.typeLabel}</span>
            </div>
          )
        )}
        {/* 评分行 */}
        <div className="mb-1 flex items-center gap-1" data-testid={`model-rating-${model.shortId}`}>
          <StarRating value={rating} size="sm" readonly />
          {rating != null && (
            <span className="text-xs text-muted-foreground">{rating.toFixed(1)}</span>
          )}
        </div>
        {/* 名称 (L7 D21: model.displayName) */}
        <div className="truncate text-sm font-medium text-foreground" title={model.displayName}>
          {model.displayName}
        </div>
        {/* 类型 + 大小 (L7 D21: model.typeLabel / model.sizeDisplay) */}
        <div className="mt-0.5 truncate text-xs text-muted-foreground">
          {model.typeLabel || 'unknown'} · {formatSize(model)}
        </div>
        {/* 存储状态 (L7 D21: model.storageLabel) */}
        <div className={`mt-0.5 text-xs ${storageClass(model.storageLabel)}`}>
          {model.storageLabel}
        </div>
        {/* 能力标签 chip (L7 D21: model.capabilities) */}
        {capabilities.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {capabilities.slice(0, 3).map((cap, idx) => (
              <span
                key={`${cap.capability}-${idx}`}
                className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-xs text-cyan-400"
                data-testid={`model-capability-${model.shortId}-${cap.capability}`}
              >
                {cap.label || cap.capability}
              </span>
            ))}
            {capabilities.length > 3 && (
              <span className="text-xs text-muted-foreground">+{capabilities.length - 3}</span>
            )}
          </div>
        )}
        {/* 已归档标记 (L7 D21: model.isArchived) */}
        {model.isArchived && (
          <span
            className="mt-1 inline-block rounded bg-muted px-1.5 text-xs text-muted-foreground"
            data-testid={`model-archived-${model.shortId}`}
          >
            已归档
          </span>
        )}
        {/* 统计行: 作者 / 下载量 / 点赞数 */}
        {(model as ModelCardFields).author != null || (model as ModelCardFields).downloadCount != null || (model as ModelCardFields).likes != null ? (
          <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground">
            {(model as ModelCardFields).author && <span className="text-[11px]">{(model as ModelCardFields).author}</span>}
            {(model as ModelCardFields).downloadCount != null && <span>↓ {(model as ModelCardFields).downloadCount}</span>}
            {(model as ModelCardFields).likes != null && <span>♥ {(model as ModelCardFields).likes}</span>}
          </div>
        ) : null}
        {/* 标签徽章行 */}
        {model.tags && model.tags.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {model.tags.slice(0, 3).map((tag) => (
              <span key={tag.id} className="rounded bg-muted px-1.5 py-0.5 text-[9px] text-muted-foreground">{tag.name}</span>
            ))}
          </div>
        )}
      </div>
    );
  }

  // list mode (L7 D21: 全部字段 camelCase)
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={handleKey}
      className={`flex w-full cursor-pointer items-center justify-between rounded border p-2 transition-colors ${selectedClass}`}
      data-testid={`model-card-${model.shortId}`}
      data-view-mode="list"
      aria-pressed={selected}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {hasPreview && model.previewUrl && <PreviewImage url={model.previewUrl} alt={model.displayName} variant="list" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-foreground" title={model.displayName}>
              {model.displayName}
            </span>
            {rating != null && (
              <span
                className="flex shrink-0 items-center gap-0.5 text-xs text-state-warning"
                data-testid={`model-rating-${model.shortId}`}
              >
                <span className="fill-state-warning">★</span>
                {rating.toFixed(1)}
              </span>
            )}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {model.typeLabel || 'unknown'} · {formatSize(model)} ·{' '}
            <span className={storageClass(model.storageLabel)}>{model.storageLabel}</span>
          </div>
        </div>
      </div>
      <div className="ml-2 flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
        {capabilities.length > 0 && (
          <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-xs text-cyan-400">
            {capabilities[0].label || capabilities[0].capability}
            {capabilities.length > 1 && ` +${capabilities.length - 1}`}
          </span>
        )}
        <span className="font-mono">{hashPrefix(model)}</span>
        {model.isArchived && (
          <span
            className="rounded bg-muted px-1.5 text-xs text-muted-foreground"
            data-testid={`model-archived-${model.shortId}`}
          >
            archived
          </span>
        )}
        {(model as ModelCardFields).downloadCount != null && <span>↓ {(model as ModelCardFields).downloadCount}</span>}
        {(model as ModelCardFields).likes != null && <span>♥ {(model as ModelCardFields).likes}</span>}
      </div>
    </div>
  );
}

/** T17 P0: 缩略图组件 + 加载失败 fallback
 *  - 加载成功: 渲染 <img>
 *  - 加载失败: 隐藏 <img>,在占位背景上叠加 "🖼️ 无图" 提示
 *  - variant=grid/list 切换高度 (h-24 / h-10)
 */
function PreviewImage({ url, alt, variant, typeLabel }: { url: string; alt: string; variant: 'grid' | 'list'; typeLabel?: string }) {
  const [errored, setErrored] = useState(false);
  const sizeClass = variant === 'grid' ? 'h-24 w-full' : 'h-10 w-10';
  return (
    <div
      className={`${sizeClass} shrink-0 overflow-hidden rounded bg-muted flex items-center justify-center relative`}
      data-testid={`model-card-preview-${variant}`}
    >
      {errored ? (
        <>
          <span className="text-[10px] text-muted-foreground select-none" aria-label="无预览图" data-testid="model-card-preview-fallback">
            🖼️ 无图
          </span>
          {typeLabel && (
            <span className="absolute top-1 right-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-foreground/80">{typeLabel}</span>
          )}
        </>
      ) : (
        <>
          <img
            src={url}
            alt={alt}
            className="h-full w-full object-cover"
            loading="lazy"
            onError={() => setErrored(true)}
          />
          {typeLabel && (
            <span className="absolute top-1 right-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-foreground/80">{typeLabel}</span>
          )}
        </>
      )}
    </div>
  );
}

/** T13: React.memo 包裹 — 视图模式切换不重渲染未变化的卡片 */
export const ModelCard = memo(ModelCardImpl);
ModelCard.displayName = 'ModelCard';
