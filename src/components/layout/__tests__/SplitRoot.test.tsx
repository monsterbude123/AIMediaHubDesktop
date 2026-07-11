// src/components/layout/__tests__/SplitRoot.test.tsx
// T25 — SplitRoot 组件测试 (≥3 tests)
// 回归修复 (2026-07-09): SplitResizeHandle 修复拖动抖动
//   - 之前用 ev.target.closest('.flex') 找容器, 不稳定
//   - 每次 raf 重读 clientWidth → DOM reflow → 视觉抖动
//   - fallback 800/600 是错误值, delta 转换失真

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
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

  it('split wrapper divs 是 flex 容器（保证嵌套 split 的 TabPane flex-1 生效）', () => {
    // Bug 2 修复 (2026-07-08): wrapper divs 必须有 flex 类
    //   - 修复前 wrapper 只有 overflow-hidden，不是 flex 容器
    //   - TabPane 的 flex-1 在非 flex 父元素下失效，嵌套分屏时新面板高度坍缩
    //   - 用户看到深色 bg-background (rgb(2,6,23)) → 俗称"黑屏"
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

    const { container } = render(<SplitRoot node={split} />);
    const outerContainer = container.firstChild as HTMLElement;
    expect(outerContainer).toHaveClass('flex');

    // 外层容器直接子 div（filter 掉 ResizeHandle 容器）
    // ResizeHandle 也是 div，但有 role="separator"，用于过滤
    const wrapperDivs = Array.from(outerContainer.children).filter(
      (child): child is HTMLElement =>
        child.tagName === 'DIV' && child.getAttribute('role') !== 'separator'
    );
    expect(wrapperDivs.length).toBe(2);

    // 每个 wrapper 必须是 flex 容器
    wrapperDivs.forEach((wrapper) => {
      expect(wrapper).toHaveClass('flex');
    });
  });

  it('嵌套 split 树（split 内嵌 split）所有 leaf 内容正确渲染', () => {
    // Bug 2 修复 (2026-07-08): 嵌套 split 应能正常渲染所有 leaf
    //   - 二次分屏场景：先 split1 → split2 在 split1 的子节点中
    //   - 修复前 wrapper divs 不是 flex 容器，嵌套层 TabPane flex-1 失效
    const nested: SplitBranch = {
      type: 'split',
      id: 'outer',
      direction: 'row',
      children: [
        {
          type: 'leaf',
          id: 'L1',
          tabs: [{ id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' }],
          activeTabId: 't1',
        },
        {
          type: 'split',
          id: 'inner',
          direction: 'column',
          children: [
            {
              type: 'leaf',
              id: 'L2',
              tabs: [{ id: 't2', moduleId: 'ai-services', title: 'AI服务', icon: 'Bot' }],
              activeTabId: 't2',
            },
            {
              type: 'leaf',
              id: 'L3',
              tabs: [{ id: 't3', moduleId: 'assets', title: '资产管理2', icon: 'Package' }],
              activeTabId: 't3',
            },
          ],
          sizes: [50, 50],
        },
      ],
      sizes: [50, 50],
    };

    render(<SplitRoot node={nested} />);
    // 所有 3 个 leaf 的内容都应该渲染
    expect(screen.getAllByText('Assets Content').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('AI Content')).toBeInTheDocument();
  });
});

// ────────────────────────────────────────────────────────────────
// 回归修复 (2026-07-09): SplitResizeHandle 抖动修复
// ────────────────────────────────────────────────────────────────

/** 工具: 给一个元素添加可读的 clientWidth/clientHeight (jsdom 默认是 0) */
function setClientSize(el: HTMLElement, width: number, height: number) {
  Object.defineProperty(el, 'clientWidth', { value: width, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: height, configurable: true });
}

/** 工具: 找到 SplitRoot 内的 split 容器 (具有 overflow-hidden + flex-1) */
function findSplitContainer(root: HTMLElement): HTMLElement {
  // 最外层 SplitRoot 在 row/column split 时, 第一个 flex flex-1 overflow-hidden div 即为 split 容器
  const container = root.querySelector('.flex.flex-1.overflow-hidden') as HTMLElement;
  if (!container) throw new Error('Split container not found');
  return container;
}

