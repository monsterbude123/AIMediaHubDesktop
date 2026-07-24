// ── RecommendPanel (闭环 D: 200ms 防抖) ──

import { useState, useEffect, useRef } from 'react';
import type { Capability, RecommendedModel } from './types';

interface RecommendPanelProps {
  capabilities: Capability[];
  onRecommend: (
    caps: Capability[],
    minScore?: number
  ) => Promise<{ models: RecommendedModel[]; cache_hit: boolean }>;
  onClose: () => void;
}

export function RecommendPanel({
  capabilities,
  onRecommend,
  onClose,
}: RecommendPanelProps) {
  const [selectedCaps, setSelectedCaps] = useState<Set<Capability>>(
    new Set(['text_to_image'])
  );
  const [minScore, setMinScore] = useState(4.0);
  const [results, setResults] = useState<RecommendedModel[]>([]);
  const [cacheHit, setCacheHit] = useState(false);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 200ms 防抖
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      if (selectedCaps.size === 0) {
        setResults([]);
        return;
      }
      setLoading(true);
      try {
        const resp = await onRecommend(Array.from(selectedCaps), minScore);
        setResults(resp.models);
        setCacheHit(resp.cache_hit);
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [selectedCaps, minScore, onRecommend]);

  const toggleCap = (cap: Capability) => {
    const next = new Set(selectedCaps);
    if (next.has(cap)) next.delete(cap);
    else next.add(cap);
    setSelectedCaps(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      data-testid="recommend-panel"
    >
      <div className="w-full max-w-2xl max-h-[80vh] overflow-auto rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">⭐ 智能推荐 (闭环 D)</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-800 bg-slate-900 px-2 py-0.5 text-xs text-slate-200 hover:border-slate-700"
          >
            关闭
          </button>
        </div>

        <div className="mb-3 text-xs text-slate-400">
          D-F 14 capability 枚举 · D-G 3 relation · D-H 7 quality dimension · 200ms 防抖
        </div>

        {/* 14 capability chip 多选 — §10.2 能力 chip 选中 bg-purple-500/10 text-purple-400 */}
        <div className="mb-3">
          <div className="mb-1 text-sm font-medium text-slate-200">能力 (D-F 14):</div>
          <div className="flex flex-wrap gap-1">
            {capabilities.map((cap) => (
              <button
                key={cap}
                type="button"
                onClick={() => toggleCap(cap)}
                className={`rounded-full border px-2 py-0.5 text-xs transition-colors ${
                  selectedCaps.has(cap)
                    ? 'border-purple-500/30 bg-purple-500/10 text-purple-400'
                    : 'border-slate-800 bg-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
                data-testid={`cap-chip-${cap}`}
              >
                {cap}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-3">
          <label className="text-sm text-slate-300">
            最低评分 ({minScore.toFixed(1)}):{' '}
            <input
              type="range"
              min={1}
              max={5}
              step={0.1}
              value={minScore}
              onChange={(e) => setMinScore(parseFloat(e.target.value))}
              className="accent-green-500"
            />
          </label>
        </div>

        <div className="border-t border-slate-800 pt-2">
          <div className="mb-2 flex items-center justify-between">
            <div className="text-sm font-medium text-slate-200">结果 ({results.length}):</div>
            {cacheHit && <span className="text-xs text-green-400">⚡ cache hit</span>}
            {loading && <span className="text-xs text-slate-400">查询中…</span>}
          </div>
          {results.length === 0 && !loading && (
            <div className="p-4 text-center text-sm text-slate-400" data-testid="recommend-empty">
              未选择能力 或 无匹配结果
            </div>
          )}
          {results.map((m) => (
            <div
              key={m.shortId}
              className="mb-1 rounded border border-slate-800 bg-slate-900 p-2 text-sm text-slate-200 hover:border-slate-700"
              data-testid={`recommend-item-${m.shortId}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-100">{m.displayName}</span>
                <span className="text-xs text-yellow-500">⭐ {m.rating?.toFixed(1)}</span>
              </div>
              <div className="text-xs text-slate-400">
                {m.typeLabel} · {m.capabilities.map((c) => c.capability).join(', ')}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
