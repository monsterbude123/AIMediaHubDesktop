# Event Contracts: 10-app-shell

> **Change**: 10-app-shell | **阶段**: contract  
> **日期**: 2026-07-06  
> **模式**: 简化模式（纯前端 CustomEvent，无 SSE / 后端事件）  
> **技术栈**: 浏览器 CustomEvent + `src/shared/events.ts` EventBus  
> **关联**: [domain-models.md](domain-models.md)

---

## 1. 事件总览

```
10-app-shell 前端事件体系（纯浏览器 CustomEvent）

┌─────────────────────────────────────────────────────────────────┐
│                    workbenchStore / layoutStore                  │
│                                                                  │
│  openModule() ──→ module:open                                   │
│  closeTab()   ──→ module:close                                  │
│  Tab DnD      ──→ workbench:tab:drag-end                         │
│  ResizeHandle ──→ workbench:layout:resize                        │
│  matchMedia   ──→ workbench:responsive:change                    │
│  togglePanel  ──→ workbench:panel:toggle                         │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           │ CustomEvent (window.dispatchEvent)
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                    订阅者（前端组件/模块）                         │
│                                                                  │
│  ActivityBar  ← module:open / module:close → 更新高亮状态        │
│  Sidebar     ← module:open → 切换到对应模块的 Sidebar Tab        │
│  StatusBar   ← workbench:panel:toggle → 更新面板指示器           │
│  业务模块     ← module:open → 初始化模块内部状态                  │
│  业务模块     ← module:close → 清理模块内部状态                   │
│  MobileShell ← workbench:responsive:change → 切换布局模式         │
└─────────────────────────────────────────────────────────────────┘
```

> **架构约束**：这些事件是**纯前端 CustomEvent**，不经过 SSE / Rust 后端。它们用于 Workbench 内部 Store 间解耦通信和模块生命周期通知。与已有的 `asset:*`、`scan:*`、`mount:*`、`task:*` 事件命名空间无冲突。

---

## 2. `module:open` — 打开模块

### 2.1 概述

**触发时机**：`workbenchStore.openModule(moduleId, data?)` 调用成功后

**Emitter**：`workbenchStore`（Zustand middleware 或手动 dispatch）

**命名空间**：`module:*`（前端专属，不与 `asset:*` / `scan:*` 冲突）

### 2.2 Payload

```typescript
interface ModuleOpenEvent {
  event: 'module:open';
  /** 打开的模块 ID */
  moduleId: string;
  /** 新创建的 Tab ID */
  tabId: string;
  /** 模块私有数据（可选） */
  data?: unknown;
  /** 事件时间戳 */
  timestamp: string; // ISO 8601
}
```

```json
{
  "event": "module:open",
  "moduleId": "assets",
  "tabId": "tab-assets-001",
  "data": null,
  "timestamp": "2026-07-06T14:30:00.000Z"
}
```

### 2.3 字段定义

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `'module:open'` | 事件类型常量 |
| `moduleId` | `string` | 对应 `ModuleDef.id` |
| `tabId` | `string` | 新创建的 `Tab.id` |
| `data` | `unknown \| undefined` | 模块私有 payload |
| `timestamp` | `string` | ISO 8601 时间戳 |

### 2.4 订阅者

| 订阅者 | 行为 |
|--------|------|
| **ActivityBar** | 更新高亮图标为 `moduleId` 对应的图标 |
| **Sidebar** | 切换到 `moduleId` 对应的 Sidebar Tab 组（取 `panelStore.activeSidebarTabByModule[moduleId]` 或默认第一个） |
| **WorkbenchTabBar** | 无直接操作（Tab 已由 Store 添加） |
| **StatusBar** | 更新当前活跃模块指示器（可选） |
| **业务模块组件** | `ModuleViewRenderer` 已渲染，模块内部可监听此事件做初始化 |

### 2.5 示例：订阅

```typescript
// src/components/layout/ActivityBar.tsx
useEffect(() => {
  const handler = (e: CustomEvent<ModuleOpenEvent>) => {
    setActiveModuleId(e.detail.moduleId);
  };
  window.addEventListener('module:open', handler as EventListener);
  return () => window.removeEventListener('module:open', handler as EventListener);
}, []);
```

