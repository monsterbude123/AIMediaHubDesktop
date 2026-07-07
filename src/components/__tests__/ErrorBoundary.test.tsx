/**
 * ErrorBoundary.test.tsx — React ErrorBoundary 组件测试
 *
 * 覆盖: BDD S5 (组件渲染错误), Invariant I5 (不阻断应用可用性)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary, ErrorFallback, GlobalErrorFallback } from '../ErrorBoundary';

// Mock feedbackNotifier to verify reportReactError calls
vi.mock('../../support/feedbackNotifier', () => ({
  reportReactError: vi.fn(),
  reportUnhandledRejection: vi.fn(),
}));

// Mock navigator.clipboard (jsdom may not have it)
const mockWriteText = vi.fn().mockResolvedValue(undefined);
vi.stubGlobal('navigator', {
  ...navigator,
  clipboard: {
    writeText: mockWriteText,
  },
});

describe('ErrorBoundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // 正常渲染
  it('正常子组件不渲染 fallback', () => {
    render(
      <ErrorBoundary>
        <div>正常内容</div>
      </ErrorBoundary>,
    );

    expect(screen.getByText('正常内容')).toBeInTheDocument();
    expect(screen.queryByText(/页面遇到问题/)).not.toBeInTheDocument();
  });

  // 子组件崩溃 → fallback
  it('子组件崩溃时渲染 fallback UI', () => {
    const CrashComponent = () => {
      throw new Error('mock crash');
    };

    // Suppress console.error for expected error boundary catch
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <CrashComponent />
      </ErrorBoundary>,
    );

    expect(screen.getByText(/页面遇到问题/)).toBeInTheDocument();
    expect(screen.getByText(/发生异常/)).toBeInTheDocument();

    spy.mockRestore();
  });

  // 自定义 fallback
  it('使用自定义 fallback', () => {
    const CrashComponent = () => {
      throw new Error('mock crash');
    };

    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary fallback={<div>自定义错误页面</div>}>
        <CrashComponent />
      </ErrorBoundary>,
    );

    expect(screen.getByText('自定义错误页面')).toBeInTheDocument();
    spy.mockRestore();
  });

  // 重试按钮 → onReset
  it('重试按钮触发 onReset', () => {
    const onReset = vi.fn();
    const CrashComponent = () => {
      throw new Error('mock crash');
    };

    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary onReset={onReset}>
        <CrashComponent />
      </ErrorBoundary>,
    );

    fireEvent.click(screen.getByText('重试'));
    expect(onReset).toHaveBeenCalled();

    spy.mockRestore();
  });

  // 复制诊断按钮存在
  it('ErrorBoundary fallback 包含复制诊断按钮', () => {
    const CrashComponent = () => {
      throw new Error('mock crash');
    };

    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <CrashComponent />
      </ErrorBoundary>,
    );

    // 验证复制诊断按钮存在
    expect(screen.getByText('复制诊断')).toBeInTheDocument();

    spy.mockRestore();
  });
});

describe('ErrorFallback', () => {
  it('渲染错误信息和操作按钮', () => {
    render(<ErrorFallback onReset={vi.fn()} />);
    expect(screen.getByText(/页面遇到问题/)).toBeInTheDocument();
    expect(screen.getByText('复制诊断')).toBeInTheDocument();
    expect(screen.getByText('重试')).toBeInTheDocument();
  });
});

describe('GlobalErrorFallback', () => {
  it('渲染全局错误信息和重新加载按钮', () => {
    render(<GlobalErrorFallback />);
    expect(screen.getByText(/应用遇到问题/)).toBeInTheDocument();
    expect(screen.getByText('复制诊断')).toBeInTheDocument();
    expect(screen.getByText('重新加载')).toBeInTheDocument();
  });
});