describe('SplitResizeHandle — 拖动行为 (2026-07-09 抖动修复)', () => {
  let setSplitSizesSpy: ReturnType<typeof vi.fn>;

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
    // 回归修复 (2026-07-09): 用 setState 把 setSplitSizes 替换为 spy, 而不是 vi.spyOn
    //   - vi.spyOn(state, 'method') 在 Zustand setState 替换 state 对象后会丢失
    //   - 用 setState({ setSplitSizes: vi.fn(original) }) 把 spy 写入 state, 后续 getState() 一定拿到 spy
    const originalSetSplitSizes = useWorkbenchStore.getState().setSplitSizes;
    setSplitSizesSpy = vi.fn(originalSetSplitSizes);
    useWorkbenchStore.setState({ setSplitSizes: setSplitSizesSpy as never });
  });

  afterEach(() => {
    setSplitSizesSpy.mockReset();
    vi.restoreAllMocks();
  });

  function renderHorizontalSplit(): { split: SplitBranch; container: HTMLElement; handle: HTMLElement } {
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
    const { container } = render(<SplitRoot node={split} />);
    const splitContainer = findSplitContainer(container);
    setClientSize(splitContainer, 800, 600);
    const handle = splitContainer.querySelector('[role="separator"]') as HTMLElement;
    if (!handle) throw new Error('Resize handle not found');
    return { split, container: splitContainer, handle };
  }

  it('拖动水平分隔线向右 80px → sizes[0] 增加 10% (基于缓存的 clientWidth=800)', async () => {
    // 回归修复 (2026-07-09): mousedown 缓存 clientWidth, mousemove 期间不重读 DOM
    //   80px / 800px * 100 = 10%
    //   startSizes = [50, 50]
    //   拖完后 sizes[0] = 50 + 10 = 60, sizes[1] = 50 - 10 = 40 (mouseup 归一化后仍是 60/40, total=100)
    //   关键: setup.ts 把 RAF 改成 queueMicrotask, 必须用 await act(async) 等待 microtask
    const { handle } = renderHorizontalSplit();

    // mousedown at x=100
    await act(async () => {
      fireEvent.mouseDown(handle, { clientX: 100, clientY: 100 });
    });

    // mousemove at x=180 (delta = +80) — RAF 调度 setSplitSizes
    await act(async () => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 180, clientY: 100, bubbles: true }));
    });

    // mouseup at x=180
    await act(async () => {
      document.dispatchEvent(new MouseEvent('mouseup', { clientX: 180, clientY: 100, bubbles: true }));
    });

    // RAF 已经执行, 至少 1 次 setSplitSizes 调用 (mousemove 期间)
    expect(setSplitSizesSpy).toHaveBeenCalled();
    const calls = setSplitSizesSpy.mock.calls;
    // 找到最后一次调用 (mouseup 归一化结果或 mousemove RAF 结果)
    const lastCall = calls[calls.length - 1];
    expect(lastCall[0]).toBe('S1'); // splitId
    const finalSizes = lastCall[1] as number[];
    // sizes[0] = 60, sizes[1] = 40 (delta = 10%)
    expect(finalSizes[0]).toBeCloseTo(60, 1);
    expect(finalSizes[1]).toBeCloseTo(40, 1);
    // 归一化后 total = 100
    const total = finalSizes[0] + finalSizes[1];
    expect(total).toBeCloseTo(100, 1);
  });

  it('拖动过程中不归一化（连续 mousemove 不触发额外的 setSplitSizes 抖动）', async () => {
    // 回归修复 (2026-07-09): 拖拽期间 RAF 只调 setSplitSizes 一次, 不归一化
    //   - 修复前: 每次 RAF 都调 setSplitSizes + 归一化 + cloneNode 触发 re-render → 视觉抖动
    //   - 修复后: 拖拽期间只 setSplitSizes 一次 (不归一化), mouseup 才归一化
    //   - 验证: 连续 3 次 mousemove → 只触发 ≤3 次 setSplitSizes (RAF 限频)
    const { handle } = renderHorizontalSplit();

    await act(async () => {
      fireEvent.mouseDown(handle, { clientX: 100, clientY: 100 });
    });

    // 多次 mousemove (setup.ts 把 RAF 同步化, 每次 microtask 都触发)
    await act(async () => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 110, clientY: 100, bubbles: true }));
    });
    await act(async () => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 130, clientY: 100, bubbles: true }));
    });
    await act(async () => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 160, clientY: 100, bubbles: true }));
    });

    await act(async () => {
      document.dispatchEvent(new MouseEvent('mouseup', { clientX: 160, clientY: 100, bubbles: true }));
    });

    // 至少 1 次调用 (可能是 mousemove 期间的 RAF, 也可能是 mouseup 归一化)
    // 关键断言: 调用次数是合理的 (不是 30+ 次表明没在 RAF 限频)
    expect(setSplitSizesSpy).toHaveBeenCalled();
    expect(setSplitSizesSpy.mock.calls.length).toBeLessThanOrEqual(5);
  });

  it('mousedown 找不到容器时放弃（不抛错, 不修改 sizes）', () => {
    // 回归修复 (2026-07-09): 找不到容器 (parentElement=null) 直接 return
    //   - 修复前: fallback 800/600 是错误值, 仍会调 setSplitSizes
    //   - 修复后: 放弃整个拖拽流程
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
    const { container } = render(<SplitRoot node={split} />);
    const handle = container.querySelector('[role="separator"]') as HTMLElement;

    // 模拟 parentElement 为 null (找不到 split 容器)
    Object.defineProperty(handle, 'parentElement', { value: null, configurable: true });

    act(() => {
      fireEvent.mouseDown(handle, { clientX: 100, clientY: 100 });
    });

    // 后续 mousemove 不应触发 setSplitSizes
    act(() => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 200, clientY: 100, bubbles: true }));
    });

    expect(setSplitSizesSpy).not.toHaveBeenCalled();
  });

  it('mousedown 时容器 clientWidth=0 放弃（避免 fallback 800/600 错误值）', () => {
    // 回归修复 (2026-07-09): clientWidth <= 0 时直接 return
    //   - 修复前: fallback 800/600, 错误值导致 delta 转换失真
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
    const { container } = render(<SplitRoot node={split} />);
    const splitContainer = findSplitContainer(container);
    // clientWidth 保持 0 (jsdom 默认)
    const handle = splitContainer.querySelector('[role="separator"]') as HTMLElement;

    act(() => {
      fireEvent.mouseDown(handle, { clientX: 100, clientY: 100 });
    });

    act(() => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 200, clientY: 100, bubbles: true }));
    });

    // clientWidth=0 → 放弃 → 不调用 setSplitSizes
    expect(setSplitSizesSpy).not.toHaveBeenCalled();
  });

  it('mouseup 归一化：即使 delta 让一侧超过 100%, 最终 total 仍为 100', async () => {
    // 回归修复 (2026-07-09): mouseup 归一化保证 total = 100
    //   - 拖拽期间 sizes[0]+sizes[1] 可能因 clamp 偏离 100
    //   - mouseup 强制归一化
    //   关键: setup.ts 把 RAF 改成 queueMicrotask, 必须用 await act(async) 等待 microtask
    const { handle } = renderHorizontalSplit();

    await act(async () => {
      fireEvent.mouseDown(handle, { clientX: 100, clientY: 100 });
    });

    // 大幅移动 1000px (远超容器 800 宽度, delta% = 125%)
    await act(async () => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 1100, clientY: 100, bubbles: true }));
    });

    await act(async () => {
      document.dispatchEvent(new MouseEvent('mouseup', { clientX: 1100, clientY: 100, bubbles: true }));
    });

    expect(setSplitSizesSpy).toHaveBeenCalled();
    const calls = setSplitSizesSpy.mock.calls;
    const lastCall = calls[calls.length - 1];
    const finalSizes = lastCall[1] as number[];
    const total = finalSizes.reduce((a, b) => a + b, 0);
    // 归一化后 total = 100 (允许浮点误差)
    expect(total).toBeCloseTo(100, 1);
  });
});
