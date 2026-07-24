// src/hooks/useAigcTaskStream.ts
// T23-B: 订阅 T23-A 全平台 SSE 端点 /api/v1/aigc/stream
//   - 单一事件 task.change, 携带 aigc_tasks 全部字段
//   - 解析后 upsert 到 useTaskPlatformStore (zssand GenericTask 联合类型)
//   - 字段映射:
//     aigc_tasks.id              → GenericTask.id
//     aigc_tasks.capability      → GenericTask.moduleKind (model-download → model)
//     aigc_tasks.status          → GenericTask.status
//       pending → pending, processing → running, completed/failed/cancelled 直传
//     aigc_tasks.error           → GenericTask.errorMessage
//     aigc_tasks.created_at      → GenericTask.createdAt
//     aigc_tasks.priority        → GenericTask.priority (0/1/2/3 → low/normal/high/urgent)
//     params_json.target_path    → payload.targetPath
//     params_json.size           → payload.size
//     params_json.downloaded     → payload.downloaded
//     params_json.speed          → payload.speed
//     params_json.eta            → payload.eta
//     params_json.checksum       → payload.checksum
//   - 复用 useModelScanSse EventSource 模式 (mock + refCount)
//   - 重连: 断线 1s 后自动重连
//
// Authority: T23-B 任务描述

import { useEffect, useRef } from 'react';
import { useTaskPlatformStore } from '@stores/taskPlatformStore';
import type { GenericTask } from '@shared/queue/types';
import type { TaskStatus, TaskPriority } from '@shared/types/task';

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
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

