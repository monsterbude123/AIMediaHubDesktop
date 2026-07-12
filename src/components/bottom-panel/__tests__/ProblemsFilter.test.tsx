// src/components/bottom-panel/__tests__/ProblemsFilter.test.tsx
// 15-bottom-panel-problems: ProblemsFilter 单元测试
// T5.1.4 [INTEGRATION] — 验证 4 选项 + 持久化联动 + 清除徽标

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import ProblemsFilter from '../ProblemsFilter';
import { useProblemsFilterStore } from '@/stores/problemsFilterStore';

describe('ProblemsFilter', () => {
  beforeEach(() => {
    useProblemsFilterStore.setState({ filter: 'all' });
  });

  it('渲染 data-testid="problems-filter"', () => {
    render(<ProblemsFilter />);
    expect(screen.getByTestId('problems-filter')).toBeInTheDocument();
  });

  it('渲染 4 选项: all / error / warning / info', () => {
    render(<ProblemsFilter />);
    expect(screen.getByTestId('problems-filter-all')).toBeInTheDocument();
    expect(screen.getByTestId('problems-filter-error')).toBeInTheDocument();
    expect(screen.getByTestId('problems-filter-warning')).toBeInTheDocument();
    expect(screen.getByTestId('problems-filter-info')).toBeInTheDocument();
  });

  it('默认 filter=all 时 all 高亮', () => {
    render(<ProblemsFilter />);
    const allBtn = screen.getByTestId('problems-filter-all');
    expect(allBtn.getAttribute('aria-checked')).toBe('true');
  });

  it('点击 error 选项更新 store + 视觉高亮', () => {
    render(<ProblemsFilter />);
    const errorBtn = screen.getByTestId('problems-filter-error');
    fireEvent.click(errorBtn);
    expect(useProblemsFilterStore.getState().filter).toBe('error');
    expect(errorBtn.getAttribute('aria-checked')).toBe('true');
  });

  it('点击 warning 选项更新 store', () => {
    render(<ProblemsFilter />);
    fireEvent.click(screen.getByTestId('problems-filter-warning'));
    expect(useProblemsFilterStore.getState().filter).toBe('warning');
  });

  it('点击 info 选项更新 store', () => {
    render(<ProblemsFilter />);
    fireEvent.click(screen.getByTestId('problems-filter-info'));
    expect(useProblemsFilterStore.getState().filter).toBe('info');
  });

  it('filter !== "all" 时显示「已过滤: X」徽标', () => {
    useProblemsFilterStore.setState({ filter: 'error' });
    render(<ProblemsFilter />);
    const badge = screen.getByTestId('problems-filter-badge');
    expect(badge).toBeInTheDocument();
    expect(within(badge).getByText('已过滤:')).toBeInTheDocument();
    expect(within(badge).getByText('Error')).toBeInTheDocument();
  });

  it('filter === "all" 时不显示徽标', () => {
    useProblemsFilterStore.setState({ filter: 'all' });
    render(<ProblemsFilter />);
    expect(screen.queryByTestId('problems-filter-badge')).not.toBeInTheDocument();
  });

  it('点击清除按钮重置 filter 为 all', () => {
    useProblemsFilterStore.setState({ filter: 'warning' });
    render(<ProblemsFilter />);
    const clearBtn = screen.getByTestId('problems-filter-clear');
    fireEvent.click(clearBtn);
    expect(useProblemsFilterStore.getState().filter).toBe('all');
  });

  it('role="radio" + aria-checked 配置正确', () => {
    render(<ProblemsFilter />);
    const buttons = screen.getAllByRole('radio');
    expect(buttons).toHaveLength(4);
    buttons.forEach((b) => {
      expect(b).toHaveAttribute('aria-checked');
    });
  });

  it('徽标显示当前选中过滤项的 label（不是 emoji）', () => {
    useProblemsFilterStore.setState({ filter: 'warning' });
    render(<ProblemsFilter />);
    const badge = screen.getByTestId('problems-filter-badge');
    // 徽标内必须出现 Warning 文本
    expect(within(badge).getByText('Warning')).toBeInTheDocument();
  });
});
