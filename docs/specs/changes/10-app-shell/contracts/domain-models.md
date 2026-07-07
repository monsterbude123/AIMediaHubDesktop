# Domain Models: 10-app-shell

> **Change**: 10-app-shell | **阶段**: contract  
> **日期**: 2026-07-06  
> **模式**: 简化模式（纯前端 UI 框架，无后端 API / 无数据库变更）  
> **技术栈**: React 19 + TypeScript + Tailwind CSS 4 + shadcn/ui + Zustand 4  
> **参考**: [spec.md](../spec.md) · [ARCHITECTURE.md](../../../ARCHITECTURE.md)  
> **关联**: [events.md](events.md)

---

## 0. 模型总览

```
10-app-shell 前端领域模型（纯 TypeScript / Zustand Store）

  ┌──────────────────────────────────────────────────────┐
  │                   moduleRegistryStore                │
  │  ─────────────────────────────────────────────────── │
  │  modules: Map<string, ModuleDef>                     │
  │  registerModule(module: ModuleDef) => void           │
  │  unregisterModule(id: string) => void                │
  └───────────────┬──────────────────────────────────────┘
                  │ ModuleDef.id 关联
                  ▼
  ┌──────────────────────────────────────────────────────┐
  │                    workbenchStore                    │
  │  ─────────────────────────────────────────────────── │
  │  root: SplitNode          ← 递归分屏树               │
  │  activeLeafId: string | null                         │
  │  openModule(moduleId, data?) => void                 │
  │  closeTab(tabId) => void                             │
  │  moveTab(tabId, targetLeafId, index?) => void        │
  │  splitTab(tabId, zone: DropZone) => void             │
  │  setActiveTab(leafId, tabId) => void                 │
  └───────────────┬──────────────────────────────────────┘
                  │ Tab 含 moduleId
                  ▼
  ┌──────────────────────────────────────────────────────┐
  │                   panelStore                         │
  │  ─────────────────────────────────────────────────── │
  │  activeSidebarTabByModule: Record<string, string>    │
  │  activeBottomPanelTab: BottomPanelTab                │
  │  activeRightPanelTab: RightPanelTab                  │
  └──────────────────────────────────────────────────────┘
                  │
                  │ (几何状态独立)
                  ▼
  ┌──────────────────────────────────────────────────────┐
  │                   layoutStore (扩展)                 │
  │  ─────────────────────────────────────────────────── │
  │  sidebarWidth / sidebarCollapsed                     │
  │  rightPanelWidth / rightPanelOpen                    │
  │  bottomPanelHeight / bottomPanelOpen                 │
  │  isMobile / isTablet                                 │
  └──────────────────────────────────────────────────────┘
```

> **架构决策**：四个 Store 按职责严格隔离（ADR-020 继承），避免拖拽/折叠操作触发全树重渲染。`layoutStore` 仅持几何值，`workbenchStore` 仅持 Tab/分屏状态，`panelStore` 仅持面板内 Tab 切换状态，`moduleRegistryStore` 仅持模块注册表。

---

## 1. ModuleDef — 模块注册协议

### 1.1 用途

定义业务模块（资产、AI 服务、任务、标签、插件）向 Workbench 容器注册的协议。模块通过 `moduleRegistryStore.registerModule()` 接入，Workbench 根据 `ModuleDef` 渲染 ActivityBar 图标、Sidebar 抽屉内容、主视图、右侧辅助面板。

### 1.2 类型定义

```typescript
// src/shared/types/workbench.ts

import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';

/** Sidebar 内部 Tab 定义 */
export interface SidebarTabDef {
  /** Tab 唯一标识（如 "explorer", "filter"） */
  id: string;
  /** Tab 显示标签 */
  label: string;
  /** Lucide 图标名称（字符串形式，运行时通过动态 Icon 组件解析） */
  icon: string;
  /** Tab 对应的 React 组件（渲染在 SidebarContent 内） */
  component: ComponentType;
}

/** 模块注册定义 */
export interface ModuleDef {
  /** 模块唯一标识（如 "assets", "ai-services", "tasks", "tags"） */
  id: string;
  /** 模块显示名称（如 "资产管理"） */
  name: string;
  /** Lucide 图标名称（显示在 ActivityBar 和 Tab 上） */
  icon: string;
  /** ActivityBar 排序权重（越小越靠前，默认 999） */
  order?: number;
  /** 模块主视图组件（渲染在 WorkbenchArea 的 TabPane 中） */
  component: ComponentType;
  /** 模块在 Sidebar 抽屉中注册的 Tab 组 */
  sidebarTabs?: SidebarTabDef[];
  /** 模块在 RightPanel 中注册的辅助面板组件 */
  rightPanelComponent?: ComponentType;
}
```

