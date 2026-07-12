# API Contracts: 15-bottom-panel-problems

> **Change**: 15-bottom-panel-problems | **阶段**: contract  
> **日期**: 2026-07-09  
> **模式**: **消费方**（Consuming Client）— 本 change 不实现任何后端 HTTP 端点  
> **权威源**: [18-diagnostic-issues-api/contracts/api-contracts.md](../../18-diagnostic-issues-api/contracts/api-contracts.md)（**待 18 落地**）  
> **关联**: [domain-models.md](domain-models.md) · [events.md](events.md) · [validation-rules.md](validation-rules.md) · [spec.md §7](../specs/problems-view/spec.md) · [proposal.md §C6](../proposal.md)
>
> **2026-07-11 M1 迁移注记**: 19-source-health-monitor 实施时 18-diagnostic-issues-api 4 端点 URL 从单数 `/api/diagnostic/*` 改为复数 `/api/diagnostics/*`（详见 [19 设计 §3 D5](../../19-source-health-monitor/design.md)）。本文件已**全部同步为复数 URL**（§0 关键声明、§1 端点签名、§4.2 contract test 签名、§5 MSW handler），保持与 18 权威源字面一致。命名空间标识符（`src/api/diagnostic.ts` / `DiagnosticApiError` 等）保持单数不变。

---

## 0. 关键声明（必读）

> 🛑 **本 change 是 API 消费方，不是 API 实现方。**

```
┌──────────────────────────────────────────────────────────────┐
│  15-bottom-panel-problems = 前端消费方 (React/TS)            │
│  ───────────────────────────────────────────────────────────  │
│  ✓ 通过 apiClient HTTP 调用                                  │
│  ✓ 持有消费方 TS 类型（domain-models.md §2/§3）              │
│  ✓ Mock 后端用 MSW (集成测试)                                │
│  ✗ 不实现任何 /api/diagnostics/* 端点                         │
│  ✗ 不修改 src-tauri/                                         │
│  ✗ 不修改 schema.sql                                         │
└──────────────────────────────────────────────────────────────┘
                            ↕ HTTP
┌──────────────────────────────────────────────────────────────┐
│  18-diagnostic-issues-api = 后端提供方 (Rust/Axum/SQLite)     │
│  ───────────────────────────────────────────────────────────  │
│  ✓ 4 个端点：GET / DELETE / DELETE?resolved=true / GET export│
│  ✓ schema.sql 新增 diagnostic_issues 表                      │
│  ✓ /api/diagnostics/* 路由注册                                │
│  ⏳ 等待 proposal → spec → contract                          │
└──────────────────────────────────────────────────────────────┘
```

**校准触发条件**（任一发生 → 15 contract 须回流校准）：
1. 18 contract 落地，字段定义与本文件 §1 不一致
2. 18 contract 落地，URL/Method/Query 与本文件 §1 不一致
3. 18 contract 落地，错误码体系变化

**校准责任方**：15 contract-writer（收到 18 Accept 通知后 24h 内完成）

---

## 1. 4 个端点契约（消费方视角）

> 端点的**权威定义**在 18 contract。本节为 15 消费方镜像，详细到 implementer 可直接写 `apiClient.get(...)` 的程度。

### 1.1 GET /api/diagnostics/issues — 列出问题

#### 1.1.1 端点签名

| 项 | 值 |
|----|----|
| **Method** | `GET` |
| **Path** | `/api/diagnostics/issues` |
| **Authority** | [18-diagnostic-issues-api] |
| **Consumed by** | `useProblemsData` hook（[domain-models.md §2/§3](../../15-bottom-panel-problems/contracts/domain-models.md)）|

#### 1.1.2 Query 参数

| 参数 | 类型 | 必填 | 默认 | 范围 | 说明 |
|------|------|:----:|------|------|------|
| `level` | `IssueLevel` | ❌ | — | `error` \| `warning` \| `info` | 单值过滤（不支持 `level=error,warning`，前端用 store filter 处理多选） |
| `source` | `IssueSource` | ❌ | — | 6 枚举值 | 单一来源过滤 |
| `resolved` | `boolean` | ❌ | — | `true` \| `false` | `false`=未解决，`true`=已解决 |
| `from` | `string` (ISO 8601) | ❌ | — | — | timestamp ≥ from |
| `to` | `string` (ISO 8601) | ❌ | — | — | timestamp ≤ to |
| `limit` | `number` | ❌ | `100` | `[1, 1000]` | 返回条数上限（**INV-API-LIMIT-01**） |

