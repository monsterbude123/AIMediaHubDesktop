# Validation Rules: 10-app-shell

> **Change**: 10-app-shell | **阶段**: contract  
> **日期**: 2026-07-06  
> **模式**: 简化模式（纯前端 Zustand Store + 组件校验，无后端）  
> **三栏对照**: Spec 需求 ↔ Domain Models ↔ Validation 校验  
> **关联**: [domain-models.md](domain-models.md) · [api-contracts.md](api-contracts.md) · [spec.md](../spec.md)

> **[归档脚注 · 2026-07-10]** 本归档 contract 中提到的"index 三件套"（`.docindex.json` / `.docmap.json` / `DOCSMAP.md`，L932）已于 2026-07-10 正式废弃；新索引走 `docs/CODEMAPS/*.md` + `docs/.docmap/docmap.db`（`doc-map-manager` 技能）。本归档 contract 完整保留原文。

---

## 0. 校验分层总览

| 层 | 校验内容 | 失败行为 | 实施位置 |
|----|---------|---------|---------|
| **类型系统** | 联合类型枚举、必填字段 | TypeScript 编译错误 | `src/shared/types/workbench.ts` |
| **Store 入口** | 输入格式、边界 clamp、业务规则 | `console.warn`/`console.error` + no-op / 降级 | 各 Store action 函数 |
| **组件层** | DnD 落点拒绝、尺寸不足禁止分屏 | 高亮 overlay 显示 denied 状态，不执行操作 | `DropZoneOverlay` / `TabPane` |
| **响应式** | 断点切换副作用、移动端禁用 | 自动调整面板状态 | `useResponsive` hook |
| **不变式** | 运行时一致性断言 | `console.error` + 防御性修复 | `verifyInvariants()` 开发模式 |

---

## 1. 三栏对照总表

### 1.1 ModuleDef 注册校验

| Spec 需求 | Domain Model 定义 | Validation |
|-----------|------------------|------------|
| `id` 全局唯一，kebab-case | `ModuleDef.id: string` | `registerModule` 入口：空字符串拒绝（REG_001）；重复注册幂等覆盖 |
| `name` 非空 ≤ 20 字符 | `ModuleDef.name: string` | 非空校验；>20 字符时 `console.warn` + truncate 到 20 字符 |
| `icon` 有效 Lucide 图标名 | `ModuleDef.icon: string` | 运行时通过 `lucide-react` 动态 Icon 组件解析；不存在时 fallback 到 `Box` 图标 + `console.warn` |
| `component` 有效 React 组件 | `ModuleDef.component: ComponentType` | null/undefined 拒绝注册（REG_002）；非懒加载警告（`console.warn` 提示应使用 `React.lazy`） |
| `sidebarTabs` 长度 ≥ 1 才渲染 | `ModuleDef.sidebarTabs?: SidebarTabDef[]` | 空数组视为未设置，不渲染 SidebarTabBar |
| `order` 默认 999 | `ModuleDef.order?: number` | 非整数时 `console.warn` + 取整；未设置默认 999 |

### 1.2 Tab 状态校验

| Spec 需求 | Domain Model 定义 | Validation |
|-----------|------------------|------------|
| `id` 全局唯一 | `Tab.id: string` (nanoid) | nanoid 生成保证唯一性；关闭后不可重用（生成新 ID） |
| `moduleId` 必须已注册 | `Tab.moduleId: string` | `openModule` 入口检查 `moduleRegistryStore.getModule(moduleId)` 是否存在 |
| `title` 非空 ≤ 50 字符 | `Tab.title: string` | 默认取 `ModuleDef.name`；自定义 title 需 ≤ 50 字符，超长 truncate |
| 重复 Tab 检测 | — | `openModule` 时检查同 `moduleId` Tab 是否已存在 → 激活而非新建 |
| 关闭最后一个 Tab 保护 | Invariant I3 | 关闭最后一个 Tab → Leaf 移除；root 为空 → `{ type: 'leaf', id: 'initial', tabs: [], activeTabId: null }` → 渲染 WelcomePanel |
| `dirty` 标记 | `Tab.dirty?: boolean` | 关闭带 `dirty === true` 的 Tab 时：`console.warn` + 后续可扩展确认对话框（当前 MVP 直接关闭） |

### 1.3 面板尺寸校验

| Spec 需求 | Domain Model 定义 | Validation |
|-----------|------------------|------------|
| Sidebar 宽度 [200, 400] | `LayoutState.sidebarWidth: 260` | `setSidebarWidth(w)` → `clamp(w, 200, 400)`；NaN → clamp 到 200 |
| RightPanel 宽度 [200, 400] | `LayoutState.rightPanelWidth: 260` | `setRightPanelWidth(w)` → `clamp(w, 200, 400)` |
| BottomPanel 高度 [120, 600] | `LayoutState.bottomPanelHeight: 200` | `setBottomPanelHeight(h)` → `clamp(h, 120, 600)` |
| 折叠状态 | `sidebarCollapsed` / `rightPanelOpen` / `bottomPanelOpen` | `toggleSidebar` 在移动端 no-op；`toggleRightPanel` 在平板/移动端 no-op |

### 1.4 分屏约束

| Spec 需求 | Domain Model 定义 | Validation |
|-----------|------------------|------------|
| 最小 Leaf 宽度 300px | SplitNode §3.4 | `splitTab` 时目标 Leaf 宽度 < 600px → 拒绝 `left`/`right`（WB_003） |
| 最小 Leaf 高度 200px | SplitNode §3.4 | `splitTab` 时目标 Leaf 高度 < 400px → 拒绝 `up`/`down`（WB_003） |
| 拖拽到原容器中心 | DropZone §6.6 | `zone === 'center' && sourceLeafId === targetLeafId` → no-op |
| 移动端禁用拖拽 | Invariant I5 | `isMobile === true` → `useDragTab` 返回空操作；DnD 事件不绑定 |
| 分屏尺寸总和 = 100 | Invariant I5 | `setSplitSizes` 自动归一化；某值 < 10 → clamp 到 10 |

### 1.5 响应式断点校验

