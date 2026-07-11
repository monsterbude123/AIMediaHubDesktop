# Validation Rules: 07-diagnostic-feedback

> **Change**: 07-diagnostic-feedback | **Capability**: C0 — Diagnostic Feedback System  
> **模式**: 简化模式 — 将 Spec Invariants 转化为可验证的校验规则  
> **关联**: domain-models.md

---

## 1. I3 — 敏感信息白名单校验

### 规则定义

诊断包序列化输出**仅允许**以下字段出现：

**FeedbackBundle 级**：
| 允许字段 | 类型 |
|----------|------|
| `app` | `string` |
| `version` | `string` |
| `generated_at` | `string` (ISO 8601) |
| `incident_count` | `number` |
| `incidents` | `FeedbackIncident[]` |

**FeedbackIncident 级**：
| 允许字段 | 类型 |
|----------|------|
| `timestamp` | `string` (ISO 8601) |
| `level` | `'error' \| 'warning' \| 'info'` |
| `source` | `'api' \| 'react' \| 'unhandledrejection' \| 'manual'` |
| `method` | `string \| undefined` |
| `url` | `string \| undefined` |
| `status` | `number \| undefined` |
| `code` | `number \| undefined` |
| `message` | `string` |
| `stack` | `string \| undefined` |
| `requestId` | `string \| undefined` |

### 禁止内容（黑名单）

序列化输出**禁止包含**以下任何内容：

| 类别 | 禁止关键词/模式 |
|------|----------------|
| 认证 Token | `token`, `access_token`, `refresh_token`, `id_token`, `jwt` |
| 密码 | `password`, `passwd`, `pwd`, `secret`, `passphrase` |
| API Key | `api_key`, `apikey`, `api-key`, `x-api-key` |
| 授权 Header | `authorization`, `auth`, `bearer` |
| 凭证 | `credentials`, `credential` |
| Cookie | `cookie`, `set-cookie` |
| 完整请求 Body | 序列化函数不接收 request body 参数 |
| 认证 Header 值 | 序列化函数不接收 headers 参数 |

### 验证方式

| 方法 | 说明 |
|------|------|
| **代码审查** | 审查 `serializeBundleToText()` 实现，确认仅使用白名单字段 |
| **单元测试** | mock 含 `token` 字段的 `FeedbackIncident` → 断言 `serializeBundleToText()` 输出不含 `token` |
| **集成测试** | mock 含 `Authorization` header 的 API 错误 → 断言诊断包不含认证信息 |
| **类型系统** | `FeedbackIncident` 接口不定义敏感字段 → TypeScript 编译期防止误加 |

### 单元测试骨架

```typescript
// src/support/__tests__/feedback.test.ts

describe('I3: 敏感信息白名单', () => {
  it('serializeBundleToText 输出不含 token', () => {
    // 构造含敏感字段的 incident（但不在 FeedbackIncident 类型定义中）
    const incident = {
      timestamp: '2026-01-01T00:00:00.000Z',
      level: 'error' as const,
      source: 'api' as const,
      message: 'test error',
      // 以下字段不应出现在 FeedbackIncident 中，但如果运行时存在也不应输出
    };
    const bundle: FeedbackBundle = {
      app: 'AIGC Media Hub',
      version: '1.0.0',
      generated_at: '2026-01-01T00:00:00.000Z',
      incident_count: 1,
      incidents: [incident],
    };
    const text = serializeBundleToText(bundle);
    expect(text).not.toMatch(/token/i);
    expect(text).not.toMatch(/password/i);
    expect(text).not.toMatch(/secret/i);
    expect(text).not.toMatch(/api_key/i);
    expect(text).not.toMatch(/authorization/i);
    expect(text).not.toMatch(/cookie/i);
  });
});
```

---

## 2. I1 — 环形缓冲永不超限

### 规则定义

```
不变量: recentIncidents.length ≤ 20
```

### 校验规则

