// src/components/layout/__tests__/WorkbenchArea.test.tsx
// T25 — WorkbenchArea 组件测试 (≥2 tests)
// 修复 (2026-07-09): vi.mock 阻止 WorkbenchArea useEffect 调用 initDemoLayout
//   覆盖 beforeEach 设置的空 leaf root,导致 WelcomePanel 不渲染
//   - initDemoLayout 用于 dev 演示模式,在测试环境应禁用
//   - 锁定行为: 测试完全控制 workbenchStore 状态
//
// Workbench tab 持久化 (2026-07-19):
//   - 新增测试: 验证 WorkbenchArea 挂载不再自动调用 initDemoLayout
//   - 新增测试: 验证 localStorage 持久化的 tab 在 hydration 后被渲染

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';

vi.mock('@shared/demo/initDemoLayout', () => ({
  initDemoLayout: vi.fn(),
}));

import WorkbenchArea from '../WorkbenchArea';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import type { ModuleDef } from '@shared/types/workbench';

const mockModule: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: () => <div>Assets Content</div>,
};

describe('WorkbenchArea', () => {
  beforeEach(() => {
    localStorage.clear();
    useModuleRegistryStore.setState({ modules: new Map() });
    useModuleRegistryStore.getState().registerModule(mockModule);
    useWorkbenchStore.setState({
      root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      activeLeafId: null,
      draggingTab: null,
      dropZone: null,
    });
    // 清掉 initDemoLayout 锁
    const w = window as unknown as { __demoLayoutInit?: boolean };
    w.__demoLayoutInit = false;
  });

  it('无 Tab 时显示 WelcomePanel', () => {
    render(<WorkbenchArea />);
    expect(screen.getByText('欢迎来到 AIGC Media Hub')).toBeInTheDocument();
  });

  it('有 Tab 时显示 SplitRoot (模块内容)', () => {
    useWorkbenchStore.getState().openModule('assets');
    render(<WorkbenchArea />);
    expect(screen.getByText('Assets Content')).toBeInTheDocument();
  });

  it('挂载时不自动调用 initDemoLayout (新行为)', async () => {
    const { initDemoLayout } = await import('@shared/demo/initDemoLayout');
    const mockedInit = vi.mocked(initDemoLayout);

    render(<WorkbenchArea />);

    // 等待可能的异步副作用 (useEffect 等)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // 关键断言: WorkbenchArea 挂载后 initDemoLayout 0 次调用
    expect(mockedInit).not.toHaveBeenCalled();
  });

  it('store hydration 后有 tab → 渲染该 tab 而非 WelcomePanel', async () => {
    // 模拟 store 已从 localStorage rehydrate 完成（hasHydrated=true）
    // 完整的 hydration 流程由 workbenchStore.persist.test.ts 覆盖
    // 这里只验证 hydration 完成后的渲染逻辑
    await act(async () => {
      useWorkbenchStore.setState({
        root: {
          type: 'leaf',
          id: 'restored-leaf',
          tabs: [
            { id: 'restored-tab', moduleId: 'assets', title: '资产管理', icon: 'Package', dirty: false },
          ],
          activeTabId: 'restored-tab',
        },
        activeLeafId: 'restored-leaf',
      });
    });

    render(<WorkbenchArea />);

    // 关键断言: 渲染的是持久化的 tab 内容,而非 WelcomePanel
    expect(screen.getByText('Assets Content')).toBeInTheDocument();
    expect(screen.queryByText('欢迎来到 AIGC Media Hub')).not.toBeInTheDocument();
  });
});
