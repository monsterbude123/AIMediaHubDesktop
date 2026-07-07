# C0: Diagnostic Feedback System

> **Capability**: 统一异常诊断与反馈机制 — 前端全局错误捕获 + 事故环形缓冲 + 诊断包 + 后端校验错误增强
> **依赖**: 01-scaffold-foundation（AppError, ApiResponse, ApiClient, sonner）
> **产出**: `src/support/feedback.ts` + `src/support/feedbackNotifier.ts` + `src/components/ErrorBoundary.tsx` + `src-tauri/src/utils/error.rs` 增强

---

## 1. 数据结构

### 1.1 FeedbackIncident（事故记录）

```typescript
interface FeedbackIncident {
  timestamp: string        // ISO 8601 时间戳
  level: 'error' | 'warning' | 'info'
  source: 'api' | 'react' | 'unhandledrejection' | 'manual'
  method?: string          // HTTP 方法（api 来源）
  url?: string             // 请求 URL（api 来源）
  status?: number          // HTTP 状态码
  code?: number            // 后端错误码
  message: string          // 用户可读消息
  stack?: string           // 原始错误堆栈
  requestId?: string       // 后端返回的 request_id
}
```

### 1.2 FeedbackBundle（诊断包）

```typescript
interface FeedbackBundle {
  app: string              // "AIGC Media Hub"
  version: string          // 应用版本号
  generated_at: string     // ISO 8601 时间戳
  incident_count: number   // 事故总数
  incidents: FeedbackIncident[]  // 事故列表（最近 ≤ 20 条）
}
```

### 1.3 环形缓冲

- **存储方式**：内存数组 `recentIncidents: FeedbackIncident[]`
- **容量上限**：20 条
- **淘汰策略**：FIFO（第 21 条写入时 shift 最早一条）
- **去重 Map**：`recentShown: Map<string, number>`，key = `${method}:${url}:${status}`，value = 最近展示时间戳

---

## 2. BDD Scenarios

### Scenario 1: API 错误自动通知 + 复制诊断

```
Given 用户在前端页面上操作（如浏览 Gallery）
When  某 API 调用返回 500 Internal Server Error
      ApiClient.request() 抛出 ApiRequestError { code: 100001, severity: "critical", status: 500, requestId: "uuid-x" }
And   reportApiError() 被调用
Then  系统执行归一化：判断为 HTTP 错误（有 status=500）
And   事故写入 recentIncidents（level="error", source="api", method="GET", url="/api/v1/assets", status=500, code=100001）
And   去重检查通过（该 GET:/api/v1/assets:500 首次出现）→ 弹出 sonner toast
And   toast 类型为 toast.error，标题"请求失败"
And   toast 内容包含 HTTP 方法、URL 路径、错误消息
And   toast 底部包含"复制诊断"按钮（action）
When  用户点击"复制诊断"
Then  系统调用 buildFeedbackBundle() 生成 FeedbackBundle
And   调用 serializeBundleToText() 序列化为 Markdown 文本
And   通过 navigator.clipboard.writeText() 写入剪贴板
And   toast 显示"已复制到剪贴板"
```

### Scenario 2: 去重 — 3 秒窗口内相同错误只弹一次

```
Given 用户打开某个页面
When   GET /api/v1/assets 返回 503
      → reportApiError() → toast 弹出"请求失败"
And   500ms 后，同一接口再次被调用，又返回 503
When   reportApiError() 被再次调用
Then  去重检查：recentShown.get("GET:/api/v1/assets:503") 距今 < 3000ms
And   跳过 toast 通知（不弹出第二条）
And   事故仍然写入 recentIncidents（两条事故都记录）
And   recentIncidents 现在有 2 条，但只弹了 1 次 toast
```

### Scenario 3: 网络不可达错误归一化

```
Given 后端服务未启动
When   前端发起 GET /api/v1/health
And    fetch 抛出 TypeError: "Failed to fetch"（网络不可达）
And    ApiClient 捕获后抛出 ApiRequestError { code: 0, severity: "error", status: 0, requestId: "network-error" }
When   normalizeApiError() 被调用
Then  判定为网络错误（status === 0 + 非 AbortError）
And   归一化消息 → "无法连接后端服务，请确认后端已启动"
And   toast 类型为 toast.error
And   去重 key 使用 "GET:/api/v1/health:0"
```