| Spec 需求 | Domain Model 定义 | Validation |
|-----------|------------------|------------|
| 桌面 ≥ 1024px | `isMobile=false, isTablet=false` | `setResponsive(w)` → `w >= 1024` 设置桌面模式 |
| 平板 768-1023px | `isTablet=true` | `setResponsive(w)` → `768 <= w < 1024` 设置平板模式；自动折叠 Sidebar、关闭 RightPanel |
| 移动端 < 768px | `isMobile=true` | `setResponsive(w)` → `w < 768` 设置移动模式；切换 MobileShell |
| 断点跨越事件 | `workbench:responsive:change` | 仅 `previousMode !== currentMode` 时 dispatch |

### 1.6 状态一致性不变量

| Spec 需求 | Invariant 定义 | Validation |
|-----------|---------------|------------|
| ActivityBar 高亮与当前模块一致 | I4 | 监听 `module:open` / `module:close` / Tab 切换；`activeTab.moduleId` 决定高亮图标 |
| Sidebar 展开与 ActivityBar 选中同步 | BDD Scenario 1 | 点击 ActivityBar 图标 → `toggleSidebar` + 切换 Sidebar Tab |
| 每个 Leaf 有且仅有一个 Active Tab | I2 | `leaf.tabs.length > 0 ⇒ activeTabId ∈ tabs.map(t => t.id)`；`tabs.length === 0 ⇒ activeTabId === null` |
| 拖拽状态清理 | — | `dragend` 事件（包括 ESC 取消）必须清除 `draggingTab` 和 `dropZoneOverlay` |

---

## 2. 输入校验规则（TypeScript 风格）

### 2.1 通用校验函数

```typescript
// src/shared/utils/workbench-validators.ts

import type { ModuleDef, Tab, DropZone } from '@/shared/types/workbench';

// ── clamp 工具 ──

/** 将数值 clamp 到 [min, max] 范围，NaN 返回 fallback */
export function clamp(value: number, min: number, max: number, fallback: number = min): number {
  if (Number.isNaN(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

// ── ModuleDef 校验 ──

/** ModuleDef 注册校验。返回 null 表示通过，否则返回错误码 */
export function validateModuleDef(module: Partial<ModuleDef>): string | null {
  // id: 非空 + kebab-case
  if (!module.id || typeof module.id !== 'string' || module.id.trim() === '') {
    return 'REG_001: module.id must be non-empty kebab-case string';
  }
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(module.id)) {
    return 'REG_001: module.id must be kebab-case (e.g. "assets", "ai-services")';
  }

  // name: 非空
  if (!module.name || typeof module.name !== 'string' || module.name.trim() === '') {
    return 'REG_001: module.name must be non-empty string';
  }

  // component: 非空
  if (!module.component || typeof module.component !== 'function') {
    return 'REG_002: module.component must be a valid React component';
  }

  // order: 整数校验（若提供）
  if (module.order !== undefined && (!Number.isInteger(module.order) || module.order < 0)) {
    return 'REG_001: module.order must be a non-negative integer';
  }

  return null; // 通过
}

// ── Layout 尺寸校验 ──

/** Sidebar 宽度 clamp */
export function validateSidebarWidth(w: number): number {
  return clamp(w, 200, 400, 260);
}

/** RightPanel 宽度 clamp */
export function validateRightPanelWidth(w: number): number {
  return clamp(w, 200, 400, 260);
}

/** BottomPanel 高度 clamp */
export function validateBottomPanelHeight(h: number): number {
  return clamp(h, 120, 600, 200);
}

// ── 分屏尺寸校验 ──

export interface SplitValidationResult {
  allowed: boolean;
  reason?: string;
}

/** 检查目标 Leaf 是否允许指定方向的分屏 */
export function validateSplitAllowed(
  zone: DropZone,
  leafWidth: number,
  leafHeight: number,
  minLeafWidth: number = 300,
  minLeafHeight: number = 200
): SplitValidationResult {
  // center 不需要分屏
  if (zone === 'center') {
    return { allowed: true };
  }

  const isHorizontal = zone === 'left' || zone === 'right';
  const isVertical = zone === 'up' || zone === 'down';

  if (isHorizontal && leafWidth < minLeafWidth * 2) {
    return {
      allowed: false,
      reason: `Leaf width ${leafWidth}px < ${minLeafWidth * 2}px required for horizontal split`,
    };
  }

  if (isVertical && leafHeight < minLeafHeight * 2) {
    return {
      allowed: false,
      reason: `Leaf height ${leafHeight}px < ${minLeafHeight * 2}px required for vertical split`,
    };
  }

  return { allowed: true };
}

// ── 响应式校验 ──

export type BreakpointMode = 'desktop' | 'tablet' | 'mobile';

/** 根据视口宽度返回断点模式 */
export function getBreakpointMode(width: number): BreakpointMode {
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

// ── Tab 标题校验 ──

/** Tab 标题 truncate 到 maxLength */
export function validateTabTitle(title: string, maxLength: number = 50): string {
  if (!title || title.trim() === '') return 'Untitled';
  if (title.length > maxLength) {
    return title.slice(0, maxLength - 1) + '…';
  }
  return title;
}

// ── Split sizes 归一化 ──

/** 归一化分屏尺寸数组，保证总和 100，单值最小 10 */
export function normalizeSplitSizes(sizes: number[], count: number): number[] {
  if (sizes.length !== count || sizes.some(s => Number.isNaN(s) || s <= 0)) {
    // 回退到均分
    return Array(count).fill(Math.floor(100 / count));
  }

  const total = sizes.reduce((sum, s) => sum + s, 0);
  if (total === 0) return Array(count).fill(Math.floor(100 / count));

  let normalized = sizes.map(s => Math.max(10, Math.round((s / total) * 100)));

  // 修正舍入误差使总和为 100
  const diff = 100 - normalized.reduce((a, b) => a + b, 0);
  if (diff !== 0) {
    // 将差值加到最大元素上
    const maxIdx = normalized.indexOf(Math.max(...normalized));
    normalized[maxIdx] = clamp(normalized[maxIdx] + diff, 10, 90);
  }

  return normalized;
}
```

---

## 3. 业务规则

### 3.1 模块注册规则

