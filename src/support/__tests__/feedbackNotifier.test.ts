/**
 * feedbackNotifier.test.ts — 通知器 + 归一化 单元测试
 *
 * 覆盖: BDD S1/S2/S3/S4/S5/S9, Invariants I2
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { toast } from 'sonner';

// Spy on sonner toast
vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    warning: vi.fn(),
    success: vi.fn(),
  },
}));

import { ApiRequestError } from '../../shared/types/common';
import { _resetForTest, peekRecentIncidents } from '../feedback';
import { normalizeApiError, reportApiError, reportReactError } from '../feedbackNotifier';

describe('feedbackNotifier', () => {
  beforeEach(() => {
    _resetForTest();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function makeApiError(overrides: {
    code?: number;
    severity?: string;
    message?: string;
    status?: number;
    requestId?: string;
  } = {}) {
    return new ApiRequestError({
      code: overrides.code ?? 0,
      severity: overrides.severity ?? 'error',
      message: overrides.message ?? 'Test error',
      status: overrides.status ?? 500,
      requestId: overrides.requestId ?? 'uuid-test',
    });
  }

  // T2.1-1: 网络错误归一化 (S3)
  it('normalizeApiError: status=0 + requestId="network-error" → 网络不可达消息', () => {
    const error = makeApiError({ status: 0, requestId: 'network-error', message: 'Failed to fetch' });
    const result = normalizeApiError(error);
    expect(result.level).toBe('error');
    expect(result.message).toBe('无法连接后端服务，请确认后端已启动');
  });

  // T2.1-2: 超时归一化 (S4)
  it('normalizeApiError: status=0 + requestId="timeout" → 超时消息', () => {
    const error = makeApiError({ status: 0, requestId: 'timeout', message: 'timeout' });
    const result = normalizeApiError(error);
    expect(result.level).toBe('warning');
    expect(result.message).toBe('请求超时，请检查网络或稍后重试');
  });

  // T2.1-3: HTTP 5xx (S1)
  it('normalizeApiError: status=503 → level="error"', () => {
    const error = makeApiError({ status: 503, message: 'Service Unavailable', requestId: 'uuid-503' });
    const result = normalizeApiError(error);
    expect(result.level).toBe('error');
    expect(result.message).toBe('Service Unavailable');
  });

  // T2.1-4: HTTP 4xx (S1)
  it('normalizeApiError: status=422 → level="warning"', () => {
    const error = makeApiError({ status: 422, message: 'Validation failed', requestId: 'uuid-422' });
    const result = normalizeApiError(error);
    expect(result.level).toBe('warning');
    expect(result.message).toBe('Validation failed');
  });

  // T2.1-5: 去重 — 3 秒内相同 key (S2 / I2)
  it('去重: 相同 key 在 3s 内只弹一次 toast', () => {
    vi.useFakeTimers();
    const now = new Date('2026-01-01T00:00:00.000Z').getTime();
    vi.setSystemTime(now);

    const error = makeApiError({ status: 503, requestId: 'uuid-1' });

    reportApiError(error, { method: 'GET', url: '/api/v1/assets' });
    expect(toast.error).toHaveBeenCalledTimes(1);

    // 前进 500ms — 仍在 3s 窗口内
    vi.setSystemTime(now + 500);
    reportApiError(error, { method: 'GET', url: '/api/v1/assets' });

    // toast 不应再弹出
    expect(toast.error).toHaveBeenCalledTimes(1);

    // 但事故已记录 2 条
    expect(peekRecentIncidents()).toHaveLength(2);
  });

  // T2.1-6: 去重过期 (S2 / I2)
  it('去重过期: 相同 key 超过 3s 后再次弹出 toast', () => {
    vi.useFakeTimers();
    const now = new Date('2026-01-01T00:00:00.000Z').getTime();
    vi.setSystemTime(now);

    const error = makeApiError({ status: 503, requestId: 'uuid-2' });

    reportApiError(error, { method: 'GET', url: '/api/v1/assets' });
    expect(toast.error).toHaveBeenCalledTimes(1);

    // 前进 3001ms — 超过 3s 窗口
    vi.setSystemTime(now + 3001);
    reportApiError(error, { method: 'GET', url: '/api/v1/assets' });

    expect(toast.error).toHaveBeenCalledTimes(2);
  });

  // T2.1-7: silent 模式 (S9)
  it('silent: true → 记录事故但不弹 toast', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    const error = makeApiError({ status: 0, requestId: 'network-error' });
    reportApiError(error, { method: 'GET', url: '/api/v1/health', silent: true });

    // 不应弹 toast
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();

    // 但事故已记录
    expect(peekRecentIncidents()).toHaveLength(1);
    expect(peekRecentIncidents()[0].source).toBe('api');
  });

  // T2.1-8: reportReactError (S5)
  it('reportReactError → source="react" + stack 存在', () => {
    const testError = new Error('Component render failed');
    const incident = reportReactError(testError, 'TestComponent');

    expect(incident.source).toBe('react');
    expect(incident.level).toBe('error');
    expect(incident.message).toContain('TestComponent');
    expect(incident.message).toContain('Component render failed');
    expect(incident.stack).toBeDefined();

    // toast 应弹出
    expect(toast.error).toHaveBeenCalledWith(
      '界面运行异常',
      expect.objectContaining({
        description: expect.stringContaining('Component render failed'),
        action: expect.objectContaining({
          label: '复制诊断',
        }),
      }),
    );
  });
});
