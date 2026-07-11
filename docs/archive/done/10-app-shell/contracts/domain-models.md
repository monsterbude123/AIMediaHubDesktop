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
| 2026-07-07 | C13 增量：追加 §9 AppConfig 域模型（ThemeMode / SettingItemDef / AppContainerConfig / ModuleConfigContribution / AppConfig）|

---

## §9 AppConfig 域模型（C13 新增 — ADDITIVE）

> 本节是 10-app-shell 增量批次新增的类型定义，与原 §1~§6 共存。
> 原内容一字不动，本节仅追加。

### 9.1 主题与控件类型

```typescript
/** 主题模式 */
export type ThemeMode = 'light' | 'dark' | 'system';

/** 5 种设置项控件类型 */
export type SettingControlType = 'switch' | 'select' | 'slider' | 'text' | 'number';

/** 设置项分类 */
export type SettingCategory = 'appearance' | 'workbench' | 'editor' | 'extensions' | 'about';
```

### 9.2 SettingItemDef

```typescript
export interface SettingItemDef<T = unknown> {
  /** 设置项唯一 ID, 格式: 'category.key' */
  id: string;
  label: string;
  description?: string;
  control: SettingControlType;
  defaultValue: T;
  value: T;
  controlProps?: {
    options?: Array<{ value: string | number; label: string }>;
    min?: number;
    max?: number;
    step?: number;
    pattern?: string;
    maxLength?: number;
    integer?: boolean;
  };
  category: SettingCategory;
  keywords?: string[];
}
```

### 9.3 容器配置段

```typescript
export interface UIConfig {
  theme: ThemeMode;
  diagnosticModuleEnabled: boolean;
}

export interface WorkbenchConfig {
  sidebarWidth: number;       // 200-400
  bottomPanelHeight: number;  // 100-500
  mobileBreakpoint: number;   // 320-1024
}

export interface EditorConfig {
  fontSize: number;  // 10-32
}

export interface AppContainerConfig {
  ui: UIConfig;
  workbench: WorkbenchConfig;
  editor: EditorConfig;
}
```

### 9.4 模块配置贡献

```typescript
export interface ModuleConfigContribution<T = unknown> {
  moduleId: string;
  items: SettingItemDef<T>[];
}
```

### 9.5 全量 AppConfig

```typescript
export interface AppConfig {
  container: AppContainerConfig;
  contributions: Record<string, ModuleConfigContribution>;
}

---

## §C14 增量域模型（C14 Batch — ADDITIVE）

> 对应 spec §1.5/§1.6 — DropOverlay / SplitPreview / DragGhost / DropZoneThresholds
> 参考 vscode `src/vs/workbench/browser/parts/editor/editorDropOverlay.ts`
> 参考 vscode `src/vs/workbench/contrib/dnd/browser/dnd.ts`
> 全部为 ADDITIVE — 不修改 §1-§9 任何字符

### §C14.1 DropOverlayModel

```typescript
/**
 * 全屏透明覆盖层 — 拖拽期间挂载，承载 SplitPreview
 * 参考 vscode src/vs/workbench/browser/parts/editor/editorDropOverlay.ts
 */
