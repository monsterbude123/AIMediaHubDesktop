---
layer: fact
---

# Store Contracts — 00-01-foundation 模块

> 权威源：`src/shared/stores/layoutStore.ts` + `src/shared/stores/moduleRegistryStore.ts` + `src/shared/stores/recentItemsStore.ts`
> 格式：ADDED / MODIFIED（Review） | 变更走 ADDITIVE 流程
> 项目级契约引用：参见 `../../contracts/store-contracts.md`（全量 Store 注册表、persist key 约定）

---

## §0 通用约定（继承自项目级契约）

- Zustand `create()` 单 store，`persist` 可选
- 命名：`use{Xxx}Store` → 默认 export
- 类型导出：`XxxState` interface → 供下游类型引用
- 订阅精确度：优先 `useShallow` / 字段级 selector，避免全量订阅
- 契约对齐：`../../contracts/store-contracts.md` §0

---

## §1 layoutStore（MODIFIED — 00-foundation 改造）

### 1.1 接口定义

```typescript
interface LayoutState {
  // ── Geometry ──
  sidebarExpanded: boolean;          // MODIFIED: 原 sidebarCollapsed 取反（语义反转）
  bottomPanelExpanded: boolean;      // MODIFIED: 原 bottomPanelOpen（重命名）
  rightPanelVisible: boolean;        // MODIFIED: 原 rightPanelOpen（重命名）
  sidebarWidth: number;              // 保留
  rightPanelWidth: number;           // 保留
  bottomPanelHeight: number;         // 保留

  // ── Responsive ──
  breakpoint: 'desktop' | 'tablet' | 'mobile';  // MODIFIED: 原 isMobile + isTablet → 枚举合并

  // ── Application ──
  activeModuleId: string | null;     // ADDED
  commandPaletteOpen: boolean;       // ADDED

  // ── Actions (unchanged) ──
  toggleSidebar: () => void;
  setSidebarWidth: (w: number) => void;
  setRightPanelWidth: (w: number) => void;
  toggleRightPanel: () => void;
  toggleBottomPanel: () => void;
  setBottomPanelHeight: (h: number) => void;

  // ── Actions (ADDED) ──
  activateModule: (moduleId: string) => void;
  openCommandPalette: () => void;
  setBreakpoint: (bp: 'desktop' | 'tablet' | 'mobile') => void;
}
```

### 1.2 变更清单

| 条目 | 变更类型 | 前值 | 后值 |
|------|:---:|------|------|
| `sidebarExpanded` | **MODIFIED** | `sidebarCollapsed: boolean` | `sidebarExpanded: boolean`（语义反转） |
| `bottomPanelExpanded` | **MODIFIED** | `bottomPanelOpen: boolean` | `bottomPanelExpanded: boolean` |
| `rightPanelVisible` | **MODIFIED** | `rightPanelOpen: boolean` | `rightPanelVisible: boolean` |
| `bottomPanelTab` | **REMOVED** | `'tasks'\|'progress'\|'logs'\|'output'` | → `panelStore.bottomPanelTab` |
| `detailPanelTab` | **REMOVED** | `'properties'\|'tags'\|'ai_meta'` | → `panelStore.selectedAsset` 驱动 |
| `isMobile` / `isTablet` | **MODIFIED→MERGE** | 两个 `boolean` | `breakpoint` 枚举 |
| `activateModule` | **ADDED** | — | `(moduleId: string) => void` |
| `openCommandPalette` | **ADDED** | — | `() => void` |
| `setBreakpoint` | **ADDED** | — | `(bp) => void` |
| `activeModuleId` | **ADDED** | — | `string \| null` |
| `commandPaletteOpen` | **ADDED** | — | `boolean` |

### 1.3 默认值 & persist

```typescript
{
  sidebarExpanded: true,
  bottomPanelExpanded: true,
  rightPanelVisible: true,
  sidebarWidth: 260,
  rightPanelWidth: 320,
  bottomPanelHeight: 200,
  breakpoint: 'desktop',
  activeModuleId: null,
  commandPaletteOpen: false,
}
```

persist key: `amh-layout`（不变）

### 1.4 Consumer 关系

