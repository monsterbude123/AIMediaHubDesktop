# API Contracts: 10-app-shell

> **Change**: 10-app-shell | **阶段**: contract  
> **日期**: 2026-07-06  
> **模式**: 简化模式（纯前端 Zustand Store API，无后端 HTTP 端点）  
> **技术栈**: React 19 + TypeScript + Zustand 4  
> **关联**: [domain-models.md](domain-models.md) · [events.md](events.md) · [spec.md](../spec.md) · [design.md](../design.md)

---

## 0. 概述

10-app-shell 是纯前端 UI 框架，无后端 HTTP API。其"API 契约"指 **四个 Zustand Store 的公开方法签名 + 行为契约**，以及组件间通过 `CustomEvent` 通信的事件契约（见 [events.md](events.md)）。

| Store | 路径 | 职责 |
|-------|------|------|
| `moduleRegistryStore` | `src/shared/stores/moduleRegistryStore.ts` | 模块注册/注销 |
| `workbenchStore` | `src/shared/stores/workbenchStore.ts` | Tab 打开/关闭/移动/分屏 |
| `panelStore` | `src/shared/stores/panelStore.ts` | 面板内 Tab 切换 |
| `layoutStore` | `src/shared/stores/layoutStore.ts` | 几何尺寸/折叠/响应式 |

> **架构约束**：四个 Store 按职责严格隔离（ADR-020）。组件只订阅渲染所需的 Store slice（Zustand selector）。**禁止**跨 Store 直接引用，跨 Store 通信通过 CustomEvent 事件总线。

---

## 1. moduleRegistryStore API

### 1.1 概述

模块注册表。存储所有已注册的 `ModuleDef`，供 `ActivityBar`、`ModuleViewRenderer`、`Sidebar` 查询。本质是静态注册表，注册/注销频率极低。

### 1.2 类型签名

```typescript
// src/shared/stores/moduleRegistryStore.ts

import { create } from 'zustand';
import type { ModuleDef } from '@/shared/types/workbench';

interface ModuleRegistryState {
  /** 已注册模块 Map，key=ModuleDef.id */
  modules: Map<string, ModuleDef>;

  /** 注册模块（幂等：同 id 覆盖旧定义） */
  registerModule: (module: ModuleDef) => void;

  /** 注销模块，同时关闭该模块所有已打开 Tab */
  unregisterModule: (id: string) => void;

  /** 获取单个模块定义 */
  getModule: (id: string) => ModuleDef | undefined;

  /** 获取按 order 排序的模块列表（供 ActivityBar 渲染） */
  getOrderedModules: () => ModuleDef[];
}
```

### 1.3 registerModule(module: ModuleDef) → void

| 项目 | 说明 |
|------|------|
| **签名** | `registerModule(module: ModuleDef) => void` |
| **幂等性** | ✅ 同 `id` 重复调用 → 覆盖旧 `ModuleDef`，已打开 Tab 不关闭但 `component` 引用更新 |
| **前置条件** | `module.id` 非空，`module.component` 有效 React 组件 |
| **副作用** | `modules` Map 增加/更新条目；触发 `ActivityBar` 重渲染 |
| **错误处理** | 若 `module.id` 为空或 `module.component` 为 null/undefined → `console.error` + 拒绝注册 |

**示例**：

```typescript
useModuleRegistryStore.getState().registerModule({
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: AssetsModuleView,
  sidebarTabs: [
    { id: 'explorer', label: '资源', icon: 'FolderOpen', component: AssetSidebarExplorer },
    { id: 'filter',   label: '筛选', icon: 'Filter',     component: AssetSidebarFilter },
  ],
});
```

### 1.4 unregisterModule(id: string) → void

| 项目 | 说明 |
|------|------|
| **签名** | `unregisterModule(id: string) => void` |
| **前置条件** | `id` 已注册 |
| **副作用** | 从 `modules` Map 删除条目；关闭该模块所有已打开 Tab（调用 `workbenchStore.closeAllTabsByModule(id)` 通过事件总线） |
| **错误处理** | 若 `id` 未注册 → 静默成功（no-op），`console.warn` |

### 1.5 getModule(id: string) → ModuleDef | undefined

| 项目 | 说明 |
|------|------|
| **签名** | `getModule(id: string) => ModuleDef \| undefined` |
| **行为** | 纯查询，无副作用。`workbenchStore.openModule()` 内部调用此方法验证模块存在性 |
| **返回值** | 已注册的 `ModuleDef` 或 `undefined` |

### 1.6 getOrderedModules() → ModuleDef[]

| 项目 | 说明 |
|------|------|
| **签名** | `getOrderedModules() => ModuleDef[]` |
| **行为** | 返回按 `order` 升序排列的模块列表（`order` 未设置视为 `999`） |
| **用途** | `ActivityBar` 渲染图标列表；`WelcomePanel` 渲染快捷入口 |

### 1.7 错误码

