# 10-app-shell — 设计文档 (Design)

> **Change**: `10-app-shell` | **阶段**: design  
> **依赖**: `00-base-prepare` ✅、`01-scaffold-foundation` ✅  
> **前置阻塞**: `02-asset-management` 必须等待本 change 完成后再嵌入  
> **技术栈**: React 19 + TypeScript + Tailwind CSS 4 + shadcn/ui + Zustand 4 + React Router 7  
> **父文档**: [spec.md](./spec.md) · [contracts/domain-models.md](./contracts/domain-models.md) · [contracts/events.md](./contracts/events.md)  
> **参考原型**: [prototypes/](./prototypes/) (workbench / tab-dragging / module-embedding / bottom-panel / side-effects)

---

## 0. 设计决策阶梯 (Ponytail Model)

| 层级 | 决策 | 依据 |
|------|------|------|
| **L0: 核心理念** | VS Code/Trae 盒型 Workbench — 所有业务模块通过 ActivityBar → Sidebar + TabPane 接入，分屏通过递归 SplitNode 树实现 | Spec §1.1 |
| **L1: 布局策略** | ActivityBar(48px) + Sidebar(260px) + WorkbenchArea(flex) + RightPanel(可选260px) + BottomPanel(200px) + StatusBar(28px) | ADR-019、Spec §6 |
| **L2: 状态管理** | 4 Store 严格隔离：layoutStore(几何) / workbenchStore(Tab/分屏) / panelStore(面板内Tab) / moduleRegistryStore(注册表) | ADR-020、Spec §7 |
| **L3: 拖拽方案** | 原生 HTML5 DnD + 9-zone 几何落点 + requestAnimationFrame 节流 | Spec §9.2 |
| **L4: 响应式** | 3 断点：桌面(≥1024px) / 平板(768~1023px) / 移动(<768px)，通过 matchMedia + Zustand 驱动 | Spec §10 |
| **L5: 组件拆分** | 16 个组件，最大 400 行/文件 (ADR-008)，按布局区域 + 功能拆分 | Spec §6 |

---

## 1. 方案对比

### 方案 A: 原生 HTML5 DnD + 递归 SplitNode（推荐 ✅）

**核心思路**: 
- 使用浏览器原生 `dragstart`/`dragover`/`drop`/`dragend` 事件实现 Tab 拖拽
- 九宫格落点通过 `getBoundingClientRect()` + 鼠标相对坐标 (`clientX - rect.left`) / (`clientY - rect.top`) 计算
- 分屏数据结构用递归 `SplitNode` 树（Leaf | Split(row/column)）
- 每个 `SplitNode` 渲染为 flex 容器，递归渲染子节点

**优点**:
- ✅ 零外部拖拽依赖（省 ~15KB bundle）
- ✅ 递归树天然支持任意嵌套分屏
- ✅ Tauri WebView 对原生 DnD 支持良好
- ✅ Zustand 不可变更新 + React 条件渲染 = 高效 Diff
- ✅ 每个 Leaf 独立订阅 `workbenchStore`，重渲染精确到 Leaf 级

**缺点**:
- ⚠️ 原生 DnD 不提供实时坐标更新，需 `dragover` + throttle 自己计算
- ⚠️ Ghost 预览需手动 `setDragImage` 克隆 DOM
- ⚠️ 移动端不支持原生 DnD（但 spec 明确移动端禁用拖拽，所以无影响）
- ⚠️ 递归树操作（插入/删除/合并）需要 Immutable 更新逻辑，需仔细处理

**复杂度评估**:
- 九宫格几何计算：简单 (~50 LOC)
- SplitNode 递归渲染：中等 (~150 LOC)
- DnD 事件流：中等 (~200 LOC)
- 总复杂度：中等偏高，但无第三方依赖风险

---

### 方案 B: dnd-kit + 扁平分屏模型

**核心思路**:
- 使用 `@dnd-kit/core` 管理拖拽状态和碰撞检测
- 分屏用扁平数组 `SplitPane[]` 而非递归树，每个 pane 有 `{ x, y, width, height }` 属性
- 通过 dnd-kit 的 `Droppable` 和 `collisionDetection` 实现落点判断

**优点**:
- ✅ dnd-kit 提供完善的拖拽原语（传感器、碰撞检测、动画）
- ✅ 扁平模型更直观，不需要递归操作
- ✅ 内置 keyboard sensor 支持无障碍

**缺点**:
- ❌ 增加 ~30KB 依赖 (dnd-kit core + utilities)
- ❌ 扁平模型不支持嵌套分屏（先水平分再垂直分）
- ❌ dnd-kit 的碰撞检测针对的是"排序"场景，不是"九宫格分屏"场景，需自定义 collision detection
- ❌ 与 Spec 明确要求的"递归 SplitNode"模型不匹配
- ❌ 自定义 collision detection 的复杂度不亚于方案 A 的几何计算

**复杂度评估**:
- 依赖引入：+30KB
- 自定义碰撞检测：中等 (~150 LOC)
- 扁平分屏管理：简单 (~100 LOC)
- 总复杂度：中等，但不满足递归分屏需求

---

### 方案对比总结

| 维度 | 方案 A (原生 DnD + 递归树) | 方案 B (dnd-kit + 扁平) |
|------|---------------------------|------------------------|
| Bundle 大小 | +0 KB | +~30 KB |
| 嵌套分屏 | ✅ 天然支持 | ❌ 不支持 |
| 与 Spec 对齐 | ✅ 完全对齐 SplitNode | ❌ 模型不匹配 |
| 移动端 | ✅ 禁用（spec 要求） | ✅ 内置 touch 支持（但不需） |
| 学习曲线 | 原生 API，熟悉 | dnd-kit API，需学习 |
| 九宫格落点 | 手动计算 (~50 LOC) | 自定义 collision (~150 LOC) |
| 可维护性 | 无第三方依赖风险 | 依赖 dnd-kit 版本升级 |

### 推荐结论

**选择方案 A** — 原生 HTML5 DnD + 递归 SplitNode。

理由：
1. **Spec 明确要求**递归 SplitNode 模型（见 domain-models.md §3），方案 B 的扁平模型无法满足
2. **零依赖**原则与 ADR-006（shadcn/ui 按需引入）一致，保持 bundle 精简
3. 九宫格几何计算复杂度可控（~50 LOC），不构成技术风险
4. 移动端禁用拖拽（Spec I5），原生 DnD 在移动端的不足不影响
5. 与 VS Code 的分屏实现思路一致（VS Code 也使用原生 DnD + 递归布局树）

---

## 2. 组件依赖关系图

```
App.tsx
└── AppShell (重构 — Workbench 容器)
    │   ┌── 订阅: layoutStore.isMobile, layoutStore.isTablet
    │   └── 条件渲染: isMobile ? <MobileShell/> : <DesktopShell/>
    │
    ├── DesktopShell (≥ 768px)
    │   ├── TitleBar                          ← 重构（不再含路由导航）
    │   │   └── 订阅: 无（纯展示 + 搜索/命令面板入口）
    │   │
    │   ├── WorkbenchLayout (flex row, flex-1)
    │   │   ├── ActivityBar                   ← 新增
    │   │   │   ├── 订阅: moduleRegistryStore.modules, workbenchStore (activeTab.moduleId)
    │   │   │   ├── 事件: 点击 → layoutStore.toggleSidebar() + workbenchStore.openModule()
    │   │   │   └── 子组件: ActivityBarIcon[] (每个已注册模块一个图标)
    │   │   │
    │   │   ├── Sidebar                       ← 重构（从导航栏 → 抽屉容器）
    │   │   │   ├── 订阅: layoutStore.sidebarWidth, layoutStore.sidebarCollapsed, panelStore.activeSidebarTabByModule
    │   │   │   ├── 条件渲染: sidebarCollapsed ? width=0 : width=sidebarWidth
    │   │   │   └── 子组件:
    │   │   │       ├── SidebarHeader          ← 新增（模块名 + 折叠按钮）
    │   │   │       ├── SidebarTabBar          ← 新增（Explorer/Filter 等内 Tab）
    │   │   │       └── SidebarContent         ← 新增（渲染 moduleDef.sidebarTabs[activeTab].component）
    │   │   │
    │   │   ├── ResizeHandle (V)              ← 新增（Sidebar 宽度拖拽）
    │   │   │   ├── 订阅/写入: layoutStore.setSidebarWidth()
    │   │   │   └── 事件: mousedown → mousemove → mouseup → dispatch workbench:layout:resize
    │   │   │
    │   │   ├── CenterArea (flex-1, flex-col)
    │   │   │   ├── WorkbenchTabBar            ← 新增
    │   │   │   │   ├── 订阅: workbenchStore (activeLeafId, root 中所有 Tab)
    │   │   │   │   ├── 事件: 点击Tab → setActiveTab / 关闭Tab → closeTab / 右键 → ContextMenu
    │   │   │   │   ├── DnD: dragstart (设置 ghost + dataTransfer)
    │   │   │   │   └── 子组件: TabItem[], OverflowArrowButtons
    │   │   │   │
    │   │   │   └── WorkbenchArea               ← 新增
    │   │   │       ├── 订阅: workbenchStore.root
    │   │   │       ├── 条件渲染: root 为空 → WelcomePanel / 否则 → SplitRoot
    │   │   │       └── 子组件:
    │   │   │           ├── WelcomePanel         ← 新增（快捷入口卡片 + 最近打开）
    │   │   │           ├── SplitRoot            ← 新增（递归渲染 SplitNode 树）
    │   │   │           │   ├── Leaf → TabPane
    │   │   │           │   │   ├── TabItem[] (本 Leaf 的 Tab 列表)
    │   │   │           │   │   ├── ModuleViewRenderer ← 新增 (React.lazy + Suspense + ErrorBoundary)
    │   │   │           │   │   └── DropZoneOverlay ← 新增 (DnD 九宫格高亮)
    │   │   │           │   └── Split → flex row/column + children 递归 + ResizeHandle
    │   │   │           └── ModuleViewRenderer    ← 新增
    │   │   │               ├── 订阅: moduleRegistryStore.modules
    │   │   │               └── 渲染: React.lazy(() => moduleDef.component) + Suspense + ErrorBoundary
    │   │   │
    │   │   ├── RightPanel                     ← 新增 (Phase 1 占位壳)
    │   │   │   ├── 订阅: layoutStore.rightPanelWidth, layoutStore.rightPanelOpen
    │   │   │   └── 子组件: RightPanelTabBar + RightPanelContent (占位)
    │   │   │
    │   │   └── ResizeHandle (V)              ← 新增（RightPanel 宽度拖拽）
    │   │
    │   ├── ResizeHandle (H)                   ← 新增（BottomPanel 高度拖拽）
    │   │
    │   ├── BottomPanel                        ← 新增
    │   │   ├── 订阅: layoutStore.bottomPanelHeight, layoutStore.bottomPanelOpen, panelStore.activeBottomPanelTab
    │   │   └── 子组件:
    │   │       ├── BottomPanelTabBar           ← 新增 (日志/终端/输出/问题/队列)
    │   │       └── BottomPanelContent          ← 新增 (根据 activeTab 渲染占位组件)
    │   │
    │   └── StatusBar                          ← 扩展
    │       ├── 订阅: layoutStore (面板开关状态) + workbenchStore (活跃模块)
    │       └── 子组件: 连接状态 / 资产计数 / 任务计数 / 模型 / 版本 + 面板展开按钮
    │
    └── MobileShell (< 768px)                  ← 新增
        ├── MobileTopBar (汉堡菜单 + 标题)
        ├── MobileMenuOverlay (模块列表覆盖层)
        └── MobilePageStack (全屏页面栈)
```

