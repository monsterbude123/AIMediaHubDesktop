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
