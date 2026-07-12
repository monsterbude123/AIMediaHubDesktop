// src/components/bottom-panel/queue/BottomPanelQueueView.tsx
// 16-bottom-panel-queue: 主容器 (4 状态分发 + 协调 hooks + 批量操作)
// Authority: spec §S1 + §S7 + prototypes/queue-view.md §4-5
// 设计: 4 状态互斥分发 (loading/error/empty/ready)

import { useCallback, useMemo, useState } from 'react';
import { usePanelStore } from '@shared/stores/panelStore';
import { useQueueStore, selectTasks, selectLoadStatus, selectError, selectTasksCount } from '@stores/queueStore';
import { useQueueSortStore, selectSortBy } from '@stores/queueSortStore';
import { useQueueData } from '@/hooks/useQueueData';
import { useQueueSse } from '@/hooks/useQueueSse';
import { useQueueActions } from '@/hooks/useQueueActions';
import { deriveQueueViewState } from '@shared/validators/queueView';
import { isValidTaskStatus } from '@shared/validators/task';
import type { Task, TaskStatus } from '@shared/types/task';
import QueueToolbar from './QueueToolbar';
import QueueFilter from './QueueFilter';
import QueueList from './QueueList';
import QueueSkeleton from './QueueSkeleton';
import EmptyQueueState from './EmptyQueueState';
import QueueErrorState from './QueueErrorState';
import BatchConfirmDialog, { type BatchOpType } from './BatchConfirmDialog';