| 错误码 | 场景 | 行为 |
|--------|------|------|
| `REG_001` | `module.id` 为空或非 kebab-case | `console.error`，拒绝注册 |
| `REG_002` | `module.component` 为 null/undefined | `console.error`，拒绝注册 |
| `REG_003` | `unregisterModule` 的 `id` 未注册 | `console.warn`，no-op |

---

## 2. workbenchStore API

### 2.1 概述

管理 WorkbenchArea 的 Tab 生命周期与分屏树。所有 Tab 增删改查、分屏/合并、拖拽落点均通过此 Store。

### 2.2 类型签名

```typescript
// src/shared/stores/workbenchStore.ts

import { create } from 'zustand';
import type { SplitNode, Tab, DropZone } from '@/shared/types/workbench';

interface WorkbenchState {
  /** 递归分屏根节点 */
  root: SplitNode;
  /** 当前活跃 Leaf ID */
  activeLeafId: string | null;
  /** 拖拽中的 Tab 信息（null = 无拖拽） */
  draggingTab: { tabId: string; leafId: string } | null;

  // ── Tab 生命周期 ──
  openModule: (moduleId: string, data?: unknown) => void;
  closeTab: (tabId: string) => void;
  closeOtherTabs: (tabId: string) => void;
  closeTabsToRight: (tabId: string) => void;
  closeAllTabsByModule: (moduleId: string) => void;

  // ── Tab 切换 ──
  setActiveTab: (leafId: string, tabId: string) => void;

  // ── Tab 移动 ──
  moveTab: (tabId: string, targetLeafId: string, index?: number) => void;

  // ── 分屏 ──
  splitTab: (tabId: string, targetLeafId: string, zone: DropZone) => void;
  mergeLeaf: (leafId: string, intoLeafId: string) => void;

  // ── 分屏尺寸 ──
  setSplitSizes: (splitId: string, sizes: number[]) => void;

  // ── 拖拽状态 ──
  setDraggingTab: (info: { tabId: string; leafId: string } | null) => void;

  // ── 查询 ──
  getAllTabs: () => Tab[];
  getActiveTab: () => Tab | null;
  getLeafTabs: (leafId: string) => Tab[];
}
```

### 2.3 openModule(moduleId: string, data?: unknown) → void

| 项目 | 说明 |
|------|------|
| **签名** | `openModule(moduleId: string, data?: unknown) => void` |
| **行为** | 1. 查找是否已有同 `moduleId` 的 Tab → 有则激活之；2. 否则创建新 Tab，添加到当前活跃 Leaf（若无活跃 Leaf 则使用第一个 Leaf）；3. dispatch `module:open` CustomEvent |
| **前置条件** | `moduleId` 已在 `moduleRegistryStore` 中注册 |
| **副作用** | `root` 中某 Leaf 的 `tabs` 增加条目；`activeTabId` 更新；触发事件 |
| **错误处理** | 若 `moduleId` 未注册 → **静默失败**，`console.warn`，不创建 Tab |

**示例**：

```typescript
// 打开资产模块
useWorkbenchStore.getState().openModule('assets');

// 打开带私有数据的模块（如打开特定资产详情）
useWorkbenchStore.getState().openModule('assets', { assetId: 'asset-042' });
```

### 2.4 closeTab(tabId: string) → void

| 项目 | 说明 |
|------|------|
| **签名** | `closeTab(tabId: string) => void` |
| **行为** | 1. 找到 Tab 所属 Leaf；2. 移除 Tab；3. 若 Leaf 仍有 Tab → 激活相邻 Tab；4. 若 Leaf 为空 → 从父 Split 移除 Leaf（若只剩一个子节点则提升为 root）；5. 若 root 为空 → 显示 WelcomePanel（`root` 设为空 Leaf）；6. dispatch `module:close` CustomEvent |
| **边界保护** | 关闭最后一个 Tab 时：Leaf 移除，若 root 变为空则 `root = { type: 'leaf', id: 'initial', tabs: [], activeTabId: null }` |
| **错误处理** | 若 `tabId` 不存在 → 静默成功，`console.warn` |

### 2.5 closeOtherTabs(tabId: string) → void

| 项目 | 说明 |
|------|------|
| **签名** | `closeOtherTabs(tabId: string) => void` |
| **行为** | 关闭 `tabId` 所属 Leaf 中除 `tabId` 外的所有其他 Tab |
| **边界保护** | 若 Leaf 只有 1 个 Tab → no-op |

### 2.6 closeTabsToRight(tabId: string) → void

| 项目 | 说明 |
|------|------|
| **签名** | `closeTabsToRight(tabId: string) => void` |
| **行为** | 关闭 `tabId` 所属 Leaf 中在 `tabId` 右侧的所有 Tab |
| **边界保护** | 若 `tabId` 已是 Leaf 中最右侧 Tab → no-op |

### 2.7 closeAllTabsByModule(moduleId: string) → void