#### 1.1.3 响应

**成功（200 OK）**：

```typescript
interface GetIssuesResponse {
  issues: DiagnosticIssue[];
  total: number;        // 过滤前总数
  unresolved: number;   // 未解决数（StatusBar 计数来源，I3）
}
```

**错误**（统一响应）：
| HTTP Code | 场景 | 客户端处理 |
|-----------|------|----------|
| `400 Bad Request` | query 参数非法（如 `limit=0`、`level=foo`） | `console.error` + 不展示（sonner toast.error） |
| `500 Internal Server Error` | DB 查询失败 | `console.error` + 列表显示空态 + sonner toast.error |
| `503 Service Unavailable` | Tauri 后端未启动 | 同上 |

#### 1.1.4 客户端调用

```typescript
// src/hooks/useProblemsData.ts
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api-client';
import type { GetIssuesResponse, IssueLevel, IssueSource } from '@/types/diagnostic';

export interface UseProblemsDataFilters {
  level?: IssueLevel;
  source?: IssueSource;
  resolved?: boolean;
  from?: string;
  to?: string;
  limit?: number;
}

export function useProblemsData(filters?: UseProblemsDataFilters) {
  return useQuery({
    queryKey: ['diagnostic', 'issues', filters],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filters?.level) params.set('level', filters.level);
      if (filters?.source) params.set('source', filters.source);
      if (filters?.resolved !== undefined) params.set('resolved', String(filters.resolved));
      if (filters?.from) params.set('from', filters.from);
      if (filters?.to) params.set('to', filters.to);
      if (filters?.limit) params.set('limit', String(filters.limit));

      const query = params.toString();
      const url = query ? `/api/diagnostics/issues?${query}` : '/api/diagnostics/issues';
      const res = await apiClient.get<GetIssuesResponse>(url);
      return res.data;
    },
    refetchInterval: 30_000,  // I3 轮询
    staleTime: 10_000,
    retry: 1,                 // I3 重试 1 次后停止
  });
}
```

---

### 1.2 DELETE /api/diagnostics/issues/{id} — 删除单个问题

#### 1.2.1 端点签名

| 项 | 值 |
|----|----|
| **Method** | `DELETE` |
| **Path** | `/api/diagnostics/issues/{id}` |
| **Path 参数** | `id: string`（后端唯一 ID） |
| **Authority** | [18-diagnostic-issues-api] |
| **Consumed by** | 单条删除（spec S4 扩展，预留，proposal C3 未列） |

#### 1.2.2 响应

**成功（200 OK）**：

```typescript
interface DeleteIssueResponse {
  deleted: 1;  // literal 1（单条删除固定返回 1）
}
```

**错误**：
| HTTP Code | 场景 | 客户端处理 |
|-----------|------|----------|
| `404 Not Found` | `id` 不存在 | 静默成功（idempotent）+ console.warn |
| `400 Bad Request` | `id` 格式非法 | console.error + sonner toast.error |

#### 1.2.3 客户端调用

```typescript
// src/api/diagnostic.ts
import { apiClient } from '@/shared/api-client';
import type { DeleteIssueResponse } from '@/types/diagnostic';

export async function deleteIssue(id: string): Promise<DeleteIssueResponse> {
  const res = await apiClient.delete<DeleteIssueResponse>(`/api/diagnostics/issues/${encodeURIComponent(id)}`);
  return res.data;
}
```

---

### 1.3 DELETE /api/diagnostics/issues?resolved=true — 批量清除已解决

#### 1.3.1 端点签名

| 项 | 值 |
|----|----|
| **Method** | `DELETE` |
| **Path** | `/api/diagnostics/issues` |
| **Query 参数** | `resolved: 'true'`（**必填**，否则不命中批量逻辑 → 18 端点可能返回 400） |
| **Authority** | [18-diagnostic-issues-api] |
| **Consumed by** | 「清除已解决」工具栏按钮（spec S4） |

#### 1.3.2 响应

**成功（200 OK）**：

```typescript
interface DeleteResolvedResponse {
  deleted: number;  // 实际清除条数（≥ 0）
}
```