| # | 规则 | 验证方式 |
|---|------|----------|
| 1 | 写入第 1~20 条时 `length` 等于写入次数 | 单元测试：逐条写入 1→20，断言 length |
| 2 | 写入第 21 条时 `length` 保持 20 | 单元测试：写入 21 条，断言 length === 20 |
| 3 | 第 21 条写入后，最早的第 1 条被移除 | 单元测试：写入 21 条，断言 `peekRecentIncidents()[0]` 是原第 2 条 |
| 4 | 第 50 条写入后 `length` 仍为 20 | 单元测试：连续写入 50 条，断言 length === 20 |
| 5 | `peekRecentIncidents()` 返回只读副本 | 单元测试：修改返回值，断言原数组不变 |
| 6 | 写入操作 O(1) | 性能测试：写入 1000 条 < 1000ms（均值 < 1ms/次） |

### 单元测试骨架

```typescript
// src/support/__tests__/feedback.test.ts

describe('I1: 环形缓冲永不超限', () => {
  it('前 20 条正常增长', () => {
    for (let i = 0; i < 20; i++) {
      recordIncident({ level: 'info', source: 'manual', message: `test ${i}` });
    }
    expect(peekRecentIncidents()).toHaveLength(20);
  });

  it('第 21 条触发 FIFO 淘汰', () => {
    const first = peekRecentIncidents()[0];
    recordIncident({ level: 'info', source: 'manual', message: 'overflow' });
    expect(peekRecentIncidents()).toHaveLength(20);
    expect(peekRecentIncidents()[0]).not.toEqual(first);
  });

  it('连续写入 50 条不超限', () => {
    for (let i = 0; i < 50; i++) {
      recordIncident({ level: 'info', source: 'manual', message: `bulk ${i}` });
    }
    expect(peekRecentIncidents()).toHaveLength(20);
  });

  it('peekRecentIncidents 返回只读副本', () => {
    const copy = peekRecentIncidents() as FeedbackIncident[];
    copy.pop();
    expect(peekRecentIncidents()).toHaveLength(20); // 原数组不变
  });
});
```

---

## 3. I2 — 去重窗口严格执行

### 规则定义

```
条件: same key (method:url:status) + 距上次弹出 < 3000ms
动作: 跳过 toast 通知（事故仍记录）
清理由: 每次弹出 toast 后异步 GC，清除距今 > 5000ms 的条目
Map 上限: 50 条
```

### 校验规则

| # | 规则 | 验证方式 |
|---|------|----------|
| 1 | 相同 key 在 3s 内 → 第 2 次不弹 toast | 单元测试：mock Date.now()，连续两次调用，断言 toast 调用次数 = 1 |
| 2 | 相同 key 超过 3s → 第 2 次弹 toast | 单元测试：mock Date.now() 前进 3001ms，断言 toast 调用次数 = 2 |
| 3 | 不同 key → 每次都弹 toast | 单元测试：不同 method/url/status 组合，断言 toast 调用次数 = N |
| 4 | silent 模式不更新 recentShown | 单元测试：`reportApiError(err, { silent: true })` 后，断言 recentShown 无该 key |
| 5 | 去重不跳过事故记录 | 单元测试：3s 内重复错误，断言 recentIncidents 有 2 条但 toast 只调 1 次 |
| 6 | recentShown 不超过 50 条 | 单元测试：写入 60 个不同 key，断言 Map size ≤ 50 |
| 7 | GC 清理 > 5s 条目 | 单元测试：插入过期条目，触发 GC，断言过期条目被移除 |

### 单元测试骨架

