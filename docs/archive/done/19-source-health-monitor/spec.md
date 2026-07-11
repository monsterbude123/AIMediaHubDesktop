# Spec: 19-source-health-monitor

> **Change**: 19-source-health-monitor | **阶段**: Phase 3 Spec
> **Proposal**: [proposal.md](./proposal.md) ✅ Approved v2
> **日期**: 2026-07-11 | **状态**: ⏳ 草案，待用户审批
> **关联设计标准**: [standards/module-integration.md](../../../standards/module-integration.md)
> **关联原型**: [prototypes/](./prototypes/)（5 段必出：线框图 / 交互 / 样式 / 状态 / 移交）

---

## 1. 范围摘要

10 个日志源（AXUM / SCANNER / DB / ASSET / PLUGIN / AIGC / HTTP / DIAGNOSTIC / SSE / WORKBENCH）实时健康度监控：

- **启动联通测试**：应用启动 1s 内调用 `GET /api/diagnostics/connectivity`（**带 s**），前端 1.5s 内显示红/绿点
- **运行时活跃度监测**：每 5s 周期 timer 扫描，对比 `lastSeenMs` 与阈值（默认 30000ms，可配置 5000-300000ms）
- **LogFilterBar 圆点三态可视化**：🟢 绿（活跃） / ⚫ 灰（沉寂） / 🔴 红（启动失败）
- **异常双重反馈**：(a) diagnostic warn 日志（机器可读，幂等） + (b) SourceHealthBanner（人可读，UI 提示）
- **配置化阈值**：通过 SystemSettingsPage 滑块实时调整，Zustand persist 持久化
- **18-diagnostic 破坏性迁移**：4 端点 `/api/diagnostic/*` → `/api/diagnostics/*`，双路由兼容 1 个 release

---

## 2. BDD 场景（5 个，覆盖启动/运行/配置/迁移/反向语义）

### BDD 1: 启动联通测试

**Given** 应用刚启动，LogFilterBar 尚未渲染
**When** t=0s 时应用 boot
**And** t=1s 前端调用 `GET /api/diagnostics/connectivity`
**Then** t=1.5s 前端已收到响应
**And** 启动成功的 source 显示 🟢 绿点（10 source 中 9 个）
**And** 启动失败的 source 显示 🔴 红点（10 source 中 1 个）
**And** 红点 hover tooltip 显示「启动失败: connection refused」

### BDD 2: 运行时沉寂检测

**Given** AXUM source 最后消息在 25 秒前
**When** timer 周期扫描触发（每 5s）
**Then** AXUM 仍显示 🟢 绿点（未超 30s 阈值）
**When** 时间过去到 35s（已超阈值 5s）
**Then** AXUM 切换为 ⚫ 灰点
**And** 写一条 level=warn 的 diagnostic 日志（**仅首次进入沉寂时写**）
**And** SourceHealthBanner 显示「AXUM 已沉寂 35s」

### BDD 3: 配置化阈值实时生效

**Given** 用户打开 SystemSettingsPage 找到「源活跃度阈值」滑块（默认值 30000ms）
**When** 拖动滑块到 5000ms（最低值）
**Then** store 中 `sourceHealthThresholdMs` 立即更新为 5000
**And** LogFilterBar 圆点状态基于新阈值重新计算
**And** 之前 25s 未活跃的 source 立即变 ⚫ 灰点
**And** 阈值变更 < 100ms 传播到所有 LogFilterBar 实例

### BDD 4: 18-diagnostic 双路由兼容

**Given** 旧调用方（如 V0.1 客户端）仍请求 `/api/diagnostic/issues`
**When** 收到 GET 请求
**Then** 后端返回 301 Moved Permanently
**And** `Location: /api/diagnostics/issues` 响应头
**And** 新前端代码统一用 `/api/diagnostics/*`（grep `'/api/diagnostic[^s]'` 在 src/ 下零命中）

### BDD 5: 反向异常语义（"看不见 = 异常"）

**Given** 用户在 LogsView 看到 SCANNER 标签，🟢 绿点持续可见
**When** SCANNER 持续 60 秒无新消息
**Then** 用户在 SCANNER 圆点上**看不到** 🟢（看不到绿点 = 异常）
**And** 圆点变 ⚫ 灰
**And** SourceHealthBanner 提示「SCANNER 已沉寂 60s」
**And** 诊断面板有 warn 条目（idempotent emit，60s 内仅 1 次）

