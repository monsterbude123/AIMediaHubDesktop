// src/components/layout/__tests__/Tab.test.tsx
// Phase 3: Tab 组件测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Tab from '../Tab';

describe('Tab (Phase 3 — ADDED)', () => {
  it('渲染 title', () => {
    render(
      <Tab
        id="tab-1"
        moduleId="assets"
        title="资产管理"
        isActive={false}
        isDirty={false}
        onClick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText('资产管理')).toBeInTheDocument();
  });

  it('active 态有 text-foreground, bg-background, border-primary', () => {
    render(
      <Tab
        id="tab-1"
        moduleId="assets"
        title="资产管理"
        isActive={true}
        isDirty={false}
        onClick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const tab = screen.getByRole('tab');
    expect(tab.className).toContain('text-foreground');
    expect(tab.className).toContain('bg-background');
    expect(tab.className).toContain('border-primary');
  });

  it('inactive 态有 text-muted-foreground, border-transparent', () => {
    render(
      <Tab
        id="tab-1"
        moduleId="assets"
        title="资产管理"
        isActive={false}
        isDirty={false}
        onClick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const tab = screen.getByRole('tab');
    expect(tab.className).toContain('text-muted-foreground');
    expect(tab.className).toContain('border-transparent');
  });

  it('点击调用 onClick', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(
      <Tab
        id="tab-1"
        moduleId="assets"
        title="资产管理"
        isActive={false}
        isDirty={false}
        onClick={onClick}
        onClose={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('tab'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('dirty 态显示黄色圆点', () => {
    render(
      <Tab
        id="tab-1"
        moduleId="assets"
        title="资产管理"
        isActive={false}
        isDirty={true}
        onClick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument();
  });

  it('not dirty 不显示圆点', () => {
    render(
      <Tab
        id="tab-1"
        moduleId="assets"
        title="资产管理"
        isActive={false}
        isDirty={false}
        onClick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('tab-dirty-dot')).not.toBeInTheDocument();
  });

  it('点击关闭按钮调用 onClose', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Tab
        id="tab-1"
        moduleId="assets"
        title="资产管理"
        isActive={false}
        isDirty={false}
        onClick={vi.fn()}
        onClose={onClose}
      />,
    );
    await user.click(screen.getByTestId('tab-close-button'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('关闭按钮点击不触发 onClick (stopPropagation)', async () => {
    const onClick = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Tab
        id="tab-1"
        moduleId="assets"
        title="资产管理"
        isActive={false}
        isDirty={false}
        onClick={onClick}
        onClose={onClose}
      />,
    );
    await user.click(screen.getByTestId('tab-close-button'));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('draggable 属性存在', () => {
    render(
      <Tab
        id="tab-1"
        moduleId="assets"
        title="资产管理"
        isActive={false}
        isDirty={false}
        onClick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const tab = screen.getByRole('tab');
    expect(tab).toHaveAttribute('draggable', 'true');
  });

  it('draggable 元素有 data-tab-id 和 data-active 属性', () => {
    render(
      <Tab
        id="tab-x"
        moduleId="ai-services"
        title="AI服务"
        isActive={true}
        isDirty={false}
        onClick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const tab = screen.getByRole('tab');
    expect(tab).toHaveAttribute('data-tab-id', 'tab-x');
    expect(tab).toHaveAttribute('data-active', 'true');
  });
});