**错误**：
| HTTP Code | 场景 | 客户端处理 |
|-----------|------|----------|
| `400 Bad Request` | 缺 `resolved=true` 或值非法 | console.error + sonner toast.error |
| `500 Internal Server Error` | DB 删除失败 | console.error + sonner toast.error + 列表不变（无乐观更新） |

#### 1.3.3 客户端调用

```typescript
// src/api/diagnostic.ts
import { apiClient } from '@/shared/api-client';
import type { DeleteResolvedResponse } from '@/types/diagnostic';

export async function clearResolvedIssues(): Promise<DeleteResolvedResponse> {
  const res = await apiClient.delete<DeleteResolvedResponse>(
    '/api/diagnostics/issues?resolved=true',
  );
  return res.data;
}
```

#### 1.3.4 联动契约

```
清除成功 → invalidate ['diagnostic', 'issues'] 触发 refetch
清除失败 → 不 invalidate，列表保持原状
sonner toast: 成功 "已清除 N 条问题"，失败 "清除失败：{message}"
```

---

### 1.4 GET /api/diagnostics/export — 导出诊断包 ZIP

#### 1.4.1 端点签名

| 项 | 值 |
|----|----|
| **Method** | `GET` |
| **Path** | `/api/diagnostics/export` |
| **Response Content-Type** | `application/zip` |
| **Authority** | [18-diagnostic-issues-api] |
| **Consumed by** | 「导出诊断包」工具栏按钮（spec S6） |

#### 1.4.2 响应

**成功（200 OK）**：

```
Content-Type: application/zip
Content-Disposition: attachment; filename="amh-diagnostic-{YYYYMMDD-HHmmss}.zip"

[ZIP binary]
  ├─ meta.json       (18 定义，本 change 不依赖结构)
  ├─ incidents.json  (18 定义，本 change 不依赖结构)
  └─ system.log      (可选)
```

> ZIP 内部 schema 由 18 决定。**本 change 不解析 ZIP 内容**。

**错误**：
| HTTP Code | 场景 | 客户端处理 |
|-----------|------|----------|
| `404 Not Found` | 无 issues 可导出 | 静默 + sonner toast.warning "暂无可导出的问题" |
| `500 Internal Server Error` | 打包失败 | console.error + sonner toast.error |

#### 1.4.3 客户端调用 + 浏览器下载

```typescript
// src/api/diagnostic.ts
import { apiClient } from '@/shared/api-client';

export async function exportDiagnosticBundle(): Promise<{ filename: string; blob: Blob }> {
  const res = await apiClient.get<Blob>('/api/diagnostics/export', {
    responseType: 'blob',
  });

  // 从 Content-Disposition 头解析文件名（fallback: amh-diagnostic-{ts}.zip）
  const contentDisposition = res.headers['content-disposition'] ?? '';
  const filenameMatch = contentDisposition.match(/filename="?([^";]+)"?/);
  const timestamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 15);
  const filename = filenameMatch?.[1] ?? `amh-diagnostic-${timestamp}.zip`;

  return { filename, blob: res.data };
}
```

```typescript
// src/components/bottom-panel/ProblemsToolbar.tsx
async function handleExport() {
  try {
    const { filename, blob } = await exportDiagnosticBundle();
    // 浏览器原生下载（Tauri WebView 支持）
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success('诊断包已下载');
  } catch (e) {
    toast.error(`导出失败：${(e as Error).message}`);
  }
}
```

---

## 2. 端点 × 组件 × BDD 矩阵

| 端点 | 调用组件 | Spec BDD 场景 | Invariant |
|------|---------|--------------|-----------|
| `GET /api/diagnostics/issues` | `useProblemsData` → `BottomPanelProblemsView` | S1（首次加载）/ S2（过滤后刷新）/ S5（空态） | I1（倒序）/ I3（轮询 30s）|
| `DELETE /api/diagnostics/issues?resolved=true` | `ProblemsToolbar`「清除已解决」| S4 | — |
| `GET /api/diagnostics/export` | `ProblemsToolbar`「导出诊断包」| S6 | — |
| `DELETE /api/diagnostics/issues/{id}` | (预留，proposal 未列) | — | — |

> 单条删除 `DELETE /{id}` 在 proposal C3 仅"批量操作"未列单条删除，**本 change 不实现**调用方。18 端点保留以备 V2。

---

## 3. 错误处理统一约定

> 本节是 15 消费方的统一错误处理契约，**与 18 端点的错误响应格式对齐**。

