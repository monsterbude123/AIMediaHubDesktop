// src/hooks/useTaskPlatformSse.ts
// 21-queue-platform: 多模块 SSE 订阅 Hook（32 事件 + EVENT_ALIAS 桥接）
// Authority: docs/specs/changes/21-queue-platform/contracts/events.md §1
// 复用 16 useQueueSse 模式（mock EventSource + 单实例共享 + 32 事件订阅）
// 21 扩展: 8 事件 → 32 事件 (4 module × 8)

import { useEffect, useRef } from 'react';
import { useTaskPlatformStore } from '@stores/taskPlatformStore';
import { getTaskPlatformSseUrl } from '@api-client/taskPlatform';
import type { GenericTask, TaskKind } from '@shared/queue/types';
import { CAMEL_CASE_EVENTS, resolveEventAlias, eventBelongsToModule } from '@shared/queue/eventAliases';
import { sanitizeGenericTask } from '@shared/queue/validators';

// ============================================================================
// EventSource 全局管理
// ============================================================================

interface MockEventSource {
  url: string;
  readyState: number;
  addEventListener: (event: string, handler: (ev: { data: string }) => void) => void;
  removeEventListener: (event: string, handler: (ev: { data: string }) => void) => void;
  close: () => void;
  onopen: (() => void) | null;
  onerror: (() => void) | null;
  __trigger: (event: string, data: unknown) => void;
}

let cachedSource: MockEventSource | null = null;
let refCount = 0;

