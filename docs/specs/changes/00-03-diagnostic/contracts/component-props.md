---
layer: fact
---

# Component Props — 00-03-diagnostic 组件 Props 契约

> **模块**: 00-03-diagnostic（诊断与健康监控）
> **权威源**: `src/components/diagnostic/` 11 个组件实现
> **项目级契约引用**: `docs/specs/contracts/component-props.md`
> **变更类型**: ADDITIVE（Review 已实现组件）

---

## 核心原则

所有 diagnostic 组件遵循 **纯 Props 组件** 模式：数据通过 Props 注入，不直接读 Store。父组件从 `useDiagnosticStore` / `useDiagnosticIssues` / `useSourceHealth` 取出数据后注入。

---

## §1 DiagnosticView — 诊断视图响应式容器

```typescript
// src/components/diagnostic/DiagnosticView.tsx
interface DiagnosticViewProps {
  sidebar?: ReactNode;          // 左侧健康列表
  center?: ReactNode;           // 中心内容区（HealthGrid + RealTimeMetrics + 工具）
  rightPanel?: ReactNode;       // RightPanel 内容（问题详情）
  bottomPanel?: ReactNode;      // BottomPanel 内容（日志/问题/事件 Tab）
  rightPanelVisible?: boolean;  // RightPanel 可见性
  onRightPanelClose?: () => void;
  className?: string;
}

type DiagBreakpoint = 'dw' | 'dn' | 'tb' | 'mb';
// dw = Desktop Wide (≥1280), dn = Desktop Narrow (1024–1279), tb = Tablet (768–1023), mb = Mobile (<768)
```

**4 断点布局自适应**: 断点切换不丢失选中状态（Zustand persist 保护）。

---

## §2 DiagnosticHealthGrid — 响应式 HealthGrid 容器

```typescript
// src/components/diagnostic/DiagnosticHealthGrid.tsx
interface DiagnosticHealthGridProps {
  children: ReactNode;
  desktopCols?: number;   // 默认 3
  narrowCols?: number;    // 默认 3
  tabletCols?: number;    // 默认 2
  mobileCols?: number;    // 默认 2
  className?: string;
}
```

**断点映射**:
| 断点 | 列数 |
|------|------|
| Desktop Wide (≥1280) | `desktopCols` (3) |
| Desktop Narrow (1024–1279) | `narrowCols` (3) |
| Tablet (768–1023) | `tabletCols` (2) |
| Mobile (<768) | `mobileCols` (2) |

---

## §3 HealthGrid — 3×2 健康状态网格

```typescript
// src/components/diagnostic/HealthGrid.tsx
interface HealthGridSource {
  source: string;               // 10 source 之一 (axum/scanner/db/asset/plugin/aigc/http/diagnostic/sse/workbench)
  label: string;                // 显示名称
  status: HealthCardStatus;     // 'green' | 'amber' | 'red' | 'gray'
  description?: string;         // 补充说明
  detail?: string;              // 详细信息
}

interface HealthGridProps {
  sources: HealthGridSource[];
  isLoading?: boolean;          // true → 显示 6 张 skeleton 卡片
  isError?: boolean;
  onCardClick?: (source: string) => void;
}
```

**Loading 态**: 6 张骨架卡片（3×2 grid 布局），每张含 `animate-pulse` 占位。

**默认 labels**:

| source | label |
|--------|-------|
| axum | Axum |
| scanner | Scanner |
| db | DB |
| asset | Asset |
| plugin | Plugin |
| aigc | AIGC |
| http | HTTP |
| diagnostic | Diagnostic |
| sse | SSE |
| workbench | Workbench |

---

## §4 HealthCard — 健康状态卡片

```typescript
// src/components/diagnostic/HealthCard.tsx
type HealthCardStatus = 'green' | 'amber' | 'red' | 'gray';

interface HealthCardProps {
  source: string;
  label: string;
  status: HealthCardStatus;
  description?: string;
  detail?: string;
  onClick?: () => void;
}
```

**4 色变体**:

| Status | dot 颜色 | 文字 | 边框 |
|--------|---------|------|------|
| `green` | `#22C55E` | 正常 | — |
| `amber` | `#F59E0B` | 警告 | — |
| `red` | `#EF4444` | 异常 | `rgba(239,68,68,0.3)` |
| `gray` | `muted-foreground` | 未知 | — |

---

## §5 HealthList — Sidebar 健康列表

```typescript
// src/components/diagnostic/HealthList.tsx
type HealthItemStatus = 'green' | 'gray' | 'red';

interface HealthItemProps {
  source: string;
  name: string;
  status: HealthItemStatus;
  description?: string;
  isActive?: boolean;
  onClick?: () => void;
}
```

**HealthItem 结构**: dot (w-2 h-2, rounded-full) + 名称 (text-xs) + 描述 (text-[11px] ml-4)

**双 Tab**: "系统健康" / "数据源" 切换（内部 `useState` 管理）。

---

## §6 RealTimeMetrics — 4×1 实时指标

```typescript
// src/components/diagnostic/RealTimeMetrics.tsx
interface RealTimeMetric {
  label: string;
  value: string;
  percentage: number;   // 0-100
  color: MetricColor;   // 'primary' | 'info' | 'warning'
  unit?: string;
}

interface RealTimeMetricsProps {
  metrics: RealTimeMetric[];
  isLoading?: boolean;
}
```

