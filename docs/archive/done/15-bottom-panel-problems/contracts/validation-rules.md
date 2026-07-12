# Validation Rules: 15-bottom-panel-problems

> **Change**: 15-bottom-panel-problems | **阶段**: contract  
> **日期**: 2026-07-09  
> **模式**: 消费方（前端校验 + 消费 18 后端校验）  
> **关联**: [api-contracts.md](api-contracts.md) · [domain-models.md](domain-models.md) · [events.md](events.md) · [18-diagnostic-issues-api/contracts/validation-rules.md](../../18-diagnostic-issues-api/contracts/validation-rules.md)（待 18 落地）

---

## 0. 校验责任划分

```
┌──────────────────────────────────────────────────────────────┐
│  15 消费方校验（前端，立即反馈）                                │
│  ──────────────────────────────────────────────────────────  │
│  ✓ filter enum 校验（Zustand setFilter）                     │
│  ✓ 客户端 URL 参数 sanitize（防注入 / 越界）                  │
│  ✓ Description / source 长度提示（输入限制）                  │
│  ✓ 乐观更新边界（不发送非法请求）                              │
└──────────────────────────────────────────────────────────────┘
                            ↕ 双层防御
┌──────────────────────────────────────────────────────────────┐
│  18 提供方校验（后端，权威拒绝）                                │
│  ──────────────────────────────────────────────────────────  │
│  ✓ 全部 query param 严格校验（白名单）                        │
│  ✓ 错误响应 400 Bad Request                                  │
│  ✓ 业务错误码（DIAG_INVALID_PARAM 等）                       │
│  ✓ 限流 / 防 DoS                                             │
└──────────────────────────────────────────────────────────────┘
```

> 🛡️ **铁律**：前端校验仅用于**即时反馈 + 用户体验**，**不替代后端权威校验**。所有非法请求最终由 18 端拒绝。

---

## 1. 客户端校验规则

### 1.1 Query 参数校验（GET /api/diagnostics/issues）

| 参数 | 校验函数 | 规则 | 失败处理 |
|------|---------|------|---------|
| `level` | `isValidIssueLevel(v)` | `v ∈ ['error', 'warning', 'info']` | 不发送请求，console.warn |
| `source` | `isValidIssueSource(v)` | `v ∈ 6 个枚举值` | 不发送请求，console.warn |
| `resolved` | `parseBooleanStrict(v)` | `v ∈ ['true', 'false']` | 不发送请求，console.warn |
| `from` | `isValidISODate(v)` | ISO 8601 格式 | 不发送请求，console.warn |
| `to` | `isValidISODate(v)` | ISO 8601 格式 + `to >= from`（若 from 存在）| 不发送请求，console.warn |
| `limit` | `clampLimit(v)` | `parseInt(v)` 后 `1 ≤ v ≤ 1000` | clamp 到 `[1, 1000]` 边界（**INV-VR-LIMIT-01**）|

#### 1.1.1 实现

```typescript
// src/utils/diagnostic-validation.ts (15 新增)

import type { IssueLevel, IssueSource } from '@/types/diagnostic';

const VALID_LEVELS: ReadonlyArray<IssueLevel> = ['error', 'warning', 'info'];
const VALID_SOURCES: ReadonlyArray<IssueSource> = [
  'api', 'react', 'scanner', 'plugin', 'manual', 'unhandledrejection',
];
const ISO_8601_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const LIMIT_MIN = 1;
const LIMIT_MAX = 1000;

export function isValidIssueLevel(v: unknown): v is IssueLevel {
  return typeof v === 'string' && (VALID_LEVELS as readonly string[]).includes(v);
}

export function isValidIssueSource(v: unknown): v is IssueSource {
  return typeof v === 'string' && (VALID_SOURCES as readonly string[]).includes(v);
}

export function parseBooleanStrict(v: string | null): boolean | null {
  if (v === 'true') return true;
  if (v === 'false') return false;
  return null;
}

export function isValidISODate(v: unknown): v is string {
  return typeof v === 'string' && ISO_8601_REGEX.test(v) && !isNaN(Date.parse(v));
}

export function clampLimit(v: unknown): number {
  const n = typeof v === 'string' ? parseInt(v, 10) : typeof v === 'number' ? v : NaN;
  if (isNaN(n)) return 100;  // 默认值
  return Math.max(LIMIT_MIN, Math.min(LIMIT_MAX, n));  // clamp [1, 1000]
}

export const VALIDATION_LIMITS = {
  LIMIT_MIN,
  LIMIT_MAX,
} as const;
```