---

## 3. `module:close` — 关闭模块 Tab

### 3.1 概述

**触发时机**：`workbenchStore.closeTab(tabId)` 调用成功后

**Emitter**：`workbenchStore`

### 3.2 Payload

```typescript
interface ModuleCloseEvent {
  event: 'module:close';
  /** 被关闭的 Tab ID */
  tabId: string;
  /** 被关闭的模块 ID */
  moduleId: string;
  /** 该模块是否还有其他打开的 Tab */
  hasOtherTabs: boolean;
  /** 事件时间戳 */
  timestamp: string;
}
```

```json
{
  "event": "module:close",
  "tabId": "tab-assets-001",
  "moduleId": "assets",
  "hasOtherTabs": false,
  "timestamp": "2026-07-06T14:35:00.000Z"
}
```

### 3.3 字段定义

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `'module:close'` | 事件类型常量 |
| `tabId` | `string` | 被关闭的 `Tab.id` |
| `moduleId` | `string` | 被关闭 Tab 的模块 ID |
| `hasOtherTabs` | `boolean` | 该模块是否还有其它打开的 Tab |
| `timestamp` | `string` | ISO 8601 时间戳 |

### 3.4 订阅者

| 订阅者 | 行为 |
|--------|------|
| **ActivityBar** | 若 `hasOtherTabs === false`，取消该模块图标的高亮 |
| **业务模块组件** | 监听 `module:close`，若 `tabId` 匹配当前 Tab，执行清理逻辑（取消请求、释放资源） |
| **StatusBar** | 更新活跃模块指示器 |

---

## 4. `workbench:tab:drag-end` — 拖拽释放

### 4.1 概述

**触发时机**：Tab 拖拽（HTML5 DnD）的 `dragend` 事件后，`workbenchStore.splitTab()` 或 `workbenchStore.moveTab()` 执行完成

**Emitter**：`WorkbenchTabBar` 或 `TabPane` 组件的 DnD handler

### 4.2 Payload

```typescript
interface TabDragEndEvent {
  event: 'workbench:tab:drag-end';
  /** 被拖拽的 Tab ID */
  tabId: string;
  /** 源 Leaf ID */
  sourceLeafId: string;
  /** 目标 Leaf ID（center 落点时 = sourceLeafId） */
  targetLeafId: string;
  /** 落点区域 */
  zone: DropZone;
  /** 拖拽后的新 root SplitNode 快照（可选，供调试） */
  newRootSnapshot?: SplitNode;
  /** 事件时间戳 */
  timestamp: string;
}
```

```json
{
  "event": "workbench:tab:drag-end",
  "tabId": "tab-ai-001",
  "sourceLeafId": "L1",
  "targetLeafId": "L2",
  "zone": "right",
  "timestamp": "2026-07-06T14:40:00.000Z"
}
```

### 4.3 字段定义

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `'workbench:tab:drag-end'` | 事件类型常量 |
| `tabId` | `string` | 被拖拽的 Tab ID |
| `sourceLeafId` | `string` | 拖拽来源 Leaf ID |
| `targetLeafId` | `string` | 落点 Leaf ID |
| `zone` | `DropZone` | 九宫格落点区域 |
| `newRootSnapshot` | `SplitNode \| undefined` | 拖拽后的分屏树快照（调试用） |
| `timestamp` | `string` | ISO 8601 时间戳 |

### 4.4 订阅者

| 订阅者 | 行为 |
|--------|------|
| **SplitRoot 组件** | 重新渲染分屏布局 |
| **拖拽 overlay** | 移除高亮指示器 |
| **诊断/反馈系统** | 记录拖拽操作日志（可选） |

---

## 5. `workbench:layout:resize` — 面板尺寸变化

### 5.1 概述

**触发时机**：ResizeHandle 拖拽结束时（`mouseup` / `touchend`），`layoutStore` 中对应尺寸字段更新后

**Emitter**：`ResizeHandle` 组件

**注意**：拖拽过程中**不**触发此事件（避免高频事件），仅在拖拽结束时触发一次。

### 5.2 Payload