| 项目 | 说明 |
|------|------|
| **签名** | `closeAllTabsByModule(moduleId: string) => void` |
| **行为** | 遍历所有 Leaf，关闭所有 `moduleId` 匹配的 Tab。由 `moduleRegistryStore.unregisterModule()` 通过事件触发 |
| **边界保护** | 若关闭后 root 为空 → 显示 WelcomePanel |

### 2.8 setActiveTab(leafId: string, tabId: string) → void

| 项目 | 说明 |
|------|------|
| **签名** | `setActiveTab(leafId: string, tabId: string) => void` |
| **行为** | 设置指定 Leaf 的 `activeTabId`。同时更新 `activeLeafId` |
| **前置条件** | `leafId` 存在且 `tabId` 属于该 Leaf 的 `tabs` 数组 |
| **副作用** | 触发 `ActivityBar` 高亮更新（通过事件）；`ModuleViewRenderer` 切换渲染内容 |
| **错误处理** | 若 `leafId` 不存在或 `tabId` 不属于该 Leaf → `console.warn`，no-op |

### 2.9 moveTab(tabId: string, targetLeafId: string, index?: number) → void

| 项目 | 说明 |
|------|------|
| **签名** | `moveTab(tabId: string, targetLeafId: string, index?: number) => void` |
| **行为** | 从源 Leaf 移除 Tab，插入到目标 Leaf 的 `tabs` 数组的 `index` 位置（默认末尾） |
| **前置条件** | `tabId` 存在；`targetLeafId` 存在；源 Leaf ≠ 目标 Leaf（同 Leaf 移动用 `setActiveTab`） |
| **边界保护** | 若源 Leaf 移除后为空 → 从父 Split 移除该 Leaf（合并逻辑同 `closeTab`）；若目标 Leaf 已有同 `moduleId` 的 Tab → 激活已有 Tab 而非重复添加 |
| **错误处理** | 若源 Leaf = 目标 Leaf → no-op；若 `tabId` 不存在 → `console.warn` |

### 2.10 splitTab(tabId: string, targetLeafId: string, zone: DropZone) → void

| 项目 | 说明 |
|------|------|
| **签名** | `splitTab(tabId: string, targetLeafId: string, zone: DropZone) => void` |
| **行为** | 1. 从源 Leaf 移除 `tabId`；2. 创建新 Leaf 含该 Tab；3. 根据 `zone` 决定分屏方向：`left`/`right` → `row`，`up`/`down` → `column`，`center` → 调用 `moveTab` 而非分屏；4. 将目标 Leaf 和新 Leaf 包裹为 Split 节点 |
| **前置条件** | `tabId` 存在；`zone` 非 `center`；目标 Leaf 尺寸满足最小分屏约束（宽 ≥ 600px 才能水平分，高 ≥ 400px 才能垂直分） |
| **边界保护** | 目标 Leaf 宽度 < 600px → 拒绝 `left`/`right`；高度 < 400px → 拒绝 `up`/`down`；拒绝时 `console.warn` + no-op |
| **副作用** | `root` SplitNode 树结构变化；`activeLeafId` 更新为新 Leaf |
| **错误处理** | 若 `zone` 为 `center` → 自动降级为 `moveTab`；若目标 Leaf 不存在 → `console.error` + no-op |

### 2.11 mergeLeaf(leafId: string, intoLeafId: string) → void

| 项目 | 说明 |
|------|------|
| **签名** | `mergeLeaf(leafId: string, intoLeafId: string) => void` |
| **行为** | 将 `leafId` 的所有 Tab 合并到 `intoLeafId`，然后移除 `leafId` 及其父 Split（若 Split 只剩一个子节点则提升） |
| **边界保护** | 若 `leafId` === `intoLeafId` → no-op；若任一 Leaf 不存在 → `console.warn` |

### 2.12 setSplitSizes(splitId: string, sizes: number[]) → void

| 项目 | 说明 |
|------|------|
| **签名** | `setSplitSizes(splitId: string, sizes: number[]) => void` |
| **行为** | 更新 Split 节点的子节点尺寸百分比。自动归一化使 `sum(sizes) === 100` |
| **前置条件** | `splitId` 存在且为 Split 类型；`sizes.length === children.length` |
| **错误处理** | 若 `sizes` 长度不匹配 → `console.warn` + no-op；若归一化后某值 < 10 → clamp 到 10 |

### 2.13 查询方法

| 方法 | 返回值 | 说明 |
|------|--------|------|
| `getAllTabs()` | `Tab[]` | 遍历 root 树，收集所有 Leaf 中的所有 Tab |
| `getActiveTab()` | `Tab \| null` | 返回 `activeLeafId` 对应的 `activeTabId` Tab |
| `getLeafTabs(leafId)` | `Tab[]` | 返回指定 Leaf 的 `tabs` 数组 |

### 2.14 错误码