---

## 3. Invariants（永真性质，3 条）

### Invariant 1: source 健康度状态机

- 任意 source 的状态 ∈ `{healthy, idle, unhealthy}`，无第四态
- `healthy → idle` 仅当 `lastSeenMs > thresholdMs`
- `healthy → unhealthy` 仅当 启动联通返回 `unhealthy`
- `idle → healthy` 仅当 新消息到达（`lastSeenMs` 重置为 now）
- `unhealthy → healthy` 仅当 下次联通返回 `healthy`（手动 retry 或下次启动）

### Invariant 2: 配置阈值持久化

- `sourceHealthThresholdMs` 始终 ∈ `[5000, 300000]`
- 设置变更 < 100ms 传播到所有 LogFilterBar 实例
- 应用重启后阈值持久（Zustand persist → localStorage `aigc-app-config-v1`）

### Invariant 3: 反馈幂等性

- 同一 source 在 N 秒内仅写一次 diagnostic 沉寂日志（防风暴）
- 默认 N = 60s，可通过 `sourceHealthDiagCooldownMs` 配置
- SourceHealthBanner 同 source 同一状态仅显示一次（去重渲染）

---

## 4. E2E 场景（4 个）

### E2E 1: 启动期健康度全链路

1. 启动应用（`pnpm tauri dev`）
2. 等待 2s
3. 截图 LogFilterBar
4. 断言：10 个 source 全部有圆点（绿/红/灰）
5. 断言：红点数量 ≤ 启动失败 source 数（mock 后端返回 1 unhealthy）
6. 断言：SourceHealthBanner 不显示（启动时无沉寂 source）
7. 断言：联通 API 响应时间 < 200ms

### E2E 2: 沉寂检测 + 反馈

1. 启动应用
2. 等待 1s（联通完成）
3. 模拟后端：mock SCANNER source 停止输出日志（lastSeenMs 冻结在 t=1s）
4. 等待 35s（超过 30s 阈值）
5. 截图 LogFilterBar，断言 SCANNER 圆点为 ⚫
6. 截图 SourceHealthBanner，断言显示「SCANNER 已沉寂 35s」
7. 查询 `GET /api/diagnostics/issues`，断言有 SCANNER 沉寂 warn 条目
8. 等待 30s（超过 cooldown），SCANNER 仍沉寂 → 断言无新 warn 条目（幂等生效）
9. mock SCANNER 恢复输出 → 断言圆点恢复 🟢

### E2E 3: 阈值实时生效

1. 启动应用
2. 进入 SystemSettingsPage（`Ctrl+,` 或菜单入口）
3. 找到「扩展 → 诊断 → 源活跃度阈值」滑块
4. 拖动滑块到 5000ms
5. 返回 LogsView
6. 等待 7s（> 5s 阈值）
7. 截图，断言：之前活跃但 7s 无新消息的 source 全部变 ⚫
8. 刷新页面（`F5`），断言：阈值仍为 5000ms（持久化生效）

### E2E 4: 18-diagnostic 双路由兼容

1. 启动应用
2. 手动 `curl -i http://localhost:1430/api/diagnostic/issues`
3. 断言：返回 301 + `Location: /api/diagnostics/issues`
4. 跟随重定向 `curl -i -L http://localhost:1430/api/diagnostic/issues`
5. 断言：业务响应正常（JSON 格式正确）
6. 直接请求新路径 `curl -i http://localhost:1430/api/diagnostics/issues`
7. 断言：响应与重定向后的响应**完全一致**（byte-equal）
8. 对 4 个端点重复步骤 2-7：issues / issues/{id} / export

---

## 5. 数据契约（粗描，Phase 4 细化）

### 5.1 GET /api/diagnostics/connectivity

**请求**：

```http
GET /api/diagnostics/connectivity HTTP/1.1
Host: localhost:1430
```

**响应（200 OK）**：

