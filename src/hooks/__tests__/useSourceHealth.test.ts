// src/hooks/__tests__/useSourceHealth.test.ts
// 19-source-health-monitor: useSourceHealth Hook 单元测试
// T3.2 [TDD] — 5 个核心场景：
//   1. logs:log 事件更新 lastSeenBySource
//   2. 非法 source 字段被忽略
//   3. SSE 断开时 timer 暂停
//   4. cooldown 窗口内 idle 转换仅 emit 1 次
//   5. healthy → idle → healthy → idle 恢复后再次 emit
//
// 关联契约：domain-models.md §1.3 + events.md §1.1-1.3 + validation-rules §2.2-2.6

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSourceHealth } from '../useSourceHealth';
import { diagnosticsApi } from '@shared/api-client';
import { __resetAppConfigForTest } from '@shared/stores/appConfigStore';
import { ALL_SOURCES } from '@shared/types/sourceHealth';
import type { LogSource } from '@/components/bottom-panel/logs/types';
import type { LogEntry } from '@/components/bottom-panel/logs/types';

// ── 依赖 mock ──

// Mock diagnosticsApi（5 个方法均为 vi.fn）
vi.mock('@shared/api-client', async () => {
  const actual = await vi.importActual<typeof import('@shared/api-client')>('@shared/api-client');
  return {
    ...actual,
    diagnosticsApi: {
      getConnectivity: vi.fn(),
      listIssues: vi.fn().mockResolvedValue([]),
      clearResolvedIssues: vi.fn().mockResolvedValue(undefined),
      deleteOneIssue: vi.fn().mockResolvedValue(undefined),
      exportBundle: vi.fn(),
    },
  };
});

// ── 测试辅助 ──

/** 构造一个 LogEntry */
const makeEntry = (source: LogSource, message = 'test'): LogEntry => ({
  id: Date.now() + Math.random(),
  timestamp: new Date().toISOString(),
  level: 'info',
  source,
  message,
});

/** 默认联通响应（10 source 全部 healthy，ready_ms=100） */
const makeConnectivity = (unhealthySources: LogSource[] = []) => {
  const sources: Record<string, { status: 'healthy' | 'unhealthy'; ready_ms?: number; error?: string }> = {};
  for (const src of ALL_SOURCES) {
    if (unhealthySources.includes(src)) {
      sources[src] = { status: 'unhealthy', error: 'connection refused' };
    } else {
      sources[src] = { status: 'healthy', ready_ms: 100 };
    }
  }
  return { checked_at: new Date().toISOString(), sources };
};

const mockedGetConnectivity = vi.mocked(diagnosticsApi.getConnectivity);

