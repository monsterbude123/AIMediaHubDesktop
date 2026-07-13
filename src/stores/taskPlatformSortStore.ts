// src/stores/taskPlatformSortStore.ts
// 21-queue-platform: 任务平台排序/视图模式 Zustand Store + persist v2
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §4
// 复用 16 useQueueSortStore 模式（persist 中间件 + v1 迁移）
// 21 扩展: 3 字段 → 5 字段 (+viewMode +groupBy)
// persist key: 'amh-task-platform' v2 (16 'amh-queue-filter' v1 → 21 'amh-task-platform' v2)

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { TaskKind } from '@shared/queue/types';
import type { ViewMode, ModuleFilter } from '@shared/queue/storeTypes';
import { isValidTaskPlatformSort, parseTaskPlatformSort } from '@shared/queue/sort';

// ============================================================================
// 排序/过滤 类型
// ============================================================================

export type { ViewMode, ModuleFilter };
export type TaskPlatformSortBy = ReturnType<typeof parseTaskPlatformSort>;

export type GroupBy = 'module' | 'status' | 'none';

export const GROUP_BY_OPTIONS: readonly GroupBy[] = ['module', 'status', 'none'] as const;

export function isValidGroupBy(g: unknown): g is GroupBy {
  return typeof g === 'string' && (GROUP_BY_OPTIONS as readonly string[]).includes(g);
}

export function isValidViewMode(m: unknown): m is ViewMode {
  return m === 'grouped' || m === 'switcher' || m === 'mixed';
}

export interface TaskPlatformFilter {
  status?: import('@shared/types/task').TaskStatus[];
  moduleKind?: TaskKind;
}

// ============================================================================
// State 类型
// ============================================================================

export interface TaskPlatformSortState {
  /** 视图模式（默认 'grouped'） */
  viewMode: ViewMode;
  /** 当前模块（仅 'switcher' 视图模式有效） */
  module: TaskKind | 'all';
  /** 排序方式（默认 'createdAt-desc'） */
  sortBy: TaskPlatformSortBy;
  /** 过滤器 */
  filter: TaskPlatformFilter;
  /** 分组方式（仅 'grouped' 视图模式有效） */
  groupBy: GroupBy;

  // Setters
  setViewMode: (mode: ViewMode) => void;
  setModule: (module: TaskKind | 'all') => void;
  setSortBy: (sortBy: TaskPlatformSortBy) => void;
  setFilter: (filter: TaskPlatformFilter) => void;
  setGroupBy: (groupBy: GroupBy) => void;
  setModuleFilter: (filter: ModuleFilter) => void;
  reset: () => void;
}

const DEFAULT_STATE = {
  viewMode: 'grouped' as ViewMode,
  module: 'all' as TaskKind | 'all',
  sortBy: 'createdAt-desc' as TaskPlatformSortBy,
  filter: {} as TaskPlatformFilter,
  groupBy: 'module' as GroupBy,
};

// ============================================================================
// v1 → v2 迁移函数（16 amh-queue-filter → 21 amh-task-platform）
// ============================================================================

/** v1 persisted state 形状 */
interface V1State {
  sortBy?: unknown;
}

/** v1 → v2 迁移：从 16 amh-queue-filter 升级到 21 amh-task-platform */
function migrateV1ToV2(persistedState: unknown, _version: number): Partial<TaskPlatformSortState> {
  // v1 只有 sortBy 字段（来自 16 amh-queue-filter）
  const v1 = (persistedState ?? {}) as V1State;
  const sortBy = parseTaskPlatformSort(v1.sortBy);

  // v1 → v2: 保留 sortBy，其余字段使用默认值
  return {
    viewMode: DEFAULT_STATE.viewMode,
    module: DEFAULT_STATE.module,
    sortBy,
    filter: DEFAULT_STATE.filter,
    groupBy: DEFAULT_STATE.groupBy,
  };
}