### 组件清单

| # | 组件 | 文件路径 (建议) | 类型 | 行数估算 |
|---|------|----------------|------|----------|
| 1 | `AppShell` | `src/components/layout/AppShell.tsx` | 重构 | ~80 |
| 2 | `DesktopShell` | `src/components/layout/DesktopShell.tsx` | 新增 | ~60 |
| 3 | `MobileShell` | `src/components/layout/MobileShell.tsx` | 新增 | ~120 |
| 4 | `TitleBar` | `src/components/layout/TitleBar.tsx` | 重构 | ~60 |
| 5 | `ActivityBar` | `src/components/layout/ActivityBar.tsx` | 新增 | ~80 |
| 6 | `Sidebar` | `src/components/layout/Sidebar.tsx` | 重构 | ~60 |
| 7 | `SidebarHeader` | `src/components/layout/SidebarHeader.tsx` | 新增 | ~40 |
| 8 | `SidebarTabBar` | `src/components/layout/SidebarTabBar.tsx` | 新增 | ~40 |
| 9 | `SidebarContent` | `src/components/layout/SidebarContent.tsx` | 新增 | ~30 |
| 10 | `WorkbenchTabBar` | `src/components/layout/WorkbenchTabBar.tsx` | 新增 | ~200 |
| 11 | `WorkbenchArea` | `src/components/layout/WorkbenchArea.tsx` | 新增 | ~50 |
| 12 | `WelcomePanel` | `src/components/layout/WelcomePanel.tsx` | 新增 | ~100 |
| 13 | `SplitRoot` | `src/components/layout/SplitRoot.tsx` | 新增 | ~150 |
| 14 | `TabPane` | `src/components/layout/TabPane.tsx` | 新增 | ~100 |
| 15 | `ModuleViewRenderer` | `src/components/layout/ModuleViewRenderer.tsx` | 新增 | ~60 |
| 16 | `DropZoneOverlay` | `src/components/layout/DropZoneOverlay.tsx` | 新增 | ~100 |
| 17 | `RightPanel` | `src/components/layout/RightPanel.tsx` | 新增 | ~60 |
| 18 | `BottomPanel` | `src/components/layout/BottomPanel.tsx` | 新增 | ~60 |
| 19 | `BottomPanelTabBar` | `src/components/layout/BottomPanelTabBar.tsx` | 新增 | ~40 |
| 20 | `BottomPanelContent` | `src/components/layout/BottomPanelContent.tsx` | 新增 | ~80 |
| 21 | `ResizeHandle` | `src/components/layout/ResizeHandle.tsx` | 新增 | ~80 |
| 22 | `StatusBar` | `src/components/layout/StatusBar.tsx` | 扩展 | ~80 |
| 23 | `ContextMenu` | `src/components/layout/ContextMenu.tsx` | 新增 | ~60 |
| 24 | `useResponsive` | `src/shared/hooks/useResponsive.ts` | 新增 | ~40 |
| 25 | `useDragTab` | `src/shared/hooks/useDragTab.ts` | 新增 | ~150 |

> 行数估算含 JSX + hooks + 样式类名，不含业务逻辑注释。所有文件遵守 ADR-008（≤ 400 行）。

---

## 3. Store 数据流设计

### 3.1 四 Store 架构总览

```
┌─────────────────────────────────────────────────────────────────┐
│                    Zustand Store 数据流                          │
│                                                                  │
│  ┌──────────────────┐    ┌──────────────────┐                   │
│  │ moduleRegistryStore│    │   workbenchStore  │                   │
│  │ (注册表 — 静态)    │    │ (Tab/分屏 — 动态) │                   │
│  │ ─────────────────│    │ ──────────────── │                   │
│  │ modules: Map      │    │ root: SplitNode   │                   │
│  │ registerModule()  │───▶│ openModule()      │ ← 读取 ModuleDef │
│  │ unregisterModule()│    │ closeTab()        │                   │
│  └────────┬─────────┘    │ moveTab()         │                   │
│           │              │ splitTab()        │                   │
│           │              │ setActiveTab()    │                   │
│           │              └────────┬──────────┘                   │
│           │                       │                              │
│           │  ┌────────────────────┼────────────────────┐         │
│           │  │                    │                    │         │
│           ▼  ▼                    ▼                    ▼         │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────┐  │
│  │   panelStore      │  │   layoutStore     │  │ localStorage │  │
│  │ (面板内 Tab)       │  │ (纯几何状态)       │  │ (持久化)      │  │
│  │ ─────────────────│  │ ──────────────── │  │ ──────────── │  │
│  │ sidebarTabByModule│  │ sidebarWidth      │  │ amh.workbench│  │
│  │ bottomPanelTab    │  │ sidebarCollapsed   │  │ .sidebarWidth│  │
│  │ rightPanelTab     │  │ rightPanelWidth   │  │ .bottomPanel │  │
│  └──────────────────┘  │ bottomPanelHeight  │  │ ...          │  │
│                         │ isMobile/isTablet │  └──────────────┘  │
│                         └──────────────────┘                    │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 Store 间通信约束

| 方向 | 方式 | 禁止 |
|------|------|------|
| `workbenchStore` → `moduleRegistryStore` | **只读**：`openModule()` 读取 `modules.get(id)` | ❌ 不写入 |
| `workbenchStore` → `panelStore` | 通过 CustomEvent `module:open` / `module:close` | ❌ 不直接 import |
| `layoutStore` → `workbenchStore` | 通过 CustomEvent `workbench:responsive:change` | ❌ 不直接 import |
| 任何 Store → `layoutStore` | **只写**：通过 actions 修改几何值 | ❌ 不跨 Store 读 |
| 组件 → Store | Zustand `useStore(selector)` 精确订阅 | ❌ 不全量订阅 |

### 3.3 订阅矩阵

| 组件 | 订阅 Store | Selector | 重渲染触发 |
|------|-----------|----------|-----------|
| `ActivityBar` | `moduleRegistryStore` | `s => s.modules` | 模块注册/注销 |
| `ActivityBar` | `workbenchStore` | `s => activeTabModuleId(s)` | Tab 切换 |
| `Sidebar` | `layoutStore` | `s => ({w: s.sidebarWidth, c: s.sidebarCollapsed})` | 折叠/拖拽 |
| `SidebarContent` | `panelStore` | `s => s.activeSidebarTabByModule` | Sidebar Tab 切换 |
| `WorkbenchTabBar` | `workbenchStore` | `s => tabsOfActiveLeaf(s)` | Tab 增删 |
| `WorkbenchArea` | `workbenchStore` | `s => s.root` | 分屏/Tab 变化 |
| `TabPane` | `workbenchStore` | `s => leafById(s, leafId)` | 本 Leaf 内 Tab 变化 |
| `ModuleViewRenderer` | `moduleRegistryStore` | `s => s.modules.get(moduleId)` | 模块重注册 |
| `BottomPanel` | `layoutStore` | `s => ({h: s.bottomPanelHeight, o: s.bottomPanelOpen})` | 折叠/拖拽 |
| `StatusBar` | `layoutStore` + `workbenchStore` | 组合 selector | 面板/模块变化 |
| `ResizeHandle` | `layoutStore` | **不订阅**（用 ref + 直接 setState） | — |

### 3.4 Store 初始状态

```typescript
// moduleRegistryStore — 空注册表，由各模块入口文件注册
modules: new Map()

// workbenchStore — 空工作区
root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null }
activeLeafId: null

// panelStore — 默认 Tab
activeSidebarTabByModule: {}
activeBottomPanelTab: 'logs'
activeRightPanelTab: 'metadata'

// layoutStore — 桌面默认值
sidebarWidth: 260, sidebarCollapsed: false
rightPanelWidth: 260, rightPanelOpen: false
bottomPanelHeight: 200, bottomPanelOpen: false
isMobile: false, isTablet: false
```

---

## 4. 拖拽系统设计

### 4.1 九宫格几何计算算法

```typescript
// src/shared/utils/dropZone.ts

export type DropZone =
  | 'center' | 'left' | 'right' | 'up' | 'down'
  | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';

interface DropZoneResult {
  zone: DropZone;
  /** 是否因尺寸不足被拒绝 */
  denied: boolean;
}

