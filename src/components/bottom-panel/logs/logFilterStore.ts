// src/components/bottom-panel/logs/logFilterStore.ts
// 12-bottom-panel-logs: 独立的过滤状态 Zustand Store
// 遵循 ADR-020 五 Store 拆分纪律：只与 LogsView 内部消费，与 panelStore 隔离
// panelStore 只读不写契约：见 design.md D6

import { create } from 'zustand';
import type { LogLevel, LogSource } from './types';

export interface LogFilterState {
  /** 级别过滤；'all' = 不过滤（默认 'all'） */
  level: LogLevel | 'all';

  /** 来源过滤（多选）；空数组 = 不过滤（默认 []） */
  sources: LogSource[];

  /** 关键字搜索（message 子串 contains；200ms debounce） */
  text: string;

  /** 自动滚动开关（默认 true；用户向上滚动时由 LogsView 设为 false） */
  autoScroll: boolean;

  // ── Actions ──
  setLevel: (level: LogLevel | 'all') => void;
  toggleSource: (source: LogSource) => void;
  setSources: (sources: LogSource[]) => void;
  setText: (text: string) => void;
  toggleAutoScroll: () => void;
  setAutoScroll: (autoScroll: boolean) => void;
  reset: () => void;
}

const initialState = {
  level: 'all' as LogLevel | 'all',
  sources: [] as LogSource[],
  text: '',
  autoScroll: true,
};

export const useLogFilterStore = create<LogFilterState>((set) => ({
  ...initialState,

  setLevel: (level) => set({ level }),

  toggleSource: (source) =>
    set((state) => ({
      sources: state.sources.includes(source)
        ? state.sources.filter((s) => s !== source)
        : [...state.sources, source],
    })),

  setSources: (sources) => set({ sources }),

  setText: (text) => set({ text }),

  toggleAutoScroll: () =>
    set((state) => ({ autoScroll: !state.autoScroll })),

  setAutoScroll: (autoScroll) => set({ autoScroll }),

  reset: () => set({ ...initialState }),
}));
