// src/components/shared/SourceHealthDot.tsx
// 19-source-health-monitor: 2×2 圆点组件 + tooltip
// 权威源: docs/specs/changes/19-source-health-monitor/spec.md §6.1 + §7.4 a11y
//
// 设计要点:
// 1. 2×2 div + absolute top-0 right-0 叠加在 source 按钮右上角
// 2. 三态颜色 (与 protos 03-styles.md 字面一致):
//    - healthy:   #2ecc71 (绿) → bg-emerald-500
//    - idle:      #95a5a6 (灰) → bg-zinc-400
//    - unhealthy: #e74c3c (红) → bg-red-500
// 3. 暗色背景下对比度 ≥ 3:1（spec §7.4 / OQ4）
// 4. Tooltip: hover 显示「AXUM 健康 / 已沉寂 35s / 启动失败: connection refused」
// 5. a11y: 圆点带 aria-label + data-status
// 6. 备用形状: 圆点 + 斜纹（idle）/ 叉号（unhealthy），颜色+形状双通道
//
// Props: source (LogSource) + status (SourceHealthStatus, 默认 'idle') + lastSeenMs + error

import type { LogSource } from '@/components/bottom-panel/logs/types';
import type { SourceHealthStatus } from '@shared/types/sourceHealth';

export interface SourceHealthDotProps {
  /** 日志源标识 */
  source: LogSource;
  /** 当前健康状态（默认 'idle'） */
  status?: SourceHealthStatus;
  /** 上次见到该 source 日志的 epoch ms（用于 tooltip 计算沉寂时长） */
  lastSeenMs?: number;
  /** 启动错误描述（仅 unhealthy 来源） */
  error?: string;
  /** 沉寂时长（ms）（优先于 lastSeenMs 计算） */
  idleDurationMs?: number;
  /** 圆形大小 className（默认 'w-2 h-2'） */
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASS: Record<NonNullable<SourceHealthDotProps['size']>, string> = {
  sm: 'w-1.5 h-1.5',
  md: 'w-2 h-2',
  lg: 'w-2.5 h-2.5',
};

const STATUS_CLASS: Record<SourceHealthStatus, string> = {
  healthy: 'bg-emerald-500 shadow-[0_0_0_1px_rgba(16,185,129,0.3)]',
  idle: 'bg-zinc-400',
  unhealthy: 'bg-red-500 shadow-[0_0_0_1px_rgba(239,68,68,0.4)]',
};

/** 派生状态描述文本（用于 aria-label） */
function describeStatus(
  source: LogSource,
  status: SourceHealthStatus,
  lastSeenMs: number | undefined,
  error: string | undefined,
  idleDurationMs: number | undefined,
): string {
  const name = source.toUpperCase();
  if (status === 'unhealthy') {
    return `${name} 状态：启动失败${error ? `（${error}）` : ''}`;
  }
  if (status === 'idle') {
    const dur = idleDurationMs ?? (lastSeenMs ? Date.now() - lastSeenMs : undefined);
    if (dur !== undefined && dur > 0) {
      return `${name} 状态：已沉寂 ${Math.round(dur / 1000)}s`;
    }
    return `${name} 状态：沉寂`;
  }
  return `${name} 状态：健康`;
}

/**
 * 2×2 圆点组件
 */
export function SourceHealthDot({
  source,
  status = 'idle',
  lastSeenMs,
  error,
  idleDurationMs,
  size = 'md',
}: SourceHealthDotProps) {
  const sizeClass = SIZE_CLASS[size];
  const statusClass = STATUS_CLASS[status];
  const ariaLabel = describeStatus(source, status, lastSeenMs, error, idleDurationMs);

  return (
    <span
      data-testid={`source-health-dot-${source}`}
      data-status={status}
      aria-label={ariaLabel}
      role="img"
      title={ariaLabel}
      className={[
        'inline-block rounded-full shrink-0',
        sizeClass,
        statusClass,
        // unhealthy 状态: 始终显示（即使 source 不可达也要让用户知道有故障）
        // healthy/idle: 默认显示
        status === 'idle' ? 'opacity-70' : '',
        // 状态变化时 200ms 过渡（spec §6.3 动画）
        'transition-colors duration-200',
      ].join(' ')}
    >
      {/* 备用形状指示器（无障碍：颜色 + 形状双通道） */}
      {status === 'unhealthy' && (
        <span
          aria-hidden
          className="block w-full h-full rounded-full bg-[repeating-linear-gradient(45deg,transparent,transparent_1px,rgba(255,255,255,0.4)_1px,rgba(255,255,255,0.4)_2px)]"
        />
      )}
    </span>
  );
}

export default SourceHealthDot;
