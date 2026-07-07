# Design: 07-diagnostic-feedback

> **Change**: 07-diagnostic-feedback | **阶段**: Plan  
> **日期**: 2026-07-06 | **Capability**: C0 — Diagnostic Feedback System  
> **依赖**: 01-scaffold-foundation（AppError, ApiResponse, ApiClient, sonner）  
> **Contracts**: N/A（无新 API 端点）

---

## 1. 架构概览

```
┌─────────────────────────────────────────────────────────────────┐
│                     Frontend (React 19)                          │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  ErrorBoundary (src/components/ErrorBoundary.tsx)       │    │
│  │  ┌──────────────┐  ┌──────────────┐                     │    │
│  │  │ 路由级包裹    │  │ 全局兜底      │                     │    │
│  │  │ (每个 Route)  │  │ (main.tsx)   │                     │    │
│  │  └──────┬───────┘  └──────┬───────┘                     │    │
│  │         │                 │                              │    │
│  │         └────────┬────────┘                              │    │
│  │                  │ onError → reportReactError()          │    │
│  └──────────────────┼──────────────────────────────────────┘    │
│                     │                                            │
│  ┌──────────────────┼──────────────────────────────────────┐    │
│  │  feedbackNotifier.ts (src/support/feedbackNotifier.ts)  │    │
│  │                                                          │    │
│  │  installGlobalErrorCapture()                             │    │
│  │    ├── window.onerror ─────→ reportReactError()         │    │
│  │    └── unhandledrejection ─→ reportUnhandledRejection() │    │
│  │                                                          │    │
│  │  reportApiError(error, opts?)                            │    │
│  │    ├── normalizeApiError(error) → 三类归一化              │    │
│  │    ├── recordIncident(normalized) → feedback.ts          │    │
│  │    ├── 去重检查 (recentShown Map)                         │    │
│  │    └── toast (sonner) + "复制诊断" action                │    │
│  └──────────────────┬──────────────────────────────────────┘    │
│                     │                                            │
│  ┌──────────────────┼──────────────────────────────────────┐    │
│  │  feedback.ts (src/support/feedback.ts)                   │    │
│  │                                                          │    │
│  │  recentIncidents: FeedbackIncident[] (max 20, FIFO)     │    │
│  │  recentShown: Map<string, number> (max 50, 3s dedup)    │    │
│  │                                                          │    │
│  │  recordIncident() / peekRecentIncidents()                │    │
│  │  buildFeedbackBundle() / serializeBundleToText()         │    │
│  └──────────────────────────────────────────────────────────┘    │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐    │
│  │  ApiClient 响应拦截器（现有增强）                          │    │
│  │                                                          │    │
│  │  catch (ApiRequestError)                                  │    │
│  │    └── if (!silent) → reportApiError(error, {...})       │    │
│  └──────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                     Backend (Rust / Axum 0.8)                    │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐    │
│  │  error.rs 增强                                            │    │
│  │                                                          │    │
│  │  + handle_json_rejection(JsonRejection) → Response       │    │
│  │    ├── JsonDataError / JsonSyntaxError → 422             │    │
│  │    ├── MissingJsonContentType → 422                      │    │
│  │    └── BytesRejection → 422                              │    │
│  │                                                          │    │
│  │  响应格式:                                                │    │
│  │    { "success": false,                                   │    │
│  │      "error": { "code": 422, "severity": "error", ... }, │    │
│  │      "details": [{ "field": "...", "message": "...",     │    │
│  │                     "type": "validation_error" }],        │    │
│  │      "request_id": "uuid-..." }                          │    │
│  └──────────────────────────────────────────────────────────┘    │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐    │
│  │  main.rs / api/mod.rs 注册                                │    │
│  │  .route_layer(axum::middleware::from_fn(                  │    │
│  │      handle_rejection                                     │    │
│  │  )) 或 Router fallback                                   │    │
│  └──────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. 方案对比

### 2.1 错误归一化 + 通知策略

#### 方案 A：ApiClient 拦截器自动触发 + 全局去重（✅ 推荐）

**设计**：
- `ApiClient.request()` 的 catch 块中自动调用 `reportApiError(error, { method, url })`
- 调用方通过 `{ silent: true }` opt-out
- 去重逻辑在 `feedbackNotifier.ts` 中集中管理
- 默认零配置，所有 API 错误自动捕获

**优点**：
- 与 ShuXia 原始设计一致（axios 拦截器 → reportApiError）
- 默认覆盖所有 API 错误，无需调用方手动处理
- 渐进增强：现有代码无需改动
- ApiClient 已有完整错误处理链路，增量成本低

**缺点**：
- ApiClient 需新增对 feedbackNotifier 的依赖（模块级耦合）
- 测试时需要 mock reportApiError 以避免副作用

**复杂度**: 低 | **风险**: 低

---

#### 方案 B：调用方手动调用 reportApiError

**设计**：
- 不在 ApiClient 中自动触发
- 每个 API 调用的 catch 块中手动调用 `reportApiError(error)`
- 调用方完全控制何时通知、何时静默

**优点**：
- 零耦合：ApiClient 不依赖 feedback 模块
- 调用方完全控制通知策略
- 测试简单，无副作用

**缺点**：
- **容易遗漏**：新 API 调用可能忘记添加通知
- **代码冗余**：每个 catch 块都需要 `reportApiError(err)`
- 与 spec 设计意图不符（spec 明确要求 ApiClient 响应拦截器内自动触发）
- 不符合"默认零成本"原则

**复杂度**: 低 | **风险**: 中（遗漏风险）

---

#### 决策：选择方案 A

**理由**：
1. **Spec 对齐**：spec §7.1 明确设计为 "ApiClient 响应拦截器内自动触发"
2. **ShuXia 一致性**：与参考实现保持一致（axios 拦截器 → reportApiError）
3. **渐进增强**：现有 6 个页面/组件无需修改，自动获得诊断能力
4. **默认安全**：不会遗漏 API 错误，开发者无需记忆手动添加
5. **耦合可控**：仅增加一个 import + 一个函数调用，模块级耦合轻量

**风险缓解**：
- 测试时通过 `vi.mock('../support/feedbackNotifier')` 隔离
- 提供 `silent: true` 选项满足后台轮询等场景

---

### 2.2 ErrorBoundary 实现策略

#### 方案 A：React Class Component ErrorBoundary（✅ 推荐）

**设计**：
- 使用 React 标准的 `componentDidCatch` + `getDerivedStateFromError` 生命周期
- 两个层级：路由级（包裹每个 `<Route>`）+ 全局兜底（包裹 `<App>`）
- fallback UI 显示"页面遇到问题" + "复制诊断" + "重试"按钮

**优点**：
- React 官方推荐的错误边界实现方式
- `componentDidCatch` 可以获取 componentStack 信息
- 成熟稳定，React 16+ 原生支持
- 不需要第三方库

**缺点**：
- 必须使用 Class Component（React 暂无 Hook 版 Error Boundary）
- 无法捕获事件处理器中的异步错误（需配合 `window.onerror`）

**复杂度**: 低 | **风险**: 低

---

#### 方案 B：react-error-boundary 第三方库

**设计**：
- 使用 `react-error-boundary` npm 包
- 提供 `useErrorBoundary` Hook 和 `ErrorBoundary` 组件
- 内置 `onReset` / `resetKeys` / `FallbackComponent` props

**优点**：
- Hook 友好，API 更简洁
- 内置 reset 机制
- 社区维护，bug 修复及时

**缺点**：
- **违反约束**：spec 明确 "无新 npm 依赖"
- 增加 bundle 体积（~2KB gzipped）
- 对 React 19 兼容性需验证
- 额外的供应链依赖

**复杂度**: 低 | **风险**: 低（但违反约束）

---

#### 决策：选择方案 A

**理由**：
1. **零依赖**：符合 spec §11.2 "无新 npm 依赖"约束
2. **完全可控**：Class Component 实现简单（约 60 行），无黑盒行为
3. **React 原生**：`componentDidCatch` 可获取 componentStack，这是诊断包的关键信息
4. **业界标准**：React 官方文档推荐的错误边界模式

---

### 2.3 Axum JsonRejection → 422 实现策略

#### 方案 A：Axum Router fallback（✅ 推荐）

**设计**：
- 使用 `Router::fallback` 或 `.route_layer` 注册 rejection handler
- 通过 `axum::extract::rejection::JsonRejection` 类型匹配
- 在 `error.rs` 中新增 `handle_json_rejection()` 函数

**优点**：
- Axum 原生支持，不需要额外的 extractor/middleware
- 集中管理所有 rejection 类型
- 与现有 `AppError::IntoResponse` 模式一致
- 不影响现有路由

**缺点**：
- Router fallback 会捕获所有未匹配的 rejection（需精确类型判断）
- 可能需要同时在多个 Router 上注册

**复杂度**: 低 | **风险**: 低

---

#### 方案 B：Tower Middleware Layer

**设计**：
- 自定义 `Tower Layer` 在请求处理管道中拦截 rejection
- 在 middleware 中 match `JsonRejection` 并转换

**优点**：
- 全局一次性注册
- 与现有 Tower middleware（trace/timeout/cors）统一

**缺点**：
- Tower middleware 在 Axum 中的 rejection 处理不如 Router fallback 直观
- 需要手动实现 `Layer`/`Service` trait
- 过度设计：对于单个 rejection 类型，middleware 太重

**复杂度**: 中 | **风险**: 低

---

#### 决策：选择方案 A

**理由**：
1. **简洁**：直接在 `error.rs` 中新增函数 + Router 注册，约 30 行 Rust 代码
2. **一致性**：与现有 `AppError::IntoResponse` 同在 `error.rs` 中
3. **可测试**：纯函数，可直接单元测试
4. **Axum 最佳实践**：官方推荐使用 `Router::fallback` 处理 rejection

---

## 3. 推荐方案总览

| 子系统 | 选择 | 核心理由 |
|--------|------|----------|
| 错误归一化 + 通知 | **方案 A**: ApiClient 拦截器自动触发 | Spec 对齐 + 默认零成本 + 不遗漏 |
| ErrorBoundary | **方案 A**: React Class Component | 零依赖 + 完全可控 + componentStack 可用 |
| JsonRejection → 422 | **方案 A**: Router fallback | 简洁 + 一致性 + 可测试 |

---

## 4. 架构设计说明

### 4.1 模块职责

```
src/support/feedback.ts           — 纯数据层：类型定义 + 环形缓冲 + 诊断包构建/序列化
src/support/feedbackNotifier.ts   — 行为层：归一化 + 通知 + 全局捕获安装
src/components/ErrorBoundary.tsx  — 视图层：React Error Boundary + Fallback UI
src-tauri/src/utils/error.rs      — 后端增强：JsonRejection handler
```

### 4.2 数据流

```
┌─────────┐     ┌──────────────┐     ┌─────────────────┐
│ 触发源   │ ──→ │ 归一化/记录   │ ──→ │ 通知/诊断        │
└─────────┘     └──────────────┘     └─────────────────┘

