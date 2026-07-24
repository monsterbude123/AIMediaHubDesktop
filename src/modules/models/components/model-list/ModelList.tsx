// ── ModelList (L5 UI/UX 返工 — 2026-07-17, L7 D21 治本 — 2026-07-17) ──
// T13 P0: 接收 models + viewMode,渲染卡片列表
// L5 返工: 对齐 prototype model-list §10.3 必含布局
//   - grid 模式: xl:grid-cols-6 lg:grid-cols-4 md:grid-cols-3 sm:grid-cols-2
//   - 4-6 列响应式断点
//   - grouped 模式: 按 modelType 分组,每组 4-6 列网格
//   - list 模式: 单列紧凑
// L7 治本: 改用 ModelView (camelCase) — model.modelType → model.typeLabel
//
// ponytail: 纯容器组件,无业务副作用 | 触发条件: 新增视图模式时扩展 switch
// 添加日期: 2026-07-16 (L5 2026-07-17 重做) (L7 2026-07-17 D21)

import { useMemo } from 'react';
import type { ModelView } from '../../types';
import { ModelCard } from './ModelCard';
import type { ViewMode } from './ViewModeSwitcher';

export interface ModelListProps {
  models: ModelView[];
  viewMode: ViewMode;
  selectedId: string | null;
  onSelect: (model: ModelView) => void;
  /** 空状态文案 */
  emptyText?: string;
  /** T16 D-5: 附属文件预览（可空） */
  hasPreview?: (shortId: string) => boolean;
}

/** L5: 4-6 列响应式网格 class (prototype model-list §10.6) */
const GRID_CLASSES =
  'grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6';

/** T13 P0 + L5: ModelList 容器
 *  - grid: 4-6 列响应式网格
 *  - list: 单列紧凑
 *  - grouped: 按 typeLabel 分组,每组 4-6 列网格
 *
 *  L7 D21 治本: 用 modelView.typeLabel 分组
 */
export function ModelList({
  models,
  viewMode,
  selectedId,
  onSelect,
  emptyText = '暂无模型。点击「扫描入库」开始扫描本地模型仓库。',
  hasPreview,
}: ModelListProps) {
  // grouped 模式: 按 typeLabel 分组 (L7 D21)
  const grouped = useMemo(() => {
    const map = new Map<string, ModelView[]>();
    for (const m of models) {
      const key = m.typeLabel || 'unknown';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(m);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [models]);

  if (models.length === 0) {
    return (
      <div
        className="p-8 text-center text-sm text-slate-500"
        data-testid="model-list-empty"
      >
        <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center text-slate-600">
          📦
        </div>
        {emptyText}
      </div>
    );
  }

  if (viewMode === 'grouped') {
    return (
      <div className="space-y-4" data-testid="model-list-grouped">
        {grouped.map(([type, items]) => (
          <section
            key={type}
            className="space-y-2"
            data-testid={`model-group-${type}`}
          >
            <h3
              className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400"
              data-testid={`model-group-title-${type}`}
            >
              {type} <span className="text-slate-600">({items.length})</span>
            </h3>
            <div className={GRID_CLASSES}>
              {items.map((m) => (
                <ModelCard
                  key={m.shortId}
                  model={m}
                  selected={m.shortId === selectedId}
                  mode="grid"
                  onClick={onSelect}
                  hasPreview={hasPreview?.(m.shortId) ?? false}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  if (viewMode === 'grid') {
    return (
      <div className={GRID_CLASSES} data-testid="model-list-grid">
        {models.map((m) => (
          <ModelCard
            key={m.shortId}
            model={m}
            selected={m.shortId === selectedId}
            mode="grid"
            onClick={onSelect}
            hasPreview={hasPreview?.(m.shortId) ?? false}
          />
        ))}
      </div>
    );
  }

  // list 模式 (L7 D21: 全部用 shortId)
  return (
    <div className="space-y-1" data-testid="model-list-list">
      {models.map((m) => (
        <ModelCard
          key={m.shortId}
          model={m}
          selected={m.shortId === selectedId}
          mode="list"
          onClick={onSelect}
          hasPreview={hasPreview?.(m.shortId) ?? false}
        />
      ))}
    </div>
  );
}
