// src/components/layout/__tests__/BottomPanel.test.tsx
// T25 — BottomPanel 组件测试 (≥3 tests)

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BottomPanel from '../BottomPanel';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { usePanelStore } from '@shared/stores/panelStore';

describe('BottomPanel', () => {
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
    usePanelStore.setState({
      activeSidebarTabByModule: {},
      activeBottomPanelTab: 'logs',
      activeRightPanelTab: 'metadata',
    });
  });

  it('展开时高度为 bottomPanelHeight', () => {
    render(<BottomPanel />);
    const panel = document.querySelector('.transition-\\[height\\]');
    expect(panel).toBeInTheDocument();
    if (panel instanceof HTMLElement) {
      expect(panel.style.height).toBe('200px');
    }
  });

  it('折叠时高度为 0', () => {
    useLayoutStore.setState({ bottomPanelOpen: false });
    render(<BottomPanel />);
    const panel = document.querySelector('.transition-\\[height\\]');
    if (panel instanceof HTMLElement) {
      expect(panel.style.height).toBe('0px');
    }
  });

  it('渲染 5 个 Tab 标签', () => {
    render(<BottomPanel />);
    expect(screen.getByText('日志')).toBeInTheDocument();
    expect(screen.getByText('终端')).toBeInTheDocument();
    expect(screen.getByText('输出')).toBeInTheDocument();
    expect(screen.getByText('问题')).toBeInTheDocument();
    expect(screen.getByText('队列')).toBeInTheDocument();
  });

  it('切换 Tab 到队列', async () => {
    render(<BottomPanel />);
    const user = userEvent.setup();
    await user.click(screen.getByText('队列'));
    expect(usePanelStore.getState().activeBottomPanelTab).toBe('queue');
  });
});