```json
{
  "checked_at": "2026-07-11T12:00:00.000Z",
  "sources": {
    "axum":      { "status": "healthy",   "ready_ms": 230 },
    "scanner":   { "status": "healthy",   "ready_ms": 180 },
    "db":        { "status": "unhealthy", "error": "connection refused" },
    "asset":     { "status": "healthy",   "ready_ms": 150 },
    "plugin":    { "status": "healthy",   "ready_ms": 90 },
    "aigc":      { "status": "healthy",   "ready_ms": 120 },
    "http":      { "status": "healthy",   "ready_ms": 80 },
    "diagnostic":{ "status": "healthy",   "ready_ms": 50 },
    "sse":       { "status": "healthy",   "ready_ms": 60 },
    "workbench": { "status": "healthy",   "ready_ms": 30 }
  }
}
```

**字段约束**：

| 字段 | 类型 | 必填 | 说明 |
|------|------|:----:|------|
| `checked_at` | ISO 8601 string | ✅ | 联通检测时间戳 |
| `sources` | Object<LogSource, SourceReadiness> | ✅ | 10 个 source 完整列表 |
| `sources[X].status` | `"healthy" \| "unhealthy"` | ✅ | 二态（启动检测只看 healthy/unhealthy） |
| `sources[X].ready_ms` | number | 仅 healthy | 启动耗时（毫秒） |
| `sources[X].error` | string | 仅 unhealthy | 错误描述（人类可读） |

### 5.2 旧路径 301 重定向

```http
GET /api/diagnostic/issues HTTP/1.1
```

```http
HTTP/1.1 301 Moved Permanently
Location: /api/diagnostics/issues
Content-Length: 0
```

> 路由参数透传：`/api/diagnostic/issues/{id}` 重定向到 `/api/diagnostics/issues/{id}` 时，`{id}` 从 Path 提取并填入新 URL。

### 5.3 前端 store 扩展（useAppConfigStore + ModuleConfigContribution）

```typescript
// src/shared/types/moduleConfigContribution.ts（已有）
// 19 在 src/shared/module-registry.tsx 末尾追加：

export const DIAGNOSTIC_HEALTH_CONTRIBUTION: ModuleConfigContribution = {
  moduleId: 'diagnostic',
  moduleName: '诊断',
  order: 90,
  categories: [
    {
      id: 'diagnostic-health',
      label: '源健康度',
      fields: [
        {
          key: 'diagnostic.sourceHealthThresholdMs',
          label: '源活跃度阈值（ms）',
          description: '超过该时长无新消息视为沉寂',
          type: 'slider',
          min: 5000,
          max: 300000,
          step: 5000,
          defaultValue: 30000,
        },
        {
          key: 'diagnostic.sourceHealthCheckIntervalMs',
          label: '扫描周期（ms）',
          description: '周期 timer 触发间隔',
          type: 'slider',
          min: 1000,
          max: 30000,
          step: 1000,
          defaultValue: 5000,
        },
        {
          key: 'diagnostic.sourceHealthDiagCooldownMs',
          label: '诊断防抖时长（ms）',
          description: '同一 source 沉寂日志 emit 间隔',
          type: 'slider',
          min: 10000,
          max: 600000,
          step: 10000,
          defaultValue: 60000,
        },
      ],
    },
  ],
};
```

### 5.4 TypeScript 类型定义

```typescript
// src/types/sourceHealth.ts（新增）

export type LogSource =
  | 'axum' | 'scanner' | 'db' | 'asset' | 'plugin'
  | 'aigc' | 'http' | 'diagnostic' | 'sse' | 'workbench';

export type SourceHealthStatus = 'healthy' | 'idle' | 'unhealthy';

export type SourceReadinessStatus = 'healthy' | 'unhealthy';

export interface SourceReadiness {
  status: SourceReadinessStatus;
  ready_ms?: number;
  error?: string;
}

export interface ConnectivityResponse {
  checked_at: string; // ISO 8601
  sources: Record<LogSource, SourceReadiness>;
}

export type SourceHealthMap = Record<LogSource, SourceHealthStatus>;
```

---

## 6. 组件契约

### 6.1 LogFilterBar 改动（向后兼容）

**文件**：`src/components/bottom-panel/logs/LogFilterBar.tsx`

**改动点**：

- 每个 source 按钮右上角叠加 **2×2 圆点**（absolute top-0 right-0）
- 圆点颜色通过 className 控制（`source-health--healthy/idle/unhealthy`）
- 新增 props：`sourceHealth?: SourceHealthMap`（可选）
- **向后兼容**：不传 props 时保持原行为（不渲染圆点）