describe('useSourceHealth', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    __resetAppConfigForTest();
    vi.clearAllMocks();
    // 默认联通响应：10 source 全 healthy
    mockedGetConnectivity.mockResolvedValue(makeConnectivity());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ── 测试 1: logs:log 事件更新 lastSeenBySource (INV-EV-01) ──

  it('test_logs_log_event_updates_last_seen: logs:log 事件触发后 lastSeenBySource 更新', async () => {
    const { result } = renderHook(() => useSourceHealth());

    // 推进到联通完成
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    // 初始 lastSeenBySource 为空
    expect(result.current.lastSeenBySource.has('axum')).toBe(false);

    // 派发 logs:log
    await act(async () => {
      vi.advanceTimersByTime(10);
      window.dispatchEvent(new CustomEvent('logs:log', { detail: makeEntry('axum') }));
    });

    // lastSeenBySource 应含 axum
    expect(result.current.lastSeenBySource.has('axum')).toBe(true);
    // healthMap 应为 healthy
    expect(result.current.healthMap.axum).toBe('healthy');
  });

  // ── 测试 2: 非法 source 字段被忽略 (INV-EV-02) ──

  it('test_invalid_log_source_ignored: source 字段非法 → 不污染状态', async () => {
    const { result } = renderHook(() => useSourceHealth());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    const before = new Map(result.current.lastSeenBySource);

    // 派发非法 source（不在 10 source 列表内）
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent('logs:log', { detail: makeEntry('not-a-valid-source' as LogSource) }),
      );
    });

    // lastSeenBySource 应保持原状
    expect(result.current.lastSeenBySource.size).toBe(before.size);
  });

  // ── 测试 3: SSE 断开时 timer 暂停 (R5) ──

  it('test_timer_pauses_on_sse_disconnect: SSE status disconnected 后 timer 暂停扫描', async () => {
    const { result } = renderHook(() =>
      useSourceHealth({ thresholdMs: 5000, checkIntervalMs: 1000 }),
    );

    // 推进到联通完成
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    // 派发 logs:log 让 axum 有 lastSeen
    await act(async () => {
      window.dispatchEvent(new CustomEvent('logs:log', { detail: makeEntry('axum') }));
    });

    // 推进时间到 5s 后（不派发新日志）
    await act(async () => {
      vi.advanceTimersByTime(6000);
    });

    // 派发 SSE status: reconnecting
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent('logs:status', { detail: { status: 'reconnecting' } }),
      );
    });

    // 记录当前 healthMap
    const beforeStatus = result.current.healthMap.axum;

    // 派发 SSE status: closed（断开）
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent('logs:status', { detail: { status: 'closed' } }),
      );
    });

    // 推进时间到 100s（远超 threshold）— timer 应暂停，axum 不会变 idle
    await act(async () => {
      vi.advanceTimersByTime(100_000);
    });

    // 状态应保持不变（timer 暂停）
    expect(result.current.healthMap.axum).toBe(beforeStatus);
  });

  // ── 测试 4: cooldown 窗口内仅 emit 1 次 (R4 / INV-SH-05/06) ──

  it('test_emit_idempotent_within_cooldown: cooldownMs 窗口内 idle 仅 emit 1 次', async () => {
    // 使用 onIdleSource 回调以便 spy
    const onIdleSpy = vi.fn();
    renderHook(() =>
      useSourceHealth({
        thresholdMs: 1000,
        checkIntervalMs: 500,
        cooldownMs: 60_000,
        onIdleSource: onIdleSpy,
      }),
    );

    // 推进到联通完成
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    // 派发 axum log（建立 lastSeen）
    await act(async () => {
      window.dispatchEvent(new CustomEvent('logs:log', { detail: makeEntry('axum') }));
    });

    // 推进 2s（超 1s 阈值）— axum 应进入 idle，emit 1 次
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    expect(onIdleSpy).toHaveBeenCalledTimes(1);
    expect(onIdleSpy).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'axum' }),
    );

    // 持续 idle 30s（cooldown 60s 内）— 不再 emit
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });

    expect(onIdleSpy).toHaveBeenCalledTimes(1);
  });

  // ── 测试 5: 恢复后再次 emit (R4 恢复后) ──

  it('test_emit_after_recovery_repeats: healthy→idle→healthy→idle 后再次 emit', async () => {
    const onIdleSpy = vi.fn();
    renderHook(() =>
      useSourceHealth({
        thresholdMs: 1000,
        checkIntervalMs: 500,
        cooldownMs: 1000, // 短 cooldown 便于测试
        onIdleSource: onIdleSpy,
      }),
    );

    // 推进到联通完成
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });

    // 第一次 idle
    await act(async () => {
      window.dispatchEvent(new CustomEvent('logs:log', { detail: makeEntry('axum') }));
    });
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(onIdleSpy).toHaveBeenCalledTimes(1);

    // 恢复：派发新 logs:log → axum 回到 healthy
    await act(async () => {
      window.dispatchEvent(new CustomEvent('logs:log', { detail: makeEntry('axum') }));
    });

    // 等待 cooldown 窗口过去
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    // 再次进入 idle
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(onIdleSpy).toHaveBeenCalledTimes(2);
  });
});
