---
layer: fact
---

# Store Contracts — 00-03-diagnostic Store 契约

> **模块**: 00-03-diagnostic（诊断与健康监控）
> **权威源**: `src/shared/stores/diagnosticStore.ts` Zustand Store
> **项目级契约引用**: `docs/specs/contracts/store-contracts.md`
> **变更类型**: ADDITIVE（Review 已实现 Store + Hooks）

---

## §1 diagnosticStore — 诊断状态管理

### 1.1 Store 标识

| 属性 | 值 |
|------|-----|
| 文件 | `src/shared/stores/diagnosticStore.ts` |
| 框架 | Zustand + `persist` middleware |
| persist key | `aigc-diagnostic-store-v1` |
| 存储后端 | `localStorage`（降级内存） |

### 1.2 State 接口

```typescript
interface DiagnosticState {
  // ── 诊断问题 ──
  issues: DiagnosticIssue[];        // 从 API 获取的最新列表
  selectedIssueId: string | null;   // 当前选中问题 ID

  // ── 源健康配置（持久化）──
  sourceHealthThresholdMs: number;       // 默认 30000
  sourceHealthCheckIntervalMs: number;   // 默认 5000
  sourceHealthDiagCooldownMs: number;    // 默认 60000

  // ── 连通性数据 ──
  connectivity: SourceHealthMap;          // 10 source × status
  connectivityCheckedAt: string | null;   // 上次检测 ISO 8601
  connectivityError: string | null;       // 检测错误消息
}
```

> **注**: 反馈环形缓冲 (`ringBuffer`) 和去重 Map (`dedupMap`) **不在本 Store**，
> 单一来源在 [`src/support/feedback.ts`](../../../../src/support/feedback.ts) 的模块级 state
> （`recentIncidents` / `recentShown` + `shouldSkipNotification()` / `markShown()`）。
> 详见 [src/support/feedback.ts](../../../../src/support/feedback.ts) §recordIncident / shouldSkipNotification。

### 1.3 Actions

| Action | 签名 | 说明 |
|--------|------|------|
| `setThresholdMs` | `(ms: number) => void` | 设置活跃度阈值（SH-CONFIG 校验） |
| `setCheckIntervalMs` | `(ms: number) => void` | 设置扫描间隔（SH-CONFIG 校验） |
| `setDiagCooldownMs` | `(ms: number) => void` | 设置诊断冷却（SH-CONFIG 校验） |
| `setAllHealthConfig` | `(t: number, c: number, d: number) => void` | 批量设置 3 项（仅最终组合校验） |
| `setConnectivity` | `(data: SourceHealthMap) => void` | 设置连通性数据 + 更新 checkedAt |
| `addIssue` | `(issue: DiagnosticIssue) => void` | 追加问题到列表头部 |
| `setIssues` | `(issues: DiagnosticIssue[]) => void` | 替换整个问题列表 |
| `selectIssue` | `(id: string \| null) => void` | 设置选中问题 |
| `dismissIssue` | `(id: string) => void` | 从列表移除（乐观删除） |
| `clearResolved` | `() => void` | 过滤掉所有 `resolved=true` 的问题 |

### 1.4 SH-CONFIG 约束

| 约束 ID | 规则 |
|---------|------|
| SH-CONFIG-001 | `checkIntervalMs < thresholdMs` |
| SH-CONFIG-001 | `diagCooldownMs >= thresholdMs` |
| SH-CONFIG-001 | `thresholdMs / checkIntervalMs >= 2` |
| SH-CONFIG-002 | 所有值 > 0 且为有限数 |
| SH-CONFIG-002 | `thresholdMs` in [5000, 300000] |
| SH-CONFIG-002 | `checkIntervalMs` in [1000, 30000] |
| SH-CONFIG-002 | `diagCooldownMs` in [10000, 600000] |

**失败行为**: 违反任一约束 → `throw Error(messages.join('; '))` — 不静默写入非法值。

### 1.5 持久化范围

仅持久化 3 个配置字段（`partialize`）：

```typescript
partialize: (state) => ({
  sourceHealthThresholdMs: state.sourceHealthThresholdMs,
  sourceHealthCheckIntervalMs: state.sourceHealthCheckIntervalMs,
  sourceHealthDiagCooldownMs: state.sourceHealthDiagCooldownMs,
})
```

`issues`、`connectivity` **不持久化**（运行时态数据）。
反馈环形缓冲在 `src/support/feedback.ts` 模块级 state，不进 store。

### 1.6 持久化合并策略

