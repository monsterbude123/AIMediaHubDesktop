# Event Contracts: 15-bottom-panel-problems

> **Change**: 15-bottom-panel-problems | **阶段**: contract  
> **日期**: 2026-07-09  
> **模式**: 消费方（订阅 10-app-shell 事件 + 新增 1 个本地事件）  
> **技术栈**: 浏览器 CustomEvent + Zustand persist  
> **关联**: [api-contracts.md](api-contracts.md) · [domain-models.md](domain-models.md) · [10-app-shell/contracts/events.md](../../10-app-shell/contracts/events.md)

---

## 0. 事件总览

```
15-bottom-panel-problems 事件契约

┌──────────────────────────────────────────────────────────────────┐
│  复用自 10-app-shell (既有事件)                                    │
│  ──────────────────────────────────────────────────────────────  │
│  workbench:panel:toggle  (订阅)  ← StatusBar 联动                │
│  module:open / module:close (不订阅, BottomPanelContent 内部消化) │
└──────────────────────────────────────────────────────────────────┘
                              ↕ 订阅
┌──────────────────────────────────────────────────────────────────┐
│  15-bottom-panel-problems 本地新增事件                              │
│  ──────────────────────────────────────────────────────────────  │
│  problems:filter:change   (新增)  ← useProblemsFilterStore 持久化│
└──────────────────────────────────────────────────────────────────┘
                              ↕ dispatch
┌──────────────────────────────────────────────────────────────────┐
│  订阅者 (15 内部组件)                                              │
│  ──────────────────────────────────────────────────────────────  │
│  BottomPanelProblemsView  ← problems:filter:change (重渲染列表)   │
│  useProblemsFilterStore.set ← 触发 problems:filter:change         │
└──────────────────────────────────────────────────────────────────┘
```

> 本 change **不新增**任何跨 change 共享事件（命名空间 `problems:*` 是 15 内部使用）。不与 10、02、03、04、05、07 命名空间冲突。

---

## 1. 复用自 10-app-shell 的事件（订阅契约）

### 1.1 `workbench:panel:toggle` — 面板展开/折叠

#### 1.1.1 来源

[10-app-shell/contracts/events.md §7](../../10-app-shell/contracts/events.md)：

```typescript
interface PanelToggleEvent {
  event: 'workbench:panel:toggle';
  panel: 'sidebar' | 'rightPanel' | 'bottomPanel';
  open: boolean;
  timestamp: string;
}
```

#### 1.1.2 15 订阅方式

```typescript
// src/components/layout/StatusBar.tsx (15 联动逻辑)
useEffect(() => {
  const handler = (e: CustomEvent<PanelToggleEvent>) => {
    if (e.detail.panel === 'bottomPanel' && e.detail.open) {
      // BottomPanel 展开时 → 切到 problems Tab
      usePanelStore.getState().setActiveBottomPanelTab('problems');
    }
  };
  window.addEventListener('workbench:panel:toggle', handler as EventListener);
  return () => window.removeEventListener('workbench:panel:toggle', handler as EventListener);
}, []);
```

#### 1.1.3 15 不订阅的变体

- 面板切换为 `sidebar` / `rightPanel` → 15 不响应
- 面板为 `bottomPanel` 但 `open === false`（折叠） → 15 不切 Tab（保持当前 Tab）

### 1.2 `module:open` / `module:close` — 模块生命周期

#### 1.2.1 来源

[10-app-shell/contracts/events.md §2 / §3](../../10-app-shell/contracts/events.md)

#### 1.2.2 15 订阅策略

> ⚠️ **15 不直接订阅 `module:open` / `module:close`**，因为：
> 1. BottomPanelProblemsView 是 BottomPanel 内部 Tab 内容，不属于独立 module
> 2. 父级 BottomPanelContent 组件已通过 `panelStore.activeBottomPanelTab === 'problems'` 控制渲染
> 3. 订阅 `module:open` 反而引入不必要的耦合

**唯一触发场景**：15 StatusBar 联动逻辑直接调用 `setActiveBottomPanelTab('problems')`，**不**通过 `module:open` 事件中转。

### 1.3 不变式

```
INV-EVT-01: 15 不修改 10-app-shell 的任何事件定义
INV-EVT-02: 15 订阅事件前必须先 removeEventListener（清理）
INV-EVT-03: 15 不主动 dispatch 10-app-shell 的事件（除非通过调用其公开 API）
```

---

## 2. 本 change 新增事件

### 2.1 `problems:filter:change` — 过滤器变更

#### 2.1.1 触发时机

`useProblemsFilterStore.setFilter(value)` 接受合法值并更新 state 后。

#### 2.1.2 Emitter

`useProblemsFilterStore`（Zustand middleware 或手动 dispatch）。

#### 2.1.3 Payload

