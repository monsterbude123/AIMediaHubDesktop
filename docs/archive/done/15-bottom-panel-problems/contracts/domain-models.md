# Domain Models: 15-bottom-panel-problems

> **Change**: 15-bottom-panel-problems | **阶段**: contract  
> **日期**: 2026-07-09  
> **模式**: 消费方（纯前端，零后端 / 零数据库变更）  
> **技术栈**: React 19 + TypeScript 5 + Zustand 4 (persist) + @tanstack/react-query 5  
> **关联**: [api-contracts.md](api-contracts.md) · [events.md](events.md) · [validation-rules.md](validation-rules.md) · [spec.md](../specs/problems-view/spec.md) · [proposal.md](../proposal.md) · [10-app-shell/contracts/domain-models.md](../../10-app-shell/contracts/domain-models.md) · **[18-diagnostic-issues-api/contracts/]（外部依赖，待 18 落地）**

---

## 0. 角色与边界声明

```
本 change = 15-bottom-panel-problems = 前端消费方
  ↓ 通过 HTTP 调用
18-diagnostic-issues-api = 后端提供方（独立并行 change）

15 不持有 DiagnosticIssue 的"真实定义权"，
  仅在前端做消费层的 TypeScript 类型断言 + UI 状态管理。
```

| 域模型 | 定义方 | 15 复用方式 |
|--------|--------|-------------|
| `DiagnosticIssue` / `IssueLevel` / `IssueSource` / API 响应 | **[18-diagnostic-issues-api]** | TS 类型从 18 contract **单向复制**（消费方快照）|
| `BottomPanelTab` / `PanelState` | [10-app-shell/contracts/domain-models.md §5](../../10-app-shell/contracts/domain-models.md) | `import` 直接复用，**不重新定义** |
| `ProblemsFilterState` / `useProblemsFilterStore` | **本 change 新增** | 本文件定义，下游 implementer 落地 |

> 🛑 **CRITICAL 路径**：本文件中"DiagnosticIssue"等后端域模型，**必须**在 18 contract Accept 后回填对齐。本 contract 当前以 proposal.md §7.1 + 18-diagnostic-issues-api/.state-card.md §"数据库"为参考写占位 TS 类型；18 contract Accept 后 15 implementer 须双向校准。

---

## 1. 域模型总览

```
15-bottom-panel-problems 前端域模型

  ┌────────────────────────────────────────────────────────┐
  │                  useProblemsFilterStore                 │
  │  ──────────────────────────────────────────────────────│
  │  filter: 'all' | 'error' | 'warning' | 'info'          │
  │  setFilter(value) → void   [带 enum 校验, INV-PFS-01] │
  │  reset()         → void                                │
  │  persist key: 'amh-problems-filter' (localStorage)     │
  └───────────────────────┬────────────────────────────────┘
                          │ 订阅
                          ▼
  ┌────────────────────────────────────────────────────────┐
  │              useProblemsData (React Query)              │
  │  ──────────────────────────────────────────────────────│
  │  queryKey:  ['diagnostic', 'issues']                   │
  │  queryFn:   GET /api/diagnostics/issues → 18 提供       │
  │  refetchInterval: 30_000 (I3)                          │
  └───────────────────────┬────────────────────────────────┘
                          │ HTTP
                          ▼
  ┌────────────────────────────────────────────────────────┐
  │  [18-diagnostic-issues-api] 后端 DiagnosticIssue 数据  │
  │  ──────────────────────────────────────────────────────│
  │  DiagnosticIssue, IssueLevel, IssueSource, GetIssues... │
  └────────────────────────────────────────────────────────┘

  ┌────────────────────────────────────────────────────────┐
  │  [10-app-shell/contracts/domain-models.md §5] 复用     │
  │  ──────────────────────────────────────────────────────│
  │  BottomPanelTab = 'logs'|'terminal'|'output'|'problems'│
  │         |'queue'  ← 15 使用 'problems'                 │
  │  PanelState.activeBottomPanelTab                       │
  │  setActiveBottomPanelTab(tab)                          │
  └────────────────────────────────────────────────────────┘
```

---

## 2. DiagnosticIssue — 诊断问题（消费方快照，**待 18 contract 校准**）

### 2.1 用途

表示一个由应用运行时捕获的诊断问题（error / warning / info）。本 change **不定义** DiagnosticIssue，**消费** [18-diagnostic-issues-api] 提供的版本。

### 2.2 类型定义（前端 TypeScript 消费方镜像）

> ⚠️ 下列类型为 proposal.md §7.1 + 18-diagnostic-issues-api/.state-card.md §"数据库" 综合的占位定义，**18 contract Accept 后必须回填**。

