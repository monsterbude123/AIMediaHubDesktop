# Tasks: 07-diagnostic-feedback

> **Change**: 07-diagnostic-feedback | **阶段**: Plan → Code  
> **Capability**: C0 — Diagnostic Feedback System  
> **依赖**: 01-scaffold-foundation（AppError, ApiResponse, ApiClient, sonner）  
> **TDD 策略**: 测试先行 — 每个模块先写测试骨架（遵循 ADR-025），再实现

---

## 任务依赖图

```
T0 (前置配置)
 │
 ├── T1 (feedback.ts 数据层)
 │    │
 │    ├── T1.1 测试骨架 (feedback.test.ts)
 │    └── T1.2 实现
 │
 ├── T2 (feedbackNotifier.ts 行为层)
 │    │
 │    ├── T2.1 测试骨架 (feedbackNotifier.test.ts)
 │    └── T2.2 实现
 │
 ├── T3 (ErrorBoundary.tsx 视图层)
 │    │
 │    └── T3.1 实现 + 手动验证
 │
 ├── T4 (ApiClient 增强)
 │    │
 │    └── T4.1 注入 onApiError + 更新测试
 │
 ├── T5 (main.tsx 集成)
 │    │
 │    └── T5.1 全局 ErrorBoundary + installGlobalErrorCapture + 注入
 │
 ├── T6 (后端 error.rs 增强)
 │    │
 │    ├── T6.1 测试骨架
 │    └── T6.2 实现 + Router 注册
 │
 └── T7 (端到端验证)
      │
      └── T7.1 质量门禁全量通过
```

---

## T0: 前置配置

### T0.1: Vite `define` 版本注入

| 属性 | 值 |
|------|-----|
| **优先级** | P0（阻塞 T1-T5） |
| **文件** | `vite.config.ts` |
| **BDD 覆盖** | —（基础设施） |
| **预估** | 5 min |

**操作**：
```typescript
// vite.config.ts
import pkg from './package.json';

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  // ... 现有配置
});
```

**验收**：
- [ ] `console.log(__APP_VERSION__)` 在浏览器中输出 `"0.1.0"`
- [ ] TypeScript 不报错（需在 `vite-env.d.ts` 中声明 `declare const __APP_VERSION__: string;`）

---

### T0.2: TypeScript 类型声明

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **文件** | `src/vite-env.d.ts` |
| **预估** | 2 min |

**操作**：添加 `declare const __APP_VERSION__: string;`

---

## T1: feedback.ts — 数据层（环形缓冲 + 诊断包）

### T1.1: 测试骨架

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **文件** | `src/support/__tests__/feedback.test.ts` |
| **BDD 覆盖** | Scenario 7 (环形缓冲淘汰) |
| **Invariant 覆盖** | I1 (环形缓冲永不超限) |
| **预估** | 20 min |

**测试用例**（共 5 个）：

| # | 用例 | BDD/I |
|---|------|-------|
| 1 | `recordIncident` 正常写入后 incident 在缓冲中 | — |
| 2 | 环形缓冲淘汰：写入 50 条 → length=20，最旧被移除 | S7 / I1 |
| 3 | `buildFeedbackBundle` 结构验证 — app/version/generated_at/incident_count/incidents | — |
| 4 | `serializeBundleToText` 输出格式 — 含 app 名、版本、事故数、事故详情 | — |
| 5 | `peekRecentIncidents` 返回只读副本 — 修改副本不影响原数组 | — |

```typescript
// 测试骨架示例
import { describe, it, expect, beforeEach } from 'vitest';

describe('feedback — ring buffer', () => {
  // T1.1-1: recordIncident 正常写入
  it.todo('recordIncident 正常写入后 incident 在缓冲中');

  // T1.1-2: 环形缓冲淘汰 (S7 / I1)
  it.todo('写入 50 条 → length=20，最旧条目被移除');

  // T1.1-3: buildFeedbackBundle 结构
  it.todo('buildFeedbackBundle 包含 app/version/generated_at/incident_count/incidents');

  // T1.1-4: serializeBundleToText 格式
  it.todo('serializeBundleToText 输出 Markdown 格式');

  // T1.1-5: peekRecentIncidents 只读
  it.todo('peekRecentIncidents 返回副本，修改不影响内部数组');
});
```

---

### T1.2: 实现

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **文件** | `src/support/feedback.ts` |
| **依赖** | T1.1 测试骨架 + T0 版本注入 |
| **BDD 覆盖** | S7 (环形缓冲淘汰) |
| **Invariant 覆盖** | I1, I3 |
| **预估** | 30 min |