### Scenario 4: 超时错误归一化

```
Given 后端响应超过 30 秒
When   前端发起 GET /api/v1/assets/scan/status
And    ApiClient AbortController 触发，抛出 ApiRequestError { code: 0, status: 0, requestId: "timeout" }
When   normalizeApiError() 被调用
Then  判定为超时（requestId === "timeout"）
And   归一化消息 → "请求超时，请检查网络或稍后重试"
And   toast 类型为 toast.warning
```

### Scenario 5: React ErrorBoundary 捕获组件渲染错误

```
Given 用户正在浏览某个页面
When   React 组件渲染时抛出异常（如 null 引用）
And   ErrorBoundary 包裹层捕获到该错误
Then  系统调用 reportReactError(error, componentInfo)
And   事故写入 recentIncidents（level="error", source="react", stack=error.stack）
And   弹出 toast.error "界面运行异常"
And   ErrorBoundary 渲染 fallback UI（保持应用可用，不白屏）
```

### Scenario 6: 未处理 Promise 拒绝捕获

```
Given 某个异步操作抛出未处理的 Promise 拒绝
When   window.unhandledrejection 事件触发
And   监听器 reportUnhandledRejection(reason) 被调用
Then  事故写入 recentIncidents（level="error", source="unhandledrejection"）
And   弹出 toast.error "未处理的异步错误"
And   事故记录包含堆栈信息（若有）
```

### Scenario 7: 环形缓冲淘汰 — 第 21 条挤掉第 1 条

```
Given recentIncidents 已有 20 条事故记录
     第 1 条时间戳最早，第 20 条最新
When  第 21 条事故被写入
Then  recentIncidents 保持 20 条
And   原第 1 条（最旧）被移除
And   新事故（第 21 条）在数组末尾
And   buildFeedbackBundle() 返回 incident_count=20
```

### Scenario 8: 后端 Axum JSON 校验错误 → 422 + 字段详情

```
Given 前端发起 POST /api/v1/tags { name: "" }（name 为必填非空字段）
When   Axum 解析 JSON 时发现 field "name" 校验失败
And   JsonRejection 被 error_handler 捕获
Then  返回 HTTP 422 Unprocessable Entity
And   响应体包含字段级详情：
     {
       "success": false,
       "error": {
         "code": 422,
         "severity": "error",
         "message": "请求参数校验失败"
       },
       "details": [
         { "field": "name", "message": "名称不能为空", "type": "validation_error" }
       ],
       "request_id": "uuid-..."
     }
And   前端收到 422 后 normalizeApiError 提取 details 加入事故记录
```

### Scenario 9: 隐式错误记录（silent 模式）

```
Given 调用方希望静默记录错误（如后台轮询健康状况），不弹 toast
When  调用 reportApiError(error, { silent: true })
Then  事故仍写入 recentIncidents
And   不弹出 toast 通知
And   不更新 recentShown 去重 Map（因为没弹出过通知）
```

---

## 3. Invariants

### I1: 环形缓冲永不超限

```
recentIncidents.length ≤ 20
第 21 条写入 → 自动 shift() 移除最旧条目
写入操作 O(1)，不随历史增长
```

**验证方式**：单元测试连续写入 50 条 → 断言 length === 20 + 最旧条目已被移除。

### I2: 去重窗口严格执行

```
条件: same key (method:url:status) + 距上次弹出 < 3000ms
动作: 跳过 toast 通知（事故仍记录）
清理由: 每次弹出 toast 后异步 GC，清除距今 > 5000ms 的条目
Map 上限: 50 条（防止极端情况下无限增长）
```

### I3: 诊断包绝不包含敏感信息

```
诊断包字段清单（白名单）：
  ✅ app, version, generated_at, incident_count
  ✅ incident.timestamp, level, source, method, url, status, code, message, stack, requestId
  ❌ 禁止包含: token, password, key, secret, authorization, api_key, credentials
  ❌ 禁止包含: 完整的请求 body（可能含敏感参数）
  ❌ 禁止包含: Cookie 或认证 header
```

**验证方式**：代码审查 + 集成测试中 mock 含 token 的错误响应 → 断言序列化文本不含 token。

### I4: 后端 500 不泄露内部信息