### 1.3 字段约束

| 字段 | 类型 | 必填 | 约束 | 说明 |
|------|------|:----:|------|------|
| `id` | `string` | ✅ | 全局唯一，kebab-case（如 `"assets"`） | 模块注册键 |
| `name` | `string` | ✅ | 非空，≤ 20 字符 | ActivityBar tooltip + Tab 标题 |
| `icon` | `string` | ✅ | 有效 Lucide 图标名 | ActivityBar 图标 + Tab 图标 |
| `order` | `number` | ❌ | 整数，默认 `999` | ActivityBar 排序 |
| `component` | `ComponentType` | ✅ | 有效 React 组件 | 主视图，由 `ModuleViewRenderer` 渲染 |
| `sidebarTabs` | `SidebarTabDef[]` | ❌ | 数组长度 ≥ 1 时才渲染 SidebarTabBar | Sidebar 内多 Tab |
| `rightPanelComponent` | `ComponentType` | ❌ | 有效 React 组件 | RightPanel 辅助视图 |

### 1.4 注册示例

```typescript
// src/modules/asset/index.ts
import { useModuleRegistryStore } from '@/stores/moduleRegistryStore';
import { AssetsModuleView } from './AssetsModuleView';
import { AssetSidebarExplorer } from './AssetSidebarExplorer';
import { AssetSidebarFilter } from './AssetSidebarFilter';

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

### 1.5 状态与生命周期

| 状态 | 触发条件 | 行为 |
|------|----------|------|
| **已注册** | `registerModule()` 调用 | `modules` Map 中增加条目；ActivityBar 显示对应图标 |
| **重复注册** | 同 `id` 再次调用 | **幂等覆盖**：旧 `ModuleDef` 被替换，已打开的 Tab 不关闭但 `component` 引用更新 |
| **已注销** | `unregisterModule(id)` 调用 | `modules` Map 中删除条目；ActivityBar 图标消失；该模块所有打开的 Tab 被关闭 |
| **模块未注册** | `openModule(id)` 但 `id` 不在 `modules` 中 | **静默失败**：不创建 Tab，console.warn 输出警告 |

---

## 2. Tab — 打开的模块标签

### 2.1 用途

表示 Workbench 中一个已打开的模块实例。一个 `Tab` 属于某个 `LeafNode` 的 `tabs` 数组，同一 `Leaf` 中只有一个 `activeTabId`。

### 2.2 类型定义

```typescript
export interface Tab {
  /** 全局唯一 Tab ID（如 "tab-assets-001"），使用 nanoid 生成 */
  id: string;
  /** 关联的模块 ID（对应 ModuleDef.id） */
  moduleId: string;
  /** Tab 标题（默认取 ModuleDef.name，模块可自定义） */
  title: string;
  /** Lucide 图标名称（默认取 ModuleDef.icon） */
  icon: string;
  /** 模块私有数据（如 assetId、taskId），由模块自行管理 */
  data?: unknown;
  /** 是否有未保存更改（预留，供后续编辑器模块使用） */
  dirty?: boolean;
}
```

### 2.3 字段约束

| 字段 | 类型 | 必填 | 约束 | 说明 |
|------|------|:----:|------|------|
| `id` | `string` | ✅ | 全局唯一，不可重复 | Tab 生命周期标识 |
| `moduleId` | `string` | ✅ | 必须已注册的 ModuleDef.id | 反向查找模块 |
| `title` | `string` | ✅ | 非空，≤ 50 字符 | 显示在 Tab 栏 |
| `icon` | `string` | ✅ | 有效 Lucide 图标名 | Tab 图标 |
| `data` | `unknown` | ❌ | 任意 JSON 可序列化值 | 模块私有 payload |
| `dirty` | `boolean` | ❌ | 默认 `false` | 未保存标记 |

### 2.4 Invariant

```
∀ tab ∈ allTabs, tab.id 唯一
```

- 一个 Tab ID 只能出现一次；关闭后不可重复使用同一 ID。

---

## 3. SplitNode — 递归分屏树

### 3.1 用途

表示 WorkbenchArea 的分屏布局树。支持两种节点类型：
- **Leaf**：包含一组 Tab 的容器
- **Split**：将空间按 `row`（水平）或 `column`（垂直）方向切分为若干子节点

### 3.2 类型定义

```typescript
/** 叶子节点 — 一组 Tab 的容器 */
export interface LeafNode {
  type: 'leaf';
  /** 全局唯一 Leaf ID */
  id: string;
  /** 当前 Leaf 中的所有 Tab */
  tabs: Tab[];
  /** 当前活跃 Tab ID（tabs 为空时 null） */
  activeTabId: string | null;
}