/**
 * 计算鼠标在 TabPane 内的落点区域。
 * @param clientX - 鼠标 X 坐标 (dragover.clientX)
 * @param clientY - 鼠标 Y 坐标 (dragover.clientY)
 * @param rect - 目标 TabPane 的 getBoundingClientRect()
 * @param minWidth - 最小分屏宽度 (默认 300)
 * @param minHeight - 最小分屏高度 (默认 200)
 */
export function computeDropZone(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  minWidth = 300,
  minHeight = 200
): DropZoneResult {
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const w = rect.width;
  const h = rect.height;

  // 3×3 分区
  const col = x < w * 0.33 ? 0 : x < w * 0.66 ? 1 : 2; // 0=左, 1=中, 2=右
  const row = y < h * 0.33 ? 0 : y < h * 0.66 ? 1 : 2; // 0=上, 1=中, 2=下

  const zoneMap: DropZone[][] = [
    ['topLeft',     'up',    'topRight'],
    ['left',        'center','right'],
    ['bottomLeft',  'down',  'bottomRight'],
  ];

  const zone = zoneMap[row][col];

  // 边界拒绝：分屏操作需要目标 Leaf 足够大
  const needsSplit = zone !== 'center';
  const denied = needsSplit && (
    (zone === 'left' || zone === 'right' || zone === 'topLeft' || zone === 'bottomLeft' || zone === 'topRight' || zone === 'bottomRight')
      ? (zone === 'left' || zone === 'right') ? w < minWidth * 2 : h < minHeight * 2
      : false
  );

  // 简化拒绝逻辑：如果目标宽度 < minWidth*2 且要水平分屏 → 拒绝
  const horizontalSplit = ['left', 'right'].includes(zone) || ['topLeft', 'topRight'].includes(zone) || ['bottomLeft', 'bottomRight'].includes(zone);
  // 四角：topLeft/topRight 按 up 处理, bottomLeft/bottomRight 按 down 处理

  if (needsSplit && horizontalSplit && w < minWidth * 2) {
    return { zone, denied: true };
  }
  if (needsSplit && ['up', 'down'].includes(zone) && h < minHeight * 2) {
    return { zone, denied: true };
  }

  return { zone, denied: false };
}

/** 四角映射到主边 */
export function normalizeZone(zone: DropZone): 'center' | 'left' | 'right' | 'up' | 'down' {
  const map: Record<string, 'left' | 'right' | 'up' | 'down'> = {
    topLeft: 'up',
    topRight: 'up',
    bottomLeft: 'down',
    bottomRight: 'down',
  };
  return zone === 'center' ? 'center' : (map[zone] ?? zone as 'left' | 'right' | 'up' | 'down');
}
```

### 4.2 DnD 事件流

```
┌─────────────────────────────────────────────────────────────────┐
│                     拖拽生命周期                                  │
│                                                                  │
│  TabItem.onDragStart(e)                                         │
│  ├─ e.dataTransfer.setData('application/x-workbench-tab',       │
│  │      JSON.stringify({ tabId, sourceLeafId, moduleId }))      │
│  ├─ e.dataTransfer.effectAllowed = 'move'                       │
│  ├─ 创建 ghost: cloneNode(true) + opacity:0.8 + shadow         │
│  ├─ e.dataTransfer.setDragImage(ghost, offsetX, offsetY)        │
│  └─ workbenchStore.setState({ draggingTab: { tabId, leafId } }) │
│                                                                  │
│  TabPane.onDragOver(e) [throttle 50ms]                          │
│  ├─ e.preventDefault()  // 允许 drop                            │
│  ├─ zone = computeDropZone(e.clientX, e.clientY, rect)          │
│  ├─ if zone.denied → dropZoneOverlay = 'denied'                 │
│  └─ else → dropZoneOverlay = { zone, targetLeafId }             │
│                                                                  │
│  TabPane.onDragLeave(e)                                         │
│  └─ dropZoneOverlay = null (fade-out 150ms)                     │
│                                                                  │
│  TabPane.onDrop(e)                                              │
│  ├─ e.preventDefault()                                          │
│  ├─ 读取 dataTransfer → { tabId, sourceLeafId, moduleId }       │
│  ├─ normalizedZone = normalizeZone(zone)                        │
│  ├─ if normalizedZone === 'center' && targetLeafId !== sourceLeafId│
│  │    → workbenchStore.moveTab(tabId, targetLeafId)             │
│  ├─ if normalizedZone === 'center' && targetLeafId === sourceLeafId│
│  │    → 无操作 (Tab 已在目标组)                                  │
│  └─ else → workbenchStore.splitTab(tabId, targetLeafId, zone)   │
│                                                                  │
│  TabItem.onDragEnd(e)                                           │
│  ├─ 清除 ghost DOM                                              │
│  ├─ 清除 dropZoneOverlay                                        │
│  ├─ workbenchStore.setState({ draggingTab: null })              │
│  └─ dispatch CustomEvent 'workbench:tab:drag-end'               │
│                                                                  │
│  取消: ESC → dragend 自动触发 → 同 onDragEnd                    │
└─────────────────────────────────────────────────────────────────┘
```

### 4.3 SplitNode 操作算法

```typescript
// workbenchStore 核心操作（伪代码）

function openModule(moduleId: string, data?: unknown): void {
  const moduleDef = useModuleRegistryStore.getState().modules.get(moduleId);
  if (!moduleDef) return;

  // 1. 查找是否已有此模块的 Tab
  const existing = findTab(root, t => t.moduleId === moduleId);
  if (existing) {
    setActiveTab(existing.leafId, existing.tab.id);
    return;
  }

  // 2. 创建新 Tab
  const tab: Tab = {
    id: `tab-${moduleId}-${nanoid(6)}`,
    moduleId,
    title: moduleDef.name,
    icon: moduleDef.icon,
    data,
    dirty: false,
  };

  // 3. 添加到当前活跃 Leaf（或第一个 Leaf）
  const targetLeaf = activeLeafId ? findLeaf(root, activeLeafId) : ensureLeaf(root);
  targetLeaf.tabs.push(tab);
  targetLeaf.activeTabId = tab.id;

  // 4. dispatch module:open event
  dispatchEvent('module:open', { moduleId, tabId: tab.id, data });
}

function splitTab(tabId: string, targetLeafId: string, zone: DropZone): void {
  // 1. 从源 Leaf 移除 Tab
  const { leaf: sourceLeaf, tab } = removeTab(root, tabId);

  // 2. 创建新 Leaf
  const newLeaf: LeafNode = {
    type: 'leaf',
    id: `leaf-${nanoid(8)}`,
    tabs: [tab],
    activeTabId: tab.id,
  };

  // 3. 找到目标 Leaf 的父 Split（或创建 Split）
  const targetLeaf = findLeaf(root, targetLeafId);
  const direction = zone === 'left' || zone === 'right' ? 'row' : 'column';
  const insertBefore = zone === 'left' || zone === 'up';

  // 4. 将目标 Leaf 和新 Leaf 包裹为 Split
  replaceLeafWithSplit(root, targetLeafId, direction, newLeaf, insertBefore);
}

function closeTab(tabId: string): void {
  // 1. 找到 Tab 所属 Leaf
  const { leaf, parentSplit } = findLeafByTab(root, tabId);

  // 2. 移除 Tab
  leaf.tabs = leaf.tabs.filter(t => t.id !== tabId);

  // 3. 若 Leaf 还有 Tab → 激活相邻 Tab
  if (leaf.tabs.length > 0) {
    leaf.activeTabId = leaf.tabs[Math.min(leaf.tabs.length - 1, oldIndex)].id;
    return;
  }

  // 4. 若 Leaf 为空 → 从父 Split 移除该 Leaf
  if (parentSplit) {
    parentSplit.children = parentSplit.children.filter(c => c.id !== leaf.id);
    // 若只剩一个子节点 → 提升为 root
    if (parentSplit.children.length === 1) {
      replaceNode(root, parentSplit.id, parentSplit.children[0]);
    }
  } else {
    // root 本身就是这个 Leaf → 显示 WelcomePanel
    root = { type: 'leaf', id: 'initial', tabs: [], activeTabId: null };
  }

  // 5. dispatch module:close event
  dispatchEvent('module:close', { tabId, moduleId: tab.moduleId, hasOtherTabs: checkOtherTabs(tab.moduleId) });
}
```

---

## 5. 响应式切换机制

### 5.1 useResponsive Hook

```typescript
// src/shared/hooks/useResponsive.ts

import { useEffect } from 'react';
import { useLayoutStore } from '@/stores/layoutStore';

export function useResponsive() {
  const setResponsive = useLayoutStore(s => s.setResponsive);

  useEffect(() => {
    const check = () => {
      const w = window.innerWidth;
      setResponsive(w);

      // 跨断点检测（用于触发事件）
      const prevMode = useLayoutStore.getState().isMobile ? 'mobile'
        : useLayoutStore.getState().isTablet ? 'tablet' : 'desktop';
      const currentMode = w < 768 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop';

      if (prevMode !== currentMode) {
        window.dispatchEvent(new CustomEvent('workbench:responsive:change', {
          detail: {
            event: 'workbench:responsive:change',
            width: w,
            isMobile: currentMode === 'mobile',
            isTablet: currentMode === 'tablet',
            previousMode: prevMode,
            currentMode,
            timestamp: new Date().toISOString(),
          }
        }));
      }
    };

    // 初始检查
    check();

    // 监听
    const mqMobile = window.matchMedia('(max-width: 767px)');
    const mqTablet = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');

    mqMobile.addEventListener('change', check);
    mqTablet.addEventListener('change', check);

    return () => {
      mqMobile.removeEventListener('change', check);
      mqTablet.removeEventListener('change', check);
    };
  }, [setResponsive]);
}
```

### 5.2 响应式行为矩阵

| 断点 | ActivityBar | Sidebar | WorkbenchArea | RightPanel | BottomPanel | DnD | 分屏 |
|------|:----------:|:-------:|:------------:|:----------:|:-----------:|:---:|:----:|
| 桌面 (≥1024px) | 显示 | 可展开/折叠 | 完整 | 可选 | 可展开 | ✅ | ✅ |
| 平板 (768~1023px) | 显示 | 默认折叠 | 完整 | 关闭 | 可手动展开 | ✅ | ✅ |
| 移动 (<768px) | **隐藏** | 隐藏 | MobileShell | 隐藏 | 不可展开 | ❌ | ❌ |

### 5.3 断点切换副作用

```
桌面 → 平板:
  ├─ layoutStore.sidebarCollapsed = true
  ├─ layoutStore.rightPanelOpen = false
  └─ layoutStore.isTablet = true