```
AppError::Info { message: "内部调试信息" } → HTTP 500
  响应体 message → "Internal server error"（固定，不暴露 message）
AppError::Critical { message: "DB connection failed" } → HTTP 500
  响应体 message → "DB connection failed"（Critical 级别消息可暴露，是可恢复场景）
未被 AppError 包裹的 panic → Axum 默认处理 + 日志记录完整堆栈
  响应体 message → "Internal server error"
```

### I5: ErrorBoundary 不阻断应用可用性

```
ErrorBoundary 只包裹路由层面（非整个 React 树）
单个路由组件崩溃 → 该路由显示 fallback，导航及其他路由可用
全局 wrap（可选）→ 兜底捕获未被路由级 ErrorBoundary 覆盖的错误
```

---

## 4. E2E Scenarios

### E2E-1: 端到端 API 错误 → 通知 → 复制诊断

```
1. 启动完整应用（前端 + Rust 后端）
2. 操作任意功能触发 API 调用
3. 模拟后端返回 503（如关闭后端服务）
4. ✅ 前端弹出 toast.error，标题"请求失败"
5. ✅ toast 包含 URL 路径和状态码
6. 点击 toast 上的"复制诊断"按钮
7. ✅ 剪贴板内容符合诊断包文本格式（含 app/version/time/incidents）
8. 粘贴到文本编辑器验证
```

### E2E-2: 组件异常 → ErrorBoundary → fallback

```
1. 启动完整应用
2. 访存修改某组件，使其 render 时 throw new Error("mock crash")
3. 导航到该组件对应的路由
4. ✅ ErrorBoundary 捕获错误，渲染 fallback UI
5. ✅ toast.error "界面运行异常" 弹出
6. ✅ 其他路由仍然可用（导航到其他页面正常）
```

### E2E-3: 去重行为验证

```
1. 启动完整应用
2. 在控制台连续 2 次触发同一 API 调用（均返回同一错误）
3. ✅ 仅弹出 1 次 toast
4. 等待 3 秒后再次触发
5. ✅ 弹出第 2 次 toast
```

---

## 5. 前端 API 设计

### 5.1 feedback.ts — 事故缓冲 + 诊断包

```typescript
// 记录事故（自动附加 timestamp）
function recordIncident(incident: Omit<FeedbackIncident, 'timestamp'>): FeedbackIncident

// 查看近期事故（返回只读副本）
function peekRecentIncidents(): readonly FeedbackIncident[]

// 生成诊断包
function buildFeedbackBundle(appVersion: string): FeedbackBundle

// 序列化诊断包为 Markdown 文本
function serializeBundleToText(bundle: FeedbackBundle): string
```

### 5.2 feedbackNotifier.ts — 通知器 + 归一化

```typescript
// API 错误归一化 + 记录 + 通知
function reportApiError(
  error: unknown,
  options?: { silent?: boolean; method?: string; url?: string }
): FeedbackIncident

// React 组件错误
function reportReactError(error: unknown, componentInfo?: string): FeedbackIncident

// 未处理 Promise 拒绝
function reportUnhandledRejection(reason: unknown): void

// 安装全局错误捕获
function installGlobalErrorCapture(): void
```

### 5.3 ErrorBoundary.tsx — React 错误边界

```tsx
// 路由级 ErrorBoundary（包裹每个路由页面，隔离崩溃影响面）
<ErrorBoundary fallback={<ErrorFallback />}>
  <RouteComponent />
</ErrorBoundary>

// 全局兜底 ErrorBoundary（main.tsx 中包裹 <App />，捕获 Layout 层级错误）
<ErrorBoundary fallback={<GlobalErrorFallback />}>
  <App />
</ErrorBoundary>

// ErrorFallback 组件：
//   - 显示"页面遇到问题"提示
//   - "复制诊断"按钮
//   - "重试"按钮（重置 key，重新挂载路由组件）
```

---

## 6. 后端 API 设计

### 6.1 无新增 API 端点

诊断反馈系统不增加新的 HTTP 端点。异常通过现有响应的 `error` 字段传递，前端 `reportApiError` 统一处理。

### 6.2 error.rs 增强 — Axum 校验错误处理

