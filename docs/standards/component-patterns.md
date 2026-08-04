---
layer: fact
---

# 组件模式标准 v1.0

> **项目级标准**: 本文件从 01-scaffold-foundation 和 26-ui-redesign 实现中提炼而来（2026-07-23）— 事实唯一源，所有引用应指向本文件
> **目的**: 所有 UI 组件的 Props 定义、CSS 令牌、测试、Store 使用的统一规范，防止模式漂移
> **适用范围**: 全部前端模块（00-01-foundation, 01-layout, 00-03-diagnostic, 03-asset, 04-model, 05-queue, 03-06-bottom-panel...）
> **创建日期**: 2026-07-23

---

## §1 → Props 接口定义规范

### 1.1 核心原则

所有核心布局组件 **必须接受显式 Props**（纯展示组件），**禁止**直接 import Store。数据由父组件 `DesktopShell`（唯一 Store 读取点）从 Store 取出后通过 Props 注入。

> 契约定义 → `docs/specs/contracts/component-props.md`。本文档规定**如何写**，契约文档规定**写什么**。

### 1.2 必遵守则

| 守则 | 说明 | 违反示例 |
|------|------|---------|
| Props 类型必须显式导出 | `export interface XxxProps` 放在组件文件顶部 | `interface Props`（不导出） |
| 与契约签名一致 | Props 字段名、类型必须与 `docs/specs/contracts/component-props.md` 完全对齐 | 字段改名但不更新契约 |
| 零 Store import | 组件文件内禁止出现 `import { useXxxStore }` | `import { useLayoutStore }` 在 NavLink.tsx |
| Props 优先于 Context | 不引入 Context 绕过 Props 传递 | `createContext()` 当可用 Props 时 |

### 1.3 代码示例

```typescript
// src/components/00-01-foundation/QuickActionCard.tsx
// ✅ 正确: Props 显式导出 + 零 Store import

import type { LucideIcon } from 'lucide-react';

export interface QuickActionCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
}

export function QuickActionCard({ icon: Icon, title, description, onClick }: QuickActionCardProps) {
  return (
    <button type="button" onClick={onClick} className="p-4 rounded-lg ...">
      <Icon className="w-5 h-5 mb-3 text-primary" aria-hidden="true" />
      <h3 className="text-sm font-medium mb-1 text-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground">{description}</p>
    </button>
  );
}
```

> 完整源码: `src/components/00-01-foundation/QuickActionCard.tsx` (30 行)。Props 接口与 `docs/specs/contracts/component-props.md` §6.3 完全一致。

---

## §2 → CSS 令牌使用规范

### 2.1 核心原则

只用 Tailwind class 引用 `@theme` 定义的自定义色，**零硬编码颜色**（如 `#22C55E` / `#0B0E14` / `rgba(...)` 出现在组件 className 中）。

> 令牌定义 → `docs/specs/contracts/design-tokens.md`。

### 2.2 允许 vs 禁止

| 情况 | 示例 | 判定 |
|------|------|:--:|
| Tailwind 语义 class | `bg-card`, `text-muted-foreground`, `border-border` | ✅ 允许 |
| Tailwind 交互色 class | `bg-accent`, `hover:bg-hover`, `bg-primary-muted` | ✅ 允许 |
| 硬编码颜色 | `bg-[#0B0E14]`, `text-[#22C55E]` | ❌ 禁止 |
| 硬编码 rgba | `bg-[rgba(34,197,94,0.10)]` | ❌ 禁止（用 `bg-primary-muted`） |
| 标准 Tailwind 色 | `text-white`, `bg-black` | ⚠️ 不推荐（用 `text-foreground` / `bg-background`） |

### 2.3 代码示例

```tsx
// ✅ 正确: 全程 Tailwind 语义 class
<button
  className={`
    relative w-10 h-10 flex items-center justify-center rounded-lg
    transition-colors duration-150
    ${isActive ? 'bg-accent text-primary' : 'text-muted-foreground hover:bg-hover'}
  `}
/>

// ❌ 错误: 硬编码颜色
<button
  className={`
    relative w-10 h-10 flex items-center justify-center rounded-lg
    ${isActive ? 'bg-[#1A2332] text-[#22C55E]' : 'text-[#7C8495] hover:bg-[rgba(255,255,255,0.04)]'}
  `}
/>
```

> 正例来源: `src/components/00-01-foundation/ActivityBarIcon.tsx` 第 28-32 行，全程使用 `bg-accent` / `text-primary` / `text-muted-foreground` / `hover:bg-hover`。