/** 分屏节点 — 将空间沿 row/column 切分 */
export interface SplitBranch {
  type: 'split';
  /** 全局唯一 Split ID */
  id: string;
  /** 切分方向 */
  direction: 'row' | 'column';
  /** 子节点（Leaf 或 嵌套 Split） */
  children: SplitNode[];
  /** 各子节点的尺寸百分比，数组长度 === children.length，总和 100 */
  sizes: number[];
}

/** 递归分屏节点 */
export type SplitNode = LeafNode | SplitBranch;
```

### 3.3 字段约束

| 字段 | 类型 | 必填 | 约束 | 说明 |
|------|------|:----:|------|------|
| `type` | `'leaf' \| 'split'` | ✅ | 字面量联合类型 | 节点类型判别 |
| `id` | `string` | ✅ | 全局唯一 | 节点标识 |
| `tabs` | `Tab[]` | ✅（Leaf） | 可为空数组 | Leaf 专属 |
| `activeTabId` | `string \| null` | ✅（Leaf） | tabs 为空时必为 null | Leaf 专属 |
| `direction` | `'row' \| 'column'` | ✅（Split） | row=水平分屏, column=垂直分屏 | Split 专属 |
| `children` | `SplitNode[]` | ✅（Split） | 长度 ≥ 2 | Split 专属 |
| `sizes` | `number[]` | ✅（Split） | 长度 === children.length，总和 100 | Split 专属 |

### 3.4 边界约束

| 约束 | 值 | 说明 |
|------|-----|------|
| 最小 Leaf 宽度 | 300px | 小于此值禁止继续水平分屏 |
| 最小 Leaf 高度 | 200px | 小于此值禁止继续垂直分屏 |
| 最大嵌套深度 | 无硬限制 | 由最小尺寸约束间接限制 |
| 单个 TabPane 内 Tab 数量 | 无硬限制 | DOM 缓存策略建议最多 3 活跃 Leaf |

### 3.5 数据结构变更示例

```typescript
// 初始：单 Leaf 含两个 Tab
const before: SplitNode = {
  type: 'leaf',
  id: 'L1',
  tabs: [assetsTab, aiServicesTab],
  activeTabId: 'tab-ai-001',
};

// 拖拽 AI 服务 Tab 到右侧后
const after: SplitNode = {
  type: 'split',
  id: 'S1',
  direction: 'row',
  children: [
    {
      type: 'leaf',
      id: 'L1',
      tabs: [assetsTab],
      activeTabId: 'tab-assets-001',
    },
    {
      type: 'leaf',
      id: 'L2',
      tabs: [aiServicesTab],
      activeTabId: 'tab-ai-001',
    },
  ],
  sizes: [50, 50],
};
```

### 3.6 Invariants

```
I1: ∀ leaf, leaf.tabs.length > 0 ⇒ leaf.activeTabId ∈ leaf.tabs.map(t => t.id)
I2: ∀ leaf, leaf.tabs.length === 0 ⇒ leaf.activeTabId === null
I3: 最后一个 Tab 关闭 ⇒ 该 Leaf 从父 Split 中移除；root 为空 ⇒ 显示 WelcomePanel
I4: isMobile === true ⇒ root 只能是单个 LeafNode，且拖拽被禁用
I5: ∀ split, sum(split.sizes) === 100
```

---

## 4. LayoutState — 布局几何状态

### 4.1 用途

管理所有面板的尺寸、折叠状态和响应式断点。纯几何状态，不涉及 Tab 或模块逻辑。

### 4.2 类型定义

```typescript
// src/shared/stores/layoutStore.ts (扩展)

export interface LayoutState {
  // === Sidebar ===
  /** Sidebar 宽度 (px)，默认 260，范围 [200, 400] */
  sidebarWidth: number;
  /** Sidebar 是否折叠（ActivityBar 收起时） */
  sidebarCollapsed: boolean;

  // === RightPanel ===
  /** RightPanel 宽度 (px)，默认 260，范围 [200, 400] */
  rightPanelWidth: number;
  /** RightPanel 是否打开 */
  rightPanelOpen: boolean;

  // === BottomPanel ===
  /** BottomPanel 高度 (px)，默认 200，范围 [120, 600] */
  bottomPanelHeight: number;
  /** BottomPanel 是否展开 */
  bottomPanelOpen: boolean;

