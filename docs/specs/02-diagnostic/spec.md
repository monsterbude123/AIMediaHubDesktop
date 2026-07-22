# 02-diagnostic — 诊断系统

> AIGC Media Desktop 诊断系统 — 覆盖前端诊断反馈、后端诊断问题 API、源健康监控三大子系统。纯产品规格，无实现细节。

---

## 1. 诊断反馈（前端）

### 1.1 API 错误通知

- ApiClient catch 块自动触发 `reportApiError()`，所有 API 错误默认弹出 sonner toast。
- 调用方可传 `{ silent: true }` 静默抑制。
- 三类错误归一化：
  - 网络不可达（status=0）→ `"无法连接后端服务"`
  - 超时 → `"请求超时"`
  - HTTP 错误：≥500 → `error` 级别，4xx → `warning` 级别

### 1.2 React 异常捕获

三层覆盖：

| 层级 | 机制 | 覆盖范围 |
|------|------|---------|
| 同步渲染错 | `window.onerror` | 未 catch 的同步异常 |
| 异步 Promise 错 | `window.unhandledrejection` | 未 catch 的 Promise rejection |
| 组件渲染错 | ErrorBoundary（class 组件） | React 子树渲染异常 |

ErrorBoundary 部署策略：
- **路由级**：每个 Route 包裹独立 ErrorBoundary，隔离影响面（一个页面崩溃不影响其他页面）。
- **全局兜底**：App 根节点包裹，捕获 Layout 层级错误。
- 零外部依赖，纯 class 组件实现 `componentDidCatch`。

崩溃时渲染 fallback UI：
- 文案："页面遇到问题"
- 两个操作按钮："复制诊断"（调用 `buildFeedbackBundle()` + clipboard）+ "重试"（重置组件状态）。

### 1.3 诊断包

- `buildFeedbackBundle()` 生成结构化 Markdown 字符串。
- `navigator.clipboard.writeText()` 一键复制到剪贴板。
- **环形缓冲区**：容量 20 条，FIFO 淘汰最旧记录。
- **去重窗口**：3s 内相同 key（`method:url:status`）不重复记录。
- **Map 上限**：50 条（防内存泄漏）。
- 纯前端内存操作，不持久化，不自动上报。
- **敏感信息白名单保护**：禁止采集以下字段名或其子属性：
  `token`, `password`, `key`, `secret`, `authorization`, `cookie`

### 1.4 ApiClient 回调注入

```
ApiClient  ← 不直接 import feedback 模块
    ↑
    │ 通过 ApiClientConfig.onApiError 回调注入
    │
main.tsx  ← 启动时桥接，注入 feedback 模块的 reportApiError
```

零循环依赖：ApiClient 只暴露配置点，不感知 feedback 实现。

---

## 2. 诊断问题 API（后端）

### 2.1 路由

- 主路径前缀：`/api/diagnostics/*`（复数形式）
- 兼容旧路径：`/api/diagnostic/*` → 301 永久重定向到复数路径

### 2.2 数据模型

单表 `diagnostic_issues`：

| 字段 | 类型 | 约束 |
|------|------|------|
| id | UUID v4 | PRIMARY KEY |
| level | TEXT | CHECK('error','warning','info') |
| source | TEXT | CHECK('api','react','scanner','plugin','manual','unhandledrejection') |
| description | TEXT | NOT NULL |
| context_json | TEXT | NOT NULL DEFAULT '{}' |
| code | TEXT | — |
| resolved | BOOLEAN | NOT NULL DEFAULT FALSE |
| created_at | TIMESTAMP | NOT NULL DEFAULT CURRENT_TIMESTAMP |
| resolved_at | TIMESTAMP | — |

### 2.3 API 端点

**GET /api/diagnostics/issues**

查询参数（全部可选）：
- `level` — 按级别过滤
- `source` — 按来源过滤
- `resolved` — true/false
- `from` / `to` — 时间范围过滤
- `limit` — 上限，默认 100，最大 1000

响应：`{ issues: [...], total: number, unresolved: number }`

**DELETE /api/diagnostics/issues/{id}**

单条删除。响应：`{ deleted: 1 }`

**DELETE /api/diagnostics/issues?resolved=true**

批量清除所有已解决问题。响应：`{ deleted: N }`

**GET /api/diagnostics/export**

ZIP 导出，Content-Type: `application/zip`。

ZIP 内包含 3 个文件：
- `meta.json` — 导出元信息（时间戳、issue 数量等）
- `incidents.json` — 所有 issue 的完整列表
- `system.log` — 最近系统日志（≤ 1MB 截断）

### 2.4 emit 公共函数

```rust
pub fn emit_diagnostic_issue(
    pool: &SqlitePool,
    level: &str,
    source: &str,
    description: &str,
    context: Option<serde_json::Value>,
    code: Option<&str>,
) -> Result<(), AppError>
```