| 错误码 | 场景 | 行为 |
|--------|------|------|
| `WB_001` | `openModule` 的 `moduleId` 未注册 | `console.warn`，no-op |
| `WB_002` | `closeTab` 的 `tabId` 不存在 | `console.warn`，no-op |
| `WB_003` | `splitTab` 时目标 Leaf 尺寸不足 | `console.warn`，no-op |
| `WB_004` | `splitTab` 时 `zone` 为 `center` | 自动降级为 `moveTab` |
| `WB_005` | `setActiveTab` 的 `leafId` 或 `tabId` 无效 | `console.warn`，no-op |
| `WB_006` | `moveTab` 源 Leaf = 目标 Leaf | no-op |
| `WB_007` | `setSplitSizes` 长度不匹配 | `console.warn`，no-op |

---

## 3. panelStore API

### 3.1 概述

管理各面板内部的 Tab 切换状态，与 `layoutStore` 的几何状态隔离。

### 3.2 类型签名

```typescript
// src/shared/stores/panelStore.ts

import { create } from 'zustand';

export type BottomPanelTab = 'logs' | 'terminal' | 'output' | 'problems' | 'queue';
export type RightPanelTab = 'metadata' | 'properties' | 'tags';

interface PanelState {
  /** 各模块在 Sidebar 中当前活跃的 sidebarTabId，key=moduleId */
  activeSidebarTabByModule: Record<string, string>;

  /** BottomPanel 当前活跃 Tab */
  activeBottomPanelTab: BottomPanelTab;

  /** RightPanel 当前活跃 Tab */
  activeRightPanelTab: RightPanelTab;

  // ── Actions ──
  setActiveSidebarTab: (moduleId: string, tabId: string) => void;
  setActiveBottomPanelTab: (tab: BottomPanelTab) => void;
  setActiveRightPanelTab: (tab: RightPanelTab) => void;

  /** 获取模块在 Sidebar 中的活跃 Tab ID（不存在则返回模块第一个 sidebarTab） */
  getActiveSidebarTab: (moduleId: string, fallbackTabId: string) => string;
}
```

### 3.3 setActiveSidebarTab(moduleId: string, tabId: string) → void

| 项目 | 说明 |
|------|------|
| **签名** | `setActiveSidebarTab(moduleId: string, tabId: string) => void` |
| **行为** | 更新 `activeSidebarTabByModule[moduleId] = tabId` |
| **副作用** | `SidebarContent` 切换渲染对应 `SidebarTabDef.component` |
| **错误处理** | 若 `moduleId` 对应的模块无 `sidebarTabs` → `console.warn`，no-op |

### 3.4 setActiveBottomPanelTab(tab: BottomPanelTab) → void

| 项目 | 说明 |
|------|------|
| **签名** | `setActiveBottomPanelTab(tab: BottomPanelTab) => void` |
| **行为** | 更新 `activeBottomPanelTab` |
| **错误处理** | 类型系统保证 `tab` 值合法（联合类型），运行时无需额外校验 |

### 3.5 setActiveRightPanelTab(tab: RightPanelTab) → void

| 项目 | 说明 |
|------|------|
| **签名** | `setActiveRightPanelTab(tab: RightPanelTab) => void` |
| **行为** | 更新 `activeRightPanelTab` |
| **错误处理** | 类型系统保证合法性 |

### 3.6 getActiveSidebarTab(moduleId: string, fallbackTabId: string) → string

| 项目 | 说明 |
|------|------|
| **签名** | `getActiveSidebarTab(moduleId: string, fallbackTabId: string) => string` |
| **行为** | 若 `activeSidebarTabByModule[moduleId]` 存在则返回；否则返回 `fallbackTabId`（通常为模块第一个 sidebarTab） |
| **用途** | ActivityBar 切换模块时确定 Sidebar 应显示哪个 Tab |

### 3.7 错误码

| 错误码 | 场景 | 行为 |
|--------|------|------|
| `PAN_001` | `setActiveSidebarTab` 的 `moduleId` 无 sidebarTabs | `console.warn`，no-op |

---

## 4. layoutStore API

### 4.1 概述

管理所有面板的几何尺寸、折叠状态和响应式断点。纯几何状态，不涉及 Tab 或模块逻辑。

### 4.2 类型签名

```typescript
// src/shared/stores/layoutStore.ts (扩展)

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface LayoutState {
  // === Sidebar ===
  sidebarWidth: number;        // 默认 260, 范围 [200, 400]
  sidebarCollapsed: boolean;   // 默认 false

  // === RightPanel ===
  rightPanelWidth: number;     // 默认 260, 范围 [200, 400]
  rightPanelOpen: boolean;     // 默认 false

  // === BottomPanel ===
  bottomPanelHeight: number;   // 默认 200, 范围 [120, 600]
  bottomPanelOpen: boolean;    // 默认 false

  // === 响应式 ===
  isMobile: boolean;           // < 768px
  isTablet: boolean;           // 768px ~ 1023px

  // === Actions ===
  setSidebarWidth: (w: number) => void;
  toggleSidebar: () => void;
  setRightPanelWidth: (w: number) => void;
  toggleRightPanel: () => void;
  setBottomPanelHeight: (h: number) => void;
  toggleBottomPanel: () => void;
  setResponsive: (width: number) => void;
}
```

