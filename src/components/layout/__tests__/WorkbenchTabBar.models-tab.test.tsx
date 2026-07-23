// src/components/layout/__tests__/WorkbenchTabBar.models-tab.test.tsx
// Phase D BUG-B 修复测试: 顶 tab 应显示"模型管理"
// 根因: initDemoLayout.ts 的 TABS 数组漏注册"模型管理" tab,导致 WorkbenchTabBar 渲染时缺失
// 修复后断言: 调用 initDemoLayout() 后,WorkbenchTabBar 渲染包含"模型管理"文本

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import WorkbenchTabBar from '../WorkbenchTabBar';
import { initDemoLayout } from '@shared/demo/initDemoLayout';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import type { ModuleDef } from '@shared/types/workbench';

const mockModelsModule: ModuleDef = {
  id: 'models',
  name: '模型管理',
  icon: 'Boxes',
  order: 60,
  component: () => <div>Models View</div>,
};

const mockAssetsModule: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'FolderOpen',
  order: 10,
  component: () => <div>Assets View</div>,
};

describe('WorkbenchTabBar — Phase D BUG-B 模型管理 tab 修复', () => {
  beforeEach(() => {
    // 重置 store 状态
    useWorkbenchStore.setState({
      root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      activeLeafId: null,
      draggingTab: null,
      dropZone: null,
    });
    useModuleRegistryStore.setState({ modules: new Map() });
    useModuleRegistryStore.getState().registerModule(mockModelsModule);
    useModuleRegistryStore.getState().registerModule(mockAssetsModule);
    // 清掉 initDemoLayout 锁
    const w = window as unknown as { __demoLayoutInit?: boolean };
    w.__demoLayoutInit = false;
  });

  it('🔴RED→🟢GREEN: 调用 initDemoLayout() 后,WorkbenchTabBar 渲染包含"模型管理"', () => {
    initDemoLayout();

    render(<WorkbenchTabBar />);

    // 断言: "模型管理" tab 标题存在 (Phase D BUG-B 修复)
    expect(screen.getByText('模型管理')).toBeInTheDocument();
  });

  it('🟢GREEN: 调用 initDemoLayout() 后,WorkbenchTabBar 同时显示"资产管理" + "模型管理"', () => {
    initDemoLayout();

    render(<WorkbenchTabBar />);

    // 断言: 原有的 4 个 tab + 新增的"模型管理" tab 都存在
    expect(screen.getByText('资产管理')).toBeInTheDocument();
    expect(screen.getByText('AI 服务')).toBeInTheDocument();
    expect(screen.getByText('任务队列')).toBeInTheDocument();
    expect(screen.getByText('模型管理')).toBeInTheDocument();
  });

  it('🟢GREEN: "模型管理" tab 是可点击的 tab 元素 (role=tab)', () => {
    initDemoLayout();

    render(<WorkbenchTabBar />);

    // 通过 role=tab 查询
    const tabs = screen.getAllByRole('tab');
    const modelsTab = tabs.find((t) => t.textContent?.includes('模型管理'));
    expect(modelsTab).toBeDefined();
    expect(modelsTab).toHaveAttribute('role', 'tab');
  });

  it('🟢GREEN: "模型管理" tab 对应的 moduleId 是 "models"', () => {
    initDemoLayout();

    // 验证 store 状态: "模型管理" tab 注册了 models moduleId
    const root = useWorkbenchStore.getState().root;
    const allTabs: { id: string; moduleId: string; title: string }[] = [];
    function walkTabs(node: typeof root): void {
      if (node.type === 'leaf') {
        for (const t of node.tabs) allTabs.push({ id: t.id, moduleId: t.moduleId, title: t.title });
        return;
      }
      for (const c of node.children) walkTabs(c);
    }
    walkTabs(root);

    const modelsTab = allTabs.find((t) => t.title === '模型管理');
    expect(modelsTab).toBeDefined();
    expect(modelsTab?.moduleId).toBe('models');
  });
});