**产出**：
- `FeedbackIncident` 接口（spec §1.1）
- `FeedbackBundle` 接口（spec §1.2）
- `recentIncidents: FeedbackIncident[]`（模块级闭包，max 20）
- `recentShown: Map<string, number>`（模块级闭包，max 50）
- `recordIncident(incident)` — 自动附加 timestamp + FIFO 淘汰
- `peekRecentIncidents()` — 返回只读副本
- `buildFeedbackBundle(appVersion)` — 生成诊断包
- `serializeBundleToText(bundle)` — Markdown 序列化

**验收**：
- [ ] T1.1 全部 5 个测试通过
- [ ] 写入 21 条后 length === 20
- [ ] 序列化文本不含敏感字段（token/password/key）

---

## T2: feedbackNotifier.ts — 行为层（归一化 + 通知）

### T2.1: 测试骨架

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **文件** | `src/support/__tests__/feedbackNotifier.test.ts` |
| **BDD 覆盖** | S1 (API 错误通知), S2 (去重), S3 (网络不可达), S4 (超时), S5 (React 错误), S9 (silent) |
| **Invariant 覆盖** | I2 (去重窗口) |
| **预估** | 30 min |

**测试用例**（共 8 个）：

| # | 用例 | BDD/I |
|---|------|-------|
| 1 | `normalizeApiError` 网络错误：status=0 + requestId="network-error" → 归一化消息 | S3 |
| 2 | `normalizeApiError` 超时：status=0 + requestId="timeout" → 归一化消息 | S4 |
| 3 | `normalizeApiError` HTTP 5xx：status=503 → level="error" | S1 |
| 4 | `normalizeApiError` HTTP 4xx：status=422 → level="warning" | S1 |
| 5 | 去重行为：相同 key 在 3 秒内 → 第 2 次跳过 toast | S2 / I2 |
| 6 | 去重过期：相同 key 超过 3 秒 → 第 2 次弹出 toast | S2 / I2 |
| 7 | silent 模式：事故记录 + 不弹 toast + 不更新 dedup map | S9 |
| 8 | `reportReactError`：事故 source="react" + stack 存在 | S5 |

```typescript
// 测试骨架示例
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// mock sonner toast
vi.mock('sonner', () => ({ toast: { error: vi.fn(), warning: vi.fn() } }));

describe('feedbackNotifier', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 重置模块状态...
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // T2.1-1: 网络错误归一化 (S3)
  it.todo('normalizeApiError: status=0 + requestId="network-error" → 网络不可达消息');

  // T2.1-2: 超时归一化 (S4)
  it.todo('normalizeApiError: status=0 + requestId="timeout" → 超时消息');

  // T2.1-3: HTTP 5xx (S1)
  it.todo('normalizeApiError: status=503 → level="error"');

  // T2.1-4: HTTP 4xx (S1)
  it.todo('normalizeApiError: status=422 → level="warning"');

  // T2.1-5: 去重 — 3 秒内相同 key (S2 / I2)
  it.todo('去重: 相同 key 在 3s 内只弹一次 toast');

  // T2.1-6: 去重过期 (S2 / I2)
  it.todo('去重过期: 相同 key 超过 3s 后再次弹出 toast');

  // T2.1-7: silent 模式 (S9)
  it.todo('silent: true → 记录事故但不弹 toast');

  // T2.1-8: reportReactError (S5)
  it.todo('reportReactError → source="react" + stack 存在');
});
```

---

### T2.2: 实现

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **文件** | `src/support/feedbackNotifier.ts` |
| **依赖** | T1 (feedback.ts) + T2.1 测试骨架 |
| **BDD 覆盖** | S1, S2, S3, S4, S5, S6, S9 |
| **Invariant 覆盖** | I2 |
| **预估** | 45 min |

**产出**：
- `normalizeApiError(error)` — 三类归一化（网络/超时/HTTP）
- `reportApiError(error, options?)` — API 错误处理
- `reportReactError(error, componentInfo?)` — React 错误处理
- `reportUnhandledRejection(reason)` — Promise 拒绝处理
- `installGlobalErrorCapture()` — window.onerror + unhandledrejection
- 去重逻辑（recentShown Map + 3s 窗口 + 异步 GC）
- sonner toast 调用（toast.error / toast.warning + "复制诊断" action）