**默认 4 列**:

| label | 单位 | color |
|-------|------|-------|
| CPU | % | primary |
| 内存 | % | info |
| GPU | % | warning |
| 网络 | KB/s | primary |

**Loading 态**: 所有值显示 `--`，进度条显示 `h-1.5 bg-muted`。

---

## §7 MetricCard — 实时指标卡片

```typescript
// src/components/diagnostic/MetricCard.tsx
type MetricColor = 'primary' | 'info' | 'warning';

interface MetricCardProps {
  label: string;
  value: string;
  percentage: number;   // 0-100，自动 clamp
  color: MetricColor;
  unit?: string;
  isLoading?: boolean;
}
```

**Loading 态**: 文字 `--` + 灰色空进度条。**Progress bar**: `h-1.5 rounded-full`，宽度按 `clampedPercentage` 渲染。

---

## §8 DiagnosticRightPanel — 诊断详情面板

```typescript
// src/components/diagnostic/DiagnosticRightPanel.tsx
interface DiagnosticRightPanelProps {
  issue: DiagnosticIssue | null;
  connectivity: SourceHealthMap | null;
  isLoading?: boolean;
  onClose?: () => void;
  onRetry?: (source: string) => void;
  onDismiss?: (id: string) => void;
  onEditConfig?: () => void;
}
```

**布局**: `w-96 shrink-0 flex flex-col bg-card border-l border-border`
**子区域**: Header + 属性表（id/level/source/timestamp/resolved/code/stack） + ErrorLog + 操作按钮
**Loading 态**: Header skeleton + 4 行属性 skeleton

---

## §9 DiagnosticBottomTab — BottomPanel 诊断 Tab

```typescript
// src/components/diagnostic/DiagnosticBottomTab.tsx
interface DiagnosticBottomTabProps {
  activeTab: string;
  tabs: Array<{ id: string; label: string; badge?: number }>;
  issues?: DiagnosticIssue[];
  onTabChange: (tabId: string) => void;
}
```

**3 子 Tab**: "实时日志" / "问题(N)" / "事件"

**badge 计算**: `issues` tab 的 badge = `unresolvedCount`，其他 tab 用传入的 `badge`。

---

## §10 DiagnosticTools — 诊断工具按钮组

```typescript
// src/components/diagnostic/DiagnosticTools.tsx
interface DiagnosticToolsProps {
  onRunCheck?: () => void;     // 运行连接检测
  onExport?: () => void;       // 导出诊断报告
  onClearCache?: () => void;   // 清理缓存
  onRestart?: () => void;      // 重启后端（danger 样式）
  isLoading?: boolean;
}
```

**4 按钮**:

| key | 图标 | 标签 | 样式 |
|-----|------|------|------|
| `run-check` | Activity | 运行连接检测 | default |
| `export` | Download | 导出诊断报告 | default |
| `clear-cache` | Trash2 | 清理缓存 | default |
| `restart` | RotateCw | 重启后端 | **danger** (红框) |

**Loading 态**: 全部按钮 `disabled` + `opacity-50`。

---

## §11 ErrorBoundary — 错误边界

```typescript
// src/components/diagnostic/ErrorBoundary.tsx
interface ErrorBoundaryProps {
  children: ReactNode;
  level?: 'route' | 'global';   // 路由级 / 全局兜底
  moduleName?: string;           // 崩溃模块名
  onReset?: () => void;           // 路由级: reset key 重新挂载
  onClose?: () => void;           // 全局: window.location.reload()
}
```

**两层架构**:

| 属性 | 路由级 | 全局兜底 |
|------|--------|----------|
| 包裹范围 | 当前 `<Route>` 组件 | 整个 `<App>` |
| 按钮文字 | "重试" | "重新加载" |
| 按钮行为 | `onReset()` → reset key | `onClose()` → `window.location.reload()` |
| Sidebar/TitleBar | 正常显示 | 无 |
| 图标 | `w-12 h-12` | `w-16 h-16` |
| 布局 | `<main>` 区域内居中 | `min-h-screen` 全屏居中 |

**复制诊断**: 4 状态机（idle → loading → success/failed），见 `docs/modules/00-03-diagnostic.md §10`。

---

## §12 组件树

```
DiagnosticView
├── HealthList (sidebar)          ← useSourceHealth → sourceStates
│   └── HealthItem[]              ← HealthItemProps × N
├── center
│   ├── DiagnosticHealthGrid      ← 响应式 grid 容器
│   │   └── HealthGrid            ← 3×2 卡片
│   │       └── HealthCard[]      ← HealthCardProps × N
│   ├── RealTimeMetrics           ← 4×1 指标
│   │   └── MetricCard[]          ← MetricCardProps × 4
│   └── DiagnosticTools           ← 4 工具按钮
├── DiagnosticRightPanel (right)  ← useDiagnosticIssues → selectedIssue
└── DiagnosticBottomTab (bottom)  ← tabs + issues
```

---

## §13 不变式（Invariants）

| ID | 描述 |
|----|------|
| **INV-UI-01** | 纯 Props 组件 — 所有数据通过 Props 注入，不直接读 Store |
| **INV-UI-02** | 断点切换不丢失选中状态（Zustand persist） |
| **INV-UI-03** | ErrorBoundary 路由级只包裹当前 Route，Sidebar/TitleBar 不受影响 |
