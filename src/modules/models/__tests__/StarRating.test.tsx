// src/modules/models/__tests__/StarRating.test.tsx
// 09-model-management T16 P0: StarRating 单元测试
// Authority: docs/specs/changes/09-model-management/tasks.md §T16
// TDD: 1-5 星交互 + readonly 模式 + hover 预览

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StarRating } from '../components/model-detail/StarRating';

describe('T16 P0 — StarRating 组件', () => {
  it('V-SR-01 默认渲染 5 个星按钮', () => {
    render(<StarRating value={3} />);
    expect(screen.getByTestId('star-star-1')).toBeInTheDocument();
    expect(screen.getByTestId('star-star-2')).toBeInTheDocument();
    expect(screen.getByTestId('star-star-3')).toBeInTheDocument();
    expect(screen.getByTestId('star-star-4')).toBeInTheDocument();
    expect(screen.getByTestId('star-star-5')).toBeInTheDocument();
  });

  it('V-SR-02 value=3 时,前 3 颗星为 filled', () => {
    render(<StarRating value={3} />);
    expect(screen.getByTestId('star-star-1')).toHaveAttribute('data-filled', 'true');
    expect(screen.getByTestId('star-star-2')).toHaveAttribute('data-filled', 'true');
    expect(screen.getByTestId('star-star-3')).toHaveAttribute('data-filled', 'true');
    expect(screen.getByTestId('star-star-4')).toHaveAttribute('data-filled', 'false');
    expect(screen.getByTestId('star-star-5')).toHaveAttribute('data-filled', 'false');
  });

  it('V-SR-03 value=null 时,所有星为 unfilled', () => {
    render(<StarRating value={null} />);
    for (let i = 1; i <= 5; i++) {
      expect(screen.getByTestId(`star-star-${i}`)).toHaveAttribute('data-filled', 'false');
    }
  });

  it('V-SR-04 readonly=true 时,点击不触发 onChange', () => {
    const onChange = vi.fn();
    render(<StarRating value={2} onChange={onChange} readonly />);
    fireEvent.click(screen.getByTestId('star-star-4'));
    expect(onChange).not.toHaveBeenCalled();
    // 按钮 disabled
    expect(screen.getByTestId('star-star-4')).toBeDisabled();
  });

  it('V-SR-05 readonly=true 时,role=img (展示模式)', () => {
    render(<StarRating value={3} readonly />);
    expect(screen.getByTestId('star-rating')).toHaveAttribute('role', 'img');
  });

  it('V-SR-06 readonly=false 时,role=group (可交互)', () => {
    render(<StarRating value={3} />);
    expect(screen.getByTestId('star-rating')).toHaveAttribute('role', 'group');
  });

  it('V-SR-07 点击第 4 颗星 → 触发 onChange(4)', () => {
    const onChange = vi.fn();
    render(<StarRating value={2} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('star-star-4'));
    expect(onChange).toHaveBeenCalledWith(4);
  });

  it('V-SR-08 value 非空时,可编辑模式显示 toFixed(1) 数值', () => {
    render(<StarRating value={3.5} />);
    expect(screen.getByTestId('star-value').textContent).toBe('3.5');
  });

  it('V-SR-09 value=null 时,不显示数值', () => {
    render(<StarRating value={null} />);
    expect(screen.queryByTestId('star-value')).not.toBeInTheDocument();
  });

  it('V-SR-10 readonly=true 时,不显示 toFixed(1) 数值 (header 单独展示)', () => {
    render(<StarRating value={4.5} readonly />);
    expect(screen.queryByTestId('star-value')).not.toBeInTheDocument();
  });

  it('V-SR-11 hover 第 3 颗星 → 该星临时显示为 filled (但不影响其他)', () => {
    render(<StarRating value={1} />);
    fireEvent.mouseEnter(screen.getByTestId('star-star-3'));
    // 前 3 颗星 filled,4-5 unfilled
    expect(screen.getByTestId('star-star-1')).toHaveAttribute('data-filled', 'true');
    expect(screen.getByTestId('star-star-2')).toHaveAttribute('data-filled', 'true');
    expect(screen.getByTestId('star-star-3')).toHaveAttribute('data-filled', 'true');
    expect(screen.getByTestId('star-star-4')).toHaveAttribute('data-filled', 'false');
    expect(screen.getByTestId('star-star-5')).toHaveAttribute('data-filled', 'false');
    // mouseleave 恢复
    fireEvent.mouseLeave(screen.getByTestId('star-star-3'));
    expect(screen.getByTestId('star-star-3')).toHaveAttribute('data-filled', 'false');
  });

  it('V-SR-12 aria-label 包含当前评分', () => {
    render(<StarRating value={4} />);
    expect(screen.getByTestId('star-rating')).toHaveAttribute('aria-label', '评分 4 / 5');
  });

  it('V-SR-13 testIdPrefix 自定义', () => {
    render(<StarRating value={2} testIdPrefix="q-0" />);
    expect(screen.getByTestId('q-0-rating')).toBeInTheDocument();
    expect(screen.getByTestId('q-0-star-1')).toBeInTheDocument();
    expect(screen.getByTestId('q-0-star-5')).toBeInTheDocument();
  });

  it('V-SR-14 size=sm 应用 text-sm class', () => {
    render(<StarRating value={3} size="sm" />);
    expect(screen.getByTestId('star-rating').className).toContain('text-sm');
  });

  it('V-SR-15 value 与 button aria-pressed 一致 (n=当前值 → true)', () => {
    render(<StarRating value={3} />);
    expect(screen.getByTestId('star-star-3')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('star-star-2')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('star-star-4')).toHaveAttribute('aria-pressed', 'false');
  });
});