### 4.3 setSidebarWidth(w: number) → void

| 项目 | 说明 |
|------|------|
| **签名** | `setSidebarWidth(w: number) => void` |
| **行为** | clamp `w` 到 `[200, 400]` 后写入 `sidebarWidth` |
| **触发时机** | ResizeHandle 拖拽时（mouseup 时调用一次，非 mousemove） |
| **副作用** | dispatch `workbench:layout:resize` CustomEvent；持久化到 `localStorage` |
| **错误处理** | 若 `w` 为 NaN 或负数 → clamp 到 200 |

### 4.4 toggleSidebar() → void

| 项目 | 说明 |
|------|------|
| **签名** | `toggleSidebar() => void` |
| **行为** | `sidebarCollapsed = !sidebarCollapsed`；若从折叠→展开：宽度恢复为持久化值 |
| **触发时机** | ActivityBar 图标点击；平板模式自动折叠 |
| **副作用** | dispatch `workbench:panel:toggle` CustomEvent |
| **边界** | 移动端（`isMobile === true`）时此方法 no-op（Sidebar 不可见） |

### 4.5 setRightPanelWidth(w: number) → void

| 项目 | 说明 |
|------|------|
| **签名** | `setRightPanelWidth(w: number) => void` |
| **行为** | clamp `w` 到 `[200, 400]` 后写入 |
| **触发时机** | RightPanel ResizeHandle 拖拽 mouseup |
| **副作用** | dispatch `workbench:layout:resize` CustomEvent；持久化 |

### 4.6 toggleRightPanel() → void

| 项目 | 说明 |
|------|------|
| **签名** | `toggleRightPanel() => void` |
| **行为** | `rightPanelOpen = !rightPanelOpen` |
| **副作用** | dispatch `workbench:panel:toggle` CustomEvent |
| **边界** | 平板模式（`isTablet === true`）时自动关闭，toggle 无效；移动端无效 |

### 4.7 setBottomPanelHeight(h: number) → void

| 项目 | 说明 |
|------|------|
| **签名** | `setBottomPanelHeight(h: number) => void` |
| **行为** | clamp `h` 到 `[120, 600]` 后写入 |
| **触发时机** | BottomPanel ResizeHandle 拖拽 mouseup |
| **副作用** | dispatch `workbench:layout:resize` CustomEvent；持久化 |

### 4.8 toggleBottomPanel() → void

| 项目 | 说明 |
|------|------|
| **签名** | `toggleBottomPanel() => void` |
| **行为** | `bottomPanelOpen = !bottomPanelOpen` |
| **触发时机** | StatusBar 展开按钮；BottomPanel 折叠按钮 |
| **副作用** | dispatch `workbench:panel:toggle` CustomEvent |
| **边界** | 移动端（`isMobile === true`）时此方法 no-op |

### 4.9 setResponsive(width: number) → void

| 项目 | 说明 |
|------|------|
| **签名** | `setResponsive(width: number) => void` |
| **行为** | 根据 `width` 设置 `isMobile`（< 768）和 `isTablet`（768-1023）；若断点跨越 → dispatch `workbench:responsive:change` CustomEvent |
| **触发时机** | `useResponsive` hook 中 `matchMedia` 回调 |
| **副作用** | 断点切换时自动调整面板状态（见下表） |

**响应式自动调整行为**：

| 切换方向 | 自动操作 |
|----------|----------|
| 桌面 → 平板 | `sidebarCollapsed = true`；`rightPanelOpen = false` |
| 平板 → 移动 | `isMobile = true`；合并所有 Leaf 为单个；清除 `draggingTab` |
| 移动 → 平板 | `isMobile = false`；`isTablet = true`；恢复 DesktopShell |
| 平板 → 桌面 | `isTablet = false`；恢复持久化的 `sidebarCollapsed` 和 `rightPanelOpen` |

### 4.10 持久化

| Key | 持久化字段 |
|-----|-----------|
| `amh.workbench.sidebarWidth` | `sidebarWidth` |
| `amh.workbench.sidebarCollapsed` | `sidebarCollapsed` |
| `amh.workbench.rightPanelWidth` | `rightPanelWidth` |
| `amh.workbench.rightPanelOpen` | `rightPanelOpen` |
| `amh.workbench.bottomPanelHeight` | `bottomPanelHeight` |
| `amh.workbench.bottomPanelOpen` | `bottomPanelOpen` |

- **不持久化**：`isMobile`、`isTablet`（由 `matchMedia` 实时计算）
- **移动端状态不持久化**：每次进入移动端使用默认全屏栈

### 4.11 错误码