```typescript
// src/types/diagnostic-events.ts (15 新增)

import type { IssueLevelFilter } from '@/stores/problemsFilterStore';

export interface ProblemsFilterChangeEvent {
  event: 'problems:filter:change';
  /** 新过滤值 */
  filter: IssueLevelFilter;
  /** 旧过滤值 */
  previousFilter: IssueLevelFilter;
  /** 是否来自持久化恢复（true=从 localStorage 反序列化后首次派发） */
  fromPersistence: boolean;
  /** 事件时间戳 */
  timestamp: string;
}
```

#### 2.1.4 字段定义

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | `'problems:filter:change'` | 事件类型常量 |
| `filter` | `IssueLevelFilter` | 新过滤值（∈ `['all','error','warning','info']`） |
| `previousFilter` | `IssueLevelFilter` | 旧过滤值（用于对比） |
| `fromPersistence` | `boolean` | 区分用户操作 vs 启动时 localStorage 恢复 |
| `timestamp` | `string` | ISO 8601 时间戳 |

#### 2.1.5 订阅者

| 订阅者 | 行为 |
|--------|------|
| **BottomPanelProblemsView** | `filter` 变化 → 重渲染列表（`useProblemsData` 根据 filter 重新请求或前端过滤） |
| **ProblemsFilter 下拉组件** | 同步 UI 高亮状态（受控组件 / 非受控均可） |
| **诊断/性能模块**（可选）| 记录用户过滤偏好变化（不存 PII） |
| **E2E 测试** | 验证 `S2` BDD 场景（过滤切换 + 持久化） |

#### 2.1.6 示例：订阅

```typescript
// src/components/bottom-panel/BottomPanelProblemsView.tsx
import { useProblemsFilterStore } from '@/stores/problemsFilterStore';
import type { ProblemsFilterChangeEvent } from '@/types/diagnostic-events';

useEffect(() => {
  const handler = (e: CustomEvent<ProblemsFilterChangeEvent>) => {
    // 列表重渲染：useProblemsData 内部已订阅 store，自动触发
    console.debug('[ProblemsView] filter changed:', e.detail.previousFilter, '→', e.detail.filter);
  };
  window.addEventListener('problems:filter:change', handler as EventListener);
  return () => window.removeEventListener('problems:filter:change', handler as EventListener);
}, []);
```

#### 2.1.7 触发位置

```typescript
// src/stores/problemsFilterStore.ts (更新 setFilter 触发事件)
setFilter: (value) => {
  if (!VALID_FILTERS.includes(value)) {
    console.warn('[problemsFilterStore] invalid filter value:', value);
    return;
  }
  set((state) => {
    // 仅当值变化时 dispatch（避免无谓事件）
    if (state.filter === value) return state;

    window.dispatchEvent(
      new CustomEvent<ProblemsFilterChangeEvent>('problems:filter:change', {
        detail: {
          event: 'problems:filter:change',
          filter: value,
          previousFilter: state.filter,
          fromPersistence: false,  // 启动时恢复由 onRehydrateStorage 标记
          timestamp: new Date().toISOString(),
        },
      }),
    );
    return { filter: value };
  });
},
```

#### 2.1.8 持久化恢复标记

```typescript
// src/stores/problemsFilterStore.ts (扩展)
export const useProblemsFilterStore = create<ProblemsFilterState>()(
  persist(
    (set) => ({ /* ... */ }),
    {
      name: 'amh-problems-filter',
      partialize: (state) => ({ filter: state.filter }),
      onRehydrateStorage: () => (state) => {
        // 启动时从 localStorage 恢复 → 派发 fromPersistence=true 事件
        if (state) {
          window.dispatchEvent(
            new CustomEvent<ProblemsFilterChangeEvent>('problems:filter:change', {
              detail: {
                event: 'problems:filter:change',
                filter: state.filter,
                previousFilter: 'all',  // 启动前视为默认
                fromPersistence: true,
                timestamp: new Date().toISOString(),
              },
            }),
          );
        }
      },
    },
  ),
);
```

> 注意：`onRehydrateStorage` 在 Zustand 4 是**不稳定**的 API。Implementer 须先验证 Zustand 版本是否支持；若不支持，降级为 `version + migrate`，启动后由 `BottomPanelProblemsView` 首次 mount 派发一次 `fromPersistence=true` 事件。

---

## 3. 事件命名空间约定

| 前缀 | 范围 | 现有 / 新增 | 示例 |
|------|------|------------|------|
| `module:*` | 模块生命周期 | 10-app-shell | `module:open`、`module:close` |
| `workbench:tab:*` | Tab 操作 | 10-app-shell | `workbench:tab:drop` |
| `workbench:layout:*` | 布局尺寸 | 10-app-shell | `workbench:layout:resize` |
| `workbench:responsive:*` | 响应式 | 10-app-shell | `workbench:responsive:change` |
| `workbench:panel:*` | 面板开关 | 10-app-shell | `workbench:panel:toggle` |
| `dnd:*` | 拖拽 | 10-app-shell C14 | `dnd:overlay:mount` |
| `app-config:*` | 全局配置 | 10-app-shell C13 | `app-config:change` |
| `module-config:*` | 模块配置 | 10-app-shell C13 | `module-config:contribute` |
| `split:resize:*` | 分屏线拖拽 | 10-app-shell C15 | `split:resize:start` |
| `problems:*` | **问题 Tab 内部** | **15 新增** | `problems:filter:change` |