  // === 响应式 ===
  /** 视口宽度 < 768px */
  isMobile: boolean;
  /** 视口宽度 768px ~ 1023px */
  isTablet: boolean;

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

### 4.3 字段约束

| 字段 | 类型 | 默认值 | 范围 | 说明 |
|------|------|--------|------|------|
| `sidebarWidth` | `number` | `260` | `[200, 400]` | ResizeHandle 拖拽时 clamp |
| `sidebarCollapsed` | `boolean` | `false` | — | true → Sidebar 宽度=0 |
| `rightPanelWidth` | `number` | `260` | `[200, 400]` | ResizeHandle 拖拽时 clamp |
| `rightPanelOpen` | `boolean` | `false` | — | 默认关闭 |
| `bottomPanelHeight` | `number` | `200` | `[120, 600]` | ResizeHandle 拖拽时 clamp |
| `bottomPanelOpen` | `boolean` | `false` | — | 默认关闭 |
| `isMobile` | `boolean` | `false` | — | `< 768px` |
| `isTablet` | `boolean` | `false` | — | `768px ~ 1023px` |

### 4.4 响应式断点

| 断点 | 行为 |
|------|------|
| `≥ 1024px`（桌面） | 完整 Workbench：ActivityBar + Sidebar + WorkbenchArea + RightPanel（可选）+ BottomPanel |
| `768px ~ 1023px`（平板） | `sidebarCollapsed = true`，`rightPanelOpen = false`，`bottomPanelOpen` 可手动展开 |
| `< 768px`（移动端） | `isMobile = true`：ActivityBar 隐藏，使用 `MobileShell` 汉堡菜单 + 全屏页面栈 |

### 4.5 持久化

- **Key 前缀**：`amh.workbench.`
- **持久化字段**：`sidebarWidth`、`sidebarCollapsed`、`rightPanelWidth`、`rightPanelOpen`、`bottomPanelHeight`、`bottomPanelOpen`
- **不持久化**：`isMobile`、`isTablet`（由 `window.matchMedia` 实时计算）
- **移动端状态不持久化**：每次进入移动端使用默认全屏栈

### 4.6 Invariant

```
sidebarWidth ∈ [200, 400]
rightPanelWidth ∈ [200, 400]
bottomPanelHeight ∈ [120, 600]
```

ResizeHandle 拖拽时任何计算值必须 clamp 到上述边界。

---

## 5. PanelState — 面板 Tab 状态

### 5.1 用途

管理各面板内部的 Tab 切换状态，与 `layoutStore` 的几何状态隔离，避免 Sidebar 内 Tab 切换触发 WorkbenchArea 重渲染。

### 5.2 类型定义

```typescript
// src/shared/stores/panelStore.ts

export type BottomPanelTab = 'logs' | 'terminal' | 'output' | 'problems' | 'queue';
export type RightPanelTab = 'metadata' | 'properties' | 'tags';

export interface PanelState {
  /** 各模块在 Sidebar 中当前活跃的 sidebarTabId，key=moduleId */
  activeSidebarTabByModule: Record<string, string>;

  /** BottomPanel 当前活跃 Tab */
  activeBottomPanelTab: BottomPanelTab;

  /** RightPanel 当前活跃 Tab */
  activeRightPanelTab: RightPanelTab;

  // === Actions ===
  setActiveSidebarTab: (moduleId: string, tabId: string) => void;
  setActiveBottomPanelTab: (tab: BottomPanelTab) => void;
  setActiveRightPanelTab: (tab: RightPanelTab) => void;
}
```

### 5.3 字段约束

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `activeSidebarTabByModule` | `Record<string, string>` | `{}` | key 为 moduleId，value 为 sidebarTabId |
| `activeBottomPanelTab` | `BottomPanelTab` | `'logs'` | 底部面板默认显示日志 |
| `activeRightPanelTab` | `RightPanelTab` | `'metadata'` | 右侧面板默认显示元数据 |

### 5.4 Sidebar Tab 切换逻辑

```
当 ActivityBar 切换模块时：
  1. layoutStore.toggleSidebar() → 展开 Sidebar
  2. panelStore 检查 activeSidebarTabByModule[newModuleId]
     - 存在 → 使用已记录的 Tab
     - 不存在 → 使用该模块 sidebarTabs[0].id
```

---

## 6. DropZone — 拖拽落点九宫格

### 6.1 用途

定义 Tab 拖拽时，目标 `TabPane` 可视区域内的 9 个落点区域。每个区域对应不同的分屏/合并行为。

### 6.2 类型定义

```typescript
/** 九宫格落点区域 */
export type DropZone =
  | 'center'       // 中心 — 合并到目标 TabPane
  | 'left'         // 左 — 水平分屏，拖拽 Tab 在左
  | 'right'        // 右 — 水平分屏，拖拽 Tab 在右
  | 'up'           // 上 — 垂直分屏，拖拽 Tab 在上
  | 'down'         // 下 — 垂直分屏，拖拽 Tab 在下
  | 'topLeft'      // 左上 — 按「上」处理
  | 'topRight'     // 右上 — 按「上」处理
  | 'bottomLeft'   // 左下 — 按「下」处理
  | 'bottomRight'; // 右下 — 按「下」处理
```

### 6.3 九宫格布局

```
┌─────────┬─────────┬─────────┐
│ topLeft │   up    │ topRight│
│  分屏   │  分屏   │  分屏   │
├─────────┼─────────┼─────────┤
│  left   │ center  │  right  │
│  分屏   │  合并   │  分屏   │
├─────────┼─────────┼─────────┤
│bottomLeft│  down   │bottomRight│
│  分屏   │  分屏   │  分屏   │
└─────────┴─────────┴─────────┘
```

### 6.4 落点行为

| DropZone | 行为 | 分屏方向 |
|----------|------|----------|
| `center` | 将拖拽 Tab 合并到目标 TabPane 的 Tab 列表末尾 | 无 |
| `left` / `right` | 在目标 TabPane 的左/右侧新建 Leaf，拖拽 Tab 成为新 Leaf | `row` |
| `up` / `down` | 在目标 TabPane 的上/下方新建 Leaf，拖拽 Tab 成为新 Leaf | `column` |
| `topLeft` / `topRight` | 按 `up` 处理 | `column` |
| `bottomLeft` / `bottomRight` | 按 `down` 处理 | `column` |

### 6.5 落点计算

- 通过 `dragover` 事件的 `clientX` / `clientY` 与目标 `TabPane` 的 `getBoundingClientRect()` 计算
- 将 TabPane 可视区域按 3×3 等分，判断鼠标落入哪个格子
- 计算需 `throttle`（约 50ms）避免高频触发
- 落点区域需高亮 overlay 反馈

### 6.6 边界约束

| 约束 | 说明 |
|------|------|
| 拖拽到原容器中心 | **无操作**（Tab 已在目标 TabPane 中） |
| 目标 Leaf 宽度 < 300px | 禁止 `left` / `right` 分屏 |
| 目标 Leaf 高度 < 200px | 禁止 `up` / `down` 分屏 |
| 移动端 | 拖拽完全禁用 |
| 拖拽 Ghost | 使用 `setDragImage` 设置半透明克隆元素 |

---

## 7. Store 拆分原则（架构约束）

| Store | 职责 | 避免的问题 |
|-------|------|-----------|
| `layoutStore` | 纯几何状态（宽度/高度/折叠/响应式） | 避免拖拽 ResizeHandle 触发全树重渲染 |
| `workbenchStore` | Tab 打开/关闭/移动/分屏 | 避免面板折叠/展开影响 Tab 状态 |
| `panelStore` | 各面板当前 Tab 状态 | 避免 Sidebar 内 Tab 切换触发 WorkbenchArea 重渲染 |
| `moduleRegistryStore` | 模块注册表 | 避免模块列表变化影响布局几何状态 |

### 7.1 订阅约束

- 组件只订阅其渲染所需的 Store slice（使用 Zustand selector）
- **禁止**跨 Store 直接引用（如 `layoutStore` 不 import `workbenchStore`）
- 跨 Store 通信通过 CustomEvent 事件总线（参见 [events.md](events.md)）

---

## 8. 去重声明

经 doc-map-manager 查询验证，以下领域模型名称在项目文档索引中无冲突：

| 模型 | 查询结果 |
|------|----------|
| `ModuleDef` | ✅ 无同名定义 |
| `SidebarTabDef` | ✅ 无同名定义 |
| `Tab`（workbench Tab） | ✅ 与后端 `Tab` 概念无关（此为前端 UI Tab） |
| `SplitNode` / `LeafNode` / `SplitBranch` | ✅ 无同名定义 |
| `LayoutState` | ✅ 无同名定义（`layoutStore` 已有，但此为类型扩展） |
| `PanelState` | ✅ 无同名定义 |
| `DropZone` | ✅ 无同名定义 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本：定义 ModuleDef、Tab、SplitNode、LayoutState、PanelState、DropZone 六大领域模型 |
