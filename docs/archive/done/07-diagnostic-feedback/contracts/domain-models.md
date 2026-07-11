# Domain Models: 07-diagnostic-feedback

> **Change**: 07-diagnostic-feedback | **Capability**: C0 — Diagnostic Feedback System  
> **模式**: 简化模式（纯内部模块，无新 API 端点）  
> **产出**: 领域模型 + 注入协议 + 组件接口 + 序列化格式 + 后端强化契约  
> **依赖**: 01-scaffold-foundation（ApiRequestError, ApiClient, AppError, sonner）

---

## A. 领域模型

### A.1 FeedbackIncident — 事故记录

单条错误事故的不可变记录。一旦写入环形缓冲即不再修改。

| 字段 | 类型 | 约束 |
|------|------|------|
| `timestamp` | `string` (ISO 8601) | `new Date().toISOString()` 生成，`recordIncident()` 自动附加；不可由调用方指定 |
| `level` | `'error' \| 'warning' \| 'info'` | `normalizeApiError()` 判定：status ≥ 500 → `error`；timeout/4xx → `warning`；手动记录可指定 |
| `source` | `'api' \| 'react' \| 'unhandledrejection' \| 'manual'` | 触发源标识，用于诊断包分类 |
| `method` | `string \| undefined` | HTTP 方法（仅 `source='api'` 时有值）；从 ApiClient.request() 的 `method` 参数获取 |
| `url` | `string \| undefined` | 请求 URL 路径（仅 `source='api'` 时有值）；不含 baseUrl 前缀 |
| `status` | `number \| undefined` | HTTP 状态码；0 = 网络不可达/超时 |
| `code` | `number \| undefined` | 后端业务错误码（`ApiRequestError.code`）；0 = 无后端错误码 |
| `message` | `string` | 用户可读的归一化消息；必填 |
| `stack` | `string \| undefined` | 原始错误堆栈；`source='react'` 或 `'unhandledrejection'` 时由 `Error.stack` 提供 |
| `requestId` | `string \| undefined` | 后端返回的 `request_id`；`'network-error'` / `'timeout'` / `'unknown'` 为前端生成 |

**三栏对照速查**：

```
FeedbackIncident {
  timestamp: string          // ISO 8601, recordIncident() 自动附加, 不可覆盖
  level:     enum            // error | warning | info, normalizeApiError() 判定
  source:    enum            // api | react | unhandledrejection | manual
  method?:   string          // HTTP method, 仅 api source
  url?:      string          // 请求路径, 仅 api source
  status?:   number          // HTTP status, 0 = network/timeout
  code?:     number          // 后端业务错误码, 0 = none
  message:   string          // 归一化消息, 必填
  stack?:    string          // Error.stack, react/unhandledrejection source
  requestId?:string          // 后端 request_id, 前端生成 fallback
}
```

---

### A.2 FeedbackBundle — 诊断包

用户点击"复制诊断"时动态构建，不是持久化对象。

| 字段 | 类型 | 约束 |
|------|------|------|
| `app` | `string` | 固定值 `"AIGC Media Hub"` |
| `version` | `string` | `__APP_VERSION__` 全局常量（编译时从 `package.json` 注入） |
| `generated_at` | `string` (ISO 8601) | `new Date().toISOString()`，构建时生成 |
| `incident_count` | `number` | `recentIncidents.length`，构建时快照 |
| `incidents` | `FeedbackIncident[]` | `recentIncidents` 的只读副本（`slice()`），最多 20 条 |

**三栏对照速查**：

```
FeedbackBundle {
  app:            "AIGC Media Hub"   // 硬编码常量
  version:        __APP_VERSION__    // vite define 编译时注入
  generated_at:   ISO 8601           // buildFeedbackBundle() 时生成
  incident_count: number             // recentIncidents.length 快照
  incidents:      FeedbackIncident[] // slice() 副本, max 20
}
```

---

## B. 环形缓冲语义

### B.1 recentIncidents — 事故环形缓冲

| 属性 | 值 | 说明 |
|------|-----|------|
| 存储方式 | `FeedbackIncident[]` (内存数组) | 模块级私有变量，不可被外部直接修改 |
| 容量上限 | **20 条** | I1 不变量 |
| 淘汰策略 | **FIFO** | 第 21 条写入时 `shift()` 移除最早一条 |
| 写入操作 | `recordIncident(incident)` | O(1)，自动附加 `timestamp`，自动 FIFO 淘汰 |
| 读取操作 | `peekRecentIncidents()` | 返回 `readonly FeedbackIncident[]`（`slice()` 副本） |
| 性能预算 | 写入 < 1ms, 诊断包生成 < 5ms | O(n), n ≤ 20 |