**API 签名**：

```typescript
interface LogFilterBarProps {
  activeSources: Set<LogSource>;
  onToggle: (source: LogSource) => void;
  sourceHealth?: SourceHealthMap; // 新增（可选）
  // ... 其他既有 props
}
```

### 6.2 useSourceHealth hook（新增）

**文件**：`src/hooks/useSourceHealth.ts`

**职责**：

- 维护 `lastSeenBySource: Map<LogSource, number>`
- 每次 `useLogStream` 收到新 entry 时更新对应 source
- 定时扫描输出 `healthMap: Record<LogSource, SourceHealthStatus>`
- 集成启动联通结果

**API 签名**：

```typescript
export function useSourceHealth(options?: {
  checkIntervalMs?: number;     // 默认 5000
  thresholdMs?: number;         // 默认 30000（从 store 读）
  cooldownMs?: number;          // 默认 60000
}): {
  healthMap: SourceHealthMap;
  lastSeenBySource: Map<LogSource, number>;
  isReady: boolean;             // 联通检测完成
  startTime: number;            // 用于相对时间显示
};
```

**依赖**：

- `useLogStream()` — 监听新 entry
- `useAppConfigStore` — 读 `sourceHealthThresholdMs` / `sourceHealthCheckIntervalMs` / `sourceHealthDiagCooldownMs`
- `emit_diagnostic_issue` — 沉寂时写日志

### 6.3 SourceHealthBanner（新增）

**文件**：`src/components/bottom-panel/logs/SourceHealthBanner.tsx`

**位置**：SseReconnectBanner 下方（同级别 banner）

**行为**：

- 监听 `useSourceHealth` 的 `healthMap`
- 过滤 `idle` / `unhealthy` 的 source
- 文案格式：
  - idle:「AXUM 已沉寂 35s」
  - unhealthy:「SCANNER 启动失败: connection refused」
- **折叠**：超过 3 个 source 异常时显示「N 个 source 异常」+ 展开按钮
- 状态变化时 200ms 淡入淡出动画

**视觉规范**：见 [prototypes/03-styles.md](./prototypes/03-styles.md)

### 6.4 api-client 集中化（diagnosticsApi 新增）

**文件**：`src/shared/api-client.ts`

**改动**：

```typescript
// 现有 logsApi 之后追加
export const diagnosticsApi = {
  getConnectivity: () =>
    fetch('/api/diagnostics/connectivity').then(handleResponse<ConnectivityResponse>),

  listIssues: () =>
    fetch('/api/diagnostics/issues').then(handleResponse<DiagnosticIssue[]>),

  clearResolvedIssues: () =>
    fetch('/api/diagnostics/issues', { method: 'DELETE' })
      .then(handleResponse<void>),

  deleteOneIssue: (id: string) =>
    fetch(`/api/diagnostics/issues/${id}`, { method: 'DELETE' })
      .then(handleResponse<void>),

  exportBundle: () =>
    fetch('/api/diagnostics/export').then(handleResponse<Blob>),
};
```

**调用方迁移**：

- 15 消费方（如有 `fetch('/api/diagnostic/...')` 字面调用）→ 统一改用 `diagnosticsApi.X()`
- grep 验证：`grep -r "fetch.*'/api/diagnostic[^s]'" src/` 零命中

### 6.5 后端 18-diagnostic 路由迁移

**文件**：`src-tauri/src/api/diagnostic.rs`

**改动**：

```rust
pub fn build_routes() -> axum::Router<AppState> {
    use axum::routing::{delete, get};
    use axum::response::Redirect;

    // 新路径（v0.2 之后唯一保留）
    let new_routes = axum::Router::new()
        .route("/api/diagnostics/issues",
            get(list_issues).delete(clear_resolved_issues))
        .route("/api/diagnostics/issues/{id}", delete(delete_one_issue))
        .route("/api/diagnostics/export", get(export_diagnostic_bundle))
        .route("/api/diagnostics/connectivity", get(connectivity));

    // 旧路径（仅 v0.1 → v0.2 期间保留，301 → 新路径）
    let legacy_redirects = axum::Router::new()
        .route("/api/diagnostic/issues",
            get(|| async { Redirect::permanent("/api/diagnostics/issues") }))
        .route("/api/diagnostic/issues/{id}",
            delete(|Path(id): Path<String>| async move {
                Redirect::permanent(format!("/api/diagnostics/issues/{}", id))
            }))
        .route("/api/diagnostic/export",
            get(|| async { Redirect::permanent("/api/diagnostics/export") }));

    new_routes.merge(legacy_redirects)
}
```

