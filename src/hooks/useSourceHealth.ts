// src/hooks/useSourceHealth.ts
// 19-source-health-monitor: 10 source 实时健康度监控 Hook
// 权威源: docs/specs/changes/19-source-health-monitor/{spec.md §6.2, contracts/domain-models.md §1.3, events.md §1.1-1.3, validation-rules.md §2.2-2.6}
//
// 状态机三态: healthy | idle | unhealthy
//   healthy ──[lastSeenMs ≥ thresholdMs]──> idle
//   idle    ──[新 logs:log]──────────────> healthy
//   healthy ──[联通返回 unhealthy]────────> unhealthy
//   unhealthy ──[手动 retry / 下次联通 healthy]──> healthy
//   idle    ──[联通返回 unhealthy]────────> unhealthy（保持）
//
// 副作用 1: 监听 logs:log CustomEvent → 更新 lastSeenBySource (INV-EV-01/02/03)
// 副作用 2: 监听 logs:status CustomEvent → 暂停/恢复 timer (R5)
// 副作用 3: 启动 1s 后调用 diagnosticsApi.getConnectivity() → 初始化 healthMap
// 副作用 4: checkIntervalMs 周期 setInterval 扫描 → 对比 now - lastSeenMs vs thresholdMs
// 副作用 5: healthy → idle 转换时调用 onIdleSource 回调（默认 noop）
//
// 不变式:
//   INV-SH-01: ∀ source ∈ 10 source: status ∈ {healthy, idle, unhealthy}
//   INV-SH-05: status 变化 = healthy → idle 必触发 onIdleSource 回调（idempotent）
//   INV-SH-06: 同一 source 同一 idle 周期内仅回调 1 次（firstSeenIdleAtMs 锁定）
//   INV-EV-04: 同一 source 在 cooldownMs 窗口内仅 emit 1 次

import { useCallback, useEffect, useRef, useState } from 'react';
import { diagnosticsApi } from '@shared/api-client';
import { useAppConfigStore } from '@shared/stores/appConfigStore';
import { DEFAULT_SOURCE_HEALTH_CONFIG } from '@shared/types/sourceHealthConfig';
import {
  ALL_SOURCES,
  INITIAL_HEALTH_MAP,
  type SourceHealth,
  type SourceHealthMap,
  type UseSourceHealthResult,
} from '@shared/types/sourceHealth';
import type { LogSource } from '@/components/bottom-panel/logs/types';
import type { LogEntry } from '@/components/bottom-panel/logs/types';
import type { LogStreamStatus } from '@/components/bottom-panel/logs/types';

export interface UseSourceHealthOptions {
  /** 源活跃度阈值（ms）— 超过此时长无新消息视为 idle。默认从 store 读 */
  thresholdMs?: number;
  /** 扫描周期（ms）— 周期 timer 触发间隔。默认从 store 读 */
  checkIntervalMs?: number;
  /** 诊断防抖时长（ms）— 同一 source idle 回调最小间隔。默认从 store 读 */
  cooldownMs?: number;
  /** idle 转换回调（spec §6.2 接入 emit_diagnostic_issue） */
  onIdleSource?: (event: { source: LogSource; idleDurationMs: number; lastSeenMs: number; thresholdMs: number; firstSeenIdleAtMs: number }) => void;
  /** 联通检测启动延迟（ms，默认 1000 — spec §5.1 "1s 内调用"） */
  connectivityDelayMs?: number;
}

/** 从 store 读取 3 字段的当前值（带默认值兜底） */
function readHealthConfig() {
  const state = useAppConfigStore.getState();
  return {
    thresholdMs:
      state.getSetting<number>('diagnostic.sourceHealthThresholdMs') ??
      DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthThresholdMs,
    checkIntervalMs:
      state.getSetting<number>('diagnostic.sourceHealthCheckIntervalMs') ??
      DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthCheckIntervalMs,
    cooldownMs:
      state.getSetting<number>('diagnostic.sourceHealthDiagCooldownMs') ??
      DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthDiagCooldownMs,
  };
}

/**
 * 计算 source 列表的 SourceHealth[]：将 lastSeenBySource 转换为详细 health 记录
 * 派生字段 idleDurationMs = now - lastSeenMs
 */
function deriveDetailedHealth(
  healthMap: SourceHealthMap,
  lastSeenBySource: Map<LogSource, number>,
  now: number,
): Record<LogSource, SourceHealth> {
  const result = {} as Record<LogSource, SourceHealth>;
  for (const source of ALL_SOURCES) {
    const lastSeenMs = lastSeenBySource.get(source) ?? 0;
    const status = healthMap[source];
    const health: SourceHealth = { source, status, lastSeenMs };
    if (status === 'idle' && lastSeenMs > 0) {
      health.idleDurationMs = now - lastSeenMs;
    }
    result[source] = health;
  }
  return result;
}

