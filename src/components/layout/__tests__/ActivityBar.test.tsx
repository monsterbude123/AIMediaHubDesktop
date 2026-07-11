// src/components/layout/__tests__/ActivityBar.test.tsx
// T25 — ActivityBar 组件测试 (≥3 tests)

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ActivityBar from '../ActivityBar';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useLayoutStore } from '@shared/stores/layoutStore';
import type { ModuleDef } from '@shared/types/workbench';

const mockModules: ModuleDef[] = [
  { id: 'assets', name: '资产管理', icon: 'Package', order: 10, component: () => <div>Assets</div> },
  { id: 'ai-services', name: 'AI服务', icon: 'Bot', order: 20, component: () => <div>AI</div> },
  { id: 'tasks', name: '任务', icon: 'ListTodo', order: 30, component: () => <div>Tasks</div> },
];

describe('ActivityBar', () => {
  beforeEach(() => {
    useModuleRegistryStore.setState({ modules: new Map() });
    useWorkbenchStore.setState({
      root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      activeLeafId: null,
      draggingTab: null,
      dropZone: null,
    });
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
  });

  it('注册 3 个模块后 ActivityBar 显示 3 个模块图标 + 1 个底部齿轮入口', () => {
    const store = useModuleRegistryStore.getState();
    mockModules.forEach((m) => store.registerModule(m));

    render(<ActivityBar />);
    const buttons = screen.getAllByRole('button');
    // 3 模块 + 1 底部齿轮入口（C13 P0-4.1）
    expect(buttons.length).toBe(4);
  });

  it('点击齿轮入口 → workbenchStore.openModule("system-settings")', async () => {
    const store = useModuleRegistryStore.getState();
    store.registerModule(mockModules[0]);
    // 注册 system-settings 模块（C13 P0-4.1 验证齿轮入口能打开设置 Tab）
    store.registerModule({
      id: 'system-settings',
      name: '系统设置',
      icon: 'Settings',
      order: 999,
      component: () => null,
    });

    const user = userEvent.setup();
    render(<ActivityBar />);

    const settingsBtn = screen.getByLabelText('系统设置');
    await user.click(settingsBtn);

    const wbState = useWorkbenchStore.getState();
    expect(wbState.root.type).toBe('leaf');
    if (wbState.root.type === 'leaf') {
      const settingsTab = wbState.root.tabs.find((t) => t.moduleId === 'system-settings');
      expect(settingsTab).toBeDefined();
    }
  });

  it('点击图标打开对应模块 Tab', async () => {
    const store = useModuleRegistryStore.getState();
    store.registerModule(mockModules[0]);

    const user = userEvent.setup();
    render(<ActivityBar />);

    const btn = screen.getByLabelText('资产管理');
    await user.click(btn);

    const wbState = useWorkbenchStore.getState();
    expect(wbState.root.type).toBe('leaf');
    if (wbState.root.type === 'leaf') {
      expect(wbState.root.tabs.length).toBe(1);
      expect(wbState.root.tabs[0].moduleId).toBe('assets');
    }
  });

  it('活跃模块图标有 aria-current="true"', async () => {
    const store = useModuleRegistryStore.getState();
    store.registerModule(mockModules[0]);

    // 先打开模块使其活跃
    useWorkbenchStore.getState().openModule('assets');

    render(<ActivityBar />);
    const btn = screen.getByLabelText('资产管理');
    expect(btn.getAttribute('aria-current')).toBe('true');
  });
});
