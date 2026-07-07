// src/components/ErrorBoundary.tsx
// React ErrorBoundary Class Component + Fallback UI
//
// ponytail: 路由级 + 全局兜底两层架构 | 触发条件: React 组件渲染异常 | 添加日期: 2026-07-06

import { Component, useState, type ReactNode, type ErrorInfo } from 'react';
import { TriangleAlert, Copy, RefreshCw } from 'lucide-react';
import { reportReactError } from '../support/feedbackNotifier';
import { buildFeedbackBundle, serializeBundleToText } from '../support/feedback';

// ── Props ──

export interface ErrorBoundaryProps {
  /** 自定义 fallback UI。不传则使用默认 ErrorFallback */
  fallback?: ReactNode;
  /** 重试回调 */
  onReset?: () => void;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

// ── ErrorBoundary Class Component ──

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    try {
      reportReactError(error, errorInfo.componentStack ?? undefined);
    } catch (reportErr) {
      // 异常保护：不阻断 fallback 渲染 (I5)
      console.warn('[ErrorBoundary] reportReactError failed:', reportErr);
    }
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <ErrorFallback
          error={this.state.error}
          onReset={this.props.onReset ? this.handleReset : undefined}
        />
      );
    }

    return this.props.children;
  }
}

// ── ErrorFallback 组件（路由级）──

interface ErrorFallbackProps {
  error?: Error | null;
  onReset?: () => void;
}

export function ErrorFallback({ onReset }: ErrorFallbackProps) {
  const [copyState, setCopyState] = useState<'idle' | 'loading' | 'success' | 'failed'>('idle');

  return (
    <div className="flex flex-col items-center justify-center py-20 px-4">
      <TriangleAlert className="w-12 h-12 text-amber-500 mb-4" />
      <h2 className="text-lg font-semibold text-slate-100 mb-2">页面遇到问题</h2>
      <p className="text-sm text-slate-400 mb-2 max-w-md text-center">
        当前页面渲染时发生异常，已自动记录。
      </p>
      <p className="text-sm text-slate-500 mb-6 max-w-md text-center">
        您可以尝试重新加载。
      </p>

      <div className="flex gap-3 justify-center">
        <CopyDiagnosticButton state={copyState} setState={setCopyState} />
        {onReset && (
          <button
            onClick={onReset}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-slate-700 text-slate-200 text-sm font-medium hover:bg-slate-600 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            重试
          </button>
        )}
      </div>

      {copyState === 'failed' && <DiagnosticTextArea />}
    </div>
  );
}

// ── GlobalErrorFallback（全局兜底）──

export function GlobalErrorFallback() {
  const [copyState, setCopyState] = useState<'idle' | 'loading' | 'success' | 'failed'>('idle');

  const handleReload = () => {
    window.location.reload();
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 px-4">
      <TriangleAlert className="w-16 h-16 text-amber-500 mb-6" />
      <h2 className="text-xl font-semibold text-slate-100 mb-3">应用遇到问题</h2>
      <p className="text-sm text-slate-400 mb-2 max-w-md text-center">
        应用界面渲染时发生异常，已自动记录。
      </p>
      <p className="text-sm text-slate-500 mb-8 max-w-md text-center">
        您可以尝试重新加载。
      </p>

      <div className="flex gap-3 justify-center">
        <CopyDiagnosticButton state={copyState} setState={setCopyState} />
        <button
          onClick={handleReload}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-green-600 text-white text-sm font-medium hover:bg-green-500 transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          重新加载
        </button>
      </div>

      {copyState === 'failed' && <DiagnosticTextArea />}
    </div>
  );
}

// ── 子组件 ──

type CopyState = 'idle' | 'loading' | 'success' | 'failed';

function CopyDiagnosticButton({
  state,
  setState,
}: {
  state: CopyState;
  setState: (s: CopyState) => void;
}) {
  const handleCopy = async () => {
    try {
      setState('loading');
      const bundle = buildFeedbackBundle(__APP_VERSION__);
      const text = serializeBundleToText(bundle);
      await navigator.clipboard.writeText(text);
      setState('success');
      setTimeout(() => setState('idle'), 1500);
    } catch {
      setState('failed');
    }
  };

  const label = {
    idle: '复制诊断',
    loading: '正在复制...',
    success: '✓ 已复制到剪贴板',
    failed: '复制诊断',
  }[state];

  return (
    <button
      onClick={handleCopy}
      disabled={state === 'loading'}
      className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-600 text-slate-300 text-sm font-medium hover:bg-slate-800 disabled:opacity-50 transition-colors"
    >
      <Copy className="w-4 h-4" />
      {label}
    </button>
  );
}

function DiagnosticTextArea() {
  const bundle = buildFeedbackBundle(__APP_VERSION__);
  const text = serializeBundleToText(bundle);

  return (
    <div className="mt-4 w-full max-w-md">
      <p className="text-xs text-amber-500 mb-2">⚠ 复制失败，请手动复制以下诊断信息：</p>
      <pre className="bg-slate-900 border border-slate-700 rounded-md p-4 text-xs text-slate-400 max-h-48 overflow-auto whitespace-pre-wrap">
        {text}
      </pre>
    </div>
  );
}
