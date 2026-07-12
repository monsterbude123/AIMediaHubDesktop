// src/components/bottom-panel/queue/QueueSkeleton.tsx
// 16-bottom-panel-queue: 加载骨架 (3 行 shimmer + 4 按钮骨架)
// Authority: spec §S1 + prototypes/queue-view.md 图 D
// 风格与 12-logs / 15-problems Skeleton 一致

export default function QueueSkeleton() {
  return (
    <div
      data-testid="queue-skeleton"
      className="flex flex-col h-full w-full"
      aria-busy="true"
    >
      {/* 工具栏骨架 */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border bg-card/30 shrink-0">
        <div className="h-5 w-24 bg-muted rounded animate-pulse" />
        <div className="h-5 w-24 bg-muted rounded animate-pulse" />
        <div className="flex-1" />
        <div className="h-5 w-16 bg-muted rounded animate-pulse" />
        <div className="h-5 w-16 bg-muted rounded animate-pulse" />
        <div className="h-5 w-16 bg-muted rounded animate-pulse" />
        <div className="h-5 w-16 bg-muted rounded animate-pulse" />
      </div>

      {/* 列表行骨架 */}
      <div className="flex-1 p-2 space-y-1.5">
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
    </div>
  );
}