```typescript
merge: (persisted, current) => ({
  ...current,  // 保留当前默认值
  // 仅覆盖配置字段
  sourceHealthThresholdMs: persisted?.sourceHealthThresholdMs ?? current.sourceHealthThresholdMs,
  // ...
})
```

---

## §2 useDiagnosticIssues Hook

### 2.1 接口

```typescript
// src/shared/hooks/useDiagnosticIssues.ts
interface UseDiagnosticIssuesReturn {
  issues: DiagnosticIssue[];
  total: number;
  unresolved: number;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;              // 重新获取（设置 isRefreshing）
  retryConnectivity: (source: string) => Promise<void>;  // 重试连通性
  dismissIssue: (id: string) => Promise<void>;  // 乐观删除 + API 调用
}

interface UseDiagnosticIssuesOptions {
  resolved?: boolean;
  source?: string;
}
```

### 2.2 乐观删除行为

```
dismissIssue(id)
  ├── Step 1: UI 立即移除 issue (乐观更新)
  ├── Step 2: API DELETE /api/diagnostics/issues/{id}
  │   ├── 成功 (2xx) → 完成
  │   ├── 404 → 静默成功（已删除）
  │   └── 其他错误 → 回滚（恢复原 issues 列表）
  └── Step 3: 错误时 setError(msg)
```

### 2.3 首次加载

Hook 在 `useEffect` 中自动调用 `getIssues()`，`isLoading` 初始为 `true`。

---

## §3 useSourceHealth Hook

> **权威源**: [`src/hooks/useSourceHealth.ts`](../../../../src/hooks/useSourceHealth.ts)
> （生产版本，规范定义见 `docs/specs/changes/19-source-health-monitor/`）。
> 之前的 `src/shared/hooks/useSourceHealth.ts` 简化版已删除（emit 逻辑不完整，与生产路径重复）。

### 3.1 接口

```typescript
// src/hooks/useSourceHealth.ts
interface UseSourceHealthResult {
  healthMap: SourceHealthMap;                       // source → 'healthy' | 'idle' | 'unhealthy'
  detailedHealth: Record<LogSource, SourceHealth>;  // 含 lastSeenMs / idleDurationMs
  lastSeenBySource: Map<LogSource, number>;
  isReady: boolean;
  startTime: number;
  retryConnectivity: () => Promise<void>;
}

interface UseSourceHealthOptions {
  thresholdMs?: number;
  checkIntervalMs?: number;
  cooldownMs?: number;
  onIdleSource?: (event: {
    source: LogSource;
    idleDurationMs: number;
    lastSeenMs: number;
    thresholdMs: number;
    firstSeenIdleAtMs: number;
  }) => void;
  connectivityDelayMs?: number;                     // 默认 1000
}
```

### 3.2 核心行为

1. **配置来源**: 从 `useAppConfigStore` 读取 `thresholdMs` / `checkIntervalMs` / `cooldownMs`
2. **timer 扫描**: 每 `checkIntervalMs` 遍历 `ALL_SOURCES` (10 source)
3. **状态机三态**: `healthy` / `idle` / `unhealthy`
4. **emit 幂等 (INV-EV-04)**: 同一 source 在 `cooldownMs` 内仅触发 `onIdleSource` 回调 1 次
   + `firstSeenIdleAtMs` 锁定 idle 周期（INV-SH-06）
5. **联通检测**: 启动 `connectivityDelayMs`（默认 1s）后调用 `diagnosticsApi.getConnectivity()`
   初始化 `healthMap` 的 healthy/unhealthy 状态
6. **SSE 监听**:
   - `logs:log` → 更新 `lastSeenBySource` + healthy/idle 状态机反转
   - `logs:status` disconnect → timer 暂停（R5 缓解）
   - `logs:status` reconnect → timer 恢复

### 3.3 默认行为 vs 显式回调

- 未注入 `onIdleSource` 时，idle 转换默认 `console.warn`（便于开发调试）。
- 注入 `onIdleSource` 后，调用方可在回调中触发 `emit_diagnostic_issue`。

---

## §4 不变式（Invariants）

| ID | 描述 |
|----|------|
| **INV-STORE-01** | SH-CONFIG 任何字段非法 → throw Error |
| **INV-STORE-02** | localStorage 不可用时降级内存（不崩溃） |
| **INV-STORE-03** | `setAllHealthConfig` 仅校验最终组合（不检查过渡状态） |
| **INV-FEEDBACK-01** | 反馈环形缓冲 20 条 FIFO（`src/support/feedback.ts` `recentIncidents`） |
| **INV-FEEDBACK-02** | 去重窗口 3s + Map 上限 50（`src/support/feedback.ts` `recentShown`） |