export interface DropOverlayModel {
  /** 挂载状态（与 draggingTab 状态严格同步 — INV-DND-VSC-01） */
  visible: boolean;
  /** 目标 Leaf ID（用于 SplitPreview 定位） */
  targetLeafId: string | null;
  /** 当前 split zone */
  zone: DropZone | null;
  /** 是否被拒绝（feasibility 检查不通过） */
  denied: boolean;
  /** 目标 Leaf 的 bounding rect（用于预览矩形定位） */
  targetRect: { left: number; top: number; width: number; height: number } | null;
  /** 预览矩形位置（targetRect 的子区域） */
  previewRect: { left: number; top: number; width: number; height: number } | null;
}
```

**字段约束**:

| 字段 | 类型 | 必填 | 不变式 |
|------|------|:---:|--------|
| `visible` | `boolean` | ✓ | `visible === (draggingTab !== null)` — INV-DND-VSC-01 |
| `targetLeafId` | `string \| null` | ✓ | 拖拽悬停时非空，dragend 时清空 |
| `zone` | `DropZone \| null` | ✓ | null 表示尚未命中任何 9 宫格区域 |
| `denied` | `boolean` | ✓ | true 时 overlay 显示红色禁止标记 |
| `targetRect` | `Rect \| null` | ✓ | 来自 `useLeafRect(leafId)` |
| `previewRect` | `Rect \| null` | ✓ | `computePreviewRect(targetRect, zone)` |

---

### §C14.2 SplitPreviewModel

```typescript
/**
 * Split 实时预览矩形 — DropOverlay 内部组件
 * 颜色映射: 边缘=蓝，中心=绿（INV-DND-VSC-03）
 */
export interface SplitPreviewModel {
  position: { left: number; top: number; width: number; height: number };
  color: 'blue' | 'green';  // 边缘=blue，中心=green
  borderStyle: 'solid' | 'dashed';
  zIndex: 50;
}
```

**字段约束**:

| 字段 | 类型 | 必填 | 不变式 |
|------|------|:---:|--------|
| `position` | `Rect` | ✓ | 子区域为 `targetRect` 的 50%（边缘）或 100%（中心） |
| `color` | `'blue' \| 'green'` | ✓ | 边缘=blue，中心=green — INV-DND-VSC-03 |
| `borderStyle` | `'solid' \| 'dashed'` | ✓ | denied=true 时强制 dashed |
| `zIndex` | `50` (literal) | ✓ | 必须严格等于 50（高于 WorkbenchArea 40） |

---

### §C14.3 DragGhostModel

```typescript
export interface DragGhostModel {
  title: string;
  icon: string | null;
  opacity: number;
  hasBorder: boolean;
  hasRounded: boolean;
  hasShadow: boolean;
  offsetX: number;
  offsetY: number;
}

export const DEFAULT_GHOST_STYLE = {
  opacity: 0.85,
  offsetX: 20,
  offsetY: 20,
  hasBorder: true,
  hasRounded: true,
  hasShadow: true,
} as const;
```

**字段约束**:

| 字段 | 类型 | 默认值 | 范围 / 约束 |
|------|------|--------|------------|
| `title` | `string` | — | 非空，≤ 50 字符 |
| `icon` | `string \| null` | `null` | 有效 Lucide 图标名或 null |
| `opacity` | `number` | `0.85` | `(0, 1]` |
| `hasBorder` | `boolean` | `true` | — |
| `hasRounded` | `boolean` | `true` | — |
| `hasShadow` | `boolean` | `true` | — |
| `offsetX` | `number` | `20` | `≥ 0`（px） |
| `offsetY` | `number` | `20` | `≥ 0`（px） |

---

### §C14.4 DropZoneThresholds

```typescript
export interface DropZoneThresholds {
  colLeft: number;
  colRight: number;
  rowTop: number;
  rowBottom: number;
}