```typescript
interface LayoutResizeEvent {
  event: 'workbench:layout:resize';
  /** 被调整的面板 */
  panel: 'sidebar' | 'rightPanel' | 'bottomPanel';
  /** 新尺寸 (px) */
  size: number;
  /** 事件时间戳 */
  timestamp: string;
}
```

```json
{
  "event": "workbench:layout:resize",
  "panel": "sidebar",
  "size": 320,
  "timestamp": "2026-07-06T14:45:00.000Z"
}
```

### 5.3 字段定义

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `'workbench:layout:resize'` | 事件类型常量 |
| `panel` | `'sidebar' \| 'rightPanel' \| 'bottomPanel'` | 被调整的面板 |
| `size` | `number` | 新尺寸（px），已 clamp 到有效范围 |
| `timestamp` | `string` | ISO 8601 时间戳 |

### 5.4 订阅者

| 订阅者 | 行为 |
|--------|------|
| **面板内容组件** | 根据新尺寸调整内部布局（如 Gallery 列数） |
| **localStorage 持久化** | 将新尺寸写入 `amh.workbench.{panel}` |

---

## 6. `workbench:responsive:change` — 响应式断点切换

### 6.1 概述

**触发时机**：`window.matchMedia` 检测到断点跨越时，`layoutStore.setResponsive(width)` 更新 `isMobile` / `isTablet` 后

**Emitter**：`AppShell` 或 `useResponsive` hook

### 6.2 Payload

```typescript
interface ResponsiveChangeEvent {
  event: 'workbench:responsive:change';
  /** 当前视口宽度 (px) */
  width: number;
  /** 是否移动端 */
  isMobile: boolean;
  /** 是否平板 */
  isTablet: boolean;
  /** 之前的断点模式 */
  previousMode: 'desktop' | 'tablet' | 'mobile';
  /** 当前的断点模式 */
  currentMode: 'desktop' | 'tablet' | 'mobile';
  /** 事件时间戳 */
  timestamp: string;
}
```

```json
{
  "event": "workbench:responsive:change",
  "width": 700,
  "isMobile": true,
  "isTablet": false,
  "previousMode": "tablet",
  "currentMode": "mobile",
  "timestamp": "2026-07-06T14:50:00.000Z"
}
```

### 6.3 字段定义

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `'workbench:responsive:change'` | 事件类型常量 |
| `width` | `number` | 当前视口宽度 (px) |
| `isMobile` | `boolean` | `< 768px` |
| `isTablet` | `boolean` | `768px ~ 1023px` |
| `previousMode` | `'desktop' \| 'tablet' \| 'mobile'` | 切换前的断点模式 |
| `currentMode` | `'desktop' \| 'tablet' \| 'mobile'` | 切换后的断点模式 |
| `timestamp` | `string` | ISO 8601 时间戳 |

### 6.4 订阅者

| 订阅者 | 行为 |
|--------|------|
| **AppShell** | 切换 `WorkbenchLayout` ↔ `MobileShell` |
| **workbenchStore** | `isMobile === true` 时：合并所有 Leaf 为单个，禁用拖拽 |
| **layoutStore** | `isTablet === true` 时：自动折叠 Sidebar，关闭 RightPanel |
| **StatusBar** | 移动端隐藏部分信息 |

---

## 7. `workbench:panel:toggle` — 面板展开/折叠

### 7.1 概述

**触发时机**：用户点击折叠/展开按钮（ActivityBar 图标、StatusBar 展开按钮、面板折叠按钮），`layoutStore` 中对应折叠字段更新后

**Emitter**：`ActivityBar`、`StatusBar`、面板折叠按钮组件

### 7.2 Payload

```typescript
interface PanelToggleEvent {
  event: 'workbench:panel:toggle';
  /** 被切换的面板 */
  panel: 'sidebar' | 'rightPanel' | 'bottomPanel';
  /** 面板新状态 */
  open: boolean;
  /** 事件时间戳 */
  timestamp: string;
}
```

```json
{
  "event": "workbench:panel:toggle",
  "panel": "bottomPanel",
  "open": true,
  "timestamp": "2026-07-06T14:55:00.000Z"
}
```

### 7.3 字段定义

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `'workbench:panel:toggle'` | 事件类型常量 |
| `panel` | `'sidebar' \| 'rightPanel' \| 'bottomPanel'` | 被切换的面板 |
| `open` | `boolean` | `true` = 展开，`false` = 折叠 |
| `timestamp` | `string` | ISO 8601 时间戳 |

