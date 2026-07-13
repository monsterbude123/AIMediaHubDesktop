// src/stores/taskPlatformStore.ts
// 21-queue-platform: 任务平台 Zustand Store（17 actions：11 沿用 + 6 跨 module）
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §3
// 复用 16 useQueueStore 11 actions + 新增 6 跨 module actions
// 11 invariants: domain-models.md §3.6

import { create } from 'zustand';
import type { GenericTask, TaskKind } from '@shared/queue/types';
import { sanitizeGenericTask, isValidTaskKind } from '@shared/queue/validators';
import { verifyTaskPlatformInvariants } from '@shared/queue/invariants';
import { canTransition } from '@shared/validators/taskStateMachine';
import { taskPlatformApi } from '@api-client/taskPlatform';
import type {
  TaskPlatformFetchParams,
  TaskPlatformFetchResult,
  TaskPlatformLoadStatus,
  BatchOperationResult,
  BatchPauseAllResult,
  ModuleFilter,
} from '@shared/queue/storeTypes';

export type { TaskPlatformLoadStatus };

/** tasks Map 上限 */
export const TASKS_MAX = 200;

export interface TaskPlatformState {
  // ── 数据 ──
  tasks: Map<string, GenericTask>;
  loadStatus: TaskPlatformLoadStatus;
  error: string | null;
  lastFetchedAt: string | null;
  sseConnected: boolean;

  // ── Actions 1-11（沿用 16 useQueueStore）──
  fetchTasks: (params?: TaskPlatformFetchParams) => Promise<TaskPlatformFetchResult>;
  upsertTask: (task: GenericTask) => void;
  batchUpdate: (tasks: GenericTask[]) => void;
  optimisticUpdate: (id: string, patch: Partial<GenericTask>) => void;
  rollbackUpdate: (id: string, snapshot: GenericTask) => void;
  setSseConnected: (connected: boolean) => void;
  clearCompleted: () => number;
  removeTask: (id: string) => boolean;
  reset: () => void;
  cancelTask: (id: string) => Promise<GenericTask>;
  retryTask: (id: string) => Promise<GenericTask>;
  pauseTask: (id: string) => Promise<GenericTask>;

  // ── Actions 12-17（21 新增跨 module）──
  getTasksByModule: (kind: TaskKind) => GenericTask[];
  batchCancelByModule: (kind: TaskKind) => Promise<BatchOperationResult>;
  pauseAllByModule: (kind: TaskKind) => Promise<BatchPauseAllResult>;
  setModuleFilter: (filter: ModuleFilter) => void;
  clearModuleTasks: (kind: TaskKind) => Promise<{ deleted: number }>;
  exportTaskReport: (kind: TaskKind, format: 'json' | 'csv') => Promise<string>;

  // ── Module-specific upsert（09/18 接入用）──
  upsertModelDownload: (task: Extract<GenericTask, { moduleKind: 'model' }>) => void;
  upsertDiagnosticCollect: (task: Extract<GenericTask, { moduleKind: 'diagnostic' }>) => void;
  upsertAssetProcess: (task: Extract<GenericTask, { moduleKind: 'asset' }>) => void;

  /** 仅供测试：设置错误态 */
  _setError: (error: string | null) => void;
}

const INITIAL_STATE = {
  tasks: new Map<string, GenericTask>(),
  loadStatus: 'idle' as TaskPlatformLoadStatus,
  error: null,
  lastFetchedAt: null,
  sseConnected: false,
};

// ============================================================================
// 工具函数
// ============================================================================

function cloneTasks(source: Map<string, GenericTask>): Map<string, GenericTask> {
  return new Map(source);
}

function applyPatch(task: GenericTask, patch: Partial<GenericTask>): GenericTask {
  // 保留 undefined 字段（部分更新语义）
  const result = { ...task };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) {
      (result as unknown as Record<string, unknown>)[key] = value;
    }
  }
  return result;
}

function currentStateForCheck(get: () => TaskPlatformState) {
  return {
    tasks: get().tasks,
    loadStatus: get().loadStatus,
    error: get().error,
  };
}

// ============================================================================
// Store 实现
// ============================================================================

