// src/components/layout/__tests__/WorkbenchTabBar.test.tsx
// T25 — WorkbenchTabBar 组件测试 (Phase 3 更新)

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WorkbenchTabBar from '../WorkbenchTabBar';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import type { ModuleDef } from '@shared/types/workbench';

const mockModule: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: () => <div>Assets</div>,
};

const mockModule2: ModuleDef = {
  id: 'ai-services',
  name: 'AI服务',
  icon: 'Bot',
  order: 20,
  component: () => <div>AI</div>,
};

describe('WorkbenchTabBar', () => {
  beforeEach(() => {
    useModuleRegistryStore.setState({ modules: new Map() });
    useModuleRegistryStore.getState().registerModule(mockModule);
    useModuleRegistryStore.getState().registerModule(mockModule2);
    useWorkbenchStore.setState({
      root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      activeLeafId: 'initial',
      draggingTab: null,
      dropZone: null,
    });
  });

  it('无 Tab 时不渲染', () => {
    const { container } = render(<WorkbenchTabBar />);
    expect(container.innerHTML).toBe('');
  });

  it('打开 1 个模块后显示 1 个 Tab', () => {
    useWorkbenchStore.getState().openModule('assets');
    render(<WorkbenchTabBar />);
    expect(screen.getByText('资产管理')).toBeInTheDocument();
  });

  it('打开 2 个模块后显示 2 个 Tab', () => {
    useWorkbenchStore.getState().openModule('assets');
    useWorkbenchStore.getState().openModule('ai-services');
    render(<WorkbenchTabBar />);
    expect(screen.getByText('资产管理')).toBeInTheDocument();
    expect(screen.getByText('AI服务')).toBeInTheDocument();
  });

  it('点击 × 关闭 Tab (Phase 3: testid)', async () => {
    useWorkbenchStore.getState().openModule('assets');
    render(<WorkbenchTabBar />);

    const closeBtn = screen.getByTestId('tab-close-button');
    const user = userEvent.setup();
    await user.click(closeBtn);

    const state = useWorkbenchStore.getState();
    if (state.root.type === 'leaf') {
      expect(state.root.tabs.length).toBe(0);
    }
  });
});
