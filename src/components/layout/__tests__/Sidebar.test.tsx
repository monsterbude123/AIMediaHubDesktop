// src/components/layout/__tests__\Sidebar.test.tsx
// Phase 2: Sidebar Props 接口测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import Sidebar from '../Sidebar';
import type { SidebarTabDef } from '@shared/types/workbench';

const mockTabs: SidebarTabDef[] = [
  { id: 'explorer', label: '浏览器', icon: 'FolderOpen', component: () => <div data-testid="explorer-comp">Explorer</div> },
  { id: 'filter', label: '筛选', icon: 'Filter', component: () => <div data-testid="filter-comp">Filter</div> },
];

describe('Sidebar (Phase 2 — Props)', () => {
  it('渲染模块名在 Header 中', () => {
    render(
      <Sidebar
        moduleId="assets"
        moduleName="资产管理"
        sidebarTabs={mockTabs}
        width={260}
        onResize={vi.fn()}
      />
    );
    expect(screen.getByText('资产管理')).toBeInTheDocument();
  });

  it('渲染 sidebarTabs', () => {
    render(
      <Sidebar
        moduleId="assets"
        moduleName="资产管理"
        sidebarTabs={mockTabs}
        width={260}
        onResize={vi.fn()}
      />
    );
    expect(screen.getByText('浏览器')).toBeInTheDocument();
    expect(screen.getByText('筛选')).toBeInTheDocument();
  });

  it('宽度通过 style 属性设置', () => {
    render(
      <Sidebar
        moduleId="assets"
        moduleName="资产管理"
        sidebarTabs={mockTabs}
        width={260}
        onResize={vi.fn()}
      />
    );
    const aside = screen.getByRole('complementary');
    expect(aside.style.width).toBe('260px');
  });

  it('无 moduleId 时显示空态', () => {
    render(
      <Sidebar
        moduleId={null}
        moduleName=""
        sidebarTabs={[]}
        width={260}
        onResize={vi.fn()}
      />
    );
    expect(screen.getByText('未选择模块')).toBeInTheDocument();
  });

  it('无 sidebarTabs 时也显示空态', () => {
    render(
      <Sidebar
        moduleId="some-module"
        moduleName="某模块"
        sidebarTabs={[]}
        width={260}
        onResize={vi.fn()}
      />
    );
    expect(screen.getByText('此模块没有侧边栏内容')).toBeInTheDocument();
  });
});