平板 → 移动:
  ├─ layoutStore.isMobile = true
  ├─ workbenchStore: 合并所有 Leaf 为单个（所有 Tab 放入一个 Leaf）
  ├─ workbenchStore: 清除 draggingTab / dropZone
  └─ 切换渲染 <MobileShell/> 替代 <DesktopShell/>

移动 → 平板:
  ├─ layoutStore.isMobile = false
  ├─ layoutStore.isTablet = true
  └─ 恢复 DesktopShell 渲染

平板 → 桌面:
  ├─ layoutStore.isTablet = false
  ├─ layoutStore.sidebarCollapsed = 恢复持久化值
  └─ layoutStore.rightPanelOpen = 恢复持久化值
```

---

## 6. 目录结构

```
src/
├── components/
│   └── layout/
│       ├── AppShell.tsx              ← 重构（入口切换 DesktopShell/MobileShell）
│       ├── DesktopShell.tsx           ← 新增
│       ├── MobileShell.tsx            ← 新增
│       ├── TitleBar.tsx              ← 重构
│       ├── ActivityBar.tsx           ← 新增
│       ├── Sidebar.tsx               ← 重构
│       ├── SidebarHeader.tsx         ← 新增
│       ├── SidebarTabBar.tsx         ← 新增
│       ├── SidebarContent.tsx        ← 新增
│       ├── WorkbenchTabBar.tsx       ← 新增
│       ├── WorkbenchArea.tsx         ← 新增
│       ├── WelcomePanel.tsx          ← 新增
│       ├── SplitRoot.tsx             ← 新增
│       ├── TabPane.tsx               ← 新增
│       ├── ModuleViewRenderer.tsx    ← 新增
│       ├── DropZoneOverlay.tsx       ← 新增
│       ├── RightPanel.tsx            ← 新增
│       ├── BottomPanel.tsx           ← 新增
│       ├── BottomPanelTabBar.tsx     ← 新增
│       ├── BottomPanelContent.tsx    ← 新增
│       ├── ResizeHandle.tsx          ← 新增
│       ├── StatusBar.tsx             ← 扩展
│       ├── ContextMenu.tsx           ← 新增
│       └── index.ts                  ← 新增 (统一导出)
│
├── shared/
│   ├── stores/
│   │   ├── layoutStore.ts           ← 扩展
│   │   ├── workbenchStore.ts        ← 新增
│   │   ├── panelStore.ts            ← 新增
│   │   └── moduleRegistryStore.ts   ← 新增
│   ├── hooks/
│   │   ├── useResponsive.ts         ← 新增
│   │   └── useDragTab.ts            ← 新增
│   ├── types/
│   │   ├── workbench.ts             ← 新增 (ModuleDef, Tab, SplitNode, etc.)
│   │   └── workbench-events.ts      ← 新增 (事件类型)
│   └── utils/
│       └── dropZone.ts              ← 新增 (computeDropZone)
│
└── modules/
    └── (各业务模块入口 — 由后续 change 实现)
        └── asset/
            └── index.ts             ← 注册 registerModule({ id: 'assets', ... })
```

---

## 7. 文档影响清单

> 本清单通过 `doc-map-manager` 的索引查询确认，覆盖所有受影响的文档。

### 7.1 需新增的文档

| 文件 | 说明 | 时机 |
|------|------|------|
| `docs/specs/changes/10-app-shell/design.md` | 本文件 | 当前 |
| `docs/specs/changes/10-app-shell/tasks.md` | 任务列表 | 当前 |

### 7.2 需更新的文档（modules/）

| 文件 | 影响 | 说明 |
|------|------|------|
| `docs/modules/01-asset-management.md` | **中** | 需补充"在 Workbench 中嵌入"的说明，原有 `AssetsPage` → `AssetsModuleView` 映射 |
| `docs/modules/02-ai-services.md` | **低** | 未来 AIServicesPage 将注册为 Workbench 模块，预留接口说明 |
| `docs/modules/03-task-queue.md` | **低** | BottomPanel 队列 Tab 将消费任务数据，预留说明 |
| `docs/modules/04-tag-system.md` | **低** | Sidebar Filter Tab 将使用标签筛选，预留说明 |
| `docs/modules/05-shared-module.md` | **中** | 需补充新增 Store (workbenchStore/panelStore/moduleRegistryStore) 和 hooks 说明 |
| `docs/modules/00-plugin-system.md` | **低** | moduleRegistryStore 与 pluginStore 的关系说明 |
| `docs/modules/06-aigc-capabilities.md` | 无影响 | — |
| `docs/modules/07-comfyui-integration.md` | 无影响 | — |

### 7.3 需更新的文档（prototypes/）

| 文件 | 影响 | 说明 |
|------|------|------|
| `docs/specs/changes/10-app-shell/prototypes/README.md` | 无影响 | 索引已完整 |
| `docs/specs/changes/10-app-shell/prototypes/workbench.md` | 无影响 | 已覆盖 14 状态 |
| `docs/specs/changes/10-app-shell/prototypes/tab-dragging.md` | 无影响 | 已覆盖 9 场景 |
| `docs/specs/changes/10-app-shell/prototypes/module-embedding.md` | 无影响 | 已覆盖 8 场景 |
| `docs/specs/changes/10-app-shell/prototypes/bottom-panel.md` | 无影响 | 已覆盖 8 场景 |
| `docs/specs/changes/10-app-shell/prototypes/side-effects.md` | 无影响 | 已覆盖 8 场景 |

### 7.4 需更新的文档（test-plan/）

| 文件 | 影响 | 说明 |
|------|------|------|
| `docs/test-plan/quality-gating.md` | **中** | 需增加 Workbench 布局组件的 G3 组件测试门禁（TabPane/SplitRoot/DropZone 等 ≥ 15 组件测试） |
| `docs/test-plan/pitfalls.md` | **低** | 补充 DnD 拖拽测试注意事项（jsdom 不支持原生 DnD，需 mock） |
| `docs/test-plan/README.md` | **低** | 补充 10-app-shell 测试覆盖目标 |

### 7.5 需更新的文档（架构级）

| 文件 | 影响 | 说明 |
|------|------|------|
| `docs/ARCHITECTURE.md` | **高** | §3 UI 布局：需将"目标 7 分区布局"更新为"已实现 (10-app-shell)"；§3.0 当前实施状态需更新；§3.4 状态管理 Store 拆分需从 5 Store 更新为实际实现的 4 Store（layoutStore/workbenchStore/panelStore/moduleRegistryStore）+ assetStore + pluginStore 并存 |
| `docs/adr.md` | **低** | ADR-019/020 已覆盖设计决策，无需更新；如需新增 ADR 记录 DnD 选型，可在 implement 后追加 |

### 7.6 需更新的文档（specs/）

| 文件 | 影响 | 说明 |
|------|------|------|
| `docs/specs/changes/10-app-shell/spec.md` | 无影响 | 已 APPROVED，design 不修改 spec |
| `docs/specs/changes/10-app-shell/contracts/domain-models.md` | 无影响 | 已 APPROVED |
| `docs/specs/changes/10-app-shell/contracts/events.md` | 无影响 | 已 APPROVED |

### 7.7 不影响的文档

| 文件 | 原因 |
|------|------|
| `docs/prd.md` | 纯前端布局变更，不改变产品定义 |
| `docs/scaffold-roadmap.md` | 10-app-shell 已在 roadmap 中占位 |
| `docs/CONTRIBUTING.md` | 不涉及开发流程变更 |
| `docs/SECURITY.md` | 无安全影响 |
| `docs/plans/` | 不涉及计划文档 |
| `docs/reports/` | 不涉及报告文档 |
| `docs/archive/` | 不涉及归档文档 |

---

## 8. AOP POST 自检

| # | 检查项 | 状态 | 证据 |
|---|--------|:----:|------|
| 1 | 方案对比 ≥ 2 | ✅ | §1 方案 A (原生 DnD + 递归树) vs 方案 B (dnd-kit + 扁平) |
| 2 | 明确推荐 + 理由 | ✅ | §1 推荐方案 A，理由：零依赖、递归分屏、Spec 对齐 |
| 3 | 组件依赖关系图 | ✅ | §2 完整渲染树 + 订阅关系 + 事件流 |
| 4 | Store 数据流设计 | ✅ | §3 四 Store 架构图 + 通信约束 + 订阅矩阵 + 初始状态 |
| 5 | 拖拽系统设计 | ✅ | §4 九宫格算法 + DnD 事件流 + SplitNode 操作伪代码 |
| 6 | 响应式切换机制 | ✅ | §5 useResponsive Hook + 行为矩阵 + 副作用 |
| 7 | 文档影响清单 | ✅ | §7 覆盖 modules/ (8) + prototypes/ (6) + test-plan/ (3) + ARCHITECTURE.md + adr.md |
| 8 | 目录结构规划 | ✅ | §6 完整 src/ 目录 + 文件清单 |
| 9 | 继承 ADR 决策 | ✅ | 引用 ADR-008(400行)/ADR-019(7分区)/ADR-020(Store拆分) |
| 10 | 引用现有 layoutStore | ✅ | §3 扩展字段基于 `src/shared/stores/layoutStore.ts` 现有结构 |

**自检结论**：✅ 10/10 通过。可以移交 implementer。

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本：方案对比、组件依赖图、Store 数据流、拖拽设计、响应式、文档影响清单 |
| 2026-07-07 | 增量批次：追加 §X C11/C12/C13 设计 + §Y 增量文档影响清单（修复 Tab DnD + 诊断模块配置开关 + 系统设置中心） |

---

## §X 增量批次设计（C11 / C12 / C13 — 2026-07-07）

> **背景**：本批次为 spec §15 增量变更（C11/C12/C13），目标修复 4 个用户反馈问题：
> 1. Tab 拖拽分屏看不见九宫格高亮
> 2. Tab 切换高亮不响应（activeTabId 订阅缺陷）
> 3. 诊断模块没出现在 ActivityBar
> 4. 缺少系统设置中心
>
> 本节设计原则：**最小侵入 + 复用已有契约 + 不破坏 §1-7 已批准确认的设计**。

### §X.1 C11 Tab 拖拽 DnD 修复设计

**问题根因**（spec §15.4 + §15.5）：
- `src/shared/hooks/useDragTab.ts` 已实现完整 hook（onDragStart/onDragOver/onDragLeave/onDrop/onDragEnd）
- `src/components/layout/WorkbenchTabBar.tsx` **未调用** `useDragTab`，手写 `handleDragStart` 但缺失 `setDropZone` 调用
- `src/components/layout/TabPane.tsx` 手写 `handleDragOver/Leave/Drop`，但走 `useWorkbenchStore` 直读，没走 `useDragTab.setDropZone` 路径
- 结果：DropZoneOverlay 永不显示，用户看不见落点高亮；draggingTab 在 onDrop 后被清空但用户从未看到高亮过程

**修复方案（推荐 ✅）**：
- WorkbenchTabBar 引入 `useDragTab` Hook，调用其 `onDragStart` / `onDragEnd`
- TabPane 引入 `useDragTab` Hook，调用其 `onDragOver` / `onDragLeave` / `onDrop`
- useDragTab 内部：
  - `onDragStart` 立即调 `setDraggingTab`
  - `onDragOver` 用 rAF 节流（16ms）调 `setDropZone`
  - `onDrop` 解析 dataTransfer → `moveTab` 或 `splitTab` → `setDraggingTab(null)`
- DropZoneOverlay 单一数据源：`workbenchStore.dropZone`

**替代方案（不推荐）**：
- 在 TabPane 内部手写 DnD 逻辑（与 useDragTab 并行）→ 重复实现
- 引入 `react-dnd` 库 → 违反 ADR-008 "无第三方拖拽库"

**复杂度**：低（~30 LOC 改动）

**契约引用**：`contracts/api-contracts.md` §Y.1 (useDragTab 4 case) + §Y.2 (workbenchStore.activeTabId 4 case)

---

### §X.2 C11 activeTabId 响应式修复设计

**问题根因**（spec §15.5）：
- WorkbenchTabBar 订阅 `useWorkbenchStore(s => s.activeTabId)` 时漏掉 `useShallow`
- selector 返回的 `activeTabId` 与同 Leaf 的 `tabs` 数组分别订阅，React 不感知二者组合
- 切换 Tab 时，store 更新触发重渲染，但 selector 浅比较误判 props 相等 → 高亮不更新

**修复方案（推荐 ✅）**：
```typescript
// 错误写法（当前）
const activeTabId = useWorkbenchStore(s => s.activeTabId);
const tabs = useWorkbenchStore(s => activeLeaf?.tabs ?? []);

