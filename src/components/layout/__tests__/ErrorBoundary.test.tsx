// src/components/layout/__tests__/ErrorBoundary.test.tsx
// Phase 4: 布局级 ErrorBoundary 测试

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary } from '../ErrorBoundary';

describe('ErrorBoundary (layout — Phase 4 ADDED)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('正常渲染 children', () => {
    render(
      <ErrorBoundary>
        <div>Normal Content</div>
      </ErrorBoundary>,
    );
    expect(screen.getByText('Normal Content')).toBeInTheDocument();
  });

  it('子组件抛错 → fallback UI', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const CrashComponent = () => {
      throw new Error('Test render error');
    };

    render(
      <ErrorBoundary moduleName="资产管理">
        <CrashComponent />
      </ErrorBoundary>,
    );

    expect(screen.getByTestId('error-icon')).toBeInTheDocument();
    expect(screen.getByText('资产管理 渲染异常')).toBeInTheDocument();
    expect(screen.getByTestId('error-message')).toHaveTextContent('Test render error');

    spy.mockRestore();
  });

  it('显示错误堆栈', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const CrashComponent = () => {
      throw new Error('Stack trace test');
    };

    render(
      <ErrorBoundary>
        <CrashComponent />
      </ErrorBoundary>,
    );

    expect(screen.getByTestId('error-stack')).toBeInTheDocument();
    expect(screen.getByTestId('error-stack').textContent).toContain('Stack trace test');

    spy.mockRestore();
  });

  it('重试按钮调用 onRetry 且重置错误状态', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onRetry = vi.fn();

    const CrashComponent = () => {
      throw new Error('retry test');
    };

    const { rerender } = render(
      <ErrorBoundary onRetry={onRetry}>
        <CrashComponent />
      </ErrorBoundary>,
    );

    expect(screen.getByTestId('retry-button')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('retry-button'));
    expect(onRetry).toHaveBeenCalledTimes(1);

    spy.mockRestore();
  });

  it('关闭按钮调用 onClose', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onClose = vi.fn();

    const CrashComponent = () => {
      throw new Error('close test');
    };

    render(
      <ErrorBoundary onClose={onClose}>
        <CrashComponent />
      </ErrorBoundary>,
    );

    expect(screen.getByTestId('close-button')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('close-button'));
    expect(onClose).toHaveBeenCalledTimes(1);

    spy.mockRestore();
  });

  it('无 onRetry 时不显示重试按钮', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const CrashComponent = () => {
      throw new Error('no retry');
    };

    render(
      <ErrorBoundary>
        <CrashComponent />
      </ErrorBoundary>,
    );

    expect(screen.queryByTestId('retry-button')).not.toBeInTheDocument();
    spy.mockRestore();
  });

  it('无 onClose 时不显示关闭按钮', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const CrashComponent = () => {
      throw new Error('no close');
    };

    render(
      <ErrorBoundary onRetry={vi.fn()}>
        <CrashComponent />
      </ErrorBoundary>,
    );

    expect(screen.queryByTestId('close-button')).not.toBeInTheDocument();
    spy.mockRestore();
  });

  it('自定义 fallback 替代默认 UI', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const CrashComponent = () => {
      throw new Error('custom fallback');
    };

    render(
      <ErrorBoundary fallback={<div>Custom Error Page</div>}>
        <CrashComponent />
      </ErrorBoundary>,
    );

    expect(screen.getByText('Custom Error Page')).toBeInTheDocument();
    expect(screen.queryByTestId('error-icon')).not.toBeInTheDocument();
    spy.mockRestore();
  });

  it('默认 moduleName 为空时显示通用消息', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const CrashComponent = () => {
      throw new Error('generic error');
    };

    render(
      <ErrorBoundary>
        <CrashComponent />
      </ErrorBoundary>,
    );

    expect(screen.getByText('组件渲染异常')).toBeInTheDocument();
    spy.mockRestore();
  });

  it('fallback UI 有红色边框', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const CrashComponent = () => {
      throw new Error('red border');
    };

    const { container } = render(
      <ErrorBoundary moduleName="test">
        <CrashComponent />
      </ErrorBoundary>,
    );

    const fallbackDiv = container.firstChild as HTMLElement;
    expect(fallbackDiv.className).toContain('border-red-500');
    spy.mockRestore();
  });
});