> 🛑 **路由参数透传**：旧路径 `{id}` 重定向必须用 `Path<String>` extractor 接管。

---

## 7. 非功能需求

### 7.1 性能

| 指标 | 目标 | 测量方式 |
|------|------|---------|
| 联通测试响应时间 | < 200ms | `curl -w "%{time_total}"` |
| timer 扫描耗时 | < 5ms（10 source × 简单比较） | performance API |
| 圆点状态切换渲染 | < 16ms（60 FPS） | React DevTools Profiler |
| 沉寂日志 emit 防抖 | 60s 窗口内仅 1 次 | 单元测试断言 mock 调用次数 |

### 7.2 兼容性

- **18-diagnostic 旧路径**：双路由注册 1 个 release（v0.1 → v0.2），v0.2 删除
- **现有 LogFilterBar 调用方**：无需修改（`sourceHealth` props 可选）
- **useLogStream 调用方**：无破坏性变化
- **TypeScript 严格模式**：通过 `tsc --noEmit` 0 errors

### 7.3 可观察性

- **diagnostic 日志条目**含字段：`source` / `lastSeenMs` / `thresholdMs` / `firstSeenIdleAt`
- **SourceHealthBanner hover tooltip**显示详细时间戳：「AXUM 最后消息: 2026-07-11 12:00:25（已沉寂 35s）」
- **结构化日志**：`tracing` emit 包含 `change=19-source-health-monitor` 标签

### 7.4 可访问性（a11y）

- 圆点带 `aria-label`：「AXUM 状态：健康 / 沉寂 35s / 启动失败」
- 圆点颜色 + 形状双通道（绿/灰/红 + 圆点/斜纹/叉号，备用）
- SourceHealthBanner `role="status"` + `aria-live="polite"`

---

## 8. 风险与缓解（重述 proposal R1-R11，Phase 1 Context 已确认 LOW）

| # | 风险 | 等级 | 缓解 |
|---|------|:----:|------|
| R1 | 后端启动时序：10 source readiness 检测必须等所有 service init 完成 | 🟡 M | 后端用 `tokio::sync::OnceCell` 缓存 readiness，启动后 1s 第一次请求时强制刷新 |
| R2 | SSE 消息 `source` 字段是否可靠（必须非空） | 🟢 L | 既有 `services\logs\layer.rs` 已保证非空 |
| R3 | SettingsPage 存在性 | ✅ | 已确认存在 SystemSettingsPage（via ModuleConfigContribution） |
| R4 | 圆点视觉对 2×2 像素要求严格（高 DPI 屏幕） | 🟢 L | 用 `box-shadow` 双重描边确保 1px 视觉等效 |
| R5 | 周期 timer 与 SSE 重连竞态 | 🟡 M | `useSourceHealth` 内部监听 SSE status，断开时暂停 timer |
| R6 | emit_diagnostic_issue 风暴 | 🟢 L | emit 失败时静默吞掉（不递归抛错） |
| R7 | 跨 change 协调：与 12-bottom-panel-logs 复用 useLogStream | 🟡 M | Phase 1 Context 已确认 12 已合并 |
| **R8** | **18-diagnostic 破坏性迁移影响未消费方** | 🟡 M | M1-M5 完整迁移策略；M3 测试覆盖双路径一致 |
| **R9** | **15 contract 文档回流校准未及时** | 🟡 M | C28 显式纳入 DoD；contract-writer 24h 内完成 |
| **R10** | **旧路径 1 个 release 后忘记删除** | 🟢 L | 1 个 release 后纳入 v0.2 cleanup backlog；M4 显式定义 |
| **R11** | **19 膨胀到 2-3 天工作量** | 🟡 M | 用户决策（proposal §10）：单 PR 完整提交 |

---

## 9. 测试策略

### 9.1 单元测试（≥ 10 个）

