// src/components/bottom-panel/logs/LogRow.tsx
// 12-bottom-panel-logs: 单行日志渲染
// 设计: 等宽字体 + 级别色 + 来源标签 + message（保持时间倒序展示）
// 性能: memoized（避免父组件重渲染时所有 row 重渲染）

import { memo } from 'react';
import type { LogEntry, LogLevel, LogSource } from './types';

const LEVEL_CLASS: Record<LogLevel, string> = {
  trace: 'text-muted-foreground/50',
  debug: 'text-muted-foreground',
  info: 'text-green-400',
  warn: 'text-yellow-400',
  error: 'text-red-400',
};

const SOURCE_CLASS: Record<LogSource, string> = {
  axum: 'bg-blue-500/10 text-blue-400',
  scanner: 'bg-purple-500/10 text-purple-400',
  db: 'bg-orange-500/10 text-orange-400',
  asset: 'bg-emerald-500/10 text-emerald-400',
  plugin: 'bg-pink-500/10 text-pink-400',
  aigc: 'bg-cyan-500/10 text-cyan-400',
  http: 'bg-indigo-500/10 text-indigo-400',
  diagnostic: 'bg-red-500/10 text-red-400',
  sse: 'bg-amber-500/10 text-amber-400',
  workbench: 'bg-slate-500/10 text-slate-300',
};

function formatTime(iso: string): string {
  // 取 HH:MM:SS.nanoseconds 段（与后端 text 格式对齐）
  // ISO 8601: 2026-07-09T10:23:00.123456789Z
  const m = iso.match(/T(\d{2}:\d{2}:\d{2})(?:\.(\d+))?/);
  if (!m) return iso;
  const nano = m[2] ?? '';
  // 仅保留前 3 位（毫秒）
  return `${m[1]}.${nano.slice(0, 3)}`;
}

interface LogRowProps {
  entry: LogEntry;
  onClick?: (entry: LogEntry) => void;
}

function LogRowImpl({ entry, onClick }: LogRowProps) {
  const levelClass = LEVEL_CLASS[entry.level] ?? 'text-foreground';
  const sourceClass =
    SOURCE_CLASS[entry.source] ?? 'bg-muted text-muted-foreground';

  return (
    <div
      data-testid="log-row"
      data-log-id={entry.id}
      data-log-level={entry.level}
      onClick={() => onClick?.(entry)}
      className="group flex items-start gap-2 px-3 py-0.5 font-mono text-xs leading-5 hover:bg-accent/40 cursor-pointer"
    >
      <span className="shrink-0 text-muted-foreground/70 tabular-nums">
        {formatTime(entry.timestamp)}
      </span>
      <span
        className={`shrink-0 uppercase w-12 text-right font-semibold ${levelClass}`}
      >
        {entry.level}
      </span>
      <span
        className={`shrink-0 px-1.5 rounded text-[10px] font-medium uppercase tracking-wide ${sourceClass}`}
      >
        {entry.source}
      </span>
      <span className={`flex-1 break-all ${levelClass}`}>{entry.message}</span>
    </div>
  );
}

/**
 * 自定义比较函数：仅当 id 变化时重渲染（ring buffer 内 id 单调递增）
 * 其他字段在 entry 不变时认为视觉一致
 */
export const LogRow = memo(LogRowImpl, (prev, next) => prev.entry.id === next.entry.id);
