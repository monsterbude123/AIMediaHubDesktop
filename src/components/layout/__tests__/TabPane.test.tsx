// src/components/layout/__tests__/TabPane.test.tsx
// T25 — TabPane 组件测试 (≥2 tests)

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import TabPane from '../TabPane';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import type { ModuleDef, LeafNode } from '@shared/types/workbench';

const mockModule: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: () => <div>Assets Module View</div>,
};

describe('TabPane', () => {
  beforeEach(() => {
    useModuleRegistryStore.setState({ modules: new Map() });
    useModuleRegistryStore.getState().registerModule(mockModule);
    useWorkbenchStore.setState({
      root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      activeLeafId: null,
      draggingTab: null,
      dropZone: null,
    });
  });

  it('渲染 ModuleViewRenderer', () => {
    const leaf: LeafNode = {
      type: 'leaf',
      id: 'L1',
      tabs: [{ id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' }],
      activeTabId: 't1',
    };

    render(<TabPane leaf={leaf} />);
    expect(screen.getByText('Assets Module View')).toBeInTheDocument();
  });

  it('多 Tab 时不显示迷你 TabBar，仅渲染当前 activeTab 的模块视图', () => {
    const leaf: LeafNode = {
      type: 'leaf',
      id: 'L1',
      tabs: [
        { id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' },
        { id: 't2', moduleId: 'assets', title: '资产管理 #2', icon: 'Package' },
      ],
      activeTabId: 't1',
    };

    render(<TabPane leaf={leaf} />);
    // 迷你 TabBar 已移除，不应显示 Tab 标题
    expect(screen.queryByText('资产管理')).not.toBeInTheDocument();
    expect(screen.queryByText('资产管理 #2')).not.toBeInTheDocument();
    // 应渲染 activeTab 对应的模块视图
    expect(screen.getByText('Assets Module View')).toBeInTheDocument();
  });
});
