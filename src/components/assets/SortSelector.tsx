// src/components/assets/SortSelector.tsx
// 下拉排序菜单

import type { SortBy, SortOrder } from '@/shared/types/asset';
import { cn } from '@/lib/utils';
import { ArrowUpDown } from 'lucide-react';

const SORT_OPTIONS: { value: string; label: string; sortBy: SortBy; sortOrder: SortOrder }[] = [
  { value: 'date-desc', label: '日期（最新优先）', sortBy: 'date', sortOrder: 'desc' },
  { value: 'date-asc', label: '日期（最旧优先）', sortBy: 'date', sortOrder: 'asc' },
  { value: 'name-asc', label: '名称 A-Z', sortBy: 'name', sortOrder: 'asc' },
  { value: 'name-desc', label: '名称 Z-A', sortBy: 'name', sortOrder: 'desc' },
  { value: 'size-desc', label: '大小（最大优先）', sortBy: 'size', sortOrder: 'desc' },
  { value: 'size-asc', label: '大小（最小优先）', sortBy: 'size', sortOrder: 'asc' },
  { value: 'type-asc', label: '类型', sortBy: 'type', sortOrder: 'asc' },
];

interface SortSelectorProps {
  sortBy: SortBy;
  sortOrder: SortOrder;
  onChange: (sortBy: SortBy, sortOrder: SortOrder) => void;
  className?: string;
}

export function SortSelector({ sortBy, sortOrder, onChange, className }: SortSelectorProps) {
  const currentValue = `${sortBy}-${sortOrder}`;

  return (
    <div className={cn('relative', className)}>
      <select
        value={currentValue}
        onChange={(e) => {
          const option = SORT_OPTIONS.find((o) => o.value === e.target.value);
          if (option) {
            onChange(option.sortBy, option.sortOrder);
          }
        }}
        className={cn(
          'appearance-none bg-slate-800 border border-slate-700 rounded px-2.5 py-1',
          'text-xs text-slate-300 cursor-pointer',
          'hover:border-slate-600 focus:outline-none focus:border-green-500/50',
          'pr-6',
        )}
      >
        {SORT_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <ArrowUpDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-500 pointer-events-none" />
    </div>
  );
}
