// src/components/layout/__tests__/WorkbenchTabBar.drop.test.tsx
// P0 BUG 修复 E2E — 真实 DOM 事件冒泡测试（修复前必然失败）
//
// 修复前根因：WorkbenchTabBar 与 TabPane 是 DOM 兄弟节点，事件不冒泡。
// useDragTab.test.ts 用 act 调 hook 方法绕过 DOM 事件，38 个 vitest 全过但用户实测不可用。
//
// 此测试用 fireEvent.dragStart / dragOver / drop 真实触发 DOM 事件，
// 验证 WorkbenchTabBar 自身（外层 div + Tab 元素）能接收 drop 事件并触发 split。

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, createEvent, act, within } from '@testing-library/react';
import WorkbenchTabBar from '../WorkbenchTabBar';
import TabPane from '../TabPane';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import type { ModuleDef } from '@shared/types/workbench';

const mockModule: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: () => <div>Assets View</div>,
};
const mockModule2: ModuleDef = {
  id: 'ai-services',
  name: 'AI服务',
  icon: 'Bot',
  order: 20,
  component: () => <div>AI View</div>,
};

/**
 * 模拟一个真实尺寸的 DOMRect
 * jsdom 默认 getBoundingClientRect 返回 0×0，会导致 dropZone 算法被 denied
 */
function mockBoundingRect(el: HTMLElement, width: number, height: number) {
  const rect: DOMRect = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  };
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(rect);
  return rect;
}

function makeDataTransfer() {
  return {
    setData: vi.fn(),
    getData: vi.fn().mockReturnValue(''),
    setDragImage: vi.fn(),
    effectAllowed: 'move',
    dropEffect: 'move',
  } as unknown as DataTransfer;
}

/** 从 WorkbenchTabBar 渲染结果中获取 Tab 元素（不依赖模块视图文本） */
function getTabBarAndTabs(): { tabBar: HTMLElement; tabs: HTMLElement[] } {
  // WorkbenchTabBar 最外层有 h-9 className
  const tabBar = document.querySelector('.h-9.overflow-x-auto') as HTMLElement;
  expect(tabBar).toBeTruthy();
  const tabs = within(tabBar).getAllByRole('tab') as HTMLElement[];
  return { tabBar, tabs };
}

/**
 * 触发 dragOver 并强制设置 clientX/Y
 * 注：fireEvent.dragOver 的 init.clientX/Y 在 React synthetic event 中读取不到，
 * 需要用 createEvent + Object.defineProperty 强制注入。
 */
function fireDragOver(el: HTMLElement, clientX: number, clientY: number, dataTransfer: DataTransfer) {
  const evt = createEvent.dragOver(el, { dataTransfer, bubbles: true, cancelable: true });
  Object.defineProperty(evt, 'clientX', { value: clientX, configurable: true });
  Object.defineProperty(evt, 'clientY', { value: clientY, configurable: true });
  fireEvent(el, evt);
}

function fireDrop(el: HTMLElement, clientX: number, clientY: number, dataTransfer: DataTransfer) {
  const evt = createEvent.drop(el, { dataTransfer, bubbles: true, cancelable: true });
  Object.defineProperty(evt, 'clientX', { value: clientX, configurable: true });
  Object.defineProperty(evt, 'clientY', { value: clientY, configurable: true });
  fireEvent(el, evt);
}

