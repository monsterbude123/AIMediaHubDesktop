// src/support/feedbackNotifier.ts
// 行为层：错误归一化 + 通知 + 全局捕获安装
//
// ponytail: 三类归一化（网络/超时/HTTP）+ 去重 3s + 异步 GC | 触发条件: 诊断反馈系统 | 添加日期: 2026-07-06

import { toast } from 'sonner';
import type { FeedbackIncident } from './feedback';
import {
  recordIncident,
  buildFeedbackBundle,
  serializeBundleToText,
  shouldSkipNotification,
  markShown,
  buildDedupKey,
} from './feedback';
import { ApiRequestError } from '../shared/types/common';

// ── 错误归一化 ──

interface NormalizedError {
  level: 'error' | 'warning' | 'info';
  message: string;
}

/**
 * 将 ApiRequestError 归一化为用户可读消息
 *
 * 三类归一化：
 * - status=0 + requestId="timeout"       → 超时
 * - status=0 + requestId="network-error" → 网络不可达
 * - status >= 400                         → HTTP 错误
 */
export function normalizeApiError(error: unknown): NormalizedError {
  if (error instanceof ApiRequestError) {
    // 超时
    if (error.status === 0 && error.requestId === 'timeout') {
      return {
        level: 'warning',
        message: '请求超时，请检查网络或稍后重试',
      };
    }

    // 网络不可达
    if (error.status === 0 && error.requestId === 'network-error') {
      return {
        level: 'error',
        message: '无法连接后端服务，请确认后端已启动',
      };
    }

    // HTTP 错误
    if (error.status >= 500) {
      return {
        level: 'error',
        message: error.message || `HTTP ${error.status}`,
      };
    }

    if (error.status >= 400) {
      return {
        level: 'warning',
        message: error.message || `HTTP ${error.status}`,
      };
    }

    // 兜底
    return {
      level: 'error',
      message: error.message || '未知错误',
    };
  }

  // 非 ApiRequestError
  if (error instanceof Error) {
    return {
      level: 'error',
      message: error.message,
    };
  }

  return {
    level: 'error',
    message: '未知错误',
  };
}

// ── 通知函数 ──

interface ReportApiErrorOptions {
  silent?: boolean;
  method?: string;
  url?: string;
}

/**
 * API 错误归一化 + 记录 + 通知
 */
export function reportApiError(
  error: unknown,
  options?: ReportApiErrorOptions,
): FeedbackIncident {
  const normalized = normalizeApiError(error);
  const method = options?.method ?? 'GET';
  const url = options?.url ?? '/unknown';
  const silent = options?.silent ?? false;

  // 提取 ApiRequestError 的额外字段
  let status = 0;
  let code = 0;
  let requestId: string | undefined;

  if (error instanceof ApiRequestError) {
    status = error.status;
    code = error.code;
    requestId = error.requestId;
  }

  // 记录事故
  const incident = recordIncident({
    level: normalized.level,
    source: 'api',
    method,
    url,
    status,
    code,
    message: normalized.message,
    requestId,
    stack: error instanceof Error ? error.stack : undefined,
  });

  // silent 模式：只记录，不通知
  if (silent) {
    return incident;
  }

  // 去重检查
  const dedupKey = buildDedupKey(method, url, status);
  if (shouldSkipNotification(dedupKey)) {
    return incident;
  }

  // 标记已展示
  markShown(dedupKey);

  // 弹出 toast
  showErrorToast(normalized.level, normalized.message, method, url, status);

  return incident;
}

/**
 * React 组件错误
 */
export function reportReactError(
  error: unknown,
  componentInfo?: string,
): FeedbackIncident {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;

  const incident = recordIncident({
    level: 'error',
    source: 'react',
    message: componentInfo ? `${componentInfo}: ${message}` : message,
    stack,
  });

  // React 错误始终弹出 toast
  toast.error('界面运行异常', {
    description: message.slice(0, 120),
    action: {
      label: '复制诊断',
      onClick: () => handleCopyDiagnostic(),
    },
  });

  return incident;
}

/**
 * 未处理 Promise 拒绝
 */
export function reportUnhandledRejection(reason: unknown): void {
  const message = reason instanceof Error ? reason.message : String(reason);
  const stack = reason instanceof Error ? reason.stack : undefined;

  recordIncident({
    level: 'error',
    source: 'unhandledrejection',
    message,
    stack,
  });

  toast.error('未处理的异步错误', {
    description: message.slice(0, 120),
    action: {
      label: '复制诊断',
      onClick: () => handleCopyDiagnostic(),
    },
  });
}

/**
 * 安装全局错误捕获
 * - window.onerror → reportReactError
 * - window.unhandledrejection → reportUnhandledRejection
 */
export function installGlobalErrorCapture(): void {
  // 避免重复安装
  if ((window as unknown as Record<string, unknown>).__feedbackCaptureInstalled) {
    return;
  }
  (window as unknown as Record<string, unknown>).__feedbackCaptureInstalled = true;

  window.addEventListener('error', (event: ErrorEvent) => {
    // 只处理未被 ErrorBoundary 捕获的运行时错误
    // ErrorBoundary 的 componentDidCatch 已经处理了渲染错误
    // 这里捕获的是事件处理器等异步错误
    if (event.error) {
      reportReactError(event.error, '全局错误捕获');
    }
  });

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    reportUnhandledRejection(event.reason);
  });
}

// ── 私有辅助 ──

/**
 * 弹出 toast 通知
 */
function showErrorToast(
  level: 'error' | 'warning' | 'info',
  message: string,
  method: string,
  url: string,
  status: number,
): void {
  const description = status > 0
    ? `${method} ${url} — HTTP ${status}: ${message}`
    : `${method} ${url} — ${message}`;

  const action = {
    label: '复制诊断',
    onClick: () => handleCopyDiagnostic(),
  };

  if (level === 'error') {
    toast.error('请求失败', {
      description,
      action,
      duration: 8000,
    });
  } else {
    toast.warning('操作未完成', {
      description,
      action,
      duration: 5000,
    });
  }
}

/**
 * "复制诊断" 按钮回调
 */
function handleCopyDiagnostic(): void {
  try {
    const bundle = buildFeedbackBundle(__APP_VERSION__);
    const text = serializeBundleToText(bundle);

    navigator.clipboard.writeText(text).then(
      () => {
        toast.success('已复制到剪贴板', { duration: 2000 });
      },
      (err: unknown) => {
        console.error('Failed to copy diagnostic bundle:', err);
        toast.error('复制失败，请重试');
      },
    );
  } catch (err) {
    console.error('Failed to build diagnostic bundle:', err);
    toast.error('生成诊断包失败');
  }
}
