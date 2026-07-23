// src/components/diagnostic/ErrorBoundary.tsx
// Phase B: 纯 class 组件 ErrorBoundary — 路由级 + 全局兜底两层
//
// ponytail: 零外部依赖, class componentDidCatch | 触发条件: Phase C 组件渲染异常 | 添加日期: 2026-07-23

import { Component, type ReactNode, type ErrorInfo } from 'react';
import { TriangleAlert, Copy, RefreshCw } from 'lucide-react';

// ── Props ──

export interface ErrorBoundaryProps {
  children: ReactNode;
  level?: 'route' | 'global';
  moduleName?: string;
  onReset?: () => void;
  onClose?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

// ── 辅助: 构建诊断包文本 ──

function buildDiagnosticText(error: Error, errorInfo?: ErrorInfo | null, moduleName?: string): string {
  const parts: string[] = [];
  parts.push('=== 诊断信息 ===');
  parts.push(`时间: ${new Date().toISOString()}`);
  parts.push(`应用: AIGC Media Hub`);
  parts.push(`版本: ${(typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev')}`);
  if (moduleName) {
    parts.push(`模块: ${moduleName}`);
  }
  parts.push(`错误: ${error.message}`);
  if (error.stack) {
    parts.push(`堆栈: ${error.stack}`);
  }
  if (errorInfo?.componentStack) {
    parts.push(`组件栈: ${errorInfo.componentStack}`);
  }
  parts.push('');
  return parts.join('\n');
}

// ── 复制诊断状态机 ──

type CopyState = 'idle' | 'loading' | 'success' | 'failed';

interface CopyDiagnosticProps {
  diagnosticText: string;
}

function CopyDiagnosticButton({ diagnosticText }: CopyDiagnosticProps) {
  // ⚠️ 不能直接用 useState，因为这是 class component 的子组件渲染
  // 需要一个函数式包装器
  return <CopyDiagnosticInner diagnosticText={diagnosticText} />;
}

function CopyDiagnosticInner({ diagnosticText }: CopyDiagnosticProps) {
  const [copyState, setCopyState] = React.useState<CopyState>('idle');

  const handleCopy = async () => {
    try {
      setCopyState('loading');
      await navigator.clipboard.writeText(diagnosticText);
      setCopyState('success');
      setTimeout(() => setCopyState('idle'), 1500);
    } catch {
      setCopyState('failed');
    }
  };

  const label = {
    idle: '复制诊断',
    loading: '正在复制...',
    success: '已复制',
    failed: '复制诊断',
  }[copyState];

  if (copyState === 'failed') {
    return (
      <div className="flex flex-col gap-2">
        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-600 text-slate-300 text-sm font-medium hover:bg-slate-800 transition-colors"
        >
          <Copy className="w-4 h-4" />
          {label}
        </button>
        <div className="w-full max-w-md">
          <p className="text-xs text-amber-500 mb-2">⚠ 复制失败，请手动复制以下诊断信息：</p>
          <pre className="bg-slate-900 border border-slate-700 rounded-md p-4 text-xs text-slate-400 max-h-48 overflow-auto whitespace-pre-wrap">
            {diagnosticText}
          </pre>
        </div>
      </div>
    );
  }

  return (
    <button
      onClick={handleCopy}
      disabled={copyState === 'loading'}
      className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-600 text-slate-300 text-sm font-medium hover:bg-slate-800 disabled:opacity-50 transition-colors"
    >
      <Copy className="w-4 h-4" />
      {label}
    </button>
  );
}

import React from 'react';

// ── ErrorBoundary Class Component ──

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
    // 错误信息通过 buildFeedbackBundle 收集
    if (typeof console !== 'undefined') {
      console.error('[ErrorBoundary] Caught error:', error, errorInfo);
    }
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    this.props.onReset?.();
  };

  handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      const diagnosticText = buildDiagnosticText(
        this.state.error!,
        this.state.errorInfo,
        this.props.moduleName,
      );
      const level = this.props.level ?? 'route';

      if (level === 'global') {
        return (
          <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 px-4">
            <TriangleAlert className="w-16 h-16 text-amber-500 mb-6" />
            <h2 className="text-xl font-semibold text-slate-100 mb-3">应用遇到意外错误</h2>
            <p className="text-sm text-slate-400 mb-2 max-w-md text-center">
              应用界面渲染时发生异常，已自动记录。
            </p>
            <p className="text-sm text-slate-500 mb-8 max-w-md text-center">
              您可以尝试重新加载。
            </p>
            <div className="flex gap-3 justify-center">
              <CopyDiagnosticButton diagnosticText={diagnosticText} />
              <button
                onClick={this.handleReload}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-green-600 text-white text-sm font-medium hover:bg-green-500 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                重新加载
              </button>
            </div>
          </div>
        );
      }

      // 路由级 fallback
      return (
        <div className="flex flex-col items-center justify-center py-20 px-4">
          <TriangleAlert className="w-12 h-12 text-amber-500 mb-4" />
          <h2 className="text-lg font-semibold text-slate-100 mb-2">页面遇到问题</h2>
          <p className="text-sm text-slate-400 mb-2 max-w-md text-center">
            当前页面渲染时发生异常，已自动记录。
          </p>
          <p className="text-sm text-slate-500 mb-6 max-w-md text-center">
            您可以尝试重试或复制诊断信息。
          </p>
          <div className="flex gap-3 justify-center">
            <CopyDiagnosticButton diagnosticText={diagnosticText} />
            {this.props.onReset && (
              <button
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-slate-700 text-slate-200 text-sm font-medium hover:bg-slate-600 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                重试
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
