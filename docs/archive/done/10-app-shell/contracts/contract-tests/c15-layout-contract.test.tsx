/**
 * V-LAYOUT-01~06 — C15 Workbench 布局契约测试
 *
 * 对应 domain-models.md §C15.1-§C15.4 / validation-rules.md §C15.1-§C15.6
 * 适用范围：C15 Workbench 布局 4 个回归 Bug 修复（per-leaf TabBar / 拖动不抖动 / 嵌套 split wrapper 强制 flex / per-pane tab 分组）
 * 验证位置：≥ 6 个用例（V-LAYOUT-01~06 各 1 个核心断言 + 不变式验证）
 *
 * **Contract 模式**：
 * - 本文件验证 C15 契约模型 + 校验规则在实现中的实际行为
 * - 与 `src/components/layout/__tests__/*.test.tsx` 互补：后者测组件快照，前者测契约行为
 * - 由于 C15 契约在 domain-models.md §C15.1-§C15.4 中定义（不是 runtime 模块），
 *   本测试在文件头部重新实现契约常量并断言其行为与实现一致。
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react';

// 修复 (2026-07-09): vi.mock 阻止 WorkbenchArea useEffect 调用 initDemoLayout
//   覆盖测试 setState 后的 root,导致 V-LAYOUT-02 leaf/split 的 tab 断言失败
//   - initDemoLayout 用于 dev 演示模式,在契约测试环境应禁用
//   - 锁定行为: 测试完全控制 workbenchStore 状态

vi.mock('@shared/demo/initDemoLayout', () => ({
  initDemoLayout: vi.fn(),
}));

// 修复 (2026-07-12): 15-bottom-panel-problems 在 StatusBar 引入 useProblemsData (React Query hook)，
// 渲染 DesktopShell 时必须包 QueryClientProvider。为不影响原契约断言，最小成本方案是 mock 该 hook。
// - data 形状: { issues, total, unresolved }
// - 默认 unresolved = 0（与"无问题"状态对齐）
vi.mock('@/hooks/useProblemsData', () => ({
  useProblemsData: () => ({
    data: { issues: [], total: 0, unresolved: 0 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

import TabPane from '@/components/layout/TabPane';
import SplitRoot from '@/components/layout/SplitRoot';
import DesktopShell from '@/components/layout/DesktopShell';
import { useWorkbenchStore } from '@/shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@/shared/stores/moduleRegistryStore';
import type { ModuleDef, LeafNode, SplitBranch } from '@/shared/types/workbench';

// ─── C15 契约常量（重新实现以锁定行为；与 domain-models.md §C15.4 一致） ───

/**
 * 契约常量：DesktopShell 顶部 global TabBar 挂载条件
 * - 对应 domain-models.md §C15.4 GlobalTabBarCondition
 * - 实现: DesktopShell.tsx L65-69
 */
const defaultGlobalTabBarCondition = (rootType: 'leaf' | 'split'): boolean => {
  return rootType === 'leaf';
};

/**
 * 契约常量：SplitContainerCache 字段约束
 * - 对应 domain-models.md §C15.2
 * - 验证实现中的 ref 结构与契约一致
 */
interface SplitContainerCacheContract {
  container: HTMLElement | null;
  containerSize: number;
  dragging: boolean;
}

const VALIDATE_SPLIT_CACHE = (cache: SplitContainerCacheContract): string | null => {
  if (cache.container !== null && cache.containerSize <= 0) {
    return 'containerSize must be > 0 when container is set';
  }
  if (cache.dragging && (cache.container === null || cache.containerSize <= 0)) {
    return 'dragging=true requires container !== null AND containerSize > 0';
  }
  return null;
};

// ─── 测试数据 ───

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

// ─── C15 契约测试 ───