### 7.4 订阅者

| 订阅者 | 行为 |
|--------|------|
| **StatusBar** | 更新面板指示器状态 |
| **面板内容组件** | 展开时初始化内容（如 BottomPanel 首次展开时加载日志组件） |
| **localStorage 持久化** | 将折叠状态写入 `amh.workbench.{panel}.collapsed` |

---

## 8. 事件命名空间约定

| 前缀 | 范围 | 示例 |
|------|------|------|
| `module:*` | 模块生命周期 | `module:open`、`module:close` |
| `workbench:tab:*` | Tab 操作 | `workbench:tab:drag-end` |
| `workbench:layout:*` | 布局尺寸 | `workbench:layout:resize` |
| `workbench:responsive:*` | 响应式 | `workbench:responsive:change` |
| `workbench:panel:*` | 面板开关 | `workbench:panel:toggle` |
| `asset:*` | 资产事件（已有，02-asset-management） | `asset:created`、`asset:deleted` |
| `scan:*` | 扫描事件（已有，02-asset-management） | `scan:progress`、`scan:completed` |
| `mount:*` | 挂载事件（已有，02-asset-management） | `mount:created` |
| `task:*` | 任务事件（已有，后续） | `task:completed` |

> **冲突检查**：`module:*` 和 `workbench:*` 命名空间与已有的 `asset:*`、`scan:*`、`mount:*`、`task:*` 无冲突，均为独立前缀。

---

## 9. 事件总线实现约定

### 9.1 底层机制

- 基于浏览器 `CustomEvent` + `window.dispatchEvent` / `window.addEventListener`
- 与 `src/shared/events.ts` 已有的 EventBus 兼容（可复用 `EventBus.emit` / `EventBus.on` 包装）
- 事件名称使用 `string` 字面量，TypeScript 通过 `CustomEvent<T>` 泛型提供类型安全

### 9.2 类型安全辅助

```typescript
// src/shared/types/workbench-events.ts

import type { DropZone, SplitNode } from './workbench';

export interface WorkbenchEventMap {
  'module:open': ModuleOpenEvent;
  'module:close': ModuleCloseEvent;
  'workbench:tab:drag-end': TabDragEndEvent;
  'workbench:layout:resize': LayoutResizeEvent;
  'workbench:responsive:change': ResponsiveChangeEvent;
  'workbench:panel:toggle': PanelToggleEvent;
}

/** 类型安全的 CustomEvent 监听辅助 */
export function onWorkbenchEvent<K extends keyof WorkbenchEventMap>(
  event: K,
  handler: (e: CustomEvent<WorkbenchEventMap[K]>) => void
): () => void {
  const listener = handler as EventListener;
  window.addEventListener(event, listener);
  return () => window.removeEventListener(event, listener);
}
```

### 9.3 错误隔离

- 单个 handler 抛异常不阻塞其他 handler（由 `EventBus` 保证）
- 事件 dispatch 本身是同步的，但 handler 内的副作用可以是异步的

---

## 10. 去重声明

经 doc-map-manager 查询验证：

| 事件命名空间 | 查询结果 |
|-------------|----------|
| `module:*` | ✅ 无冲突（现有事件为 `asset:*`、`scan:*`、`mount:*`、`task:*`、`plugin:*`） |
| `workbench:*` | ✅ 无冲突（全新命名空间） |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本：定义 6 个 CustomEvent 事件契约（module:open、module:close、workbench:tab:drag-end、workbench:layout:resize、workbench:responsive:change、workbench:panel:toggle） |
| 2026-07-07 | C11 修复：拆分 workbench:tab:drag-end 为 drag-start / drop / drag-end 三个子事件<br>C13 增量：新增 §X 4 个 AppConfig 事件（change / reset / contribute / uncontribute） |

---

## §X C13 AppConfig 事件（ADDITIVE）

| 事件名 | 触发时机 | 载荷 (detail) |
|--------|---------|---------------|
| `app-config:change` | setSetting 调用后 | `{ id, value, oldValue, timestamp }` |
| `app-config:reset` | resetAll 或 resetSetting | `{ ids, scope: 'all' \| 'single', timestamp }` |
| `module-config:contribute` | 业务模块 contribute | `{ moduleId, itemCount, timestamp }` |
| `module-config:uncontribute` | 业务模块 unContribute | `{ moduleId, timestamp }` |

