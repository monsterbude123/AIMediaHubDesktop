// src/components/layout/__tests__/DesktopShell.test.tsx
// Phase 2: DesktopShell 渲染 8 区域测试

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import DesktopShell from '../DesktopShell';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { usePanelStore } from '@shared/stores/panelStore';

describe('DesktopShell (Phase 2 — Store 注入点)', () => {
  beforeEach(() => {
    useLayoutStore.setState({
      sidebarExpanded: true,
      bottomPanelExpanded: true,
      rightPanelVisible: true,
      sidebarWidth: 260,
      rightPanelWidth: 384,
      bottomPanelHeight: 200,
      breakpoint: 'desktop',
      activeModuleId: null,
      commandPaletteOpen: false,
    });
    useWorkbenchStore.setState({
      root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      activeLeafId: null,
      draggingTab: null,
      dropZone: null,
    });
    useModuleRegistryStore.setState({ modules: new Map() });
    usePanelStore.setState({
      activeSidebarTabByModule: {},
      activeBottomPanelTab: 'logs',
      activeRightPanelTab: 'metadata',
      selectedAsset: null,
    });
  });

  it('渲染 TitleBar', async () => {
    render(<DesktopShell />);
    await waitFor(() => {
      expect(screen.getByText('AIGC Media Hub')).toBeInTheDocument();
    });
  });

  it('渲染 StatusBar', async () => {
    render(<DesktopShell />);
    await waitFor(() => {
      expect(screen.getByText(/UTF-8/)).toBeInTheDocument();
    });
  });

  it('渲染 ActivityBar（lazy 加载）', async () => {
    render(<DesktopShell />);
    await waitFor(() => {
      expect(screen.getByLabelText('模块导航')).toBeInTheDocument();
    });
  });

  it('sidebarExpanded=true 时渲染 Sidebar', async () => {
    render(<DesktopShell />);
    await waitFor(() => {
      expect(screen.getByLabelText('侧边栏')).toBeInTheDocument();
    });
  });

  it('渲染 RightPanel（rightPanelVisible=true）', async () => {
    render(<DesktopShell />);
    await waitFor(() => {
      expect(screen.getByLabelText('属性面板')).toBeInTheDocument();
    });
  });

  it('渲染 BottomPanel（bottomPanelExpanded=true）', async () => {
    render(<DesktopShell />);
    await waitFor(() => {
      expect(screen.getByText('日志')).toBeInTheDocument();
    });
  });
});