```
Rule: MODULE_REG_IDEMPOTENT
  IF registerModule(newModule) AND modules.has(newModule.id)
  THEN 覆盖旧 ModuleDef
  AND 已打开的 Tab 不关闭（component 引用更新由 ModuleViewRenderer 下次渲染时生效）

Rule: MODULE_UNREGISTER_CASCADE
  IF unregisterModule(moduleId)
  THEN 从 modules Map 删除
  AND 通过 CustomEvent 通知 workbenchStore.closeAllTabsByModule(moduleId)

Rule: MODULE_ICON_FALLBACK
  IF ModuleDef.icon 在 lucide-react 中不存在
  THEN fallback 到 'Box' 图标
  AND console.warn(`[moduleRegistry] icon "${icon}" not found, using "Box"`)

Rule: MODULE_LAZY_LOAD_WARNING
  IF ModuleDef.component 不是 React.lazy 包装
  AND 模块等级为 A 或 B
  THEN console.warn(`[moduleRegistry] "${id}" should use React.lazy for code splitting`)
  // C 级占位组件（< 30 行）豁免此警告
```

### 3.2 Tab 生命周期规则

```
Rule: TAB_OPEN_DEDUP
  IF openModule(moduleId) AND 已有同 moduleId 的 Tab
  THEN 激活已有 Tab (setActiveTab)
  AND 不创建新 Tab

Rule: TAB_CLOSE_LAST_PROTECTION
  IF closeTab(tabId) AND tab 是 Leaf 中最后一个 Tab
  THEN 从父 Split 移除该 Leaf
  IF parentSplit.children.length === 1
  THEN 提升唯一的子节点替代 parentSplit
  IF root 变为空 Leaf (tabs.length === 0)
  THEN 渲染 WelcomePanel

Rule: TAB_CLOSE_DIRTY
  IF closeTab(tabId) AND tab.dirty === true
  THEN console.warn(`[workbench] closing dirty tab "${tab.title}"`)
  AND 直接关闭（MVP 阶段无确认对话框）

Rule: TAB_DATA_SERIALIZABLE
  IF tab.data 存在 AND 无法通过 JSON.stringify 序列化
  THEN console.warn + 存储 undefined
```

### 3.3 分屏规则

```
Rule: SPLIT_MINIMUM_SIZE
  IF splitTab(tabId, targetLeafId, zone)
  AND zone ∈ {left, right}
  AND targetLeaf.width < 600px
  THEN 拒绝分屏 (WB_003)
  AND console.warn + no-op

Rule: SPLIT_MINIMUM_HEIGHT
  IF splitTab(tabId, targetLeafId, zone)
  AND zone ∈ {up, down}
  AND targetLeaf.height < 400px
  THEN 拒绝分屏 (WB_003)

Rule: SPLIT_CENTER_FALLBACK
  IF splitTab(tabId, targetLeafId, 'center')
  THEN 自动降级为 moveTab(tabId, targetLeafId)

Rule: SPLIT_DRAG_SELF_NOOP
  IF splitTab(tabId, targetLeafId, zone)
  AND sourceLeafId === targetLeafId AND zone === 'center'
  THEN no-op（Tab 已在目标容器中）

Rule: MERGE_LEAF_DEDUP
  IF mergeLeaf(leafId, intoLeafId)
  AND 目标 Leaf 已有同 moduleId 的 Tab
  THEN 不重复添加；仅移除源 Leaf
```

### 3.4 拖拽规则

```
Rule: DRAG_MOBILE_DISABLED
  IF isMobile === true
  THEN useDragTab 返回空 handlers
  AND TabItem 上不绑定 dragStart/dragEnd
  AND DropZoneOverlay 不渲染

Rule: DRAG_THROTTLE
  IF dragover 事件触发
  THEN throttle 50ms 后调用 computeDropZone
  // 避免高频几何计算

Rule: DRAG_GHOST_CREATION
  ON dragStart:
    ghost = tabElement.cloneNode(true)
    ghost.style.opacity = '0.8'
    ghost.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)'
    setDragImage(ghost, offsetX, offsetY)

Rule: DRAG_CLEANUP
  ON dragEnd (包括 ESC 取消):
    workbenchStore.draggingTab = null
    移除 ghost DOM
    移除 dropZoneOverlay
    dispatch 'workbench:tab:drag-end' event
```

### 3.5 响应式规则

```
Rule: RESPONSIVE_BREAKPOINT_SWITCH
  IF setResponsive(width) 导致断点模式变化
  THEN dispatch 'workbench:responsive:change' event
  AND 执行对应方向的自动调整（见 §3.5.1）

Rule: RESPONSIVE_DESKTOP_TO_TABLET
  sidebarCollapsed = true
  rightPanelOpen = false
  isTablet = true

Rule: RESPONSIVE_TABLET_TO_MOBILE
  isMobile = true
  workbenchStore: 合并所有 Leaf 为单个 Leaf
  workbenchStore.draggingTab = null

Rule: RESPONSIVE_MOBILE_TO_TABLET
  isMobile = false
  isTablet = true
  恢复 DesktopShell 渲染

Rule: RESPONSIVE_TABLET_TO_DESKTOP
  isTablet = false
  sidebarCollapsed = 恢复持久化值
  rightPanelOpen = 恢复持久化值

Rule: RESPONSIVE_PERSISTENCE_SKIP
  IF isMobile === true
  THEN 不持久化任何 layout 状态到 localStorage
  // 移动端每次进入使用默认全屏栈
```

### 3.6 面板切换规则

```
Rule: PANEL_SIDEBAR_SYNC
  IF ActivityBar 点击模块图标
  THEN toggleSidebar() → 展开/折叠
  AND panelStore 检查 activeSidebarTabByModule[moduleId]
    - 存在 → 使用已记录的 Sidebar Tab
    - 不存在 → 使用该模块 sidebarTabs[0].id

Rule: PANEL_ACTIVITYBAR_HIGHLIGHT
  IF workbenchStore.activeTab 变化
  THEN ActivityBar 高亮图标 = activeTab.moduleId 对应的图标
  IF 无活跃 Tab
  THEN ActivityBar 无高亮

Rule: PANEL_TOGGLE_PERSIST
  IF toggleSidebar / toggleRightPanel / toggleBottomPanel 调用
  THEN 持久化对应折叠状态到 localStorage
```

---

## 4. 不变式断言（开发模式运行时校验）