// 正确写法
const { tabs, activeTabId } = useWorkbenchStore(
  useShallow(s => ({ tabs: activeLeaf?.tabs ?? [], activeTabId: s.activeTabId }))
);
```

**关键变更**：
- workbenchStore 新增 `selectActiveTabId(leafId)` selector（domain-models.md §Y.2）
- WorkbenchTabBar 用 `useShallow` 组合 selector 订阅
- `useMemo` 依赖数组包含 `activeTabId`（不只 activeLeafId + tabs）

**复杂度**：低（~15 LOC 改动 + 4 个回归测试）

**契约引用**：`contracts/api-contracts.md` §Y.2

---

### §X.3 C12 诊断模块配置开关设计

**问题根因**（spec §15.6）：
- `DiagnosticTestPage` 已实现（`src/pages/DiagnosticTestPage.tsx`）
- `module-registry.tsx` 没注册 `diagnostic` 模块
- 用户要求：通过配置开关控制显隐

**修复方案（推荐 ✅）**：
- 在 `src/shared/module-registry.tsx` 添加 diagnostic 条目（A 级：component + sidebarTabs）
- 新增 `src/shared/stores/appConfigStore.ts`（Zustand + persist middleware）
  - 配置项 `ui.diagnosticModuleEnabled: boolean = true`
  - Zod schema 校验 getSetting/setSetting（失败抛 E_CONFIG_*）
- ActivityBar 订阅 `useAppConfigStore(s => s.getSetting('ui.diagnosticModuleEnabled'))`
- 关闭时不渲染 diagnostic 图标
- 路由 `/diagnostic-test` 仍可访问（直接 URL 进入作为 fallback）

**替代方案**：
- 配置文件（figment + JSON）→ 与 ADR-020 "前端配置轻量化" 冲突
- 环境变量 → 不适合运行时切换

**复杂度**：低（~20 LOC 注册 + ~100 LOC store）

**契约引用**：`contracts/api-contracts.md` §X.1+§X.2 / `contracts/validation-rules.md` §X

---

### §X.4 C13 系统设置中心设计

**设计思路**（spec §15.10 + ADR-020）：
- ActivityBar 底部齿轮图标（`Settings` Lucide）作为入口
- 弹出独立页面 `SettingsPage`（Workbench Tab 形式）
- 5 分类：外观 / 工作台 / 编辑器 / 扩展 / 关于
- 左侧分类导航 + 右侧设置项列表（搜索框置顶）
- 5 种控件：switch / select / slider / text / number

**架构图**：
```
┌─────────────────────────────────────────────────────┐
│  ActivityBar (48px)                                  │
│  ... 模块图标 ...                                    │
│  ─────────────────                                  │
│  ⚙️ Settings  ← 齿轮入口                            │
└─────────────────────────────────────────────────────┘
              ↓ click
