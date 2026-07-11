// src/components/bottom-panel/logs/useLogStream.ts
// 12-bottom-panel-logs: SSE 订阅 + 历史拉取 Hook
// 封装 EventSource 生命周期 + 自动重连 + 状态管理 + 去重 + 容量上限
// 与 design.md §3.2 useLogStream 实现要点对齐
//
// 行为契约（domain-models.md §8.3）:
// - 生命周期绑定组件（useEffect 卸载关闭 EventSource）
// - 去重 by id（避免 SSE 重连补发重复）
// - 容量上限 10000（前端与后端 buffer 容量对齐）
// - clear 同步 server + client
// - status 状态机: connecting → open → (reconnecting → open)* → offline → closed

import { useCallback, useEffect, useRef, useState } from 'react';
import { logsApi } from '@/shared/api-client';
import { connectLogsSSE } from '@/shared/sse-bridge';
import type { LogClearEvent, LogErrorEvent } from './events';
import type {
  GetLogsParams,
  LogEntry,
  LogStreamStatus,
} from './types';

const MAX_ENTRIES_CLIENT = 10_000;

export interface UseLogStreamOptions {
  /** 初始 entries（来自 fetch 拉取的历史） */
  initialEntries?: LogEntry[];
  /** 拉取历史的过滤参数 */
  fetchParams?: GetLogsParams;
  /** 重连最大尝试次数（默认 3） */
  maxReconnectAttempts?: number;
  /** 是否启用（默认 true；父组件可传 false 暂停订阅） */
  enabled?: boolean;
}

export interface UseLogStreamReturn {
  /** 当前缓冲的日志条目（倒序，最新在前；最多 MAX_ENTRIES_CLIENT 条） */
  entries: LogEntry[];
  /** 当前 SSE 状态 */
  status: LogStreamStatus;
  /** 重连尝试次数（0 = 未尝试；maxReconnectAttempts 内未成功 → 升级为 offline） */
  reconnectAttempt: number;
  /** ring buffer 当前大小（来自服务端 fetch response） */
  bufferSize: number;
  /** ring buffer 容量（来自服务端 fetch response） */
  bufferCapacity: number;
  /** 拉取历史 */
  refresh: () => Promise<void>;
  /** 清空本地 entries + 调用 DELETE /api/logs */
  clear: () => Promise<void>;
  /** 手动断开 */
  disconnect: () => void;
  /** 手动重连 */
  reconnect: () => void;
  /** 最后一次错误（如 BROADCAST_LAGGED） */
  lastError: LogErrorEvent | null;
}

/**
 * 按 id 降序插入新条目（去重 + 容量上限）
 * 复用逻辑：SSE 重连可能补发已存在的 id，需去重
 */
function appendEntries(prev: LogEntry[], next: LogEntry): LogEntry[] {
  if (prev.length > 0 && prev[0]?.id === next.id) return prev;
  const merged = [next, ...prev];
  if (merged.length > MAX_ENTRIES_CLIENT) {
    merged.length = MAX_ENTRIES_CLIENT;
  }
  return merged;
}

