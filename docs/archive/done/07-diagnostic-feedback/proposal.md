# Proposal: 07-diagnostic-feedback

> **日期**: 2026-07-06 | **状态**: Intake → Proposal
> **来源**: `docs/references/prd/04-16-diagnostic-feedback/`（参考 spec，需适配 React + Axum + Rust 技术栈）
> **基线**: 01-scaffold-foundation（AppError/ApiResponse/ApiClient/sonner 已就绪）

---

## 1. Why

### 1.1 问题

当前项目缺乏统一的异常诊断与反馈机制：

- **API 错误静默失败**：`ApiClient` 已抛出 `ApiRequestError`，但没有全局的展示和诊断通道，错误仅在控制台输出
- **React 组件异常无感知**：组件渲染错误无 ErrorBoundary 包裹，用户看不到任何反馈
- **异步错误丢失**：未处理的 Promise 拒绝无监听，静默失败
- **用户反馈门槛高**：用户遇到问题只能口头描述，开发者无法复现定位

### 1.2 价值

- **用户侧**：一键复制诊断信息，降低反馈门槛
- **开发侧**：结构化事故数据，加速问题定位
- **系统侧**：统一异常处理，防止静默失败

### 1.3 当前状态

| 组件 | 状态 | 说明 |
|------|------|------|
| `AppError` (Rust) | ✅ 已有 | 四级分类 + IntoResponse + request_id |
| `ApiResponse<T>` (Rust + TS) | ✅ 已有 | 标准响应结构 |
| `ApiClient` (TS) | ✅ 已有 | fetch 封装 + ApiRequestError 抛出 |
| `ApiRequestError` (TS) | ✅ 已有 | 携带 code/severity/status/requestId |
| `sonner` toast | ✅ 已有 | 通知组件已封装 |
| 全局错误捕获 | ❌ 缺失 | 无 ErrorBoundary + window 事件监听 |
| 事故环形缓冲 | ❌ 缺失 | 前端内存中的最近 N 条错误记录 |
| 诊断包生成 | ❌ 缺失 | 结构化诊断文本 + 一键复制 |
| 前后端错误归一化管道 | ❌ 缺失 | 三类归一化（网络/超时/HTTP） |
| Axum 校验错误 422 | ❌ 缺失 | 当前无字段级详情 |

---

## 2. What

### 2.1 核心交付物

1 个 Capability（C0），覆盖前端 + 后端：

| C# | Capability | 范围 | 产出 |
|----|-----------|------|------|
| C0 | Diagnostic Feedback System | 前端全局错误捕获 + 事故缓冲 + 诊断包 + 后端校验错误增强 | `src/support/feedback.ts` + `src/support/feedbackNotifier.ts` + `src/components/ErrorBoundary.tsx` + `src-tauri/src/utils/error.rs` 增强 |

### 2.2 技术栈适配

| 参考（ShuXia） | 本实现（AIGC Media Hub） |
|---------------|------------------------|
| `Vue errorHandler` | `React ErrorBoundary` + `window.onerror` |
| `Naive UI notification` | `sonner` toast（`toast.error` / `toast.warning`） |
| `FastAPI exception_handler` | `AppError::IntoResponse`（已有，补充 JsonRejection→422） |
| `Pydantic ValidationError→422` | Axum `JsonRejection` → 422 + field-level details |
| `Python DomainError` 子类 | `AppError::Error` + 业务 `code`（已有） |
| `frontend/src/support/` | `src/support/`（同名目录） |

### 2.3 Capabilities

#### C0: Diagnostic Feedback System

**前端子系统**：

| 模块 | 职责 | 文件 |
|------|------|------|
| 事故模型 | `FeedbackIncident` 数据结构 + 环形缓冲（容量 20） | `src/support/feedback.ts` |
| 诊断包 | `buildFeedbackBundle()` + `serializeBundleToText()` | `src/support/feedback.ts` |
| 错误归一化 | `normalizeApiError()` 三类归一化（网络/超时/HTTP） | `src/support/feedbackNotifier.ts` |
| 通知器 | `reportApiError()` + 去重（3s 窗口） + toast 弹出 | `src/support/feedbackNotifier.ts` |
| 全局捕获 | `ErrorBoundary` + `window.onerror` + `unhandledrejection` | `src/components/ErrorBoundary.tsx` |

**后端子系统**：

| 模块 | 职责 | 文件 |
|------|------|------|
| 校验错误增强 | Axum `JsonRejection` → 422 + `details[].{field, message, type}` | `src-tauri/src/utils/error.rs` |

---

## 3. Capabilities（详细）

### C0: Diagnostic Feedback System

| 属性 | 值 |
|------|-----|
| 类型 | 新增 |
| 依赖 | 01-scaffold-foundation（AppError, ApiResponse, ApiClient, sonner） |
| 前置 | 无其他 change 阻塞 |
| 产出文件 | 5 个（前端 4 + 后端 1 增强） |

---

## 4. Non-Goals（本 change 明确排除）

- 诊断包持久化（localStorage）— 应用重启清空
- 诊断包自动上报到后端 — 仅用户主动复制
- 远程日志服务（Sentry / LogRocket）
- 用户身份关联 — 不记录用户 ID/会话
- 自动重试机制 — 由调用方决定
- 后端事故收集 API — 事故仅存前端内存
- 事故聚合通知（多个并发错误合并为一条）

---

## 5. 质量目标

| 指标 | 目标 |
|------|------|
| BDD scenarios | ≥ 4 |
| Invariants | ≥ 3 |
| E2E scenarios | ≥ 2 |
| 单元测试覆盖率 | ≥ 80% |
| 性能 | 事故记录 O(1)，去重 O(1)，诊断包 O(n) |

---

## 6. 风险与缓解

| 风险 | 影响 | 缓解 |
|------|------|------|
| 内存泄漏（事故无限增长） | 内存膨胀 | 环形缓冲容量上限 20 |
| 重复通知 | UX 干扰 | 3 秒去重窗口 + method:url:status key |
| 敏感信息泄露 | 安全风险 | 代码审查禁止记录 token/key；诊断包用户主动复制 |
| ErrorBoundary 遮盖正常 UI | 用户体验差 | 仅捕获渲染异常，不阻断正常交互 |
| 与现有 ApiClient 兼容 | 集成冲突 | ApiClient 不改动，在 reportApiError 层叠加通知 |
