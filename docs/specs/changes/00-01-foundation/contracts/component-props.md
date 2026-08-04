---
layer: fact
---

# Component Props Contract — 00-01-foundation 模块

> 权威源：`src/components/00-foundation/*.tsx` + `src/components/layout/*.tsx`
> 格式：ADDED（Review） | 变更走 ADDITIVE 流程
> 项目级契约引用：参见 `../../contracts/component-props.md` §1（全量布局组件 Props 定义）

---

## §0 核心原则（继承自项目级契约）

所有组件 **必须接受显式 Props**（纯展示组件），数据由父组件 `DesktopShell` 从 Store 取出后通过 Props 注入。

> 反模式：子组件禁止直接 import/读 Store，详见 `../../../../standards/component-patterns.md` §1.1

参见 `../../contracts/component-props.md` §核心原则

---

## §1 Foundation 专属组件（`src/components/00-foundation/`）

### 1.1 WelcomeHeader — 欢迎页标题 + 版本文本

```typescript
interface WelcomeHeaderProps {
  version: string;  // 来自 appConfigStore，如 "1.0.0"
}
```

| Prop | Source | Notes |
|------|--------|-------|
| `version` | `DesktopShell` → `appConfigStore` | 不含 `v` 前缀 |

### 1.2 WelcomeContent — 欢迎页组装容器

```typescript
interface WelcomeContentProps {
  modules: ModuleDef[];           // from moduleRegistryStore
  version: string;                // from appConfigStore
  recentItems: RecentItem[];      // from recentItemsStore
  recentLoading: boolean;         // from recentItemsStore
  registryLoading: boolean;       // from moduleRegistryStore
  registryError: Error | null;    // from moduleRegistryStore
  onQuickAction: (target: string) => void;
  onRecentClick: (item: RecentItem) => void;
  onRetry: () => void;
}
```

| Prop | Source | Notes |
|------|--------|-------|
| `modules` | `moduleRegistryStore.modules` | 控制 Welcome vs EmptyState 分支 |
| `registryLoading` | `moduleRegistryStore.loading` | `true` → spinner |
| `registryError` | `moduleRegistryStore.error` | 非 null → EmptyState |
| `recentItems` | `recentItemsStore.items` | 传给 `RecentItemsList` |
| `onRetry` | → `moduleRegistryStore.reload()` | EmptyState 的"重新加载"按钮 |

### 1.3 QuickActionCard — 快捷操作卡片

```typescript
interface QuickActionCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
}
```

| Prop | Type | Notes |
|------|------|-------|
| `icon` | `LucideIcon` | 图标组件类型（非 JSX 元素） |
| `title` | `string` | ≤ 6 字 |
| `description` | `string` | ≤ 20 字 |
| `onClick` | `() => void` | 导航到目标模块 |

### 1.4 RecentItemsList — 最近打开列表容器

```typescript
interface RecentItemsListProps {
  items: RecentItem[];
  isLoading: boolean;
  onItemClick: (item: RecentItem) => void;
}
```

| Prop | Source | Notes |
|------|--------|-------|
| `items` | `recentItemsStore.items` | 空 → `return null`（隐藏整块） |
| `isLoading` | `recentItemsStore.isLoading` | `true` → skeleton（5 行 pulse） |

**行为契约**：`items.length === 0 && !isLoading` → 组件不渲染（`return null`）。

### 1.5 RecentItem — 最近打开列表行

```typescript
interface RecentItemProps {
  item: RecentItem;
  onClick: (item: RecentItem) => void;
}
```

**内部**：根据 `item.type` 选择对应图标（`asset`→`File`, `model`→`Cpu`, `task`→`ListTodo`），格式化 `accessedAt` 为相对时间。

### 1.6 QuickStartTips — 快捷键提示（无 Props）

```typescript
function QuickStartTips(): JSX.Element
```

纯静态组件，无 Props。内联 3 条快捷键提示，国际化时改为 Props 注入。

### 1.7 EmptyState — 空状态

```typescript
interface EmptyStateProps {
  onRetry: () => void;
}
```

**视觉**：`TriangleAlert` 图标 + "暂无可用模块" + "重新加载"按钮。

### 1.8 ConnectionStatus — 连接状态指示器

```typescript
type ConnectionStatusType = 'connected' | 'degraded' | 'disconnected';

interface ConnectionStatusProps {
  status: ConnectionStatusType;
}
```