## §Y C11 修复 — workbench DnD 事件（ADDITIVE）

| 事件名 | 触发时机 | 载荷 (detail) |
|--------|---------|---------------|
| `workbench:tab:drag-start` | 拖拽开始 | `{ tabId, sourceLeafId, moduleId, timestamp }` |
| `workbench:tab:drop` | 拖拽放置 | `{ tabId, targetLeafId, zone, action: 'move' \| 'split', timestamp }` |
| `workbench:tab:drag-end` | 拖拽结束 | `{ tabId, dropped, timestamp }` |

---

## §C14 DnD Overlay 事件（C14 Batch — ADDITIVE）

> 对应 spec §1.5/§1.6 — DropOverlay / SplitPreview / DragGhost
> 全部为 ADDITIVE — 不修改 §1-§Y 任何字符

### §C14.1 `dnd:overlay:mount` — DropOverlay 挂载

**触发时机**：`useDragTab.onDragStart` 调用后，DropOverlay 组件挂载到 `<body>` 末尾

**Emitter**：`DropOverlay` 组件（`useEffect` mount 时）

**Payload**:

```typescript
interface DropOverlayMountEvent {
  event: 'dnd:overlay:mount';
  /** 当前拖拽的 Tab ID */
  tabId: string;
  /** 源 Leaf ID */
  sourceLeafId: string;
  /** 事件时间戳 */
  timestamp: string;
}
```

**订阅者**:

| 订阅者 | 行为 |
|--------|------|
| **诊断/反馈系统** | 记录 overlay 挂载时间，用于性能分析 |
| **测试** | E2E 测试可通过监听此事件确认 overlay 已挂载 |

---

### §C14.2 `dnd:overlay:unmount` — DropOverlay 卸载

**触发时机**：`useDragTab.onDragEnd` 调用后（dragend/drop/ESC 取消），DropOverlay 组件从 `<body>` 卸载

**Emitter**：`DropOverlay` 组件（`useEffect` cleanup 时）

**Payload**:

```typescript
interface DropOverlayUnmountEvent {
  event: 'dnd:overlay:unmount';
  /** 当前拖拽的 Tab ID */
  tabId: string;
  /** 拖拽是否成功放置（true=drop, false=cancel） */
  dropped: boolean;
  /** 最终落点 zone（dropped=true 时非空） */
  finalZone: DropZone | null;
  /** 事件时间戳 */
  timestamp: string;
}
```

**订阅者**:

| 订阅者 | 行为 |
|--------|------|
| **诊断/反馈系统** | 记录 overlay 卸载 + 拖拽结果（成功/取消），用于拖拽成功率统计 |
| **DropZoneOverlay** | 同步清理高亮指示器 |

---

### §C14.3 `dnd:split-preview:update` — SplitPreview 矩形更新

**触发时机**：`computeDropZone` 节流调用（50ms）后，SplitPreview 的 `previewRect` 变化时

**Emitter**：`SplitPreview` 组件

**Payload**:

```typescript
interface SplitPreviewUpdateEvent {
  event: 'dnd:split-preview:update';
  /** 目标 Leaf ID */
  targetLeafId: string;
  /** 当前 zone（null 表示无命中） */
  zone: DropZone | null;
  /** 是否被拒绝 */
  denied: boolean;
  /** 预览矩形（denied=true 或 zone=null 时为 null） */
  previewRect: { left: number; top: number; width: number; height: number } | null;
  /** 事件时间戳 */
  timestamp: string;
}
```

**订阅者**:

| 订阅者 | 行为 |
|--------|------|
| **拖拽 overlay** | 同步更新预览矩形位置/颜色（与 state 解耦，便于调试） |
| **测试** | E2E 测试可通过监听此事件验证落点计算正确性 |

---

## §C15 增量事件契约（2026-07-09 — ADDITIVE C15 Workbench 布局 4 个回归 Bug 修复）