export const DEFAULT_THRESHOLDS: DropZoneThresholds = {
  colLeft: 0.25,
  colRight: 0.75,
  rowTop: 0.25,
  rowBottom: 0.75,
};
```

**字段约束**:

| 字段 | 默认值 | 范围 | 不变式 |
|------|--------|------|--------|
| `colLeft` | `0.25` | `(0, 1)` | `colLeft < colRight` — V-DND-THRESH-01 |
| `colRight` | `0.75` | `(0, 1)` | `colLeft < colRight` — V-DND-THRESH-01 |
| `rowTop` | `0.25` | `(0, 1)` | `rowTop < rowBottom` — V-DND-THRESH-01 |
| `rowBottom` | `0.75` | `(0, 1)` | `rowTop < rowBottom` — V-DND-THRESH-01 |

---

## §C14 不变式（Invariants）

| ID | 不变式 | 验证位置 |
|----|--------|---------|
| **INV-DND-VSC-01** | DropOverlay.visible 与 workbenchStore.draggingTab 严格同步 | dnd-overlay-mount.test.ts |
| **INV-DND-VSC-02** | dropend 后 DropOverlay 必须卸载且 draggingTab=null | dnd-overlay-mount.test.ts |
| **INV-DND-VSC-03** | SplitPreview 颜色：边缘=blue，中心=green；denied=true 时覆盖为 red | dnd-preview-color.test.ts |
| **INV-DND-VSC-04** | DEFAULT_GHOST_STYLE.opacity === 0.85，offsetX/offsetY === 20 | dnd-ghost-visible.test.ts |
| **INV-DND-VSC-05** | DEFAULT_THRESHOLDS 严格在 (0, 1) 范围内且单调递增 | dnd-thresholds.test.ts |

---

## §C15 增量域模型（2026-07-09 — ADDITIVE C15 Workbench 布局 4 个回归 Bug 修复）

> **变更类型**：ADDITIVE（增量）非 BREAKING（破坏性）。原 §1~§8 + §9 (C13) + §C14.1~§C14.4 全部保留，本节追加 4 个 C15 域模型 + 4 个 C15 不变式。
> **修复落地点**（仅供追踪，实现已 OK）：
> - `src/components/layout/DesktopShell.tsx` — 条件渲染顶部 global TabBar
> - `src/components/layout/TabPane.tsx` — 恢复 per-leaf WorkbenchTabBar
> - `src/components/layout/WorkbenchTabBar.tsx` — 新增 `leafScope` prop
> - `src/components/layout/SplitRoot.tsx` — wrapper 强制 flex 容器 + SplitResizeHandle 缓存容器尺寸

### §C15.1 WorkbenchTabBarScope — per-leaf TabBar 渲染作用域

> **触发原因**：C15-1 + C15-4 修复。TabPane 内部渲染 TabBar 时，需限定为该 Leaf 的 tabs 列表；drop target 也固定为该 leafId（避免 drop 到其他 leaf）。
> **C15-1 修复后调整**：TabPane 仅在 `root.type === 'split'` 时渲染 per-leaf TabBar；`root.type === 'leaf'` 时不渲染（避免单 leaf 模式顶部 global + per-leaf 双行重复）。

```typescript
/**
 * WorkbenchTabBar 的 per-leaf 渲染作用域
 * - 不传 = 顶部 global TabBar（现有行为，跨所有 leaf 渲染）
 * - 传入 = per-leaf TabBar（仅渲染该 leaf 的 tabs，drop target 固定为 leafId）
 */
export interface WorkbenchTabBarScope {
  /** 该 TabBar 所属 Leaf 的 ID */
  leafId: string;
  /** 该 Leaf 的 Tab 列表（与 leaf.tabs 引用一致） */
  tabs: Tab[];
}
```

**字段约束**：

| 字段 | 类型 | 必填 | 约束 |
|------|------|:----:|------|
| `leafId` | `string` | ✅ | 必须为 `workbenchStore.root` 树中已存在的 Leaf ID（与 `LeafNode.id` 类型相同，nanoid 生成） |
| `tabs` | `Tab[]` | ✅ | 必须为该 leaf 的 `tabs` 数组（不传空数组：`tabs=[]` 时 TabBar 不渲染，遵守 `if (tabs.length === 0) return null`） |

**与现有类型的关系**：
- `WorkbenchTabBarProps.leafScope?: WorkbenchTabBarScope` — 新增 optional prop，**向后兼容**（不传 = 现有全局行为）
- `Tab` — 引用 §2 `Tab` 域模型（`{ id, moduleId, title, icon, dirty?, data? }`）
- `LeafNode.id` — 引用 §3 `LeafNode` 域模型的 `id` 字段

**消费点**（实现侧，供追踪）：
- `WorkbenchTabBar.tsx` L42: `if (leafScope) { return leafScope.tabs.map(t => ({ ...t, leafId: leafScope.leafId })) }`
- `WorkbenchTabBar.tsx` L259-269: Plan A + Plan B 落点的 `targetLeafId` 优先取 `leafScope?.leafId ?? activeLeafId`

### §C15.2 SplitContainerCache — SplitResizeHandle 拖动期间容器尺寸缓存

> **触发原因**：C15-2 修复。SplitResizeHandle mousedown 一次性锁定 split 容器并缓存尺寸到 ref，mousemove 期间不再读 DOM（避免 reflow 抖动）。

```typescript
/**
 * SplitResizeHandle 的容器尺寸缓存
 * - mousedown 时填充，mousemove 期间只读不更新
 * - mouseup 不修改（拖拽结束即释放，draggingRef 重置）
 */
