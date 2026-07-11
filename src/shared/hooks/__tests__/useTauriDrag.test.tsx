// src/shared/hooks/__tests__/useTauriDrag.test.tsx
// C15-extra 增量批次: 验证 useTauriDrag 在"新开 tab 拖拽"场景下与"已存在 tab"行为一致
//   - 修复前回归: 用户报告"新开 tab 拖拽不激活布局磁吸"
//   - 验证: store.dropZone 在新 tab 拖拽后被正确写入 + draggingTab.leafId 有效
//
// 关联: docs/specs/changes/10-app-shell/spec.md §16 (vscode DnD 增量)
//       useTauriDrag.ts line 66-175, useDragTab.ts line 184-521, workbenchStore.ts openModule
//
// 注意: jsdom 测试环境没有 Tauri internals, IS_TAURI=false, 所以不通过 DOM mousedown 触发
//   - 直接通过 renderHook 获取 onMouseDown, 用 jsdom 事件模拟 mousedown + document mousemove
//   - 这样既测试了 useTauriDrag 的真实行为, 又绕过了 IS_TAURI 守门

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTauriDrag } from '@/shared/hooks/useTauriDrag';
import { useWorkbenchStore } from '@/shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@/shared/stores/moduleRegistryStore';
import type { ModuleDef, Tab } from '@/shared/types/workbench';

const mockModule: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: () => null,
};
const mockModule2: ModuleDef = {
  id: 'ai-services',
  name: 'AI服务',
  icon: 'Bot',
  order: 20,
  component: () => null,
};
const mockModule3: ModuleDef = {
  id: 'tags',
  name: '标签管理',
  icon: 'Tag',
  order: 30,
  component: () => null,
};
// 一个未在任何已存在 leaf 中的 module — 用于触发 openModule 真正创建新 tab
const mockModule4: ModuleDef = {
  id: 'plugins',
  name: '插件',
  icon: 'Plug',
  order: 40,
  component: () => null,
};

/** 直接构造一个 split(root) = leaf-A (有 tabs) + leaf-B (有 tabs) — 模拟 initDemoLayout */
function setupSplitWithExistingTabs() {
  useWorkbenchStore.setState({
    root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
    activeLeafId: 'initial',
    draggingTab: null,
    dropZone: null,
  });
  useWorkbenchStore.setState({
    root: {
      type: 'split',
      id: 'split-main',
      direction: 'row',
      children: [
        {
          type: 'leaf',
          id: 'leaf-A',
          tabs: [
            { id: 'existing-tab-1', moduleId: 'assets', title: '资产管理', icon: 'Package', dirty: false },
            { id: 'existing-tab-2', moduleId: 'ai-services', title: 'AI服务', icon: 'Bot', dirty: false },
          ],
          activeTabId: 'existing-tab-1',
        },
        {
          type: 'leaf',
          id: 'leaf-B',
          tabs: [
            { id: 'existing-tab-3', moduleId: 'tags', title: '标签管理', icon: 'Tag', dirty: false },
          ],
          activeTabId: 'existing-tab-3',
        },
      ],
      sizes: [60, 40],
    },
    activeLeafId: 'leaf-A',
    draggingTab: null,
    dropZone: null,
  });
}

function makeMouseDownEvent(button: number, clientX: number, clientY: number) {
  return {
    button,
    clientX,
    clientY,
    preventDefault: vi.fn(),
  } as unknown as React.MouseEvent;
}

function makeMouseEvent(clientX: number, clientY: number): MouseEvent {
  return new MouseEvent('mousemove', { clientX, clientY, bubbles: true });
}

