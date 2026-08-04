---
layer: fact
---

# 15 — 问题面板（BottomPanel Problems Tab）

> **版本**: v1.0.0
> **日期**: 2026-07-12
> **状态**: 🟢 **已实现**（03-06-bottom-panel-problems 实施 + Review 4.34/5.0 APPROVE + DOC SYNC #2 完成）
> **消费方**: 03-06-bottom-panel-problems（React UI，问题 Tab 真实实现）
> **提供方**: 00-03-diagnostic-issues-api（Rust/Axum/SQLite + 4 端点 + emit 公共 API）
> **父变更**: 00-02-app-shell ✅ Accept（BottomPanel 容器）· 00-03-diagnostic-issues-api ✅ Accept（4 端点已实现）
> **协调 change**: 11-bottom-panel-shared（UI 规范）· 07-diagnostic-feedback ✅ 归档（FeedbackIncident 数据模型参考）
> **关联**: [spec.md](../archive/done/15-bottom-panel-problems/specs/problems-view/spec.md) · [design.md](../archive/done/15-bottom-panel-problems/design.md) · [acceptance-scorecard](../archive/done/15-bottom-panel-problems/reports/acceptance-scorecard.md) · [modules/00-03-diagnostic.md](00-03-diagnostic.md)（提供方契约）

---

## §0 摘要