export default function BottomPanelQueueView() {
  // ── Stores (精确订阅, 避免无关 re-render) ──
  const tasks = useQueueStore(selectTasks);
  const loadStatus = useQueueStore(selectLoadStatus);
  const error = useQueueStore(selectError);
  const totalCount = useQueueStore(selectTasksCount);
  const sortBy = useQueueSortStore(selectSortBy);
  const activeTab = usePanelStore((s) => s.activeBottomPanelTab);
  const sseConnected = useQueueStore((s) => s.sseConnected);

  // ── 状态过滤 (P1, 默认空 = 全部) ──
  const [filter, setFilter] = useState<Set<TaskStatus>>(() => new Set());
  const handleFilterToggle = useCallback((status: TaskStatus) => {
    setFilter((prev) => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  }, []);
  const handleFilterClear = useCallback(() => setFilter(new Set()), []);

  // ── 批量操作 ──
  const actions = useQueueActions();
  const [batchDialog, setBatchDialog] = useState<{
    open: boolean;
    op: BatchOpType;
    ids: string[];
  }>({ open: false, op: 'pause', ids: [] });

  // ── 数据拉取 + SSE 订阅 ──
  // SSE 仅在 queue tab 激活时订阅 (INV-005)
  const sseActive = activeTab === 'queue';
  const { refresh } = useQueueData({ active: sseActive });
  useQueueSse({ active: sseActive });

  // ── 派生视图状态 (INV-004 严格判定) ──
  const viewState = useMemo(
    () => deriveQueueViewState(tasks.size, loadStatus, error),
    [tasks.size, loadStatus, error],
  );

  // ── 过滤后任务 (P1) ──
  const filteredTasks = useMemo<Task[]>(() => {
    if (filter.size === 0) return Array.from(tasks.values());
    return Array.from(tasks.values()).filter((t) => filter.has(t.status));
  }, [tasks, filter]);

  // ── 批量操作 handlers ──
  const openBatchDialog = useCallback((op: BatchOpType, ids: string[]) => {
    setBatchDialog({ open: true, op, ids });
  }, []);

  const handleBatchPause = useCallback(() => {
    const ids: string[] = [];
    for (const t of tasks.values()) {
      if (t.status === 'running') ids.push(t.id);
    }
    if (ids.length === 0) return;
    openBatchDialog('pause', ids);
  }, [tasks, openBatchDialog]);

  const handleBatchCancel = useCallback(() => {
    const ids: string[] = [];
    for (const t of tasks.values()) {
      if (t.status === 'running' || t.status === 'pending' || t.status === 'paused') {
        ids.push(t.id);
      }
    }
    if (ids.length === 0) return;
    openBatchDialog('cancel', ids);
  }, [tasks, openBatchDialog]);

  const handleBatchRetry = useCallback(() => {
    const ids: string[] = [];
    for (const t of tasks.values()) {
      if (t.status === 'failed') ids.push(t.id);
    }
    if (ids.length === 0) return;
    openBatchDialog('retry', ids);
  }, [tasks, openBatchDialog]);

  const handleDeleteCompleted = useCallback(() => {
    const ids: string[] = [];
    for (const t of tasks.values()) {
      if (t.status === 'completed' || t.status === 'cancelled') ids.push(t.id);
    }
    if (ids.length === 0) return;
    openBatchDialog('clear', ids);
  }, [tasks, openBatchDialog]);

  // ── 批量确认 ──
  const handleBatchConfirm = useCallback(async () => {
    const { op, ids } = batchDialog;
    try {
      switch (op) {
        case 'pause':
          await actions.batchPause(ids);
          break;
        case 'cancel':
          await actions.batchCancel(ids);
          break;
        case 'retry':
          await actions.batchRetry(ids);
          break;
        case 'clear':
          await actions.deleteCompleted();
          break;
      }
    } catch {
      // toast 已由 useQueueActions 处理
    }
  }, [batchDialog, actions]);

  // ── 4 状态分发 ──
  const renderContent = () => {
    switch (viewState.kind) {
      case 'loading':
        return <QueueSkeleton />;
      case 'error':
        return (
          <QueueErrorState
            error={viewState.error}
            onRetry={() => {
              void refresh();
            }}
          />
        );
      case 'empty':
        return <EmptyQueueState />;
      case 'ready': {
        const allTasks = Array.from(tasks.values());
        return (
          <>
            <QueueToolbar
              tasks={allTasks}
              totalCount={totalCount}
              filteredCount={filteredTasks.length}
              sortBy={sortBy}
              onBatchPause={handleBatchPause}
              onBatchCancel={handleBatchCancel}
              onBatchRetry={handleBatchRetry}
              onDeleteCompleted={handleDeleteCompleted}
              onRefresh={() => {
                void refresh();
              }}
            />
            <QueueFilter
              selected={filter}
              onToggle={handleFilterToggle}
              onClear={handleFilterClear}
              total={totalCount}
            />
            {filteredTasks.length === 0 ? (
              <EmptyQueueState />
            ) : (
              <QueueList
                tasks={filteredTasks}
                sortBy={sortBy}
                onCancel={(id) => void actions.cancelTask(id)}
                onRetry={(id) => void actions.retryTask(id)}
              />
            )}
            <SseIndicator connected={sseConnected} />
          </>
        );
      }
    }
  };

  return (
    <div
      data-testid="bottom-panel-queue-view"
      className="flex flex-col h-full w-full"
    >
      {renderContent()}
      <BatchConfirmDialog
        open={batchDialog.open}
        onOpenChange={(open) => setBatchDialog((prev) => ({ ...prev, open }))}
        operation={batchDialog.op}
        count={batchDialog.ids.length}
        onConfirm={() => {
          void handleBatchConfirm();
        }}
      />
    </div>
  );
}

// ── SSE 连接指示器 (P1, 不阻塞主功能) ──
function SseIndicator({ connected }: { connected: boolean }) {
  return (
    <div
      data-testid="queue-sse-indicator"
      data-connected={connected}
      className="absolute bottom-1 right-2 flex items-center gap-1 text-[10px] text-muted-foreground/60"
      title={connected ? '实时连接已建立' : '实时连接已断开'}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          connected ? 'bg-green-500' : 'bg-red-500'
        }`}
      />
      {connected ? 'Live' : 'Offline'}
    </div>
  );
}

// 重新导出供测试使用
export { isValidTaskStatus };