| 文件 | 测试数 | 覆盖点 |
|------|:----:|--------|
| `useSourceHealth.test.ts` | 5 | hook 状态机、lastSeen 更新、timer 清理、阈值变更联动、emit 幂等 |
| `LogFilterBar.health.test.tsx` | 3 | 圆点 className 切换、tooltip 文案、向后兼容（不传 props） |
| `settingsStore.test.ts` | 2 | 字段初始化、persist 持久化 |
| **合计** | **10** | — |

### 9.2 集成测试（≥ 3 个）

| 文件 | 测试数 | 覆盖点 |
|------|:----:|--------|
| `connectivity_api_test.rs` | 1 | 联通 API JSON shape + 10 source 完整 |
| `SourceHealthBanner.test.tsx` | 1 | banner 文案 + 折叠行为 |
| `settings_health_integration.test.tsx` | 1 | 滑块拖动 → 圆点实时变化 |
| **合计** | **3** | — |

### 9.3 18-diagnostic 迁移测试

| 测试 | 验证 |
|------|------|
| `contract_test_new_path` | 18 个 contract test 改用 `/api/diagnostics/*` 路径 |
| `contract_test_old_path_301` | 4 个旧路径返回 301 + Location 头 |
| `contract_test_path_equivalence` | 旧路径 301 跟随后的响应 ≡ 新路径直接响应 |
| **合计** | **22 个**（18 改 + 4 旧兼容） |

### 9.4 E2E（4 个）

见 §4 E2E 1-4。

### 9.5 覆盖率目标

- 单元测试：≥ 80%（hook + 组件 + store）
- 关键路径 100%：状态机转移、emit 幂等、配置联动

---

## 10. 依赖与上下游

### 10.1 上游依赖

| 依赖 | 版本 / 状态 | 用途 |
|------|------------|------|
| 18-diagnostic-issues-api | ✅ 已落地 | 4 端点权威定义（C24 修改目标） |
| 15-bottom-panel-problems | ✅ 已落地 | 15 消费方 contract（C28 回流目标） |
| 12-bottom-panel-logs | ✅ 已落地 | useLogStream 复用基线 |
| 10-app-shell | ✅ 已落地 | ModuleConfigContribution 协议（§4） |
| 11-bottom-panel-shared | ✅ 已落地 | BottomPanel 公共组件 |

### 10.2 下游消费者

| 消费者 | 影响 |
|--------|------|
| 未来 LogsView 增强 | 直接受益于 source 健康度可视化 |
| 22-assets-management（待定） | 可借鉴 useSourceHealth 设计资产管理健康度 |
| 整体 UX | 启动可观测性 + 异常反馈通道补全 |

---

## 11. 实施拆分（用户决策 §10 R11）

> 用户决策（proposal §10 R11）：**单 PR 完整提交**（不拆 19-A/19-B）

**实施顺序**（commit 拆分）：

1. **commit 1**：后端联通 API + 18-diagnostic 路由迁移（M1 + 新增 connectivity handler）
2. **commit 2**：后端 22 个 contract test（18 改 + 4 旧兼容）
3. **commit 3**：前端 `diagnosticsApi` 集中化（C25）
4. **commit 4**：前端 `useSourceHealth` hook + `useLogStream` 集成
5. **commit 5**：前端 `LogFilterBar` 圆点 + `SourceHealthBanner`
6. **commit 6**：前端 `ModuleConfigContribution` 接入 SystemSettingsPage
7. **commit 7**：视觉回归 + E2E 测试
8. **commit 8**：文档全量同步（C27 + C28 + ARCHITECTURE）

---

## 12. Open Questions（待用户决策）

> v1 5 项 OQ，v2 已解决 2 项（OQ1 编号、OQ2 路径前缀决策完成）。剩 3 项：

- **OQ3**: timer 周期 5s 是否可配置？（proposal 暂定**可配置**——已加入 §5.3 滑块）
- **OQ4**: 暗色主题下圆点对比度？#2ecc71 绿 / #95a5a6 灰 / #e74c3c 红（在 #1a1a1a 下对比度均 ≥ 3:1）
- **OQ5**: 18-diagnostic 旧路径保留期？**1 release（推荐）** vs 无限期（已写入 NG9）

> 🆕 **OQ6（spec 阶段新增）**：圆点点击是否需要 popover 详细状态？proposal C12 仅定义 hover tooltip，spec 阶段建议**仅 tooltip**，不引入 popover（降低 UX 复杂度）。