describe('useTauriDrag — C15-extra 新开 tab 拖拽磁吸回归', () => {
  beforeEach(() => {
    useModuleRegistryStore.setState({ modules: new Map() });
    useModuleRegistryStore.getState().registerModule(mockModule);
    useModuleRegistryStore.getState().registerModule(mockModule2);
    useModuleRegistryStore.getState().registerModule(mockModule3);
    useModuleRegistryStore.getState().registerModule(mockModule4);
    setupSplitWithExistingTabs();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useWorkbenchStore.setState({ draggingTab: null, dropZone: null });
  });

  it('基线 V-DND-NEWTAB-01: 已存在 tab 拖拽 → store.draggingTab 与 store.dropZone 都被正确写入', () => {
    // 1) 渲染 useTauriDrag
    const { result } = renderHook(() => useTauriDrag());

    // 2) 准备: mock document.elementFromPoint 返回 leaf-B 容器
    //    (源 tab 在 leaf-A, 拖到 leaf-B 触发 dropZone 写入)
    if (typeof document.elementFromPoint !== 'function') {
      (document as unknown as { elementFromPoint: unknown }).elementFromPoint = () => null;
      Document.prototype.elementFromPoint = function () { return null; };
    }
    const leafBEl = document.createElement('div');
    leafBEl.setAttribute('data-leaf-id', 'leaf-B');
    leafBEl.getBoundingClientRect = vi.fn().mockReturnValue({
      x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 600,
      width: 800, height: 600, toJSON: () => ({}),
    });
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(leafBEl);

    // 3) 构造 source tab
    const sourceTab: Tab = {
      id: 'existing-tab-1',
      moduleId: 'assets',
      title: '资产管理',
      icon: 'Package',
    };
    const sourceLeafId = 'leaf-A';

    // 4) 模拟 mousedown on the existing tab
    act(() => {
      result.current.onMouseDown(
        makeMouseDownEvent(0, 50, 15),
        sourceTab,
        sourceLeafId,
      );
    });

    // 5) 模拟 mousemove 越过 5px 阈值
    act(() => {
      document.dispatchEvent(makeMouseEvent(300, 200));
    });

    // 6) 验证 draggingTab 被设置
    const dt = useWorkbenchStore.getState().draggingTab;
    expect(dt).not.toBeNull();
    expect(dt?.id).toBe('existing-tab-1');
    expect(dt?.leafId).toBe('leaf-A');

    // 7) 验证 dropZone 被写入（关键断言 — 这是用户看到的磁吸效果源）
    const dz = useWorkbenchStore.getState().dropZone;
    expect(dz).not.toBeNull();
    expect(dz?.targetLeafId).toBe('leaf-B');
  });

  it('回归 V-DND-NEWTAB-02: 新开 tab 拖拽 → store.draggingTab.leafId 有效 + store.dropZone 写入（修复目标）', () => {
    // 1) 模拟用户从 ActivityBar 点击新开一个 tab (使用 leaf-A 中没有的 module 'plugins')
    act(() => {
      useWorkbenchStore.getState().openModule('plugins');
    });

    // 确认新 tab 已经在 leaf-A 的 tabs 列表里
    const stateAfterOpen = useWorkbenchStore.getState();
    if (stateAfterOpen.root.type !== 'split') throw new Error('expected split');
    const leafA = stateAfterOpen.root.children[0];
    if (leafA.type !== 'leaf') throw new Error('expected leaf');
    expect(leafA.tabs.length).toBeGreaterThanOrEqual(3);

    // 取出新 tab
    const newTab = leafA.tabs[leafA.tabs.length - 1];
    expect(newTab.id).not.toBe('existing-tab-1');
    expect(newTab.id).not.toBe('existing-tab-2');
    expect(newTab.moduleId).toBe('plugins');

    // 2) 渲染 useTauriDrag
    const { result } = renderHook(() => useTauriDrag());

    // 3) mock document.elementFromPoint 返回 leaf-B 容器
    if (typeof document.elementFromPoint !== 'function') {
      (document as unknown as { elementFromPoint: unknown }).elementFromPoint = () => null;
      Document.prototype.elementFromPoint = function () { return null; };
    }
    const leafBEl = document.createElement('div');
    leafBEl.setAttribute('data-leaf-id', 'leaf-B');
    leafBEl.getBoundingClientRect = vi.fn().mockReturnValue({
      x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 600,
      width: 800, height: 600, toJSON: () => ({}),
    });
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(leafBEl);

    // 4) 模拟 mousedown on the NEW tab
    act(() => {
      result.current.onMouseDown(
        makeMouseDownEvent(0, 50, 15),
        newTab,
        'leaf-A', // leafId 由调用方传入 (WorkbenchTabBar 用 tab.leafId)
      );
    });

    // 5) 模拟 mousemove 越过 5px 阈值
    act(() => {
      document.dispatchEvent(makeMouseEvent(300, 200));
    });

    // 6) 验证 draggingTab 被设置
    const dt = useWorkbenchStore.getState().draggingTab;
    expect(dt).not.toBeNull();

    // 关键断言: draggingTab.id 是新 tab 的 id
    expect(dt?.id).toBe(newTab.id);
    // 关键断言: draggingTab.leafId 是有效 leaf id
    expect(dt?.leafId).toBe('leaf-A');
    // 关键断言: draggingTab.moduleId 是新 tab 的
    expect(dt?.moduleId).toBe('plugins');

    // 7) 验证 dropZone 被写入（这是 bug 的核心断言）
    const dz = useWorkbenchStore.getState().dropZone;
    expect(dz).not.toBeNull();
    expect(dz?.targetLeafId).toBe('leaf-B');
  });

  it('回归 V-DND-NEWTAB-03: openModule 创建的新 tab leafId 字段为 undefined（揭示 workbenchStore bug 表面）', () => {
    // 这是一个 discovery test, 揭示 openModule 创建的 tab 对象本身没有 leafId 字段
    // leafId 是通过 WorkbenchTabBar 的 useMemo 在渲染时附加的
    // 所以 useTauriDrag.onMouseDown 必须从 store 实时取 leafId, 不能依赖 tab 对象的 leafId

    act(() => {
      useWorkbenchStore.getState().openModule('plugins');
    });

    const stateAfterOpen = useWorkbenchStore.getState();
    if (stateAfterOpen.root.type !== 'split') throw new Error('expected split');
    const leafA = stateAfterOpen.root.children[0];
    if (leafA.type !== 'leaf') throw new Error('expected leaf');
    const newTab = leafA.tabs[leafA.tabs.length - 1];

    // 表面现象: newTab 自身没有 leafId 字段 (Tab type 不包含)
    expect((newTab as { leafId?: string }).leafId).toBeUndefined();
  });

  it('回归 V-DND-NEWTAB-04: sourceLeafId 缺失时自动 fallback 到 activeLeafId（防御性回归）', () => {
    // 验证: 当调用方传入空 sourceLeafId（模拟 useMemo 未及时重算 / tab.leafId 漏传），
    // useTauriDrag 必须实时从 store 取 activeLeafId 作为兜底，
    // 保证 draggingTab.leafId 始终有效 + dropZone 写入路径正常
    const { result } = renderHook(() => useTauriDrag());

    // mock elementFromPoint
    if (typeof document.elementFromPoint !== 'function') {
      (document as unknown as { elementFromPoint: unknown }).elementFromPoint = () => null;
      Document.prototype.elementFromPoint = function () { return null; };
    }
    const leafBEl = document.createElement('div');
    leafBEl.setAttribute('data-leaf-id', 'leaf-B');
    leafBEl.getBoundingClientRect = vi.fn().mockReturnValue({
      x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 600,
      width: 800, height: 600, toJSON: () => ({}),
    });
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(leafBEl);

    // 准备: store 中 activeLeafId = 'leaf-A' (setupSplitWithExistingTabs 设置)
    expect(useWorkbenchStore.getState().activeLeafId).toBe('leaf-A');

    // 关键: 模拟调用方传空 sourceLeafId (WorkbenchTabBar 防御路径)
    const newTab: Tab = {
      id: 'tab-without-leafId',
      moduleId: 'plugins',
      title: '插件',
      icon: 'Plug',
    };

    act(() => {
      result.current.onMouseDown(
        makeMouseDownEvent(0, 50, 15),
        newTab,
        '' // sourceLeafId 缺失 — 触发防御性 fallback
      );
    });

    act(() => {
      document.dispatchEvent(makeMouseEvent(300, 200));
    });

    // 关键断言: draggingTab.leafId fallback 到 activeLeafId = 'leaf-A'
    const dt = useWorkbenchStore.getState().draggingTab;
    expect(dt).not.toBeNull();
    expect(dt?.id).toBe('tab-without-leafId');
    expect(dt?.leafId).toBe('leaf-A'); // ← fallback 生效
    expect(dt?.moduleId).toBe('plugins');

    // 关键断言: dropZone 写入成功
    const dz = useWorkbenchStore.getState().dropZone;
    expect(dz).not.toBeNull();
    expect(dz?.targetLeafId).toBe('leaf-B');
  });
});
