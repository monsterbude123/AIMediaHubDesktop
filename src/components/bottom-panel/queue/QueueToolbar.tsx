// src/components/bottom-panel/queue/QueueToolbar.tsx
// 16-bottom-panel-queue: 工具栏 (排序下拉 + 4 批量按钮)
// Authority: spec §1.4 + §1.5 + prototypes/queue-view.md §4-5
// 4 批量按钮按 countBatchable 启用/禁用
// 排序下拉切换持久化 (INV-001)

import { useState } from 'react';
import { Pause, X, RotateCcw, Trash2, ChevronDown } from 'lucide-react';
import { useQueueSortStore } from '@stores/queueSortStore';
import { QUEUE_SORT_OPTIONS, type QueueSortBy } from '@shared/validators/queueSort';
import { countBatchable, hasBatchable } from '@shared/validators/queueBatch';
import type { Task } from '@shared/types/task';

interface QueueToolbarProps {
  tasks: Task[];
  /** 总任务数 */
  totalCount: number;
  /** 过滤后任务数 (用于显示) */
  filteredCount: number;
  /** 排序方式 (受控) */
  sortBy: QueueSortBy;
  /** 触发暂停全部 */
  onBatchPause: () => void;
  /** 触发取消全部 */
  onBatchCancel: () => void;
  /** 触发重试全部失败 */
  onBatchRetry: () => void;
  /** 触发清除已完成 */
  onDeleteCompleted: () => void;
  /** 刷新 */
  onRefresh: () => void;
  /** 正在刷新 (用于显示 loading) */
  refreshing?: boolean;
}

export default function QueueToolbar({
  tasks,
  totalCount,
  filteredCount,
  sortBy,
  onBatchPause,
  onBatchCancel,
  onBatchRetry,
  onDeleteCompleted,
  onRefresh,
  refreshing = false,
}: QueueToolbarProps) {
  const setSortBy = useQueueSortStore((s) => s.setSortBy);
  const [sortOpen, setSortOpen] = useState(false);

  const counts = countBatchable(tasks);
  const canPause = hasBatchable(counts, 'pause');
  const canCancel = hasBatchable(counts, 'cancel');
  const canRetry = hasBatchable(counts, 'retry');
  const canClear = hasBatchable(counts, 'clear');

  return (
    <div
      data-testid="queue-toolbar"
      className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-card/30 text-xs shrink-0 gap-2"
    >
      {/* 左侧: 计数 + 排序 */}
      <div className="flex items-center gap-2 text-muted-foreground shrink-0">
        <span data-testid="queue-toolbar-count">
          <span className="font-mono">{filteredCount}</span>
          {filteredCount !== totalCount && (
            <>
              {' / '}
              <span className="font-mono">{totalCount}</span>
            </>
          )}
          {' 个任务'}
        </span>

        {/* 排序下拉 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setSortOpen((v) => !v)}
            data-testid="queue-sort-toggle"
            className="flex items-center gap-1 h-6 px-2 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-expanded={sortOpen}
          >
            <span>排序:</span>
            <span className="text-foreground font-medium">{sortLabel(sortBy)}</span>
            <ChevronDown className="w-3 h-3" />
          </button>
          {sortOpen && (
            <div
              data-testid="queue-sort-menu"
              className="absolute top-full left-0 mt-1 z-20 bg-popover border border-border rounded shadow-md py-1 min-w-[140px]"
            >
              {QUEUE_SORT_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setSortBy(opt);
                    setSortOpen(false);
                  }}
                  data-testid={`queue-sort-${opt}`}
                  className={`block w-full text-left px-3 py-1 text-xs hover:bg-muted transition-colors ${
                    sortBy === opt ? 'text-foreground font-medium' : 'text-muted-foreground'
                  }`}
                >
                  {sortLabel(opt)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 右侧: 4 批量按钮 + 刷新 */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          data-testid="queue-toolbar-refresh"
          className="flex items-center gap-1 h-6 px-2 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
        >
          刷新
        </button>
        <button
          type="button"
          onClick={onBatchPause}
          disabled={!canPause}
          data-testid="queue-toolbar-pause-all"
          className="flex items-center gap-1 h-6 px-2 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Pause className="w-3 h-3" />
          暂停全部 ({counts.running})
        </button>
        <button
          type="button"
          onClick={onBatchCancel}
          disabled={!canCancel}
          data-testid="queue-toolbar-cancel-all"
          className="flex items-center gap-1 h-6 px-2 text-xs text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <X className="w-3 h-3" />
          取消活跃 ({counts.running + counts.pending + counts.paused})
        </button>
        <button
          type="button"
          onClick={onBatchRetry}
          disabled={!canRetry}
          data-testid="queue-toolbar-retry-failed"
          className="flex items-center gap-1 h-6 px-2 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RotateCcw className="w-3 h-3" />
          重试失败 ({counts.failed})
        </button>
        <button
          type="button"
          onClick={onDeleteCompleted}
          disabled={!canClear}
          data-testid="queue-toolbar-clear-completed"
          className="flex items-center gap-1 h-6 px-2 text-xs text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Trash2 className="w-3 h-3" />
          清除完成 ({counts.completed + counts.cancelled})
        </button>
      </div>
    </div>
  );
}

function sortLabel(s: QueueSortBy): string {
  switch (s) {
    case 'createdAt-desc':
      return '最新优先';
    case 'createdAt-asc':
      return '最早优先';
    case 'priority-desc':
      return '高优先级';
  }
}