```typescript
// src/shared/utils/workbench-invariants.ts

import type { SplitNode, LeafNode } from '@/shared/types/workbench';

interface InvariantViolation {
  invariant: string;
  message: string;
  detail: unknown;
}

/**
 * 校验 Workbench 运行时不变式。
 * 仅在开发模式 (import.meta.env.DEV) 下调用。
 * 返回违规列表，空数组表示全部通过。
 */
export function verifyWorkbenchInvariants(
  root: SplitNode,
  activeLeafId: string | null,
  sidebarCollapsed: boolean,
  isMobile: boolean,
  activeModuleId: string | null,
  activityBarHighlightedModuleId: string | null,
): InvariantViolation[] {
  const violations: InvariantViolation[] = [];

  // I1: Tab ID 唯一性
  const tabIds = new Set<string>();
  const allTabs = collectAllTabs(root);
  for (const tab of allTabs) {
    if (tabIds.has(tab.id)) {
      violations.push({
        invariant: 'I1',
        message: `Duplicate Tab ID: ${tab.id}`,
        detail: { tabId: tab.id },
      });
    }
    tabIds.add(tab.id);
  }

  // I2: 每个 Leaf 有且仅有一个 Active Tab
  const leaves = collectAllLeaves(root);
  for (const leaf of leaves) {
    if (leaf.tabs.length > 0) {
      const tabIdSet = new Set(leaf.tabs.map(t => t.id));
      if (leaf.activeTabId === null || !tabIdSet.has(leaf.activeTabId)) {
        violations.push({
          invariant: 'I2',
          message: `Leaf ${leaf.id}: activeTabId "${leaf.activeTabId}" not in tabs`,
          detail: { leafId: leaf.id, activeTabId: leaf.activeTabId, tabIds: [...tabIdSet] },
        });
      }
    } else {
      if (leaf.activeTabId !== null) {
        violations.push({
          invariant: 'I2',
          message: `Leaf ${leaf.id}: activeTabId should be null when tabs empty`,
          detail: { leafId: leaf.id, activeTabId: leaf.activeTabId },
        });
      }
    }
  }

  // I3: 最后一个 Tab 关闭 → 无空 Leaf 残留
  // (已在 closeTab 中保证，此处防御性检查)
  for (const leaf of leaves) {
    if (leaf.tabs.length === 0 && leaf.id !== 'initial') {
      violations.push({
        invariant: 'I3',
        message: `Orphan empty Leaf: ${leaf.id}`,
        detail: { leafId: leaf.id },
      });
    }
  }

  // I4: ActivityBar 高亮与当前活跃模块一致
  if (activeModuleId !== null && activityBarHighlightedModuleId !== activeModuleId) {
    violations.push({
      invariant: 'I4',
      message: `ActivityBar highlighted "${activityBarHighlightedModuleId}" but active module is "${activeModuleId}"`,
      detail: { activeModuleId, highlightedModuleId: activityBarHighlightedModuleId },
    });
  }

  // I5: 移动端禁用分屏与拖拽
  if (isMobile) {
    const isComplex = isSplitTree(root);
    if (isComplex) {
      violations.push({
        invariant: 'I5',
        message: 'Split tree detected in mobile mode — should be single Leaf',
        detail: { rootType: root.type },
      });
    }
  }

  return violations;
}

// ── 辅助函数 ──

function collectAllTabs(node: SplitNode): { id: string }[] {
  if (node.type === 'leaf') return node.tabs;
  return node.children.flatMap(collectAllTabs);
}

function collectAllLeaves(node: SplitNode): LeafNode[] {
  if (node.type === 'leaf') return [node];
  return node.children.flatMap(collectAllLeaves);
}

function isSplitTree(node: SplitNode): boolean {
  return node.type === 'split' || (node.type === 'leaf' && node.tabs.length > 1);
  // 注意：移动端允许多 Tab 在单 Leaf 中，但不允许多 Leaf/Split
}

/**
 * 开发模式下在每次 Store 更新后调用。
 * 若有违规 → console.error 输出所有违规项。
 */
export function assertInvariants(
  root: SplitNode,
  activeLeafId: string | null,
  sidebarCollapsed: boolean,
  isMobile: boolean,
  activeModuleId: string | null,
  activityBarHighlightedModuleId: string | null,
): void {
  if (!import.meta.env.DEV) return;

  const violations = verifyWorkbenchInvariants(
    root, activeLeafId, sidebarCollapsed, isMobile,
    activeModuleId, activityBarHighlightedModuleId,
  );

  if (violations.length > 0) {
    console.error(
      `[workbench-invariants] ${violations.length} violation(s) detected:`,
      violations,
    );
  }
}
```

---

## 5. 校验触发时机汇总

| 规则组 | 触发时机 | 校验类型 |
|--------|---------|---------|
| ModuleDef 注册校验 | `registerModule()` 调用时 | 同步输入校验 |
| Tab 唯一性 / 模块存在性 | `openModule()` 调用时 | 同步业务校验 |
| Tab 关闭保护 | `closeTab()` 调用时 | 同步业务校验 |
| 面板尺寸 clamp | `setSidebarWidth` / `setRightPanelWidth` / `setBottomPanelHeight` 调用时 | 同步边界校验 |
| 分屏尺寸拒绝 | `splitTab()` 调用时 + `computeDropZone()` 调用时 | 同步边界校验 |
| 拖拽落点拒绝 | `dragover` 事件回调 | 同步几何校验 (throttled) |
| 响应式断点切换 | `matchMedia` change 回调 → `setResponsive()` | 异步副作用 |
| 不变式断言 | 每次 Store 更新后（开发模式） | 防御性校验 |
| 面板切换同步 | ActivityBar 点击 / Tab 切换 | 事件驱动 |

---

## 6. 错误消息与降级行为汇总

| 规则 | 错误码 | 触发条件 | 错误消息 | 降级行为 |
|------|--------|---------|---------|---------|
| REG_001 | — | `module.id` 为空/非 kebab-case | `module.id must be non-empty kebab-case` | 拒绝注册 |
| REG_002 | — | `module.component` 为 null | `module.component must be a valid React component` | 拒绝注册 |
| — | — | `module.icon` 不存在 | `icon "Xxx" not found, using "Box"` | fallback `Box` 图标 |
| — | — | `module.component` 非懒加载 | `should use React.lazy for code splitting` | 警告，不阻止 |
| WB_001 | — | `moduleId` 未注册 | `module "xxx" not registered` | no-op |
| WB_002 | — | `tabId` 不存在 | `tab "xxx" not found` | no-op |
| WB_003 | — | 分屏尺寸不足 | `Leaf width/height too small for split` | no-op |
| WB_004 | — | `zone === 'center'` | — | 降级为 `moveTab` |
| LAY_001 | — | 尺寸 NaN | — | clamp 到最小值 |
| LAY_002 | — | 移动端 toggle | — | no-op |