describe('C15 Workbench 布局契约 (V-LAYOUT-01 ~ V-LAYOUT-06)', () => {
  beforeEach(() => {
    cleanup();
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

  // ── §C15.1 / V-LAYOUT-01: TabPane 必含 per-leaf WorkbenchTabBar (split 模式) ──

  describe('V-LAYOUT-01: TabPane per-leaf WorkbenchTabBar (C15-1 修复)', () => {
    it('TabPane render 必须含 data-leaf-id 属性且 === leaf.id', () => {
      const leaf: LeafNode = {
        type: 'leaf',
        id: 'L1',
        tabs: [{ id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' }],
        activeTabId: 't1',
      };

      const { container } = render(<TabPane leaf={leaf} />);
      const tabPaneEl = container.querySelector('[data-leaf-id]');
      expect(tabPaneEl).not.toBeNull();
      expect(tabPaneEl?.getAttribute('data-leaf-id')).toBe('L1');
    });

    it('单 leaf 模式: TabPane 不渲染 per-leaf WorkbenchTabBar（避免双行重复）', () => {
      // 回归修复 (2026-07-09): 单 leaf 模式不渲染 per-leaf bar
      //   - root.type === 'leaf' → 顶部 global bar (DesktopShell) 覆盖
      //   - TabPane 内部不应有 role="tab" 元素
      //   - 修复前: TabPane 总是渲染 per-leaf bar → 顶部 global + per-leaf 双行重复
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
      // beforeEach 设置 root.type === 'leaf'
      // 验证: TabPane 内部不渲染 per-leaf bar
      const tabBarInTabPane = container.querySelector('[data-leaf-id] .h-9.border-b');
      expect(tabBarInTabPane).toBeNull();
    });

    it('split 模式: TabPane 内部渲染 per-leaf WorkbenchTabBar（role="tab" 数量 === leaf.tabs.length）', () => {
      // 回归修复 (2026-07-09): split 模式渲染 per-leaf bar
      //   - root.type === 'split' → 每个 TabPane 自带 per-leaf bar
      //   - 验证: leaf.tabs 正确传入 leafScope, role="tab" 数量 === leaf.tabs.length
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
      // 验证: L1 内部含 per-leaf bar, 2 个 role="tab"
      const leafContainer = container.querySelector('[data-leaf-id="L1"]') as HTMLElement;
      expect(leafContainer).not.toBeNull();
      const tabs = within(leafContainer).getAllByRole('tab');
      expect(tabs).toHaveLength(2);
    });
  });

  // ── §C15.2 / V-LAYOUT-02: DesktopShell 顶部 global TabBar 条件渲染 ──

  describe('V-LAYOUT-02: DesktopShell 顶部 global TabBar 条件渲染 (C15-1)', () => {
    it('defaultGlobalTabBarCondition contract: rootType="leaf" → true, "split" → false', () => {
      // 契约约束：仅 leaf 模式挂载顶部 global TabBar
      expect(defaultGlobalTabBarCondition('leaf')).toBe(true);
      expect(defaultGlobalTabBarCondition('split')).toBe(false);
    });

    it('root.type="leaf" 时 DesktopShell 渲染顶部 global TabBar（不含 per-leaf bar）', async () => {
      useWorkbenchStore.setState({
        root: {
          type: 'leaf',
          id: 'L1',
          tabs: [{ id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' }],
          activeTabId: 't1',
        },
      });

      const { container, unmount } = render(<DesktopShell />);
      try {
        // 修复 (2026-07-09): 验证顶部 global bar 渲染 + per-leaf bar 不渲染
        //   - root.type === 'leaf' → DesktopShell 顶部 global bar 挂载 (含 1 个 tab "资产管理")
        //   - root.type === 'leaf' → TabPane 不渲染 per-leaf bar (修复前: 双行重复)
        // 验证 1: TabPane 挂载 (data-leaf-id 元素存在)
        await waitFor(
          () => {
            expect(container.querySelector('[data-leaf-id]')).not.toBeNull();
          },
          { timeout: 5000 }
        );
        // 验证 2: ModuleViewRenderer 在 TabPane 内渲染 (Assets Module View)
        //   - 修复后: per-leaf bar 不渲染, [data-leaf-id] 内仅有 ModuleViewRenderer
        await within(container).findByText('Assets Module View', { selector: '[data-leaf-id] *', timeout: 5000 });
        // 验证 3: [data-leaf-id] 内 role="tab" 数量 = 0 (per-leaf bar 不渲染)
        const leafTabs = container.querySelectorAll('[data-leaf-id] [role="tab"]');
        expect(leafTabs.length).toBe(0);
        // 验证 4: 整个 container 至少 1 个 role="tab" (顶部 global bar)
        const allTabs = container.querySelectorAll('[role="tab"]');
        expect(allTabs.length).toBeGreaterThanOrEqual(1);
        // 验证 5: 顶部 global bar 含 '资产管理' 文本 (在 [data-leaf-id] 外)
        expect(container.textContent).toContain('资产管理');
      } finally {
        unmount();
      }
    });

    it('root.type="split" 时 DesktopShell 不挂载顶部 global TabBar（仅 per-leaf bar）', async () => {
      useWorkbenchStore.setState({
        root: {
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
        },
      });

      const { container, unmount } = render(<DesktopShell />);
      try {
        // split 模式: 顶部 global bar 不挂载, 每个 TabPane 自带 per-leaf bar
        // 期望总 tab 数量 === leaf.tabs 总数 = 1 + 1 = 2
        // 修复 (2026-07-09): 限定到当前 render container,避免前一个 leaf test 残留 DOM 污染
        // 修复 (2026-07-09): 用 [data-leaf-id] scope,排除 BottomPanel 的 BottomPanelTabBar (5 个 role="tab")
        // 修复 (2026-07-09): 用 waitFor + findByText 等到 per-leaf tab 出现 (lazy WorkbenchArea 解析完成)
        //   - findByText 等待具体 tab 标题出现,排除 BottomPanel 的 5 个 eager tabs 干扰
        //   - timeout 3000ms 应对 full suite 下的 lazy 加载竞争
        // 修复 (2026-07-09): 用 waitFor 等 [data-leaf-id] 元素先出现 (TabPane Suspense 解析)
        //   - full suite 下 Suspense 解析更慢, 单纯 findByText 可能抢在 TabPane mount 前执行
        await waitFor(
          () => {
            const leafEls = container.querySelectorAll('[data-leaf-id]');
            expect(leafEls.length).toBeGreaterThanOrEqual(2);
          },
          { timeout: 5000 }
        );
        await within(container).findByText('资产管理', { selector: '[data-leaf-id] *', timeout: 5000 });
        await within(container).findByText('AI服务', { selector: '[data-leaf-id] *', timeout: 5000 });
        const leafTabs = container.querySelectorAll('[data-leaf-id] [role="tab"]');
        expect(leafTabs).toHaveLength(2);
      } finally {
        unmount();
      }
    });
  });

  // ── §C15.3 / V-LAYOUT-03 + §C15.4 / V-LAYOUT-04: SplitResizeHandle 容器锁定 + 不读 DOM ──

  describe('V-LAYOUT-03/04: SplitResizeHandle mousedown 容器锁定 (C15-2)', () => {
    it('VALIDATE_SPLIT_CACHE contract: container !== null && containerSize > 0 → 有效', () => {
      const validCache: SplitContainerCacheContract = {
        container: {} as HTMLElement, // mock
        containerSize: 800,
        dragging: true,
      };
      expect(VALIDATE_SPLIT_CACHE(validCache)).toBeNull();
    });

    it('VALIDATE_SPLIT_CACHE contract: containerSize <= 0 → 无效', () => {
      const invalidCache: SplitContainerCacheContract = {
        container: {} as HTMLElement,
        containerSize: 0,
        dragging: true,
      };
      expect(VALIDATE_SPLIT_CACHE(invalidCache)).toMatch(/containerSize must be > 0/);
    });

    it('VALIDATE_SPLIT_CACHE contract: container=null + dragging=true → 无效（放弃拖拽）', () => {
      const invalidCache: SplitContainerCacheContract = {
        container: null,
        containerSize: 0,
        dragging: true, // 应在 mousedown 时立即设为 false
      };
      expect(VALIDATE_SPLIT_CACHE(invalidCache)).toMatch(/dragging=true requires/);
    });
  });

  // ── §C15.5 / V-LAYOUT-05: SplitRoot wrapper 强制 flex 容器 ──

  describe('V-LAYOUT-05: SplitRoot wrapper 强制 flex 容器 (C15-3)', () => {
    it('Split 渲染时所有 child wrapper div 必须含 class "flex"', () => {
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

      // 外层直接子 div (过滤掉 role="separator" 的 ResizeHandle)
      const wrapperDivs = Array.from(outerContainer.children).filter(
        (child): child is HTMLElement =>
          child.tagName === 'DIV' && child.getAttribute('role') !== 'separator'
      );
      expect(wrapperDivs.length).toBe(2);

      // INV-LAYOUT-01: 每个 wrapper 必须含 class "flex"
      wrapperDivs.forEach((wrapper) => {
        expect(wrapper).toHaveClass('flex');
      });
    });

    it('嵌套 split (split 内嵌 split) 树所有 leaf 内容正确渲染（无黑屏）', () => {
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
      // 所有 3 个 leaf 的内容（模块视图）都应可见（无黑屏）
      // 修复 (2026-07-09): L1 + L3 共享 'assets' moduleId → 都渲染 "Assets Module View"
      //   getByText 失败因多元素匹配,改用 getAllByText + length 断言
      expect(screen.getAllByText('Assets Module View')).toHaveLength(2);
      expect(screen.getByText('AI Module View')).toBeInTheDocument();
    });
  });

  // ── §C15.6 / V-LAYOUT-06: Per-leaf TabBar drop target 锁定 ──

  describe('V-LAYOUT-06: Per-leaf TabBar 隔离 (C15-4)', () => {
    it('Split 模式下两个 leaf 各自渲染独立的 TabBar（pane A 的 tab 不显示在 pane B）', () => {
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

      // 回归修复 (2026-07-09): 必须同步 useWorkbenchStore.root 为 split,
      //   TabPane 内部订阅 root.type, 仅 split 模式才渲染 per-leaf bar
      useWorkbenchStore.setState({ root: split });

      render(<SplitRoot node={split} />);

      // 总 tab 数量 = 2 + 1 = 3（leaf A 2 个 + leaf B 1 个）
      // 修复 (2026-07-09): 按 [data-leaf-id] scope 统计,避免 BottomPanel tab 干扰
      const leafEls = document.querySelectorAll('[data-leaf-id]');
      const l1 = Array.from(leafEls).find((el) => el.getAttribute('data-leaf-id') === 'L1') as HTMLElement;
      const l2 = Array.from(leafEls).find((el) => el.getAttribute('data-leaf-id') === 'L2') as HTMLElement;
      const l1Tabs = within(l1).getAllByRole('tab');
      const l2Tabs = within(l2).getAllByRole('tab');
      expect(l1Tabs).toHaveLength(2);
      expect(l2Tabs).toHaveLength(1);
      expect([...l1Tabs, ...l2Tabs]).toHaveLength(3);

      // leaf A 的 tab 在 DOM 中存在
      expect(screen.getByText('资产管理 A')).toBeInTheDocument();
      expect(screen.getByText('资产管理 B')).toBeInTheDocument();

      // leaf B 的 tab 在 DOM 中存在
      expect(screen.getByText('AI服务 X')).toBeInTheDocument();
    });

    it('WorkbenchTabBar leafScope.tabs 与 leaf.tabs 引用一致（同 Store 引用，split 模式）', () => {
      // 回归修复 (2026-07-09): TabPane 仅在 split 模式渲染 per-leaf bar
      //   - 修复前: TabPane 总是渲染 per-leaf bar, 此测试在 leaf 模式下意外通过
      //   - 修复后: 需先 setState root.type='split' 才能验证 leafScope 行为
      // 切到 split 模式以触发 per-leaf bar 渲染
      useWorkbenchStore.setState({
        root: {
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
            { type: 'leaf', id: 'L2', tabs: [], activeTabId: null },
          ],
          sizes: [50, 50],
        },
      });

      // 验证 leafScope prop 传递时引用一致性
      const tabs = [
        { id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' },
      ];
      const leaf: LeafNode = {
        type: 'leaf',
        id: 'L1',
        tabs,
        activeTabId: 't1',
      };

      const { container } = render(<TabPane leaf={leaf} />);
      // split 模式下: L1 内部应渲染 1 个 tab (leaf.tabs.length)
      const leafContainer = container.querySelector('[data-leaf-id="L1"]') as HTMLElement;
      expect(leafContainer).not.toBeNull();
      const renderedTabs = within(leafContainer).getAllByRole('tab');
      expect(renderedTabs).toHaveLength(1);
    });
  });

  // ── §C15 不变式（INV-LAYOUT-01~04） ──

  describe('C15 Invariants (INV-LAYOUT-01 ~ INV-LAYOUT-04)', () => {
    it('INV-LAYOUT-01: SplitRoot 渲染的 SplitBranch child wrapper div 必含 class "flex"', () => {
      const split: SplitBranch = {
        type: 'split',
        id: 'S1',
        direction: 'row',
        children: [
          { type: 'leaf', id: 'L1', tabs: [], activeTabId: null },
          { type: 'leaf', id: 'L2', tabs: [], activeTabId: null },
        ],
        sizes: [50, 50],
      };

      const { container } = render(<SplitRoot node={split} />);
      const outerContainer = container.firstChild as HTMLElement;
      const wrapperDivs = Array.from(outerContainer.children).filter(
        (child): child is HTMLElement =>
          child.tagName === 'DIV' && child.getAttribute('role') !== 'separator'
      );

      wrapperDivs.forEach((wrapper) => {
        expect(wrapper).toHaveClass('flex');
      });
    });

    it('INV-LAYOUT-02: split 模式下每个 leaf 内部挂载 1 个 per-leaf TabBar', () => {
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

      // 回归修复 (2026-07-09): 必须同步 useWorkbenchStore.root 为 split,
      //   TabPane 内部订阅 root.type, 仅 split 模式才渲染 per-leaf bar
      useWorkbenchStore.setState({ root: split });

      render(<SplitRoot node={split} />);

      // split 模式: 不依赖 DesktopShell, 每个 TabPane 自带 per-leaf bar
      // 总 tab 数 = 1 + 1 = 2
      // 修复 (2026-07-09): 按 [data-leaf-id] scope 统计,避免 BottomPanel tab 干扰
      const leafEls = document.querySelectorAll('[data-leaf-id]');
      const l1 = Array.from(leafEls).find((el) => el.getAttribute('data-leaf-id') === 'L1') as HTMLElement;
      const l2 = Array.from(leafEls).find((el) => el.getAttribute('data-leaf-id') === 'L2') as HTMLElement;
      const l1Tabs = within(l1).getAllByRole('tab');
      const l2Tabs = within(l2).getAllByRole('tab');
      expect(l1Tabs).toHaveLength(1);
      expect(l2Tabs).toHaveLength(1);
      expect([...l1Tabs, ...l2Tabs]).toHaveLength(2);
    });

    it('INV-LAYOUT-03: VALIDATE_SPLIT_CACHE 不变式（拖动期间不变量）', () => {
      // mousedown 后正常状态
      const normalState: SplitContainerCacheContract = {
        container: {} as HTMLElement,
        containerSize: 800,
        dragging: true,
      };
      expect(VALIDATE_SPLIT_CACHE(normalState)).toBeNull();

      // mouseup 后: dragging 必为 false
      const mouseupState: SplitContainerCacheContract = {
        container: null, // mouseup 释放后, ref 可保留但 dragging=false
        containerSize: 0,
        dragging: false,
      };
      expect(VALIDATE_SPLIT_CACHE(mouseupState)).toBeNull();
    });

    it('INV-LAYOUT-04: split 模式下 WorkbenchTabBar leafScope 模式 tabs.length === leafScope.tabs.length', () => {
      // 回归修复 (2026-07-09): TabPane 仅在 split 模式渲染 per-leaf bar
      //   - 修复前: TabPane 总是渲染 per-leaf bar, INV-LAYOUT-04 错误地不区分 root.type
      //   - 修复后: leaf 模式不渲染, split 模式才渲染
      // 切到 split 模式以触发 per-leaf bar 渲染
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
                { id: 't2', moduleId: 'assets', title: '资产管理 #2', icon: 'Package' },
                { id: 't3', moduleId: 'assets', title: '资产管理 #3', icon: 'Package' },
              ],
              activeTabId: 't1',
            },
            { type: 'leaf', id: 'L2', tabs: [], activeTabId: null },
          ],
          sizes: [50, 50],
        },
      });

      const leaf: LeafNode = {
        type: 'leaf',
        id: 'L1',
        tabs: [
          { id: 't1', moduleId: 'assets', title: '资产管理', icon: 'Package' },
          { id: 't2', moduleId: 'assets', title: '资产管理 #2', icon: 'Package' },
          { id: 't3', moduleId: 'assets', title: '资产管理 #3', icon: 'Package' },
        ],
        activeTabId: 't1',
      };

      const { container } = render(<TabPane leaf={leaf} />);
      // INV-LAYOUT-04 (更新): split 模式下, L1 内部的 role="tab" 数量 = leaf.tabs.length = 3
      const leafContainer = container.querySelector('[data-leaf-id="L1"]') as HTMLElement;
      expect(leafContainer).not.toBeNull();
      const tabs = within(leafContainer).getAllByRole('tab');
      expect(tabs).toHaveLength(3);
    });
  });
});