**验收**：
- [ ] T2.1 全部 8 个测试通过
- [ ] 去重行为：相同 key 3s 内只弹一次
- [ ] silent 模式不弹 toast 但事故记录
- [ ] toast action "复制诊断" 调用 buildFeedbackBundle + clipboard

---

## T3: ErrorBoundary.tsx — 视图层

### T3.1: 实现

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **文件** | `src/components/ErrorBoundary.tsx` |
| **依赖** | T2 (feedbackNotifier.ts) |
| **BDD 覆盖** | S5 (组件渲染错误), S6 (Promise 拒绝) |
| **Invariant 覆盖** | I5 (不阻断应用可用性) |
| **预估** | 30 min |

**产出**：
- `ErrorBoundary` Class Component（`componentDidCatch` + `getDerivedStateFromError`）
- `ErrorFallback` 组件（"页面遇到问题" + "复制诊断" + "重试"按钮）
- `GlobalErrorFallback` 组件（全局兜底，更简洁）

**Props 设计**：
```typescript
interface ErrorBoundaryProps {
  fallback?: React.ReactNode;     // 自定义 fallback UI
  onReset?: () => void;            // 重试回调
  children: React.ReactNode;
}
```

**验收**：
- [ ] 子组件 throw Error → fallback UI 渲染
- [ ] `reportReactError` 被调用（含 componentStack）
- [ ] "复制诊断" 按钮功能正常
- [ ] "重试" 按钮调用 onReset 回调
- [ ] 不阻断其他路由（路由级包裹验证）

---

## T4: ApiClient 增强

### T4.1: 注入 onApiError + 更新测试

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **文件** | `src/shared/api-client.ts` + `src/shared/__tests__/api-client.contract.test.ts` |
| **依赖** | T2 (feedbackNotifier.ts) |
| **BDD 覆盖** | S1 (API 错误自动通知) |
| **预估** | 20 min |

**操作**：

1. 在 `ApiClientConfig` 中新增：
```typescript
export interface ApiClientConfig {
  // ... 现有字段 ...
  onApiError?: (error: ApiRequestError, ctx: { method: string; url: string }) => void;
}
```

2. 在 `request()` 的 catch 块中，`throw err` 之前调用：
```typescript
if (err instanceof ApiRequestError && this.config.onApiError) {
  this.config.onApiError(err, { method, url: path });
}
```

3. 更新 `api-client.contract.test.ts`：新增测试验证 onApiError 被调用

**验收**：
- [ ] 默认 `onApiError` 为 undefined，现有测试全部通过（行为不变）
- [ ] 注入 `onApiError` mock 后，API 错误触发回调
- [ ] 回调参数包含正确的 method 和 url

---

## T5: main.tsx 集成

### T5.1: 全局集成

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **文件** | `src/main.tsx` + `src/App.tsx` |
| **依赖** | T3 (ErrorBoundary) + T4 (ApiClient) + T2 (feedbackNotifier) |
| **BDD 覆盖** | S5, S6 (全局错误捕获) |
| **预估** | 15 min |

**操作**：

1. `main.tsx`：
```tsx
import { ErrorBoundary, GlobalErrorFallback } from './components/ErrorBoundary';
import { installGlobalErrorCapture } from './support/feedbackNotifier';
import { reportApiError } from './support/feedbackNotifier';
import { apiClient } from './shared/api-client';

// 安装全局错误捕获
installGlobalErrorCapture();

// 注入 ApiClient 诊断回调
apiClient.config.onApiError = (error, ctx) => {
  reportApiError(error, ctx);
};

// 全局兜底 ErrorBoundary
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary fallback={<GlobalErrorFallback />}>
      <ThemeProvider attribute="class" enableSystem defaultTheme="dark">
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
```

2. `App.tsx`：在每个 `<Route>` 上包裹路由级 ErrorBoundary

**验收**：
- [ ] `window.onerror` 被注册
- [ ] `window.unhandledrejection` 被注册
- [ ] ApiClient 的 onApiError 已注入
- [ ] 全局 ErrorBoundary 包裹整个应用

---

## T6: 后端 error.rs 增强

### T6.1: 测试骨架

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **文件** | `src-tauri/src/utils/error.rs`（新增测试） |
| **BDD 覆盖** | S8 (后端 Axum JSON 校验 → 422) |
| **预估** | 15 min |

**测试用例**（共 2 个）：