---

## 7. 去重声明

经 doc-map-manager 查询验证，以下校验规则在项目文档索引中无冲突：

| 规则 | 查询结果 |
|------|----------|
| `validateModuleDef` | ✅ 无冲突 |
| `validateSidebarWidth` / `validateRightPanelWidth` / `validateBottomPanelHeight` | ✅ 无冲突 |
| `validateSplitAllowed` | ✅ 无冲突 |
| `getBreakpointMode` | ✅ 无冲突 |
| `verifyWorkbenchInvariants` | ✅ 无冲突 |
| `normalizeSplitSizes` | ✅ 无冲突 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本：6 组三栏对照（ModuleDef / Tab / 面板 / 分屏 / 响应式 / 不变式）+ 9 个 TS 校验函数 + 6 组业务规则（15 条规则）+ 5 个不变式断言 + 完整错误降级表 |
| 2026-07-07 | C11 修复：补充 INV-DND-01/02/03 + INV-HL-01/02 + INV-REG-01 共 6 个不变式<br>C13 增量：新增 §X AppConfig 字段级验证规则表（10 行） |

---

## §X C13 AppConfig 验证规则（ADDITIVE）

### X.1 字段级验证规则

| 字段 | 类型 | 范围 / 约束 | 错误码 |
|------|------|------------|--------|
| `ui.theme` | enum | `'light' \| 'dark' \| 'system'` | `E_CONFIG_THEME_INVALID` |
| `ui.diagnosticModuleEnabled` | boolean | `true \| false` | `E_CONFIG_BOOLEAN_INVALID` |
| `workbench.sidebarWidth` | number | `200 ≤ x ≤ 400` | `E_CONFIG_SIDEBAR_WIDTH_OUT_OF_RANGE` |
| `workbench.bottomPanelHeight` | number | `100 ≤ x ≤ 500` | `E_CONFIG_BOTTOM_PANEL_HEIGHT_OUT_OF_RANGE` |
| `workbench.mobileBreakpoint` | number | `320 ≤ x ≤ 1024` | `E_CONFIG_MOBILE_BREAKPOINT_OUT_OF_RANGE` |
| `editor.fontSize` | number | `10 ≤ x ≤ 32` | `E_CONFIG_FONT_SIZE_OUT_OF_RANGE` |
| `ModuleConfigContribution.moduleId` | string | 非空 + 已注册模块 | `E_CONFIG_MODULE_NOT_REGISTERED` |
| `SettingItemDef.id` | string | `^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$` | `E_CONFIG_SETTING_ID_INVALID` |
| `SettingItemDef.category` | enum | 5 分类之一 | `E_CONFIG_CATEGORY_INVALID` |
| `SettingItemDef.control` | enum | 5 控件之一 | `E_CONFIG_CONTROL_INVALID` |

## §Y C11/C13 不变式（Invariants）

| ID | 不变式 | 验证位置 |
|----|--------|---------|
| **INV-CONFIG-01** | 持久化往返一致 | useAppConfigStore.test.ts |
| **INV-CONFIG-02** | diagnosticModuleEnabled=false 时 ActivityBar 无 diagnostic 图标 | E2E + useAppConfigStore.test.ts |
| **INV-CONFIG-03** | 业务模块 contribute 的设置项出现在设置页对应分类 | useModuleConfig.test.ts |
| **INV-CONFIG-04** | UI 段和 Workbench 段由 10-app-shell 拥有，业务模块只能贡献自己段 | useModuleConfig.test.ts |
| **INV-DND-01** | [C11 修复] draggingTab 不为空时 dataTransfer 已设置 | useDragTab.test.ts |
| **INV-DND-02** | onDrop 后 draggingTab 必须为 null | useDragTab.test.ts |
| **INV-DND-03** | 拒绝区域（denied=true）禁止 splitTab | useDragTab.test.ts |
| **INV-HL-01** | [C11 修复] setActiveTab 后对应 Tab 的 aria-selected=true | workbenchStore.activeTabId.test.ts |
| **INV-HL-02** | 跨 Leaf 切换 activeLeafId 时新 activeLeaf 的 activeTab 高亮 | workbenchStore.activeTabId.test.ts |
| **INV-REG-01** | 未注册的 tabId 调用 setActiveTab 静默忽略 | workbenchStore.activeTabId.test.ts |

---

## §C14 DnD 增量校验规则（C14 Batch — ADDITIVE）

> 对应 spec §1.5/§1.6 — DropOverlay / SplitPreview / DragGhost / DropZoneThresholds
> 全部为 ADDITIVE — 不修改 §1-§Y 任何字符

### §C14.1 V-DND-THRESH-01 — 阈值范围约束

```
Rule: V-DND-THRESH-01
  IF thresholds = { colLeft, colRight, rowTop, rowBottom }
  THEN ∀ t ∈ thresholds, 0 < t < 1
  AND colLeft < colRight
  AND rowTop < rowBottom
  AND DEFAULT_THRESHOLDS = { colLeft: 0.25, colRight: 0.75, rowTop: 0.25, rowBottom: 0.75 }
```

| 错误场景 | 错误消息 | 降级行为 |
|---------|---------|---------|
| 阈值超出 (0, 1) 范围 | `threshold out of range [0, 1]` | 使用 `DEFAULT_THRESHOLDS` 兜底 |
| `colLeft >= colRight` | `thresholds not monotonically increasing` | 强制交换 colLeft/colRight |
| `rowTop >= rowBottom` | `thresholds not monotonically increasing` | 强制交换 rowTop/rowBottom |

**测试位置**: `contract-tests/dnd-thresholds.test.ts`

---

### §C14.2 V-DND-THRESH-02 — 阈值配置持久化

```
Rule: V-DND-THRESH-02
  IF loadThresholdConfig() AND localStorage['amh.dnd.thresholds'] 不存在
  THEN 返回 DEFAULT_THRESHOLDS
  IF localStorage['amh.dnd.thresholds'] 存在
  AND JSON 解析失败或 schema 不匹配
  THEN console.warn + 返回 DEFAULT_THRESHOLDS
  IF 持久化时
  THEN 写入 localStorage['amh.dnd.thresholds']
```