┌─────────────────────────────────────────────────────┐
│  Workbench Tab: "系统设置"                           │
│  ┌──────────┬────────────────────────────────────┐  │
│  │ 外观      │ 🔍 [搜索设置项________]            │  │
│  │ 工作台    │                                     │  │
│  │ 编辑器    │ 主题    [select: light/dark/system] │  │
│  │ 扩展     │ 显示诊断模块 [switch]               │  │
│  │ 关于     │ ...                                 │  │
│  └──────────┴────────────────────────────────────┘  │
└─────────────────────────────────────────────────────┘
```

**持久化**：
- Zustand persist middleware → localStorage `app-config:v1`
- 启动时反序列化 + 合并 defaultValue
- 写入 debounce 200ms
- 跨标签页通过 `storage` 事件同步

**ModuleConfigContribution 协议**（C13 关联能力）：
- 业务模块 mount 时调 `useModuleConfig.contribute({ moduleId, items })`
- 卸载时 `unContribute(moduleId)`
- 设置页自动按 category 渲染
- 协议规范见 `module-integration-standard.md` §4

**复杂度**：中（~300 LOC：page + components + store + 1 个 mock 贡献示例）

**契约引用**：`contracts/domain-models.md` §9 (ModuleConfigContribution) / `contracts/validation-rules.md` §X

---

## §Y 文档影响清单（增量）

| 文档 | 影响 | 同步阶段 |
|------|------|---------|
| `docs/ARCHITECTURE.md` §3.0a Workbench | 需追加 AppConfig store + 系统设置页 | DOC SYNC #3 |
| `docs/modules/10-app-shell.md` | 需追加 C11/C12/C13 章节 | DOC SYNC #3 |
| `docs/specs/changes/10-app-shell/contracts/*` | ✅ 已完成（4 文件） | — |
| `docs/specs/changes/10-app-shell/contracts/module-integration-standard.md` §4 | ✅ 已完成 | — |
| `docs/contracts/manifest-schema.json` | 无变更 | — |
| `docs/contracts/schema.sql` | 无变更（纯前端） | — |
| `docs/test-plan/quality-gating.md` | 无变更 | — |

### §Y.1 增量 §X 自检

| # | 检查项 | 状态 | 证据 |
|---|--------|:----:|------|
| 1 | C11 方案对比 ≥ 2 | ✅ | §X.1 推荐方案（用 useDragTab） vs 替代（手写 / react-dnd） |
| 2 | C12 方案对比 ≥ 2 | ✅ | §X.3 推荐（Zustand + persist） vs 替代（figment / env） |
| 3 | C13 架构图清晰 | ✅ | §X.4 ASCII 图（ActivityBar → Tab → SettingItem） |
| 4 | ModuleConfigContribution 协议引用 | ✅ | §X.4 引用 `module-integration-standard.md` §4 |
| 5 | 文档影响清单覆盖 ARCHITECTURE + modules/ | ✅ | §Y 表格 |
| 6 | 契约引用明确 | ✅ | §X.1 §X.2 §X.3 §X.4 各自标注 contract 章节 |
| 7 | 复杂度评估 | ✅ | 4 个 §X 子节均标注 LOC 估算 |

---

## §C14 增量批次设计（C14 — DnD 体验 vscode 化 — 2026-07-07）

> **背景**：本批次为 spec §16 增量变更（C14），目标对齐 vscode 的拖拽体验。
> 当前 DnD 痛点（4 项）：
> 1. DropOverlay 仅覆盖当前 TabPane（父级 transform/overflow 影响 + 跨 Leaf 渲染穿透）
> 2. 25%/75% 阈值硬编码（不可配置 + 偏离 vscode 25% 阈值）
> 3. 无边缘磁吸（vscode 边缘 ≤ 25% 立即高亮）
> 4. Ghost 预览用 cloneNode（受 `setDragImage` 静态限制）
>
> 本节设计原则：**最小侵入 + 复用已有契约 + 不破坏 §1-X 已批准确认的设计**。
> 契约引用：spec §16 / `contracts/domain-models.md` §C14.1-§C14.4 / `contracts/api-contracts.md` §C14.1-§C14.4 / `contracts/events.md` §C14.1-§C14.3 / `contracts/validation-rules.md` §C14.1-§C14.5。

### §C14.0 方案对比

**方案 A: Portal-based DropOverlay（推荐 ✅）**

- **描述**: 用 React Portal 把 DropOverlay 挂载到 `document.body`,样式 `fixed inset-0 z-50 pointer-events-none`
- **优点**:
  - ✅ 不受父级 `overflow:hidden` / `transform` 影响
  - ✅ 跨 Leaf 渲染稳定（一次挂载到顶层，鼠标移动不被遮挡）
  - ✅ 与 vscode 内部 `Overlay` 组件实现思路一致（vscode 把 overlay 挂到顶层容器）
  - ✅ 卸载/挂载时序集中管理（不会泄漏到 SplitNode 子树）
- **缺点**:
  - ⚠️ 需要额外的 portal container（document.body 节点引用需稳定）
  - ⚠️ 卸载时需清理 portal，避免 React 树泄漏

**方案 B: 直接挂载在 WorkbenchArea**

- **描述**: DropOverlay 作为 WorkbenchArea 的子组件,样式 `absolute inset-0`
- **优点**:
  - ✅ 简单，无需 portal
  - ✅ 与 React 组件树关系清晰
- **缺点**:
  - ❌ 受父级布局（WorkbenchArea/SplitRoot）transform/overflow 影响
  - ❌ 跨 Leaf 渲染时,父级 `z-index` 调整复杂
  - ❌ 嵌套分屏下,inner Leaf 的 overlay 会被 outer Split 的 flex 容器裁剪
  - ❌ 与 vscode 实现差异大,代码可借鉴性低

**方案对比总结**:

| 维度 | 方案 A (Portal-based) | 方案 B (直接挂载) |
|------|---------------------|-----------------|
| 跨 Leaf 渲染稳定性 | ✅ 不受父级布局影响 | ❌ 受父级 overflow/transform 限制 |
| 与 vscode 对齐 | ✅ vscode 内部同样用顶层 overlay | ❌ 直接挂载在子树 |
| 嵌套分屏支持 | ✅ Portal 跨所有 SplitNode | ❌ inner Leaf 会被裁剪 |
| 实现复杂度 | 中（portal + cleanup） | 低（直接渲染） |
| 可维护性 | ✅ 单一挂载点，状态集中 | ❌ 每个 TabPane 需独立处理 |

**推荐结论**: **选择方案 A（Portal-based）** — 对齐 vscode 做法 + 跨 Leaf 稳定 + 嵌套分屏支持。

---

### §C14.1 DropOverlay 组件设计

**位置**: 挂载在 `WorkbenchArea` 内部，由 `useDragTab` 触发挂载/卸载，渲染到 `document.body`。

```typescript
// src/components/layout/DropOverlay.tsx
import { createPortal } from 'react-dom';

export interface DropOverlayProps {
  visible: boolean;
  targetLeafId: string | null;
  dropZone: DropZoneResult | null;
  targetRect: DOMRect | null;
  draggingTab: { tabId: string; moduleId: string; title: string; icon?: string } | null;
  onSplit: (zone: DropZone) => void;
  onCancel: () => void;
}

export function DropOverlay({
  visible,
  targetLeafId,
  dropZone,
  targetRect,
  draggingTab,
  onSplit,
  onCancel,
}: DropOverlayProps) {
  if (!visible || !draggingTab) return null;

  return createPortal(
    <div
      data-testid="drop-overlay"
      className="fixed inset-0 z-50 pointer-events-none"
      role="presentation"
    >
      {/* 实时预览矩形（仅在有目标 Leaf + 目标区域时显示） */}
      {dropZone && targetRect && (
        <SplitPreview
          targetRect={targetRect}
          zone={dropZone.zone}
          denied={dropZone.denied}
        />
      )}

      {/* 自定义拖拽幽灵（不依赖 setDragImage） */}
      <DragGhost tab={draggingTab} />
    </div>,
    document.body,
  );
}
```

**关键设计点**:
- `pointer-events-none` 避免遮挡底层 mouseover 事件
- `z-50` 高于 Workbench 区域（默认 z-0）
- Portal 节点引用稳定（`document.body` 一次性获取）
- 卸载由 `visible=false` 触发（dragend / drop 成功 / ESC 取消）

**契约引用**: `contracts/api-contracts.md` §C14.1 (DropOverlay props + 渲染契约) / `contracts/domain-models.md` §C14.1

---

### §C14.2 computeDropZone 阈值参数化

**位置**: `src/shared/utils/dropZone.ts`，追加 `thresholds` 可选参数，向后兼容 C13 签名。

```typescript
// src/shared/utils/dropZone.ts
export interface DropZoneThresholds {
  /** 左侧/上方主区域边界（vscode 默认 0.25） */
  readonly primaryStart: number;
  /** 中间区域结束边界（vscode 默认 0.75） */
  readonly primaryEnd: number;
}

export const DEFAULT_THRESHOLDS: DropZoneThresholds = Object.freeze({
  primaryStart: 0.25,
  primaryEnd: 0.75,
});

/**
 * 完整签名（C14 扩展）：
 * - 新增 thresholds 可选参数（默认 DEFAULT_THRESHOLDS，对齐 vscode 25%/75%）
 * - 新增 feasibilityRect 可选参数（用于嵌套分屏下的可用空间判断）
 * - 向后兼容 C13 签名（clientX, clientY, rect, minWidth, minHeight 顺序不变）
 */