### B.2 recentShown — 去重 Map

| 属性 | 值 | 说明 |
|------|-----|------|
| 类型 | `Map<string, number>` | key = 去重标识, value = 最近展示时间戳 |
| key 格式 | `` `${method}:${url}:${status}` `` | 例: `"GET:/api/v1/assets:503"` |
| 去重窗口 | **3000ms** | 相同 key 在 3 秒内只弹一次 toast（事故仍记录） |
| Map 上限 | **50 条** | 防止极端情况下无限增长 |
| GC 策略 | 异步清理 > 5000ms 的条目 | 每次弹出 toast 后触发 |
| silent 模式 | 不更新 Map | `options.silent === true` → 只记录事故，不弹 toast，不更新 Map |

---

## C. 注入协议

### C.1 ApiClientConfig.onApiError — 错误回调注入

这是本次 change 的核心架构契约：通过**回调注入模式**解耦 ApiClient 与 feedback 模块。

#### 类型定义

```typescript
export interface ApiClientConfig {
  baseUrl: string;
  timeout: number;
  pluginId?: string | null;
  onApiError?: (                          // 新增字段
    error: ApiRequestError,
    ctx: { method: string; url: string }
  ) => void;
}
```

#### 注入点

| 项目 | 说明 |
|------|------|
| 注入位置 | `main.tsx` 应用启动时 |
| 注入值 | `onApiError: reportApiError`（从 `src/support/feedbackNotifier.ts` 导入） |
| 注入时机 | `new ApiClient({ onApiError: reportApiError })` 构造时 |
| 默认行为 | `onApiError` 为 `undefined` → ApiClient 不执行任何诊断逻辑 |

#### 行为契约

| # | 规则 | 说明 |
|---|------|------|
| 1 | **调用时序** | 在 `ApiClient.request()` 的 catch 块中、`throw` 之前调用 |
| 2 | **调用条件** | 仅当 `onApiError !== undefined` 且错误为 `ApiRequestError` 实例时 |
| 3 | **不吞异常** | `onApiError` 调用后继续 `throw apiError`，不影响现有错误传播链 |
| 4 | **零循环依赖** | ApiClient 不 import feedback 模块；feedback 模块通过注入回调接入 |
| 5 | **可测试性** | 测试时不注入 `onApiError`，行为完全不变；注入 mock 可验证调用 |
| 6 | **幂等性** | `onApiError` 可被调用多次（每次 API 错误触发一次），由 feedbackNotifier 内部去重控制通知频率 |

#### 调用时序图

```
ApiClient.request() catch 块:
  1. 捕获原始 error
  2. 转换为 ApiRequestError（已有逻辑）
  3. if (this.config.onApiError) {
       this.config.onApiError(apiError, { method, url: path })
     }
  4. throw apiError
```

#### 边界条件

| 场景 | 行为 |
|------|------|
| `onApiError` 未注入（undefined） | ApiClient 行为不变，无诊断反馈 |
| `onApiError` 注入但回调抛出异常 | 不应影响 ApiClient 的错误传播（try/catch 包裹回调调用，console.warn 记录） |
| 同一请求多次错误（重试场景） | 每次 catch 都调用，去重由 feedbackNotifier 内部处理 |
| SSE/EventSource 错误 | 不触发 onApiError（EventSource 不走 request() 方法） |

---

### C.2 版本注入契约

| 项目 | 说明 |
|------|------|
| 全局常量 | `__APP_VERSION__` |
| 注入方式 | `vite.config.ts` 中 `define: { __APP_VERSION__: JSON.stringify(pkg.version) }` |
| 类型声明 | `src/vite-env.d.ts` 中 `declare const __APP_VERSION__: string` |
| 注入时机 | Vite 编译时替换为字符串字面量 |
| 消费者 | `feedback.ts` 中 `const APP_VERSION = __APP_VERSION__` |
| 运行时成本 | 零（编译时常量折叠） |

---

## D. 组件接口

### D.1 ErrorBoundaryProps — React ErrorBoundary Props 契约

```typescript
interface ErrorBoundaryProps {
  /** 自定义 fallback UI。不传则使用默认 ErrorFallback */
  fallback?: React.ReactNode;

  /** 重试回调。路由级: reset key → 重新挂载；全局: window.location.reload() */
  onReset?: () => void;

  /** 被包裹的子组件 */
  children: React.ReactNode;
}
```