触发源:
  ApiClient catch (ApiRequestError)  → reportApiError()
  React ErrorBoundary componentDidCatch → reportReactError()
  window.onerror                    → reportReactError()
  window.unhandledrejection         → reportUnhandledRejection()
  手动调用 reportApiError(err, { silent: true })

归一化:
  normalizeApiError(error)
    ├── status=0 + requestId="timeout"        → 超时
    ├── status=0 + requestId="network-error"  → 网络不可达
    └── status >= 400                          → HTTP 错误

记录:
  recordIncident() → recentIncidents (FIFO ring buffer, max 20)

通知:
  去重检查 (recentShown Map, 3s window)
    ├── 跳过 → 只记录，不弹 toast
    └── 弹出 → sonner toast + "复制诊断" action

诊断:
  "复制诊断" onClick → buildFeedbackBundle() → serializeBundleToText()
    → navigator.clipboard.writeText()
```

### 4.3 环形缓冲设计

```
recentIncidents: FeedbackIncident[]  (max 20)
  - 写入: push() + if (length > 20) shift()
  - 读取: peekRecentIncidents() 返回只读副本 (slice)
  - 时间复杂度: 写入 O(1), 读取 O(n), n ≤ 20

recentShown: Map<string, number>  (max 50)
  - key: `${method}:${url}:${status}`
  - value: Date.now() (最后展示时间戳)
  - GC: 每次弹出 toast 后异步清理 > 5000ms 的条目
  - Map 上限: 超过 50 条时删除最旧条目