| `status` | 圆点颜色 | 文字 |
|----------|---------|------|
| `connected` | `bg-state-success` (绿) | 就绪 |
| `degraded` | `bg-state-warning` (黄) | 降级 |
| `disconnected` | `bg-state-error` (红) | 离线 |

### 1.9 NavLink — 侧边栏导航链接

```typescript
interface NavLinkProps {
  icon: LucideIcon;
  label: string;
  href: string;
  isActive: boolean;
  onClick: (href: string) => void;
  badge?: number;
}
```

| Prop | Type | Notes |
|------|------|-------|
| `badge` | `number \| undefined` | 非 0 且非 undefined → 显示红色徽标 |

### 1.10 ActivityBarIcon — 活动栏图标（40×40px）

```typescript
interface ActivityBarIconProps {
  icon: LucideIcon;
  label: string;
  moduleId: string;
  isActive: boolean;
  onClick: (moduleId: string) => void;
}
```

**视觉状态**：
- `isActive=true` → `bg-accent text-primary` + 左侧竖条（`w-0.5 bg-primary`）
- `isActive=false` → `text-muted-foreground hover:bg-hover`

---

## §2 布局组件（`src/components/layout/`）— foundation 消费专用子集

> 完整定义参见 `../../contracts/component-props.md` §1。此处仅列出 foundation 模块专用 Props 子集。

### 2.1 DesktopShell — Store 唯一注入点

参见 `../../contracts/component-props.md` §1.1。无显式 Props（作为顶层组件直接读 4 个 Store）。

### 2.2 TitleBar

```typescript
interface TitleBarProps {
  version: string;           // from appConfigStore
  onSearchFocus: () => void; // → openCommandPalette
}
```

参见 `../../contracts/component-props.md` §1.2

### 2.3 ActivityBar

```typescript
interface ActivityBarProps {
  modules: ModuleDef[];
  activeModuleId: string | null;
  breakpoint: 'desktop' | 'tablet' | 'mobile';
  onActivate: (moduleId: string) => void;
}
```

参见 `../../contracts/component-props.md` §1.3

### 2.4 Sidebar

```typescript
interface SidebarProps {
  moduleId: string | null;
  moduleName: string;
  sidebarTabs: SidebarTabDef[];
  width: number;
  onResize: (width: number) => void;
}
```

参见 `../../contracts/component-props.md` §1.5

### 2.5 StatusBar

```typescript
interface StatusBarProps {
  connectionStatus: 'connected' | 'degraded' | 'disconnected';
  mountPoints: number;
  version: string;
  serviceCount?: { healthy: number; total: number };
}
```

参见 `../../contracts/component-props.md` §5

---

## §3 Props 流拓扑（Foundation 模块视角）

```
DesktopShell (read 4 stores)
  │
  ├─→ TitleBar          { version, onSearchFocus }
  ├─→ ActivityBar       { modules, activeModuleId, breakpoint, onActivate }
  │     └─→ ActivityBarIcon  { icon, label, moduleId, isActive, onClick }
  ├─→ Sidebar           { moduleId, moduleName, sidebarTabs, width, onResize }
  │     └─→ NavLink     { icon, label, href, isActive, onClick, badge? }
  ├─→ WorkbenchArea     (out of foundation scope)
  ├─→ StatusBar         { connectionStatus, mountPoints, version, serviceCount? }
  │     └─→ ConnectionStatus { status }
  └─→ WelcomeContent    { modules, version, recentItems, ... }
        ├─→ WelcomeHeader     { version }
        ├─→ QuickActionCard   { icon, title, description, onClick }
        ├─→ RecentItemsList   { items, isLoading, onItemClick }
        │     └─→ RecentItem  { item, onClick }
        ├─→ QuickStartTips    (no props)
        └─→ EmptyState        { onRetry }
```

---

## §4 Contract 校验规则

所有 foundation 组件必须满足：

1. **无 Store import**：`src/components/00-foundation/` 下所有 `.tsx` 不得 `import … from '@shared/stores/…'`
2. **Props 非空**：每个组件 `interface XxxProps` 必须显示定义
3. **合法 Props 不抛异常**：vitest smoke test 已覆盖（`contract.test.tsx`）
4. **事件回调类型安全**：`onClick` / `onRetry` / `onActivate` 等必须显式声明参数类型