> **变更类型**：ADDITIVE（增量）非 BREAKING（破坏性）。原 §1-§C14.3 全部保留，本节追加 4 个 C15 事件契约（split:resize:start / split:resize:move / split:resize:end / tabbar:per-leaf:render），用于在拖动分屏线与 per-leaf TabBar 渲染时提供调试可见性。
> **范围说明**：C15 修复**不新增**核心业务事件流（拖动分屏线仍直接走 `workbenchStore.setSplitSizes`，per-leaf TabBar 仍走现有的 `module:open` / `workbench:tab:drop`）。本节事件仅作为**可观测性钩子**（诊断 + E2E 测试监听），不参与状态机。
> **触发原因**：C14 复评通过后用户浏览器验证发现的 4 个回归 bug 中，bug 2（拖动分屏中间线抖动）和 bug 4（分屏后 tab 没有 per-pane 分组）需要可观测性事件以验证修复效果。
> **修复落地点**（仅供追踪，实现已 OK）：
> - `src/components/layout/SplitRoot.tsx` — `SplitResizeHandle` mousedown/mousemove/mouseup 三阶段 dispatch 可观测事件
> - `src/components/layout/TabPane.tsx` — per-leaf TabBar mount 时 dispatch `tabbar:per-leaf:render`
> - `src/components/layout/DesktopShell.tsx` — 条件渲染顶部 global TabBar（无新事件，仅消费 `rootType`）

### §C15.1 `split:resize:start` — 分屏线拖拽开始

**触发时机**：`SplitResizeHandle.handleMouseDown` 调用时（C15-2 修复后），在锁定 split 容器并设置 `draggingRef.current = true` **之后**立即 dispatch。

**Emitter**：`SplitResizeHandle` 组件（`SplitRoot.tsx`）

**Payload**:

```typescript
interface SplitResizeStartEvent {
  event: 'split:resize:start';
  /** Split 节点 ID（对应 SplitBranch.id） */
  splitId: string;
  /** 当前拖拽 handle 在 children 数组中的索引 */
  childIndex: number;
  /** 'horizontal' = 列间分屏线（row 方向 Split），'vertical' = 行间分屏线（column 方向 Split） */
  direction: 'horizontal' | 'vertical';
  /** mousedown 时锁定并缓存的 split 容器 clientWidth/Height（>0 才算锁定成功） */
  containerSize: number;
  /** mousedown 时的初始位置（horizontal=clientX, vertical=clientY） */
  startPos: number;
  /** 拖拽起始时的 sizes 快照（深拷贝） */
  startSizes: number[];
  /** 事件时间戳 */
  timestamp: string;
}
```

**订阅者**:

| 订阅者 | 行为 |
|--------|------|
| **诊断/性能模块** | 记录拖拽开始 + 容器锁定是否成功（containerSize <= 0 → 放弃整个拖拽流程） |
| **E2E 测试** | 验证 C15-2 修复：拖拽开始事件应早于第一次 mousemove，且 containerSize 必须是 DOM 实测值（不允许出现 800/600 等硬编码 fallback） |
| **DropOverlay 调试** | 同步隐藏 DropOverlay（拖动分屏线期间不进行 Tab DnD） |

---

### §C15.2 `split:resize:move` — 分屏线拖拽中（RAF 调度）

**触发时机**：`SplitResizeHandle.handleMouseMove` 内部 RAF 回调，每次 `setSplitSizes` 写入 store 之前 dispatch。

**Emitter**：`SplitResizeHandle` 组件（`SplitRoot.tsx`，RAF 内）

**Payload**:

```typescript
interface SplitResizeMoveEvent {
  event: 'split:resize:move';
  /** Split 节点 ID */
  splitId: string;
  /** 当前 RAF 回调内的 clientX/Y（horizontal/vertical） */
  currentPos: number;
  /** currentPos - startPos（像素 delta） */
  delta: number;
  /** 缓存的容器尺寸（来自 mousedown，不读 DOM） */
  containerSize: number;
  /** 转换为百分比后的 delta（= (delta / containerSize) * 100） */
  deltaPercent: number;
  /** 本次 RAF 准备写入的 sizes（未归一化，可能总和 != 100） */
  newSizes: number[];
  /** 事件时间戳（高精度，用于抖动分析） */
  timestamp: string;
}
```

