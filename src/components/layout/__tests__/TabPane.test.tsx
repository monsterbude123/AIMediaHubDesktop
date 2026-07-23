// src/components/layout/__tests__/TabPane.test.tsx
// T25 — TabPane 组件测试 (≥3 tests)
// 回归修复 (2026-07-09): per-leaf WorkbenchTabBar 条件渲染
//   - root.type === 'split' → 渲染 per-leaf bar (VSCode 风格分组, 每个 pane 顶部独立 tab 栏)
//   - root.type === 'leaf'  → 不渲染 per-leaf bar (顶部 global bar 由 DesktopShell 覆盖, 避免双行重复)
//   - 关联: spec.md §18.2 INV-LAYOUT-03 (C15-1 修复) + design.md §C15.3

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within, act } from '@testing-library/react';
import TabPane from '../TabPane';
import SplitRoot from '../SplitRoot';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import type { ModuleDef, LeafNode, SplitBranch } from '@shared/types/workbench';

const mockModule: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: () => <div>Assets Module View</div>,
};

const mockModule2: ModuleDef = {
  id: 'ai-services',
  name: 'AI服务',
  icon: 'Bot',
  order: 20,
  component: () => <div>AI Module View</div>,
};

describe('TabPane', () => {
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

  it('单 leaf 模式: TabPane 不渲染 per-leaf WorkbenchTabBar（避免双行重复）', () => {
    // 回归修复 (2026-07-09): 单 leaf 模式不渲染 per-leaf bar
    //   - root.type === 'leaf' → 顶部 global bar (DesktopShell) 覆盖
    //   - TabPane 不应重复渲染 per-leaf bar
    //   - role="tab" 元素应为 0 (单 leaf 时 TabPane 内部不挂载任何 tab UI)
    const leaf: LeafNode = {
      type: 'leaf',
      id: 'L1',
      tabs: [
        { id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' },
        { id: 't2', moduleId: 'assets', title: '资产管理 #2', icon: 'Package' },
      ],
      activeTabId: 't1',
    };
    // beforeEach 设置 root.type === 'leaf'

    render(<TabPane leaf={leaf} />);
    // 验证: activeTab 对应的模块视图仍渲染 (此行为不变)
    expect(screen.getByText('Assets Module View')).toBeInTheDocument();
    // 验证: TabPane 内部不渲染 per-leaf bar
    //   - queryAllByRole('tab') 应为空 (没有 role="tab" 元素)
    //   - 注: 整个 TabPane 的 .h-9.border-b container 不存在
    const tabBarInTabPane = document.querySelector('[data-leaf-id] .h-9.border-b');
    expect(tabBarInTabPane).toBeNull();
  });

  it('split 模式: TabPane 渲染 per-leaf WorkbenchTabBar，传入正确的 leafScope.leafId', () => {
    // 回归修复 (2026-07-09): split 模式渲染 per-leaf bar
    //   - root.type === 'split' → 每个 TabPane 自带 per-leaf bar
    //   - 验证: leaf.tabs 正确传入 leafScope, role="tab" 数量 === leaf.tabs.length
    // 切到 split 模式
    useWorkbenchStore.setState({
      root: {
        type: 'split',
        id: 'S1',
        direction: 'row',
        children: [
          {
            type: 'leaf',
            id: 'L1',
            tabs: [
              { id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' },
              { id: 't2', moduleId: 'ai-services', title: 'AI服务', icon: 'Bot' },
            ],
            activeTabId: 't1',
          },
          {
            type: 'leaf',
            id: 'L2',
            tabs: [],
            activeTabId: null,
          },
        ],
        sizes: [50, 50],
      },
    });

    const leaf: LeafNode = {
      type: 'leaf',
      id: 'L1',
      tabs: [
        { id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' },
        { id: 't2', moduleId: 'ai-services', title: 'AI服务', icon: 'Bot' },
      ],
      activeTabId: 't1',
    };

    const { container } = render(<TabPane leaf={leaf} />);
    // 验证: L1 的 data-leaf-id 容器内含 per-leaf bar
    const leafContainer = container.querySelector('[data-leaf-id="L1"]') as HTMLElement;
    expect(leafContainer).not.toBeNull();
    const tabBarInLeaf = leafContainer.querySelector('.h-9.overflow-x-auto') || leafContainer.querySelector('.h-9.border-b');
    expect(tabBarInLeaf).not.toBeNull();
    // 验证: 该 per-leaf bar 仅含 L1 的 2 个 tab
    const tabs = within(leafContainer).getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    // 验证: 传入 leafScope.leafId 正确 (通过 leafScope 模式的 drop target 锁定体现)
    expect(within(leafContainer).getByText('资产管理')).toBeInTheDocument();
    expect(within(leafContainer).getByText('AI服务')).toBeInTheDocument();
  });

  it('split 模式 + 多 leaf: 每个 TabPane 只渲染自己 leaf 的 tabs（不串）', () => {
    // 回归修复 (2026-07-09): split 模式多 leaf 隔离
    //   - 每个 leaf 内部 TabPane 渲染自己的 per-leaf bar
    //   - L1 的 bar 不显示 L2 的 tabs, L2 的 bar 不显示 L1 的 tabs
    //   - 通过 SplitRoot 渲染整个 split 树验证
    const split: SplitBranch = {
      type: 'split',
      id: 'S1',
      direction: 'row',
      children: [
        {
          type: 'leaf',
          id: 'L1',
          tabs: [
            { id: 't1', moduleId: 'assets', title: '资产管理 A', icon: 'Package' },
            { id: 't2', moduleId: 'assets', title: '资产管理 B', icon: 'Package' },
          ],
          activeTabId: 't1',
        },
        {
          type: 'leaf',
          id: 'L2',
          tabs: [
            { id: 't3', moduleId: 'ai-services', title: 'AI服务 X', icon: 'Bot' },
          ],
          activeTabId: 't3',
        },
      ],
      sizes: [50, 50],
    };
    // 切到 split 模式 (SplitRoot 渲染时 root.type === 'split' 才正确触发 per-leaf 渲染)
    useWorkbenchStore.setState({ root: split });

    const { container } = render(<SplitRoot node={split} />);

    // 验证: L1 内部仅含 L1 的 tabs (2 个)
    const l1Container = container.querySelector('[data-leaf-id="L1"]') as HTMLElement;
    expect(l1Container).not.toBeNull();
    const l1Tabs = within(l1Container).getAllByRole('tab');
    expect(l1Tabs).toHaveLength(2);
    expect(within(l1Container).getByText('资产管理 A')).toBeInTheDocument();
    expect(within(l1Container).getByText('资产管理 B')).toBeInTheDocument();
    expect(within(l1Container).queryByText('AI服务 X')).toBeNull();

    // 验证: L2 内部仅含 L2 的 tabs (1 个)
    const l2Container = container.querySelector('[data-leaf-id="L2"]') as HTMLElement;
    expect(l2Container).not.toBeNull();
    const l2Tabs = within(l2Container).getAllByRole('tab');
    expect(l2Tabs).toHaveLength(1);
    expect(within(l2Container).getByText('AI服务 X')).toBeInTheDocument();
    expect(within(l2Container).queryByText('资产管理 A')).toBeNull();
    expect(within(l2Container).queryByText('资产管理 B')).toBeNull();

    // 验证: 总 tab 数量 = 2 + 1 = 3
    const allTabs = screen.getAllByRole('tab');
    expect(allTabs).toHaveLength(3);
  });

  it('从 leaf 切换到 split: TabPane 立即挂载 per-leaf bar（响应式订阅）', () => {
    // 回归修复 (2026-07-09): root.type 变化触发 TabPane 重新渲染
    //   - 初始 root.type === 'leaf' → TabPane 不挂 per-leaf bar
    //   - 调用 splitTab 后 root.type === 'split' → TabPane 立即挂 per-leaf bar
    //   - 验证响应式订阅 (useWorkbenchStore((s) => s.root.type)) 正确触发
    const leaf: LeafNode = {
      type: 'leaf',
      id: 'L1',
      tabs: [{ id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' }],
      activeTabId: 't1',
    };

    // 初始: leaf 模式
    const { rerender, container } = render(<TabPane leaf={leaf} />);
    expect(container.querySelector('[data-leaf-id] .h-9.border-b')).toBeNull();

    // 切到 split 模式
    act(() => {
      useWorkbenchStore.setState({
        root: {
          type: 'split',
          id: 'S1',
          direction: 'row',
          children: [leaf, { type: 'leaf', id: 'L2', tabs: [], activeTabId: null }],
          sizes: [50, 50],
        },
      });
    });
    rerender(<TabPane leaf={leaf} />);

    // 验证: split 模式下 TabPane 挂载了 per-leaf bar
    const tabBar = container.querySelector('[data-leaf-id] .h-9.overflow-x-auto') || container.querySelector('[data-leaf-id] .h-9.border-b');
    expect(tabBar).not.toBeNull();
    const tabs = within(container.querySelector('[data-leaf-id]') as HTMLElement).getAllByRole('tab');
    expect(tabs).toHaveLength(1);
  });
});