行为约定：
- 使用 `tokio::task::block_in_place` 防止阻塞 async runtime。
- emit 失败返回 `Err(AppError)`，但调用方不应因 emit 失败而中断主流程（调用方自行决定是否处理错误）。
- 复用现有 `AppError` 4 级枚举，不引入新错误码体系。

---

## 3. 源健康监控

### 3.1 联通检测

后端独立 Axum handler：`GET /api/diagnostics/connectivity`

- `service_registry.readiness_report()` 聚合所有 source 的 readiness 状态。
- `OnceCell` 缓存 readiness report，避免每次请求重复计算。
- 启动后第 1 秒的首次请求强制刷新缓存（确保初始状态准确）。
- 目标响应时间 < 200ms。

### 3.2 前端可视化

**LogFilterBar 状态圆点**

每个 source 按钮右上角显示 2×2 像素小圆点：

| 颜色 | 含义 | 条件 |
|------|------|------|
| 🟢 绿色 | 活跃 | 最后活跃时间 < 阈值 |
| ⚫ 灰色 | 沉寂 | 最后活跃时间 ≥ 阈值 |
| 🔴 红色 | 启动失败 | 初始化即报错 |

实现约束：
- 原生 `<div>` + Tailwind CSS，零新依赖。
- hover tooltip 手写实现，< 50 行。
- 每个圆点设置 `aria-label` 属性（可访问性）。

**SourceHealthBanner**

- 位置：SseReconnectBanner 正下方。
- 沉寂文案模板：`"{sourceName} 已沉寂 {duration}s"`
- 启动失败文案模板：`"{sourceName} 启动失败: {error}"`
- 超过 3 个异常 source 时折叠显示：`"{N} 个 source 异常"` + 展开按钮。
- 展开/折叠动画：200ms 淡入淡出（CSS transition）。

### 3.3 运行时监测

**useSourceHealth hook**

- 内部维护 `lastSeenBySource: Map<LogSource, number>`（source → 最后活跃时间戳）。
- 周期 timer 扫描对比每个 source 的 `lastSeenAt` 与当前时间。
- 默认扫描周期 5s，可配置范围 1s–30s。
- SSE 连接断开时 timer 自动暂停（不误判为沉寂）。

### 3.4 配置化

**SystemSettingsPage 3 个滑块**：

| 配置项 | 范围 | 默认值 | 说明 |
|--------|------|--------|------|
| 源活跃度阈值 | 5s–300s | 30s | 超过此时间无日志 → 标为沉寂 |
| 扫描周期 | 1s–30s | 5s | timer 轮询间隔 |
| 诊断防抖 | 10s–600s | 60s | 沉寂日志 emit 冷却窗口 |

- 阈值变更 < 100ms 实时传播到所有订阅者。
- `localStorage` 持久化（Zustand `persist` 中间件，key: `aigc-app-config-v1`）。

### 3.5 沉寂日志 emit 幂等性

- 同一 source 在 `cooldownMs`（诊断防抖值）窗口内仅 emit 1 次 `diagnostic warn` 日志。
- source 恢复活跃后清空该 source 的冷却锁定，下次进入沉寂时重新 emit。

### 3.6 并发安全

- 联通检测失败后自动重试 1 次（5s 后），兼容启动抖动。
- 重试仍失败 → 所有 source 圆点变灰 + banner 显示 `"启动联通失败"`。

### 3.7 字段约束

```
sourceHealthCheckIntervalMs < sourceHealthThresholdMs
sourceHealthDiagCooldownMs >= sourceHealthThresholdMs
sourceHealthThresholdMs / sourceHealthCheckIntervalMs >= 2
```

违反约束时由配置层在校验阶段拒绝，返回错误 `SH-CONFIG-001`。

### 3.8 错误码

前缀 `SH-`，区间 130000+。

| 错误码 | 说明 |
|--------|------|
| SH-CONNECTIVITY-001 | 联通检测请求失败 |
| SH-CONNECTIVITY-002 | readiness_report 计算超时 |
| SH-CONNECTIVITY-003 | 重试后仍全部不可达 |
| SH-CONNECTIVITY-004 | service_registry 未初始化 |
| SH-LEGACY-301 | 旧路径 /api/diagnostic/* → 301 重定向 |
| SH-LEGACY-410 | 已移除的旧端点 |
| SH-CONFIG-001 | 配置字段约束越界 |
| SH-CONFIG-002 | 配置值 NaN 或无效类型 |
| SH-EMIT-001 | emit_diagnostic_issue 写入失败（静默） |

### 3.9 性能指标

| 指标 | 目标值 |
|------|--------|
| 联通检测响应 | < 200ms |
| timer 扫描耗时 | < 5ms |
| 圆点状态切换 | < 16ms（60 FPS） |
| 暗色/亮色主题对比度 | ≥ 3:1 |
