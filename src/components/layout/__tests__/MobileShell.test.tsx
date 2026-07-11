// src/components/layout/__tests__/MobileShell.test.tsx
// T25 — MobileShell 组件测试 (≥3 tests)
// 覆盖 S7 移动端 P0 闭环: useShallow 包装后不触发无限重渲染

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MobileShell from '../MobileShell';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useLayoutStore } from '@shared/stores/layoutStore';
import type { ModuleDef } from '@shared/types/workbench';

const mockModules: ModuleDef[] = [
  { id: 'assets', name: '资产管理', icon: 'Package', order: 10, component: () => <div>AssetsView</div> },
  { id: 'ai-services', name: 'AI服务', icon: 'Bot', order: 20, component: () => <div>AIServicesView</div> },
  { id: 'tasks', name: '任务', icon: 'ListTodo', order: 30, component: () => <div>TasksView</div> },
];

// 抑制 Motion/Animation 在 jsdom 中的警告
const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

describe('MobileShell', () => {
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
      isMobile: true,
      isTablet: false,
    });
    consoleErrorSpy.mockClear();
  });

  it('isMobile=true 时渲染 MobileShell,显示欢迎页和模块卡片', () => {
    const store = useModuleRegistryStore.getState();
    mockModules.forEach((m) => store.registerModule(m));

    render(<MobileShell />);

    // 欢迎标题 + 模块名
    expect(screen.getByText('欢迎来到 AIGC Media Hub')).toBeInTheDocument();
    expect(screen.getByText('资产管理')).toBeInTheDocument();
    expect(screen.getByText('AI服务')).toBeInTheDocument();
    expect(screen.getByText('任务')).toBeInTheDocument();
    // 汉堡按钮存在(代表移动端布局)
    expect(screen.getByLabelText('打开菜单')).toBeInTheDocument();
    // 桌面端 TitleBar/ActivityBar 不应出现 → 通过汉堡按钮代替 ActivityBar 即可证明
    expect(screen.queryByRole('navigation', { name: '模块导航' })).not.toBeInTheDocument();
  });

  it('多次 re-render 不触发无限循环(关键回归测试 — useShallow 包装)', () => {
    const store = useModuleRegistryStore.getState();
    mockModules.forEach((m) => store.registerModule(m));

    // 第一次渲染
    const { rerender } = render(<MobileShell />);
    expect(screen.getByText('资产管理')).toBeInTheDocument();

    // 强制 rerender 多次(模拟 props/parent re-render)
    // 修复前: selector 返回新数组 → useSyncExternalStore 检测到 snapshot 变化 → 无限循环
    // 修复后: useShallow 浅比较 → 内容不变 → 稳定引用 → 不触发循环
    expect(() => {
      rerender(<MobileShell />);
      rerender(<MobileShell />);
      rerender(<MobileShell />);
    }).not.toThrow();

    // 触发 store 无关更新(re-render 但 store 数据不变)
    expect(() => {
      act(() => {
        useLayoutStore.setState({ sidebarWidth: 280 });
      });
      rerender(<MobileShell />);
    }).not.toThrow();

    // 验证 React 没有报 "Maximum update depth exceeded"
    const maxDepthCalls = consoleErrorSpy.mock.calls.filter((call) =>
      String(call[0] ?? '').includes('Maximum update depth')
    );
    expect(maxDepthCalls.length).toBe(0);
  });

  it('点击汉堡按钮展开 MobileMenuOverlay,显示模块列表', async () => {
    const store = useModuleRegistryStore.getState();
    mockModules.forEach((m) => store.registerModule(m));

    const user = userEvent.setup();
    render(<MobileShell />);

    // 初始菜单未打开
    expect(screen.queryByLabelText('关闭菜单')).not.toBeInTheDocument();

    // 点击汉堡
    const menuButton = screen.getByLabelText('打开菜单');
    await user.click(menuButton);

    // 菜单出现 + 关闭按钮存在
    expect(screen.getByLabelText('关闭菜单')).toBeInTheDocument();
    // 模块列表在 overlay 中
    const nav = screen.getByRole('navigation');
    expect(nav).toBeInTheDocument();
  });

  it('从菜单选择模块后切换到该模块的 activeModuleId', async () => {
    const store = useModuleRegistryStore.getState();
    mockModules.forEach((m) => store.registerModule(m));

    const user = userEvent.setup();
    render(<MobileShell />);

    // 打开菜单
    await user.click(screen.getByLabelText('打开菜单'));
    // 点击资产管理按钮(overlay 中的 nav 区域)
    const nav = screen.getByRole('navigation');
    const assetsBtn = nav.querySelector('button');
    expect(assetsBtn).toBeTruthy();
    await user.click(assetsBtn!);

    // 验证 workbench store 中 Tab 已创建
    const wbState = useWorkbenchStore.getState();
    expect(wbState.root.type).toBe('leaf');
    if (wbState.root.type === 'leaf') {
      expect(wbState.root.tabs.length).toBe(1);
      expect(wbState.root.tabs[0].moduleId).toBe('assets');
    }
  });

  it('无模块时显示空状态,菜单仍可打开', async () => {
    const user = userEvent.setup();
    render(<MobileShell />);

    // 欢迎页应该仍在
    expect(screen.getByText('欢迎来到 AIGC Media Hub')).toBeInTheDocument();
    // 打开菜单(无模块时菜单内为空,但 overlay 仍可工作)
    await user.click(screen.getByLabelText('打开菜单'));
    expect(screen.getByLabelText('关闭菜单')).toBeInTheDocument();
  });
});