#### 1.1.2 校验调用位置

```typescript
// src/hooks/useProblemsData.ts (扩展)
function sanitizeFilters(filters?: UseProblemsDataFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (!filters) return params;

  if (filters.level !== undefined) {
    if (!isValidIssueLevel(filters.level)) {
      console.warn('[useProblemsData] invalid level, ignored:', filters.level);
    } else {
      params.set('level', filters.level);
    }
  }

  if (filters.source !== undefined) {
    if (!isValidIssueSource(filters.source)) {
      console.warn('[useProblemsData] invalid source, ignored:', filters.source);
    } else {
      params.set('source', filters.source);
    }
  }

  if (filters.resolved !== undefined) {
    params.set('resolved', String(filters.resolved));
  }

  if (filters.from && isValidISODate(filters.from)) {
    params.set('from', filters.from);
  } else if (filters.from) {
    console.warn('[useProblemsData] invalid from (not ISO 8601), ignored:', filters.from);
  }

  if (filters.to && isValidISODate(filters.to)) {
    if (filters.from && isValidISODate(filters.from) && Date.parse(filters.to) < Date.parse(filters.from)) {
      console.warn('[useProblemsData] to < from, ignored');
    } else {
      params.set('to', filters.to);
    }
  } else if (filters.to) {
    console.warn('[useProblemsData] invalid to, ignored:', filters.to);
  }

  if (filters.limit !== undefined) {
    params.set('limit', String(clampLimit(filters.limit)));  // clamp 而非拒绝
  }

  return params;
}
```

---

### 1.2 Store 校验（useProblemsFilterStore）

#### 1.2.1 规则

| 字段 | 规则 | 失败处理 |
|------|------|---------|
| `filter` | `value ∈ ['all', 'error', 'warning', 'info']` | console.warn + 不更新 state（INV-PFS-01） |
| 持久化恢复 | localStorage 注入非法值 | migrate 降级为 `'all'`（INV-PFS-04） |

#### 1.2.2 实现

> 已在 [domain-models.md §5.3](../../15-bottom-panel-problems/contracts/domain-models.md) 定义，此处不重复。

---

### 1.3 UI 输入限制（Description / 描述展示）

> 15 不直接提供 description 编辑入口（07 数据模型无此字段，OOS-4），但**展示**层有约束：

| 项 | 规则 | 失败处理 |
|----|------|---------|
| 列表行 description 展示 | `description.length > 200` → 截断 + tooltip 显示完整 | UI 截断，不修改数据 |
| 复制 Markdown 序列化 | 包含 description 全文（≤ 200 字符） | 不超长，复制安全 |

#### 1.3.1 实现

```typescript
// src/components/bottom-panel/ProblemRow.tsx
const TRUNCATE_LENGTH = 200;

const displayDescription = useMemo(() => {
  if (issue.description.length <= TRUNCATE_LENGTH) return issue.description;
  return issue.description.slice(0, TRUNCATE_LENGTH) + '…';
}, [issue.description]);

const fullDescription = issue.description.length > TRUNCATE_LENGTH ? issue.description : null;
```

---

## 2. 后端校验（18 提供方，**15 不实现**）

> 本节为消费方对 18 端点校验行为的**期望声明**，便于 15 错误处理。**权威定义在 18 contract**。

### 2.1 18 端点校验矩阵（推测，待 18 校准）