```typescript
// src/types/diagnostic.ts (15 消费方镜像，权威源 = 18)
//
// ⛔ 不修改下列字段定义，除非 18-diagnostic-issues-api contract 同步更新
//    （修改前必须回流 18 走变更流程）

/** 问题严重级别（18 提供，15 消费） */
export type IssueLevel = 'error' | 'warning' | 'info';

/** 问题来源（业务模块名，18 提供，15 消费） */
export type IssueSource =
  | 'api'
  | 'react'
  | 'scanner'
  | 'plugin'
  | 'manual'
  | 'unhandledrejection';

/** 诊断问题（18 提供，15 消费） */
export interface DiagnosticIssue {
  /** 后端唯一 ID（UUID 或递增数字） */
  id: string;
  /** 问题等级 */
  level: IssueLevel;
  /** 来源标识 */
  source: IssueSource;
  /** 用户可读描述（≤ 200 字符） */
  description: string;
  /** ISO 8601 时间戳 */
  timestamp: string;
  /** 已解决标记（true = 不计入 StatusBar 计数） */
  resolved: boolean;
  /** 错误码（可选） */
  code?: number;
  /** 原始堆栈（可选，hover 显示） */
  stack?: string;
}
```

### 2.3 字段约束

| 字段 | 类型 | 必填 | 约束 | 来源 |
|------|------|:----:|------|------|
| `id` | `string` | ✅ | 全局唯一，UUID / 数字 ID | 18 |
| `level` | `IssueLevel` | ✅ | 枚举 `error` \| `warning` \| `info` | 18 |
| `source` | `IssueSource` | ✅ | 6 个业务模块名之一 | 18 |
| `description` | `string` | ✅ | 1 ≤ length ≤ 200 | 18 |
| `timestamp` | `string` | ✅ | ISO 8601（`YYYY-MM-DDTHH:mm:ss.sssZ`）| 18 |
| `resolved` | `boolean` | ✅ | 默认 `false` | 18 |
| `code` | `number` | ❌ | 业务错误码（≥ 1000）| 18 |
| `stack` | `string` | ❌ | ≤ 10KB，**SEC-1 脱敏后**入库 | 18 |

### 2.4 18 contract 校准检查清单

> 18 contract 落地后，15 必须执行以下校准（不校准 → 不进 Plan 阶段）：

- [ ] `IssueLevel` 枚举值是否仍是 `error` / `warning` / `info`（不变更大小写）
- [ ] `IssueSource` 枚举值是否仍是 6 个，是否新增 `vite` / `tauri` / `network` 等
- [ ] `description` 字符上限是否仍是 200
- [ ] `resolved` 字段是否在 GET 响应中（若不在 → 15 需另调单独 endpoint 或前端默认 `false`）
- [ ] `timestamp` 格式是否 ISO 8601（否则需要 Zod 解析 + 字段映射）
- [ ] 是否有 `count` / `total` 字段可一并取回（影响 `unresolved` 状态栏计数）

---

## 3. API Response Shapes（前端镜像，**待 18 校准**）

> 同 §2 声明：本节类型为消费方镜像，**权威源 = 18**。

```typescript
// src/types/diagnostic.ts (扩展)

/** GET /api/diagnostics/issues 响应 */
export interface GetIssuesResponse {
  issues: DiagnosticIssue[];
  /** 过滤前总数 */
  total: number;
  /** 未解决数（StatusBar 计数来源，I3） */
  unresolved: number;
}

/** DELETE /api/diagnostics/issues/{id} 响应 */
export interface DeleteIssueResponse {
  deleted: 1;
}

/** DELETE /api/diagnostics/issues?resolved=true 响应 */
export interface DeleteResolvedResponse {
  /** 实际清除数 */
  deleted: number;
}

/** GET /api/diagnostics/export 响应（application/zip blob） */
export interface ExportIssuesResponse {
  /** 二进制 ZIP blob，Content-Disposition: attachment; filename="amh-diagnostic-{ts}.zip" */
  blob: Blob;
  /** 从响应头解析出的文件名 */
  filename: string;
}
```

> 注：实际 `apiClient` 不会解析 ZIP 内结构，ZIP 内容由后端 18 决定（meta.json + incidents.json？），本 change 不依赖内部 schema。

---

## 4. BottomPanelTab 复用契约

### 4.1 来源

定义于 [10-app-shell/contracts/domain-models.md §5.2](../../10-app-shell/contracts/domain-models.md)：