---

## §3 → contract.test.tsx 契约验证模式

### 3.1 核心原则

每个组件目录的 `__tests__/` 下必须有 `contract.test.tsx`，验证所有组件在**合法 Props 下不抛异常**。

### 3.2 文件结构

```
src/components/{NN}-{name}/__tests__/
├── contract.test.tsx    ← 必含: 传入合法 Props 不抛异常
├── Xxx.test.tsx         ← 单元测试: 交互/样式/状态
└── Yyy.test.tsx
```

### 3.3 contract.test.tsx 最小模板

```typescript
// contract.test.tsx — 验证所有组件 Props 传合法值时不抛异常
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ComponentA } from '../ComponentA';
import { ComponentB } from '../ComponentB';

describe('{NN}-{name} components — Contract: 合法 Props 不抛异常', () => {
  it('ComponentA 正常渲染', () => {
    render(<ComponentA prop1="valid" prop2={42} onAction={vi.fn()} />);
    expect(screen.getByText('expected text')).toBeInTheDocument();
  });

  it('ComponentB 正常渲染', () => {
    render(<ComponentB propX="valid" />);
    expect(screen.getByRole('button')).toBeInTheDocument();
  });
});
```

### 3.4 必覆盖项

| 覆盖项 | 说明 |
|--------|------|
| 每个组件 1 个 it | 目录下所有组件逐一测试 |
| 合法 Props | Props 值为合法边界值，不测试非法输入（那是单元测试的职责） |
| getByRole / getByText | 验证渲染产出存在 |
| vi.fn() | 回调 Props 必须传 mock |

> 参考: `src/components/00-01-foundation/__tests__/contract.test.tsx` — 9 个组件逐一验证，含 loading/empty/error 三态覆盖。

---

## §4 → Store 测试模式

### 4.1 核心原则

Store 测试分两层：**contract 验证接口** + **persist 验证序列化**。

### 4.2 两层结构

| 层 | 目标 | 测试内容 |
|----|------|---------|
| **Contract** | 验证接口完整性 | 每个 Action 调用后状态符合预期、selector 精确性、边界值 |
| **Persist** | 验证序列化正确 | localStorage 读写一致性、版本迁移、非法 JSON 兜底 |

### 4.3 代码示例

```typescript
// Store Contract 测试模式
describe('layoutStore — Contract', () => {
  it('toggleSidebar 切换 Expanded 状态', () => {
    const { toggleSidebar, getState } = useLayoutStore;
    const before = getState().sidebarExpanded;
    toggleSidebar();
    expect(getState().sidebarExpanded).toBe(!before);
  });

  it('breakpoint 默认值为 desktop', () => {
    expect(useLayoutStore.getState().breakpoint).toBe('desktop');
  });
});

// Persist 测试模式
describe('layoutStore — Persist', () => {
  it('序列化后反序列化一致', () => {
    const state = useLayoutStore.getState();
    const json = JSON.stringify({ state, version: 0 });
    const rehydrated = JSON.parse(json);
    expect(rehydrated.state.sidebarExpanded).toBe(state.sidebarExpanded);
  });
});
```

> 契约定义 → `docs/specs/contracts/store-contracts.md`。现有 Store 数量 16 个，原型要求 13 个。

---

## §5 → 5 态覆盖要求

### 5.1 核心原则

每个组件的测试文件必须覆盖 **default / hover / active / empty / error** 五种状态。

> 5 态矩阵定义 → `docs/specs/contracts/interaction-states.md` §1。

### 5.2 00-01-foundation 5 态对照

| 状态 | 00-01-foundation 对应 | 测试文件 |
|------|-------------------|---------|
| Default | NavLink 非 active: `text-sidebar-foreground` | `NavLink.test.tsx` L24-28 |
| Hover | QuickActionCard hover: `hover:border-primary/30 hover:bg-accent` | `QuickActionCard.test.tsx` (CSS class 声明) |
| Active | ActivityBarIcon active: `bg-accent text-primary` + 左侧竖条 | `ActivityBarIcon.test.tsx` L31-36 |
| Empty | WelcomeContent 空模块 → EmptyState "暂无可用模块" | `contract.test.tsx` L142-157 |
| Error | WelcomeContent registryError → EmptyState + retry | `contract.test.tsx` (registryError 分支) |

### 5.3 测试编写规范

