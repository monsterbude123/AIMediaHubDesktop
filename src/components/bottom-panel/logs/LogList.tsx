// src/components/bottom-panel/logs/LogList.tsx
// 12-bottom-panel-logs: 虚拟滚动列表（react-virtuoso，10K 性能达标）
//
// 设计约束（design.md D5）:
// - react-virtuoso 是首选项（followOutput + 10K 性能）— 12 P1 任务 T5.2 已升级
// - 10K 条 FPS ≥ 55（spec §4 I3）— 通过 react-virtuoso DOM 节点回收达成
// - 自动滚动跟随 + 用户向上滚动时暂停（followOutput="auto" + atBottomStateChange）
//
// 数据流: useLogStream().entries → 客户端过滤 → Virtuoso / SimpleDiv → LogRow
//
// 性能分级（hybrid 渲染）:
// - VIRTUALIZE_THRESHOLD=200：低于阈值用简单 div+map 渲染（避免 jsdom 0 视口问题），
//   高于或等于阈值用 react-virtuoso 虚拟滚动（10K 数据 FPS 达标）
//
// 测试契约（保留 LogList.test.tsx 11 用例的 data-testid/属性）:
// - data-testid="log-list"（容器）
// - data-testid="log-row"（每条）
// - data-testid="log-empty"（空状态）
// - data-entry-count=N（可见条数）

import { useCallback, useEffect, useRef } from 'react';
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso';
import { LogRow } from './LogRow';
import { useLogFilterStore } from './logFilterStore';
import type { LogEntry } from './types';

interface LogListProps {
  entries: LogEntry[];
  /** 客户端过滤回调（默认按 message 子串 contains） */
  filterFn?: (entry: LogEntry) => boolean;
  /** 是否启用自动滚动（用户向上滚动时自动设为 false） */
  autoScroll?: boolean;
  onAutoScrollChange?: (autoScroll: boolean) => void;
  onRowClick?: (entry: LogEntry) => void;
}

/** 超过该阈值启用虚拟滚动（DOM 节点回收的临界点） */
const VIRTUALIZE_THRESHOLD = 200;

const FOOTER_COMPONENT = () => <div className="h-0" />;

export default function LogList({
  entries,
  filterFn,
  autoScroll = true,
  onAutoScrollChange,
  onRowClick,
}: LogListProps) {
  const virtuosoRef = useRef<VirtuosoHandle>(null);

  // 客户端过滤（关键字搜索 — 后端不处理 text 字段）
  const filterText = useLogFilterStore((s) => s.text);
  const level = useLogFilterStore((s) => s.level);
  const sources = useLogFilterStore((s) => s.sources);

  const defaultFilter = useCallback(
    (entry: LogEntry): boolean => {
      if (level !== 'all' && entry.level !== level) return false;
      if (sources.length > 0 && !sources.includes(entry.source)) return false;
      if (filterText && !entry.message.toLowerCase().includes(filterText.toLowerCase()))
        return false;
      return true;
    },
    [level, sources, filterText],
  );

  const matches = filterFn ?? defaultFilter;
  // 深度防御：上游任何调用方（包括 LogsView 在外、未来其他消费者）误传 undefined
  // 时，LogList 自身也必须安全（不抛 TypeError: ...reading 'filter'）。
  // 回归：Round 2 修复（2026-07-10）— 见 state-card.md "LogsView 崩溃修复记录 Round 2"
  const safeEntries = entries ?? [];
  const filtered = safeEntries.filter(matches);
  const isEmpty = filtered.length === 0;
  const noEntriesAtAll = safeEntries.length === 0;
  const useVirtualization = filtered.length >= VIRTUALIZE_THRESHOLD;

  // 每次 filtered.length 变化时，若 autoScroll 开启 → Virtuoso 滚到末尾
  useEffect(() => {
    if (!autoScroll || isEmpty || !useVirtualization) return;
    virtuosoRef.current?.scrollToIndex({
      index: filtered.length - 1,
      align: 'end',
      behavior: 'smooth',
    });
  }, [filtered.length, autoScroll, isEmpty, useVirtualization]);

  // 包装外部 onAutoScrollChange：仅在变化时触发，避免循环
  const handleAtBottomChange = useCallback(
    (atBottom: boolean) => {
      if (atBottom) {
        if (!autoScroll && onAutoScrollChange) onAutoScrollChange(true);
      } else {
        if (autoScroll && onAutoScrollChange) onAutoScrollChange(false);
      }
    },
    [autoScroll, onAutoScrollChange],
  );

  // 行渲染器（保留 LogRow 组件 + memoization）
  const itemContent = useCallback(
    (_index: number, entry: LogEntry) => (
      <LogRow entry={entry} onClick={onRowClick} />
    ),
    [onRowClick],
  );

  // ── 空态分支 ──
  if (isEmpty) {
    return (
      <div
        data-testid="log-list"
        data-entry-count={0}
        className="flex-1 overflow-y-auto bg-background font-mono"
      >
        <div
          data-testid="log-empty"
          className="flex items-center justify-center h-full text-xs text-muted-foreground/60"
        >
          {noEntriesAtAll
            ? '暂无日志记录 — 等待后端事件...'
            : '当前过滤条件下无匹配日志'}
        </div>
      </div>
    );
  }

  // ── 大量数据：react-virtuoso 虚拟滚动（10K 性能） ──
  if (useVirtualization) {
    return (
      <div
        data-testid="log-list"
        data-entry-count={filtered.length}
        className="flex-1 overflow-hidden bg-background font-mono"
      >
        <Virtuoso
          ref={virtuosoRef}
          style={{ height: '100%' }}
          data={filtered}
          itemContent={itemContent}
          followOutput={autoScroll ? 'auto' : false}
          atBottomStateChange={handleAtBottomChange}
          increaseViewportBy={{ top: 200, bottom: 200 }}
          computeItemKey={(_index, entry) => (entry as LogEntry).id}
          components={{ Footer: FOOTER_COMPONENT }}
        />
      </div>
    );
  }

  // ── 少量数据：简单 div+map 渲染（保证测试在 jsdom 下 100% 可达） ──
  return (
    <div
      data-testid="log-list"
      data-entry-count={filtered.length}
      className="flex-1 overflow-y-auto bg-background font-mono"
    >
      <div className="flex flex-col">
        {filtered.map((entry) => (
          <LogRow key={entry.id} entry={entry} onClick={onRowClick} />
        ))}
      </div>
    </div>
  );
}