```typescript
// 来自 10-app-shell/src/shared/types/workbench.ts
export type BottomPanelTab =
  | 'logs' | 'terminal' | 'output' | 'problems' | 'queue';
```

### 4.2 15 消费方式

```typescript
// src/components/bottom-panel/BottomPanelProblemsView.tsx
import { usePanelStore } from '@/shared/stores/panelStore';

// 15 触发切到 problems Tab（StatusBar 联动）
usePanelStore.getState().setActiveBottomPanelTab('problems');

// 15 读取当前 active Tab（条件渲染）
const activeTab = usePanelStore((s) => s.activeBottomPanelTab);
const isActive = activeTab === 'problems';
```

### 4.3 不变式

```
INV-BPT-01: BottomPanelTab 联合类型由 10-app-shell 拥有，15 不修改
            （修改 → 走 10 的 contract 变更流程，不在本 change 范围）
INV-BPT-02: 15 仅使用 'problems' 字面量；其余 4 个 Tab 不在 15 范围
```

---

## 5. ProblemsFilterState — 级别过滤状态（本 change 新增）

### 5.1 用途

存储用户选择的级别过滤器（all / error / warning / info），**持久化到 localStorage**。本次新增，是 15 唯一新增的领域模型。

### 5.2 类型定义

```typescript
// src/stores/problemsFilterStore.ts

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** 级别过滤器（4 个值，spec §7.3） */
export type IssueLevelFilter = 'all' | IssueLevel;

export const VALID_FILTERS: ReadonlyArray<IssueLevelFilter> =
  ['all', 'error', 'warning', 'info'] as const;

export interface ProblemsFilterState {
  /** 当前级别过滤器，默认 'all' */
  filter: IssueLevelFilter;
  /**
   * 设置过滤器（带 enum 校验）
   * - 合法值 → 更新 state + 触发 persist
   * - 非法值 → console.warn + 不更新 state（INV-PFS-01）
   */
  setFilter: (value: IssueLevelFilter) => void;
  /** 重置为 'all'（清除偏好） */
  reset: () => void;
}
```

### 5.3 Store 实现契约

```typescript
// src/stores/problemsFilterStore.ts
export const useProblemsFilterStore = create<ProblemsFilterState>()(
  persist(
    (set) => ({
      filter: 'all',
      setFilter: (value) => {
        if (!VALID_FILTERS.includes(value)) {
          console.warn(
            '[problemsFilterStore] invalid filter value:',
            value,
            '— expected one of',
            VALID_FILTERS,
          );
          return;
        }
        set({ filter: value });
      },
      reset: () => set({ filter: 'all' }),
    }),
    {
      name: 'amh-problems-filter',  // localStorage key
      partialize: (state) => ({ filter: state.filter }),  // 仅持久化 filter
      version: 1,
      // 迁移策略：localStorage 中值非法 → 降级 'all'
      migrate: (persisted: unknown, _version: number) => {
        if (
          persisted &&
          typeof persisted === 'object' &&
          'filter' in persisted &&
          VALID_FILTERS.includes(
            (persisted as { filter: unknown }).filter as IssueLevelFilter,
          )
        ) {
          return persisted as ProblemsFilterState;
        }
        return { filter: 'all' as IssueLevelFilter };
      },
    },
  ),
);
```

### 5.4 字段约束

| 字段 | 类型 | 默认值 | 范围 | 说明 |
|------|------|--------|------|------|
| `filter` | `IssueLevelFilter` | `'all'` | `'all' \| 'error' \| 'warning' \| 'info'` | 持久化字段 |
| `setFilter` | `(v: IssueLevelFilter) => void` | — | 接受 `IssueLevelFilter` | 校验非 enum 值 |
| `reset` | `() => void` | — | — | 重置为 `'all'` |

### 5.5 持久化契约

| 项 | 值 |
|----|----|
| 存储介质 | `localStorage`（Tauri WebView 默认） |
| Key | `amh-problems-filter`（Zustand persist 默认格式） |
| 概念性 key（proposal） | `amh.problems.filter`（仅作语义参考，实际 key 由 persist 机制决定） |
| 持久化字段 | `filter`（其他字段不入 store） |
| 序列化格式 | JSON（Zustand persist 默认） |
| 跨标签页同步 | ✅ 通过 `storage` 事件（多 Tab 一致） |

### 5.6 Invariants

