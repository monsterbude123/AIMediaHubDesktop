// src/components/bottom-panel/logs/index.ts
// 12-bottom-panel-logs: 模块 barrel — 统一导出对外接口

// 主容器
export { default as LogsView } from './LogsView';

// 子组件
export { default as LogFilterBar } from './LogFilterBar';
export { default as LogList } from './LogList';
export { LogRow } from './LogRow';
export { default as LogToolbar } from './LogToolbar';
export { default as SseReconnectBanner } from './SseReconnectBanner';

// Hook
export { useLogStream } from './useLogStream';
export type { UseLogStreamOptions, UseLogStreamReturn } from './useLogStream';

// Store
export { useLogFilterStore } from './logFilterStore';
export type { LogFilterState } from './logFilterStore';

// 数据源（11 协调 change 抽象的 Logs 端实现）
export { logsDataSource } from './LogsDataSource';

// 类型
export type {
  LogEntry,
  LogLevel,
  LogSource,
  LogStreamStatus,
  LogsListResponse,
  DeleteLogsResponse,
  GetLogsParams,
} from './types';
export { LOG_LEVELS, LOG_SOURCES } from './types';

export type { LogClearEvent, LogErrorEvent, LogSseEventName } from './events';
export { LOG_SSE_EVENTS } from './events';
