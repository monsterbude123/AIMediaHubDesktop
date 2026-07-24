// ── ModelDetail (原型 models.html L657-775 精确对齐 — 2026-07-21) ──
// 平面详情面板: 预览 → 示例图 → 版本选择 → 描述 → 触发词 → 属性 → 操作 → 标签
// 语义 Token: bg-card / border-border / text-muted-foreground / primary-muted
//
// ponytail: 纯展示组件,数据由 useModelDetail hook 提供 | 触发条件: 新增 Tab 时扩展
// 添加日期: 2026-07-16 (原型对齐 2026-07-21)

import { Copy, Maximize2, X } from 'lucide-react';
import type { ModelView } from '../../types';
import { StarRating } from './StarRating';
import { JSONViewer } from './JSONViewer';
import { useModelDetail } from '../../hooks/useModelDetail';

/** 扩展字段: 来自外部数据源的模型详情 */
interface ModelDetailFields {
  triggerWords?: string[];
  exampleImages?: string[];
  description?: string;
}

export type ModelDetailTab = 'overview' | 'capabilities' | 'quality' | 'dependencies' | 'tags';

export interface ModelDetailProps {
  shortId: string | null;
  initialTab?: ModelDetailTab;
  onOpenAuxiliaryFiles?: () => void;
  onDeleted?: () => void;
}