| # | 用例 | BDD |
|---|------|-----|
| 1 | `JsonDataError` → 422 + details 含 `json_syntax_error` | S8 |
| 2 | `MissingJsonContentType` → 422 + details 含 `content_type_error` | S8 |

```rust
#[cfg(test)]
mod json_rejection_tests {
    use super::*;
    use axum::extract::rejection::JsonRejection;
    use axum::body::Body;
    use axum::http::Request;

    // T6.1-1: JsonRejection → 422 + field details
    #[tokio::test]
    async fn test_json_rejection_returns_422_with_details() {
        // 构造一个 JsonRejection 并调用 handle_json_rejection
        // 断言 status=422, details[0].type 存在
    }

    // T6.1-2: MissingJsonContentType → 422
    #[tokio::test]
    async fn test_missing_content_type_returns_422() {
        // 构造 MissingJsonContentType 并验证响应
    }
}
```

---

### T6.2: 实现 + Router 注册

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **文件** | `src-tauri/src/utils/error.rs` + `src-tauri/src/api/mod.rs` |
| **依赖** | T6.1 测试骨架 |
| **BDD 覆盖** | S8 |
| **预估** | 20 min |

**产出**：
- `handle_json_rejection(JsonRejection) -> Response` 函数
- `JsonRejection` 四种 variant → details 映射
- 在 `api/mod.rs` Router 上注册 fallback handler

**验收**：
- [ ] T6.1 全部 2 个测试通过
- [ ] `cargo test` 全部通过（含已有测试）
- [ ] `cargo clippy` 无新增 warning
- [ ] 手动 curl 测试：`curl -X POST http://127.0.0.1:18080/api/v1/plugins -H "Content-Type: text/plain" -d "not json"` → 422 + details

---

## T7: 端到端验证

### T7.1: 质量门禁全量通过

| 属性 | 值 |
|------|-----|
| **优先级** | P0 |
| **依赖** | T1-T6 全部完成 |
| **预估** | 15 min |

**检查清单**：

- [ ] `tsc --noEmit` — 0 errors
- [ ] `vitest run` — 全部通过（含新增 13 个测试）
- [ ] `cargo check` — 0 errors
- [ ] `cargo clippy -- -D warnings` — 0 warnings
- [ ] `cargo test` — 全部通过
- [ ] `cargo fmt --check` — 通过
- [ ] 手动 E2E 验证（3 个场景）：
  - [ ] E2E-1: 后端关闭 → 前端 toast + 复制诊断
  - [ ] E2E-2: 组件 throw Error → ErrorBoundary fallback + toast
  - [ ] E2E-3: 同一 API 错误 2 次 → 仅 1 次 toast

---

## 任务统计

| 指标 | 值 |
|------|-----|
| 总任务数 | 10 |
| 前端任务 | 7 (T0-T5) |
| 后端任务 | 2 (T6) |
| 验证任务 | 1 (T7) |
| 预估总时间 | ~3.5 小时 |
| BDD 覆盖 | 9/9 scenarios |
| Invariant 覆盖 | 5/5 invariants |
| E2E 覆盖 | 3/3 scenarios |

---

## 测试覆盖矩阵

| BDD Scenario | T1 | T2 | T3 | T4 | T5 | T6 | T7 |
|-------------|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| S1: API 错误通知 + 复制诊断 | | ✅ | | ✅ | | | ✅ |
| S2: 去重 3s 窗口 | | ✅ | | | | | |
| S3: 网络不可达归一化 | | ✅ | | | | | |
| S4: 超时归一化 | | ✅ | | | | | |
| S5: React ErrorBoundary | | ✅ | ✅ | | ✅ | | ✅ |
| S6: Promise 拒绝捕获 | | ✅ | | | ✅ | | |
| S7: 环形缓冲淘汰 | ✅ | | | | | | |
| S8: 后端 422 | | | | | | ✅ | |
| S9: silent 模式 | | ✅ | | | | | |

| Invariant | T1 | T2 | T3 | T6 |
|-----------|:--:|:--:|:--:|:--:|
| I1: 环形缓冲 ≤20 | ✅ | | | |
| I2: 去重窗口 3s | | ✅ | | |
| I3: 诊断包不含敏感信息 | ✅ | | | |
| I4: 后端 500 不泄露 | | | | ✅ |
| I5: ErrorBoundary 不阻断 | | | ✅ | |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 10 个任务按 TDD 顺序拆解，覆盖 9 BDD + 5 Invariants + 3 E2E |