| 端点 | 参数 | 18 校验规则（推测）| 失败响应 |
|------|------|---------------------|----------|
| `GET /api/diagnostics/issues` | `level` | 严格白名单 `error`/`warning`/`info` | 400 `DIAG_INVALID_PARAM` |
| 同上 | `source` | 严格白名单 6 值 | 400 `DIAG_INVALID_PARAM` |
| 同上 | `resolved` | 严格 `true`/`false` 字符串 | 400 `DIAG_INVALID_PARAM` |
| 同上 | `from` / `to` | ISO 8601 解析 | 400 `DIAG_INVALID_PARAM` |
| 同上 | `limit` | `1 ≤ N ≤ 1000` | 400 `DIAG_INVALID_PARAM`（若 18 严格）或 clamp |
| `DELETE /api/diagnostics/issues?resolved=true` | `resolved` | 必须 = `true` | 400 `DIAG_INVALID_PARAM` |
| `DELETE /api/diagnostics/issues/{id}` | `id` | 存在性 + 格式校验 | 404 `DIAG_NOT_FOUND` / 400 |
| `GET /api/diagnostics/export` | — | 无参数 | — |

### 2.2 18 错误响应格式（推测）

```typescript
// 18 端点的错误响应
interface ApiErrorResponse {
  error: {
    code: string;       // 业务错误码
    message: string;    // 用户可读消息
    details?: unknown;  // 调试细节
  };
}
```

### 2.3 15 端错误处理（消费方）

```typescript
// src/api/diagnostic.ts (统一错误处理)
function handleApiError(e: unknown): DiagnosticApiError {
  if (e instanceof AxiosError) {
    const status = e.response?.status ?? 0;
    const apiError = e.response?.data?.error;
    return new DiagnosticApiError(
      apiError?.code ?? `HTTP_${status}`,
      status,
      apiError?.message ?? e.message,
    );
  }
  return new DiagnosticApiError('UNKNOWN', 0, String(e));
}
```

---

## 3. 校验 Invariants

| ID | 不变式 | 验证位置 |
|----|--------|---------|
| **INV-VR-LIMIT-01** | `limit` 永远 clamp 到 `[1, 1000]`，非法值 fallback `100` | `diagnostic-validation.test.ts` |
| **INV-VR-LEVEL-01** | `level` 非白名单值 → 不发送请求，console.warn | `useProblemsData.test.ts` |
| **INV-VR-SOURCE-01** | `source` 非白名单值 → 不发送请求，console.warn | `useProblemsData.test.ts` |
| **INV-VR-FROMTO-01** | `to < from` → 不发送 `to` 参数，console.warn | `useProblemsData.test.ts` |
| **INV-VR-ISO-01** | 非 ISO 8601 格式 → 不发送，console.warn | `useProblemsData.test.ts` |
| **INV-VR-EMPTY-01** | 全部 filter 为空 → 不带任何 query param | `useProblemsData.test.ts` |
| **INV-VR-PFS-01** | `useProblemsFilterStore.setFilter` 非法值 → state.filter 保持原值 | `problemsFilterStore.test.ts` |
| **INV-VR-PFS-02** | localStorage 非法值 → migrate 降级为 `'all'` | `problemsFilterStore.test.ts` |
| **INV-VR-DESC-01** | description 长度 > 200 → UI 截断 + tooltip | `ProblemRow.test.tsx` |
| **INV-VR-COPY-01** | 复制 Markdown 不超长（200 字符内）| `ProblemRow.test.tsx` |

---

## 4. 错误码对照表（18 推测 → 15 处理）

| 18 错误码（推测）| HTTP | 含义（推测）| 15 客户端处理 |
|------------------|------|------------|--------------|
| `DIAG_INVALID_PARAM` | 400 | query 参数非法 | console.error + toast.error "请求参数无效" |
| `DIAG_NOT_FOUND` | 404 | issue id 不存在 / 无可导出 | 静默（no-op）/ toast.warning |
| `DIAG_DB_ERROR` | 500 | 数据库查询/写入失败 | console.error + toast.error "数据库错误" |
| `DIAG_EXPORT_FAILED` | 500 | 打包 ZIP 失败 | console.error + toast.error "导出失败" |
| `DIAG_UNKNOWN` | 500 | 其他服务端错误 | console.error + toast.error "服务异常" |
| `HTTP_0` | — | 网络/客户端错误（无响应）| console.error + toast.error "网络异常" |