| 字段 | 类型 | 约束 |
|------|------|------|
| `fallback` | `React.ReactNode \| undefined` | 可选；默认渲染 `<ErrorFallback />` 或 `<GlobalErrorFallback />` |
| `onReset` | `() => void \| undefined` | 可选；路由级通过 key prop 变化触发重新挂载；全局兜底调用 `window.location.reload()` |
| `children` | `React.ReactNode` | 必填；ErrorBoundary 包裹的子树 |

#### 两层架构

| 层级 | 包裹位置 | fallback | onReset |
|------|----------|----------|---------|
| **路由级** | 每个 `<Route>` 的 `element` 中 | `<ErrorFallback />`（含 Sidebar/TitleBar） | reset key → 重新挂载路由组件 |
| **全局兜底** | `main.tsx` 中包裹 `<App />` | `<GlobalErrorFallback />`（全屏居中，无 Sidebar） | `window.location.reload()` |

#### ErrorBoundary 内部行为

| 生命周期 | 行为 |
|----------|------|
| `getDerivedStateFromError` | 设置 `{ hasError: true, error }` |
| `componentDidCatch(error, errorInfo)` | ① 调用 `reportReactError(error, errorInfo.componentStack)` → ② 写入 recentIncidents → ③ 弹出 toast.error "界面运行异常" |
| `componentDidCatch` 异常保护 | try/catch 包裹 → 异常时 console.warn，不阻断 fallback 渲染 |

---

## E. 诊断包序列化格式契约

### E.1 serializeBundleToText() 输出格式

```
函数签名: serializeBundleToText(bundle: FeedbackBundle): string
```

**固定输出格式**（Markdown，字段顺序不可变）：

```markdown
{app} v{version} 诊断包
生成时间: {generated_at}
事故数: {incident_count}

## [{LEVEL}] {timestamp} — {source}
请求: {method} {url}              ← 仅 source='api' 时显示此行
状态码: {status} HTTP             ← 仅 status > 0 时显示
错误码: {code}                    ← 始终显示
请求ID: {requestId}               ← 始终显示
消息: {message}                   ← 始终显示
详情: {details}                   ← 仅存在 details 时显示（422 校验错误场景）
```

**字段顺序**：严格按照上表。每两条事故之间空一行。事故按 `timestamp` 升序排列（最早在前）。

**输出示例**（对应 Spec §8.1）：

```markdown
AIGC Media Hub v3.0.0 诊断包
生成时间: 2026-07-06T14:30:00.000Z
事故数: 2

## [ERROR] 2026-07-06T14:29:55.000Z — api
请求: GET /api/v1/assets
状态码: 503 HTTP
错误码: 0
请求ID: uuid-abc123
消息: HTTP 503

## [WARNING] 2026-07-06T14:29:58.000Z — api
请求: POST /api/v1/tags
状态码: 422
错误码: 422
请求ID: uuid-def456
消息: 请求参数校验失败
详情: [{"field":"name","message":"名称不能为空","type":"validation_error"}]
```

**I3 敏感信息白名单约束**：序列化时仅输出 I3 白名单字段（见 validation-rules.md），禁止包含 token/password/key/secret/authorization/api_key/credentials/Cookie/认证 header/完整请求 body。

---

## F. 后端强化契约

### F.1 handle_json_rejection() — JsonRejection Handler

**函数签名**：

```rust
/// 将 Axum JsonRejection 转换为 422 响应 + 字段级详情
pub fn handle_json_rejection(
    rejection: axum::extract::rejection::JsonRejection
) -> axum::response::Response
```

**输入**：Axum 框架在 JSON 提取失败时产生的 `JsonRejection` 实例。

**输出**：HTTP 422 响应，响应体格式：

```json
{
  "success": false,
  "error": {
    "code": 422,
    "severity": "error",
    "message": "请求参数校验失败"
  },
  "details": [
    {
      "field": null,
      "message": "<detail_message>",
      "type": "<detail_type>"
    }
  ],
  "request_id": "<uuid-v4>"
}
```

**JsonRejection → details 映射表**：

| JsonRejection variant | `details.type` | `details.message` |
|----------------------|----------------|-------------------|
| `JsonDataError` | `"json_syntax_error"` | `"JSON 语法错误: {err}"` |
| `JsonSyntaxError` | `"json_syntax_error"` | `"JSON 语法错误: {err}"` |
| `MissingJsonContentType` | `"content_type_error"` | `"缺少 Content-Type: application/json"` |
| `BytesRejection` | `"body_too_large"` | `"请求体过大"` |
| 其他（fallback） | `"validation_error"` | `rejection.to_string()` |

