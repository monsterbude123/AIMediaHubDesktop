// src/components/bottom-panel/logs/types.ts
// 12-bottom-panel-logs: LogEntry 类型镜像（与 Rust 字段 1:1 对齐）
// 字段名/枚举值通过 JSON serde 严格对齐，禁止添加与后端不一致的字段

export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error';

export const LOG_LEVELS: readonly LogLevel[] = [
  'trace',
  'debug',
  'info',
  'warn',
  'error',
] as const;

export type LogSource =
  | 'axum'
  | 'scanner'
  | 'db'
  | 'asset'
  | 'plugin'
  | 'aigc'
  | 'http'
  | 'diagnostic'
  | 'sse'
  | 'workbench';

export const LOG_SOURCES: readonly LogSource[] = [
  'axum',
  'scanner',
  'db',
  'asset',
  'plugin',
  'aigc',
  'http',
  'diagnostic',
  'sse',
  'workbench',
] as const;

export interface LogEntry {
  /** 全局单调递增 ID（u64，ring buffer 序号） */
  id: number;
  /** RFC 3339 纳秒精度时间戳 */
  timestamp: string;
  /** 日志级别 */
  level: LogLevel;
  /** 日志来源 */
  source: LogSource;
  /** 可选 target — tracing event module path */
  target?: string;
  /** 日志消息正文（≤ 8KB；超长截断） */
  message: string;
  /** 结构化字段（tracing event fields） */
  fields?: Record<string, unknown>;
}

/** GET /api/logs 响应 */
export interface LogsListResponse {
  success: boolean;
  data: LogEntry[];
  count: number;
  /** ring buffer 当前大小 */
  buffer_size: number;
  /** ring buffer 容量 */
  buffer_capacity: number;
  request_id: string;
}

/** DELETE /api/logs 响应 */
export interface DeleteLogsResponse {
  success: boolean;
  data: { cleared: number };
  request_id: string;
}

/** GET /api/logs/stream SSE 状态机 */
export type LogStreamStatus =
  | 'connecting'
  | 'open'
  | 'reconnecting'
  | 'offline'
  | 'closed';

/** GET /api/logs 查询参数 */
export interface GetLogsParams {
  level?: LogLevel;
  source?: LogSource[];
  from?: string;
  to?: string;
  limit?: number;
}
