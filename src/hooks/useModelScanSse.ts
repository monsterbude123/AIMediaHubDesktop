// src/hooks/useModelScanSse.ts
// 09-model-management: 09 模块专属 SSE 订阅 Hook
// Authority: docs/archive/done/09-model-management/contracts/event-contracts.md
//
// 复用 16 useQueueSse 模式 (mock EventSource + 单实例共享 + camelCase/snake_case 兼容)
//
// 订阅事件 (model.* 9 事件 + 兼容 alias):
//   - model.progress     → onProgress
//   - model.completed    → onCompleted
//   - model.failed       → onError
//   - model.cancelled    → onCancelled
//   - model.enriched     → onEnriched  (B4-2 新增)
//   - model.created      → onCreated
//   - model.status       → onStatus
//   - model.paused       → onPaused
//   - model.batch-update → onBatchUpdate

import { useEffect, useRef, useState } from 'react';
import { getModelScanSseUrl } from '../modules/models/api-client';
import type { ModelSseEventName } from '../modules/models/types';

// ============================================================================
// EventSource 全局管理 (避免重复实例化)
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
  __triggerRaw?: (event: string, raw: string) => void;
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
    __triggerRaw: (event, raw) => {
      const set = handlers.get(event);
      if (!set) return;
      for (const h of set) {
        h({ data: raw });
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
// 9 事件订阅表 (camelCase + snake_case 兼容)
// ============================================================================

interface EventEntry {
  event: ModelSseEventName;
  snakeAlias: string;
}

const EVENTS: EventEntry[] = [
  { event: 'model.created', snakeAlias: 'model_created' },
  { event: 'model.progress', snakeAlias: 'model_progress' },
  { event: 'model.status', snakeAlias: 'model_status' },
  { event: 'model.completed', snakeAlias: 'model_completed' },
  { event: 'model.failed', snakeAlias: 'model_failed' },
  { event: 'model.cancelled', snakeAlias: 'model_cancelled' },
  { event: 'model.paused', snakeAlias: 'model_paused' },
  { event: 'model.batch-update', snakeAlias: 'model_batch_update' },
  { event: 'model.enriched', snakeAlias: 'model_enriched' },
];

// ============================================================================
// Hook 主体
// ============================================================================

export interface UseModelScanSseOptions {
  active?: boolean;
  onCreated?: (data: unknown) => void;
  onProgress?: (data: unknown) => void;
  onStatus?: (data: unknown) => void;
  onCompleted?: (data: unknown) => void;
  onError?: (data: unknown) => void;
  onCancelled?: (data: unknown) => void;
  onPaused?: (data: unknown) => void;
  onEnriched?: (data: unknown) => void;
  onBatchUpdate?: (data: unknown) => void;
}

export interface UseModelScanSseResult {
  isConnected: boolean;
  reconnect: () => void;
}

/**
 * 09 模块 scan SSE 订阅 Hook
 * - active=true 时建立 EventSource 订阅, false 时释放
 * - 9 事件订阅 + 9 snake_case alias
 * - 单实例共享 (refCount 模式,与 useQueueSse 一致)
 * - 容错:无效 JSON 静默忽略,不抛错
 */
export function useModelScanSse(
  options: UseModelScanSseOptions = {}
): UseModelScanSseResult {
  const { active = true, ...callbacks } = options;
  const handlersRef = useRef<Map<string, (ev: { data: string }) => void>>(new Map());
  const callbacksRef = useRef(callbacks);
  const [isConnected, setIsConnected] = useState(false);

  // 始终使用最新回调(避免闭包过期)
  callbacksRef.current = callbacks;

  useEffect(() => {
    if (!active) {
      setIsConnected(false);
      return;
    }

    const url = getModelScanSseUrl();
    const source = acquireSource(url);

    for (const { event, snakeAlias } of EVENTS) {
      const wrapper = (ev: { data: string }) => {
        try {
          const data: unknown = JSON.parse(ev.data);
          switch (event) {
            case 'model.created':
              callbacksRef.current.onCreated?.(data);
              break;
            case 'model.progress':
              callbacksRef.current.onProgress?.(data);
              break;
            case 'model.status':
              callbacksRef.current.onStatus?.(data);
              break;
            case 'model.completed':
              callbacksRef.current.onCompleted?.(data);
              break;
            case 'model.failed':
              callbacksRef.current.onError?.(data);
              break;
            case 'model.cancelled':
              callbacksRef.current.onCancelled?.(data);
              break;
            case 'model.paused':
              callbacksRef.current.onPaused?.(data);
              break;
            case 'model.batch-update':
              callbacksRef.current.onBatchUpdate?.(data);
              break;
            case 'model.enriched':
              callbacksRef.current.onEnriched?.(data);
              break;
          }
        } catch {
          // 静默忽略无效 JSON
        }
      };
      handlersRef.current.set(event, wrapper);
      handlersRef.current.set(snakeAlias, wrapper);
      source.addEventListener(event, wrapper);
      source.addEventListener(snakeAlias, wrapper);
    }

    const handleOpen = () => setIsConnected(true);
    const handleError = () => setIsConnected(false);
    source.onopen = handleOpen;
    source.onerror = handleError;

    return () => {
      for (const [event, wrapper] of handlersRef.current) {
        source.removeEventListener(event, wrapper);
      }
      handlersRef.current.clear();
      source.onopen = null;
      source.onerror = null;
      setIsConnected(false);
      releaseSource();
    };
  }, [active]);

  const reconnect = () => {
    if (cachedSource) {
      try {
        cachedSource.close();
      } catch {
        // 忽略
      }
      cachedSource = null;
    }
    setIsConnected(false);
  };

  return { isConnected, reconnect };
}

// ============================================================================
// 测试辅助
// ============================================================================

export function __triggerModelScanMockEvent(event: string, data: unknown): void {
  if (cachedSource && typeof cachedSource.__trigger === 'function') {
    cachedSource.__trigger(event, data);
  }
}

export function __getModelScanMockSource(): MockEventSource | null {
  return cachedSource;
}

export function __resetModelScanMockSource(): void {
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
