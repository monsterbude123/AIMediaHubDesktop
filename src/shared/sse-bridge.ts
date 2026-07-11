// src/shared/sse-bridge.ts
// SSE EventSource → CustomEvent 桥接层
// 将后端 SSE 事件转换为 window CustomEvent，供 hooks 消费

import { apiClient } from './api-client';
import { reportApiError } from '../support/feedbackNotifier';
import type { ScannerProgress, ScanCompletedSummary, ScanErrorSummary } from './types/asset';

const SCAN_URL = '/assets/stream';

let eventSource: EventSource | null = null;

export function connectScanSSE(): () => void {
  if (eventSource) {
    // already connected
    return () => {};
  }

  eventSource = apiClient.createEventSource(SCAN_URL);

  eventSource.addEventListener('progress', (e: MessageEvent) => {
    try {
      const data: ScannerProgress = JSON.parse(e.data);
      window.dispatchEvent(new CustomEvent('scan:progress', { detail: data }));
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse scan:progress event');
      // 静默记录：中间解析失败不影响最终结果，不弹 toast
      reportApiError(parseErr instanceof Error ? parseErr : new Error(String(parseErr)), {
        method: 'SSE',
        url: SCAN_URL,
        silent: true,
      });
    }
  });

  eventSource.addEventListener('complete', (e: MessageEvent) => {
    try {
      const data: ScanCompletedSummary = JSON.parse(e.data);
      window.dispatchEvent(new CustomEvent('scan:completed', { detail: data }));
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse scan:completed event');
      // 静默记录：中间解析失败不影响最终结果，不弹 toast
      reportApiError(parseErr instanceof Error ? parseErr : new Error(String(parseErr)), {
        method: 'SSE',
        url: SCAN_URL,
        silent: true,
      });
    }
  });

  eventSource.addEventListener('error', (e: MessageEvent) => {
    try {
      if (e.data) {
        const data: ScanErrorSummary = JSON.parse(e.data);
        window.dispatchEvent(new CustomEvent('scan:error', { detail: data }));
      }
    } catch (parseErr) {
      console.debug('[SSE] Failed to parse scan:error event');
      // scan:error 解析失败 → 非静默上报，用户需要感知
      reportApiError(parseErr instanceof Error ? parseErr : new Error(String(parseErr)), {
        method: 'SSE',
        url: SCAN_URL,
      });
    }
  });

  // SSE 连接自身的错误（非业务错误）
  eventSource.onerror = () => {
    console.debug('[SSE] EventSource connection error, will auto-reconnect');
    // 连接错误 → 非静默上报
    reportApiError(new Error('SSE connection error'), {
      method: 'SSE',
      url: SCAN_URL,
    });
  };

  return () => {
    eventSource?.close();
    eventSource = null;
  };
}
