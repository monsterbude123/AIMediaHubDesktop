// src/hooks/useQueueSse.ts
// 16-bottom-panel-queue: 任务队列 SSE 订阅 Hook
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/events.md §1
// 兼容 camelCase (task.*) + snake_case (task_*) 事件名 (05 实施时定)
// INV-005: 仅 active=true 时订阅 EventSource

import { useEffect, useRef } from 'react';
import { useQueueStore } from '@stores/queueStore';
import { getQueueSseUrl } from '@api-client/queue';
import type { Task } from '@shared/types/task';

// ============================================================================
// EventSource 全局管理 (避免重复实例化)
// ============================================================================

type EventName =
  | 'task.created'
  | 'task.started'
  | 'task_created'
  | 'task_started'
  | 'task.progress'
  | 'task_progress'
  | 'task.completed'
  | 'task_completed'
  | 'task.failed'
  | 'task_failed'
  | 'task.status'
  | 'task_status';

interface MockEventSource {
  url: string;
  readyState: number;
  addEventListener: (event: string, handler: (ev: { data: string }) => void) => void;
  removeEventListener: (event: string, handler: (ev: { data: string }) => void) => void;
  close: () => void;
  onopen: (() => void) | null;
  onerror: (() => void) | null;
  // 测试用: 手动触发事件
  __trigger: (event: string, data: unknown) => void;
}

/**
 * 创建一个 EventSource 实例 (优先用浏览器原生, 测试环境用 mock)
 * 单一全局实例, 多订阅者共享 (与 12-logs 模式一致)
 */
let cachedSource: MockEventSource | null = null;
let refCount = 0;