```
每个组件测试文件必须包含:
  [ ] Default: 正常 Props 渲染
  [ ] Active / isActive=true: active 样式断言
  [ ] Empty: 空数据时对应表现（隐藏或 EmptyState）
  [ ] Error: 错误态（如有）→ 错误消息 + 重试按钮
  [ ] 交互: 点击/键盘事件触发回调

Hover 状态: 如无法用 jsdom 模拟，至少验证 className 包含对应 Tailwind hover: 前缀
```

> 00-01-foundation 组件测试文件列表: `ActivityBarIcon.test.tsx`, `NavLink.test.tsx`, `QuickActionCard.test.tsx`, `WelcomeHeader.test.tsx`, `RecentItemsList.test.tsx`, `RecentItem.test.tsx`, `QuickStartTips.test.tsx`, `EmptyState.test.tsx`, `ConnectionStatus.test.tsx`, `contract.test.tsx`。

---

## §6 → DesktopShell 单一注入点

### 6.1 核心原则

`DesktopShell.tsx` 是整个应用的**唯一 Store 读取点**。所有 4 个 Store（`layoutStore` / `workbenchStore` / `moduleRegistryStore` / `panelStore`）只在此组件内读取，通过 Props 显式注入给所有子组件。任何子组件文件内**禁止**出现 `import { useXxxStore }`。

> 源码验证: `DesktopShell.tsx` 第 10-13 行集中 import 4 个 Store，第 36-63 行集中读取全部所需字段。

### 6.2 注入链路

```
DesktopShell.tsx               ← 唯一 Store 读取点
  ├── useLayoutStore()         ← breakpoint/sidebar/sizes/...
  ├── useWorkbenchStore()      ← root/activeModuleId/...
  ├── useModuleRegistryStore() ← modules/def
  ├── usePanelStore()          ← selectedAsset/bottomPanelTab
  │
  ├── TitleBar    ← Props: version, onSearchFocus
  ├── ActivityBar ← Props: modules, activeModuleId, breakpoint, onActivate
  ├── Sidebar     ← Props: moduleId, moduleName, sidebarTabs, width, onResize
  ├── BottomPanel ← Props: expanded, height, activeTab, tabs, onToggle, onSetHeight, onSetActiveTab
  ├── RightPanel  ← Props: asset, visible, width, onClose, onResize
  └── StatusBar   ← Props: connectionStatus, mountPoints, version
```

### 6.3 违反示例

```typescript
// ❌ 禁止 — 子组件直接 import Store
import { useLayoutStore } from '@shared/stores/layoutStore';

function MyChild() {
  const breakpoint = useLayoutStore((s) => s.breakpoint); // 绕过 Props 注入
}

// ✅ 正确 — Props 驱动
interface MyChildProps {
  breakpoint: string;
}
function MyChild({ breakpoint }: MyChildProps) {
  // 不 import 任何 Store
}
```

### 6.4 例外

如果子组件已有可选 Props（§9），允许内部使用 `useXxxStore()` 作为 fallback，但这是**渐进迁移期**的特例——最终目标仍是 Props-only。

---

## §7 → Portal 浮层模式

### 7.1 核心原则

所有固定定位的覆盖层（浮层/命令面板/菜单/拖拽幽灵）统一使用 `createPortal` 挂载到 `document.body`。不在父容器的 DOM 层级内渲染，避免 z-index 层叠和 `overflow:hidden` 裁剪问题。

### 7.2 已应用 Portal 的组件

| 组件 | 文件 | 用途 |
|------|------|------|
| `CommandPalette` | `layout/CommandPalette.tsx` | ⌘K 命令面板，全屏半透明遮罩 + 居中搜索面板 |
| `DropOverlay` | `layout/DropOverlay.tsx` | 拖拽全屏透明层，承载 `SplitPreview` + `DragGhost` |
| `ContextMenu` | `layout/ContextMenu.tsx` | 右键上下文菜单（使用 `fixed` 定位，未用 Portal 但遵从外层 Portal 挂载约定） |
| `DragGhost` | `layout/DragGhost.tsx` | 拖拽幽灵元素，由 `DropOverlay` 内部渲染到 Portal |

### 7.3 代码模板

```typescript
import { createPortal } from 'react-dom';

export function MyOverlay({ open, onClose, children }: MyOverlayProps) {
  if (!open) return null;

  return createPortal(
    <div
      data-component="my-overlay"
      className="fixed inset-0 z-[100]"
    >
      {/* 半透明遮罩 */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />
      {/* 内容面板 */}
      <div className="absolute top-[20%] left-1/2 -translate-x-1/2 ...">
        {children}
      </div>
    </div>,
    document.body,  // ← 挂载到 body
  );
}
```