- **功能**: BottomPanel 5-Tab 之 Problems Tab（容器 + 列表 + 过滤 + 工具栏 + 3 状态 + StatusBar 联动）
- **职责**: 消费 18 诊断 API（/api/diagnostics/* 4 端点）；显示诊断问题
- **状态**: 🟢 Accept 完成（4.34/5, 192/192 tests + 0 typecheck, commit 7267306, DOC SYNC #2 完成）
- **DoD**: 100% 字面消费 18 端点 + 3 finding P1 不阻断

> **何时读**: 实现 Problems Tab / 写诊断问题展示 / 接入 StatusBar 联动
> **不读**: 写资产管理 / 任务队列 / 标签（这些模块与诊断独立）| [返回 INDEX](../INDEX.md)
---

## 1. 能力矩阵（6 Capabilities + 1 联动）

| # | Capability | 端点/函数 | 状态 |
|:-:|-----------|-----------|:--:|
| **C1** | 问题列表渲染 | `GET /api/diagnostics/issues?level=&source=&resolved=&from=&to=&limit=` | 🟢 已实现 |
| **C2** | 级别过滤（4 选项：all/error/warning/info），偏好持久化 | `useProblemsFilterStore` (Zustand 5 + persist) | 🟢 已实现 |
| **C3** | 批量操作（清除已解决 / 复制选中 / 导出诊断包） | `DELETE /api/diagnostics/issues?resolved=true` + 复制到剪贴板 + `GET /api/diagnostics/export` (ZIP) | 🟢 已实现 |
| **C4** | StatusBar 联动（点击计数 → 展开 + 切到 problems Tab） | `layoutStore.toggleBottomPanel` + `panelStore.setActiveBottomPanelTab('problems')` | 🟢 已实现（F1 P1 偏差见 §7） |
| **C5** | 空数据状态（✅ "未检测到问题"） | `ProblemsEmptyState` 组件 | 🟢 已实现 |
| **C6** | 4 端点客户端封装 | `src/api/diagnostic.ts` (getIssues/deleteIssue/clearResolvedIssues/exportDiagnosticBundle) | 🟢 已实现 |
| **C7** | 多选 + 全选 + 批量导出 | `selectedIds: Set<string>` state + ProblemsTable 全选列 | 🟢 已实现 |

---

## 2. 4 端点契约（消费 18 提供方契约）

> **消费方契约来源**: `docs/archive/done/15-bottom-panel-problems/contracts/api-contracts.md` §1.1.1/1.2.1/1.3.1/1.4.1
> **提供方契约来源**: [modules/00-03-diagnostic.md](00-03-diagnostic.md) §2 + `docs/specs/changes/18-diagnostic-issues-api/contracts/`
> **消费方零回流**: 100% 字面引用 `/api/diagnostics/*`（18 Accept 4.43/5.0 后 15 实施零修改契约）

### 2.1 C1/C6 — GET /api/diagnostics/issues（列出问题）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `GET /api/diagnostics/issues` | `getIssues()` → `diagnosticsApiClient.get('/diagnostics/issues')` |
| Query 参数 | `level` / `source` / `resolved` / `from` / `to` / `limit` | `useProblemsData` 的 `sanitizeFilters` 11 INV-VR-* 校验 |
| 响应 | `ApiResponse<{ issues: DiagnosticIssue[], total, unresolved }>` | `getIssues()` → `res.data.issues` |
| 排序 | `ORDER BY created_at DESC` | `ProblemsTable` L24-30 `useMemo` 倒序 |
| 错误 | 400 / 500 | `handleDiagnosticError` → `DiagnosticApiError` → sonner toast |

### 2.2 C3 — DELETE /api/diagnostics/issues?resolved=true（清除已解决）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `DELETE /api/diagnostics/issues?resolved=true` | `clearResolvedIssues()` (拼 query 串) |
| 响应 | `ApiResponse<{ deleted: number }>` | `wrapped.data ?? { deleted: 0 }` (commit 7267306 修复 DRIFT) |
| 错误 | 400 / 500 | `handleDiagnosticError` |

### 2.3 C3 — GET /api/diagnostics/export（ZIP 导出）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `GET /api/diagnostics/export` | `exportDiagnosticBundle()` (拼 URL + fetch blob) |
| 响应 | `application/zip` blob | 直接 fetch 拿 blob（不走 ApiResponse，ponytail 注释已标注） |
| 触发 | ProblemsToolbar「导出」按钮 | `Blob` → `URL.createObjectURL` → `<a download>` 触发下载 |
| 错误 | 500 (ZIP 失败) | `handleDiagnosticError` → toast |

### 2.4 C3 — DELETE /api/diagnostics/issues/{id}（单条删除 — 工具栏「删除」按钮）

| 维度 | 字面 | 实现 |
|------|------|------|
| Method + Path | `DELETE /api/diagnostics/issues/{id}` | `deleteIssue(id)` |
| 响应 | `ApiResponse<{ deleted: number }>` (idempotent, 不存在返回 0) | `res.data` 解包 |
| 错误 | 500 | `handleDiagnosticError` |

---

## 3. 数据模型（TypeScript 镜像）

> **权威来源**: `docs/archive/done/15-bottom-panel-problems/contracts/domain-models.md` §2-3
> **TS 镜像位置**: `src/types/diagnostic.ts` + `src/types/diagnostic-events.ts`

```typescript
// DiagnosticIssue 9 字段
interface DiagnosticIssue {
  id: string;                    // UUID v4
  level: 'error' | 'warning' | 'info';
  source: 'api' | 'react' | 'scanner' | 'plugin' | 'manual' | 'unhandledrejection';
  description: string;           // 200 字符截断（ProblemRow L?）
  timestamp: string;             // ISO 8601
  resolved: boolean;
  code?: number;                 // 业务错误码
  context?: Record<string, unknown>;
  stack?: string;                // 可选 stack trace
}

// 4 响应类型
type GetIssuesResponse = { issues: DiagnosticIssue[]; total: number; unresolved: number };
type DeleteIssueResponse = { deleted: number };
type DeleteResolvedResponse = { deleted: number };
type ApiResponse<T> = { success: true; data: T; request_id: string };

// DiagnosticApiError 自定义错误类
class DiagnosticApiError extends Error {
  code: string;       // 业务错误码字符串
  status: number;     // HTTP 状态码
  message: string;
}

// ProblemsFilterChangeEvent CustomEvent
type ProblemsFilterChangeEvent = CustomEvent<{ filter: IssueLevel | 'all' }>;
```

### 3.1 校验工具（src/utils/diagnostic-validation.ts）

| 函数 | 职责 | 不变量 |
|------|------|--------|
| `isValidIssueLevel` | level 白名单校验 | INV-VR-LEVEL-01 |
| `isValidIssueSource` | source 白名单校验 | INV-VR-SOURCE-01 |
| `parseBooleanStrict` | 严格 true/false 解析 | — |
| `isValidISODate` | ISO 8601 格式校验 | INV-VR-ISO-01 |
| `clampLimit` | limit clamp 到 [1, 1000]，非法值 fallback 100 | INV-VR-LIMIT-01 |
| `VALIDATION_LIMITS` | `{ LIMIT_MIN: 1, LIMIT_MAX: 1000 }` 常量 | — |

---

## 4. 组件架构（9 组件 + 3 状态组件 + 2 集成点）

```
BottomPanelContent (00-02-app-shell 既有)
  └─ <BottomPanelProblemsView /> (activeTab === 'problems' 时渲染)
       ├─ <ProblemsToolbar /> (复制/导出/清除/已选 N 项)
       │   └─ onClick → api/diagnostic.ts → toast
       ├─ <ProblemsFilter /> (4 选项 radio group: all/error/warning/info)
       │   └─ onChange → useProblemsFilterStore.setFilter (持久化)
       ├─ <ProblemsTable data={filteredIssues} selectedIds={...} />
       │   ├─ 表头 (select-all checkbox)
       │   └─ <ProblemRow issue={...} selected={...} onToggle={...} />
       │       ├─ 复选框 (selectedIds 联动)
       │       ├─ 级别 emoji (🔴/⚠️/ℹ️/✅)
       │       ├─ 描述 (200 字符截断 + Tooltip)
       │       ├─ 来源 (source 字符串)
       │       └─ 时间 (timestamp 相对时间)
       └─ 状态组件 (按 useProblemsData 状态分支):
           ├─ <ProblemsSkeleton /> (5 行 shimmer, loading)
           ├─ <ProblemsEmptyState /> ("✅ 未检测到问题", empty)
           └─ <ProblemsErrorState /> ("⚠️ 加载失败" + 重试按钮, error)
```

### 4.1 容器职责（BottomPanelProblemsView）

| 职责 | 实现 |
|------|------|
| 4 状态分支 | loading → Skeleton / error → ErrorState / empty → EmptyState / data → Table |
| selectedIds 状态 | `useState<Set<string>>(new Set())` + 复选框联动 |
| 全选 | 表头 checkbox → issues.every(i => selectedIds.has(i.id)) |
| 数据获取 | `useProblemsData()` hook（React Query 30s refetchInterval） |
| 过滤联动 | `useProblemsFilterStore` 持久化 + `useProblemsData` sanitize |
| 工具栏联动 | `selectedIds.size` → 「已选 N 项」 + 清除/复制/导出按钮启用条件 |

### 4.2 集成点

| 文件 | 修改 |
|------|------|
| `src/components/layout/BottomPanelContent.tsx` | 1 行替换 — `<ProblemsPlaceholder />` → `<BottomPanelProblemsView />` |
| `src/components/layout/StatusBar.tsx` | 增量 — 「🔴 N 个问题」按钮 + `handleOpenProblems` 联动 |

---

## 5. 状态管理（Zustand 5 + React Query）

### 5.1 problemsFilterStore（Zustand 5 + persist）

| 字段 | 类型 | 持久化 | 不变量 |
|------|------|:------:|--------|
| `filter` | `IssueLevel \| 'all'` | ✅ | INV-15-PFS-01 (key=`amh-problems-filter`) |
| `setFilter` | `(level) => void` | — | INV-15-PFS-02~05 (enum 校验 + 非法值降级) |
| `reset` | `() => void` | — | — |

**持久化策略**:
- key: `amh-problems-filter` (localStorage)
- `version: 1` + `migrate` (向旧版本兼容)
- 非法值降级：未匹配 enum → 回退到 `all`

### 5.2 useProblemsData（React Query）

| 配置 | 值 | 来源 |
|------|------|------|
| `queryKey` | `['diagnostic', 'issues', sanitizedFilters]` | 12-logs 模式 |
| `queryFn` | `getIssues()` | 18 端点 |
| `refetchInterval` | `30000` (30s) | 12-logs useLogStream 模式 |
| `staleTime` | `30000` (与 refetch 同步) | — |
| `enabled` | `panelStore.activeBottomPanelTab === 'problems'` | 性能优化（仅在 Tab 可见时拉取）|

**sanitizeFilters（11 INV-VR-*）**:
- level/source/resolved → enum 校验 + 非法值降级
- from/to → ISO 8601 校验
- limit → clamp 到 [1, 1000]

### 5.3 状态机

```
loading  → useProblemsData.isLoading === true
data     → useProblemsData.isSuccess === true && issues.length > 0
empty    → useProblemsData.isSuccess === true && issues.length === 0
error    → useProblemsData.isError === true
```

---

## 6. 错误处理（5 错误码 + 4 fallback）

> **契约来源**: `docs/archive/done/15-bottom-panel-problems/contracts/api-contracts.md` §3.3

| 错误码 | 触发场景 | UI 行为 |
|--------|---------|---------|
| `DIAG_DB_ERROR` | 18 端点 DB 故障 | ProblemsErrorState + 重试按钮 |
| `DIAG_INVALID_PARAM` | 400（参数非法）| ProblemsErrorState + 重试按钮 |
| `DIAG_NOT_FOUND` | DELETE id 不存在（idempotent）| 静默 no-op（不报错）|
| `DIAG_EXPORT_FAILED` | ZIP 生成失败 | ProblemsToolbar sonner toast「导出失败：{err.message}」 |
| `DIAG_UNKNOWN` | 兜底 | ProblemsErrorState + 重试按钮 |

**handleDiagnosticError 归一化**（`src/api/diagnostic.ts` L27-41）:
- `DiagnosticApiError` → 透传
- `ApiRequestError` → 提取 `code` + `status` + `message` → 包装为 `DiagnosticApiError`
- 其他 → `DiagnosticApiError('DIAG_UNKNOWN', 0, String(e))`

---

## 9. 复用关系

| 复用项 | 来源 | 复用方式 |
|--------|------|----------|
| BottomPanel 容器 + 拖拽 + 折叠 | 00-02-app-shell | 不修改，按图 5 渲染 |
| `panelStore.setActiveBottomPanelTab('problems')` | 00-02-app-shell `panelStore` | TypeScript 强类型直接调用 |
| `layoutStore.toggleBottomPanel()` / `setBottomPanelHeight` | 00-02-app-shell `layoutStore` | StatusBar 联动 |
| `diagnosticsApiClient` (baseUrl = `/api`) | 00-03-diagnostic-issues-api | 4 端点统一封装 |
| React Query 30s refetchInterval 模式 | 12-bottom-panel-logs `useLogStream` | `useProblemsData` |
| Zustand 5 persist 模式 | 11 命中（10 多个 store 已用）| `problemsFilterStore` |
| MSW handler 模式 | 02-asset-management 集成 | `__tests__/msw/handlers/diagnostic.ts` |
| sonner toast | 07-diagnostic-feedback 集成 | 复制/导出反馈 |
| Problems 视觉规范（emoji + 列结构）| 00-02-app-shell 原型图 5 | ASCII 线框一致 |

---