```rust
// 新增：为 Axum State 注入 JsonRejection 处理
// 在 main.rs 或 api/mod.rs 中注册全局 fallback：
// .layer(axum::Extension(json_rejection_handler))

// 或者使用 Axum 的 rejection extractor pattern：
// 在 router 层捕获 MethodNotAllowed / JsonRejection / PathRejection
fn handle_rejection(rejection: axum::extract::rejection::JsonRejection) -> Response {
    let body = serde_json::json!({
        "success": false,
        "error": {
            "code": 422,
            "severity": "error",
            "message": "请求参数校验失败",
        },
        "details": format_json_rejection_details(&rejection),
        "request_id": Uuid::new_v4().to_string(),
    });
    (StatusCode::UNPROCESSABLE_ENTITY, axum::Json(body)).into_response()
}
```

**JsonRejection → details 映射**：

| JsonRejection variant | details.type | details.message |
|----------------------|-------------|-----------------|
| `JsonDataError` | `json_syntax_error` | "JSON 语法错误: {err}" |
| `JsonSyntaxError` | `json_syntax_error` | "JSON 语法错误: {err}" |
| `MissingJsonContentType` | `content_type_error` | "缺少 Content-Type: application/json" |
| `BytesRejection` | `body_too_large` | "请求体过大" |

---

## 7. 错误归一化管道

### 7.1 ApiClient → reportApiError 完整链路

```
ApiClient.request() 抛出 ApiRequestError
  │
  └── [ApiClient 响应拦截器] 自动触发
        │
        ├── 检查 error.config.silentGlobalFeedback
        │     ├── true → 返回 error（仅记录事故，不弹通知）
        │     └── false/undefined → 继续
        │
        └── reportApiError(error, { method, url })
        │
        └── 调用方也可手动 reportApiError(error, { silent: true }) 仅记录、不重复通知
        │
        ├── normalizeApiError(error)
        │     ├── error.status === 0 && error.requestId === "timeout"
        │     │     → { level: "warning", message: "请求超时，请检查网络或稍后重试" }
        │     ├── error.status === 0 && error.requestId === "network-error"
        │     │     → { level: "error", message: "无法连接后端服务，请确认后端已启动" }
        │     └── error.status >= 400
        │           → { level: status >= 500 ? "error" : "warning", message: error.message }
        │
        ├── recordIncident(normalized)
        │
        ├── 去重检查: recentShown.get(`${method}:${url}:${status}`) vs Date.now()
        │     ├── 距今 < 3000ms → 跳过通知
        │     └── 距今 ≥ 3000ms → 继续
        │
        └── 弹出 sonner toast
              ├── level === "error" → toast.error("请求失败", { description, action })
              ├── level === "warning" → toast.warning("操作未完成", { description, action })
              └── action → { label: "复制诊断", onClick: handleCopyDiagnostic }
```

---

## 8. 诊断包文本格式

### 8.1 输出示例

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

---

## 9. 模块文件清单

| 文件 | 语言 | 职责 |
|------|------|------|
| `src/support/feedback.ts` | TypeScript | FeedbackIncident / FeedbackBundle 类型 + ring buffer + build/serialize |
| `src/support/feedbackNotifier.ts` | TypeScript | normalizeApiError + reportApiError + reportReactError + reportUnhandledRejection + installGlobalErrorCapture |
| `src/components/ErrorBoundary.tsx` | TSX | React ErrorBoundary + ErrorFallback 组件 |
| `src-tauri/src/utils/error.rs` | Rust | 增强：JsonRejection handler → 422 + field details |
| `src/support/__tests__/feedback.test.ts` | TypeScript | ring buffer / dedup / buildBundle 单元测试 |
| `src/support/__tests__/feedbackNotifier.test.ts` | TypeScript | normalizeApiError / silent / toast 调用 单元测试 |

---

## 10. Out of Scope

- 诊断包持久化（localStorage）— 应用重启清空
- 诊断包自动上报到后端 — 仅用户主动复制
- 远程日志服务（Sentry / LogRocket）集成
- 用户身份关联 — 不记录用户 ID / 会话
- 自动重试机制 — API 失败后不受理自动重试
- 后端事故收集 API — 事故仅存前端内存
- 事故聚合通知（多条并发错误合并为一条）
- 诊断包导出为 JSON 文件（替代剪贴板）

---

## 11. 依赖与约束

### 11.1 依赖

| 依赖 | 类型 | 说明 |
|------|------|------|
| `ApiRequestError` (src/shared/types/common.ts) | 已有 | 错误类型 |
| `ApiClient` (src/shared/api-client.ts) | 已有 | fetch 封装 |
| `sonner` | 已有 | Toast 通知组件 |
| `AppError` (src-tauri/src/utils/error.rs) | 已有 | 统一错误枚举 |
| `ApiResponse<T>` (src-tauri/src/models/common.rs) | 已有 | 统一响应模型 |
| `package.json` version | 已有 | 诊断包"版本"字段来源 |