> 参考: `CommandPalette.tsx` 第 89-154 行，完整 Portal 实现。

### 7.4 约束

| 约束 | 说明 |
|------|------|
| `z-index` ≥ 50 | 高于 Workbench 默认层级，防止被 TabPane 遮挡 |
| `fixed inset-0` | 覆盖全视口，不再依赖父容器尺寸 |
| 遮罩背景 `bg-black/50` | 统一半透明遮罩，点击关闭 |
| `document.body` 挂载 | 不挂载到父容器，彻底规避 overflow/z-index 问题 |

---

## §8 → ErrorBoundary 崩溃隔离

### 8.1 核心原则

每个业务模块包裹 `ErrorBoundary`，单个模块崩溃不扩散到整个应用。使用 **类组件** `componentDidCatch`（React 19 仍需要），提供红色边框告警 + 错误信息 + 重试/关闭按钮。

### 8.2 Props 接口

```typescript
interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;   // 自定义回退 UI
  moduleName?: string;          // 模块名，用于错误标题
  onRetry?: () => void;         // 重试回调
  onClose?: () => void;         // 关闭回调
}
```

### 8.3 视觉规范

| 元素 | 样式 |
|------|------|
| 边框 | `border-2 border-red-500 rounded-md` — 红色醒目标识 |
| 图标 | `TriangleAlert` (lucide) `text-red-500` |
| 标题 | `{moduleName} 渲染异常` / `组件渲染异常` |
| 错误消息 | 显示 `error.message`，小字居中 |
| 堆栈 | `<pre>` 滚动容器，`text-xs text-slate-500`，可选 |
| 重试按钮 | `bg-slate-700 hover:bg-slate-600` |
| 关闭按钮 | `border border-slate-600` + X 图标 |

### 8.4 使用示例

```typescript
// DesktopShell 环绕式包裹
<ErrorBoundary moduleName="队列管理" onRetry={() => reload()} onClose={() => closeTab()}>
  <QueueModule />
</ErrorBoundary>
```

> 源码: `layout/ErrorBoundary.tsx` (100 行)。类组件，`getDerivedStateFromError` + `componentDidCatch` 双钩子。

### 8.5 与全局 ErrorBoundary 的关系

| 层级 | 文件 | 用途 |
|------|------|------|
| **全局** | `src/components/ErrorBoundary.tsx` | 应用顶层兜底，拦截未被模块级捕获的错误 |
| **模块级** | `layout/ErrorBoundary.tsx` | 每个 TabPane 包裹，隔离单个模块崩溃 |

全局 ErrorBoundary 捕获后使用同样的红色边框告警，但不提供"关闭"按钮（无法关闭根应用）。

---

## §9 → 可选 Props 兼容迁移

### 9.1 核心原则

所有 Props 设为**可选**（`?` 标记），未传入时组件内部 fallback 到 `useXxxStore()`。允许**渐进式迁移**：新代码走 Props 注入，旧代码继续用 Store 直读，无需一次性全部改造。

### 9.2 已应用可选 Props 的组件

| 组件 | Props 可选字段 | 未传入时 fallback |
|------|--------------|-------------------|
| `WorkbenchTabBar` | `tabs?`, `activeTabId?`, `leafScope?`, `onSelectTab?`, ... | `useWorkbenchStore()` 直读 |
| `WorkbenchArea` | `moduleComponents?` | `useModuleRegistryStore()` 直读 |
| `SplitRoot` | `moduleComponents?`, `isSplitMode?`, `allLeafCount?`, 全部回调 `?` | 旧接口：`node.type === 'leaf'` → 直接渲染 `TabPane` |

### 9.3 代码模板

```typescript
// ── Step 1: Props 全部可选 ──
interface MyComponentProps {
  data?: MyData[];
  onAction?: (id: string) => void;
}

// ── Step 2: fallback 到 Store ──
function MyComponent(props: MyComponentProps) {
  const storeData = useMyStore((s) => s.data);
  const storeAction = useMyStore((s) => s.action);
  const data = props.data ?? storeData;
  const onAction = props.onAction ?? storeAction;

  // ... 渲染逻辑不变
}
```

### 9.4 迁移阶段

| 阶段 | Props 状态 | Store 直接调用 |
|------|-----------|:---:|
| **Phase 1（当前）** | 全部 `?` 可选 | ✅ 允许 fallback |
| **Phase 2（目标）** | 全部必填（去掉 `?`） | ❌ 禁止（Props-only） |