export function ModelDetail({
  shortId,
  onOpenAuxiliaryFiles,
  onDeleted,
}: ModelDetailProps) {
  const {
    model,
    loading,
    error,
    deleteCountdown,
    requestSoftDelete,
  } = useModelDetail(shortId);

  if (shortId === null) {
    return (
      <div className="p-4 text-sm text-muted-foreground" data-testid="model-detail-empty">
        ← 从左侧选择模型查看详情
      </div>
    );
  }

  if (loading && !model) {
    return (
      <div className="p-4 text-sm text-muted-foreground" data-testid="model-detail-loading">
        加载中…
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="m-3 rounded border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400"
        data-testid="model-detail-error"
      >
        加载失败: {error}
      </div>
    );
  }

  if (!model) {
    return null;
  }

  const fields = model as ModelDetailFields;
  const props = PROPERTY_ROWS(model);

  return (
    <div className="flex h-full flex-col" data-testid="model-detail" data-model-id={model.shortId}>
      {/* Header h-9: "模型详情" + maximize + close */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-border px-3">
        <span className="text-sm font-medium text-foreground">模型详情</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="最大化"
          >
            <Maximize2 size={14} />
          </button>
          <button
            type="button"
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="关闭"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Preview: h-48 渐变背景 + 示例图 badge */}
      <div className="relative h-48 shrink-0 bg-gradient-to-br from-muted via-card to-muted">
        {model.previewUrl ? (
          <img
            src={model.previewUrl}
            alt={model.displayName}
            className="h-full w-full object-cover"
            data-testid="model-detail-preview"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="text-xs text-muted-foreground">无预览图</span>
          </div>
        )}
        <span className="absolute right-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-foreground/80">
          示例图
        </span>
      </div>

      {/* Example Images: 4 × w-12 h-12 */}
      {fields.exampleImages && fields.exampleImages.length > 0 && (
        <div className="flex gap-2 border-b border-border p-3">
          {fields.exampleImages.slice(0, 4).map((img, i) => (
            <div key={i} className="h-12 w-12 shrink-0 overflow-hidden rounded bg-muted">
              <img src={img} alt={`示例 ${i + 1}`} className="h-full w-full object-cover" />
            </div>
          ))}
        </div>
      )}

      {/* Version Selector */}
      <div className="border-b border-border px-3 py-2">
        <select
          className="w-full rounded border border-border bg-input px-2 py-1 text-xs text-foreground"
          defaultValue="default"
          data-testid="model-detail-version-selector"
        >
          <option value="default">v1.0 (默认)</option>
          <option value="v0.9" disabled>v0.9</option>
        </select>
      </div>

      {/* Description: name + lifecycle + line-clamp-3 */}
      <div className="border-b border-border px-3 py-2">
        <h3 className="text-sm font-medium text-foreground">{model.displayName}</h3>
        <p className="mt-0.5 line-clamp-3 text-xs text-muted-foreground">
          {fields.description || `${model.typeLabel || '模型'} · ${model.lifecycleLabel || '活跃'}`}
        </p>
      </div>

      {/* Trigger Words: bg-muted font-mono + copy 按钮 */}
      <div className="border-b border-border px-3 py-2">
        <div className="mb-1 text-xs text-muted-foreground">触发词</div>
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded bg-muted px-2 py-1 text-xs font-mono text-foreground" data-testid="model-detail-trigger-words">
            {fields.triggerWords && fields.triggerWords.length > 0
              ? fields.triggerWords.join(', ')
              : '—'}
          </code>
          {fields.triggerWords && fields.triggerWords.length > 0 && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(fields.triggerWords!.join(', ')).catch(() => {});
              }}
              className="shrink-0 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              title="复制触发词"
              data-testid="model-detail-copy-trigger-words"
            >
              <Copy size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Properties: divide-y, flex justify-between text-xs */}
      <div className="divide-y divide-border">
        {props.map(({ label, value, mono }) => (
          <div key={label} className="flex items-center justify-between px-3 py-2 text-xs">
            <span className="text-muted-foreground">{label}</span>
            <span className={mono ? 'font-mono text-foreground' : 'text-foreground'}>
              {value}
            </span>
          </div>
        ))}
        {/* Rating row */}
        <div className="flex items-center justify-between px-3 py-2 text-xs">
          <span className="text-muted-foreground">评分</span>
          <StarRating value={model.rating} readonly size="sm" testIdPrefix="model-detail" />
        </div>
      </div>

      {/* 软删除 3s 倒计时 (L7 D21) */}
      {deleteCountdown.requested && (
        <div className="border-b bg-state-error/10 px-3 py-2 text-xs text-state-error" data-testid="model-detail-delete-countdown">
          ⚠ {deleteCountdown.secondsLeft}s 后软删除,
          <button type="button" onClick={deleteCountdown.cancel} className="ml-1 underline" data-testid="model-detail-delete-cancel">撤销</button>
          <button type="button" onClick={async () => { await deleteCountdown.confirm(); onDeleted?.(); }} className="ml-2 underline" data-testid="model-detail-delete-confirm">立即删除</button>
        </div>
      )}

      {/* Actions: 操作按钮行 */}
      <div className="flex items-center gap-2 border-y border-border px-3 py-2">
        <button
          type="button"
          className="rounded border border-border px-2 py-1 text-xs text-foreground hover:bg-accent"
          data-testid="model-detail-civitai-view"
        >
          在CivitAI查看
        </button>
        {onOpenAuxiliaryFiles && (
          <button
            type="button"
            onClick={onOpenAuxiliaryFiles}
            className="rounded border border-border px-2 py-1 text-xs text-foreground hover:bg-accent"
            data-testid="model-detail-auxiliary-files"
          >
            编辑
          </button>
        )}
        <button
          type="button"
          onClick={requestSoftDelete}
          disabled={deleteCountdown.requested}
          className="rounded border border-state-error/30 px-2 py-1 text-xs text-state-error hover:bg-state-error/10 disabled:opacity-50"
          data-testid="model-detail-delete"
        >
          删除
        </button>
      </div>

      {/* Tags: bg-accent text-subtle-foreground */}
      <div className="flex-1 overflow-auto p-3">
        {(model.tags && model.tags.length > 0) ? (
          <div className="flex flex-wrap gap-1" data-testid="model-detail-tags">
            {model.tags.map((t) => (
              <span
                key={t.id}
                className="rounded bg-accent px-2 py-1 text-xs text-subtle-foreground"
                data-testid={`tag-${t.id}`}
              >
                {t.name}
              </span>
            ))}
          </div>
        ) : (
          <div className="text-xs text-muted-foreground">暂无标签</div>
        )}
      </div>
    </div>
  );
}

/** Property rows: label + value pairs */
function PROPERTY_ROWS(m: ModelView): Array<{ label: string; value: string; mono?: boolean }> {
  return [
    { label: '类型', value: m.typeLabel || '—' },
    { label: '家族', value: m.modelFamily ?? '—' },
    { label: '框架', value: m.framework ?? '—' },
    { label: '大小', value: m.sizeDisplay || '—' },
    { label: 'Hash', value: m.hashPrefix ?? '—', mono: true },
    { label: '存储', value: m.storageLabel || '—' },
  ];
}

export { JSONViewer };