```typescript
// src/support/__tests__/feedbackNotifier.test.ts

describe('I2: 去重窗口严格执行', () => {
  it('相同 key 在 3s 内只弹一次 toast', () => {
    const error = new ApiRequestError({
      code: 100001, severity: 'error', message: 'test',
      status: 503, requestId: 'uuid-1',
    });
    reportApiError(error, { method: 'GET', url: '/api/v1/assets' });
    reportApiError(error, { method: 'GET', url: '/api/v1/assets' });
    // 断言 toast.error 只被调用 1 次
    expect(mockToast.error).toHaveBeenCalledTimes(1);
    // 但 recentIncidents 有 2 条
    expect(peekRecentIncidents()).toHaveLength(2);
  });

  it('相同 key 超过 3s 后再次弹出 toast', async () => {
    vi.setSystemTime(new Date('2026-01-01T00:00:00'));
    const error = new ApiRequestError({
      code: 100001, severity: 'error', message: 'test',
      status: 503, requestId: 'uuid-1',
    });
    reportApiError(error, { method: 'GET', url: '/api/v1/assets' });

    // 前进 3001ms
    vi.setSystemTime(new Date('2026-01-01T00:00:03.001'));
    reportApiError(error, { method: 'GET', url: '/api/v1/assets' });

    expect(mockToast.error).toHaveBeenCalledTimes(2);
  });

  it('silent 模式不更新去重 Map', () => {
    const error = new ApiRequestError({
      code: 0, severity: 'error', message: 'test',
      status: 0, requestId: 'network-error',
    });
    reportApiError(error, { method: 'GET', url: '/api/v1/health', silent: true });
    // 断言 toast 未被调用
    expect(mockToast.error).not.toHaveBeenCalled();
    // 但事故已记录
    expect(peekRecentIncidents().length).toBeGreaterThan(0);
  });
});
```

---

## 4. I4 — 后端 500 不泄露内部信息

### 规则定义

```
AppError::Info { message: "内部调试信息" } → HTTP 500
  响应体 message → "Internal server error"（固定，不暴露 message）

AppError::Critical { message: "DB connection failed" } → HTTP 500
  响应体 message → "DB connection failed"（Critical 级别消息可暴露）

未被 AppError 包裹的 panic → Axum 默认处理 + 日志记录完整堆栈
  响应体 message → "Internal server error"
```

### 校验规则

| # | 规则 | 验证方式 |
|---|------|----------|
| 1 | `AppError::Info` → 响应 `error.message === "Internal server error"` | 已有单元测试 `test_info_error_hides_details` ✅ |
| 2 | `AppError::Critical` → 响应 `error.message` 等于原始 message | 已有单元测试 `test_critical_error_returns_500` ✅ |
| 3 | `handle_json_rejection` 不泄露内部 Rust 错误详情 | 单元测试：传入 `JsonSyntaxError` → 断言响应不含 Rust 内部路径/行号 |

### 新增单元测试骨架（error.rs 补充）

```rust
// src-tauri/src/utils/error.rs — 补充测试

#[tokio::test]
async fn test_json_rejection_returns_422() {
    // 模拟 JsonRejection（需要构造或使用 axum 测试工具）
    // 断言 status = 422
    // 断言 body.success = false
    // 断言 body.error.code = 422
    // 断言 body.error.message = "请求参数校验失败"
}

#[tokio::test]
async fn test_json_rejection_no_internal_details() {
    // 断言响应不含 Rust 文件路径、行号、panic 信息
    // 断言 body.details 仅含 type/message/field
}
```

---

## 5. I5 — ErrorBoundary 不阻断应用可用性

### 规则定义

```
ErrorBoundary 只包裹路由层面（非整个 React 树）
单个路由组件崩溃 → 该路由显示 fallback，导航及其他路由可用
全局 wrap（可选）→ 兜底捕获未被路由级 ErrorBoundary 覆盖的错误
```

### 校验规则

| # | 规则 | 验证方式 |
|---|------|----------|
| 1 | 路由级 ErrorBoundary 崩溃 → 仅该路由显示 fallback | E2E 测试：mock 某路由组件抛异常，断言 Sidebar 仍可点击导航 |
| 2 | 全局 ErrorBoundary 崩溃 → 显示 GlobalErrorFallback | E2E 测试：mock App 组件抛异常，断言全屏 fallback 显示 |
| 3 | 重试按钮 → 重新挂载路由组件 | E2E 测试：点击"重试"，断言路由组件重新渲染 |
| 4 | "重新加载"按钮 → window.location.reload() | 单元测试：mock `window.location.reload`，点击后断言被调用 |
| 5 | ErrorBoundary 异常保护 → 不阻断 fallback | 单元测试：mock `reportReactError` 抛异常，断言 fallback 仍渲染 |