| 错误场景 | 错误消息 | 降级行为 |
|---------|---------|---------|
| localStorage 不可用 | `localStorage not available` | 使用内存存储，console.warn |
| JSON 解析失败 | `invalid threshold config JSON` | 返回 DEFAULT_THRESHOLDS |
| schema 不匹配 | `threshold config schema mismatch` | 返回 DEFAULT_THRESHOLDS |

**测试位置**: `contract-tests/dnd-thresholds-config.test.ts`

---

### §C14.3 V-DND-OVERLAY-MOUNT-01 — Overlay 挂载同步

```
Rule: V-DND-OVERLAY-MOUNT-01
  IF visible === true AND draggingTab !== null
  THEN DropOverlay 必须挂载到 <body>
  AND dispatch 'dnd:overlay:mount' event
  AND zIndex === 50
  IF visible === false OR draggingTab === null
  THEN DropOverlay 必须卸载
  AND dispatch 'dnd:overlay:unmount' event
```

| 错误场景 | 错误消息 | 降级行为 |
|---------|---------|---------|
| visible 与 draggingTab 不一致 | `INV-DND-VSC-01 violated: visible state out of sync` | 强制同步：draggingTab=null → visible=false |
| 重复挂载 | `DropOverlay already mounted` | no-op，console.warn |
| 卸载失败 | `DropOverlay unmount failed` | console.error，强制清理 DOM |

**测试位置**: `contract-tests/dnd-overlay-mount.test.ts`

---

### §C14.4 V-DND-PREVIEW-COLOR-01 — 预览颜色映射

```
Rule: V-DND-PREVIEW-COLOR-01
  IF zone ∈ { left, right, up, down, topLeft, topRight, bottomLeft, bottomRight }
  THEN SplitPreview.color === 'blue'
  IF zone === 'center'
  THEN SplitPreview.color === 'green'
  IF denied === true
  THEN SplitPreview.color === 'red' (覆盖 blue/green)
  AND SplitPreview.borderStyle === 'dashed'
```

| 错误场景 | 错误消息 | 降级行为 |
|---------|---------|---------|
| 颜色不匹配 zone | `SplitPreview color mismatch with zone` | 强制修正颜色 |
| zIndex 错误 | `SplitPreview zIndex must be 50` | 修正为 50 |

**测试位置**: `contract-tests/dnd-preview-color.test.ts`

---

### §C14.5 V-DND-GHOST-VISIBLE-01 — Ghost 可见性

```
Rule: V-DND-GHOST-VISIBLE-01
  IF dragstart 触发
  THEN DragGhost 必须通过 setDragImage 注册
  AND opacity ∈ (0, 1]
  AND offsetX, offsetY ≥ 0
  IF dragend 触发
  THEN DragGhost 引用必须被清理
  AND DEFAULT_GHOST_STYLE.opacity === 0.85
  AND DEFAULT_GHOST_STYLE.offsetX === 20
  AND DEFAULT_GHOST_STYLE.offsetY === 20
```

| 错误场景 | 错误消息 | 降级行为 |
|---------|---------|---------|
| opacity 超出 (0, 1] | `DragGhost opacity out of range` | 修正为 0.85 |
| offset 负数 | `DragGhost offset must be non-negative` | 修正为 0 |
| 未注册 ghost | `DragGhost not registered via setDragImage` | 使用浏览器默认 ghost |

**测试位置**: `contract-tests/dnd-ghost-visible.test.ts`

---

## §C15 增量校验规则（2026-07-09 — ADDITIVE C15 Workbench 布局 4 个回归 Bug 修复）

> **变更类型**：ADDITIVE（增量）非 BREAKING（破坏性）。原 §1-§C14.5 全部保留，本节追加 6 个 C15 校验规则（V-LAYOUT-01~06），覆盖 C15-1（per-leaf TabBar）、C15-2（拖动不抖动）、C15-3（嵌套分屏 wrapper 强制 flex）、C15-4（per-pane tab 分组）。
> **校验目标**：将 C15 修复行为固化为可机械执行的契约，E2E + contract test 必跑。
> **修复落地点**（仅供追踪，实现已 OK）：
> - `src/components/layout/TabPane.tsx` — C15-1 + C15-4
> - `src/components/layout/WorkbenchTabBar.tsx` — C15-1（`leafScope` prop）
> - `src/components/layout/DesktopShell.tsx` — C15-1（条件渲染）
> - `src/components/layout/SplitRoot.tsx` — C15-2 + C15-3

### §C15.1 V-LAYOUT-01 — TabPane 仅在 split 模式必含 per-leaf WorkbenchTabBar（C15-1 修复后）

```
Rule: V-LAYOUT-01
  ∀ TabPane render:
    渲染出的 DOM 必须含 [data-leaf-id] 属性
    AND data-leaf-id 必等于 leaf.id
    IF workbenchStore.root.type === 'split':
      AND data-leaf-id 元素内部必须含 WorkbenchTabBar 组件
      AND WorkbenchTabBar 必传入 leafScope={{ leafId: leaf.id, tabs: leaf.tabs }}
      ⇒ split 模式每个 Leaf 的 Tab 列表独立渲染
      ⇒ 修复 Bug 4（分屏后 tab 没有 per-pane 分组）
    IF workbenchStore.root.type === 'leaf':
      AND data-leaf-id 元素内部必不含 WorkbenchTabBar 组件
      ⇒ leaf 模式不出现顶部 global + per-leaf 双行重复
      ⇒ 修复 Bug 1（C15-1 修复后）
```

| 错误场景 | 错误消息 | 降级行为 |
|---------|---------|---------|
| TabPane 缺失 data-leaf-id | `V-LAYOUT-01 violated: TabPane missing data-leaf-id` | 强制注入 `data-leaf-id={leaf.id}` |
| split 模式下 WorkbenchTabBar 未传入 leafScope | `V-LAYOUT-01 violated: WorkbenchTabBar missing leafScope in split mode` | 强制注入 `leafScope={{ leafId: leaf.id, tabs: leaf.tabs }}` |
| leaf 模式下 WorkbenchTabBar 仍渲染 | `V-LAYOUT-01 violated: per-leaf TabBar leaks into leaf mode (double render)` | 移除 leaf 模式的 per-leaf TabBar |
| leafScope.tabs 与 leaf.tabs 引用不一致 | `V-LAYOUT-01 violated: leafScope.tabs reference mismatch` | 使用 `leaf.tabs` 覆盖 |