> **冲突检查**：`problems:*` 命名空间与现有所有命名空间（`module:*` / `workbench:*` / `dnd:*` / `app-config:*` / `module-config:*` / `split:resize:*`）**无冲突**。

---

## 4. 事件总线实现约定

### 4.1 底层机制

- 基于浏览器 `CustomEvent` + `window.dispatchEvent` / `window.addEventListener`
- 与 10-app-shell 的 `src/shared/events.ts` EventBus 兼容
- 事件名称使用 `string` 字面量，TypeScript 通过 `CustomEvent<T>` 泛型提供类型安全

### 4.2 类型安全辅助

```typescript
// src/types/diagnostic-events.ts (15 新增)

import type { IssueLevelFilter } from '@/stores/problemsFilterStore';

export interface ProblemsFilterChangeEvent {
  event: 'problems:filter:change';
  filter: IssueLevelFilter;
  previousFilter: IssueLevelFilter;
  fromPersistence: boolean;
  timestamp: string;
}

/** 15 内部事件总线类型表 */
export interface ProblemsEventMap {
  'problems:filter:change': ProblemsFilterChangeEvent;
}

/** 类型安全的 CustomEvent 监听辅助 */
export function onProblemsEvent<K extends keyof ProblemsEventMap>(
  event: K,
  handler: (e: CustomEvent<ProblemsEventMap[K]>) => void,
): () => void {
  const listener = handler as EventListener;
  window.addEventListener(event, listener);
  return () => window.removeEventListener(event, listener);
}
```

### 4.3 错误隔离

- 单个 handler 抛异常不阻塞其他 handler（由 `EventBus` 保证）
- 事件 dispatch 本身是同步的，但 handler 内的副作用可以是异步的
- 15 内部 handler 抛异常应被 try/catch 包裹（避免污染全局事件总线）

---

## 5. 与 18-diagnostic-issues-api 的事件关系

> 18 端可能提供 SSE 实时推送（`GET /api/diagnostics/issues/stream`，可选 V1 暂不实现）。

### 5.1 18 SSE 事件（推测，待 18 校准）

| 事件名 | 触发 | Payload（推测）|
|--------|------|---------------|
| `issue:created` | 新 issue 写入 | `{ issue: DiagnosticIssue }` |
| `issue:resolved` | issue 状态变更 | `{ id: string, resolved: boolean }` |
| `issue:deleted` | issue 删除 | `{ id: string }` |

### 5.2 15 处理策略

```
V1 暂不订阅 SSE（spec 明确不实现实时推送，proposal OOS-2 + spec OOS-2）
  ↓
依赖 useProblemsData 的 30s 轮询 (refetchInterval: 30_000) + 手动刷新按钮
  ↓
V2 评估：若 18 SSE 落地 + 性能瓶颈出现 → 15 增量添加 SSE 订阅
```

**本 contract 暂不为 SSE 事件预留订阅契约**，V2 增量时再行扩展。

---

## 6. Contract Test 骨架

### 6.1 事件相关测试用例

| # | 事件 | 场景 | 验证内容 |
|---|------|------|----------|
| 1 | `problems:filter:change` | happy | `setFilter('error')` 派发 1 次事件，filter 字段正确 |
| 2 | `problems:filter:change` | 相同值不派发 | `setFilter('error')` 后再 `setFilter('error')` → 不派发 |
| 3 | `problems:filter:change` | 非法值不派发 | `setFilter('hacker')` → 不派发 + console.warn |
| 4 | `problems:filter:change` | 持久化恢复 | localStorage 注入合法值 → 启动后派发 `fromPersistence=true` |
| 5 | `workbench:panel:toggle` (订阅) | StatusBar 联动 | panel='bottomPanel' open=true → 切到 problems Tab |
| 6 | `workbench:panel:toggle` (订阅) | sidebar 联动忽略 | panel='sidebar' → 不响应 |
| 7 | 事件清理 | useEffect cleanup | 组件 unmount 后不响应事件 |

### 6.2 完整骨架

详见 [contract-tests/events.test.ts](./contract-tests/events.test.ts)。

---

## 7. 去重声明

经 doc-map-manager 查询验证（grep 模式）：

| 事件命名空间 | 查询结果 |
|-------------|----------|
| `problems:*` | ✅ 无冲突（全新命名空间） |
| `problems:filter:change` | ✅ 无冲突（其他 change 无此事件名） |
| `ProblemsFilterChangeEvent` / `ProblemsEventMap` | ✅ 无冲突 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初稿：定义 1 个新增事件 `problems:filter:change`（problems 命名空间首次出现）+ 1 个订阅契约（workbench:panel:toggle，10 复用）+ 7 个 contract test 签名。|
