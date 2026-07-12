// src/stores/queueStore.ts
// 16-bottom-panel-queue: 任务列表 Zustand Store (业务态)
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/domain-models.md §2
// ADR-020: 业务态 + 偏好态拆分, queueStore 仅存运行时数据, 不持久化
// 11 invariants: domain-models.md §2.5 (I1-I7)

import { create } from 'zustand';
import type { Task, TaskStatus } from '@shared/types/task';
import { isValidTaskStatus, clampProgress, isValidProgress } from '@shared/validators/task';
import { canTransition } from '@shared/validators/taskStateMachine';
import { verifyQueueInvariants } from '@shared/validators/queueInvariants';
import { queueApi } from '@api-client/queue';
import type { FetchTasksParams, FetchTasksResponse } from '@api-client/queue';

export type QueueLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

/** tasks Map 上限 (spec §2.5 I4) */
export const TASKS_MAX = 200;

export interface QueueState {
  // ── 数据 ──
  tasks: Map<string, Task>;
  loadStatus: QueueLoadStatus;
  error: string | null;
  lastFetchedAt: string | null;
  sseConnected: boolean;

  // ── Actions ──
  fetchTasks: (params?: FetchTasksParams) => Promise<FetchTasksResponse>;
  upsertTask: (task: Task) => void;
  batchUpdate: (tasks: Task[]) => void;
  optimisticUpdate: (id: string, patch: Partial<Task>) => void;
  rollbackUpdate: (id: string, snapshot: Task) => void;
  setSseConnected: (connected: boolean) => void;
  clearCompleted: () => number;
  removeTask: (id: string) => boolean;
  reset: () => void;
  /** 仅供测试: 设置错误态 */
  _setError: (error: string | null) => void;
}

const INITIAL_STATE = {
  tasks: new Map<string, Task>(),
  loadStatus: 'idle' as QueueLoadStatus,
  error: null,
  lastFetchedAt: null,
  sseConnected: false,
};

/** 工具: 创建新 Map (Zustand 不可变更新) */
function cloneTasks(source: Map<string, Task>): Map<string, Task> {
  return new Map(source);
}

/** 工具: 应用 patch 到 task, 保留 undefined 字段 */
function applyPatch(task: Task, patch: Partial<Task>): Task {
  const result: Task = { ...task };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) {
      (result as unknown as Record<string, unknown>)[key] = value;
    }
  }
  return result;
}

/** 工具: 校验 + clamp Task 字段 (防御性) */
function sanitizeTask(task: Task): Task | null {
  if (!task || typeof task.id !== 'string' || task.id.length === 0) {
    // eslint-disable-next-line no-console
    console.warn('[queueStore] upsertTask: missing id', task);
    return null;
  }
  if (!isValidTaskStatus(task.status)) {
    // eslint-disable-next-line no-console
    console.warn('[queueStore] upsertTask: invalid status', task.status);
    return null;
  }
  if (!isValidProgress(task.progress)) {
    task = { ...task, progress: clampProgress(task.progress) };
  }
  return task;
}