export interface SplitContainerCache {
  /** split 容器的 parentElement（handle 直接父元素），锁定后整个拖拽期间不变 */
  container: HTMLElement | null;
  /** split 容器的 clientWidth（horizontal split）或 clientHeight（vertical split）缓存值 */
  containerSize: number;
  /** 拖拽中标记：false = 放弃拖拽（容器找不到或 size <= 0） */
  dragging: boolean;
}
```

**字段约束**：

| 字段 | 类型 | 必填 | 约束 |
|------|------|:----:|------|
| `container` | `HTMLElement \| null` | ✅ | mousedown 时取 `e.currentTarget.parentElement`；**禁止**用 `ev.target.closest(...)` 在 mousemove 期间重解析（ev.target 可能切到子元素导致 closest 找错容器） |
| `containerSize` | `number` | ✅ | `> 0` 才允许拖拽（`size <= 0` → 放弃）；单位 px，**必须**在 mousedown 时一次性读 DOM 并缓存 |
| `dragging` | `boolean` | ✅ | mousedown 时设置：`(container && containerSize > 0) ? true : false`；mouseup 时重置为 `false` |

**消费点**（实现侧，供追踪）：
- `SplitRoot.tsx` L84-86: `containerSizeRef` / `draggingRef` 类型即此结构
- `SplitRoot.tsx` L97-110: mousedown 填充
- `SplitRoot.tsx` L111-136: mousemove RAF 只读 ref
- `SplitRoot.tsx` L138-157: mouseup 归一化 + 重置 dragging

**禁止行为**：
- ❌ 禁止在 mousemove 期间调用 `container.clientWidth` / `container.clientHeight`（触发 DOM reflow）
- ❌ 禁止用 `ev.target.closest('.flex')` 找容器（mousemove 期间 ev.target 可能已切到子元素）
- ❌ 禁止在 size <= 0 时用硬编码 fallback（如 `?? 800`），直接放弃拖拽

### §C15.3 FlexContainerHint — SplitRoot wrapper 强制 flex 容器约束

> **触发原因**：C15-3 修复。SplitRoot 渲染 Split 时，child wrapper div 必须是 flex 容器（否则 TabPane 的 `flex-1` 失效，嵌套分屏黑屏）。

```typescript
/**
 * SplitRoot 渲染 SplitBranch 时 child wrapper div 的强制 className
 * - 修复前：仅 `overflow-hidden`（无 flex，TabPane flex-1 失效）
 * - 修复后：`flex flex-col overflow-hidden`（强 flex 容器，flex-1 生效）
 *
 * 注意：direction === 'row' 时是 split 自身；child wrapper 是 `flex` + 方向与父 split 匹配
 *       - row split 的 child wrapper 仍是 `flex flex-col`（child 内部自行判断 row/column）
 *       - 实际实现: `className="flex flex-col overflow-hidden"`（column direction by default）
 */
export type FlexContainerClassName = 'flex flex-col overflow-hidden';

/**
 * 强制断言：SplitRoot 渲染的 wrapper div 必须满足 FlexContainerClassName
 * - 通过 contract test 强制（SplitRoot.test.tsx）
 * - 通过 invariant INV-LAYOUT-01 验证
 */