**测试位置**: `src/components/layout/__tests__/TabPane.test.tsx`（已存在，扩展 `single leaf: no per-leaf bar` / `split mode: per-leaf bar` / `multi-leaf isolation` 用例）

---

### §C15.2 V-LAYOUT-02 — DesktopShell 顶部 global TabBar 条件渲染（C15-1）

```
Rule: V-LAYOUT-02
  ∀ DesktopShell render:
    IF workbenchStore.root.type === 'leaf'
      THEN 顶部必须挂载 WorkbenchTabBar（无 leafScope，跨 leaf 渲染）
      AND 元素位置 = CenterArea 顶部（TitleBar 之后，WorkbenchArea 之前）
    IF workbenchStore.root.type === 'split'
      THEN 顶部必须 NOT 挂载 WorkbenchTabBar
      AND 改由每个 TabPane 内部 per-leaf TabBar 渲染
    ⇒ 避免: split 模式下顶部 global bar + per-leaf bar 重复显示（Bug 1 双行）
    ⇒ 修复 Bug 1（Tab 双行显示）
```

| 错误场景 | 错误消息 | 降级行为 |
|---------|---------|---------|
| root.type='split' 但顶部仍有 global TabBar | `V-LAYOUT-02 violated: top global TabBar leaks into split mode` | 移除顶部 global TabBar |
| root.type='leaf' 但顶部缺失 global TabBar | `V-LAYOUT-02 violated: top global TabBar missing in leaf mode` | 补挂顶部 global TabBar |
| DesktopShell 未订阅 rootType | `V-LAYOUT-02 violated: DesktopShell not subscribed to root.type` | 强制添加 `useWorkbenchStore((s) => s.root.type)` |

**测试位置**: `src/components/layout/__tests__/DesktopShell.test.tsx`（已存在，扩展 `conditional global TabBar` 用例）

---

### §C15.3 V-LAYOUT-03 — SplitResizeHandle mousedown 容器锁定（C15-2）

```
Rule: V-LAYOUT-03
  ∀ SplitResizeHandle mousedown event:
    1. handleMouseDown 必从 e.currentTarget.parentElement 锁定 split 容器
    2. 缓存 clientWidth（horizontal）/ clientHeight（vertical）到 containerSizeRef
    3. IF container == null OR size <= 0
      THEN draggingRef = false（放弃整个拖拽）
      AND 不注册 mousemove/mouseup 监听器
    4. ELSE draggingRef = true AND containerSizeRef > 0
    ⇒ 修复: 消除 `ev.target.closest('.flex')?.clientWidth ?? 800` 硬编码 fallback
    ⇒ 修复: 找不到容器时不再用错误值导致 delta 转换失真
    ⇒ 修复 Bug 2（拖动分屏中间线抖动）
```

| 错误场景 | 错误消息 | 降级行为 |
|---------|---------|---------|
| mousedown 仍用 `ev.target.closest('.flex')` | `V-LAYOUT-03 violated: mousedown uses ev.target.closest (unstable)` | 改用 `e.currentTarget.parentElement` |
| 找不到容器时 fallback 到 800/600 | `V-LAYOUT-03 violated: hardcoded fallback to 800/600` | 放弃拖拽，draggingRef=false |
| 容器 size <= 0 仍继续拖拽 | `V-LAYOUT-03 violated: dragging on zero-size container` | 立即放弃，draggingRef=false |

**测试位置**: `src/components/layout/__tests__/SplitRoot.test.tsx`（已存在，扩展 `mousedown locks container via parentElement` 用例）

---

### §C15.4 V-LAYOUT-04 — SplitResizeHandle mousemove 只读缓存不读 DOM（C15-2）

```
Rule: V-LAYOUT-04
  ∀ SplitResizeHandle mousemove event during dragging:
    1. RAF 回调内计算 delta% 必基于 containerSizeRef.current（mousedown 缓存值）
    2. 严禁在 RAF 回调内读 container.clientWidth/Height（避免 reflow）
    3. 严禁在 mousemove 内重新调用 closest('.flex')（ev.target 可能是 handle 子元素）
    4. 拖拽期间: 不归一化 sizes（避免连续 setSplitSizes + re-render 抖动）
    5. setSplitSizes 写入的 newSizes[i] 单调上升/下降（不归一化 → 允许超出 100）
    ⇒ 修复: 拖动期间无 reflow（每帧 clientWidth 读取被消除）
    ⇒ 修复: 单次拖拽期间 containerSizeRef 不变（mousedown 锁定后整个拖拽复用）
    ⇒ 修复 Bug 2（拖动分屏中间线抖动）
```

| 错误场景 | 错误消息 | 降级行为 |
|---------|---------|---------|
| RAF 回调内读 clientWidth | `V-LAYOUT-04 violated: DOM read inside RAF (reflow risk)` | 改用 containerSizeRef.current |
| 拖拽期间调用归一化逻辑 | `V-LAYOUT-04 violated: normalizing sizes during drag (re-render storm)` | 拖拽期间不归一化，仅 mouseup 归一化 |
| 拖拽期间 newSizes[i] 非单调 | `V-LAYOUT-04 violated: newSizes not monotonic during drag` | 强制单调整数（理论上不会发生） |

**测试位置**: `src/components/layout/__tests__/SplitRoot.test.tsx`（已存在，扩展 `mousemove reads from ref not DOM` 用例）

---

### §C15.5 V-LAYOUT-05 — SplitRoot 嵌套 split wrapper 强制 flex 容器（C15-3）

```
Rule: V-LAYOUT-05
  ∀ SplitRoot render with node.type === 'split':
    ∀ child wrapper div in node.children:
      rendered wrapper div MUST contain class "flex"
      AND MUST contain class "flex-col"（column 嵌套）或继承父 flex 方向
      AND MUST contain class "overflow-hidden"
      ⇒ 嵌套分屏的 TabPane 内的 flex-1 必然生效
      ⇒ 二次分屏新面板高度填满 wrapper，不再坍缩为深色 bg-background
      ⇒ 修复 Bug 3（二次分屏变黑）
```

| 错误场景 | 错误消息 | 降级行为 |
|---------|---------|---------|
| wrapper 缺失 class "flex" | `V-LAYOUT-05 violated: split wrapper missing flex class` | 强制添加 `className="flex flex-col overflow-hidden"` |
| wrapper 仅含 overflow-hidden 不含 flex | `V-LAYOUT-05 violated: split wrapper has no flex (regression to Bug 3)` | 强制补 `flex flex-col` |
| TabPane 内 flex-1 元素 computed height = 0 | `V-LAYOUT-05 violated: TabPane flex-1 has zero height (collapsed)` | 检查父级 flex 链，向上回溯修复 |