| 错误码 | 场景 | 行为 |
|--------|------|------|
| `LAY_001` | `setSidebarWidth` 传入 NaN | clamp 到 200 |
| `LAY_002` | `toggleSidebar` 在移动端调用 | no-op |
| `LAY_003` | `toggleBottomPanel` 在移动端调用 | no-op |
| `LAY_004` | 面板尺寸 clamp 到边界 | 静默 clamp，不报错 |

---

## 5. DropZone 工具函数 API

### 5.1 概述

九宫格落点计算工具函数，由拖拽系统使用。纯函数，不依赖 Store。

### 5.2 类型签名

```typescript
// src/shared/utils/dropZone.ts

export type DropZone =
  | 'center' | 'left' | 'right' | 'up' | 'down'
  | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';

interface DropZoneResult {
  zone: DropZone;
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
  minWidth?: number,
  minHeight?: number
): DropZoneResult;

/**
 * 将四角落点映射到主边方向。
 * topLeft/topRight → 'up'
 * bottomLeft/bottomRight → 'down'
 */
export function normalizeZone(zone: DropZone): 'center' | 'left' | 'right' | 'up' | 'down';
```

### 5.3 computeDropZone 行为

| 项目 | 说明 |
|------|------|
| **算法** | 将 TabPane 可视区域按 3×3 等分（33% 阈值），根据鼠标相对坐标 `(x, y)` 判定落点格子 |
| **拒绝条件** | 分屏操作且目标 Leaf 尺寸不足：水平分屏需 `rect.width >= minWidth * 2`，垂直分屏需 `rect.height >= minHeight * 2` |
| **调用频率** | `dragover` 事件回调中，需 `throttle(50ms)` |

---

## 6. 组件 Hook API

### 6.1 useResponsive

```typescript
// src/shared/hooks/useResponsive.ts

/**
 * 响应式断点监听 Hook。
 * 在 AppShell 中调用一次，监听 matchMedia 变化并同步到 layoutStore。
 */
export function useResponsive(): void;
```

| 项目 | 说明 |
|------|------|
| **行为** | 1. 初始化时调用 `layoutStore.setResponsive(window.innerWidth)`；2. 监听 `(max-width: 767px)` 和 `(min-width: 768px) and (max-width: 1023px)` 两个 `matchMedia` 查询；3. 断点跨越时 dispatch `workbench:responsive:change` |
| **清理** | `useEffect` return 中移除 `matchMedia` 监听器 |

### 6.2 useDragTab

```typescript
// src/shared/hooks/useDragTab.ts

interface UseDragTabOptions {
  tabId: string;
  leafId: string;
  moduleId: string;
}

interface UseDragTabReturn {
  dragHandlers: {
    onDragStart: (e: React.DragEvent) => void;
    onDragEnd: (e: React.DragEvent) => void;
  };
  isDragging: boolean;
}

export function useDragTab(options: UseDragTabOptions): UseDragTabReturn;
```

| 项目 | 说明 |
|------|------|
| **行为** | 封装 Tab 拖拽的 `dragStart`/`dragEnd` 逻辑，包括设置 `dataTransfer`、创建 ghost 元素、更新 `workbenchStore.draggingTab` |
| **移动端** | 若 `layoutStore.isMobile === true` → `dragHandlers` 返回空操作 |

---

## 7. 契约测试骨架

> 每个 Store API 的 contract test 骨架见下方。完整实现由 implementer 在 `src/__tests__/contracts/` 中完成。

### 7.1 moduleRegistryStore Contract Tests

```typescript
// src/__tests__/contracts/moduleRegistryStore.test.ts
import { describe, it, expect, beforeEach } from 'vitest';

describe('moduleRegistryStore API Contract', () => {
  beforeEach(() => {
    // 重置 Store 到初始状态
    useModuleRegistryStore.setState({ modules: new Map() });
  });

  // ── registerModule ──

  it('registerModule: should add module to registry (happy path)', () => {
    // given: 一个有效的 ModuleDef
    // when: registerModule(moduleDef)
    // then: modules.size === 1, getModule(id) 返回该模块
  });

  it('registerModule: should overwrite existing module with same id (idempotent)', () => {
    // given: 已注册同 id 模块
    // when: 用新的 ModuleDef 再次注册
    // then: modules 中的条目被更新为新的 ModuleDef
  });

  it('registerModule: should reject module with empty id', () => {
    // given: ModuleDef.id = ''
    // when: registerModule(badModule)
    // then: modules 不变, console.error 被调用
  });

  it('registerModule: should reject module with null component', () => {
    // given: ModuleDef.component = null
    // when: registerModule(badModule)
    // then: modules 不变, console.error 被调用
  });

  // ── unregisterModule ──

  it('unregisterModule: should remove module from registry (happy path)', () => {
    // given: 已注册模块
    // when: unregisterModule(id)
    // then: modules 中无此条目
  });

  it('unregisterModule: should no-op for unregistered id', () => {
    // given: 未注册的 id
    // when: unregisterModule('nonexistent')
    // then: console.warn 被调用, modules 不变
  });

  // ── getOrderedModules ──

  it('getOrderedModules: should return modules sorted by order', () => {
    // given: 注册 order=30 和 order=10 两个模块
    // when: getOrderedModules()
    // then: 返回 [order10Module, order30Module]
  });
});
```

