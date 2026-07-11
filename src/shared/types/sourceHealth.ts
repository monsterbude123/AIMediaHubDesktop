// src/shared/types/sourceHealth.ts
// 19-source-health-monitor: 源健康度域模型类型
// 权威源: docs/specs/changes/19-source-health-monitor/contracts/domain-models.md §1

import type { LogSource } from '@/components/bottom-panel/logs/types';

/** 三态健康度（与 domain-models.md §1.3 INV-SH-01 字面一致） */
export type SourceHealthStatus = 'healthy' | 'idle' | 'unhealthy';

/** SourceHealth — 单 source 状态（前端内存态，运行时派生） */
export interface SourceHealth {
  source: LogSource;
  status: SourceHealthStatus;
  /** 上次收到该 source 日志的 epoch ms（0 = 启动后无日志） */
  lastSeenMs: number;
  /** 启动联通时的 ready_ms（仅 healthy 来源） */
  readyMs?: number;
  /** 启动错误描述（仅 unhealthy 来源） */
  error?: string;
  /** 当前沉寂时长 ms（仅 idle 来源，运行时计算） */
  idleDurationMs?: number;
  /** 上次进入 idle 的时间（用于 emit 幂等窗口） */
  firstSeenIdleAtMs?: number;
}

/** 10 source × SourceHealthStatus 映射（useSourceHealth 暴露） */
export type SourceHealthMap = Record<LogSource, SourceHealthStatus>;

/** useSourceHealth hook 返回类型（与 domain-models.md §1.3 UseSourceHealthResult 对齐） */
export interface UseSourceHealthResult {
  healthMap: SourceHealthMap;
  /** 详细状态（含 lastSeenMs / idleDurationMs 等运行时派生字段） */
  detailedHealth: Record<LogSource, SourceHealth>;
  lastSeenBySource: Map<LogSource, number>;
  /** 联通检测是否完成（true = 已收到联通响应或已降级） */
  isReady: boolean;
  /** 启动时间锚点（用于相对时间显示） */
  startTime: number;
  /** 手动触发重试联通（用于 banner "重试" 按钮） */
  retryConnectivity: () => Promise<void>;
}

/** 10 source 字面量（与 contracts/domain-models.md §3.5 字面一致） */
export const ALL_SOURCES: readonly LogSource[] = [
  'axum',
  'scanner',
  'db',
  'asset',
  'plugin',
  'aigc',
  'http',
  'diagnostic',
  'sse',
  'workbench',
] as const;

/** 初始 healthMap（启动期未联通前，10 source 全部 idle） */
export const INITIAL_HEALTH_MAP: SourceHealthMap = ALL_SOURCES.reduce(
  (acc, src) => {
    acc[src] = 'idle';
    return acc;
  },
  {} as SourceHealthMap,
);
