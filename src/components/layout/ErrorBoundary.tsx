// src/components/layout/ErrorBoundary.tsx
// 布局级 ErrorBoundary — 红色 Tab 边框 + 错误信息 + 重试/关闭
// Design §4.4 — 类组件 componentDidCatch，保护单个 TabPane 崩溃不扩散

import { Component, type ReactNode, type ErrorInfo } from 'react';
import { TriangleAlert, X } from 'lucide-react';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  moduleName?: string;
  onRetry?: () => void;
  onClose?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.setState({ errorInfo });
    console.error(`[ErrorBoundary] ${this.props.moduleName ?? 'unknown'} crashed:`, error, errorInfo);
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    this.props.onRetry?.();
  };

  handleClose = (): void => {
    this.props.onClose?.();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex flex-col items-center justify-center min-h-[200px] w-full border-2 border-red-500 rounded-md bg-red-500/5 p-6">
          <div className="flex items-center gap-2 mb-3">
            <TriangleAlert className="w-6 h-6 text-red-500" data-testid="error-icon" />
            <h3 className="text-lg font-semibold text-red-300">
              {this.props.moduleName
                ? `${this.props.moduleName} 渲染异常`
                : '组件渲染异常'}
            </h3>
          </div>

          <p className="text-sm text-slate-400 mb-2 max-w-md text-center" data-testid="error-message">
            {this.state.error?.message ?? '发生未知错误'}
          </p>

          {this.state.error?.stack && (
            <pre className="text-xs text-slate-500 mb-4 max-w-lg max-h-24 overflow-auto bg-slate-900 rounded px-3 py-2 w-full" data-testid="error-stack">
              {this.state.error.stack}
            </pre>
          )}

          <div className="flex gap-2">
            {this.props.onRetry && (
              <button
                onClick={this.handleRetry}
                data-testid="retry-button"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-slate-700 text-slate-200 text-sm font-medium hover:bg-slate-600 transition-colors"
              >
                重试
              </button>
            )}
            {this.props.onClose && (
              <button
                onClick={this.handleClose}
                data-testid="close-button"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-slate-600 text-slate-400 text-sm font-medium hover:bg-slate-800 hover:text-slate-200 transition-colors"
              >
                <X className="w-4 h-4" />
                关闭
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
