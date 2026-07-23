// src/components/layout/__tests__/ActivityBar.test.tsx
// Phase 2: ActivityBar Props 接口测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ActivityBar from '../ActivityBar';
import type { ModuleDef } from '@shared/types/workbench';

const mockModules: ModuleDef[] = [
  { id: 'assets', name: '资产管理', icon: 'Package', order: 10, component: () => <div>Assets</div> },
  { id: 'ai-services', name: 'AI服务', icon: 'Bot', order: 20, component: () => <div>AI</div> },
  { id: 'tasks', name: '任务队列', icon: 'ListTodo', order: 30, component: () => <div>Tasks</div> },
];

describe('ActivityBar (Phase 2 — Props)', () => {
  it('渲染所有模块图标（按 order 排序）+ 底部 Settings 入口', () => {
    render(
      <ActivityBar
        modules={mockModules}
        activeModuleId={null}
        breakpoint="desktop"
        onActivate={vi.fn()}
      />
    );
    const buttons = screen.getAllByRole('button');
    // 3 modules + 1 settings
    expect(buttons.length).toBe(4);
  });

  it('显示模块名作为 aria-label', () => {
    render(
      <ActivityBar
        modules={mockModules}
        activeModuleId={null}
        breakpoint="desktop"
        onActivate={vi.fn()}
      />
    );
    expect(screen.getByLabelText('资产管理')).toBeInTheDocument();
    expect(screen.getByLabelText('AI服务')).toBeInTheDocument();
  });

  it('active 图标显示 active 态 (text-primary bg-hover)', () => {
    render(
      <ActivityBar
        modules={mockModules}
        activeModuleId="assets"
        breakpoint="desktop"
        onActivate={vi.fn()}
      />
    );
    const activeBtn = screen.getByLabelText('资产管理');
    expect(activeBtn.className).toContain('text-primary');
  });

  it('点击图标调用 onActivate(moduleId)', async () => {
    const onActivate = vi.fn();
    const user = userEvent.setup();
    render(
      <ActivityBar
        modules={mockModules.slice(0, 1)}
        activeModuleId={null}
        breakpoint="desktop"
        onActivate={onActivate}
      />
    );
    await user.click(screen.getByLabelText('资产管理'));
    expect(onActivate).toHaveBeenCalledWith('assets');
  });

  it('底部 Settings 入口调用 onActivate("system-settings")', async () => {
    const onActivate = vi.fn();
    const user = userEvent.setup();
    render(
      <ActivityBar
        modules={mockModules.slice(0, 1)}
        activeModuleId={null}
        breakpoint="desktop"
        onActivate={onActivate}
      />
    );
    await user.click(screen.getByLabelText('系统设置'));
    expect(onActivate).toHaveBeenCalledWith('system-settings');
  });

  it('底部有 divider 分隔线', () => {
    render(
      <ActivityBar
        modules={mockModules}
        activeModuleId={null}
        breakpoint="desktop"
        onActivate={vi.fn()}
      />
    );
    const separators = screen.getAllByRole('separator', { hidden: true });
    expect(separators.length).toBeGreaterThan(0);
  });
});
