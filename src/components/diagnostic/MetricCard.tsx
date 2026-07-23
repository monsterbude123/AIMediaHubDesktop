// MetricCard — 实时指标卡片
// Phase C2: 4×1 指标行内的单卡，含迷你进度条

export type MetricColor = 'primary' | 'info' | 'warning';

export interface MetricCardProps {
  label: string;
  value: string;
  percentage: number; // 0-100
  color: MetricColor;
  unit?: string;
  isLoading?: boolean;
}

const COLOR_BAR_MAP: Record<MetricColor, string> = {
  primary: 'bg-primary',
  info: 'bg-[#3B82F6]',
  warning: 'bg-[#F59E0B]',
};

export function MetricCard({
  label,
  value,
  percentage,
  color,
  unit,
  isLoading = false,
}: MetricCardProps) {
  if (isLoading) {
    return (
      <div
        data-testid={`metric-card-${label}-loading`}
        className="flex flex-col gap-1.5 p-3 rounded-md border border-border bg-card"
      >
        <span className="text-[11px] text-muted-foreground">{label}</span>
        <span className="text-sm font-mono text-muted-foreground">--</span>
        {unit && (
          <span className="text-[10px] text-muted-foreground/50">{unit}</span>
        )}
        <div className="h-1.5 rounded-full bg-muted w-full" />
      </div>
    );
  }

  const clampedPercentage = Math.max(0, Math.min(100, percentage));

  return (
    <div
      data-testid={`metric-card-${label}`}
      className="flex flex-col gap-1.5 p-3 rounded-md border border-border bg-card"
    >
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span className="text-sm font-mono">
        {value}
        {unit && (
          <span className="text-[10px] text-muted-foreground ml-0.5">{unit}</span>
        )}
      </span>
      {/* 迷你进度条 */}
      <div className="h-1.5 rounded-full bg-muted w-full">
        <div
          data-testid={`metric-card-bar-${label}`}
          className={`h-full rounded-full transition-all duration-300 ${COLOR_BAR_MAP[color]}`}
          style={{ width: `${clampedPercentage}%` }}
        />
      </div>
    </div>
  );
}

export default MetricCard;