### 7.2 workbenchStore Contract Tests

```typescript
// src/__tests__/contracts/workbenchStore.test.ts
import { describe, it, expect, beforeEach } from 'vitest';

describe('workbenchStore API Contract', () => {
  beforeEach(() => {
    // 重置 Store + 注册测试模块
    useModuleRegistryStore.setState({ modules: new Map() });
    useModuleRegistryStore.getState().registerModule({
      id: 'test-module', name: 'Test', icon: 'Box', component: () => null,
    });
    useWorkbenchStore.setState({
      root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      activeLeafId: null,
      draggingTab: null,
    });
  });

  // ── openModule ──

  it('openModule: should create a new tab in active leaf (happy path)', () => {
    // given: 空 Workbench
    // when: openModule('test-module')
    // then: root.tabs.length === 1, activeTabId 指向新 Tab, dispatch 'module:open' event
  });

  it('openModule: should activate existing tab instead of creating duplicate', () => {
    // given: 已有一个 test-module 的 Tab
    // when: 再次 openModule('test-module')
    // then: tabs.length === 1 (不重复创建), 激活已有 Tab
  });

  it('openModule: should silently fail for unregistered module', () => {
    // given: 未注册的 moduleId
    // when: openModule('nonexistent')
    // then: tabs 不变, console.warn 被调用
  });

  // ── closeTab ──

  it('closeTab: should remove tab and activate adjacent tab (happy path)', () => {
    // given: Leaf 有 2 个 Tab, 第 1 个活跃
    // when: closeTab(tab1.id)
    // then: tabs.length === 1, activeTabId === tab2.id
  });

  it('closeTab: should remove leaf when last tab is closed', () => {
    // given: root 是单 Leaf 含 1 个 Tab
    // when: closeTab(tab.id)
    // then: root.tabs === [], activeTabId === null (WelcomePanel)
  });

  it('closeTab: should no-op for nonexistent tab id', () => {
    // given: 不存在的 tabId
    // when: closeTab('nonexistent')
    // then: console.warn 被调用, root 不变
  });

  // ── splitTab ──

  it('splitTab: should create row split for left/right zone (happy path)', () => {
    // given: 单 Leaf 含 2 个 Tab
    // when: splitTab(tab2.id, leafId, 'right')
    // then: root.type === 'split', direction === 'row', children.length === 2
  });

  it('splitTab: should create column split for up/down zone', () => {
    // given: 单 Leaf 含 2 个 Tab
    // when: splitTab(tab2.id, leafId, 'down')
    // then: root.type === 'split', direction === 'column'
  });

  it('splitTab: should reject split when target leaf too small', () => {
    // given: Leaf 宽度 < 600px
    // when: splitTab(tab2.id, leafId, 'right')
    // then: root 不变, console.warn 被调用
  });

  it('splitTab: should fallback to moveTab for center zone', () => {
    // given: 单 Leaf 含 2 个 Tab, 目标 Leaf 已存在
    // when: splitTab(tab.id, targetLeafId, 'center')
    // then: 等价于 moveTab (tab 移到目标 Leaf 末尾)
  });

  // ── setActiveTab ──

  it('setActiveTab: should update activeTabId (happy path)', () => {
    // given: Leaf 有 2 个 Tab
    // when: setActiveTab(leafId, tab2.id)
    // then: leaf.activeTabId === tab2.id, activeLeafId === leafId
  });

  it('setActiveTab: should no-op for invalid leafId or tabId', () => {
    // given: 无效的 leafId
    // when: setActiveTab('bad-leaf', tab.id)
    // then: console.warn, root 不变
  });
});
```

### 7.3 layoutStore Contract Tests