**订阅者**:

| 订阅者 | 行为 |
|--------|------|
| **诊断/性能模块** | 拖拽期间记录 RAF 频率（应 ≤ requestAnimationFrame 自然频率 ≈ 60Hz）；记录 sizes 变化轨迹（应单调上升/下降） |
| **E2E 测试** | 验证 C15-2 修复：move 事件的 `containerSize` 字段在同一次拖拽期间**必须**完全一致（来自 mousedown 缓存，mousemove 不读 DOM） |
| **调试 overlay**（可选） | 拖动期间在 handle 旁显示 `delta%` 气泡（C15 OOS-16 排除，本批次不实现） |

---

### §C15.3 `split:resize:end` — 分屏线拖拽结束

**触发时机**：`SplitResizeHandle.handleMouseUp` 调用时，在 `draggingRef.current = false` 之前 dispatch；无论鼠标是否成功释放容器（dragend / dragcancel / escape 均触发）。

**Emitter**：`SplitResizeHandle` 组件（`SplitRoot.tsx`，mouseup 内）

**Payload**:

```typescript
interface SplitResizeEndEvent {
  event: 'split:resize:end';
  /** Split 节点 ID */
  splitId: string;
  /** 拖拽期间最后一次 RAF 写出的 sizes（未归一化） */
  lastSizes: number[];
  /** mouseup 归一化后的 sizes（total=100，draggingRef=true 时才计算） */
  normalizedSizes: number[] | null;
  /** 本次拖拽是否成功完成（true=mouseup 释放，false=容器未锁定放弃） */
  success: boolean;
  /** 事件时间戳 */
  timestamp: string;
}
```

**订阅者**:

| 订阅者 | 行为 |
|--------|------|
| **诊断/性能模块** | 统计拖拽成功率（success / 拖拽开始次数）；归一化前后的差异（验证 mouseup 归一化逻辑） |
| **E2E 测试** | 验证 C15-2 修复：end 事件的 `normalizedSizes` 若非 null 则 `sum(normalizedSizes) === 100`（容差 0.01）；验证 `lastSizes` 的 `sum` 在 mouseup 归一化前可能偏离 100 |

---

### §C15.4 `tabbar:per-leaf:render` — per-leaf TabBar 挂载

**触发时机**：`TabPane` 组件挂载且 `WorkbenchTabBar` 以 `leafScope` 模式渲染时，每次 mount 都 dispatch 一次（不重复 mount 不重复 dispatch）。

**Emitter**：`TabPane` 组件（`TabPane.tsx`，`WorkbenchTabBar` mount 同步）

**Payload**:

```typescript
interface TabBarPerLeafRenderEvent {
  event: 'tabbar:per-leaf:render';
  /** 该 TabBar 所属 Leaf ID */
  leafId: string;
  /** 该 Leaf 的 Tab 数量 */
  tabCount: number;
  /** 该 Leaf 的 activeTabId（null = 空 Leaf） */
  activeTabId: string | null;
  /** 当前 root 节点类型（用于验证 C15-1 条件渲染） */
  rootType: 'leaf' | 'split';
  /** 事件时间戳 */
  timestamp: string;
}
```

**订阅者**:

| 订阅者 | 行为 |
|--------|------|
| **诊断模块** | 验证 C15-1 + C15-4 修复：split 模式下应同时有 N 个 `tabbar:per-leaf:render` 事件（N = leaf 数），且与 `rootType === 'split'` 一致 |
| **E2E 测试** | 验证 C15-1 修复：分屏前 rootType=leaf + 1 个 per-leaf event = 仅顶部 global bar 渲染；分屏后 rootType=split + 2 个 per-leaf events = 每个 pane 各自有 bar |
| **测试** | 验证 C15-4 修复：分屏后两个 leaf 的 per-leaf event 应携带不同的 `leafId` 和 `tabCount`（每个 pane 显示自己 leaf 的 tabs） |

---

## 去重声明（C15 增量）

经 doc-map-manager 查询验证，C15 新增事件命名空间 `split:resize:*` 与 `tabbar:per-leaf:render` 均**无冲突**（现有事件命名空间为 `module:*`、`workbench:*`、`dnd:*`、`app-config:*`、`module-config:*`）。
