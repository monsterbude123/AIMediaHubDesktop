// src/stores/queueSortStore.ts
// 16-bottom-panel-queue: 队列排序方式 Zustand Store + persist
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/domain-models.md §3
// ADR-020: 独立 slice，与 queueStore 隔离（业务态 vs 偏好态）
// persist key: 'amh-queue-filter'（与 11-bottom-panel-shared 协调规范一致 + 与 15-problems 'amh-problems-filter' 风格一致）

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { QueueSortBy } from '@shared/validators/queueSort';
import { isValidQueueSort } from '@shared/validators/queueSort';

export type { QueueSortBy };

const DEFAULT_SORT_BY: QueueSortBy = 'createdAt-desc';

export interface QueueSortState {
  /** 当前排序方式 */
  sortBy: QueueSortBy;
  /**
   * 设置排序方式（带 enum 校验）
   * - 合法值 → 更新 state + 触发 persist
   * - 非法值 → console.warn + 不更新 state（INV-001）
   */
  setSortBy: (sortBy: QueueSortBy) => void;
  /** 重置为默认 createdAt-desc */
  reset: () => void;
}

export const useQueueSortStore = create<QueueSortState>()(
  persist(
    (set, get) => ({
      sortBy: DEFAULT_SORT_BY,
      setSortBy: (sortBy) => {
        if (!isValidQueueSort(sortBy)) {
          // eslint-disable-next-line no-console
          console.warn(
            '[queueSortStore] invalid sortBy:',
            sortBy,
            '— expected one of createdAt-desc, createdAt-asc, priority-desc',
          );
          return;
        }
        const previousSortBy = get().sortBy;
        if (previousSortBy === sortBy) return; // 相同值不触发更新
        set({ sortBy });
      },
      reset: () => set({ sortBy: DEFAULT_SORT_BY }),
    }),
    {
      name: 'amh-queue-filter',
      partialize: (state) => ({ sortBy: state.sortBy }),
      version: 1,
      migrate: (persisted: unknown, _version: number) => {
        if (
          persisted &&
          typeof persisted === 'object' &&
          'sortBy' in persisted &&
          isValidQueueSort((persisted as { sortBy: unknown }).sortBy)
        ) {
          return persisted as { sortBy: QueueSortBy };
        }
        return { sortBy: DEFAULT_SORT_BY };
      },
    },
  ),
);

// ── Selectors ──
export const selectSortBy = (state: QueueSortState) => state.sortBy;
export const selectSetSortBy = (state: QueueSortState) => state.setSortBy;
export const selectReset = (state: QueueSortState) => state.reset;