```typescript
// src/__tests__/contracts/layoutStore.test.ts
import { describe, it, expect, beforeEach } from 'vitest';

describe('layoutStore API Contract', () => {
  beforeEach(() => {
    useLayoutStore.setState({
      sidebarWidth: 260, sidebarCollapsed: false,
      rightPanelWidth: 260, rightPanelOpen: false,
      bottomPanelHeight: 200, bottomPanelOpen: false,
      isMobile: false, isTablet: false,
    });
  });

  // ── setSidebarWidth ──

  it('setSidebarWidth: should clamp to [200, 400] range (happy path)', () => {
    // given: 初始 260
    // when: setSidebarWidth(350)
    // then: sidebarWidth === 350
  });

  it('setSidebarWidth: should clamp below minimum to 200', () => {
    // when: setSidebarWidth(100)
    // then: sidebarWidth === 200
  });

  it('setSidebarWidth: should clamp above maximum to 400', () => {
    // when: setSidebarWidth(500)
    // then: sidebarWidth === 400
  });

  it('setSidebarWidth: should handle NaN by clamping to 200', () => {
    // when: setSidebarWidth(NaN)
    // then: sidebarWidth === 200
  });

  // ── toggleSidebar ──

  it('toggleSidebar: should toggle collapsed state (happy path)', () => {
    // when: toggleSidebar()
    // then: sidebarCollapsed === true
    // when: toggleSidebar()
    // then: sidebarCollapsed === false
  });

  it('toggleSidebar: should no-op in mobile mode', () => {
    // given: isMobile = true
    // when: toggleSidebar()
    // then: sidebarCollapsed 不变
  });

  // ── setResponsive ──

  it('setResponsive: should set isMobile for width < 768', () => {
    // when: setResponsive(700)
    // then: isMobile === true, isTablet === false
  });

  it('setResponsive: should set isTablet for 768 <= width < 1024', () => {
    // when: setResponsive(900)
    // then: isMobile === false, isTablet === true
  });

  it('setResponsive: should clear flags for width >= 1024', () => {
    // when: setResponsive(1200)
    // then: isMobile === false, isTablet === false
  });

  it('setResponsive: should auto-collapse sidebar when entering tablet mode', () => {
    // given: 桌面模式 sidebarCollapsed=false
    // when: setResponsive(900)
    // then: sidebarCollapsed === true, rightPanelOpen === false
  });
});
```

### 7.4 panelStore Contract Tests

```typescript
// src/__tests__/contracts/panelStore.test.ts
import { describe, it, expect, beforeEach } from 'vitest';

describe('panelStore API Contract', () => {
  beforeEach(() => {
    usePanelStore.setState({
      activeSidebarTabByModule: {},
      activeBottomPanelTab: 'logs',
      activeRightPanelTab: 'metadata',
    });
  });

  it('setActiveSidebarTab: should record tab for module (happy path)', () => {
    // when: setActiveSidebarTab('assets', 'filter')
    // then: activeSidebarTabByModule['assets'] === 'filter'
  });

  it('getActiveSidebarTab: should return fallback for unset module', () => {
    // given: 未设置过 'assets' 模块的 sidebarTab
    // when: getActiveSidebarTab('assets', 'explorer')
    // then: 返回 'explorer' (fallback)
  });

  it('setActiveBottomPanelTab: should switch bottom panel tab (happy path)', () => {
    // when: setActiveBottomPanelTab('queue')
    // then: activeBottomPanelTab === 'queue'
  });

  it('setActiveRightPanelTab: should switch right panel tab (happy path)', () => {
    // when: setActiveRightPanelTab('properties')
    // then: activeRightPanelTab === 'properties'
  });
});
```

### 7.5 dropZone Contract Tests

```typescript
// src/__tests__/contracts/dropZone.test.ts
import { describe, it, expect } from 'vitest';

describe('dropZone API Contract', () => {
  const mockRect: DOMRect = { left: 0, top: 0, width: 800, height: 600, /* ... */ } as DOMRect;

  it('computeDropZone: should return center for middle click (happy path)', () => {
    // when: computeDropZone(400, 300, mockRect)
    // then: zone === 'center', denied === false
  });

  it('computeDropZone: should return right for right-edge click', () => {
    // when: computeDropZone(750, 300, mockRect)
    // then: zone === 'right', denied === false
  });

  it('computeDropZone: should return up for top-edge click', () => {
    // when: computeDropZone(400, 50, mockRect)
    // then: zone === 'up', denied === false
  });

  it('computeDropZone: should deny horizontal split when width too small', () => {
    // given: 宽度 < minWidth * 2
    // when: computeDropZone(450, 300, narrowRect)
    // then: zone 为非 center, denied === true
  });

  it('normalizeZone: should map corners to main directions', () => {
    // then: normalizeZone('topLeft') === 'up'
    // then: normalizeZone('bottomRight') === 'down'
    // then: normalizeZone('center') === 'center'
  });
});
```

---

## 8. 去重声明

经 doc-map-manager 查询验证，以下 API 名称在项目文档索引中无冲突：

| API | 查询结果 |
|-----|----------|
| `registerModule` / `unregisterModule` | ✅ 无冲突 |
| `openModule` / `closeTab` / `moveTab` / `splitTab` | ✅ 无冲突 |
| `setActiveTab` | ✅ 无冲突（与 `panelStore.setActiveSidebarTab` 不同命名） |
| `toggleSidebar` / `toggleRightPanel` / `toggleBottomPanel` | ✅ 无冲突 |
| `setResponsive` | ✅ 无冲突 |
| `computeDropZone` / `normalizeZone` | ✅ 无冲突 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本：4 个 Zustand Store API 全覆盖（moduleRegistryStore 4 方法 + workbenchStore 14 方法 + panelStore 4 方法 + layoutStore 8 方法）+ DropZone 工具函数 + 2 个 Hook API + 5 组 contract test 骨架（25+ 用例） |
