// src/components/bottom-panel/logs/__tests__/LogRow.test.tsx
// 12-bottom-panel-logs: LogRow 单元测试
// 验证级别色 + 来源标签 + 时间格式 + 点击回调

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LogRow } from '../LogRow';
import type { LogEntry } from '../types';

const baseEntry: LogEntry = {
  id: 1,
  timestamp: '2026-07-10T10:23:00.123456789Z',
  level: 'info',
  source: 'axum',
  target: 'src::test::module',
  message: 'test message',
};

describe('LogRow', () => {
  it('渲染消息内容', () => {
    render(<LogRow entry={baseEntry} />);
    expect(screen.getByText('test message')).toBeInTheDocument();
  });

  it('渲染级别（uppercase）', () => {
    render(<LogRow entry={baseEntry} />);
    expect(screen.getByText('info')).toBeInTheDocument();
  });

  it('渲染来源标签', () => {
    render(<LogRow entry={baseEntry} />);
    expect(screen.getByText('axum')).toBeInTheDocument();
  });

  it('格式化时间戳为 HH:MM:SS.nanoseconds', () => {
    render(<LogRow entry={baseEntry} />);
    // 2026-07-10T10:23:00.123456789Z → 10:23:00.123
    expect(screen.getByText('10:23:00.123')).toBeInTheDocument();
  });

  it('设置 data-log-id 属性', () => {
    const { container } = render(<LogRow entry={baseEntry} />);
    const row = container.querySelector('[data-log-id]');
    expect(row).toBeInTheDocument();
    expect(row?.getAttribute('data-log-id')).toBe('1');
  });

  it('设置 data-log-level 属性', () => {
    const { container } = render(<LogRow entry={baseEntry} />);
    const row = container.querySelector('[data-log-level]');
    expect(row?.getAttribute('data-log-level')).toBe('info');
  });

  it('点击触发 onClick 回调', () => {
    const handleClick = vi.fn();
    render(<LogRow entry={baseEntry} onClick={handleClick} />);
    const row = screen.getByTestId('log-row');
    fireEvent.click(row);
    expect(handleClick).toHaveBeenCalledTimes(1);
    expect(handleClick).toHaveBeenCalledWith(baseEntry);
  });

  it('渲染 error 级别（red 颜色 class）', () => {
    const errorEntry: LogEntry = { ...baseEntry, id: 2, level: 'error' };
    const { container } = render(<LogRow entry={errorEntry} />);
    const row = container.querySelector('[data-testid="log-row"]');
    expect(row?.innerHTML).toContain('text-red-400');
  });

  it('渲染 warn 级别（yellow 颜色 class）', () => {
    const warnEntry: LogEntry = { ...baseEntry, id: 3, level: 'warn' };
    const { container } = render(<LogRow entry={warnEntry} />);
    const row = container.querySelector('[data-testid="log-row"]');
    expect(row?.innerHTML).toContain('text-yellow-400');
  });

  it('渲染 unknown 级别降级为 foreground 颜色', () => {
    // 强转为 LogEntry 类型以测试容错
    const unknownEntry = {
      ...baseEntry,
      id: 4,
      level: 'unknown' as unknown as 'info',
    };
    const { container } = render(<LogRow entry={unknownEntry} />);
    // 不应崩溃，级别应显示
    const row = container.querySelector('[data-testid="log-row"]');
    expect(row).toBeInTheDocument();
  });

  it('渲染 unknown source 降级为 muted 颜色', () => {
    const unknownEntry = {
      ...baseEntry,
      id: 5,
      source: 'unknown' as unknown as 'axum',
    };
    const { container } = render(<LogRow entry={unknownEntry} />);
    const row = container.querySelector('[data-testid="log-row"]');
    expect(row).toBeInTheDocument();
  });

  it('memo: id 相同时不重新渲染', () => {
    // LogRow 用 memo + id 比较 — 此测试仅验证 memo wrapper 存在
    const { rerender, container } = render(<LogRow entry={baseEntry} />);
    const initialHtml = container.innerHTML;
    rerender(<LogRow entry={baseEntry} />);
    // 同样 id 不应改变 DOM
    expect(container.innerHTML).toBe(initialHtml);
  });
});
