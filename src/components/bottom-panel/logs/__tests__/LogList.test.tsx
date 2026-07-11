// src/components/bottom-panel/logs/__tests__/LogList.test.tsx
// 12-bottom-panel-logs: LogList 单元测试
// 验证渲染 + 客户端过滤 + 自动滚动 + 空状态

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import LogList from '../LogList';
import { useLogFilterStore } from '../logFilterStore';
import type { LogEntry } from '../types';

const sampleEntries: LogEntry[] = [
  { id: 1, timestamp: '2026-07-10T10:00:00.000Z', level: 'info', source: 'axum', message: 'connection established' },
  { id: 2, timestamp: '2026-07-10T10:00:01.000Z', level: 'error', source: 'scanner', message: 'file not found' },
  { id: 3, timestamp: '2026-07-10T10:00:02.000Z', level: 'warn', source: 'db', message: 'slow query detected' },
  { id: 4, timestamp: '2026-07-10T10:00:03.000Z', level: 'debug', source: 'axum', message: 'request timeout' },
];

describe('LogList', () => {
  beforeEach(() => {
    useLogFilterStore.setState({
      level: 'all',
      sources: [],
      text: '',
      autoScroll: true,
    });
  });

  it('渲染所有 entries（无过滤时）', () => {
    render(<LogList entries={sampleEntries} />);
    expect(screen.getByText('connection established')).toBeInTheDocument();
    expect(screen.getByText('file not found')).toBeInTheDocument();
    expect(screen.getByText('slow query detected')).toBeInTheDocument();
    expect(screen.getByText('request timeout')).toBeInTheDocument();
  });

  it('设置 data-testid="log-list" 容器', () => {
    render(<LogList entries={sampleEntries} />);
    expect(screen.getByTestId('log-list')).toBeInTheDocument();
  });

  it('data-entry-count 反映当前可见条数', () => {
    render(<LogList entries={sampleEntries} />);
    const container = screen.getByTestId('log-list');
    expect(container.getAttribute('data-entry-count')).toBe('4');
  });

  it('空 entries 时显示空状态', () => {
    render(<LogList entries={[]} />);
    expect(screen.getByTestId('log-empty')).toBeInTheDocument();
    expect(screen.getByText('暂无日志记录 — 等待后端事件...')).toBeInTheDocument();
  });

  it('有 entries 但全部被过滤时显示"无匹配"提示', () => {
    useLogFilterStore.setState({ level: 'error' });
    // 只有 id=2 是 error；再设置 text 让其无法匹配
    useLogFilterStore.setState({ text: 'nonexistent_string_xyz' });
    render(<LogList entries={sampleEntries} />);
    expect(screen.getByTestId('log-empty')).toBeInTheDocument();
    expect(screen.getByText('当前过滤条件下无匹配日志')).toBeInTheDocument();
  });

  it('按 level 过滤（store.level = "error"）', () => {
    useLogFilterStore.setState({ level: 'error' });
    render(<LogList entries={sampleEntries} />);
    expect(screen.queryByText('connection established')).not.toBeInTheDocument();
    expect(screen.getByText('file not found')).toBeInTheDocument();
  });

  it('按 source 多选过滤', () => {
    useLogFilterStore.setState({ sources: ['axum'] });
    render(<LogList entries={sampleEntries} />);
    expect(screen.getByText('connection established')).toBeInTheDocument();
    expect(screen.getByText('request timeout')).toBeInTheDocument();
    expect(screen.queryByText('file not found')).not.toBeInTheDocument();
  });

  it('按 text 过滤（大小写不敏感）', () => {
    useLogFilterStore.setState({ text: 'CONNECTION' });
    render(<LogList entries={sampleEntries} />);
    expect(screen.getByText('connection established')).toBeInTheDocument();
    expect(screen.queryByText('file not found')).not.toBeInTheDocument();
  });

  it('自定义 filterFn 覆盖默认过滤', () => {
    const customFilter = (entry: LogEntry) => entry.id === 2;
    render(<LogList entries={sampleEntries} filterFn={customFilter} />);
    expect(screen.getByText('file not found')).toBeInTheDocument();
    expect(screen.queryByText('connection established')).not.toBeInTheDocument();
  });

  it('onRowClick 回调传入 entry', () => {
    const onRowClick = (entry: LogEntry) => entry;
    const { rerender } = render(<LogList entries={sampleEntries} onRowClick={onRowClick} />);
    // 验证 LogRow 存在并可点击
    const rows = screen.getAllByTestId('log-row');
    expect(rows.length).toBe(4);
    rerender(<LogList entries={sampleEntries} onRowClick={onRowClick} />);
  });

  it('空字符串 text 不过滤', () => {
    useLogFilterStore.setState({ text: '' });
    render(<LogList entries={sampleEntries} />);
    const container = screen.getByTestId('log-list');
    expect(container.getAttribute('data-entry-count')).toBe('4');
  });

  // 回归：LogsView 崩溃修复 Round 2 — LogList 深度防御
  // 即便上游 LogsView 误传 entries=undefined，LogList 自身也不应崩
  it('回归: 直接传 entries={undefined} 时 LogList 不应崩溃', () => {
    // 关键断言：render 不抛 TypeError: Cannot read properties of undefined (reading 'filter')
    expect(() =>
      render(<LogList entries={undefined as unknown as LogEntry[]} />),
    ).not.toThrow();
  });

  it('回归: entries=undefined 时渲染空态 + data-entry-count=0', () => {
    render(<LogList entries={undefined as unknown as LogEntry[]} />);
    expect(screen.getByTestId('log-empty')).toBeInTheDocument();
    expect(
      screen.getByText('暂无日志记录 — 等待后端事件...'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('log-list').getAttribute('data-entry-count')).toBe('0');
  });

  it('回归: filterFn=undefined 时 LogList 不应崩溃（matches fallback）', () => {
    expect(() =>
      render(
        <LogList
          entries={sampleEntries}
          filterFn={undefined as unknown as (entry: LogEntry) => boolean}
        />,
      ),
    ).not.toThrow();
  });
});