### 11.2 约束

- **离线优先**：不依赖外部服务（Sentry 等）
- **隐私保护**：不自动上报任何数据
- **性能预算**：事故记录 < 1ms（O(1)），诊断包生成 < 5ms（O(n), n ≤ 20）
- **无新 npm 依赖**：复用 sonner，不引入额外通知库
- **版本注入**：`vite.config.ts` 中添加 `define: { __APP_VERSION__: JSON.stringify(pkg.version) }`，`feedback.ts` 中 `const APP_VERSION = __APP_VERSION__` 引用

---

## 12. 测试覆盖要求

### 12.1 feedback.test.ts

| # | 测试用例 | 覆盖内容 |
|---|---------|---------|
| 1 | `recordIncident` 正常写入 | 写入后 incident 在缓冲中 |
| 2 | 环形缓冲淘汰（写入 21 条） | length=20，最旧被移除 |
| 3 | `buildFeedbackBundle` 结构验证 | app/version/generated_at/incident_count/incidents 字段齐全 |
| 4 | `serializeBundleToText` 格式 | 输出含 app 名、版本、事故数、事故详情 |
| 5 | `peekRecentIncidents` 返回只读副本 | 修改副本不影响原数组 |

### 12.2 feedbackNotifier.test.ts

| # | 测试用例 | 覆盖内容 |
|---|---------|---------|
| 1 | `normalizeApiError` 网络错误 | status=0 + requestId="network-error" → 归一化消息 |
| 2 | `normalizeApiError` 超时 | status=0 + requestId="timeout" → 归一化消息 |
| 3 | `normalizeApiError` HTTP 5xx | status=503 → level="error" |
| 4 | `normalizeApiError` HTTP 4xx | status=422 → level="warning" |
| 5 | 去重行为（相同 key 在 3 秒内） | 第 2 次跳过 toast |
| 6 | 去重过期（相同 key 超过 3 秒） | 第 2 次弹出 toast |
| 7 | silent 模式 | 事故记录 + 不弹 toast + 不更新 dedup map |
| 8 | `reportReactError` | 事故 source="react" + stack 存在 |

### 12.3 后端 error.rs 补充测试

| # | 测试用例 | 覆盖内容 |
|---|---------|---------|
| 1 | JsonRejection → 422 + field details | 错误 JSON → 422 + details 数组 |
| 2 | MissingJsonContentType → 422 | 缺失 Content-Type → 422 + type="content_type_error" |

---

## 13. 里程碑

| 阶段 | 交付物 | 状态 |
|------|--------|------|
| Proposal | proposal.md | ✅ 已完成 |
| Spec | spec.md（本文件） | ⏳ 撰写中 |
| Contract | contracts/ | ❌ N/A（无新 API 端点） |
| Plan | design.md + tasks.md | ❌ 待 planner |
| Code | 源码 + 测试 | ❌ 待 implementer |
| Review | acceptance-scorecard | ❌ 待 reviewer |

---

## 14. 审核记录

| 日期 | 审核人 | 意见 | 状态 |
|------|--------|------|------|
| 2026-07-06 | AI Assistant | 初稿 — 基于 ShuXia 参考 spec 适配 React + Rust 技术栈 | Draft |

---

## 已确认的设计决策

| # | 决策 | 选择 | 核心理由 |
|---|------|------|---------|
| 1 | ErrorBoundary 粒度 | **路由级 + 全局兜底** | React ErrorBoundary 崩溃会卸载子树；路由级隔离限制影响面，全局兜底捕获 Layout 层级错误 |
| 2 | `reportApiError` 装载位置 | **ApiClient 响应拦截器内自动触发** | 与原始 ShuXia 设计一致（axios 拦截器 → reportApiError）；调用方通过 `silent: true` opt-out，默认零成本。ApiClient 已有拦截器架构，增量成本低 |
| 3 | 版本号来源 | **Vite `define` 编译时注入 `package.json`** | `package.json` 是唯一真相源，`define: { __APP_VERSION__: JSON.stringify(pkg.version) }` 编译时注入，零运行时成本，版本与 npm 永远同步 |