| Consumer | 读取字段 |
|----------|---------|
| `DesktopShell` | 全部 geometry + `activateModule` + `openCommandPalette` |
| `ActivityBar` | `activeModuleId` + `breakpoint` + `activateModule` |
| `Sidebar` | `sidebarWidth` |
| `TitleBar` | `openCommandPalette` |
| `MobileShell` | `breakpoint` |

---

## §2 moduleRegistryStore（MODIFIED — 00-foundation 新增字段）

### 2.1 接口定义

```typescript
interface ModuleRegistryState {
  // ── 保留 ──
  modules: Map<string, ModuleDef>;

  // ── ADDED by 00-foundation ──
  loading: boolean;
  error: Error | null;
  sidebarTabs: SidebarTabDef[];  // 所有已注册模块聚合的 Sidebar Tab 列表

  // ── 保留 Actions ──
  registerModule: (module: ModuleDef) => void;
  unregisterModule: (id: string) => void;

  // ── ADDED Actions ──
  reload: () => void;
  setLoading: (loading: boolean) => void;
  setError: (error: Error | null) => void;
}
```

### 2.2 变更清单

| 条目 | 变更类型 | 说明 |
|------|:---:|------|
| `loading: boolean` | **ADDED** | 模块注册表加载中状态 |
| `error: Error \| null` | **ADDED** | 加载失败时的错误信息 |
| `sidebarTabs: SidebarTabDef[]` | **ADDED** | 聚合所有 `ModuleDef.sidebarTabs`，自动在 `registerModule` 时更新 |
| `reload()` | **ADDED** | 重新加载模块注册表 |
| `setLoading()` | **ADDED** | 原子设置加载状态 |
| `setError()` | **ADDED** | 原子设置错误状态 |

### 2.3 `sidebarTabs` 计算规则

`registerModule(module)` 调用时自动通过 `collectSidebarTabs(modules)` 重新计算 — 遍历所有 `modules.values()`，收集 `ModuleDef.sidebarTabs` 字段，展平并去重（按 `SidebarTabDef.id`）。

### 2.4 默认值

```typescript
{
  modules: new Map(),
  loading: false,
  error: null,
  sidebarTabs: [],
}
```

无 persist（纯内存 Store）。

### 2.5 Consumer 关系

| Consumer | 读取字段 |
|----------|---------|
| `DesktopShell` | `modules`（Array.from）+ `sidebarTabs` |
| `Sidebar` | `sidebarTabs` |
| `WelcomeContent` | `modules` + `loading` + `error` + `reload` |
| `ActivityBar` | `modules` |

---

## §3 recentItemsStore（ADDED — 00-foundation 专属新增）

### 3.1 接口定义

```typescript
import type { RecentItem } from '@shared/types/recentItem';

interface RecentItemsState {
  // ── State ──
  items: RecentItem[];
  isLoading: boolean;
  error: Error | null;

  // ── Actions ──
  fetchRecent: () => Promise<void>;
  addItem: (item: RecentItem) => void;
  clearAll: () => void;
}

interface RecentItem {
  id: string;
  name: string;
  path: string;
  type: 'asset' | 'model' | 'task';
  accessedAt: string;  // ISO 8601
}
```

### 3.2 行为契约

| Action | 行为 |
|--------|------|
| `fetchRecent()` | 设置 `isLoading=true` → 获取最近打开列表（ponytail: 无后端时保留现有 items 本地降级）→ 设置 `isLoading=false` |
| `addItem(item)` | 去重插入（同 id 移除旧条目）→ 头部追加 → 列表维持最新顺序 |
| `clearAll()` | 清空 `items` + 重置 `isLoading=false` + `error=null` |

### 3.3 默认值

```typescript
{
  items: [],
  isLoading: false,
  error: null,
}
```

无 persist（session 级，重启清空）。

### 3.4 Consumer 关系

| Consumer | 读取字段 |
|----------|---------|
| `WelcomeContent` | `items` + `isLoading` → 传给 `RecentItemsList` |
| `DesktopShell` | `fetchRecent()` 在 mount 时调用 |

### 3.5 边界约束

- `RecentItemsList` 仅展示最近 5 项（`items.slice(0, 5)`）
- 空列表 + 非加载中 → 整块隐藏（`return null`）
- `addItem` 无上限（内存中累积），前端展示层自行截断