> 参考: `WorkbenchTabBar.tsx` 第 17-30 行 Props 全可选 + 第 4 行 Store import 作 fallback。`SplitRoot.tsx` 第 37 行 `if (!useNewInterface)` 向后兼容旧调用。

---

## §10 关联文档

| 文档 | 路径 | 关系 |
|------|------|------|
| 组件 Props 契约 | `docs/specs/contracts/component-props.md` | Props 定义权威源 |
| 交互状态契约 | `docs/specs/contracts/interaction-states.md` | 5 态矩阵权威源 |
| 设计令牌契约 | `docs/specs/contracts/design-tokens.md` | CSS 令牌权威源 |
| Store 契约 | `docs/specs/contracts/store-contracts.md` | Store 接口权威源 |
| 模块接入标准 | `docs/standards/module-integration.md` | 同目录平行标准 |
| 00-插件系统模块 | `docs/modules/03-01-plugin-system.md` §9 | 组件接入模式 |

---

## §11 禁止行为

| 禁止 | 替代 |
|------|------|
| 组件内 import Store | Props 注入（由父组件 DesktopShell 统一读取）；渐进迁移期用 §9 可选 Props fallback |
| Props 类型不导出 | `export interface XxxProps` |
| 硬编码颜色在 className | Tailwind 语义 class（`bg-card` / `text-muted-foreground`） |
| 组件目录无 contract.test.tsx | 按 §3 模板创建 |
| 测试只覆盖 default 状态 | 覆盖 5 态: default/hover/active/empty/error |
| Store 测试不验证 persist | 加 persist 序列化一致性测试 |
| 多个组件写在同一文件 | 一个文件一个组件 |
| 浮层/覆盖层不挂 Portal | 用 `createPortal(..., document.body)`，见 §7 |
| 模块不包裹 ErrorBoundary | 每个业务模块包裹 `ErrorBoundary`，见 §8 |

---

## §12 诊断模块专属模式

> **来源**: 00-03-diagnostic 模块实现（2026-07-23）— 诊断子系统沉淀的模式，可复用于其他监控/运维类模块。
> **适用场景**: 健康检测面板、配置管理、SSE 实时监控、错误反馈

### 12.1 ErrorBoundary 两层模式

诊断模块在两个层级包裹 ErrorBoundary：

| 层级 | 位置 | 用途 |
|------|------|------|
| **路由级** | `DiagnosticView` 内包裹 Center 区 | 隔离单个面板崩溃，提供 [复制诊断] + [重试] |
| **全局兜底** | `App.tsx` 根级别 | 拦截未被路由级捕获的致命错误，提供 [复制诊断] + [重新加载] |

```
App.tsx
├── ErrorBoundary (global)          ← 全局兜底
│   ├── DesktopShell
│   │   ├── TabPane (诊断)
│   │   │   └── ErrorBoundary (route) ← 路由级隔离
│   │   │       └── DiagnosticView
```

**复制诊断状态机**（`idle` → `loading` → `success`/`failed` → `idle`）：

```typescript
type CopyState = 'idle' | 'loading' | 'success' | 'failed';
// idle: "复制诊断" 按钮可用
// loading: 按钮 disabled, opacity-70
// success: "已复制" 1.5s 后自动恢复 idle
// failed: 展开 <pre> 文本区，用户手动复制
```

> 源码: `src/components/diagnostic/ErrorBoundary.tsx` (class 组件, ~170 行)
> 测试: `src/components/diagnostic/__tests__/ErrorBoundary.test.tsx`

### 12.2 HealthCard 4 色变体模式

状态驱动卡片，4 种颜色语义（green/amber/red/gray），每种对应特定的视觉组合：

```typescript
type HealthCardStatus = 'green' | 'amber' | 'red' | 'gray';

// DOT_COLOR_MAP: dot 色（硬编码语义色）
// STATUS_TEXT_MAP: "正常"/"警告"/"异常"/"未知"
// BORDER_MAP: 仅 red 加 `rgba(239,68,68,0.3)` 边框加重
```

| 状态 | Dot | 文字 | 边框 | 语义 |
|------|-----|------|------|------|
| `green` | `#22C55E` | 正常 | border-border (默认) | 服务健康 |
| `amber` | `#F59E0B` | 警告 | border-border (默认) | 性能降级/接近阈值 |
| `red` | `#EF4444` | 异常 | `rgba(239,68,68,0.3)` | 服务不可用 |
| `gray` | muted-foreground | 未知 | border-border (默认) | 未检测/API 不可达 |

