// HealthGrid — 3×2 健康状态网格
// Phase C1: 容器组件，数据来自 connectivity API

import HealthCard from './HealthCard';
import type { HealthCardStatus } from './HealthCard';

export interface HealthGridSource {
  source: string;
  label: string;
  status: HealthCardStatus;
  description?: string;
  detail?: string;
}

export interface HealthGridProps {
  sources: HealthGridSource[];
  isLoading?: boolean;
  isError?: boolean;
  onCardClick?: (source: string) => void;
}

/** 默认 10 source labels */
const DEFAULT_SOURCE_LABELS: Record<string, string> = {
  axum: 'Axum',
  scanner: 'Scanner',
  db: 'DB',
  asset: 'Asset',
  plugin: 'Plugin',
  aigc: 'AIGC',
  http: 'HTTP',
  diagnostic: 'Diagnostic',
  sse: 'SSE',
  workbench: 'Workbench',
};

export function HealthGrid({
  sources,
  isLoading = false,
  isError = false,
  onCardClick,
}: HealthGridProps) {
  // Loading: 6 张 skeleton 卡片
  if (isLoading) {
    return (
      <div
        data-testid="health-grid-loading"
        className="grid grid-cols-3 gap-3"
      >
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            data-testid={`health-grid-skeleton-${i}`}
            className="flex flex-col gap-1.5 p-3 rounded-md border border-border bg-muted animate-pulse"
          >
            <div className="flex items-center gap-1.5">
              <div className="h-3 w-16 bg-muted-foreground/20 rounded" />
              <div className="w-2.5 h-2.5 rounded-full bg-muted-foreground/20" />
            </div>
            <div className="h-4 w-10 bg-muted-foreground/20 rounded" />
            <div className="h-3 w-full bg-muted-foreground/10 rounded" />
          </div>
        ))}
      </div>
    );
  }

  // Error: 全部 gray dot + "未知"
  if (isError) {
    return (
      <div
        data-testid="health-grid-error"
        className="grid grid-cols-3 gap-3"
      >
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="flex flex-col gap-1.5 p-3 rounded-md border border-muted bg-card"
          >
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">
                {DEFAULT_SOURCE_LABELS[`source-${i}`] ?? `源 ${i + 1}`}
              </span>
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-muted-foreground" />
            </div>
            <span className="text-sm font-semibold text-muted-foreground">未知</span>
          </div>
        ))}
      </div>
    );
  }

  // Empty / Normal: 展示 sources
  const displaySources: HealthGridSource[] =
    sources.length > 0
      ? sources
      : Object.entries(DEFAULT_SOURCE_LABELS).slice(0, 6).map(([source, label]) => ({
          source,
          label,
          status: 'green' as HealthCardStatus,
        }));

  return (
    <div data-testid="health-grid" className="grid grid-cols-3 gap-3">
      {displaySources.map((s) => (
        <HealthCard
          key={s.source}
          source={s.source}
          label={s.label}
          status={s.status}
          description={s.description}
          detail={s.detail}
          onClick={onCardClick ? () => onCardClick(s.source) : undefined}
        />
      ))}
    </div>
  );
}

export default HealthGrid;