export const useTaskPlatformStore = create<TaskPlatformState>()((set, get) => ({
  ...INITIAL_STATE,

  // ── 1. fetchTasks ──
  fetchTasks: async (params?: TaskPlatformFetchParams) => {
    const { loadStatus } = get();
    if (loadStatus === 'loading') {
      return { tasks: [], total: 0, hasMore: false };
    }
    set({ loadStatus: 'loading', error: null });
    try {
      const res = await taskPlatformApi.fetchTasks(params);
      const next = new Map<string, GenericTask>();
      for (const t of res.tasks) {
        const clean = sanitizeGenericTask(t);
        if (clean) next.set(clean.id, clean);
      }
      if (next.size > TASKS_MAX) {
        // eslint-disable-next-line no-console
        console.warn(`[taskPlatformStore] fetchTasks: ${next.size} > ${TASKS_MAX}, truncating`);
        const truncated = new Map<string, GenericTask>();
        let count = 0;
        for (const [id, t] of next) {
          if (count >= TASKS_MAX) break;
          truncated.set(id, t);
          count++;
        }
        set({
          tasks: truncated,
          loadStatus: 'ready',
          error: null,
          lastFetchedAt: new Date().toISOString(),
        });
        verifyTaskPlatformInvariants(currentStateForCheck(get));
      } else {
        set({
          tasks: next,
          loadStatus: 'ready',
          error: null,
          lastFetchedAt: new Date().toISOString(),
        });
        verifyTaskPlatformInvariants(currentStateForCheck(get));
      }
      return res;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      set({ loadStatus: 'error', error: message });
      throw err;
    }
  },

  // ── 2. upsertTask ──
  upsertTask: (task: GenericTask) => {
    const clean = sanitizeGenericTask(task);
    if (!clean) return;
    const next = cloneTasks(get().tasks);
    next.set(clean.id, clean);
    set({ tasks: next });
    verifyTaskPlatformInvariants(currentStateForCheck(get));
  },

  // ── 3. batchUpdate ──
  batchUpdate: (tasks: GenericTask[]) => {
    const next = cloneTasks(get().tasks);
    for (const t of tasks) {
      if (next.size >= TASKS_MAX) break;
      const clean = sanitizeGenericTask(t);
      if (clean) next.set(clean.id, clean);
    }
    set({ tasks: next });
    verifyTaskPlatformInvariants(currentStateForCheck(get));
  },

  // ── 4. optimisticUpdate ──
  optimisticUpdate: (id: string, patch: Partial<GenericTask>) => {
    const { tasks } = get();
    const existing = tasks.get(id);
    if (!existing) {
      // eslint-disable-next-line no-console
      console.warn(`[taskPlatformStore] optimisticUpdate: task ${id} not found`);
      return;
    }
    if (patch.status && patch.status !== existing.status) {
      if (!canTransition(existing.status, patch.status)) {
        // eslint-disable-next-line no-console
        console.warn(
          `[taskPlatformStore] optimisticUpdate: illegal transition ${existing.status} → ${patch.status}`,
        );
        return;
      }
    }
    const next = cloneTasks(tasks);
    next.set(id, applyPatch(existing, patch));
    set({ tasks: next });
  },

  // ── 5. rollbackUpdate ──
  rollbackUpdate: (id: string, snapshot: GenericTask) => {
    if (snapshot.id !== id) {
      throw new Error(
        `[taskPlatformStore] rollbackUpdate: snapshot.id (${snapshot.id}) !== id (${id})`,
      );
    }
    const next = cloneTasks(get().tasks);
    next.set(id, snapshot);
    set({ tasks: next });
  },

  // ── 6. setSseConnected ──
  setSseConnected: (connected: boolean) => {
    set({ sseConnected: connected });
  },

  // ── 7. clearCompleted ──
  clearCompleted: () => {
    const { tasks } = get();
    const next = new Map<string, GenericTask>();
    let removed = 0;
    for (const [id, t] of tasks) {
      if (t.status === 'completed' || t.status === 'cancelled') {
        removed++;
      } else {
        next.set(id, t);
      }
    }
    set({ tasks: next });
    return removed;
  },

  // ── 8. removeTask ──
  removeTask: (id: string) => {
    const { tasks } = get();
    if (!tasks.has(id)) return false;
    const next = cloneTasks(tasks);
    next.delete(id);
    set({ tasks: next });
    return true;
  },

  // ── 9. reset ──
  reset: () => {
    set({ ...INITIAL_STATE, tasks: new Map() });
  },

  // ── 10. cancelTask ──
  cancelTask: async (id: string) => {
    const { tasks } = get();
    const task = tasks.get(id);
    if (!task) {
      throw new Error(`[taskPlatformStore] cancelTask: task ${id} not found`);
    }
    // snapshot for rollback
    const snapshot = { ...task };

    // optimistic update to cancelling
    if (canTransition(task.status, 'cancelling')) {
      get().optimisticUpdate(id, { status: 'cancelling' });
    }

    try {
      const updated = await taskPlatformApi.cancelTask(id, task.moduleKind);
      const clean = sanitizeGenericTask(updated);
      if (clean) {
        get().upsertTask(clean);
      }
      return clean ?? updated;
    } catch (err) {
      get().rollbackUpdate(id, snapshot);
      throw err;
    }
  },

  // ── 11. retryTask ──
  retryTask: async (id: string) => {
    const { tasks } = get();
    const task = tasks.get(id);
    if (!task) {
      throw new Error(`[taskPlatformStore] retryTask: task ${id} not found`);
    }
    const snapshot = { ...task };
    if (canTransition(task.status, 'pending')) {
      get().optimisticUpdate(id, { status: 'pending' });
    }
    try {
      const updated = await taskPlatformApi.retryTask(id, task.moduleKind);
      const clean = sanitizeGenericTask(updated);
      if (clean) {
        get().upsertTask(clean);
      }
      return clean ?? updated;
    } catch (err) {
      get().rollbackUpdate(id, snapshot);
      throw err;
    }
  },

  // ── 12. pauseTask ──
  pauseTask: async (id: string) => {
    const { tasks } = get();
    const task = tasks.get(id);
    if (!task) {
      throw new Error(`[taskPlatformStore] pauseTask: task ${id} not found`);
    }
    const snapshot = { ...task };
    if (canTransition(task.status, 'paused')) {
      get().optimisticUpdate(id, { status: 'paused' });
    }
    try {
      const updated = await taskPlatformApi.pauseTask(id, task.moduleKind);
      const clean = sanitizeGenericTask(updated);
      if (clean) {
        get().upsertTask(clean);
      }
      return clean ?? updated;
    } catch (err) {
      get().rollbackUpdate(id, snapshot);
      throw err;
    }
  },

  // ═══════ 21 新增跨 module actions ═══════

  // ── 13. getTasksByModule ──
  getTasksByModule: (kind: TaskKind) => {
    if (!isValidTaskKind(kind)) return [];
    const result: GenericTask[] = [];
    for (const t of get().tasks.values()) {
      if (t.moduleKind === kind) result.push(t);
    }
    return result;
  },

  // ── 14. batchCancelByModule ──
  batchCancelByModule: async (kind: TaskKind) => {
    if (!isValidTaskKind(kind)) {
      throw new Error(`[taskPlatformStore] batchCancelByModule: invalid moduleKind ${kind}`);
    }
    return await taskPlatformApi.batchCancelByModule(kind);
  },

  // ── 15. pauseAllByModule ──
  pauseAllByModule: async (kind: TaskKind) => {
    if (!isValidTaskKind(kind)) {
      throw new Error(`[taskPlatformStore] pauseAllByModule: invalid moduleKind ${kind}`);
    }
    return await taskPlatformApi.pauseAllByModule(kind);
  },

  // ── 16. setModuleFilter ──
  setModuleFilter: (filter: ModuleFilter) => {
    // 透传到 useTaskPlatformSortStore（持久化偏好）
    // 动态 import 避免循环依赖
    import('./taskPlatformSortStore').then(({ useTaskPlatformSortStore }) => {
      if (filter.viewMode !== undefined) useTaskPlatformSortStore.getState().setViewMode(filter.viewMode);
      if (filter.moduleKind !== undefined) useTaskPlatformSortStore.getState().setModule(filter.moduleKind);
    });
  },

  // ── 17. clearModuleTasks ──
  clearModuleTasks: async (kind: TaskKind) => {
    if (!isValidTaskKind(kind)) {
      throw new Error(`[taskPlatformStore] clearModuleTasks: invalid moduleKind ${kind}`);
    }
    const result = await taskPlatformApi.clearModuleTasks(kind);
    // 本地同步删除
    const { tasks } = get();
    const next = new Map<string, GenericTask>();
    for (const [id, t] of tasks) {
      if (t.moduleKind !== kind) next.set(id, t);
    }
    set({ tasks: next });
    return result;
  },

  // ── 18. exportTaskReport ──
  exportTaskReport: async (kind: TaskKind, format: 'json' | 'csv') => {
    if (!isValidTaskKind(kind)) {
      throw new Error(`[taskPlatformStore] exportTaskReport: invalid moduleKind ${kind}`);
    }
    return await taskPlatformApi.exportTaskReport(kind, format);
  },

  // ═══════ Module-specific upsert actions（09/18 接入用）═══════

  upsertModelDownload: (task) => {
    if (task.moduleKind !== 'model') {
      // eslint-disable-next-line no-console
      console.warn('[taskPlatformStore] upsertModelDownload: task.moduleKind !== "model"', task);
      return;
    }
    get().upsertTask(task);
  },

  upsertDiagnosticCollect: (task) => {
    if (task.moduleKind !== 'diagnostic') {
      // eslint-disable-next-line no-console
      console.warn('[taskPlatformStore] upsertDiagnosticCollect: task.moduleKind !== "diagnostic"', task);
      return;
    }
    get().upsertTask(task);
  },

  upsertAssetProcess: (task) => {
    if (task.moduleKind !== 'asset') {
      // eslint-disable-next-line no-console
      console.warn('[taskPlatformStore] upsertAssetProcess: task.moduleKind !== "asset"', task);
      return;
    }
    get().upsertTask(task);
  },

  // ── 仅供测试 ──
  _setError: (error: string | null) => {
    if (error) {
      set({ error, loadStatus: 'error' });
    } else {
      set({ error: null });
    }
  },
}));

// ============================================================================
// Selectors
// ============================================================================

export const selectTasks = (state: TaskPlatformState) => state.tasks;
export const selectLoadStatus = (state: TaskPlatformState) => state.loadStatus;
export const selectError = (state: TaskPlatformState) => state.error;
export const selectSseConnected = (state: TaskPlatformState) => state.sseConnected;
export const selectTaskById = (id: string) => (state: TaskPlatformState) => state.tasks.get(id);
export const selectTasksCount = (state: TaskPlatformState) => state.tasks.size;
export const selectTasksByModule = (kind: TaskKind) => (state: TaskPlatformState) => {
  const result: GenericTask[] = [];
  for (const t of state.tasks.values()) {
    if (t.moduleKind === kind) result.push(t);
  }
  return result;
};
