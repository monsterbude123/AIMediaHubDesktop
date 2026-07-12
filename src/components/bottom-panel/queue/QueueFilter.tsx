// src/components/bottom-panel/queue/QueueFilter.tsx
// 16-bottom-panel-queue: 状态过滤 (P1, 6 状态多选)
// Authority: validation-rules.md §1.1
// 设计: 6 状态多选, 默认全部 (空数组 = 全部), 实时过滤

import { X } from 'lucide-react';
import type { TaskStatus } from '@shared/types/task';
import { TASK_STATUSES, getStatusEmoji } from '@shared/validators/task';

interface QueueFilterProps {
  /** 当前选中的状态集合 (空 = 全部) */
  selected: Set<TaskStatus>;
  /** 切换某个状态 */
  onToggle: (status: TaskStatus) => void;
  /** 清除过滤 (回到全部) */
  onClear: () => void;
  /** 总任务数 (用于徽章) */
  total: number;
}

export default function QueueFilter({ selected, onToggle, onClear, total }: QueueFilterProps) {
  const isAll = selected.size === 0;
  return (
    <div
      data-testid="queue-filter"
      className="flex items-center gap-1 px-3 py-1.5 border-b border-border bg-card/30 text-xs shrink-0"
    >
      <span className="text-muted-foreground mr-1">过滤:</span>
      <button
        type="button"
        onClick={onClear}
        data-testid="queue-filter-all"
        className={`flex items-center gap-1 h-6 px-2 rounded transition-colors ${
          isAll
            ? 'bg-primary text-primary-foreground'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted'
        }`}
      >
        <span>全部</span>
        <span className="text-[10px] opacity-70">({total})</span>
      </button>
      {TASK_STATUSES.map((status) => {
        const isActive = selected.has(status);
        return (
          <button
            key={status}
            type="button"
            onClick={() => onToggle(status)}
            data-testid={`queue-filter-${status}`}
            className={`flex items-center gap-1 h-6 px-2 rounded transition-colors ${
              isActive
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            <span>{getStatusEmoji(status)}</span>
            <span>{status}</span>
          </button>
        );
      })}
      {!isAll && (
        <button
          type="button"
          onClick={onClear}
          data-testid="queue-filter-clear"
          aria-label="清除过滤"
          className="flex items-center text-muted-foreground hover:text-foreground ml-1"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