**约束**：

| # | 规则 |
|---|------|
| 1 | `details[].field` 始终为 `null`（JsonRejection 不提供具体字段名） |
| 2 | `request_id` 每次调用生成新 UUID v4 |
| 3 | 响应 `Content-Type: application/json` |
| 4 | 不暴露内部 Rust panic 信息 |

### F.2 Router 注册方式契约

**注册位置**：`src-tauri/src/api/mod.rs` 或 `src-tauri/src/main.rs`

**注册方式（推荐）**：Axum Router fallback

```rust
// 方式 A: Router::fallback（推荐）
let app = Router::new()
    // ... 其他路由 ...
    .fallback(handle_json_rejection);

// 方式 B: route_layer middleware
let app = Router::new()
    // ... 其他路由 ...
    .route_layer(axum::middleware::from_fn(handle_rejection_middleware));
```

**约束**：

| # | 规则 |
|---|------|
| 1 | 不影响现有路由（仅捕获未匹配的 rejection） |
| 2 | 不修改 `AppError` 枚举定义 |
| 3 | 与现有 `AppError::IntoResponse` 共存 |
| 4 | `handle_json_rejection` 为纯函数，可独立单元测试 |

---

## G. 模块职责边界

```
src/support/feedback.ts           — 纯数据层：类型定义 + 环形缓冲 + 诊断包构建/序列化
                                    无 DOM 依赖、无 React 依赖、无 side-effect
src/support/feedbackNotifier.ts   — 行为层：归一化 + 通知 + 全局捕获安装
                                    依赖: feedback.ts + sonner + ApiRequestError
src/components/ErrorBoundary.tsx  — 视图层：React Class Component Error Boundary + Fallback UI
                                    依赖: feedbackNotifier.ts (reportReactError)
src-tauri/src/utils/error.rs      — 后端增强：handle_json_rejection() 函数
                                    依赖: axum + serde_json + uuid
```

**依赖关系图**：

```
feedback.ts (无依赖)
    ↑
feedbackNotifier.ts (依赖 feedback.ts)
    ↑                    ↑
    │                    │
ErrorBoundary.tsx    ApiClient (通过 onApiError 注入)
```

> **关键**：ApiClient 不直接 import feedback 模块。通过 `ApiClientConfig.onApiError` 回调注入，由 `main.tsx` 在启动时桥接。

---

## H. 错误归一化管道（数据流契约）

```
触发源                       归一化                    记录                通知
───────                     ──────                   ────               ────

ApiClient catch          normalizeApiError()     recordIncident()    去重检查
  → ApiRequestError        ├─ status=0 +           → recentIncidents    ├─ 相同 key
     ↓                       requestId=           (FIFO, max 20)       │  在 3s 内
  onApiError()               "timeout"                                  │  → 跳过
     ↓                       → level="warning"                         │
  reportApiError()           → "请求超时..."                            ├─ 新 key 或
     ↓                     ├─ status=0 +                               │  超过 3s
  (含 method, url)           requestId=                                │  → 弹 toast
     ↓                       "network-error"                           │
                             → level="error"                           └─ sonner
React ErrorBoundary          → "无法连接后端..."                          toast.error/
  componentDidCatch        ├─ status ≥ 500                               toast.warning
     ↓                       → level="error"                             + "复制诊断"
  reportReactError()         → error.message                             action
     ↓                     ├─ status ≥ 400
  (含 error,                  (4xx)
  componentStack)             → level="warning"
                              → error.message

window.onerror
  → reportReactError()

window.unhandledrejection
  → reportUnhandledRejection()
```

---

## I. 类型依赖图

```
ApiRequestError (src/shared/types/common.ts)  ← 已有，不可变
    ↓
FeedbackIncident (src/support/feedback.ts)    ← 新增
    ↓
FeedbackBundle (src/support/feedback.ts)      ← 新增
    ↓
serializeBundleToText() → string              ← 新增

ApiClientConfig (src/shared/api-client.ts)    ← 增强：+onApiError
    ↓ (注入)
reportApiError (src/support/feedbackNotifier.ts) ← 新增

AppError (src-tauri/src/utils/error.rs)       ← 增强：+handle_json_rejection
```

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 领域模型 + 注入协议 + 组件接口 + 序列化格式 + 后端强化契约 |