/** v0 → v1 迁移（防御性，正常情况下不会触发）*/
function migrateV0ToV1(_persistedState: unknown): Partial<TaskPlatformSortState> {
  return {
    viewMode: DEFAULT_STATE.viewMode,
    module: DEFAULT_STATE.module,
    sortBy: DEFAULT_STATE.sortBy,
    filter: DEFAULT_STATE.filter,
    groupBy: DEFAULT_STATE.groupBy,
  };
}

// ============================================================================
// Store 实现
// ============================================================================

export const useTaskPlatformSortStore = create<TaskPlatformSortState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_STATE,

      setViewMode: (viewMode) => {
        if (!isValidViewMode(viewMode)) {
          // eslint-disable-next-line no-console
          console.warn(
            '[taskPlatformSortStore] invalid viewMode:',
            viewMode,
            '— fallback to grouped',
          );
          return;
        }
        if (get().viewMode === viewMode) return;
        set({ viewMode });
      },

      setModule: (module) => {
        if (module !== 'all' && !['task', 'model', 'asset', 'diagnostic'].includes(module)) {
          // eslint-disable-next-line no-console
          console.warn(
            '[taskPlatformSortStore] invalid module:',
            module,
            '— fallback to all',
          );
          return;
        }
        if (get().module === module) return;
        set({ module });
      },

      setSortBy: (sortBy) => {
        if (!isValidTaskPlatformSort(sortBy)) {
          // eslint-disable-next-line no-console
          console.warn(
            '[taskPlatformSortStore] invalid sortBy:',
            sortBy,
            '— fallback to createdAt-desc',
          );
          return;
        }
        if (get().sortBy === sortBy) return;
        set({ sortBy });
      },

      setFilter: (filter) => {
        set({ filter: filter ?? {} });
      },

      setGroupBy: (groupBy) => {
        if (!isValidGroupBy(groupBy)) {
          // eslint-disable-next-line no-console
          console.warn(
            '[taskPlatformSortStore] invalid groupBy:',
            groupBy,
            '— fallback to module',
          );
          return;
        }
        if (get().groupBy === groupBy) return;
        set({ groupBy });
      },

      setModuleFilter: (filter) => {
        if (filter.viewMode !== undefined) get().setViewMode(filter.viewMode);
        if (filter.moduleKind !== undefined) get().setModule(filter.moduleKind);
      },

      reset: () => {
        set({ ...DEFAULT_STATE });
      },
    }),
    {
      name: 'amh-task-platform', // 21 persist key（v2）
      partialize: (state) => ({
        viewMode: state.viewMode,
        module: state.module,
        sortBy: state.sortBy,
        filter: state.filter,
        groupBy: state.groupBy,
      }),
      version: 2,
      // v1 → v2 迁移
      migrate: (persistedState: unknown, version: number) => {
        if (version === 0) {
          return migrateV0ToV1(persistedState);
        }
        if (version === 1) {
          return migrateV1ToV2(persistedState, version);
        }
        return persistedState as Partial<TaskPlatformSortState>;
      },
    },
  ),
);

// ============================================================================
// Selectors
// ============================================================================

export const selectViewMode = (state: TaskPlatformSortState) => state.viewMode;
export const selectModule = (state: TaskPlatformSortState) => state.module;
export const selectSortBy = (state: TaskPlatformSortState) => state.sortBy;
export const selectFilter = (state: TaskPlatformSortState) => state.filter;
export const selectGroupBy = (state: TaskPlatformSortState) => state.groupBy;
export const selectSetViewMode = (state: TaskPlatformSortState) => state.setViewMode;
export const selectSetModule = (state: TaskPlatformSortState) => state.setModule;
export const selectSetSortBy = (state: TaskPlatformSortState) => state.setSortBy;
export const selectSetFilter = (state: TaskPlatformSortState) => state.setFilter;
export const selectSetGroupBy = (state: TaskPlatformSortState) => state.setGroupBy;
export const selectReset = (state: TaskPlatformSortState) => state.reset;