```

### 4.4 ApiClient 拦截器增强

在 `ApiClient.request()` 的 catch 块中（现有错误处理之后），添加：

```typescript
// 现有逻辑: catch (err) → ApiRequestError 抛出
// 新增: 在 ApiRequestError 抛出前自动 reportApiError

// 伪代码:
catch (err) {
  // ... 现有转换逻辑 ...
  const apiError = new ApiRequestError({...});

  // 新增: 自动诊断反馈
  import { reportApiError } from '../support/feedbackNotifier';
  reportApiError(apiError, {
    method,
    url: path,
    // 调用方可通过 silentGlobalFeedback config 静默
  });

  throw apiError;
}
```

**关键设计决策**：
- `reportApiError` 调用在 `throw` 之前，确保即使上层未 catch，错误也被记录
- 使用动态 `import()` 避免循环依赖（feedbackNotifier → ApiClient → feedbackNotifier）
- 或者更优：将 reportApiError 作为可选回调注入 ApiClient config

**最终方案：注入模式**

```typescript
export interface ApiClientConfig {
  baseUrl: string;
  timeout: number;
  pluginId?: string | null;
  onApiError?: (error: ApiRequestError, ctx: { method: string; url: string }) => void;
}
```

- `ApiClient` 不直接 import feedbackNotifier
- `main.tsx` 启动时注入 `onApiError: reportApiError`
- 零循环依赖，完全解耦

### 4.5 后端 JsonRejection Handler

```rust
/// 将 Axum JsonRejection 转换为 422 响应 + 字段级详情
pub fn handle_json_rejection(rejection: axum::extract::rejection::JsonRejection) -> Response {
    let (detail_type, detail_message) = match &rejection {
        axum::extract::rejection::JsonRejection::JsonDataError(err) => {
            ("json_syntax_error", format!("JSON 语法错误: {}", err))
        }
        axum::extract::rejection::JsonRejection::JsonSyntaxError(err) => {
            ("json_syntax_error", format!("JSON 语法错误: {}", err))
        }
        axum::extract::rejection::JsonRejection::MissingJsonContentType(_) => {
            ("content_type_error", "缺少 Content-Type: application/json".to_string())
        }
        axum::extract::rejection::JsonRejection::BytesRejection(_) => {
            ("body_too_large", "请求体过大".to_string())
        }
        _ => ("validation_error", rejection.to_string()),
    };

    let body = serde_json::json!({
        "success": false,
        "error": {
            "code": 422,
            "severity": "error",
            "message": "请求参数校验失败",
        },
        "details": [{
            "field": null,  // JsonRejection 不提供具体字段名
            "message": detail_message,
            "type": detail_type,
        }],
        "request_id": uuid::Uuid::new_v4().to_string(),
    });

    (StatusCode::UNPROCESSABLE_ENTITY, axum::Json(body)).into_response()
}
```

**注册方式**：在 `api/mod.rs` 的 Router 上使用 `.fallback()` 或通过 `axum::middleware::from_fn` 注册。

---

## 5. 文档影响清单

| 文档 | 影响 | 操作 | 原因 |
|------|------|------|------|
| `docs/modules/05-shared-module.md` | 🟡 中等 | 新增 §X: 诊断反馈模块 — 补充 `src/support/` 目录说明，ApiClient 新增 `onApiError` 回调 | 新模块 `src/support/` 是平台共享能力，需在共享模块文档中索引 |
| `docs/modules/00-plugin-system.md` | 🟢 低 | 不修改（但需确认） — 已有 PluginErrorBoundary 设计，本次新增的全局 ErrorBoundary 不与之冲突 | 插件 ErrorBoundary 与全局 ErrorBoundary 分层互补 |
| `docs/ARCHITECTURE.md` | 🟡 中等 | 补充 §4.2 共享模块表格 — 新增 `src/support/` 行（feedback.ts + feedbackNotifier.ts），补充 §4.6 跨模块通信矩阵 — 诊断反馈通道 | 架构全景需反映新模块 |
| `docs/test-plan/quality-gating.md` | 🟢 低 | 不修改 — 质量门禁体系不变，本次新增测试遵循现有 L2 代码门标准 | 质量门禁是框架级文档 |
| `docs/adr.md` | 🟢 低 | 不修改 — 本次设计决策不改变架构级选型，无新 ADR | 无架构级决策变更 |

### 同步时机

- **本次 change review 后**：更新 `ARCHITECTURE.md` 和 `05-shared-module.md`
- **无需同步**：`00-plugin-system.md`（PluginErrorBoundary 设计已存在，不冲突）、`adr.md`、`test-plan/quality-gating.md`

---

## 6. 关键设计决策

| # | 决策 | 选择 | 核心理由 |
|---|------|------|----------|
| 1 | 错误归一化 + 通知触发位置 | **ApiClient 拦截器自动触发**（注入模式） | Spec 对齐 + 默认零成本 + 避免遗漏 |
| 2 | ErrorBoundary 实现方式 | **React Class Component** | 零依赖 + 完全可控 + componentStack 可获取 |
| 3 | ApiClient 与 feedbackNotifier 解耦方式 | **回调注入模式**（`onApiError` config） | 零循环依赖 + 可测试 + 灵活替换 |
| 4 | JsonRejection 处理方式 | **Axum Router fallback** | 简洁 + 一致 + 可测试 |
| 5 | 版本号注入方式 | **Vite `define` 编译时注入** | `package.json` 唯一真相源 + 零运行时成本 |
| 6 | ErrorBoundary 粒度 | **路由级 + 全局兜底** | 路由级隔离影响面 + 全局兜底捕获 Layout 级错误 |
| 7 | 去重策略 | **Map + 3s 窗口 + 异步 GC** | O(1) 去重 + 内存可控（上限 50 条） |

---

## 7. 文件产出清单

| 文件 | 语言 | 操作 | 职责 |
|------|------|------|------|
| `src/support/feedback.ts` | TypeScript | **新增** | FeedbackIncident/FeedbackBundle 类型 + ring buffer + build/serialize |
| `src/support/feedbackNotifier.ts` | TypeScript | **新增** | normalizeApiError + reportApiError + reportReactError + reportUnhandledRejection + installGlobalErrorCapture |
| `src/components/ErrorBoundary.tsx` | TSX | **新增** | React ErrorBoundary Class Component + ErrorFallback + GlobalErrorFallback |
| `src-tauri/src/utils/error.rs` | Rust | **增强** | 新增 `handle_json_rejection()` 函数 + 单元测试 |
| `src/shared/api-client.ts` | TypeScript | **增强** | 新增 `onApiError` config + 在 catch 块中调用 |
| `src/main.tsx` | TSX | **增强** | 包裹全局 ErrorBoundary + installGlobalErrorCapture + 注入 onApiError |
| `vite.config.ts` | TypeScript | **增强** | 新增 `define: { __APP_VERSION__ }` |
| `src/support/__tests__/feedback.test.ts` | TypeScript | **新增** | ring buffer / dedup / buildBundle 单元测试 |
| `src/support/__tests__/feedbackNotifier.test.ts` | TypeScript | **新增** | normalizeApiError / silent / toast 调用 单元测试 |

---

## 8. 风险与缓解

| 风险 | 影响 | 缓解 |
|------|------|------|
| ApiClient 注入 onApiError 后测试需更新 | 现有测试 break | 现有测试默认不注入 onApiError（undefined），行为不变 |
| ErrorBoundary 包裹过宽导致整个应用崩溃 | 用户体验差 | 路由级 + 全局兜底两层，单路由崩溃不影响其他路由 |
| 去重 Map 内存泄漏 | 长期运行内存膨胀 | 上限 50 条 + 异步 GC 清理 >5s 条目 |
| 诊断包含敏感信息 | 安全风险 | I3 白名单验证 + 代码审查 |
| 后端 JsonRejection handler 与其他 rejection 冲突 | 路由异常 | 只在 Router 层级注册，精确类型匹配 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 方案对比（6 个子系统）+ 推荐方案 + 架构设计 + 文档影响清单 |