```

**验证**（contract test）：
```typescript
// SplitRoot.test.tsx — C15-3 验证
it('split wrapper divs 是 flex 容器（保证嵌套 split 的 TabPane flex-1 生效）', () => {
  const split: SplitBranch = { /* ... */ };
  const { container } = render(<SplitRoot node={split} />);
  const wrapperDivs = Array.from(container.firstChild!.children).filter(
    (child): child is HTMLElement =>
      child.tagName === 'DIV' && child.getAttribute('role') !== 'separator'
  );
  wrapperDivs.forEach((wrapper) => {
    expect(wrapper).toHaveClass('flex'); // ← C15-3 强校验
  });
});
```

### §C15.4 GlobalTabBarCondition — DesktopShell 顶部 global TabBar 条件渲染契约

> **触发原因**：C15-1 修复。DesktopShell 顶部 global TabBar 只在 `root.type === 'leaf'` 时挂载，split 模式下依赖每个 TabPane 自带的 per-leaf TabBar。

```typescript
/**
 * DesktopShell 顶部 global TabBar 渲染条件
 * - root.type === 'leaf' → 顶部 global <WorkbenchTabBar /> 挂载
 * - root.type === 'split' → 顶部 global <WorkbenchTabBar /> 不挂载
 *
 * 实现位置: DesktopShell.tsx L65-69
 *   {rootType === 'leaf' && (
 *     <Suspense fallback={<div className="h-9 ..." />}>
 *       <WorkbenchTabBar />
 *     </Suspense>
 *   )}
 */
export type GlobalTabBarMountCondition = (rootType: 'leaf' | 'split') => boolean;

/** 默认实现：仅 leaf 模式挂载 */
export const defaultGlobalTabBarCondition: GlobalTabBarMountCondition = (rootType) => rootType === 'leaf';
```

**约束**：
- DesktopShell 订阅 `useWorkbenchStore((s) => s.root.type)`（已在 C14 实现中订阅）
- 切换 root.type 时必须 re-render DesktopShell（Zustand 精确订阅保证）
- split 模式下顶部必须**完全不挂载**（不是 `display: none`），保证不参与 DOM reflow

**消费点**（实现侧）：
- `DesktopShell.tsx` L31-32: `const rootType = useWorkbenchStore((s) => s.root.type)`
- `DesktopShell.tsx` L65-69: 条件渲染

## §C15 不变式（Invariants）

| ID | 不变式 | 验证位置 |
|----|--------|---------|
| **INV-LAYOUT-01** | SplitRoot 渲染 Split 时所有 child wrapper div 必须含 class `flex` | `src/components/layout/__tests__/SplitRoot.test.tsx` "split wrapper divs 是 flex 容器" |
| **INV-LAYOUT-02** | SplitResizeHandle mousedown 必须缓存 `clientWidth/Height`；mousemove 期间不调用 `container.clientWidth/clientHeight` | `src/components/layout/__tests__/SplitRoot.test.tsx` "mousedown 缓存 clientWidth=800" + "拖动期间不归一化" |
| **INV-LAYOUT-03** | TabPane 仅在 `root.type === 'split'` 时渲染 per-leaf `<WorkbenchTabBar leafScope={...} />`；`root.type === 'leaf'` 时不渲染（避免单 leaf 模式顶部 global + per-leaf 双行重复）| `src/components/layout/__tests__/TabPane.test.tsx` "单 leaf 模式: TabPane 不渲染 per-leaf bar" + "split 模式: TabPane 渲染 per-leaf bar" |
| **INV-LAYOUT-04** | DesktopShell 顶部 global `<WorkbenchTabBar />` 只在 `root.type === 'leaf'` 时挂载 | `src/components/layout/__tests__/DesktopShell.test.tsx`（新增）"root.type === 'leaf' → 顶部 global TabBar 挂载" / "root.type === 'split' → 不挂载" |
```