/**
 * 19-source-health-monitor 主 hook：10 source 实时健康度监控
 */
export function useSourceHealth(options: UseSourceHealthOptions = {}): UseSourceHealthResult {
  const {
    thresholdMs: thresholdOverride,
    checkIntervalMs: checkOverride,
    cooldownMs: cooldownOverride,
    onIdleSource,
    connectivityDelayMs = 1000,
  } = options;

  // 一次性读取 3 字段初值（store 已有默认值兜底）
  const initialConfig = readHealthConfig();
  const thresholdMs = thresholdOverride ?? initialConfig.thresholdMs;
  const checkIntervalMs = checkOverride ?? initialConfig.checkIntervalMs;
  const cooldownMs = cooldownOverride ?? initialConfig.cooldownMs;

  const startTime = useRef<number>(Date.now()).current;

  // ── 状态 ──
  const [healthMap, setHealthMap] = useState<SourceHealthMap>(() => ({ ...INITIAL_HEALTH_MAP }));
  const [lastSeenBySource] = useState<Map<LogSource, number>>(() => new Map());
  const [isReady, setIsReady] = useState(false);

  // 跟踪每个 source 的 firstSeenIdleAtMs（idle 周期的起点，用于 INV-SH-06 幂等）
  const firstSeenIdleAtMsRef = useRef<Map<LogSource, number>>(new Map());
  // 上次 emit 时刻（用于 cooldown 窗口）
  const lastEmittedAtRef = useRef<Map<LogSource, number>>(new Map());
  // SSE 连接状态（disconnected/closed → 暂停 timer，R5 缓解）
  const sseConnectedRef = useRef<boolean>(true);

  // onIdleSource 引用用 ref 持有，避免 hook 依赖导致重新订阅
  const onIdleSourceRef = useRef(onIdleSource);
  useEffect(() => {
    onIdleSourceRef.current = onIdleSource;
  }, [onIdleSource]);

  // ── 副作用 1: 监听 logs:log 事件 → 更新 lastSeenBySource + 状态机反转 ──
  useEffect(() => {
    const handler = (e: Event) => {
      const entry = (e as CustomEvent<LogEntry>).detail;
      if (!entry?.source) return;
      if (!ALL_SOURCES.includes(entry.source)) {
        // INV-EV-02: 非法 source 静默忽略
        return;
      }
      const source = entry.source;
      const now = Date.now();
      lastSeenBySource.set(source, now);

      // 状态机反转：idle/unhealthy → healthy
      setHealthMap((prev) => {
        if (prev[source] === 'healthy') return prev;
        // 清空 firstSeenIdleAtMs 与 lastEmittedAt（恢复后允许再次 emit）
        firstSeenIdleAtMsRef.current.delete(source);
        lastEmittedAtRef.current.delete(source);
        return { ...prev, [source]: 'healthy' };
      });
    };
    window.addEventListener('logs:log', handler);
    return () => window.removeEventListener('logs:log', handler);
    // 故意忽略 lastSeenBySource / setHealthMap 依赖（state ref / setter 稳定）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── 副作用 2: 监听 logs:status 事件 → 暂停/恢复 timer (R5) ──
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ status: LogStreamStatus }>).detail;
      // disconnected/closed/closed → 暂停；open/connecting → 恢复
      const connected = detail.status === 'open' || detail.status === 'connecting';
      sseConnectedRef.current = connected;
    };
    window.addEventListener('logs:status', handler);
    return () => window.removeEventListener('logs:status', handler);
  }, []);

  // ── 副作用 3: 启动 1s 后调用 diagnosticsApi.getConnectivity() ──
  useEffect(() => {
    let cancelled = false;
    const connectivityTimeout = setTimeout(async () => {
      try {
        const res = await diagnosticsApi.getConnectivity();
        if (cancelled) return;
        setHealthMap((prev) => {
          const next = { ...prev };
          for (const source of ALL_SOURCES) {
            const readiness = res.sources[source];
            if (!readiness) {
              // 缺失 source → 保持 idle（不假设）
              continue;
            }
            if (readiness.status === 'unhealthy') {
              next[source] = 'unhealthy';
            } else if (readiness.status === 'healthy') {
              // 启动 healthy：仅在该 source 已有 lastSeen 时才标 healthy（避免覆盖活跃判定）
              if (lastSeenBySource.has(source)) {
                next[source] = 'healthy';
              } else {
                // 未收到日志的 source 保持 idle（待 logs:log 触发健康）
                // 但联通已成功 → 仍标记为 healthy（启动 OK）
                next[source] = 'healthy';
              }
            }
          }
          return next;
        });
        setIsReady(true);
      } catch (err) {
        // SH-CONNECTIVITY-001/002/003/004: 联通失败 → isReady=true 仍置位（降级为全 idle）
        if (typeof console !== 'undefined') {
          console.error('[useSourceHealth] connectivity failed:', err);
        }
        if (!cancelled) {
          setIsReady(true);
        }
      }
    }, connectivityDelayMs);

    return () => {
      cancelled = true;
      clearTimeout(connectivityTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectivityDelayMs]);

  // ── 副作用 4: 周期 setInterval 扫描 + 副作用 5: idle 转换 emit ──
  useEffect(() => {
    const intervalId = setInterval(() => {
      // R5: SSE 断开时跳过扫描（避免基于过期 lastSeen 误判）
      if (!sseConnectedRef.current) return;

      const now = Date.now();
      setHealthMap((prev) => {
        const next = { ...prev };
        let changed = false;

        for (const source of ALL_SOURCES) {
          // unhealthy 来源不参与 idle 判定（仅显示启动错误）
          if (prev[source] === 'unhealthy') continue;

          const lastSeen = lastSeenBySource.get(source) ?? 0;
          // 启动后从未收到该 source 的日志 → 不判定为 idle（避免冷启动噪音）
          // 启动联通返回的 healthy 状态由 getConnectivity() 设置
          if (lastSeen === 0) continue;
          const idleDuration = now - lastSeen;

          if (idleDuration >= thresholdMs && prev[source] !== 'idle') {
            // healthy → idle 转换
            next[source] = 'idle';
            changed = true;

            // 锁定 firstSeenIdleAtMs
            if (!firstSeenIdleAtMsRef.current.has(source)) {
              firstSeenIdleAtMsRef.current.set(source, now);
            }

            // INV-SH-05/06: cooldown 窗口内仅 emit 1 次
            const lastEmitted = lastEmittedAtRef.current.get(source) ?? 0;
            if (now - lastEmitted >= cooldownMs) {
              lastEmittedAtRef.current.set(source, now);
              const firstSeenIdleAtMs = firstSeenIdleAtMsRef.current.get(source) ?? now;
              const cb = onIdleSourceRef.current;
              if (cb) {
                try {
                  cb({
                    source,
                    idleDurationMs: idleDuration,
                    lastSeenMs: lastSeen,
                    thresholdMs,
                    firstSeenIdleAtMs,
                  });
                } catch (err) {
                  // SH-EMIT-001: emit 失败静默吞掉
                  if (typeof console !== 'undefined') {
                    console.warn(`[useSourceHealth] onIdleSource callback for ${source} threw:`, err);
                  }
                }
              } else {
                // 默认行为：console.warn（便于开发调试，生产可换为 emit_diagnostic_issue）
                if (typeof console !== 'undefined') {
                  console.warn(
                    `[useSourceHealth] ${source.toUpperCase()} 已沉寂 ${Math.round(idleDuration / 1000)}s`,
                  );
                }
              }
            }
          } else if (idleDuration < thresholdMs && prev[source] === 'idle') {
            // idle → healthy 转换（由 logs:log 副作用 1 处理；此处不重复）
            // 保留为未来扩展点
          }
        }

        return changed ? next : prev;
      });
    }, checkIntervalMs);

    return () => clearInterval(intervalId);
  }, [thresholdMs, checkIntervalMs, cooldownMs]);

  // ── 派生数据 ──
  const detailedHealth = deriveDetailedHealth(healthMap, lastSeenBySource, Date.now());

  // ── 手动重试联通 ──
  const retryConnectivity = useCallback(async () => {
    try {
      const res = await diagnosticsApi.getConnectivity();
      setHealthMap((prev) => {
        const next = { ...prev };
        for (const source of ALL_SOURCES) {
          const readiness = res.sources[source];
          if (readiness?.status === 'unhealthy') {
            next[source] = 'unhealthy';
          } else if (readiness?.status === 'healthy') {
            next[source] = 'healthy';
            firstSeenIdleAtMsRef.current.delete(source);
            lastEmittedAtRef.current.delete(source);
          }
        }
        return next;
      });
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.error('[useSourceHealth] retryConnectivity failed:', err);
      }
    }
  }, []);

  return {
    healthMap,
    detailedHealth,
    lastSeenBySource,
    isReady,
    startTime,
    retryConnectivity,
  };
}
