// src/components/bottom-panel/logs/__tests__/LogToolbar.test.tsx
// 12-bottom-panel-logs: LogToolbar 单元测试
// 验证计数显示、状态显示、清空按钮、导出按钮

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import LogToolbar from '../LogToolbar';

describe('LogToolbar', () => {
  beforeEach(() => {
    // 模拟 confirm 始终返回 true
    vi.stubGlobal('confirm', vi.fn(() => true));
  });

  it('显示 bufferSize / bufferCapacity', () => {
    render(
      <LogToolbar
        bufferSize={1234}
        bufferCapacity={10000}
        status="open"
        onClear={vi.fn()}
      />,
    );
    const size = screen.getByTestId('log-buffer-size');
    expect(size.textContent).toContain('1,234');
    expect(size.textContent).toContain('10,000');
  });

  it('显示连接状态', () => {
    render(
      <LogToolbar
        bufferSize={0}
        bufferCapacity={10000}
        status="open"
        onClear={vi.fn()}
      />,
    );
    const status = screen.getByTestId('log-status');
    expect(status.textContent).toContain('已连接');
  });

  it('reconnecting 状态显示「重连中」', () => {
    render(
      <LogToolbar
        bufferSize={0}
        bufferCapacity={10000}
        status="reconnecting"
        onClear={vi.fn()}
      />,
    );
    expect(screen.getByTestId('log-status').textContent).toContain('重连中');
  });

  it('offline 状态显示「离线」', () => {
    render(
      <LogToolbar
        bufferSize={0}
        bufferCapacity={10000}
        status="offline"
        onClear={vi.fn()}
      />,
    );
    expect(screen.getByTestId('log-status').textContent).toContain('离线');
  });

  it('connecting 状态显示「连接中」', () => {
    render(
      <LogToolbar
        bufferSize={0}
        bufferCapacity={10000}
        status="connecting"
        onClear={vi.fn()}
      />,
    );
    expect(screen.getByTestId('log-status').textContent).toContain('连接中');
  });

  it('closed 状态显示「已关闭」', () => {
    render(
      <LogToolbar
        bufferSize={0}
        bufferCapacity={10000}
        status="closed"
        onClear={vi.fn()}
      />,
    );
    expect(screen.getByTestId('log-status').textContent).toContain('已关闭');
  });

  it('清空按钮点击 → 确认 → 调用 onClear', async () => {
    const onClear = vi.fn().mockResolvedValue(undefined);
    render(
      <LogToolbar
        bufferSize={5}
        bufferCapacity={10000}
        status="open"
        onClear={onClear}
      />,
    );
    fireEvent.click(screen.getByTestId('log-clear-button'));
    expect(confirm).toHaveBeenCalled();
    // 等待 Promise 链
    await Promise.resolve();
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('清空按钮点击 → 取消 → 不调用 onClear', () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    const onClear = vi.fn();
    render(
      <LogToolbar
        bufferSize={5}
        bufferCapacity={10000}
        status="open"
        onClear={onClear}
      />,
    );
    fireEvent.click(screen.getByTestId('log-clear-button'));
    expect(onClear).not.toHaveBeenCalled();
  });

  it('自定义 onExport 优先于默认导出实现', () => {
    const onExport = vi.fn();
    render(
      <LogToolbar
        bufferSize={0}
        bufferCapacity={10000}
        status="open"
        onClear={vi.fn()}
        onExport={onExport}
      />,
    );
    fireEvent.click(screen.getByTestId('log-export-json'));
    expect(onExport).toHaveBeenCalledWith('json');

    fireEvent.click(screen.getByTestId('log-export-text'));
    expect(onExport).toHaveBeenCalledWith('text');
  });

  // 回归：LogToolbar bufferSize/bufferCapacity undefined 崩溃修复（Round 3, 2026-07-10）
  // 背景：用户最新诊断包报 TypeError: Cannot read properties of undefined
  // (reading 'toLocaleString') at LogToolbar.tsx:95/97。
  // 根因：LogsView 直接传 `bufferCapacity={bufferCapacity}`（来自 useLogStream 解构），
  // 当后端响应缺 buffer_capacity 字段时为 undefined，
  // bufferSize/bufferCapacity.toLocaleString() 抛 TypeError。
  // 期望：LogToolbar 内部做深度防御（?? 0），上游任意环节传 undefined 也不崩。
  it('回归: bufferSize=undefined 不应崩溃（深度防御）', () => {
    expect(() =>
      render(
        <LogToolbar
          bufferSize={undefined as unknown as number}
          bufferCapacity={10000}
          status="open"
          onClear={vi.fn()}
        />,
      ),
    ).not.toThrow();
    const size = screen.getByTestId('log-buffer-size');
    expect(size.textContent).toContain('0');
    expect(size.textContent).toContain('10,000');
  });

  it('回归: bufferCapacity=undefined 不应崩溃（深度防御）', () => {
    expect(() =>
      render(
        <LogToolbar
          bufferSize={1234}
          bufferCapacity={undefined as unknown as number}
          status="open"
          onClear={vi.fn()}
        />,
      ),
    ).not.toThrow();
    const size = screen.getByTestId('log-buffer-size');
    expect(size.textContent).toContain('1,234');
    expect(size.textContent).toContain('0');
  });

  it('回归: 两者都 undefined 时回退到 "0 / 0 条" 显示（深度防御）', () => {
    expect(() =>
      render(
        <LogToolbar
          bufferSize={undefined as unknown as number}
          bufferCapacity={undefined as unknown as number}
          status="open"
          onClear={vi.fn()}
        />,
      ),
    ).not.toThrow();
    const size = screen.getByTestId('log-buffer-size');
    // 期望文本为 "0 / 0 条"
    expect(size.textContent).toMatch(/0\s*\/\s*0\s*条/);
  });
});
