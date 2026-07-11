// src/components/bottom-panel/logs/__tests__/LogFilterBar.test.tsx
// 12-bottom-panel-logs: LogFilterBar 单元测试
// 验证级别下拉、源多选、关键字搜索（200ms debounce）、自动滚动切换、重置按钮

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import LogFilterBar from '../LogFilterBar';
import { useLogFilterStore } from '../logFilterStore';

describe('LogFilterBar', () => {
  beforeEach(() => {
    useLogFilterStore.setState({
      level: 'all',
      sources: [],
      text: '',
      autoScroll: true,
    });
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('渲染所有过滤控件', () => {
    render(<LogFilterBar />);
    expect(screen.getByTestId('log-level-select')).toBeInTheDocument();
    expect(screen.getByTestId('log-text-input')).toBeInTheDocument();
    expect(screen.getByTestId('log-autoscroll-toggle')).toBeInTheDocument();
    expect(screen.getByTestId('log-filter-reset')).toBeInTheDocument();
  });

  it('渲染所有来源按钮', () => {
    render(<LogFilterBar />);
    expect(screen.getByTestId('log-source-toggle-axum')).toBeInTheDocument();
    expect(screen.getByTestId('log-source-toggle-scanner')).toBeInTheDocument();
    expect(screen.getByTestId('log-source-toggle-db')).toBeInTheDocument();
  });

  it('级别下拉显示当前选中', () => {
    useLogFilterStore.setState({ level: 'error' });
    render(<LogFilterBar />);
    const select = screen.getByTestId('log-level-select') as HTMLSelectElement;
    expect(select.value).toBe('error');
  });

  it('改变级别触发 setLevel', () => {
    render(<LogFilterBar />);
    const select = screen.getByTestId('log-level-select');
    fireEvent.change(select, { target: { value: 'warn' } });
    expect(useLogFilterStore.getState().level).toBe('warn');
  });

  it('点击来源按钮触发 toggleSource', () => {
    render(<LogFilterBar />);
    const btn = screen.getByTestId('log-source-toggle-axum');
    fireEvent.click(btn);
    expect(useLogFilterStore.getState().sources).toContain('axum');
  });

  it('激活的来源按钮 data-active="true"', () => {
    useLogFilterStore.setState({ sources: ['axum'] });
    render(<LogFilterBar />);
    const btn = screen.getByTestId('log-source-toggle-axum');
    expect(btn.getAttribute('data-active')).toBe('true');
  });

  it('未激活的来源按钮 data-active="false"', () => {
    render(<LogFilterBar />);
    const btn = screen.getByTestId('log-source-toggle-axum');
    expect(btn.getAttribute('data-active')).toBe('false');
  });

  it('关键字输入 200ms debounce 后更新 store', () => {
    render(<LogFilterBar />);
    const input = screen.getByTestId('log-text-input');
    fireEvent.change(input, { target: { value: 'fail' } });
    // 200ms 内 store 还未更新
    expect(useLogFilterStore.getState().text).toBe('');
    // 推进 200ms
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(useLogFilterStore.getState().text).toBe('fail');
  });

  it('连续输入仅最后一次生效', () => {
    render(<LogFilterBar />);
    const input = screen.getByTestId('log-text-input');
    fireEvent.change(input, { target: { value: 'f' } });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.change(input, { target: { value: 'fa' } });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.change(input, { target: { value: 'fail' } });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(useLogFilterStore.getState().text).toBe('fail');
  });

  it('自动滚动 checkbox 切换 autoScroll', () => {
    render(<LogFilterBar />);
    const checkbox = screen.getByTestId('log-autoscroll-toggle') as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);
    expect(useLogFilterStore.getState().autoScroll).toBe(false);
  });

  it('重置按钮恢复所有默认', () => {
    useLogFilterStore.setState({
      level: 'error',
      sources: ['axum'],
      text: 'test',
      autoScroll: false,
    });
    render(<LogFilterBar />);
    const resetBtn = screen.getByTestId('log-filter-reset');
    fireEvent.click(resetBtn);
    const state = useLogFilterStore.getState();
    expect(state.level).toBe('all');
    expect(state.sources).toEqual([]);
    expect(state.text).toBe('');
    expect(state.autoScroll).toBe(true);
  });
});
