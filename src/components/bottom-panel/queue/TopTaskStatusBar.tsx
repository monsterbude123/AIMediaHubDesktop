// src/components/bottom-panel/queue/TopTaskStatusBar.tsx
// 21-queue-platform: 紧凑型顶部任务状态栏（嵌入 model-list / model-detail 页面顶部）
// Authority: docs/specs/changes/21-queue-platform/
// T23-B (2026-07-19): 订阅 T23-A 全平台 SSE 端点 /api/v1/aigc/stream
//   - 替换原 useTaskPlatformSse (21-queue-platform 32 事件 mock-first)
//   - 实际仅需 task.change 事件, 由 useAigcTaskStream 过滤后写 store

import { useTaskPlatformStore } from '@stores/taskPlatformStore';
import { useAigcTaskStream } from '../../../hooks/useAigcTaskStream';
import type { GenericTask, TaskKind } from '@shared/queue/types';
import { useMemo } from 'react';

/** Map.values() 迭代器包装 (避免 Map 原型链差异) */
function taskPlatformValues(map: Map<string, GenericTask>): IterableIterator<GenericTask> {
  return map.values();
}

interface TopTaskStatusBarProps {
  moduleKind: TaskKind;
  onViewQueue?: () => void;
}

type CompactStat = 'active' | 'completed' | 'failed';

export default function TopTaskStatusBar({ moduleKind, onViewQueue }: TopTaskStatusBarProps) {
  // T23-B (2026-07-19): 订阅 T23-A 全平台 SSE 端点 /api/v1/aigc/stream
  //   - 替换原 useTaskPlatformSse (mock-first 32 事件)
  //   - 实际只听 task.change 事件, 解析后 upsert 到 useTaskPlatformStore
  useAigcTaskStream({ active: true });

  // 订阅 tasks Map (引用稳定，仅在 store 写操作时变化)
  const tasksMap = useTaskPlatformStore((s) => s.tasks);

  // 按 moduleKind 过滤后计算统计 (useMemo 稳定引用)
  const stats: Record<CompactStat, number> = useMemo(() => {
    const result = { active: 0, completed: 0, failed: 0 };
    for (const t of taskPlatformValues(tasksMap)) {
      if (t.moduleKind !== moduleKind) continue;
      if (t.status === 'pending' || t.status === 'running' || t.status === 'cancelling') {
        result.active++;
      } else if (t.status === 'completed') {
        result.completed++;
      } else if (t.status === 'failed') {
        result.failed++;
      }
    }
    return result;
  }, [tasksMap, moduleKind]);

  const hasActive = stats.active > 0;
  const hasAnyTask = useMemo(() => {
    for (const t of taskPlatformValues(tasksMap)) {
      if (t.moduleKind === moduleKind) return true;
    }
    return false;
  }, [tasksMap, moduleKind]);

  return (
    <div
      data-testid="top-task-status-bar"
      className="flex items-center h-8 px-3 gap-3 bg-muted border-b text-xs shrink-0"
    >
      {hasActive ? (
        <>
          <span className="flex items-center gap-1">
            <span className="text-blue-500">🔄</span>
            <span className="font-medium text-foreground">{stats.active}</span>
            <span className="text-muted-foreground">活跃</span>
          </span>
        </>
      ) : null}

      {/* 已完成 / 失败 计数 — 即使无活跃任务也显示 (T23-B: completed/failed 单独追踪) */}
      {stats.completed > 0 && (
        <span className="flex items-center gap-1">
          <span className="text-green-500">✅</span>
          <span className="font-medium text-foreground">{stats.completed}</span>
          <span className="text-muted-foreground">完成</span>
        </span>
      )}
      {stats.failed > 0 && (
        <span className="flex items-center gap-1">
          <span className="text-red-500">❌</span>
          <span className="font-medium text-foreground">{stats.failed}</span>
          <span className="text-muted-foreground">失败</span>
        </span>
      )}

      {!hasActive && stats.completed === 0 && stats.failed === 0 && (
        <span className="text-muted-foreground">
          {hasAnyTask ? '无活跃任务' : '暂无任务'}
        </span>
      )}

      <div className="flex-1" />

      {onViewQueue && (
        <button
          type="button"
          onClick={onViewQueue}
          data-testid="top-task-status-bar-view-queue"
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          查看队列 →
        </button>
      )}
    </div>
  );
}
