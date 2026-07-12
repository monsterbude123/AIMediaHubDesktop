// src/components/bottom-panel/ProblemsFilter.tsx
// 15-bottom-panel-problems: 级别过滤下拉（4 选项 + store 联动 + 持久化）
// Authority: spec §C2 + §S2 + design §2.5 D5

import { X } from 'lucide-react';
import {
  useProblemsFilterStore,
  selectFilter,
  selectSetFilter,
  type IssueLevelFilter,
} from '@/stores/problemsFilterStore';

const FILTER_OPTIONS: { value: IssueLevelFilter; label: string; emoji: string }[] = [
  { value: 'all', label: '全部', emoji: '·' },
  { value: 'error', label: 'Error', emoji: '🔴' },
  { value: 'warning', label: 'Warning', emoji: '⚠️' },
  { value: 'info', label: 'Info', emoji: 'ℹ️' },
];

export default function ProblemsFilter() {
  const filter = useProblemsFilterStore(selectFilter);
  const setFilter = useProblemsFilterStore(selectSetFilter);

  return (
    <div
      data-testid="problems-filter"
      className="flex items-center gap-2 px-3 py-1.5 border-b border-border bg-card/30 text-xs shrink-0"
    >
      <span className="text-muted-foreground">级别:</span>
      <div className="flex items-center gap-1" role="radiogroup" aria-label="级别过滤">
        {FILTER_OPTIONS.map((opt) => {
          const isActive = filter === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => setFilter(opt.value)}
              data-testid={`problems-filter-${opt.value}`}
              className={`flex items-center gap-1 h-6 px-2 rounded transition-colors ${
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              <span>{opt.emoji}</span>
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {filter !== 'all' && (
        <div
          data-testid="problems-filter-badge"
          className="flex items-center gap-1 ml-2 text-muted-foreground"
        >
          <span>已过滤:</span>
          <span className="font-medium text-foreground">
            {FILTER_OPTIONS.find((o) => o.value === filter)?.label}
          </span>
          <button
            type="button"
            onClick={() => setFilter('all')}
            data-testid="problems-filter-clear"
            aria-label="清除过滤"
            className="flex items-center text-muted-foreground hover:text-foreground"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}