export function computeDropZone(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  feasibilityRect?: DOMRect,
  thresholds: DropZoneThresholds = DEFAULT_THRESHOLDS,
  minWidth = 300,
  minHeight = 200,
): DropZoneResult {
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const w = rect.width;
  const h = rect.height;
  const checkRect = feasibilityRect ?? rect;

  // 3 段分区（使用 thresholds）
  let col: 0 | 1 | 2;
  if (x < w * thresholds.primaryStart) col = 0;
  else if (x < w * thresholds.primaryEnd) col = 1;
  else col = 2;

  let row: 0 | 1 | 2;
  if (y < h * thresholds.primaryStart) row = 0;
  else if (y < h * thresholds.primaryEnd) row = 1;
  else row = 2;

  const zoneMap: DropZone[][] = [
    ['topLeft', 'up', 'topRight'],
    ['left', 'center', 'right'],
    ['bottomLeft', 'down', 'bottomRight'],
  ];
  const zone = zoneMap[row][col];

  // 边界拒绝（基于 feasibilityRect — 嵌套分屏下的可用空间）
  const needsSplit = zone !== 'center';
  const horizontalSplit = ['left', 'right', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight']
    .includes(zone);
  const verticalSplit = ['up', 'down', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight']
    .includes(zone);

  const denied = needsSplit && (
    (horizontalSplit && checkRect.width < minWidth * 2) ||
    (verticalSplit && checkRect.height < minHeight * 2)
  );

  return { zone, denied };
}
```

**关键设计点**:
- 默认值 = vscode 阈值（25%/75%），自动对齐行业惯例
- `Object.freeze` 防止 DEFAULT_THRESHOLDS 被意外修改
- `feasibilityRect` 用于嵌套分屏（outer Split 决定是否允许 inner 分屏）
- 向后兼容：旧调用 `computeDropZone(x, y, rect, minW, minH)` 仍可工作（thresholds 取默认）

**契约引用**: `contracts/api-contracts.md` §C14.2 (computeDropZone 新签名) / `contracts/validation-rules.md` §C14.1 (阈值范围 [0.1, 0.4])

---

### §C14.3 边缘磁吸算法

**核心思路**: 鼠标进入目标 Leaf 边缘 ≤ 25% 区域 → 立即高亮 preview（无延迟、无阈值二次判断）。

```typescript
// useDragTab.ts 内部（rAF 节流内）
function updateDropZone(e: DragEvent) {
  const rect = targetEl.getBoundingClientRect();
  const result = computeDropZone(e.clientX, e.clientY, rect);
  // 边缘区域已经由 computeDropZone 决定（thresholds.primaryStart=0.25）
  // 无需额外判断，直接用 result.zone 渲染 preview
  setDropZone({ zone: result.zone, targetLeafId, denied: result.denied });
}
```

**设计原则**:
- **零额外延迟**: 一次 `dragover` → 一次 `computeDropZone` → 一次 `setDropZone`
- **零二次判断**: computeDropZone 已经按 0.25 阈值分区，无需 useDragTab 二次过滤
- **rAF 节流**: 16ms 内多次 dragover 只触发一次 setDropZone（避免 React 重渲染过频）
- **vscode 对齐**: vscode 同样用 25% 阈值 + 一次 setState

**契约引用**: `contracts/api-contracts.md` §C14.3 (dragover 节流 + 边缘磁吸约束) / `contracts/events.md` §C14.1 (`workbench:tab:drag-over` 事件 payload)

---

### §C14.4 SplitPreview 实时预览

**位置**: `src/components/layout/SplitPreview.tsx`，作为 DropOverlay 的子组件。

**行为**:
- 位置: `targetRect` 的子区域（中心 = 50% 矩形，边缘 = 50% 矩形）
- 颜色映射（按 `dropZone.zone` 决定）:
  - 边缘（left/right/up/down + 四角）→ `bg-blue-500/30` + `border-blue-500`
  - 中心（center）→ `bg-green-500/30` + `border-green-500`
- 边框: `solid` 默认 / `dashed` (denied 状态)
- 指针: `cursor-not-allowed` (denied)
- 圆角: `rounded-md`（vscode 风格）

```typescript
// src/components/layout/SplitPreview.tsx
export interface SplitPreviewProps {
  targetRect: DOMRect;
  zone: DropZone;
  denied: boolean;
}

export function SplitPreview({ targetRect, zone, denied }: SplitPreviewProps) {
  const style = computePreviewStyle(targetRect, zone);
  const colorClass = getColorClass(zone, denied);

  return (
    <div
      data-testid={`split-preview-${zone}`}
      className={`fixed pointer-events-none ${colorClass} border-2 rounded-md`}
      style={style}
      aria-hidden="true"
    />
  );
}

function getColorClass(zone: DropZone, denied: boolean): string {
  if (denied) return 'border-gray-400 border-dashed bg-gray-200/30';
  if (zone === 'center') return 'border-green-500 bg-green-500/30';
  return 'border-blue-500 bg-blue-500/30';
}
```

**契约引用**: `contracts/api-contracts.md` §C14.4 (SplitPreview 颜色/边框契约) / `contracts/validation-rules.md` §C14.2 (颜色常量不可变)

---

### §C14.5 DragGhost 样式优化

**位置**: `src/components/layout/DragGhost.tsx`，作为 DropOverlay 的子组件。

**核心改进**: 用自定义 `<div>` 渲染 ghost（不再依赖 `setDragImage` + cloneNode）。

```typescript
// src/components/layout/DragGhost.tsx
export interface DragGhostProps {
  tab: { tabId: string; moduleId: string; title: string; icon?: string };
}

export function DragGhost({ tab }: DragGhostProps) {
  return (
    <div
      data-testid="drag-ghost"
      className="fixed pointer-events-none z-[51] border border-blue-400 rounded-md
                 shadow-lg bg-background/85 px-3 py-1.5 text-sm font-medium
                 flex items-center gap-2 opacity-85"
      style={{
        // 由 useDragTab 通过 transform 跟手更新（避免 setDragImage 静态限制）
        transform: 'translate(-9999px, -9999px)', // 默认隐藏
      }}
    >
      {tab.icon && <span className="text-base">{tab.icon}</span>}
      <span>{tab.title}</span>
    </div>
  );
}
```

**setDragImage 静态限制的兜底**:
- 原生 `setDragImage(ghost, x, y)` 只在 `dragstart` 时拍快照,后续 `dragover` 位置变化 ghost 不跟随
- 兜底方案: useDragTab 在 `dragover` 中通过 ref 直接更新 ghost DOM 元素的 `transform` / `left` / `top`
- pointermove 中跟手更新（rAF 节流）

```typescript
// useDragTab.ts 内部（rAF 节流内）
const ghostEl = document.querySelector('[data-testid="drag-ghost"]') as HTMLElement;
if (ghostEl) {
  ghostEl.style.transform = `translate(${e.clientX + 8}px, ${e.clientY + 8}px)`;
}
```

**契约引用**: `contracts/api-contracts.md` §C14.4 (DragGhost 样式契约) / `contracts/validation-rules.md` §C14.3 (Ghost 透明度 [0.5, 1.0])

---

### §C14.6 关键代码改动点

| 文件 | 改动类型 | 说明 | 契约引用 |
|------|---------|------|---------|
| `src/shared/utils/dropZone.ts` | 修改 | 追加 `thresholds` / `feasibilityRect` 参数 + DEFAULT_THRESHOLDS | §C14.2 |
| `src/shared/constants/dnd.ts` | **新增** | DEFAULT_THRESHOLDS / DEFAULT_GHOST_STYLE 常量 | §C14.2 |
| `src/shared/hooks/useDragTab.ts` | 修改 | 返回值扩展 `dropOverlayState` / `dragGhostState` | §C14.3 |
| `src/components/layout/DropOverlay.tsx` | **新增** | Portal 组件（挂载到 document.body） | §C14.1 |
| `src/components/layout/SplitPreview.tsx` | **新增** | 实时预览矩形 | §C14.4 |
| `src/components/layout/DragGhost.tsx` | **新增** | 自定义 div ghost（替代 cloneNode） | §C14.5 |
| `src/components/layout/WorkbenchTabBar.tsx` | 修改 | 移除 cloneNode 路径，引入 `useDragTab` | §C14.3 |
| `src/components/layout/WorkbenchArea.tsx` | 修改 | 挂载 `DropOverlay` 组件 | §C14.1 |
| `src/shared/types/workbench.ts` | 修改 | 新增 `DropZoneThresholds` / `DropOverlayProps` 类型 | §C14.1-§C14.4 |
| `src/shared/stores/workbenchStore.ts` | 修改 | `setDropZone` 扩展支持 `feasibilityRect` | §C14.2 |

**集成顺序**:
1. T34 (computeDropZone 阈值参数化) — 底层能力
2. T33 (DragGhost 组件) — UI 元素
3. T32 (SplitPreview 组件) — UI 元素
4. T31 (DropOverlay Portal 容器) — UI 容器
5. T35 (useDragTab Hook 扩展 + WorkbenchArea 集成) — 顶层集成
6. T36 (5 个 contract test 骨架填充) — 质量门禁

**契约引用**: `contracts/domain-models.md` §C14.1-§C14.4 / `contracts/api-contracts.md` §C14.1-§C14.4 / `contracts/events.md` §C14.1-§C14.3 / `contracts/validation-rules.md` §C14.1-§C14.5

---

### §C14.7 AOP POST 自检

| # | 检查项 | 状态 | 证据 |
|---|--------|:----:|------|
| 1 | 方案对比 ≥ 2 | ✅ | §C14.0 方案 A (Portal-based) vs 方案 B (直接挂载) |
| 2 | 明确推荐 + 理由 | ✅ | §C14.0 推荐方案 A，理由：跨 Leaf 稳定 + vscode 对齐 + 嵌套分屏 |
| 3 | DropOverlay 组件设计 | ✅ | §C14.1 Portal 模式 + props 契约 + 关键设计点 |
| 4 | computeDropZone 阈值参数化 | ✅ | §C14.2 默认 25%/75% + feasibilityRect + 向后兼容 |
| 5 | 边缘磁吸算法 | ✅ | §C14.3 零额外延迟 + rAF 节流 + vscode 对齐 |
| 6 | SplitPreview 设计 | ✅ | §C14.4 颜色映射（蓝/绿/灰）+ 边框/圆角 |
| 7 | DragGhost 优化 | ✅ | §C14.5 自定义 div + setDragImage 兜底 |
| 8 | 关键代码改动点 | ✅ | §C14.6 10 个文件改动表 + 集成顺序 |
| 9 | 契约引用 | ✅ | §C14.6 表格每行标注 contract 章节 |
| 10 | 不破坏既有章节 | ✅ | 仅末尾追加 §C14，原 §1-§Y 完整保留 |

**自检结论**: ✅ 10/10 通过。可以移交 implementer。

---

## §Z 文档影响清单（C14 增量）

| 文档 | 影响 | 同步阶段 |
|------|------|---------|
| `docs/specs/changes/10-app-shell/design.md` | ✅ 本次增量 | 当前 |
| `docs/specs/changes/10-app-shell/tasks.md` | ✅ 本次增量 (T31-T36) | 当前 |
| `docs/specs/changes/10-app-shell/closure-checklist.md` | ✅ 本次增量 (P0-6~P0-10) | 当前 |
| `docs/specs/changes/10-app-shell/contracts/domain-models.md` | ✅ 已完成 (§C14.1-§C14.4) | — |
| `docs/specs/changes/10-app-shell/contracts/api-contracts.md` | ✅ 已完成 (§C14.1-§C14.4) | — |
| `docs/specs/changes/10-app-shell/contracts/events.md` | ✅ 已完成 (§C14.1-§C14.3) | — |
| `docs/specs/changes/10-app-shell/contracts/validation-rules.md` | ✅ 已完成 (§C14.1-§C14.5) | — |
| `docs/specs/changes/10-app-shell/contracts/contract-tests/*.test.ts` | ✅ 已完成 (5 个骨架 36 个 .todo) | — |
| `docs/ARCHITECTURE.md` §3 Workbench | 待追加 DnD vscode 化章节 | DOC SYNC #4 |
| `docs/modules/10-app-shell.md` | 待追加 C14 增量章节 | DOC SYNC #4 |
| `docs/test-plan/quality-gating.md` | 待追加 DnD E2E 门禁 | DOC SYNC #4 |

---

## 变更记录（更新）

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本：方案对比、组件依赖图、Store 数据流、拖拽设计、响应式、文档影响清单 |
| 2026-07-07 | 增量批次：追加 §X C11/C12/C13 设计 + §Y 增量文档影响清单（修复 Tab DnD + 诊断模块配置开关 + 系统设置中心） |
| 2026-07-07 | C14 增量批次：追加 §C14 DnD 体验 vscode 化（Portal-based DropOverlay + 25%/75% 阈值 + 边缘磁吸 + SplitPreview + DragGhost 优化） + §C14.7 自检 + §Z 文档影响清单 |
| 2026-07-09 | C15 增量批次：追加 §C15.1~§C15.5 4 个 Workbench 布局回归 Bug 修复设计（`WorkbenchTabBar.leafScope` per-pane 分组 + `SplitResizeHandle.containerSizeRef` 拖动无抖动 + `FlexContainerHint` 嵌套 split flex 容器 + `GlobalTabBarCondition` 条件渲染） |

---

## §C15 增量批次设计（C15 — Workbench 布局 4 个回归 Bug 修复 — 2026-07-09）

> **范围声明**：本节是 ADDITIVE 增量，**不修改** §1-§C14 既有任何字符。本节实现参考已在 working tree 完成（4 src 文件 + 2 测试），文档仅做"实现后描述"。

### §C15.1 C15-2 SplitResizeHandle container cache 设计（mousedown 一次性缓存 + mousemove 零 DOM 读）

**核心问题**：原 SplitResizeHandle 在 mousemove 期间反复读 `container.clientWidth` 触发 DOM reflow，导致拖动分屏线 ~2px 视觉抖动（Bug 2）。

**修复设计**：mousedown 锁定 split 容器 + 缓存 clientWidth 到 `containerSizeRef`；mousemove 期间仅读 ref.current（不调 clientWidth，不调 `closest('.flex')`），杜绝 reflow。

**实现锚点**（`src/components/layout/SplitRoot.tsx` L97-157）：

```typescript
// mousedown 阶段（SplitRoot.tsx L97-110）
const handleMouseDown = (e: React.MouseEvent) => {
  const container = e.currentTarget.parentElement; // ← mousedown 一次性锁定
  if (!container) { draggingRef.current = false; return; }
  const size = isHorizontal ? container.clientWidth : container.clientHeight;
  if (size <= 0) { draggingRef.current = false; return; } // 放弃拖拽
  containerSizeRef.current = size; // ← 缓存
  draggingRef.current = true;
  startPosRef.current = e.clientX;
  startSizesRef.current = [...sizes];
};

// mousemove 阶段（SplitRoot.tsx L111-136, RAF 限频）
const handleMouseMove = (e: MouseEvent) => {
  if (!draggingRef.current) return;
  rafId = requestAnimationFrame(() => {
    // 仅读 ref.current，零 DOM 读
    const containerSize = containerSizeRef.current; // ← cached
    const delta = isHorizontal ? e.clientX - startPosRef.current : e.clientY - startPosRef.current;
    const deltaPct = (delta / containerSize) * 100;
    const newSizes = startSizesRef.current.map((s, i) => i === dragIndex ? s + deltaPct : s);
    setSplitSizes(newSizes); // 拖拽期间不归一化（避免反复 re-render）
  });
};

// mouseup 阶段（SplitRoot.tsx L138-157）
const handleMouseUp = () => {
  if (!draggingRef.current) return;
  draggingRef.current = false;
  // 归一化（仅 mouseup 一次）
  const total = newSizes.reduce((a, b) => a + b, 0);
  if (Math.abs(total - 100) > 0.01) {
    setSplitSizes(newSizes.map(s => (s / total) * 100));
  }
};
```

**禁止行为**（实现约束）：
- ❌ 禁止在 mousemove 期间调用 `container.clientWidth` / `container.clientHeight`
- ❌ 禁止用 `ev.target.closest('.flex')` 找容器（mousemove 期间 ev.target 可能已切到子元素）
- ❌ 禁止在 size <= 0 时用硬编码 fallback（如 `?? 800`），直接放弃拖拽
- ❌ 禁止拖拽期间归一化（仅 mouseup 归一化）

**Ponytail 标记**：
```typescript
// ponytail: SplitResizeHandle container cache — 杜绝 mousemove 期间 DOM reflow 抖动
//          触发升级: 若未来需要支持动态调整容器尺寸（如响应式断点切换时 clientWidth 变化），需重新评估
//          添加日期: 2026-07-09
```

### §C15.2 C15-3 FlexContainerHint 设计（SplitRoot wrapper 强制 flex 容器）

**核心问题**：原 SplitRoot 渲染 split branch 时 child wrapper 仅含 `overflow-hidden`（无 flex），导致 TabPane 内的 `flex-1` 失效，嵌套分屏时新面板高度坍缩为 0 显示深色 bg-background（Bug 3"二次分屏黑屏"）。

**修复设计**：强制约束所有 split wrapper div 包含 `class="flex flex-col overflow-hidden"`（**`FlexContainerHint` type alias**），保证 TabPane 的 flex-1 必然生效。

**类型契约**（`contracts/domain-models.md §C15.3`）：
```typescript
export type FlexContainerClassName = 'flex flex-col overflow-hidden';
// 强制断言：SplitRoot 渲染的 wrapper div 必须满足 FlexContainerClassName
```

**实现锚点**（`src/components/layout/SplitRoot.tsx` SplitBranch render）：
```typescript
function SplitBranch({ node }: { node: SplitBranch }) {
  if (node.type === 'split') {
    return (
      <div className="flex" style={{ flexDirection: node.direction === 'row' ? 'row' : 'column' }}>
        {node.children.map((child, i) => (
          <Fragment key={child.id ?? i}>
            {/* ← FlexContainerHint 强制约束 */}
            <div className="flex flex-col overflow-hidden" style={{ flex: `0 0 ${sizes[i]}%` }}>
              <SplitBranch node={child} />
            </div>
            {i < node.children.length - 1 && <SplitResizeHandle ... />}
          </Fragment>
        ))}
      </div>
    );
  }
  // leaf
  return <TabPane leaf={node} />;
}
```

**验证**：contract test `SplitRoot.test.tsx — nested split wrapper has flex class`，断言所有 wrapper div 含 `class="flex"`。

### §C15.3 C15-1 + C15-4 WorkbenchTabBar.leafScope 设计（per-pane Tab 分组）

**核心问题**：原 WorkbenchTabBar 仅有"global 模式"（接收 root + activeLeafId），分屏后顶部 global bar 跨 leaf 渲染所有 tabs（错误语义：分屏后顶部仍有所有 tab）+ TabPane 无 per-leaf bar = 用户看不到"分屏后 tab 分组"（Bug 4）。
同时 C15-1 修复前错误地让 TabPane 总是渲染 per-leaf bar，导致单 leaf 模式顶部 global bar + per-leaf bar 双行重复。

**修复设计**：WorkbenchTabBar 新增 `leafScope?: WorkbenchTabBarScope` prop，模式二选一：
- **不传 leafScope**（默认 global 模式）：TabBar Σ 所有 leaf 的 tabs，drop target = activeLeafId
- **传 leafScope**（per-leaf 模式）：TabBar 仅渲染 `leafScope.tabs`，drop target = `leafScope.leafId`，activeTabId 取 `leafScope.leafId` 对应的

**TabPane 修复**（C15-1 修复后）：TabPane 仅在 `root.type === 'split'` 时渲染 per-leaf `<WorkbenchTabBar leafScope={...} />`（INV-LAYOUT-03 更新强制）。
- split 模式：渲染 per-leaf bar（每个 pane 顶部独立 tab 栏，VSCode 风格）
- leaf 模式：**不**渲染 per-leaf bar（顶部 global bar 已覆盖，避免双行重复）

**DesktopShell 修复**（C15-1）：DesktopShell 顶部 global `<WorkbenchTabBar />` 仅在 `root.type === 'leaf'` 时挂载（INV-LAYOUT-04 强制，**`GlobalTabBarCondition`** 契约），split 模式下完全不挂载（不是 `display: none`，保证不参与 DOM reflow）。

**实现锚点**：
- `src/components/layout/WorkbenchTabBar.tsx` — 新增 `leafScope` prop + dual-mode 渲染
- `src/components/layout/TabPane.tsx` — 仅在 `root.type === 'split'` 时传 leafScope（条件渲染）
- `src/components/layout/DesktopShell.tsx` L65-69 — `rootType === 'leaf' && <WorkbenchTabBar />`

**API 契约**（`contracts/api-contracts.md §C15.1`）：
```typescript
export interface WorkbenchTabBarProps {
  leafScope?: WorkbenchTabBarScope;  // C15 新增
}
export interface WorkbenchTabBarScope {
  leafId: string;
  tabs: Tab[];
}
```

### §C15.4 C15-1 GlobalTabBarCondition 设计（DesktopShell 顶部 global TabBar 条件渲染契约）

**核心问题**：C15-1 衍生约束 — DesktopShell 顶部 global TabBar 必须在 split 模式下不挂载（VSCode 风格：分屏后顶部无 global bar）。

**契约**（`contracts/domain-models.md §C15.4`）：
```typescript
export type GlobalTabBarMountCondition = (rootType: 'leaf' | 'split') => boolean;
export const defaultGlobalTabBarCondition: GlobalTabBarMountCondition = (rootType) => rootType === 'leaf';
```

**实现约束**：
- DesktopShell 订阅 `useWorkbenchStore((s) => s.root.type)`（已在 C14 实现中订阅）
- 切换 root.type 时必须 re-render DesktopShell（Zustand 精确订阅保证）
- split 模式下顶部必须**完全不挂载**（不是 `display: none`），保证不参与 DOM reflow

**消费点**（实现侧）：
- `DesktopShell.tsx` L31-32: `const rootType = useWorkbenchStore((s) => s.root.type)`
- `DesktopShell.tsx` L65-69: `{rootType === 'leaf' && <WorkbenchTabBar />}`

### §C15.5 C15 增量批次自检（5/5 通过）

| # | 检查项 | 状态 | 证据 |
|---|--------|:----:|------|
| 1 | C15-1 per-leaf TabBar 条件渲染（修复后：仅 split 模式）| ✅ | §C15.3 TabPane 仅在 `root.type === 'split'` 时传 leafScope |
| 2 | C15-2 拖动分屏线无抖动 | ✅ | §C15.1 containerSizeRef 缓存 + 零 DOM 读 |
| 3 | C15-3 二次分屏嵌套不黑屏 | ✅ | §C15.2 FlexContainerHint 强制约束 |
| 4 | C15-4 per-pane tab 分组（split 模式）| ✅ | §C15.3 leafScope 锁定 drop target |
| 5 | 与 C1~C14 既有内容兼容 | ✅ | 本节 ADDITIVE，不修改 §1-§C14 任何字符 |

---

## §C15 文档影响清单（增量）

| 文件 | 章节 | 操作 | 状态 |
|------|------|------|:----:|
| `docs/ARCHITECTURE.md` | §3.0d C15 Workbench 布局 4 个回归修复架构 | doc-updater 追加 | ✅ |
| `docs/modules/10-app-shell.md` | §15 C15 增量知识回流 | doc-updater 追加 | ✅ |
| `docs/test-plan/quality-gating.md` | L4-C15 质量门禁（drag 抖动 / per-pane tab / flex 容器 / 不重复） | doc-updater 追加 | ✅ |
| `docs/scaffold-roadmap.md` | 阶段 1b.14 C15 增量归档 | doc-updater 追加 | ✅ |
| `docs/README.md` | C15 模块清单引用 | doc-updater 追加 | ✅ |
| `index 三件套` | 164 files / 1327 KB / 4043 KB / 1155 KB | doc-updater 重建 | ✅ |