**关键约束**：状态 dot 颜色使用硬编码色值（非 Tailwind @theme），原因：这些是**语义色标**（Success/Warning/Error），在组件层直接映射，无需走 Token 间接层。其他元素使用 Tailwind 语义 class（`bg-card` / `text-muted-foreground`）。

> 源码: `src/components/diagnostic/HealthCard.tsx` (80 行)
> 测试: `src/components/diagnostic/__tests__/HealthCard.test.tsx` — 4 种变体 + 点击回调

### 12.3 Zustand persist + localStorage fallback 降级模式

诊断 Store 需要持久化配置（阈值/扫描周期/防抖），但 localStorage 可能不可用（隐私模式/配额满/Safari ITP）：

```typescript
// diagnosticStore.ts
persist(state, {
  name: 'aigc-diagnostic-store-v1',
  storage: createJSONStorage(() => {
    try {
      return localStorage;
    } catch {
      // 降级：纯内存存储
      return {
        getItem: () => null,
        setItem: () => {},
        removeItem: () => {},
      };
    }
  }),
  partialize: (state) => ({
    // 仅持久化配置字段，环形缓冲和问题列表不持久化
    sourceHealthThresholdMs: state.sourceHealthThresholdMs,
    sourceHealthCheckIntervalMs: state.sourceHealthCheckIntervalMs,
    sourceHealthDiagCooldownMs: state.sourceHealthDiagCooldownMs,
  }),
})
```

**模式要点**：
1. `try/catch localStorage` — 降级为纯内存，不抛异常
2. `partialize` — 只持久化配置，不持久化运行时数据（环形缓冲/问题列表）
3. `merge` — 合并持久化配置到当前状态，其余保留默认值

> 源码: `src/shared/stores/diagnosticStore.ts:324-350`
> 测试: `src/__tests__/integration/appConfig.persist.test.ts`

### 12.4 SH-CONFIG 约束校验模式

多字段联动校验 + Draft/Save 两阶段提交：

```typescript
// 约束定义（3 条 SH-CONFIG-001）:
// 1. checkIntervalMs < thresholdMs
// 2. diagCooldownMs >= thresholdMs
// 3. thresholdMs / checkIntervalMs >= 2

// Draft 阶段: 实时校验，违规 → 滑块红色 + 保存 disabled + tooltip
// Save 阶段: validateShConfig() + validateSourceHealthConfig() 双重校验

// 批量设置（避免逐字段过渡状态被误拒绝）
setAllHealthConfig(thresholdMs, checkIntervalMs, diagCooldownMs)
```

**模式要点**：
1. 单字段 setter 也校验与其他字段的组合（不独立校验）
2. `setAllHealthConfig()` 批量 API 允许过渡状态
3. 前端 Store 校验（非后端校验）— 用户即时反馈
4. 保留 `console.warn` 日志用于调试被拒绝的校验

> 源码: `src/shared/stores/diagnosticStore.ts:28-46` (validateShConfig)
> 测试: `DiagnosticSettings.test.tsx` — 合法组合/约束违反/保存后恢复

### 12.5 useSourceHealth 定时扫描 + SSE 联动模式

混合模式健康监控 Hook：主动轮询 + 被动事件 + 沉寂判定 + emit 幂等：

```
Timer (可配间隔)           SSE EventSource
     │                          │
     ├─ 扫描 10 source ─────────┤
     │  ├─ lastSeenAt vs thresholdMs → gray dot
     │  ├─ cooldown Map → 幂等 emit
     │  └─ 更新 sourceStates
     │                          │
     ├─ SSE 断开 ───────────────┤
     │  └─ isPaused=true, timer 暂停, all gray
     │                          │
     └─ SSE 重连 ───────────────┘
        └─ isPaused=false, timer 恢复, 全量扫描
```

**模式要点**：
1. Timer 间隔从 Store 读取（可运行时热更新）
2. 沉寂判定：`now - lastSeenAt >= thresholdMs` → gray dot
3. emit 幂等：`cooldowns: Map<LogSource, number>` 同 source 冷却窗口仅 emit 1 次
4. SSE 断连保护：`isPaused` + `isPausedRef` 双变量防闭包陷阱
5. 启动失败检测：init 阶段 error → red dot

> 源码: `src/shared/hooks/useSourceHealth.ts` (~150 行)
> 测试: `src/shared/hooks/__tests__/useSourceHealth.test.ts`
