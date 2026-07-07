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