### 3.1 18 端点错误响应（推测，待 18 校准）

```typescript
// [18-diagnostic-issues-api] 错误响应
interface ApiErrorResponse {
  error: {
    code: string;       // 业务错误码，如 'DIAG_001'
    message: string;    // 用户可读消息
    details?: unknown;  // 调试细节（仅 dev 模式）
  };
}
```

### 3.2 消费方统一处理

```typescript
// src/api/diagnostic.ts (统一错误处理 wrapper)

import { AxiosError } from 'axios';

export class DiagnosticApiError extends Error {
  constructor(
    public code: string,
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'DiagnosticApiError';
  }
}

export function handleDiagnosticError(e: unknown): never {
  if (e instanceof AxiosError) {
    const status = e.response?.status ?? 0;
    const apiError = e.response?.data?.error;
    const code = apiError?.code ?? 'DIAG_UNKNOWN';
    const message = apiError?.message ?? e.message;
    console.error(`[diagnostic-api] ${status} ${code}: ${message}`);
    throw new DiagnosticApiError(code, status, message);
  }
  console.error('[diagnostic-api] unexpected error:', e);
  throw new DiagnosticApiError('DIAG_UNKNOWN', 0, String(e));
}
```

### 3.3 sonner toast 映射表

| 错误码（18 推测）| 用户提示 |
|------------------|----------|
| `DIAG_DB_ERROR` | "数据库错误：{message}" |
| `DIAG_INVALID_PARAM` | "请求参数无效：{message}" |
| `DIAG_NOT_FOUND` | "未找到对应问题"（静默，no-op） |
| `DIAG_EXPORT_FAILED` | "导出失败：{message}" |
| `DIAG_UNKNOWN` | "服务异常：{message}" |

> 🛡️ 15 端 toast 文案要 fallback 兜底，避免 18 错误码体系变化导致 UI 错误。

---

## 4. Contract Test 骨架

> ⚠️ 重要：本 contract 是消费方，**真正的 contract test 应当在 18 端**。本节骨架只验证**消费方契约**（MSW mock 后的预期行为），端点的 server 端正确性由 18 端 contract 验证。

### 4.1 测试目录结构

```
docs/specs/changes/15-bottom-panel-problems/contracts/contract-tests/
├── README.md
├── api-contracts.test.ts          ← 4 端点 × {happy, error} 骨架
├── problemsFilterStore.test.ts    ← §5 INV-PFS-01~05 骨架
└── useProblemsData.test.ts        ← queryFn 边界条件骨架
```

### 4.2 api-contracts.test.ts（消费方契约）

> 完整骨架见 [contract-tests/api-contracts.test.ts](./contract-tests/api-contracts.test.ts)。下面给出 4 端点 × {happy, error} = 8 用例签名清单：

| # | 端点 | 场景 | 验证内容 |
|---|------|------|----------|
| 1 | GET /api/diagnostics/issues | happy | 返回 issues[] + total + unresolved |
| 2 | GET /api/diagnostics/issues | error 500 | throw DiagnosticApiError + 不 crash |
| 3 | DELETE /api/diagnostics/issues?resolved=true | happy | 返回 { deleted: N } + 触发 refetch |
| 4 | DELETE /api/diagnostics/issues?resolved=true | error 500 | toast.error + 列表不变 |
| 5 | GET /api/diagnostics/export | happy | 返回 blob + 触发浏览器下载 |
| 6 | GET /api/diagnostics/export | error 404 | toast.warning "暂无可导出" |
| 7 | GET /api/diagnostics/issues?limit=0 | error 400 | console.error + 列表空态 |
| 8 | DELETE /api/diagnostics/issues/xxx | 404 (预留) | 静默成功 + console.warn |

### 4.3 完整骨架实现

详见 [contract-tests/api-contracts.test.ts](./contract-tests/api-contracts.test.ts)。

---

## 5. Mock / 集成测试（MSW）

> 本节定义 15 集成测试阶段的 MSW handler 骨架（与 contract test 共享）。

