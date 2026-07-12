// src/components/bottom-panel/queue/EmptyQueueState.tsx
// 16-bottom-panel-queue: 空数据状态
// Authority: spec §S7 + prototypes/queue-view.md 图 B
// 视觉与 12-logs / 15-problems 空状态风格一致

export default function EmptyQueueState() {
  return (
    <div
      data-testid="queue-empty-state"
      className="flex flex-col items-center justify-center h-full w-full text-xs text-muted-foreground"
    >
      <p className="text-base mb-1">✨</p>
      <p className="font-medium">队列为空</p>
      <p className="text-muted-foreground/70 mt-0.5">暂无运行中的任务</p>
    </div>
  );
}