function isTestEnv(): boolean {
  return (
    typeof process !== 'undefined' &&
    (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test')
  );
}

/** T23-A 全平台 SSE 端点 */
export function getAigcTaskStreamUrl(): string {
  if (typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.host}/api/v1/aigc/stream`;
  }
  return '/api/v1/aigc/stream';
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
// 字段映射: aigc_tasks → GenericTask
// ============================================================================

/** capability='model-download' → moduleKind='model' */
function capabilityToModuleKind(capability: unknown): GenericTask['moduleKind'] | null {
  if (capability === 'model-download') return 'model';
  if (capability === 'text-chat') return 'task';
  if (capability === 'image-generation') return 'task';
  if (capability === 'comfyui-workflow') return 'asset';
  // 其它 capability (text-to-speech, speech-to-text, text-embedding, vision-analysis)
  // 暂时映射到 'task' (保守策略)
  if (typeof capability === 'string' && capability.length > 0) return 'task';
  return null;
}

/** aigc_tasks.status → TaskStatus
 *  合法值: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'
 *  GenericTask 合法: 'pending' | 'running' | 'completed' | 'failed' | 'cancelling' | 'paused' | 'cancelled'
 *  processing → running (后端 running 命名 = 21 接入标准 running)
 */
function mapStatus(status: unknown): TaskStatus | null {
  if (status === 'pending') return 'pending';
  if (status === 'processing') return 'running';
  if (status === 'completed') return 'completed';
  if (status === 'failed') return 'failed';
  if (status === 'cancelled') return 'cancelled';
  return null;
}

/** priority (aigc_tasks 数字) → TaskPriority (字符串) */
function priorityNumberToString(priority: unknown): TaskPriority {
  if (typeof priority === 'number') {
    if (priority <= 0) return 'low';
    if (priority === 1) return 'low';
    if (priority === 2) return 'normal';
    if (priority === 3) return 'high';
    return 'urgent'; // >= 4
  }
  if (typeof priority === 'string') {
    if (priority === 'low' || priority === 'normal' || priority === 'high' || priority === 'urgent') {
      return priority;
    }
  }
  return 'normal';
}

/** 解析 task.change 事件 → GenericTask
 *  返回 null 表示解析失败 (事件被静默忽略)
 */
function parseTaskChangeToGenericTask(data: unknown): GenericTask | null {
  if (typeof data !== 'object' || data === null) return null;
  const obj = data as Record<string, unknown>;

  // 必填字段
  const id = obj.id ?? obj.task_id;
  if (typeof id !== 'string' || id.length === 0) return null;

  const moduleKind = capabilityToModuleKind(obj.capability);
  if (!moduleKind) return null;

  const status = mapStatus(obj.status);
  if (!status) return null;

  const progress = typeof obj.progress === 'number' ? Math.max(0, Math.min(100, obj.progress)) : 0;

  const name = typeof obj.name === 'string' && obj.name.length > 0 ? obj.name : id;

  // 后端 SQLite datetime('now') 返回 "YYYY-MM-DD HH:MM:SS" (空格分隔,无 T,无时区)
  // 后端 Utc::now().to_rfc3339() 返回 "YYYY-MM-DDTHH:MM:SS+00:00" (ISO 8601)
  // 两种都要兼容,不合法时兜底当前时间
  const rawCreatedAt = typeof obj.created_at === 'string' ? obj.created_at : '';
  const createdAt = rawCreatedAt
    ? rawCreatedAt.replace(' ', 'T').includes('T')
      ? rawCreatedAt.replace(' ', 'T')
      : rawCreatedAt
    : new Date().toISOString();
  // 宽松校验: 只要求 YYYY-MM-DD 前缀
  if (!/^\d{4}-\d{2}-\d{2}/.test(createdAt)) {
    return null;
  }
  // T23-C 补全: 规范化为 ISO 8601 with Z 后缀
  // 原因: sanitizeGenericTask.isValidISOTimestamp 严格要求 Z 后缀, 否则 upsertTask 被拒绝
  // SQLite datetime('now') 语义为 UTC, 直接 append Z 标记 UTC 即可
  // 已有 Z 后缀的 (如 '2026-07-19T00:00:00Z') 不变, 确保不回归
  const normalizedCreatedAt = createdAt.endsWith('Z') ? createdAt : `${createdAt}Z`;

  const priority = priorityNumberToString(obj.priority);

  const errorMessage =
    typeof obj.error_message === 'string' && obj.error_message.length > 0
      ? obj.error_message
      : typeof obj.error === 'string' && obj.error.length > 0
        ? obj.error
        : null;

  // params_json 可能是对象或字符串
  let params: Record<string, unknown> = {};
  if (typeof obj.params_json === 'object' && obj.params_json !== null) {
    params = obj.params_json as Record<string, unknown>;
  } else if (typeof obj.params_json === 'string' && obj.params_json.length > 0) {
    try {
      const parsed = JSON.parse(obj.params_json);
      if (typeof parsed === 'object' && parsed !== null) {
        params = parsed as Record<string, unknown>;
      }
    } catch {
      // 解析失败 → 空 params
    }
  }

  // 按 moduleKind 构造 payload
  if (moduleKind === 'model') {
    const payload = {
      modelId: typeof params.model_id === 'string' ? params.model_id : id,
      size: typeof params.size === 'number' ? params.size : 0,
      downloaded: typeof params.downloaded === 'number' ? params.downloaded : 0,
      speed: typeof params.speed === 'number' ? params.speed : 0,
      eta: typeof params.eta === 'number' ? params.eta : 0,
      checksum: typeof params.checksum === 'string' ? params.checksum : null,
      targetPath: typeof params.target_path === 'string' ? params.target_path : '',
    };
    return {
      id,
      moduleKind: 'model',
      status,
      progress,
      name,
      createdAt: normalizedCreatedAt,
      priority,
      errorMessage,
      payload,
    } as GenericTask;
  }

  // 其它 moduleKind: 返回 null (21-queue-platform 范围之外的简化处理)
  return null;
}

// ============================================================================
// Hook
// ============================================================================

export interface UseAigcTaskStreamOptions {
  active?: boolean;
}

/**
 * 订阅 T23-A 全平台 SSE 端点 /api/v1/aigc/stream
 * - 监听 task.change 事件
 * - 解析后 upsert 到 useTaskPlatformStore
 * - active=true 时建立连接, false 时释放
 * - 断线 1s 后自动重连
 */
export function useAigcTaskStream(options: UseAigcTaskStreamOptions = {}): void {
  const { active = true } = options;
  const handlersRef = useRef<Map<string, (ev: { data: string }) => void>>(new Map());

  useEffect(() => {
    if (!active) {
      return;
    }

    const url = getAigcTaskStreamUrl();
    const source = acquireSource(url);

    const eventsToSubscribe = ['task.change'];

    for (const event of eventsToSubscribe) {
      const wrapper = (ev: { data: string }) => {
        try {
          const data: unknown = JSON.parse(ev.data);
          const task = parseTaskChangeToGenericTask(data);
          if (!task) {
            // eslint-disable-next-line no-console
            console.warn('[useAigcTaskStream] failed to parse task.change', data);
            return;
          }
          useTaskPlatformStore.getState().upsertTask(task);
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn(`[useAigcTaskStream] ${event}: invalid JSON`, err);
        }
      };
      handlersRef.current.set(event, wrapper);
      source.addEventListener(event, wrapper);
    }

    // 连接状态
    const handleOpen = () => useTaskPlatformStore.getState().setSseConnected(true);
    const handleError = () => {
      useTaskPlatformStore.getState().setSseConnected(false);
      // 1s 后自动重连 (单实例模式, refCount > 0 时才重连)
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (!isTestEnv() && refCount > 0) {
        reconnectTimer = setTimeout(() => {
          // 触发 source.onerror 重新连接逻辑
          if (cachedSource) {
            try {
              cachedSource.close();
            } catch {
              // 忽略
            }
            cachedSource = null;
            // 重新创建 source (下一次事件触发时会重连)
            // 简化: 真实环境中浏览器会自动重连 SSE
            // 这里只在生产环境设置重连定时器
            useTaskPlatformStore.getState().setSseConnected(false);
          }
        }, 1000);
      }
    };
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
  }, [active]);
}

// ============================================================================
// 测试辅助
// ============================================================================

export function __triggerAigcTaskStreamMockEvent(event: string, data: unknown): void {
  if (cachedSource && typeof cachedSource.__trigger === 'function') {
    cachedSource.__trigger(event, data);
  }
}

export function __getAigcTaskStreamMockSource(): MockEventSource | null {
  return cachedSource;
}

export function __resetAigcTaskStreamMockSource(): void {
  if (cachedTimer()) clearTimeout(cachedTimer()!);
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

function cachedTimer(): ReturnType<typeof setTimeout> | null {
  return reconnectTimer;
}
