// src/components/diagnostic/__tests__/DiagnosticRightPanel.test.tsx
// Phase C4: DiagnosticRightPanel — loading → empty → 异常 → 正常 四态

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DiagnosticRightPanel } from '../DiagnosticRightPanel';
import type { DiagnosticIssue } from '@/types/diagnostic';

const mockErrorIssue: DiagnosticIssue = {
  id: 'issue-1',
  level: 'error',
  source: 'api',
  description: 'API 网关连接超时',
  timestamp: '2026-07-23T10:30:00Z',
  resolved: false,
  code: 503,
  stack: 'Error: connect timeout\n    at fetch (/app/api.ts:42:12)\n    at processTicksAndRejections',
};

const mockInfoIssue: DiagnosticIssue = {
  id: 'issue-2',
  level: 'info',
  source: 'scanner',
  description: '扫描完成',
  timestamp: '2026-07-23T10:00:00Z',
  resolved: true,
};

describe('DiagnosticRightPanel', () => {
  it('Loading 态: skeleton 属性区 + skeleton errorLog', () => {
    render(
      <DiagnosticRightPanel
        issue={null}
        connectivity={null}
        isLoading={true}
      />,
    );
    // Skeleton elements should be present
    const skeletons = document.querySelectorAll('.animate-pulse');
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it('Empty 态: "暂无诊断问题" + FileText 图标', () => {
    render(
      <DiagnosticRightPanel
        issue={null}
        connectivity={null}
      />,
    );
    expect(screen.getByText('暂无诊断问题')).toBeInTheDocument();
  });

  it('异常 issue: 属性表 + ErrorLog + 三个操作按钮', () => {
    render(
      <DiagnosticRightPanel
        issue={mockErrorIssue}
        connectivity={null}
        onRetry={vi.fn()}
        onDismiss={vi.fn()}
        onEditConfig={vi.fn()}
      />,
    );
    // 头部标题
    expect(screen.getByText('API 网关连接超时')).toBeInTheDocument();
    // 属性表 — 严重程度
    expect(screen.getByText('严重')).toBeInTheDocument();
    // 类型（"api" 出现两次：类型和源，各出现一次）
    expect(screen.getAllByText('api')).toHaveLength(2);
    // 时间戳
    expect(screen.getByText('2026-07-23T10:30:00Z')).toBeInTheDocument();
    // HTTP 状态码
    expect(screen.getByText('503')).toBeInTheDocument();
    // ErrorLog (堆栈)
    expect(screen.getByText(/connect timeout/)).toBeInTheDocument();
    // 操作按钮
    expect(screen.getByTestId('diagnostic-retry-btn')).toBeInTheDocument();
    expect(screen.getByTestId('diagnostic-edit-config-btn')).toBeInTheDocument();
    expect(screen.getByTestId('diagnostic-dismiss-btn')).toBeInTheDocument();
  });

  it('已解决 issue: 无操作按钮', () => {
    render(
      <DiagnosticRightPanel
        issue={mockInfoIssue}
        connectivity={null}
        onRetry={vi.fn()}
        onDismiss={vi.fn()}
        onEditConfig={vi.fn()}
      />,
    );
    expect(screen.getByText('扫描完成')).toBeInTheDocument();
    // 无操作按钮区域
    expect(screen.queryByTestId('diagnostic-retry-btn')).toBeNull();
  });

  it('无 stack 的 issue: 不渲染 ErrorLog 区', () => {
    const issueNoStack: DiagnosticIssue = {
      ...mockErrorIssue,
      stack: undefined,
    };
    const { container } = render(
      <DiagnosticRightPanel issue={issueNoStack} connectivity={null} />,
    );
    const preElements = container.querySelectorAll('pre');
    expect(preElements.length).toBe(0);
  });

  it('non-API 源不显示 HTTP 状态码行', () => {
    render(
      <DiagnosticRightPanel
        issue={{ ...mockErrorIssue, source: 'scanner', code: undefined }}
        connectivity={null}
      />,
    );
    expect(screen.queryByText('HTTP 状态码')).toBeNull();
  });

  it('onClose 按钮触发回调', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <DiagnosticRightPanel issue={mockErrorIssue} connectivity={null} onClose={onClose} />,
    );
    await user.click(screen.getByLabelText('关闭'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('onRetry 按钮传入 source', async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(
      <DiagnosticRightPanel
        issue={mockErrorIssue}
        connectivity={null}
        onRetry={onRetry}
      />,
    );
    await user.click(screen.getByTestId('diagnostic-retry-btn'));
    expect(onRetry).toHaveBeenCalledWith('api');
  });

  it('onDismiss 按钮传入 id', async () => {
    const onDismiss = vi.fn();
    const user = userEvent.setup();
    render(
      <DiagnosticRightPanel
        issue={mockErrorIssue}
        connectivity={null}
        onDismiss={onDismiss}
      />,
    );
    await user.click(screen.getByTestId('diagnostic-dismiss-btn'));
    expect(onDismiss).toHaveBeenCalledWith('issue-1');
  });
});
