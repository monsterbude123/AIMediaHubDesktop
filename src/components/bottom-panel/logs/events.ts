// src/components/bottom-panel/logs/events.ts
// 12-bottom-panel-logs: SSE 事件 payload 类型（与 Rust events.md 对齐）

/** SSE event: clear 事件 payload */
export interface LogClearEvent {
  cleared_at: string;
  previous_count: number;
  trigger: string;
}

/** SSE event: error 事件 payload（慢消费者溢出等） */
export interface LogErrorEvent {
  code: string;
  message: string;
  /** 仅 BROADCAST_LAGGED 有值 */
  skipped?: number;
}

/** SSE event 类型常量 */
export const LOG_SSE_EVENTS = {
  LOG: 'log',
  CLEAR: 'clear',
  ERROR: 'error',
  HEARTBEAT: 'heartbeat',
} as const;

export type LogSseEventName =
  (typeof LOG_SSE_EVENTS)[keyof typeof LOG_SSE_EVENTS];