> 🛡️ 15 端 toast 文案要有 fallback 兜底（如 `HTTP_${status}` 或 `e.message`），**避免 18 错误码体系变化导致 UI 出现未定义行为**。

---

## 5. Contract Test 骨架

### 5.1 校验相关测试用例

| # | 校验规则 | 场景 | 验证内容 |
|---|---------|------|---------|
| 1 | `clampLimit(0)` | 边界 | 返回 `1` |
| 2 | `clampLimit(1500)` | 边界 | 返回 `1000` |
| 3 | `clampLimit('foo')` | 非法 | 返回 `100`（默认值） |
| 4 | `isValidIssueLevel('foo')` | 非法 | 返回 `false` |
| 5 | `isValidIssueSource('react')` | 合法 | 返回 `true` |
| 6 | `isValidISODate('2026-07-09T...')` | 合法 | 返回 `true` |
| 7 | `isValidISODate('yesterday')` | 非法 | 返回 `false` |
| 8 | `useProblemsData` 接受非法 filter | 非法 | 不发送该参数 + console.warn |
| 9 | `useProblemsData` `to < from` | 非法 | 不发送 `to` + console.warn |
| 10 | `useProblemsFilterStore.setFilter('hacker')` | 非法 | state.filter 不变 + console.warn |
| 11 | localStorage 注入 `{"filter":"hacker"}` | 持久化迁移 | migrate 后 state.filter === 'all' |

### 5.2 完整骨架

详见 [contract-tests/validation.test.ts](./contract-tests/validation.test.ts)。

---

## 6. 安全/隐私校验（SEC-*）

> 引用 spec §6.3 安全标准。

| 规则 | 描述 | 验证 |
|------|------|------|
| **SEC-VR-01** | description / stack 渲染前**不**做正则替换（如手机号/邮箱），依赖 18 入库前脱敏 | 18 端负责 |
| **SEC-VR-02** | 不在 console.log 输出 issue 完整内容（仅 `incident_count`）| 单元测试断言 console.log 未被调用 |
| **SEC-VR-03** | API 请求 URL 不含 token / cookie / Authorization | 网络拦截断言 |
| **SEC-VR-04** | 导出 ZIP 不在前端解析内容 | 单元测试不 import `jszip` 等 |
| **SEC-VR-05** | Markdown 复制时按 07 I3 白名单脱敏 | 18 端负责（前端不持有敏感字段）|

---

## 7. 与 18-diagnostic-issues-api 的校验对齐

### 7.1 责任划分

| 校验 | 15 端 | 18 端 |
|------|:----:|:----:|
| 前端 filter enum 校验 | ✅ | — |
| URL 参数 sanitize | ✅ | — |
| limit clamp [1, 1000] | ✅（fallback）| ✅（权威拒绝） |
| 严格白名单（level/source/resolved）| — | ✅ |
| ISO 8601 格式 | ✅（warn + 跳过）| ✅（400） |
| 业务规则（如 resolved=true 必填）| — | ✅ |
| DB 错误处理 | — | ✅ |
| 限流 / 防 DoS | — | ✅ |

### 7.2 校准流程（同 [domain-models.md §8.3](../../15-bottom-panel-problems/contracts/domain-models.md)）

18 contract Accept → 15 校准本文件 §2.1/§2.2 → 双向更新 spec.md（如必要）。

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初稿：定义客户端校验（filter enum / limit clamp / ISO 8601 / description 截断）+ 后端校验责任声明（18 提供）+ 11 个 invariant + 错误码对照表 + 11 个 contract test 签名。|
