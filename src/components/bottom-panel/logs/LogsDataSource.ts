// src/components/bottom-panel/logs/LogsDataSource.ts
// 12-bottom-panel-logs: TabDataSource<LogEntry> 实现
// 11-bottom-panel-shared 协调 change 共享抽象的 Logs 端具体实现
// 13/14/15/16 各自实现 TabDataSource<TheirEntry> 时直接复用本类型签名
//
// 行为契约（domain-models.md §7.4）:
// - fetch: 拉取历史；filter 客户端执行（logFilterStore 内 in-memory 过滤）
// - subscribe: 通过 window CustomEvent 订阅 SSE（由 sse-bridge 桥接）
// - clear: DELETE /api/logs + 清空本地
// - 错误不吞：fetch/clear 失败由 logsApi 抛 Error；subscribe 错误由 logs:error 事件透传

import { logsApi } from '@/shared/api-client';
import type { TabDataSource } from '@/shared/stores/panelStore.types';
import type { LogEntry, LogLevel, LogSource } from './types';

const LOG_EVENT_NAME = 'logs:log' as const;

function publishSubscribe(): (onUpdate: (entry: LogEntry) => void) => () => void {
  return (onUpdate: (entry: LogEntry) => void) => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<LogEntry>).detail;
      onUpdate(detail);
    };
    window.addEventListener(LOG_EVENT_NAME, handler);
    return () => {
      window.removeEventListener(LOG_EVENT_NAME, handler);
    };
  };
}

export const logsDataSource: TabDataSource<LogEntry> = {
  /**
   * 拉取历史日志
   * 注: 后端不处理 text 字段（关键字搜索），仅 level/source/from/to/limit 由服务端过滤
   */
  async fetch(params) {
    const filter: {
      level?: LogLevel;
      source?: LogSource[];
      from?: string;
      to?: string;
      limit?: number;
    } = {};
    if (typeof params?.level === 'string' && params.level !== 'all') {
      filter.level = params.level as LogLevel;
    }
    if (Array.isArray(params?.sources)) {
      filter.source = params.sources as LogSource[];
    }
    if (typeof params?.from === 'string') filter.from = params.from;
    if (typeof params?.to === 'string') filter.to = params.to;
    if (typeof params?.limit === 'number') filter.limit = params.limit;
    return logsApi.get(filter);
  },

  /**
   * 订阅增量更新（通过 window CustomEvent 桥接）
   * 注: 实际 EventSource 由 sse-bridge.connectLogsSSE() 负责；
   *     LogsView mount 时调用 connectLogsSSE() 启动 EventSource，
   *     unmount 时调用返回的 cleanup 关闭连接。
   */
  subscribe: publishSubscribe(),

  /**
   * 清空 ring buffer（DELETE /api/logs）
   * SSE 广播的 logs:clear 事件会通知其他订阅者本地清空；
   * 本组件需配合 sse-bridge 的 logs:clear 监听器来同步本地 entries。
   */
  async clear() {
    await logsApi.delete();
  },
};