### 单元测试骨架

```typescript
// src/components/__tests__/ErrorBoundary.test.tsx

describe('I5: ErrorBoundary 不阻断应用可用性', () => {
  it('子组件崩溃时渲染 fallback', () => {
    const CrashComponent = () => { throw new Error('mock crash'); };
    const { getByText } = render(
      <ErrorBoundary>
        <CrashComponent />
      </ErrorBoundary>
    );
    expect(getByText(/页面遇到问题/)).toBeInTheDocument();
  });

  it('正常子组件不渲染 fallback', () => {
    const { queryByText } = render(
      <ErrorBoundary>
        <div>正常内容</div>
      </ErrorBoundary>
    );
    expect(queryByText(/页面遇到问题/)).not.toBeInTheDocument();
  });

  it('重试按钮触发 onReset', () => {
    const onReset = vi.fn();
    const CrashComponent = () => { throw new Error('mock crash'); };
    const { getByText } = render(
      <ErrorBoundary onReset={onReset}>
        <CrashComponent />
      </ErrorBoundary>
    );
    fireEvent.click(getByText('重试'));
    expect(onReset).toHaveBeenCalled();
  });
});
```

---

## 6. 错误归一化分类规则

### 6.1 normalizeApiError 分类表

| 条件 | level | 消息模板 | toast 类型 |
|------|-------|----------|------------|
| `status === 0 && requestId === "timeout"` | `warning` | `"请求超时，请检查网络或稍后重试"` | `toast.warning` |
| `status === 0 && requestId === "network-error"` | `error` | `"无法连接后端服务，请确认后端已启动"` | `toast.error` |
| `status >= 500` | `error` | `error.message`（原始） | `toast.error` |
| `status >= 400 && status < 500` | `warning` | `error.message`（原始） | `toast.warning` |
| 其他（未知错误） | `error` | `error.message ?? "未知错误"` | `toast.error` |

### 6.2 校验规则

| # | 规则 | 验证方式 |
|---|------|----------|
| 1 | 超时 → level="warning" + 固定消息 | 单元测试：传入 `status=0, requestId="timeout"`，断言返回 level/message |
| 2 | 网络不可达 → level="error" + 固定消息 | 单元测试：传入 `status=0, requestId="network-error"` |
| 3 | 5xx → level="error" | 单元测试：传入 `status=503` |
| 4 | 4xx → level="warning" | 单元测试：传入 `status=422` |
| 5 | 归一化不修改原始 error | 单元测试：调用前后 `error.message` 不变 |

---

## 7. 诊断包生成规则

| # | 规则 | 验证方式 |
|---|------|----------|
| 1 | `incident_count` 等于当前缓冲长度 | 单元测试：写入 5 条 → buildBundle() → 断言 `incident_count === 5` |
| 2 | `incidents` 是只读副本 | 单元测试：修改返回的 `bundle.incidents`，断言缓冲不变 |
| 3 | `app` 固定为 `"AIGC Media Hub"` | 单元测试：断言 `bundle.app === "AIGC Media Hub"` |
| 4 | `version` 等于 `__APP_VERSION__` | 单元测试：断言 `bundle.version` 非空字符串 |
| 5 | `generated_at` 是有效 ISO 8601 | 单元测试：`new Date(bundle.generated_at)` 不抛出 |
| 6 | 序列化输出以 `{app} v{version} 诊断包` 开头 | 单元测试：断言 `serializeBundleToText()` 以固定前缀开头 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — I1/I2/I3/I4/I5 校验规则 + 归一化分类 + 诊断包生成规则 + 单元测试骨架 |