export function useLogStream(options: UseLogStreamOptions = {}): UseLogStreamReturn {
  const {
    initialEntries = [],
    fetchParams,
    maxReconnectAttempts = 3,
    enabled = true,
  } = options;

  const [entries, setEntries] = useState<LogEntry[]>(initialEntries ?? []);
  const [status, setStatus] = useState<LogStreamStatus>(
    enabled ? 'connecting' : 'closed',
  );
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [bufferSize, setBufferSize] = useState(0);
  const [bufferCapacity, setBufferCapacity] = useState(0);
  const [lastError, setLastError] = useState<LogErrorEvent | null>(null);

  const cleanupRef = useRef<(() => void) | null>(null);

  /** 拉取历史（GET /api/logs 完整响应，含 bufferSize/Capacity） */
  const refresh = useCallback(async () => {
    try {
      const res = await logsApi.getWithMeta(fetchParams);
      setEntries(res.data ?? []);
      // 回归：Round 3 修复（2026-07-10）— 后端响应可能缺 buffer_size/buffer_capacity 字段
      // （如 GET /api/logs 返回纯数组响应、或 mock 场景），直接 setBufferSize(res.buffer_size)
      // 会把 state 设为 undefined，传到 LogToolbar 的 .toLocaleString() 会抛 TypeError。
      // 兜底 ?? 0 保证下游消费方永远拿到 number。
      setBufferSize(res.buffer_size ?? 0);
      setBufferCapacity(res.buffer_capacity ?? 0);
    } catch (err) {
      // 静默失败：使用 toast 反馈
      console.error('[useLogStream] refresh failed:', err);
    }
  }, [fetchParams]);

  /** 清空（DELETE /api/logs） */
  const clear = useCallback(async () => {
    await logsApi.delete();
    // 本地立即清空（SSE 广播会再次触发，但幂等）
    setEntries([]);
  }, []);

  /** 手动断开 */
  const disconnect = useCallback(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    setStatus('closed');
  }, []);

  /** 手动重连 */
  const reconnect = useCallback(() => {
    disconnect();
    setReconnectAttempt(0);
    setStatus('connecting');
    // 重新建立连接
    setupStream();
  }, [disconnect]);

  // SSE 订阅 + 状态机
  const setupStream = useCallback(() => {
    if (!enabled) return;
    setStatus('connecting');

    // 1. 启动 EventSource
    const cleanup = connectLogsSSE();
    cleanupRef.current = cleanup;

    // 2. 监听 CustomEvent
    const onLog = (e: Event) => {
      const detail = (e as CustomEvent<LogEntry>).detail;
      setEntries((prev) => appendEntries(prev, detail));
    };
    const onClear = (e: Event) => {
      const detail = (e as CustomEvent<LogClearEvent>).detail;
      // 服务端清空时，本地也清空
      setEntries([]);
      setBufferSize(0);
      // 仅用于类型提示（detail 暂未在 UI 消费，保留用于未来扩展）
      void detail;
    };
    const onErrorEvent = (e: Event) => {
      const detail = (e as CustomEvent<LogErrorEvent>).detail;
      setLastError(detail);
      if (detail.code === 'BROADCAST_LAGGED') {
        // 慢消费者：清空本地 + 提示刷新
        setEntries([]);
      }
    };
    const onStatus = (e: Event) => {
      const detail = (e as CustomEvent<{ status: LogStreamStatus }>).detail;
      if (detail.status === 'open') {
        setStatus('open');
        setReconnectAttempt(0);
      } else if (detail.status === 'reconnecting') {
        setStatus('reconnecting');
        setReconnectAttempt((n) => n + 1);
        if (reconnectAttempt + 1 >= maxReconnectAttempts) {
          setStatus('offline');
        }
      } else if (detail.status === 'closed') {
        setStatus('closed');
      }
    };

    window.addEventListener('logs:log', onLog);
    window.addEventListener('logs:clear', onClear);
    window.addEventListener('logs:error', onErrorEvent);
    window.addEventListener('logs:status', onStatus);

    return () => {
      window.removeEventListener('logs:log', onLog);
      window.removeEventListener('logs:clear', onClear);
      window.removeEventListener('logs:error', onErrorEvent);
      window.removeEventListener('logs:status', onStatus);
    };
  }, [enabled, maxReconnectAttempts, reconnectAttempt]);

  // 初始化：拉取历史 + 启动 SSE
  useEffect(() => {
    if (!enabled) {
      return;
    }

    void refresh();
    const cleanupListeners = setupStream();

    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
      cleanupListeners?.();
      setStatus('closed');
    };
    // setupStream 依赖 reconnectAttempt 会导致循环 — 故意依赖变化
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, refresh, fetchParams?.level, fetchParams?.source?.join(',')]);

  return {
    entries,
    status,
    reconnectAttempt,
    bufferSize,
    bufferCapacity,
    refresh,
    clear,
    disconnect,
    reconnect,
    lastError,
  };
}
