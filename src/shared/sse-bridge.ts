// src/shared/sse-bridge.ts
// SSE EventSource → CustomEvent 桥接层
// 将后端 SSE 事件转换为 window CustomEvent，供 hooks 消费
// 12-bottom-panel-logs: 扩展支持 logs SSE（复用 02-asset-management 的 scan SSE 模式）
// 00-01-foundation: 扩展支持 plugin SSE 通道，桥接到 EventBus（plugin:enabled/disabled）
//
// 约定:
// - 单一全局 EventSource（共享连接；不同 SSE 流也走单连接以减少 socket 数）
// - 实际上 scan 与 logs 是两个不同的后端流，所以维护两个独立的 EventSource
// - 各 EventSource 通过 addEventListener(''progress'' / ''log'' / ''clear'' / ''error'') 分发
//   到不同的 window CustomEvent（命名空间隔离）

import { logsApi } from './api-client';
import type { LogEntry } from '@/components/bottom-panel/logs/types';
import type { LogClearEvent, LogErrorEvent } from '@/components/bottom-panel/logs/events';
import { reportApiError } from '../support/feedbackNotifier';
import type { ScannerProgress, ScanCompletedSummary, ScanErrorSummary } from './types/asset';
import { eventBus } from './events';

const SCAN_URL = '/assets/stream';
const PLUGIN_SSE_URL = '/events/plugin';

let scanEventSource: EventSource | null = null;
let logsEventSource: EventSource | null = null;
let pluginEventSource: EventSource | null = null;

// ============================================================================
// 02-asset-management: 扫描进度 SSE
// ============================================================================

export function connectScanSSE(): () => void {
  if (scanEventSource) {
    return () => {};
  }

  scanEventSource = apiClientCreateEventSource(SCAN_URL);

  scanEventSource.addEventListener('progress', (e: MessageEvent) => {
    try {
      const data: ScannerProgress = JSON.parse(e.data);
      window.dispatchEvent(new CustomEvent('scan:progress', { detail: data }));
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse scan:progress event');
      reportApiError(parseErr instanceof Error ? parseErr : new Error(String(parseErr)), {
        method: 'SSE',
        url: SCAN_URL,
        silent: true,
      });
    }
  });

  scanEventSource.addEventListener('complete', (e: MessageEvent) => {
    try {
      const data: ScanCompletedSummary = JSON.parse(e.data);
      window.dispatchEvent(new CustomEvent('scan:completed', { detail: data }));
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse scan:completed event');
      reportApiError(parseErr instanceof Error ? parseErr : new Error(String(parseErr)), {
        method: 'SSE',
        url: SCAN_URL,
        silent: true,
      });
    }
  });

  scanEventSource.addEventListener('error', (e: MessageEvent) => {
    try {
      if (e.data) {
        const data: ScanErrorSummary = JSON.parse(e.data);
        window.dispatchEvent(new CustomEvent('scan:error', { detail: data }));
      }
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse scan:error event');
      reportApiError(parseErr instanceof Error ? parseErr : new Error(String(parseErr)), {
        method: 'SSE',
        url: SCAN_URL,
      });
    }
  });

  scanEventSource.onerror = () => {
    console.debug('[SSE] EventSource connection error, will auto-reconnect');
    reportApiError(new Error('SSE connection error'), {
      method: 'SSE',
      url: SCAN_URL,
    });
  };

  return () => {
    scanEventSource?.close();
    scanEventSource = null;
  };
}

// ============================================================================
// 12-bottom-panel-logs: 日志 SSE
// ============================================================================
//
// 复用 09-model-management 的 SSE 模式：
// - text/event-stream + Accept 头校验
// - event: log (新条目) / event: clear (清空通知) / event: error (订阅错误)
// - :heartbeat 每 30s 一次（由后端 KeepAlive 注入）
// - BROADCAST_LAGGED 慢消费者提示
//
// 前端 CustomEvent 命名：
// - logs:log   → LogEntry
// - logs:clear → LogClearEvent
// - logs:error → LogErrorEvent
// - logs:status → { status: LogStreamStatus }  ← 状态机

