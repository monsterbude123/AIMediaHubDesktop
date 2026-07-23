// src/shared/__tests__/toast-feedback.test.ts
// TDD: Toast Feedback — error/warning 判定/去重/silent 模式/敏感字段过滤

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock sonner
vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    warning: vi.fn(),
    success: vi.fn(),
  },
}));

import { toast } from 'sonner';
import { ApiRequestError } from '../types/common';
import { _resetForTest, peekRecentIncidents } from '@/support/feedback';
import {
  normalizeApiError,
  reportApiError,
  reportReactError,
  reportUnhandledRejection,
} from '@/support/feedbackNotifier';

function makeApiError(overrides: Partial<ConstructorParameters<typeof ApiRequestError>[0]> = {}) {
  return new ApiRequestError({
    code: 0,
    severity: 'error',
    message: '默认错误',
    status: 500,
    requestId: 'test-req-001',
    ...overrides,
  });
}

describe('toast-feedback', () => {
  beforeEach(() => {
    _resetForTest();
    vi.clearAllMocks();
  });

  // ── error 判定 ──

  it('status=0 (network-error) → level=error', () => {
    const normalized = normalizeApiError(
      makeApiError({ status: 0, requestId: 'network-error' }),
    );
    expect(normalized.level).toBe('error');
    expect(normalized.message).toContain('无法连接后端');
  });

  it('status=0 (timeout) → level=warning', () => {
    const normalized = normalizeApiError(
      makeApiError({ status: 0, requestId: 'timeout' }),
    );
    expect(normalized.level).toBe('warning');
    expect(normalized.message).toContain('超时');
  });

  it('status ≥ 500 → level=error', () => {
    const normalized = normalizeApiError(
      makeApiError({ status: 503, message: 'Service Unavailable' }),
    );
    expect(normalized.level).toBe('error');
  });

  it('status 4xx → level=warning', () => {
    const normalized = normalizeApiError(
      makeApiError({ status: 404, message: 'Not found' }),
    );
    expect(normalized.level).toBe('warning');
  });

  // ── toast 通知 ──

  it('error 级别弹出 error toast', () => {
    const error = makeApiError({ status: 500 });
    reportApiError(error, { method: 'GET', url: '/api/test' });

    expect(toast.error).toHaveBeenCalledWith(
      '请求失败',
      expect.objectContaining({
        action: expect.objectContaining({ label: '复制诊断' }),
      }),
    );
  });

  it('warning 级别弹出 warning toast', () => {
    const error = makeApiError({ status: 404 });
    reportApiError(error, { method: 'GET', url: '/api/test' });

    expect(toast.warning).toHaveBeenCalled();
  });

  // ── 去重 3s ──

  it('3s 窗口内重复错误不弹 toast', () => {
    const error = makeApiError({ status: 500, message: 'Server error' });
    reportApiError(error, { method: 'GET', url: '/api/a' });
    reportApiError(error, { method: 'GET', url: '/api/a' });

    // 第二次不应再弹 toast
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('不同 key 不同 URL 各弹 toast', () => {
    const error1 = makeApiError({ status: 500 });
    const error2 = makeApiError({ status: 404 });

    reportApiError(error1, { method: 'GET', url: '/api/a' });
    reportApiError(error2, { method: 'POST', url: '/api/b' });

    // 不同 key 各自弹出
    expect(toast.error).toHaveBeenCalledTimes(1); // 500 error
    expect(toast.warning).toHaveBeenCalledTimes(1); // 404 warning
  });

  // ── silent 模式 ──

  it('silent: true → 不弹 toast 但记录事故', () => {
    const error = makeApiError({ status: 0, requestId: 'network-error' });
    reportApiError(error, { method: 'GET', url: '/api/test', silent: true });

    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();

    // 事故仍写入环形缓冲
    const incidents = peekRecentIncidents();
    expect(incidents.length).toBe(1);
    expect(incidents[0].source).toBe('api');
  });

  // ── 敏感信息过滤 ──

  it('non-ApiRequestError → level=error', () => {
    const normalized = normalizeApiError(new Error('Unexpected error'));
    expect(normalized.level).toBe('error');
  });

  it('非 Error 对象 → level=error, message="未知错误"', () => {
    const normalized = normalizeApiError('string error');
    expect(normalized.level).toBe('error');
    expect(normalized.message).toBe('未知错误');
  });
});
