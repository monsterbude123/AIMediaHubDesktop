// src/components/bottom-panel/logs/SourceHealthBanner.tsx
// 19-source-health-monitor: 异常提示条（折叠/展开）
// 权威源: docs/specs/changes/19-source-health-monitor/spec.md §6.3
//
// 行为契约:
// 1. 数据源: detailedHealth (来自 useSourceHealth().detailedHealth)
// 2. 过滤 idle/unhealthy source
// 3. 文案: idle = "AXUM 已沉寂 35s" / unhealthy = "SCANNER 启动失败: connection refused"
// 4. 折叠: > 3 个 source 异常 → 显示 "N 个 source 异常" + 展开按钮
// 5. 动画: 200ms 淡入淡出 (Tailwind transition-opacity)
// 6. 位置: SseReconnectBanner 下方（LogsView 集成）
// 7. 状态变化时 200ms 过渡（Tailwind transition-all duration-200）
//
// a11y (spec §7.4):
// - role="status" + aria-live="polite"
// - data-testid 暴露便于 E2E 断言

import { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, ChevronDown, ChevronUp, Wifi } from 'lucide-react';
import type { LogSource } from '@/components/bottom-panel/logs/types';
import type { SourceHealth } from '@shared/types/sourceHealth';

/** 折叠阈值（spec §6.3 "超过 3 个 source 异常"） */
const FOLD_THRESHOLD = 3;

export interface SourceHealthBannerProps {
  /** 详细健康度（含 lastSeenMs / idleDurationMs）来自 useSourceHealth */
  detailedHealth: Record<LogSource, SourceHealth>;
  /** 折叠阈值（默认 3）— 用于测试覆盖 */
  foldThreshold?: number;
}

/** 派生异常 source 列表（idle + unhealthy） */
function collectAbnormal(
  detailedHealth: Record<LogSource, SourceHealth>,
): SourceHealth[] {
  return Object.values(detailedHealth).filter(
    (h) => h.status === 'idle' || h.status === 'unhealthy',
  );
}

/** 派生文案 + 严重程度（用于图标与样式） */
function describeHealth(h: SourceHealth): {
  text: string;
  severity: 'idle' | 'unhealthy';
} {
  if (h.status === 'unhealthy') {
    return {
      text: `${h.source.toUpperCase()} 启动失败${h.error ? `: ${h.error}` : ''}`,
      severity: 'unhealthy',
    };
  }
  // idle
  const dur = h.idleDurationMs ?? 0;
  const seconds = Math.round(dur / 1000);
  return {
    text: `${h.source.toUpperCase()} 已沉寂 ${seconds}s`,
    severity: 'idle',
  };
}

export function SourceHealthBanner({
  detailedHealth,
  foldThreshold = FOLD_THRESHOLD,
}: SourceHealthBannerProps) {
  const abnormal = useMemo(() => collectAbnormal(detailedHealth), [detailedHealth]);
  const [expanded, setExpanded] = useState(false);

  // 0 异常 → 不渲染
  if (abnormal.length === 0) {
    return null;
  }

  const shouldFold = abnormal.length > foldThreshold;
  const hasUnhealthy = abnormal.some((h) => h.status === 'unhealthy');

  // 折叠态：仅显示摘要 + 展开按钮
  if (shouldFold && !expanded) {
    return (
      <div
        data-testid="source-health-banner"
        data-testid-collapsed="source-health-banner-collapsed"
        role="status"
        aria-live="polite"
        className={`flex items-center justify-between gap-2 px-3 py-1.5 border-b text-xs transition-all duration-200 ${
          hasUnhealthy
            ? 'bg-red-500/10 border-red-500/30 text-red-400'
            : 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400'
        }`}
      >
        <div className="flex items-center gap-2">
          {hasUnhealthy ? (
            <AlertCircle className="w-3 h-3" />
          ) : (
            <AlertTriangle className="w-3 h-3" />
          )}
          <span data-testid="source-health-banner-summary">
            {abnormal.length} 个 source 异常
          </span>
        </div>
        <button
          data-testid="source-health-banner-expand"
          onClick={() => setExpanded(true)}
          type="button"
          className="flex items-center gap-1 px-2 py-0.5 hover:bg-foreground/10 rounded transition-colors"
          aria-label="展开异常详情"
        >
          <ChevronDown className="w-3 h-3" />
          展开
        </button>
      </div>
    );
  }

  // 展开态 / 正常态（≤ foldThreshold 个异常）：逐条显示
  return (
    <div
      data-testid="source-health-banner"
      role="status"
      aria-live="polite"
      className={`px-3 py-1.5 border-b text-xs transition-all duration-200 ${
        hasUnhealthy
          ? 'bg-red-500/10 border-red-500/30'
          : 'bg-yellow-500/10 border-yellow-500/30'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2 text-muted-foreground">
          {hasUnhealthy ? (
            <AlertCircle className="w-3 h-3 text-red-400" />
          ) : (
            <AlertTriangle className="w-3 h-3 text-yellow-400" />
          )}
          <span>源健康度异常</span>
        </div>
        {shouldFold && (
          <button
            data-testid="source-health-banner-collapse"
            onClick={() => setExpanded(false)}
            type="button"
            className="flex items-center gap-1 px-2 py-0.5 hover:bg-foreground/10 rounded transition-colors text-muted-foreground"
            aria-label="折叠异常详情"
          >
            <ChevronUp className="w-3 h-3" />
            收起
          </button>
        )}
      </div>
      <ul className="space-y-0.5">
        {abnormal.map((h) => {
          const desc = describeHealth(h);
          return (
            <li
              key={h.source}
              data-testid={`source-health-banner-item-${h.source}`}
              data-severity={desc.severity}
              className={`flex items-center gap-1.5 ${
                desc.severity === 'unhealthy' ? 'text-red-400' : 'text-yellow-400'
              }`}
            >
              {desc.severity === 'unhealthy' ? (
                <AlertCircle className="w-3 h-3 shrink-0" />
              ) : (
                <Wifi className="w-3 h-3 shrink-0 opacity-50" />
              )}
              <span>{desc.text}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default SourceHealthBanner;