export function connectLogsSSE(): () => void {
  if (logsEventSource) {
    return () => {};
  }

  const url = logsApi.streamUrl();
  logsEventSource = new EventSource(url, { withCredentials: false });

  // 状态机: 打开 = open
  logsEventSource.addEventListener('open', () => {
    window.dispatchEvent(
      new CustomEvent('logs:status', { detail: { status: 'open' } }),
    );
  });

  // 新日志条目
  logsEventSource.addEventListener('log', (e: MessageEvent) => {
    try {
      const data: LogEntry = JSON.parse(e.data);
      window.dispatchEvent(new CustomEvent('logs:log', { detail: data }));
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse logs:log event');
      reportApiError(parseErr instanceof Error ? parseErr : new Error(String(parseErr)), {
        method: 'SSE',
        url,
        silent: true,
      });
    }
  });

  // 清空通知
  logsEventSource.addEventListener('clear', (e: MessageEvent) => {
    try {
      const data: LogClearEvent = JSON.parse(e.data);
      window.dispatchEvent(new CustomEvent('logs:clear', { detail: data }));
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse logs:clear event');
      reportApiError(parseErr instanceof Error ? parseErr : new Error(String(parseErr)), {
        method: 'SSE',
        url,
        silent: true,
      });
    }
  });

  // 订阅错误（如 BROADCAST_LAGGED 慢消费者）
  logsEventSource.addEventListener('error-event', (e: MessageEvent) => {
    try {
      const data: LogErrorEvent = JSON.parse(e.data);
      window.dispatchEvent(new CustomEvent('logs:error', { detail: data }));
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse logs:error event');
      reportApiError(parseErr instanceof Error ? parseErr : new Error(String(parseErr)), {
        method: 'SSE',
        url,
      });
    }
  });

  // EventSource 连接错误（非业务错误）→ 重连
  logsEventSource.onerror = () => {
    console.debug('[SSE] logs EventSource connection error, will auto-reconnect');
    window.dispatchEvent(
      new CustomEvent('logs:status', { detail: { status: 'reconnecting' } }),
    );
    reportApiError(new Error('Logs SSE connection error'), {
      method: 'SSE',
      url,
    });
  };

  return () => {
    logsEventSource?.close();
    logsEventSource = null;
    window.dispatchEvent(
      new CustomEvent('logs:status', { detail: { status: 'closed' } }),
    );
  };
}

// ============================================================================
// 00-01-foundation: 插件事件 SSE → EventBus 桥接
// ============================================================================
//
// 后端 SSE 通道 /api/v1/events/plugin：
// - event: plugin:enabled → data: { plugin_id }
// - event: plugin:disabled → data: { plugin_id }
// - :heartbeat 每 30s 一次（保活）
//
// 前端桥接到 EventBus（src/shared/events.ts）：
// - plugin:enabled / plugin:disabled
// 业务订阅方：usePlugin 等可监听 eventBus.on('plugin:enabled', ...)

export function connectPluginSSE(): () => void {
  if (pluginEventSource) {
    return () => {};
  }

  pluginEventSource = apiClientCreateEventSource(PLUGIN_SSE_URL);

  pluginEventSource.addEventListener('plugin:enabled', (e: MessageEvent) => {
    try {
      const data = JSON.parse(e.data);
      eventBus.emit('plugin:enabled', { plugin_id: data.plugin_id });
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse plugin:enabled event');
    }
  });

  pluginEventSource.addEventListener('plugin:disabled', (e: MessageEvent) => {
    try {
      const data = JSON.parse(e.data);
      eventBus.emit('plugin:disabled', { plugin_id: data.plugin_id });
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse plugin:disabled event');
    }
  });

  pluginEventSource.onerror = () => {
    console.debug('[SSE] plugin EventSource connection error, will auto-reconnect');
  };

  return () => {
    pluginEventSource?.close();
    pluginEventSource = null;
  };
}

// ============================================================================
// 内部: 复用 ApiClient.createEventSource（保持与 02 模块一致）
// ============================================================================

function apiClientCreateEventSource(path: string): EventSource {
  // 简化版：直接用 window.location 构造 URL，与 vite proxy 协作
  // （02 模块的现有实现是基于 absolute baseUrl，与 logs 端的相对路径策略不同）
  const base =
    typeof window !== 'undefined'
      ? `${window.location.protocol}//${window.location.host}`
      : 'http://127.0.0.1:18080';
  return new EventSource(`${base}/api/v1${path}`, { withCredentials: false });
}