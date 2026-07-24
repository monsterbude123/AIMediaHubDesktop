// src/components/bottom-panel/queue/TaskPlatformView.tsx
// 21-queue-platform: 模块级任务视图（嵌入详情页 Tab / 替代独立对话框）
// Authority: docs/specs/changes/21-queue-platform/

import { useTaskPlatformStore } from '@stores/taskPlatformStore';
import { deriveModuleViewState } from '@shared/queue/viewState';
import { STATUS_EMOJI } from '@shared/queue/statusEmoji';
import ProgressBar from './ProgressBar';
import type { GenericTask, TaskKind } from '@shared/queue/types';
import { useMemo } from 'react';
import { AlertCircle } from 'lucide-react';

interface TaskPlatformViewProps {
  moduleKind: TaskKind;
  /** 按 task 关联 ID 过滤（如 model.id），不传则显示该 module 全部 */
  filterId?: string;
  /** 紧凑模式（行内展示）*/
  compact?: boolean;
}

function matchFilterId(task: GenericTask, filterId: string): boolean {
  const lower = filterId.toLowerCase();
  if (task.id.toLowerCase().includes(lower)) return true;
  if (task.name.toLowerCase().includes(lower)) return true;
  if (task.moduleKind === 'model' && task.payload.modelId.toLowerCase().includes(lower)) return true;
  if (task.moduleKind === 'diagnostic' && task.payload.issueId.toLowerCase().includes(lower)) return true;
  if (task.moduleKind === 'asset' && task.payload.filePath.toLowerCase().includes(lower)) return true;
  return false;
}

export default function TaskPlatformView({ moduleKind, filterId, compact = false }: TaskPlatformViewProps) {
  // 订阅 tasks Map (引用稳定)
  const tasksMap = useTaskPlatformStore((s) => s.tasks);
  const loadStatus = useTaskPlatformStore((s) => s.loadStatus);
  const error = useTaskPlatformStore((s) => s.error);
  const storeCancelTask = useTaskPlatformStore((s) => s.cancelTask);
  const storeRetryTask = useTaskPlatformStore((s) => s.retryTask);
  const storePauseTask = useTaskPlatformStore((s) => s.pauseTask);

  // 按 moduleKind + filterId 过滤 (useMemo 稳定)
  const filteredTasks = useMemo(() => {
    const tasks: GenericTask[] = [];
    for (const t of tasksMap.values()) {
      if (t.moduleKind !== moduleKind) continue;
      if (filterId && !matchFilterId(t, filterId)) continue;
      tasks.push(t);
    }
    return tasks;
  }, [tasksMap, moduleKind, filterId]);

  const viewState = useMemo(
    () => deriveModuleViewState(filteredTasks, loadStatus, error),
    [filteredTasks, loadStatus, error],
  );

  // ── loading ──
  if (viewState.kind === 'loading') {
    return (
      <div
        data-testid="task-platform-view-skeleton"
        className="flex flex-col gap-1.5 p-2"
        aria-busy="true"
      >
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-2 h-8 px-2 bg-muted/30 rounded animate-pulse"
          >
            <div className="w-5 h-5 rounded-full bg-muted shrink-0" />
            <div className="h-2.5 flex-1 bg-muted rounded" />
            <div className="h-2.5 w-12 bg-muted rounded shrink-0" />
            <div className="h-2.5 w-20 bg-muted rounded shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  // ── empty ──
  if (viewState.kind === 'empty') {
    return (
      <div
        data-testid="task-platform-view-empty"
        className="flex flex-col items-center justify-center py-8 text-xs text-muted-foreground"
      >
        <p className="text-base mb-1">✨</p>
        <p className="font-medium">暂无任务</p>
      </div>
    );
  }

  // ── error ──
  if (viewState.kind === 'error') {
    return (
      <div
        data-testid="task-platform-view-error"
        className="flex flex-col items-center justify-center py-8 text-xs text-muted-foreground px-4"
      >
        <AlertCircle className="w-5 h-5 text-destructive mb-2" />
        <p className="font-medium text-foreground">加载任务失败</p>
        <p className="text-muted-foreground/70 mt-0.5 max-w-md text-center break-all">
          {viewState.error ?? '未知错误'}
        </p>
      </div>
    );
  }

  // ── ready ──
  const rowHeight = compact ? 'h-7' : 'h-9';

  return (
    <div data-testid="task-platform-view-ready" className="flex flex-col">
      {filteredTasks.map((task) => {
        const isFailed = task.status === 'failed';
        const hasError = isFailed && task.errorMessage;
        return (
        <div
          key={task.id}
          data-testid={`task-platform-row-${task.id}`}
          className={`flex items-center gap-2 px-3 border-b border-border/50 text-xs hover:bg-muted/30 transition-colors ${hasError ? 'py-1' : rowHeight}`}
        >
          {/* 状态 emoji */}
          <span className="shrink-0 self-start mt-0.5" title={task.status}>
            {STATUS_EMOJI[task.status]}
          </span>

          {/* 任务名称 + 错误信息 */}
          <span className="flex-1 truncate min-w-0">
            <span className="text-foreground">{task.name}</span>
            {hasError && (
              <span
                className="block text-[10px] text-red-400 truncate mt-0.5"
                data-testid={`task-platform-error-${task.id}`}
                title={task.errorMessage!}
              >
                {task.errorMessage}
              </span>
            )}
          </span>

          {/* 进度条 (仅 running) */}
          {task.status === 'running' && (
            <div className="w-20 shrink-0">
              <ProgressBar status={task.status} progress={task.progress} />
            </div>
          )}

          {/* 状态文本 */}
          <span className="text-muted-foreground shrink-0 w-12 text-right">
            {task.status}
          </span>

          {/* 操作按钮 */}
          <span className="shrink-0 flex gap-1">
            {(task.status === 'running' || task.status === 'pending') && (
              <button
                type="button"
                onClick={() => storeCancelTask(task.id)}
                data-testid={`task-platform-cancel-${task.id}`}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                取消
              </button>
            )}
            {isFailed && (
              <button
                type="button"
                onClick={() => storeRetryTask(task.id)}
                data-testid={`task-platform-retry-${task.id}`}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                重试
              </button>
            )}
            {task.status === 'paused' && (
              <button
                type="button"
                onClick={() => storePauseTask(task.id)}
                data-testid={`task-platform-retry-${task.id}`}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                重试
              </button>
            )}
          </span>
        </div>
      );
      })}
    </div>
  );
}
