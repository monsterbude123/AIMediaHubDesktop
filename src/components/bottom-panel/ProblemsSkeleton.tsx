// src/components/bottom-panel/ProblemsSkeleton.tsx
// 15-bottom-panel-problems: 加载骨架（5 行 shimmer）
// Authority: spec §S1 + design §2.7 D7 方案 A
// 风格与 12-logs Skeleton 一致

export default function ProblemsSkeleton() {
  return (
    <div
      data-testid="problems-skeleton"
      className="flex flex-col h-full w-full p-2 gap-1.5"
      aria-busy="true"
    >
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-2 h-7 px-2 bg-muted/30 rounded animate-pulse"
        >
          <div className="w-3 h-3 rounded-full bg-muted" />
          <div className="h-2.5 flex-1 bg-muted rounded" />
          <div className="h-2.5 w-16 bg-muted rounded" />
          <div className="h-2.5 w-12 bg-muted rounded" />
        </div>
      ))}
    </div>
  );
}
