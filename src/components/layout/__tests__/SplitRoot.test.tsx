// src/components/layout/__tests__/SplitRoot.test.tsx
// T25 — SplitRoot 组件测试 (≥3 tests)

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import SplitRoot from '../SplitRoot';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import type { ModuleDef, LeafNode, SplitBranch } from '@shared/types/workbench';

const mockModule: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: () => <div>Assets Content</div>,
};

const mockModule2: ModuleDef = {
  id: 'ai-services',
  name: 'AI服务',
  icon: 'Bot',
  order: 20,
  component: () => <div>AI Content</div>,
};

describe('SplitRoot', () => {
  beforeEach(() => {
    useModuleRegistryStore.setState({ modules: new Map() });
    useModuleRegistryStore.getState().registerModule(mockModule);
    useModuleRegistryStore.getState().registerModule(mockModule2);
    useWorkbenchStore.setState({
      root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      activeLeafId: null,
      draggingTab: null,
      dropZone: null,
    });
  });

  it('单 Leaf 正确渲染 TabPane', () => {
    const leaf: LeafNode = {
      type: 'leaf',
      id: 'L1',
      tabs: [
        { id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' },
      ],
      activeTabId: 't1',
    };

    render(<SplitRoot node={leaf} />);
    expect(screen.getByText('Assets Content')).toBeInTheDocument();
  });

  it('Split(row) 水平分屏两个 Leaf', () => {
    const split: SplitBranch = {
      type: 'split',
      id: 'S1',
      direction: 'row',
      children: [
        {
          type: 'leaf',
          id: 'L1',
          tabs: [{ id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' }],
          activeTabId: 't1',
        },
        {
          type: 'leaf',
          id: 'L2',
          tabs: [{ id: 't2', moduleId: 'ai-services', title: 'AI服务', icon: 'Bot' }],
          activeTabId: 't2',
        },
      ],
      sizes: [50, 50],
    };

    render(<SplitRoot node={split} />);
    expect(screen.getByText('Assets Content')).toBeInTheDocument();
    expect(screen.getByText('AI Content')).toBeInTheDocument();
  });

  it('Split(column) 垂直分屏两个 Leaf', () => {
    const split: SplitBranch = {
      type: 'split',
      id: 'S1',
      direction: 'column',
      children: [
        {
          type: 'leaf',
          id: 'L1',
          tabs: [{ id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' }],
          activeTabId: 't1',
        },
        {
          type: 'leaf',
          id: 'L2',
          tabs: [{ id: 't2', moduleId: 'ai-services', title: 'AI服务', icon: 'Bot' }],
          activeTabId: 't2',
        },
      ],
      sizes: [50, 50],
    };

    render(<SplitRoot node={split} />);
    expect(screen.getByText('Assets Content')).toBeInTheDocument();
    expect(screen.getByText('AI Content')).toBeInTheDocument();
  });
});
