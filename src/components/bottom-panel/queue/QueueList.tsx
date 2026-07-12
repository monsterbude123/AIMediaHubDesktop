// src/components/bottom-panel/queue/QueueList.tsx
// 16-bottom-panel-queue: 列表容器 (原生 table 渲染, 稳定 key, 排序)
// Authority: spec §1.1 + prototypes/queue-view.md §4
// I4: key=task.id (稳定)
// 不使用 react-virtuoso (spec OOS §5 — BottomPanel 高度有限, 单行渲染量级 ≤ 200)

import { useMemo } from 'react';
import type { Task } from '@shared/types/task';
import { sortTasks, type QueueSortBy } from '@shared/validators/queueSort';
import QueueRow from './QueueRow';

interface QueueListProps {
  tasks: Task[];
  sortBy: QueueSortBy;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onViewResult?: (id: string) => void;
  onViewLog?: (id: string) => void;
}

export default function QueueList({
  tasks,
  sortBy,
  onCancel,
  onRetry,
  onViewResult,
  onViewLog,
}: QueueListProps) {
  // 应用排序
  const sortedTasks = useMemo(() => sortTasks(tasks, sortBy), [tasks, sortBy]);

  return (
    <div
      data-testid="queue-list"
      className="flex-1 overflow-auto h-full w-full"
    >
      <table className="w-full border-collapse text-left">
        <thead className="sticky top-0 bg-card/95 backdrop-blur z-10">
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th className="py-1.5 px-2 font-medium w-8 text-center">状态</th>
            <th className="py-1.5 px-2 font-medium">任务</th>
            <th className="py-1.5 px-2 font-medium w-24">模型</th>
            <th className="py-1.5 px-2 font-medium w-32">进度</th>
            <th className="py-1.5 px-2 font-medium text-right">操作</th>
          </tr>
        </thead>
        <tbody>
          {sortedTasks.map((task) => (
            <QueueRow
              key={task.id}
              task={task}
              onCancel={onCancel}
              onRetry={onRetry}
              onViewResult={onViewResult}
              onViewLog={onViewLog}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
