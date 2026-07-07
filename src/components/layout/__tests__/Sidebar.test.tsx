// src/components/layout/__tests__/Sidebar.test.tsx
// T25 — Sidebar 组件测试 (≥3 tests)

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import Sidebar from '../Sidebar';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { usePanelStore } from '@shared/stores/panelStore';
import type { ModuleDef } from '@shared/types/workbench';

const mockModule: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: () => <div>Assets</div>,
  sidebarTabs: [
    { id: 'explorer', label: '资源', icon: 'FolderOpen', component: () => <div>Explorer</div> },
    { id: 'filter', label: '筛选', icon: 'Filter', component: () => <div>Filter</div> },
  ],
};

describe('Sidebar', () => {
  beforeEach(() => {
    useLayoutStore.setState({
      sidebarCollapsed: false,
      bottomPanelOpen: true,
      bottomPanelTab: 'tasks',
      detailPanelTab: 'properties',
      sidebarWidth: 260,
      rightPanelWidth: 260,
      rightPanelOpen: false,
      bottomPanelHeight: 200,
      isMobile: false,
      isTablet: false,
    });
    useModuleRegistryStore.setState({ modules: new Map() });
    useWorkbenchStore.setState({
      root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      activeLeafId: null,
      draggingTab: null,
      dropZone: null,
    });
    usePanelStore.setState({
      activeSidebarTabByModule: {},
      activeBottomPanelTab: 'logs',
      activeRightPanelTab: 'metadata',
    });
  });

  it('Sidebar 宽度为 sidebarWidth 时不折叠', () => {
    render(<Sidebar />);
    const aside = screen.getByRole('complementary');
    expect(aside.style.width).toBe('260px');
  });

  it('sidebarCollapsed=true 时宽度为 0', () => {
    useLayoutStore.setState({ sidebarCollapsed: true });
    render(<Sidebar />);
    const aside = screen.getByRole('complementary');
    expect(aside.style.width).toBe('0px');
  });

  it('有 sidebarTabs 时渲染 TabBar', () => {
    useModuleRegistryStore.getState().registerModule(mockModule);
    // 激活模块
    useWorkbenchStore.getState().openModule('assets');

    render(<Sidebar />);
    expect(screen.getByText('资源')).toBeInTheDocument();
    expect(screen.getByText('筛选')).toBeInTheDocument();
  });
});