| ID | 不变式 | 验证位置 |
|----|--------|---------|
| **INV-PFS-01** | `setFilter` 接受非 enum 值 → `state.filter` 保持不变 + `console.warn` 被调用 | `problemsFilterStore.test.ts` |
| **INV-PFS-02** | `state.filter` 始终 ∈ `['all', 'error', 'warning', 'info']`（外部无法绕过 setFilter 写入非法值）| 单元测试 |
| **INV-PFS-03** | 首次访问（localStorage 无 key）→ `filter === 'all'` | 单元测试 |
| **INV-PFS-04** | localStorage 注入非法值（如 `{"filter":"hacker"}`）→ migrate 降级为 `'all'` | 单元测试 |
| **INV-PFS-05** | 持久化后 F5 刷新 → `filter` 从 localStorage 恢复（无闪烁）| E2E 持久化测试 |

---

## 6. ProblemsFilterStore Selector（订阅优化契约）

### 6.1 用途

为避免组件订阅整个 store 触发不必要的 re-render，提供精确 selector。

### 6.2 类型

```typescript
// src/stores/problemsFilterStore.ts (扩展)

import { useShallow } from 'zustand/react/shallow';

export const selectFilter = (state: ProblemsFilterState) => state.filter;
export const selectSetFilter = (state: ProblemsFilterState) => state.setFilter;
export const selectReset = (state: ProblemsFilterState) => state.reset;

/** 组合 selector（filter + setFilter 一起订阅） */
export const useFilterWithSetter = () =>
  useProblemsFilterStore(
    useShallow((s) => ({ filter: s.filter, setFilter: s.setFilter })),
  );
```

### 6.3 使用约定

```typescript
// 组件只读 filter
const filter = useProblemsFilterStore(selectFilter);

// 组件同时需要 filter + setFilter
const { filter, setFilter } = useFilterWithSetter();
```

---

## 7. 去重声明

经 doc-map-manager 查询验证（**仅 grep 模式，未读 SQLite `docs/.docmap/docmap.db`**），以下域模型名称在项目文档中无冲突：

| 模型 | 查询结果 |
|------|----------|
| `DiagnosticIssue` / `IssueLevel` / `IssueSource` | ✅ 与 07 归档的 `FeedbackIncident` 不同名（**注**: 18 落地后须复核 18 是否用同义名） |
| `BottomPanelTab` | ✅ 复用 10-app-shell，**未重定义** |
| `ProblemsFilterState` / `useProblemsFilterStore` | ✅ 无冲突（"problemsFilter" 命名空间独立） |
| `GetIssuesResponse` / `DeleteIssueResponse` / `DeleteResolvedResponse` | ✅ 无冲突（待 18 校准） |

---

## 8. 与 18-diagnostic-issues-api 的依赖声明

> 🛑 **本节是本 contract 的关键就位检查项**，contract 阶段不通过 = 整条流水线冻结。

### 8.1 依赖项

| 依赖 | 状态 | 风险 |
|------|------|------|
| 18 `DiagnosticIssue` 字段定义 | ⏳ 18 处于 intake 阶段（state-card §"状态"） | 🔴 HIGH |
| 18 `GetIssuesResponse` 形状 | ⏳ 同上 | 🔴 HIGH |
| 18 后端 4 端点实现 | ⏳ 同上 | 🔴 HIGH |
| 10 `BottomPanelTab = 'problems'` | ✅ Accept | 🟢 LOW |
| 10 `setActiveBottomPanelTab` / `toggleBottomPanel` | ✅ Accept | 🟢 LOW |
| `@tanstack/react-query` 集成 | ✅ 02-asset-management 已集成 | 🟢 LOW |
| `sonner` toast | ✅ 已集成 | 🟢 LOW |
| `localStorage` (Tauri WebView) | ✅ 默认 | 🟢 LOW |

### 8.2 同步等待

- 18 contract Accept → 15 contract-writer 校准 §2/§3 字段
- 18 contract Accept → 15 implementer 开始编码（按校准后类型）
- 18 contract 未 Accept → 15 整条流水线冻结（Plan / Code / Review 不启动）

### 8.3 校准工作流（18 Accept 后执行）

```
1. 18 contract-writer 完成 contracts/api-contracts.md
2. 15 contract-writer 收到通知 → 对比本文件 §2/§3 类型
3. 差异：
   - 无差异 → 标记校准完成
   - 字段重命名/类型变化 → 双向更新本文件 + 在 spec.md §7.1 加 changelog
   - 枚举值变化（如 source 新增）→ 更新本文件 + spec.md §3 BDD
4. 校准后通知 implementer 开始
```

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初稿：定义 §5 ProblemsFilterState（15 新增）+ §2/§3 DiagnosticIssue 占位类型（待 18 校准）+ §4 复用 10 的 BottomPanelTab |
