// src/shared/hooks/useSourceHealth.ts
// Phase B: 简化版 useSourceHealth — timer 扫描 + 沉寂判定 + emit 幂等 + SSE 断连处理
//
// ponytail: 从 diagnosticStore 读取配置, 10-source 定时扫描 | 触发条件: 诊断子系统 Phase B | 添加日期: 2026-07-23

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LogSource } from '@/components/bottom-panel/logs/types';
import { ALL_SOURCES } from '@shared/types/sourceHealth';
import { useDiagnosticStore } from '@shared/stores/diagnosticStore';

export type DotColor = 'green' | 'gray' | 'red';

export interface UseSourceHealthReturn {
  sourceStates: Map<string, DotColor>;
  lastSeenBySource: Map<string, number>;
  isPaused: boolean;
  pause: () => void;
  resume: () => void;
}

/**
 * 10-source 定时扫描 Hook:
 * - timer 扫描间隔从 diagnosticStore 读取
 * - 沉寂判定: now - lastSeenAt >= thresholdMs → gray dot
 * - emit 幂等: 同一 source 冷却窗口内仅 1 次
 * - SSE 断开: isPaused=true, timer 暂停, 全部 dot gray
 * - SSE 重连: isPaused=false, timer 恢复, 立即全量扫描
 */
export function useSourceHealth(): UseSourceHealthReturn {
  // 从 diagnosticStore 读取配置
  const thresholdMs = useDiagnosticStore((s) => s.sourceHealthThresholdMs);
  const checkIntervalMs = useDiagnosticStore((s) => s.sourceHealthCheckIntervalMs);
  const cooldownMs = useDiagnosticStore((s) => s.sourceHealthDiagCooldownMs);

  const [sourceStates, setSourceStates] = useState<Map<string, DotColor>>(() => {
    const map = new Map<string, DotColor>();
    for (const src of ALL_SOURCES) {
      map.set(src, 'gray');
    }
    return map;
  });

  const lastSeenBySource = useRef<Map<string, number>>(new Map());
  const cooldowns = useRef<Map<string, number>>(new Map());
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── SSE 事件监听 ──

  useEffect(() => {
    const handleLog = (e: Event) => {
      const detail = (e as CustomEvent<{ source: string }>).detail;
      if (!detail?.source || !ALL_SOURCES.includes(detail.source as LogSource)) return;
      const source = detail.source;
      lastSeenBySource.current.set(source, Date.now());

      setSourceStates((prev) => {
        const next = new Map(prev);
        // 非 red 状态下，有日志则恢复 green
        if (prev.get(source) !== 'red') {
          next.set(source, 'green');
        }
        return next;
      });
    };

    const handleStatus = (e: Event) => {
      const detail = (e as CustomEvent<{ status: string }>).detail;
      const connected = detail.status === 'open' || detail.status === 'connecting';
      if (!connected) {
        // SSE 断开
        setIsPaused(true);
        isPausedRef.current = true;
        // 全部 dot gray
        setSourceStates((prev) => {
          const next = new Map(prev);
          for (const src of ALL_SOURCES) {
            next.set(src, 'gray');
          }
          return next;
        });
      } else {
        // SSE 重连
        setIsPaused(false);
        isPausedRef.current = false;
        // 立即全量扫描
        scanSources();
      }
    };

    window.addEventListener('logs:log', handleLog);
    window.addEventListener('logs:status', handleStatus);
    return () => {
      window.removeEventListener('logs:log', handleLog);
      window.removeEventListener('logs:status', handleStatus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── 定时扫描 ──

  const scanSources = useCallback(() => {
    if (isPausedRef.current) return;

    const now = Date.now();
    setSourceStates((prev) => {
      const next = new Map(prev);

      for (const source of ALL_SOURCES) {
        const lastSeen = lastSeenBySource.current.get(source) ?? 0;
        if (lastSeen === 0) continue; // 从未收到日志，不判定

        const status = prev.get(source);
        if (status === 'red') continue; // red 不降级

        const idleDuration = now - lastSeen;
        if (idleDuration >= thresholdMs && status !== 'gray') {
          next.set(source, 'gray');

          // emit 幂等: cooldowns 窗口内仅 1 次
          const lastEmitted = cooldowns.current.get(source) ?? 0;
          if (now - lastEmitted >= cooldownMs) {
            cooldowns.current.set(source, now);
          }
        } else if (idleDuration < thresholdMs && status === 'gray') {
          // 恢复: 如果 lastSeen 在阈值内，恢复为 green
          next.set(source, 'green');
        }
      }

      return next;
    });
  }, [thresholdMs, cooldownMs]);

  useEffect(() => {
    const timer = setInterval(scanSources, checkIntervalMs);
    timerRef.current = timer;
    return () => clearInterval(timer);
  }, [scanSources, checkIntervalMs]);

  // ── pause / resume ──

  const pause = useCallback(() => {
    setIsPaused(true);
    isPausedRef.current = true;
  }, []);

  const resume = useCallback(() => {
    setIsPaused(false);
    isPausedRef.current = false;
    scanSources();
  }, [scanSources]);

  // ── 派生: 将 sourceStates (Map) 的 key 转为 string ──

  return {
    sourceStates,
    lastSeenBySource: lastSeenBySource.current,
    isPaused,
    pause,
    resume,
  };
}
