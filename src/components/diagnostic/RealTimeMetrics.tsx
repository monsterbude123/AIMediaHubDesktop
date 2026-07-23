// RealTimeMetrics — 4×1 实时指标
// Phase C2: 容器组件，4 列 grid (CPU/内存/GPU/网络)

import MetricCard from './MetricCard';
import type { MetricColor } from './MetricCard';

export interface RealTimeMetric {
  label: string;
  value: string;
  percentage: number;
  color: MetricColor;
  unit?: string;
}

export interface RealTimeMetricsProps {
  metrics: RealTimeMetric[];
  isLoading?: boolean;
}

/** 默认 4 列指标 */
const DEFAULT_METRICS: RealTimeMetric[] = [
  { label: 'CPU', value: '--', percentage: 0, color: 'primary', unit: '%' },
  { label: '内存', value: '--', percentage: 0, color: 'info', unit: '%' },
  { label: 'GPU', value: '--', percentage: 0, color: 'warning', unit: '%' },
  { label: '网络', value: '--', percentage: 0, color: 'primary', unit: 'KB/s' },
];

export function RealTimeMetrics({
  metrics,
  isLoading = false,
}: RealTimeMetricsProps) {
  const displayMetrics: RealTimeMetric[] =
    metrics.length > 0 ? metrics : DEFAULT_METRICS;

  return (
    <div
      data-testid="real-time-metrics"
      className="grid grid-cols-4 gap-3"
    >
      {displayMetrics.map((m) => (
        <MetricCard
          key={m.label}
          label={m.label}
          value={isLoading ? '--' : m.value}
          percentage={isLoading ? 0 : m.percentage}
          color={m.color}
          unit={m.unit}
          isLoading={isLoading}
        />
      ))}
    </div>
  );
}

export default RealTimeMetrics;