export const useQueueStore = create<QueueState>()((set, get) => ({
  ...INITIAL_STATE,

  fetchTasks: async (params?: FetchTasksParams) => {
    const { loadStatus } = get();
    if (loadStatus === 'loading') {
      // INV: 防止并发 fetch, 直接返回空结果
      return { tasks: [], total: 0, hasMore: false };
    }
    set({ loadStatus: 'loading', error: null });
    try {
      const res = await queueApi.fetchTasks(params);
      const next = new Map<string, Task>();
      for (const t of res.tasks) {
        const clean = sanitizeTask(t);
        if (clean) next.set(clean.id, clean);
      }
      // I4: 上限保护
      if (next.size > TASKS_MAX) {
        // eslint-disable-next-line no-console
        console.warn(`[queueStore] fetchTasks: ${next.size} > ${TASKS_MAX}, truncating`);
        const truncated = new Map<string, Task>();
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
        verifyQueueInvariants({ tasks: truncated, loadStatus: 'ready', error: null });
      } else {
        set({
          tasks: next,
          loadStatus: 'ready',
          error: null,
          lastFetchedAt: new Date().toISOString(),
        });
        verifyQueueInvariants({ tasks: next, loadStatus: 'ready', error: null });
      }
      return res;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      set({ loadStatus: 'error', error: message });
      throw err;
    }
  },

  upsertTask: (task: Task) => {
    const clean = sanitizeTask(task);
    if (!clean) return;
    const next = cloneTasks(get().tasks);
    next.set(clean.id, clean);
    set({ tasks: next });
    verifyQueueInvariants({ tasks: next, loadStatus: get().loadStatus, error: get().error });
  },

  batchUpdate: (tasks: Task[]) => {
    if (tasks.length > TASKS_MAX) {
      // eslint-disable-next-line no-console
      console.warn(
        `[queueStore] batchUpdate: ${tasks.length} > ${TASKS_MAX}, truncating`,
      );
    }
    const next = cloneTasks(get().tasks);
    for (const t of tasks) {
      if (next.size >= TASKS_MAX) break;
      const clean = sanitizeTask(t);
      if (clean) next.set(clean.id, clean);
    }
    set({ tasks: next });
    verifyQueueInvariants({ tasks: next, loadStatus: get().loadStatus, error: get().error });
  },

  optimisticUpdate: (id: string, patch: Partial<Task>) => {
    const { tasks } = get();
    const existing = tasks.get(id);
    if (!existing) {
      // eslint-disable-next-line no-console
      console.warn(`[queueStore] optimisticUpdate: task ${id} not found`);
      return;
    }
    // 校验 status 转换合法性 (I7 + 状态机约束)
    if (patch.status && patch.status !== existing.status) {
      if (!isValidTaskStatus(patch.status)) {
        // eslint-disable-next-line no-console
        console.warn(`[queueStore] optimisticUpdate: invalid status ${patch.status}`);
        return;
      }
      if (!canTransition(existing.status, patch.status)) {
        // eslint-disable-next-line no-console
        console.warn(
          `[queueStore] optimisticUpdate: illegal transition ${existing.status} → ${patch.status}`,
        );
        return;
      }
    }
    const next = cloneTasks(tasks);
    next.set(id, applyPatch(existing, patch));
    set({ tasks: next });
  },

  rollbackUpdate: (id: string, snapshot: Task) => {
    if (snapshot.id !== id) {
      throw new Error(
        `[queueStore] rollbackUpdate: snapshot.id (${snapshot.id}) !== id (${id})`,
      );
    }
    const next = cloneTasks(get().tasks);
    next.set(id, snapshot);
    set({ tasks: next });
  },

  setSseConnected: (connected: boolean) => {
    set({ sseConnected: connected });
  },

  clearCompleted: () => {
    const { tasks } = get();
    const next = new Map<string, Task>();
    let removed = 0;
    for (const [id, t] of tasks) {
      if (t.status === 'completed') {
        removed++;
      } else {
        next.set(id, t);
      }
    }
    set({ tasks: next });
    return removed;
  },

  removeTask: (id: string) => {
    const { tasks } = get();
    if (!tasks.has(id)) return false;
    const next = cloneTasks(tasks);
    next.delete(id);
    set({ tasks: next });
    return true;
  },

  reset: () => {
    set({ ...INITIAL_STATE, tasks: new Map() });
  },

  _setError: (error: string | null) => {
    if (error) {
      set({ error, loadStatus: 'error' });
    } else {
      set({ error: null });
    }
  },
}));

// ── Selectors ──
export const selectTasks = (state: QueueState) => state.tasks;
export const selectLoadStatus = (state: QueueState) => state.loadStatus;
export const selectError = (state: QueueState) => state.error;
export const selectSseConnected = (state: QueueState) => state.sseConnected;
export const selectTaskById = (id: string) => (state: QueueState) => state.tasks.get(id);
export const selectTasksCount = (state: QueueState) => state.tasks.size;