function isTestEnv(): boolean {
  return (
    typeof process !== 'undefined' &&
    (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test')
  );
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
      source.readyState = 2;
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

function createEventSourceImpl(url: string): MockEventSource {
  if (typeof EventSource !== 'undefined' && !isTestEnv()) {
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
      close: () => real.close(),
      onopen: null,
      onerror: null,
      __trigger: () => {
        // 原生 EventSource 不可手动 trigger
      },
    };
    real.onopen = () => wrapped.onopen?.();
    real.onerror = () => wrapped.onerror?.();
    return wrapped;
  }
  return createMockEventSource(url);
}

function acquireSource(url: string): MockEventSource {
  if (cachedSource && cachedSource.url === url && cachedSource.readyState !== 2) {
    refCount++;
    return cachedSource;
  }
  if (cachedSource) {
    try { cachedSource.close(); } catch { /* ignore */ }
  }
  cachedSource = createEventSourceImpl(url);
  refCount = 1;
  return cachedSource;
}

function releaseSource(): void {
  refCount = Math.max(0, refCount - 1);
  if (refCount === 0 && cachedSource) {
    try { cachedSource.close(); } catch { /* ignore */ }
    cachedSource = null;
  }
}

// ============================================================================
// 事件处理：按 module 分发
// ============================================================================

/** 解析 taskId 字段（兼容 camelCase + snake_case）*/
function parseTaskId(data: Record<string, unknown>): string | null {
  const id = data.taskId ?? data.task_id ?? data.id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/** 通用 upsert 处理器（适用于 task.* / model.* / asset.* / diagnostic.*）*/
function handleTaskUpsert(data: unknown, expectedModule: TaskKind | null): void {
  if (typeof data !== 'object' || data === null) return;
  const task = sanitizeGenericTask(data);
  if (!task) {
    // eslint-disable-next-line no-console
    console.warn('[useTaskPlatformSse] invalid task payload', data);
    return;
  }
  if (expectedModule && task.moduleKind !== expectedModule) {
    // eslint-disable-next-line no-console
    console.warn(
      `[useTaskPlatformSse] moduleKind mismatch: expected ${expectedModule}, got ${task.moduleKind}`,
    );
    return;
  }
  useTaskPlatformStore.getState().upsertTask(task);
}

function handleProgress(data: unknown): void {
  if (typeof data !== 'object' || data === null) return;
  const obj = data as Record<string, unknown>;
  const taskId = parseTaskId(obj);
  const progress = obj.progress;
  if (!taskId || typeof progress !== 'number') return;
  const task = useTaskPlatformStore.getState().tasks.get(taskId);
  if (!task) return;
  const clamped = Math.max(0, Math.min(100, progress));
  useTaskPlatformStore.getState().upsertTask({ ...task, progress: clamped });
}

function handleStatus(data: unknown): void {
  if (typeof data !== 'object' || data === null) return;
  const obj = data as Record<string, unknown>;
  const taskId = parseTaskId(obj);
  const status = obj.status;
  if (!taskId || typeof status !== 'string') return;
  const task = useTaskPlatformStore.getState().tasks.get(taskId);
  if (!task) return;
  useTaskPlatformStore.getState().upsertTask({ ...task, status: status as GenericTask['status'] });
}

function handleBatch(data: unknown, expectedModule: TaskKind | null): void {
  if (typeof data !== 'object' || data === null) return;
  const obj = data as Record<string, unknown>;
  const tasks = (obj.tasks ?? obj) as unknown;
  if (!Array.isArray(tasks)) return;
  const sanitized: GenericTask[] = [];
  for (const t of tasks) {
    const clean = sanitizeGenericTask(t);
    if (clean && (!expectedModule || clean.moduleKind === expectedModule)) {
      sanitized.push(clean);
    }
  }
  if (sanitized.length > 0) {
    useTaskPlatformStore.getState().batchUpdate(sanitized);
  }
}

// ============================================================================
// 32 事件订阅表（camelCase + snake_case 双格式 = 64 种监听）
// ============================================================================

const TASK_EVENTS = [
  'task.created', 'task_created',
  'task.progress', 'task_progress',
  'task.status', 'task_status',
  'task.completed', 'task_completed',
  'task.failed', 'task_failed',
  'task.cancelled', 'task_cancelled',
  'task.paused', 'task_paused',
  'task.batch-update', 'task_batch',
];

const MODEL_EVENTS = [
  'model.download-started', 'model_download_started',
  'model.download-progress', 'model_download_progress',
  'model.download-completed', 'model_download_completed',
  'model.download-failed', 'model_download_failed',
  'model.download-paused', 'model_download_paused',
  'model.download-resumed', 'model_download_resumed',
  'model.download-batch', 'model_download_batch',
  'model.verify-checksum', 'model_verify_checksum',
];

const ASSET_EVENTS = [
  'asset.scan-started', 'asset_scan_started',
  'asset.scan-progress', 'asset_scan_progress',
  'asset.scan-completed', 'asset_scan_completed',
  'asset.scan-failed', 'asset_scan_failed',
  'asset.thumbnail-progress', 'asset_thumbnail_progress',
  'asset.hash-completed', 'asset_hash_completed',
  'asset.batch', 'asset_batch',
  'asset.verify', 'asset_verify',
];

const DIAGNOSTIC_EVENTS = [
  'diagnostic.collect-started', 'diagnostic_collect_started',
  'diagnostic.collect-progress', 'diagnostic_collect_progress',
  'diagnostic.collect-completed', 'diagnostic_collect_completed',
  'diagnostic.collect-failed', 'diagnostic_collect_failed',
  'diagnostic.export-started', 'diagnostic_export_started',
  'diagnostic.export-progress', 'diagnostic_export_progress',
  'diagnostic.export-completed', 'diagnostic_export_completed',
  'diagnostic.batch', 'diagnostic_batch',
];

const ALL_EVENTS = [...TASK_EVENTS, ...MODEL_EVENTS, ...ASSET_EVENTS, ...DIAGNOSTIC_EVENTS];

/** 判断事件是 progress / status / batch / upsert 中的哪一类 */
function classifyEvent(event: string): 'upsert' | 'progress' | 'status' | 'batch' {
  // ponytail: 21 事件使用 3 种分隔符 — `.` / `_` / `-`
  // 例: task.created, task_created, model.download-progress
  if (/[._-]progress$/.test(event)) return 'progress';
  if (/[._-]status$/.test(event)) return 'status';
  if (event.includes('.batch') || event.includes('_batch') || event.endsWith('-batch')) return 'batch';
  return 'upsert';
}

/** 从事件名提取 moduleKind */
function moduleOfEvent(event: string): TaskKind | null {
  const camel = resolveEventAlias(event) ?? event;
  return eventBelongsToModule(camel, 'task') ? 'task' :
         eventBelongsToModule(camel, 'model') ? 'model' :
         eventBelongsToModule(camel, 'asset') ? 'asset' :
         eventBelongsToModule(camel, 'diagnostic') ? 'diagnostic' : null;
}

// ============================================================================
// Hook
// ============================================================================

export interface UseTaskPlatformSseOptions {
  active?: boolean;
  /** 按 moduleKind 过滤订阅（默认全订阅）*/
  modules?: TaskKind[] | 'all';
}

/**
 * 任务平台 SSE 订阅 Hook
 * - active=true 时建立 EventSource 订阅, false 时释放
 * - 32 事件订阅 + 32 snake_case 别名 = 64 种监听格式
 * - INV-005: 切 Tab 时通过 active=false 关闭 SSE
 * - 跨 module 隔离: moduleKind 不匹配的事件被丢弃
 */
export function useTaskPlatformSse(options: UseTaskPlatformSseOptions = {}): void {
  const { active = true, modules = 'all' } = options;
  const handlersRef = useRef<Map<string, (ev: { data: string }) => void>>(new Map());

  useEffect(() => {
    if (!active) {
      return;
    }

    const url = getTaskPlatformSseUrl();
    const source = acquireSource(url);

    // 计算要订阅的事件集
    const eventsToSubscribe = ALL_EVENTS.filter((event) => {
      if (modules === 'all') return true;
      const kind = moduleOfEvent(event);
      return kind !== null && modules.includes(kind);
    });

    for (const event of eventsToSubscribe) {
      const kind = moduleOfEvent(event);
      const classification = classifyEvent(event);

      const wrapper = (ev: { data: string }) => {
        try {
          const data: unknown = JSON.parse(ev.data);

          switch (classification) {
            case 'upsert':
              handleTaskUpsert(data, kind);
              break;
            case 'progress':
              handleProgress(data);
              break;
            case 'status':
              handleStatus(data);
              break;
            case 'batch':
              handleBatch(data, kind);
              break;
          }
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn(`[useTaskPlatformSse] ${event}: invalid JSON`, err);
        }
      };

      handlersRef.current.set(event, wrapper);
      source.addEventListener(event, wrapper);
    }

    // 连接状态
    const handleOpen = () => useTaskPlatformStore.getState().setSseConnected(true);
    const handleError = () => useTaskPlatformStore.getState().setSseConnected(false);
    source.onopen = handleOpen;
    source.onerror = handleError;

    return () => {
      for (const [event, wrapper] of handlersRef.current) {
        source.removeEventListener(event, wrapper);
      }
      handlersRef.current.clear();
      source.onopen = null;
      source.onerror = null;
      useTaskPlatformStore.getState().setSseConnected(false);
      releaseSource();
    };
  }, [active, modules === 'all' ? 'all' : modules.slice().sort().join(',')]);
}

// ============================================================================
// 测试辅助
// ============================================================================

export function __triggerTaskPlatformMockEvent(event: string, data: unknown): void {
  if (cachedSource && typeof cachedSource.__trigger === 'function') {
    cachedSource.__trigger(event, data);
  }
}

export function __getTaskPlatformMockSource(): MockEventSource | null {
  return cachedSource;
}

export function __resetTaskPlatformMockSource(): void {
  if (cachedSource) {
    try { cachedSource.close(); } catch { /* ignore */ }
  }
  cachedSource = null;
  refCount = 0;
}

/** 导出 32 事件常量（用于测试）*/
export { CAMEL_CASE_EVENTS };