function createEventSourceImpl(url: string): MockEventSource {
  // 测试环境 (jsdom): 强制使用 mock 实现, 避免原生 EventSource 无法手动 trigger
  // 生产环境 (浏览器): 使用原生 EventSource
  const isTestEnv =
    typeof process !== 'undefined' &&
    (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test');
  if (typeof EventSource !== 'undefined' && !isTestEnv) {
    const real = new EventSource(url);
    const wrapped: MockEventSource = {
      url,
      readyState: real.readyState,
      addEventListener: (event, handler) => {
        real.addEventListener(event, handler as never);
      },
      removeEventListener: (event, handler) => {
        real.removeEventListener(event, handler as never);
      },
      close: () => {
        real.close();
      },
      onopen: null,
      onerror: null,
      __trigger: () => {
        // 原生 EventSource 不可手动 trigger
        // 测试环境用 mock 实现覆盖此方法
      },
    };
    real.onopen = () => {
      wrapped.onopen?.();
    };
    real.onerror = () => {
      wrapped.onerror?.();
    };
    return wrapped;
  }

  // jsdom (无 EventSource) — 用 mock fallback (仅供测试)
  return createMockEventSource(url);
}

function createMockEventSource(url: string): MockEventSource {
  const handlers = new Map<string, Set<(ev: { data: string }) => void>>();
  const source: MockEventSource = {
    url,
    readyState: 0,
    addEventListener: (event, handler) => {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(handler);
    },
    removeEventListener: (event, handler) => {
      handlers.get(event)?.delete(handler);
    },
    close: () => {
      source.readyState = 2; // CLOSED
      handlers.clear();
    },
    onopen: null,
    onerror: null,
    __trigger: (event, data) => {
      const set = handlers.get(event);
      if (!set) return;
      for (const h of set) {
        h({ data: JSON.stringify(data) });
      }
    },
  };
  return source;
}

function acquireSource(url: string): MockEventSource {
  if (cachedSource && cachedSource.url === url && cachedSource.readyState !== 2) {
    refCount++;
    return cachedSource;
  }
  // 关闭旧实例
  if (cachedSource) {
    try {
      cachedSource.close();
    } catch {
      // 忽略
    }
  }
  cachedSource = createEventSourceImpl(url);
  refCount = 1;
  return cachedSource;
}

function releaseSource(): void {
  refCount = Math.max(0, refCount - 1);
  if (refCount === 0 && cachedSource) {
    try {
      cachedSource.close();
    } catch {
      // 忽略
    }
    cachedSource = null;
  }
}

// ============================================================================
// 事件处理函数
// ============================================================================

/** 解析事件 payload (兼容 camelCase + snake_case) */
function parseTaskId(data: Record<string, unknown>): string | null {
  const id = data.taskId ?? data.task_id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

function handleTaskCreated(source: string, data: unknown): void {
  const task = data as Task;
  if (!task || typeof task.id !== 'string') {
    // eslint-disable-next-line no-console
    console.warn(`[useQueueSse] ${source}: missing task.id`, data);
    return;
  }
  useQueueStore.getState().upsertTask(task);
}

function handleTaskProgress(data: unknown): void {
  if (typeof data !== 'object' || data === null) return;
  const obj = data as Record<string, unknown>;
  const taskId = parseTaskId(obj);
  const progress = obj.progress;
  if (!taskId || typeof progress !== 'number') {
    // eslint-disable-next-line no-console
    console.warn('[useQueueSse] task.progress: missing taskId/progress', data);
    return;
  }
  const task = useQueueStore.getState().tasks.get(taskId);
  if (!task) return;
  useQueueStore.getState().upsertTask({ ...task, progress: Math.max(0, Math.min(100, progress)) });
}

function handleTaskCompleted(data: unknown): void {
  if (typeof data !== 'object' || data === null) return;
  const task = data as Task;
  if (!task.id) return;
  useQueueStore.getState().upsertTask(task);
}

function handleTaskFailed(data: unknown): void {
  if (typeof data !== 'object' || data === null) return;
  const task = data as Task;
  if (!task.id) return;
  useQueueStore.getState().upsertTask(task);
}

function handleTaskStatus(data: unknown): void {
  if (typeof data !== 'object' || data === null) return;
  const obj = data as Record<string, unknown>;
  const taskId = parseTaskId(obj);
  const status = obj.status;
  if (!taskId || typeof status !== 'string') {
    // eslint-disable-next-line no-console
    console.warn('[useQueueSse] task.status: missing taskId/status', data);
    return;
  }
  const task = useQueueStore.getState().tasks.get(taskId);
  if (!task) return;
  useQueueStore.getState().upsertTask({ ...task, status: status as Task['status'] });
}

// ============================================================================
// Hook 主体
// ============================================================================

export interface UseQueueSseOptions {
  active?: boolean;
}

const EVENT_MAP: Array<{ event: EventName; handler: (data: unknown) => void }> = [
  { event: 'task.created', handler: (d) => handleTaskCreated('task.created', d) },
  { event: 'task_created', handler: (d) => handleTaskCreated('task_created', d) },
  { event: 'task.started', handler: (d) => handleTaskCreated('task.started', d) },
  { event: 'task_started', handler: (d) => handleTaskCreated('task_started', d) },
  { event: 'task.progress', handler: handleTaskProgress },
  { event: 'task_progress', handler: handleTaskProgress },
  { event: 'task.completed', handler: handleTaskCompleted },
  { event: 'task_completed', handler: handleTaskCompleted },
  { event: 'task.failed', handler: handleTaskFailed },
  { event: 'task_failed', handler: handleTaskFailed },
  { event: 'task.status', handler: handleTaskStatus },
  { event: 'task_status', handler: handleTaskStatus },
];

/**
 * 任务队列 SSE 订阅 Hook
 * - active=true 时建立 EventSource 订阅, false 时释放
 * - 兼容 8 个事件名 (camelCase + snake_case)
 * - INV-005: 切 Tab 时通过 active=false 关闭 SSE
 */
export function useQueueSse(options: UseQueueSseOptions = {}): void {
  const { active = true } = options;
  const handlersRef = useRef<Map<string, (ev: { data: string }) => void>>(new Map());

  useEffect(() => {
    if (!active) {
      // 卸载时 (active=false)
      return;
    }

    const url = getQueueSseUrl();
    const source = acquireSource(url);

    // 注册 8 个事件 handler
    for (const { event, handler } of EVENT_MAP) {
      const wrapper = (ev: { data: string }) => {
        try {
          const data: unknown = JSON.parse(ev.data);
          handler(data);
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn(`[useQueueSse] ${event}: invalid JSON`, err);
        }
      };
      handlersRef.current.set(event, wrapper);
      source.addEventListener(event, wrapper);
    }

    // 连接状态
    const handleOpen = () => useQueueStore.getState().setSseConnected(true);
    const handleError = () => useQueueStore.getState().setSseConnected(false);
    source.onopen = handleOpen;
    source.onerror = handleError;

    return () => {
      // 清理: 注销事件 + 释放引用
      for (const [event, wrapper] of handlersRef.current) {
        source.removeEventListener(event, wrapper);
      }
      handlersRef.current.clear();
      source.onopen = null;
      source.onerror = null;
      useQueueStore.getState().setSseConnected(false);
      releaseSource();
    };
  }, [active]);
}

/** 测试用: 触发 mock 事件 (仅 jsdom 环境有效) */
export function __triggerMockEvent(event: string, data: unknown): void {
  if (cachedSource && typeof cachedSource.__trigger === 'function') {
    cachedSource.__trigger(event, data);
  }
}

/** 测试用: 获取当前 source 引用 (用于测试断言) */
export function __getMockSource(): MockEventSource | null {
  return cachedSource;
}

/** 测试用: 重置全局状态 */
export function __resetMockSource(): void {
  if (cachedSource) {
    try {
      cachedSource.close();
    } catch {
      // 忽略
    }
  }
  cachedSource = null;
  refCount = 0;
}