---

## 13. DoD（Definition of Done）

### 13.1 功能性

- [ ] 后端 `GET /api/diagnostics/connectivity` 返回 200 + 正确 JSON shape
- [ ] 前端 1.5s 内显示启动联通结果
- [ ] 运行时沉寂检测准确（mock 35s 前 lastSeen → 灰点；mock 5s 前 → 绿点）
- [ ] 配置化阈值生效（设置页修改 → UI 实时变化）
- [ ] 双重反馈：AXUM 沉寂 → (a) emit warn 日志；(b) SourceHealthBanner 显示
- [ ] 启动失败分组：SCANNER 启动失败时 banner 单独标注「启动失败」

### 13.2 18-diagnostic 迁移

- [ ] **C24** 后端 4 个路由注册路径字符串全部 `/api/diagnostics/*`（带 s）
- [ ] **C25** 前端 `api-client.ts` 新增 `diagnosticsApi` 集中化 client
- [ ] **C26** M1 双路由注册：旧路径 301 + Location 头正确
- [ ] **C26** M1 双路由注册：新路径直接 200
- [ ] **C27** 18-diagnostic docs/ 4 文件 ~30 处 URL 字符串同步
- [ ] **C28** 15 contract §1.1.1/1.2.1/1.3.1/1.4.1 4 处 URL 同步
- [ ] **M3** 22 个 contract test 全过
- [ ] ARCHITECTURE.md / docs/contracts/api-contracts.md 同步
- [ ] `grep -r '/api/diagnostic[^s]' docs/ src/ src-tauri/src/ src-tauri/tests/` 排除归档后零命中

### 13.3 非功能性

- [ ] 单元测试覆盖率 ≥ 80%
- [ ] 视觉回归测试通过（3 状态截图 + tooltip 截图）
- [ ] `detect_changes()` 输出符合预期（影响面 < 15 文件）
- [ ] 无 N+1 / 无内存泄漏（timer 清理 / map 容量上限）
- [ ] 暗色 / 亮色主题下圆点均可识别（对比度 ≥ 3:1）

### 13.4 全栈工作流

- [ ] Phase 2-9 全部 PASS（Proposal → Context → Spec → Contract → Plan → Code → Review → Doc-Sync → Commit）
- [ ] GitNexus impact() 风险等级 ≤ MEDIUM
- [ ] 视觉验收（vision-audit）通过
- [ ] E2E 全链路通过

---

## 14. 关联文档

| 引用 | 路径 | 用途 |
|------|------|------|
| Proposal | [proposal.md](./proposal.md) | Phase 2 决策基础 |
| 设计标准 | [standards/module-integration.md](../../../standards/module-integration.md) | UI 接入规范 |
| 18-diagnostic 提案 | [../18-diagnostic-issues-api/proposal.md](../18-diagnostic-issues-api/proposal.md) | 迁移目标 |
| 18-diagnostic 设计 | [../18-diagnostic-issues-api/design.md](../18-diagnostic-issues-api/design.md) | D1 路由决策 |
| 18-diagnostic 契约 | [../18-diagnostic-issues-api/contracts/api-contracts.md](../18-diagnostic-issues-api/contracts/api-contracts.md) | 4 端点权威定义 |
| 15 消费方契约 | [../15-bottom-panel-problems/contracts/api-contracts.md](../15-bottom-panel-problems/contracts/api-contracts.md) | C28 回流目标 |
| 12-bottom-panel-logs | [../12-bottom-panel-logs/spec.md](../12-bottom-panel-logs/spec.md) | useLogStream 复用基线 |
| 10-app-shell | [../10-app-shell/module-integration-standard.md](../10-app-shell/module-integration-standard.md) | ModuleConfigContribution 协议 |
| 项目架构 | `docs/ARCHITECTURE.md` | 诊断子系统定位 |
| Schema 权威 | `docs/contracts/schema.sql` | diagnostic_issues 表 DDL |
| 既有 api-client | `src/shared/api-client.ts` | `logsApi` 同形新增 `diagnosticsApi` |
| 原型 | [prototypes/](./prototypes/) | 5 段必出 |

---

**End of Spec v1** — 主上下文请用户审批后 → Phase 4 Contract。