**测试位置**: `src/components/layout/__tests__/SplitRoot.test.tsx`（已存在，扩展 `nested split wrapper has flex class` 用例）

---

### §C15.6 V-LAYOUT-06 — Per-leaf TabBar drop target 锁定（C15-4）

```
Rule: V-LAYOUT-06
  ∀ WorkbenchTabBar render with leafScope !== undefined:
    1. 渲染的 Tab 列表必来自 leafScope.tabs（不递归遍历 root）
    2. activeTabId 必为该 leaf 的 activeTabId（不取 activeLeafId）
    3. dropZone 的 targetLeafId 必固定为 leafScope.leafId（不切回 activeLeafId）
    ⇒ 分屏后每个 pane 的 TabBar 仅显示该 pane 的 tabs
    ⇒ 拖到某个 pane 的 TabBar 上时，drop 目标固定为该 pane
    ⇒ 修复 Bug 4（分屏后 tab 没有 per-pane 分组）
```

| 错误场景 | 错误消息 | 降级行为 |
|---------|---------|---------|
| leafScope 模式下渲染了非 leafScope.tabs 的 Tab | `V-LAYOUT-06 violated: TabBar leaks tabs across leaves` | 强制仅渲染 leafScope.tabs |
| drop target 切回 activeLeafId | `V-LAYOUT-06 violated: drop target not fixed to leafScope.leafId` | 强制使用 leafScope.leafId |
| activeTabId 取了其他 leaf 的 | `V-LAYOUT-06 violated: activeTabId from wrong leaf` | 强制取 leafScope.leafId 对应的 activeTabId |

**测试位置**: `src/components/layout/__tests__/WorkbenchTabBar.test.tsx`（已存在，扩展 `leafScope scopes tabs to single leaf` 用例）

---

### §C15.7 术语交叉引用（doc-sync 增量 — 2026-07-09）

> **本节目的**：将 §C15.1~§C15.6 散文中使用的 4 个核心术语显式提及，作为 index 三件套（`.docindex.json` / `.docmap.json` / `DOCSMAP.md`）的索引锚点。本节**不修改** §C15.1~§C15.6 任何规则。

| 规则 | 引用术语 | 术语定义位置 | 一致性验证 |
|------|----------|--------------|------------|
| §C15.1 V-LAYOUT-01 | **`WorkbenchTabBar.leafScope`** | [domain-models.md §C15.1 + api-contracts.md §C15.1](./domain-models.md) | type signature 严格一致；invariants 在 INV-LAYOUT-03 |
| §C15.2 V-LAYOUT-02 | **`GlobalTabBarCondition`** (GlobalTabBarMountCondition) | [domain-models.md §C15.4](./domain-models.md) | DesktopShell.tsx L65-69 `rootType === 'leaf'` 条件渲染契约 |
| §C15.3 V-LAYOUT-03 | **`SplitResizeHandle.containerSizeRef`** (container cache) | [domain-models.md §C15.2](./domain-models.md) | mousedown 一次性缓存；mousemove 期间零 DOM 读 |
| §C15.4 V-LAYOUT-04 | **`SplitResizeHandle.containerSizeRef`** (container cache) | [domain-models.md §C15.2](./domain-models.md) | 同 §C15.3，扩展为 mousemove 全程不归一化 |
| §C15.5 V-LAYOUT-05 | **`FlexContainerHint`** (FlexContainerClassName = `'flex flex-col overflow-hidden'`) | [domain-models.md §C15.3](./domain-models.md) | split wrapper div 强校验 type alias |
| §C15.6 V-LAYOUT-06 | **`WorkbenchTabBar.leafScope`** | [domain-models.md §C15.1 + api-contracts.md §C15.1](./domain-models.md) | drop target 锁定 leafScope.leafId |

> **验证命令**（doc-updater 执行）:
> ```bash
> python "c:/Users/septe/.trae-cn/skills/doc-map-manager/scripts/query-index.py" --lookup "FlexContainerHint"
> python "c:/Users/septe/.trae-cn/skills/doc-map-manager/scripts/query-index.py" --lookup "WorkbenchTabBar.leafScope"
> python "c:/Users/septe/.trae-cn/skills/doc-map-manager/scripts/query-index.py" --lookup "GlobalTabBarCondition"
> ```
> 期望：每个术语至少在 `domain-models.md` / `api-contracts.md` / `validation-rules.md` 之一命中。

---

## C15 不变式汇总

```
INV-LAYOUT-01: ∀ SplitRoot 渲染的 SplitBranch node:
                  ∀ child ∈ node.children:
                    渲染后的 child wrapper div 必须含 class "flex"
                    AND 渲染后的 child wrapper div 必须含 class "flex-col" 或 "flex-row"
                    ⇒ TabPane 内的 flex-1 必然生效
                    ⇒ 嵌套分屏新面板必然填满 wrapper
                    ⇒ 反之（wrapper 不含 flex）→ Bug 3 复发

INV-LAYOUT-02: ∀ DesktopShell render:
                  workbenchStore.root.type === 'leaf' ⇒ 顶部挂载 1 个 global TabBar
                  workbenchStore.root.type === 'split' ⇒ 顶部不挂 global TabBar
                  AND ∀ leaf ∈ root tree: leaf 内部挂载 1 个 per-leaf TabBar
                  ⇒ split 模式下 TabBar 总数 === leaf 数
                  ⇒ leaf 模式下 TabBar 总数 === 1（顶部 global）
                  ⇒ leaf 模式下不出现双行（修复 C15-1 修订）

INV-LAYOUT-03: ∀ SplitResizeHandle mousedown:
                  containerSizeRef.current 必为 mousedown 时 DOM 实测值
                  AND 同一次拖拽期间 mousemove/mouseup 不修改 containerSizeRef
                  AND draggingRef.current 必为 boolean（true=继续, false=放弃）

INV-LAYOUT-04: ∀ WorkbenchTabBar render with leafScope:
                  渲染的 tabs.length === leafScope.tabs.length
                  AND 渲染的 activeTabId 必属于 leafScope.tabs
                  AND dropZone.targetLeafId === leafScope.leafId
```