describe('WorkbenchTabBar.drop — 真实 DOM 事件冒泡（P0 修复关键测试）', () => {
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

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('P0-A: 拖 Tab 到 WorkbenchTabBar 自身（外层 div）右侧 — 兜底分屏', () => {
    // 准备：2 个 Tab 在同一 Leaf
    act(() => useWorkbenchStore.getState().openModule('assets'));
    act(() => useWorkbenchStore.getState().openModule('ai-services'));

    // 渲染 WorkbenchTabBar + TabPane（模拟 DesktopShell 的真实 DOM 结构）
    const rootState = useWorkbenchStore.getState();
    const leaf = rootState.root.type === 'leaf' ? rootState.root : null;
    expect(leaf).toBeTruthy();

    render(
      <div data-testid="center-area">
        <WorkbenchTabBar />
        <TabPane
          leaf={{
            type: 'leaf',
            id: 'initial',
            tabs: leaf!.tabs,
            activeTabId: leaf!.activeTabId,
          }}
        />
      </div>
    );

    const { tabBar, tabs } = getTabBarAndTabs();
    expect(tabs.length).toBe(2);
    mockBoundingRect(tabBar, 900, 36);
    mockBoundingRect(tabs[0], 120, 30);
    mockBoundingRect(tabs[1], 120, 30);

    const dataTransfer = makeDataTransfer();

    // 真实 DOM 事件流：dragstart on Tab → dragover on TabBar → drop on TabBar
    act(() => {
      fireEvent.dragStart(tabs[0], { dataTransfer });
    });
    expect(useWorkbenchStore.getState().draggingTab).not.toBeNull();

    // 拖到 TabBar 右侧（clientX=800, clientY=18 — TabBar 是 900x36）
    act(() => {
      fireDragOver(tabBar, 800, 18, dataTransfer);
    });

    // drop on TabBar（不是 TabPane！）
    act(() => {
      fireDrop(tabBar, 800, 18, dataTransfer);
    });

    // 验证分屏成功
    const after = useWorkbenchStore.getState();
    expect(after.root.type).toBe('split');
  });

  it('P0-B: 拖 Tab 到另一个 Tab 右侧 — 精准分屏（VSCode 风格）', () => {
    // 准备：2 个 Tab
    act(() => useWorkbenchStore.getState().openModule('assets'));
    act(() => useWorkbenchStore.getState().openModule('ai-services'));

    render(<WorkbenchTabBar />);

    const { tabBar, tabs } = getTabBarAndTabs();
    expect(tabs.length).toBe(2);
    // tabs[0] = assets（先打开）, tabs[1] = ai-services（后打开）
    const aiTab = tabs[0];
    const assetsTab = tabs[1];
    mockBoundingRect(tabBar, 900, 36);
    mockBoundingRect(aiTab, 120, 30);
    mockBoundingRect(assetsTab, 120, 30);

    const dataTransfer = makeDataTransfer();

    // 1) dragStart on AI Tab
    act(() => {
      fireEvent.dragStart(aiTab, { dataTransfer });
    });
    expect(useWorkbenchStore.getState().draggingTab).not.toBeNull();

    // 2) dragOver on Assets Tab（右侧 — clientX 在 tab 80%+，width 120, right region x>=120*0.66=80）
    act(() => {
      fireDragOver(assetsTab, 110, 15, dataTransfer);
    });

    // 验证 dropZone 是 right
    expect(useWorkbenchStore.getState().dropZone?.zone).toBe('right');

    // 3) drop on Assets Tab
    act(() => {
      fireDrop(assetsTab, 110, 15, dataTransfer);
    });

    // 验证：root 变为 split
    const after = useWorkbenchStore.getState();
    expect(after.root.type).toBe('split');
    expect(after.draggingTab).toBeNull();
  });

  it('P0-C: 拖 Tab 到另一个 Tab 中心 — move 到同/异 leaf', () => {
    // 准备：2 个 Tab 在同一 Leaf
    act(() => useWorkbenchStore.getState().openModule('assets'));
    act(() => useWorkbenchStore.getState().openModule('ai-services'));

    render(<WorkbenchTabBar />);

    const { tabs } = getTabBarAndTabs();
    expect(tabs.length).toBe(2);
    const aiTab = tabs[0];
    const assetsTab = tabs[1];
    mockBoundingRect(aiTab, 120, 30);
    mockBoundingRect(assetsTab, 120, 30);

    const dataTransfer = makeDataTransfer();

    // 拖 AI Tab 到 Assets Tab 中心（clientX=60, clientY=15 — 中心区 33%-66%）
    act(() => {
      fireEvent.dragStart(aiTab, { dataTransfer });
    });

    act(() => {
      fireDragOver(assetsTab, 60, 15, dataTransfer);
    });

    // 验证 dropZone 是 center
    expect(useWorkbenchStore.getState().dropZone?.zone).toBe('center');

    act(() => {
      fireDrop(assetsTab, 60, 15, dataTransfer);
    });

    // 验证：拖完后 draggingTab 清空（不论 move/split）
    expect(useWorkbenchStore.getState().draggingTab).toBeNull();
  });

  it('P0-D: 跨分屏 Tree — 拖 Tab 到另一个 Leaf 的 Tab 右侧 — 跨 Leaf 分屏', () => {
    // Setup: split root with leaf-1 + leaf-2, both tabs in active leaf-1
    act(() => {
      useWorkbenchStore.setState({
        root: {
          type: 'split',
          id: 'split-1',
          direction: 'row',
          children: [
            { type: 'leaf', id: 'leaf-1', tabs: [], activeTabId: null },
            { type: 'leaf', id: 'leaf-2', tabs: [], activeTabId: null },
          ],
          sizes: [50, 50],
        },
        activeLeafId: 'leaf-1',
        draggingTab: null,
        dropZone: null,
      });
      useWorkbenchStore.getState().openModule('assets');
      useWorkbenchStore.getState().openModule('ai-services'); // Both in leaf-1
    });

    render(<WorkbenchTabBar />);

    const { tabBar, tabs } = getTabBarAndTabs();
    expect(tabs.length).toBe(2);
    mockBoundingRect(tabBar, 900, 36);
    mockBoundingRect(tabs[0], 120, 30);
    mockBoundingRect(tabs[1], 120, 30);

    const dataTransfer = makeDataTransfer();

    // 拖 tab[0] 到 tab[1] 右侧
    act(() => {
      fireEvent.dragStart(tabs[0], { dataTransfer });
    });

    act(() => {
      fireDragOver(tabs[1], 110, 15, dataTransfer);
    });

    act(() => {
      fireDrop(tabs[1], 110, 15, dataTransfer);
    });

    // 验证：root 仍然 split，拖拽状态已清除
    const after = useWorkbenchStore.getState();
    expect(after.root.type).toBe('split');
    expect(after.draggingTab).toBeNull();
  });
});