```typescript
// src/__tests__/msw/handlers/diagnostic.ts

import { http, HttpResponse } from 'msw';
import type {
  DiagnosticIssue,
  GetIssuesResponse,
  DeleteIssueResponse,
  DeleteResolvedResponse,
} from '@/types/diagnostic';

let mockIssues: DiagnosticIssue[] = [];  // 共享 store，测试间可重置

export const diagnosticHandlers = [
  http.get('/api/diagnostics/issues', ({ request }) => {
    const url = new URL(request.url);
    const level = url.searchParams.get('level');
    const source = url.searchParams.get('source');
    const resolved = url.searchParams.get('resolved');

    let issues = [...mockIssues];
    if (level) issues = issues.filter((i) => i.level === level);
    if (source) issues = issues.filter((i) => i.source === source);
    if (resolved !== null) issues = issues.filter((i) => i.resolved === (resolved === 'true'));

    const body: GetIssuesResponse = {
      issues,
      total: mockIssues.length,
      unresolved: mockIssues.filter((i) => !i.resolved).length,
    };
    return HttpResponse.json(body);
  }),

  http.delete('/api/diagnostics/issues', ({ request }) => {
    const url = new URL(request.url);
    const resolved = url.searchParams.get('resolved');
    if (resolved !== 'true') {
      return HttpResponse.json(
        { error: { code: 'DIAG_INVALID_PARAM', message: 'resolved must be "true"' } },
        { status: 400 },
      );
    }
    const before = mockIssues.length;
    mockIssues = mockIssues.filter((i) => !i.resolved);
    const body: DeleteResolvedResponse = { deleted: before - mockIssues.length };
    return HttpResponse.json(body);
  }),

  http.delete('/api/diagnostics/issues/:id', ({ params }) => {
    const { id } = params;
    const idx = mockIssues.findIndex((i) => i.id === id);
    if (idx === -1) {
      return HttpResponse.json(
        { error: { code: 'DIAG_NOT_FOUND', message: `Issue ${id} not found` } },
        { status: 404 },
      );
    }
    mockIssues.splice(idx, 1);
    const body: DeleteIssueResponse = { deleted: 1 };
    return HttpResponse.json(body);
  }),

  http.get('/api/diagnostics/export', () => {
    if (mockIssues.length === 0) {
      return HttpResponse.json(
        { error: { code: 'DIAG_NOT_FOUND', message: 'No issues to export' } },
        { status: 404 },
      );
    }
    // 简化为返回空 zip（实际测试不解析内容）
    const zip = new Blob([new Uint8Array([0x50, 0x4b, 0x05, 0x06])], { type: 'application/zip' });
    return new HttpResponse(zip, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="amh-diagnostic-test.zip"',
      },
    });
  }),
];

export const setMockIssues = (issues: DiagnosticIssue[]) => {
  mockIssues = issues;
};
export const resetMockIssues = () => {
  mockIssues = [];
};
```

---

## 6. 与 10-app-shell API 契约的关系

| 10-app-shell API | 15 消费方式 | 复用契约 |
|------------------|-------------|----------|
| `usePanelStore.setActiveBottomPanelTab('problems')` | StatusBar 联动 | [10 contracts §3.4](../../10-app-shell/contracts/api-contracts.md) |
| `useLayoutStore.toggleBottomPanel()` | StatusBar 联动 | [10 contracts §4.8](../../10-app-shell/contracts/api-contracts.md) |
| `useLayoutStore.setBottomPanelHeight(h)` | 不直接使用 | 高度由用户拖拽控制 |
| 事件 `workbench:panel:toggle` | 监听（可选，spec S3）| [10 events.md §7](../../10-app-shell/contracts/events.md) |

---

## 7. 去重声明

经 doc-map-manager 查询验证（grep 模式）：

| API / 端点 | 查询结果 |
|------------|----------|
| `/api/diagnostics/issues` (GET/DELETE) | ✅ 无冲突（src-tauri 当前未注册，由 18 提供）|
| `/api/diagnostics/export` | ✅ 无冲突（由 18 提供）|
| `useProblemsData` | ✅ 无冲突（hook 命名空间独立）|
| `deleteIssue` / `clearResolvedIssues` / `exportDiagnosticBundle` | ✅ 无冲突（本地 API 工具函数）|
| `DiagnosticApiError` | ✅ 无冲突（自定义错误类）|

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初稿：定义 4 端点消费方契约（GET list / DELETE single / DELETE resolved / GET export）+ 统一错误处理 + MSW handler 骨架 + 8 用例 contract test 签名。**注**: 权威源 = 18-diagnostic-issues-api，本文件为消费方镜像，18 contract 落地后须回流校准。 |
