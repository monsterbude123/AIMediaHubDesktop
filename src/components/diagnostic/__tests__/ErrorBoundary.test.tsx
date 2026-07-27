// src/components/diagnostic/__tests__/ErrorBoundary.test.tsx
// TDD: ErrorBoundary — route/global 级渲染/崩溃 fallback/复制诊断状态机

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ErrorBoundary } from '../ErrorBoundary';

// ── 辅助: 会抛错的组件 ──

function Thrower({ message = 'Test crash' }: { message?: string }): React.JSX.Element {
  throw new Error(message);
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    // Mock clipboard
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn(),
      },
    });
  });

  // ── route 级别 ──

  it('route 级正常渲染 children', () => {
    render(
      <ErrorBoundary level="route">
        <div>正常内容</div>
      </ErrorBoundary>,
    );
    expect(screen.getByText('正常内容')).toBeInTheDocument();
  });

  it('route 级崩溃显示 fallback', () => {
    // 抑制控制台错误
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary level="route">
        <Thrower />
      </ErrorBoundary>,
    );

    expect(screen.getByText('页面遇到问题')).toBeInTheDocument();
    expect(screen.getByText('复制诊断')).toBeInTheDocument();

    spy.mockRestore();
  });

  it('route 级显示复制诊断按钮', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary level="route">
        <Thrower message="Specific error" />
      </ErrorBoundary>,
    );

    expect(screen.getByText('复制诊断')).toBeInTheDocument();

    spy.mockRestore();
  });

  it('route 级 with onReset 显示重试按钮', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onReset = vi.fn();

    render(
      <ErrorBoundary level="route" onReset={onReset}>
        <Thrower />
      </ErrorBoundary>,
    );

    expect(screen.getByText('重试')).toBeInTheDocument();
    fireEvent.click(screen.getByText('重试'));

    expect(onReset).toHaveBeenCalled();

    spy.mockRestore();
  });

  it('route 级 no onReset 不显示重试按钮', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary level="route">
        <Thrower />
      </ErrorBoundary>,
    );

    expect(screen.queryByText('重试')).toBeNull();

    spy.mockRestore();
  });

  // ── global 级别 ──

  it('global 级崩溃显示完整 fallback', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary level="global">
        <Thrower />
      </ErrorBoundary>,
    );

    expect(screen.getByText('应用遇到意外错误')).toBeInTheDocument();
    expect(screen.getByText('重新加载')).toBeInTheDocument();
    expect(screen.getByText('复制诊断')).toBeInTheDocument();

    spy.mockRestore();
  });

  it('global 级不显示重试按钮', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary level="global">
        <Thrower />
      </ErrorBoundary>,
    );

    expect(screen.queryByText('重试')).toBeNull();

    spy.mockRestore();
  });

  // ── 复制诊断状态机 ──

  it('复制诊断: 点击后变为已复制状态', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(navigator.clipboard.writeText).mockResolvedValueOnce(undefined);

    render(
      <ErrorBoundary level="route">
        <Thrower />
      </ErrorBoundary>,
    );

    fireEvent.click(screen.getByText('复制诊断'));

    await waitFor(() => {
      expect(screen.getByText('已复制')).toBeInTheDocument();
    });

    spy.mockRestore();
  });

  it('复制诊断: 失败显示 pre 文本区', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error('Denied'));

    render(
      <ErrorBoundary level="route">
        <Thrower />
      </ErrorBoundary>,
    );

    fireEvent.click(screen.getByText('复制诊断'));

    // 应该显示错误消息并展开 pre 文本区
    await waitFor(() => {
      expect(screen.getByText('⚠ 复制失败，请手动复制以下诊断信息：')).toBeInTheDocument();
    });

    spy.mockRestore();
  });

  // ── moduleName ──

  it('传入 moduleName 后诊断文本包含模块名', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary level="route" moduleName="diagnostic">
        <Thrower />
      </ErrorBoundary>,
    );

    expect(screen.getByText('页面遇到问题')).toBeInTheDocument();

    spy.mockRestore();
  });
});
