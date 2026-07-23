// src/shared/hooks/__tests__/useSourceHealth.test.ts
// TDD: useSourceHealth (Phase B) — timer 扫描/沉寂判定/emit 幂等/SSE 断连

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

// Mock diagnosticStore
const mockStore = {
  sourceHealthThresholdMs: 30000,
  sourceHealthCheckIntervalMs: 5000,
  sourceHealthDiagCooldownMs: 60000,
};

vi.mock('@shared/stores/diagnosticStore', () => ({
  useDiagnosticStore: (selector: (s: typeof mockStore) => unknown) => selector(mockStore),
}));

import { useSourceHealth } from '../useSourceHealth';

describe('useSourceHealth (Phase B)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('初始状态所有 source 为 gray', () => {
    const { result } = renderHook(() => useSourceHealth());
    const states = result.current.sourceStates;
    expect(states.get('axum')).toBe('gray');
    expect(states.get('scanner')).toBe('gray');
    expect(states.size).toBe(10);
  });

  it('收到 logs:log 事件后对应 source 变 green', () => {
    const { result } = renderHook(() => useSourceHealth());

    act(() => {
      window.dispatchEvent(
        new CustomEvent('logs:log', { detail: { source: 'axum' } }),
      );
    });

    expect(result.current.sourceStates.get('axum')).toBe('green');
  });

  it('日志事件过滤非法 source', () => {
    const { result } = renderHook(() => useSourceHealth());

    act(() => {
      window.dispatchEvent(
        new CustomEvent('logs:log', { detail: { source: 'invalid-source' } }),
      );
    });

    // 状态不变
    expect(result.current.sourceStates.get('axum')).toBe('gray');
  });

  it('timer 扫描: 沉寂超时后变 gray', async () => {
    mockStore.sourceHealthThresholdMs = 100;
    mockStore.sourceHealthCheckIntervalMs = 20;
    mockStore.sourceHealthDiagCooldownMs = 200;

    const { result } = renderHook(() => useSourceHealth());

    // 先激活 source
    act(() => {
      window.dispatchEvent(
        new CustomEvent('logs:log', { detail: { source: 'axum' } }),
      );
    });
    expect(result.current.sourceStates.get('axum')).toBe('green');

    // 推进时间（不用 act 包裹，让 interval 回调自然触发）
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    await act(async () => {
      vi.advanceTimersByTime(100);
    });

    expect(result.current.sourceStates.get('axum')).toBe('gray');
  }, 10000);

  it('SSE 断开: isPaused=true, 全部 dot gray', () => {
    const { result } = renderHook(() => useSourceHealth());

    // 先激活一些 source
    act(() => {
      window.dispatchEvent(new CustomEvent('logs:log', { detail: { source: 'axum' } }));
      window.dispatchEvent(new CustomEvent('logs:log', { detail: { source: 'scanner' } }));
    });
    expect(result.current.sourceStates.get('axum')).toBe('green');

    // SSE 断开
    act(() => {
      window.dispatchEvent(
        new CustomEvent('logs:status', { detail: { status: 'disconnected' } }),
      );
    });

    expect(result.current.isPaused).toBe(true);
    expect(result.current.sourceStates.get('axum')).toBe('gray');
    expect(result.current.sourceStates.get('scanner')).toBe('gray');
  });

  it('SSE 重连: isPaused=false, timer 恢复', () => {
    const { result } = renderHook(() => useSourceHealth());

    // SSE 断开再重连
    act(() => {
      window.dispatchEvent(
        new CustomEvent('logs:status', { detail: { status: 'disconnected' } }),
      );
    });
    expect(result.current.isPaused).toBe(true);

    act(() => {
      window.dispatchEvent(
        new CustomEvent('logs:status', { detail: { status: 'open' } }),
      );
    });

    expect(result.current.isPaused).toBe(false);
  });

  it('pause/resume 手动控制', () => {
    const { result } = renderHook(() => useSourceHealth());

    act(() => {
      result.current.pause();
    });
    expect(result.current.isPaused).toBe(true);

    act(() => {
      result.current.resume();
    });
    expect(result.current.isPaused).toBe(false);
  });

  it('timer 在 pause 时跳过扫描', () => {
    mockStore.sourceHealthThresholdMs = 100;
    mockStore.sourceHealthCheckIntervalMs = 50;

    const { result } = renderHook(() => useSourceHealth());

    act(() => {
      window.dispatchEvent(new CustomEvent('logs:log', { detail: { source: 'axum' } }));
      result.current.pause();
    });

    expect(result.current.sourceStates.get('axum')).toBe('green');

    // 推进时间超过阈值
    act(() => {
      vi.advanceTimersByTime(500);
    });

    // pause 状态下不应变 gray
    expect(result.current.sourceStates.get('axum')).toBe('green');
  });

  it('lastSeenBySource 记录最后接收时间', () => {
    const { result } = renderHook(() => useSourceHealth());

    act(() => {
      window.dispatchEvent(
        new CustomEvent('logs:log', { detail: { source: 'db' } }),
      );
    });

    const lastSeen = result.current.lastSeenBySource.get('db');
    expect(lastSeen).toBeGreaterThan(0);
  });
});
