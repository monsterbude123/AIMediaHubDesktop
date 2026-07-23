// src/components/diagnostic/__tests__/DiagnosticTools.test.tsx
// Phase C6: DiagnosticTools — 4 按钮 + loading disabled

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DiagnosticTools } from '../DiagnosticTools';

describe('DiagnosticTools', () => {
  it('渲染 4 个按钮', () => {
    render(<DiagnosticTools />);
    expect(screen.getByTestId('diagnostic-tool-run-check')).toBeInTheDocument();
    expect(screen.getByTestId('diagnostic-tool-export')).toBeInTheDocument();
    expect(screen.getByTestId('diagnostic-tool-clear-cache')).toBeInTheDocument();
    expect(screen.getByTestId('diagnostic-tool-restart')).toBeInTheDocument();
  });

  it('文本标签正确', () => {
    render(<DiagnosticTools />);
    expect(screen.getByText('运行连接检测')).toBeInTheDocument();
    expect(screen.getByText('导出诊断报告')).toBeInTheDocument();
    expect(screen.getByText('清理缓存')).toBeInTheDocument();
    expect(screen.getByText('重启后端')).toBeInTheDocument();
  });

  it('重启按钮有 danger 样式', () => {
    render(<DiagnosticTools />);
    const restartBtn = screen.getByTestId('diagnostic-tool-restart');
    expect(restartBtn.className).toContain('text-[#F59E0B]');
    expect(restartBtn.className).toContain('border-[rgba(245,158,11,0.3)]');
  });

  it('Loading 态: 所有按钮 disabled', () => {
    render(<DiagnosticTools isLoading={true} />);
    const buttons = [
      screen.getByTestId('diagnostic-tool-run-check'),
      screen.getByTestId('diagnostic-tool-export'),
      screen.getByTestId('diagnostic-tool-clear-cache'),
      screen.getByTestId('diagnostic-tool-restart'),
    ];
    for (const btn of buttons) {
      expect(btn).toBeDisabled();
      expect(btn.className).toContain('cursor-not-allowed');
      expect(btn.className).toContain('opacity-50');
    }
  });

  it('各按钮点击触发对应回调', async () => {
    const onRunCheck = vi.fn();
    const onExport = vi.fn();
    const onClearCache = vi.fn();
    const onRestart = vi.fn();
    const user = userEvent.setup();

    render(
      <DiagnosticTools
        onRunCheck={onRunCheck}
        onExport={onExport}
        onClearCache={onClearCache}
        onRestart={onRestart}
      />,
    );

    await user.click(screen.getByTestId('diagnostic-tool-run-check'));
    expect(onRunCheck).toHaveBeenCalledOnce();

    await user.click(screen.getByTestId('diagnostic-tool-export'));
    expect(onExport).toHaveBeenCalledOnce();

    await user.click(screen.getByTestId('diagnostic-tool-clear-cache'));
    expect(onClearCache).toHaveBeenCalledOnce();

    await user.click(screen.getByTestId('diagnostic-tool-restart'));
    expect(onRestart).toHaveBeenCalledOnce();
  });

  it('不传回调时按钮不报错（无操作）', async () => {
    const user = userEvent.setup();
    render(<DiagnosticTools />);
    // 点击不应抛错
    await user.click(screen.getByTestId('diagnostic-tool-run-check'));
  });
});
