// src/stores/problemsFilterStore.ts
// 15-bottom-panel-problems: 级别过滤 Zustand Store + persist
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/domain-models.md §5
// ADR-020: 独立 slice，与 panelStore 隔离

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';
import type { ProblemsFilterChangeEvent } from '@/types/diagnostic-events';

export type IssueLevel = 'error' | 'warning' | 'info';
export type IssueLevelFilter = 'all' | IssueLevel;

export const VALID_FILTERS: ReadonlyArray<IssueLevelFilter> = [
  'all',
  'error',
  'warning',
  'info',
] as const;

export interface ProblemsFilterState {
  /** 当前级别过滤器 */
  filter: IssueLevelFilter;
  /**
   * 设置过滤器（带 enum 校验）
   * - 合法值 → 更新 state + 触发 persist + dispatch 事件
   * - 非法值 → console.warn + 不更新 state（INV-PFS-01）
   */
  setFilter: (value: IssueLevelFilter) => void;
  /** 重置为 'all' */
  reset: () => void;
}

export const useProblemsFilterStore = create<ProblemsFilterState>()(
  persist(
    (set, get) => ({
      filter: 'all',
      setFilter: (value) => {
        if (!VALID_FILTERS.includes(value)) {
          console.warn(
            '[problemsFilterStore] invalid filter value:',
            value,
            '— expected one of',
            VALID_FILTERS,
          );
          return;
        }
        const previousFilter = get().filter;
        if (previousFilter === value) return; // 相同值不触发更新/事件
        set({ filter: value });
        // 派发 problems:filter:change 事件
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent<ProblemsFilterChangeEvent>('problems:filter:change', {
              detail: {
                event: 'problems:filter:change',
                filter: value,
                previousFilter,
                fromPersistence: false,
                timestamp: new Date().toISOString(),
              },
            }),
          );
        }
      },
      reset: () => set({ filter: 'all' }),
    }),
    {
      name: 'amh-problems-filter',
      partialize: (state) => ({ filter: state.filter }),
      version: 1,
      migrate: (persisted: unknown, _version: number) => {
        if (
          persisted &&
          typeof persisted === 'object' &&
          'filter' in persisted &&
          VALID_FILTERS.includes(
            (persisted as { filter: unknown }).filter as IssueLevelFilter,
          )
        ) {
          return persisted as { filter: IssueLevelFilter };
        }
        return { filter: 'all' as IssueLevelFilter };
      },
    },
  ),
);

// ── Selectors ──
export const selectFilter = (state: ProblemsFilterState) => state.filter;
export const selectSetFilter = (state: ProblemsFilterState) => state.setFilter;
export const selectReset = (state: ProblemsFilterState) => state.reset;

/** 组合 selector：filter + setFilter 一起订阅 */
export const useFilterWithSetter = () =>
  useProblemsFilterStore(
    useShallow((s) => ({ filter: s.filter, setFilter: s.setFilter })),
  );
