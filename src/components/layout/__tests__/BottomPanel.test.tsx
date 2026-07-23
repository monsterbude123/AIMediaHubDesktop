// src/components/layout/__tests__\BottomPanel.test.tsx
// Phase 2: BottomPanel Props 接口测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BottomPanel from '../BottomPanel';

const mockTabs = [
  { id: 'logs', label: '日志', badge: undefined as { count: number; variant: 'error' | 'info' } | undefined },
  { id: 'terminal', label: '终端', badge: undefined },
  { id: 'output', label: '输出', badge: undefined },
  { id: 'problems', label: '问题', badge: { count: 3, variant: 'error' as const } },
  { id: 'queue', label: '队列', badge: { count: 5, variant: 'info' as const } },
];

describe('BottomPanel (Phase 2 — Props)', () => {
  it('expanded=true 时渲染所有 Tab', () => {
    render(
      <BottomPanel
        expanded={true}
        height={200}
        activeTab="logs"
        tabs={mockTabs}
        onToggle={vi.fn()}
        onSetHeight={vi.fn()}
        onSetActiveTab={vi.fn()}
      />
    );
    expect(screen.getByText('日志')).toBeInTheDocument();
    expect(screen.getByText('终端')).toBeInTheDocument();
    expect(screen.getByText('输出')).toBeInTheDocument();
    expect(screen.getByText('问题')).toBeInTheDocument();
    expect(screen.getByText('队列')).toBeInTheDocument();
  });

  it('active Tab 有 border-primary', () => {
    render(
      <BottomPanel
        expanded={true}
        height={200}
        activeTab="logs"
        tabs={mockTabs}
        onToggle={vi.fn()}
        onSetHeight={vi.fn()}
        onSetActiveTab={vi.fn()}
      />
    );
    const activeBtn = screen.getByText('日志').closest('button');
    expect(activeBtn?.className).toContain('border-primary');
  });

  it('点击 Tab 调用 onSetActiveTab', async () => {
    const onSetActiveTab = vi.fn();
    const user = userEvent.setup();
    render(
      <BottomPanel
        expanded={true}
        height={200}
        activeTab="logs"
        tabs={mockTabs}
        onToggle={vi.fn()}
        onSetHeight={vi.fn()}
        onSetActiveTab={onSetActiveTab}
      />
    );
    await user.click(screen.getByText('终端'));
    expect(onSetActiveTab).toHaveBeenCalledWith('terminal');
  });

  it('点击折叠按钮调用 onToggle', async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    render(
      <BottomPanel
        expanded={true}
        height={200}
        activeTab="logs"
        tabs={mockTabs}
        onToggle={onToggle}
        onSetHeight={vi.fn()}
        onSetActiveTab={vi.fn()}
      />
    );
    await user.click(screen.getByLabelText('折叠面板'));
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('expanded=false 时仅显示 header', () => {
    render(
      <BottomPanel
        expanded={false}
        height={200}
        activeTab="logs"
        tabs={mockTabs}
        onToggle={vi.fn()}
        onSetHeight={vi.fn()}
        onSetActiveTab={vi.fn()}
      />
    );
    // 折叠时只显示 header，不显示内容区
    expect(screen.getByLabelText('折叠面板')).toBeInTheDocument();
    // 没有列表内容（active tab 对应的 content 不渲染）
    const contentRegion = document.querySelector('.overflow-y-auto');
    expect(contentRegion).toBeNull();
  });

  it('有 Badge 时渲染计数', () => {
    render(
      <BottomPanel
        expanded={true}
        height={200}
        activeTab="logs"
        tabs={mockTabs}
        onToggle={vi.fn()}
        onSetHeight={vi.fn()}
        onSetActiveTab={vi.fn()}
      />
    );
    // 问题 Tab 有 error badge 3
    const problemsBtn = screen.getByText('问题').closest('button');
    expect(problemsBtn?.textContent).toContain('3');
    // 队列 Tab 有 info badge 5
    const queueBtn = screen.getByText('队列').closest('button');
    expect(queueBtn?.textContent).toContain('5');
  });

  it('高度通过 style 属性设置', () => {
    render(
      <BottomPanel
        expanded={true}
        height={280}
        activeTab="logs"
        tabs={mockTabs}
        onToggle={vi.fn()}
        onSetHeight={vi.fn()}
        onSetActiveTab={vi.fn()}
      />
    );
    const panel = document.querySelector('.shrink-0.flex.flex-col.bg-card');
    expect(panel).toBeInTheDocument();
    if (panel instanceof HTMLElement) {
      expect(panel.style.height).toBe('280px');
    }
  });
});
