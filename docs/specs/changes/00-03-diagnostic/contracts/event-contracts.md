---
layer: fact
---

# Event Contracts — 00-03-diagnostic 事件契约

> **模块**: 00-03-diagnostic（诊断与健康监控）
> **权威源**: `src-tauri/src/services/diagnostic.rs` emit 公共 API + `src/shared/hooks/useSourceHealth.ts` SSE 监听
> **项目级契约引用**: `docs/specs/contracts/event-contracts.md`
> **变更类型**: ADDITIVE（Review 已实现事件）

---

## §1 事件架构

```
┌───────────────────────────────────────────────────┐
│              后端 (Rust / Axum)                     │
│  emit_diagnostic_issue() ── runtime emit           │
│  connectivity API ── OnceCell 缓存                 │
└──────┬────────────────────────────────────────────┘
       │ Tauri emit (diagnostic:issue)
       ▼
┌──────────────────────────────────────────────────┐
│              前端 (React / Zustand)                │
│  useSourceHealth hook ── 10-source 定时扫描       │
│  diagnostic:issue → diagnosticStore.addIssue()    │
│  logs:log SSE → lastSeenBySource 更新时间戳        │
│  logs:status SSE → Pause/Resume 定时器             │
└──────────────────────────────────────────────────┘
```

---

## §2 `diagnostic:issue` — 新诊断问题事件

### 2.1 触发方（后端 emit）

```rust
// src-tauri/src/services/diagnostic.rs:28-35
pub fn emit_diagnostic_issue(
    pool: &SqlitePool,                    // SQLite 连接池
    level: DiagnosticLevel,               // error/warning/info
    source: DiagnosticSource,             // api/react/scanner/plugin/manual/unhandledrejection
    description: &str,                    // 简短描述
    context: Value,                       // 任意 JSON {request_id, url, stack, ...}
    code: Option<i32>,                    // 业务错误码（可空）
) -> Result<(), AppError>
```

### 2.2 行为契约

1. 生成 UUID v4 → INSERT `diagnostic_issues`
2. `tokio::task::block_in_place` + 同步 INSERT — 防高频阻塞 async runtime
3. 返回 `Result<(), AppError>` — **emit 失败不阻断主流程**（D6 决策）

### 2.3 消费方（前端）

```typescript
// 通过 Tauri event listen 接收
// event name: "diagnostic:issue"
// payload: DiagnosticIssue (与 GET /issues 响应字段一致)
```

### 2.4 失败语义

- 写入失败 → `AppError::Critical { code: 100001 }`（非阻断）
- 调用方 pattern：
  ```rust
  if let Err(e) = emit_diagnostic_issue(&pool, ...) {
      tracing::warn!("emit failed: {}", e);
  }
  ```

---

## §3 `diagnostic:source_health` — 源健康状态变更

### 3.1 触发机制（前端 timer 驱动）

`useSourceHealth` hook 每 `checkIntervalMs` 扫描 10 source 的 `lastSeenBySource`:

```
timer 触发
  ↓
遍历 ALL_SOURCES (10 source)
  ↓
now - lastSeenBySource[src] >= thresholdMs ?
  ├── 否 → 状态 green (有活跃日志)
  └── 是 → 状态 gray (沉寂)
       └── cooldown 期内? → 跳过 emit
       └── cooldown 期外? → emit 'diagnostic:source_health' + 记录 cooldown
```

### 3.2 状态机

| 当前状态 | 触发条件 | 下一状态 | 动作 |
|---------|---------|---------|------|
| green | `logs:log` SSE 消息到达 | green | 更新 `lastSeenBySource` |
| green | timer 扫描 `now - lastSeen >= thresholdMs` | gray | emit `diagnostic:source_health` |
| gray | `logs:log` SSE 消息到达 | green | 更新 `lastSeenBySource` |
| any | SSE `logs:status` disconnect | gray (全部) | timer 暂停 |
| gray (全部) | SSE `logs:status` reconnect | 立即全量扫描 | timer 恢复 |

### 3.3 emit 幂等

- 冷却窗口: `sourceHealthDiagCooldownMs`（默认 60s）
- 策略: 同一 source 在冷却窗口内仅 emit 1 次
- 存储: `cooldowns: Map<string, number>`（source → 上次 emit 时间）

---

## §4 SSE 事件流

### 4.1 依赖的 SSE 事件

| SSE Event | 来源 | 用途 | 消费方 |
|-----------|------|------|--------|
| `logs:log` | `/api/logs/stream` | 更新 `lastSeenBySource` → 驱动沉寂检测 | `useSourceHealth` |
| `logs:status` | `/api/logs/stream` | SSE 断连/重连 → Pause/Resume timer | `useSourceHealth` |

### 4.2 事件数据格式

**logs:log**:
```typescript
{
  source: LogSource;  // 10 source 之一
  // ... other log fields
}
```

**logs:status**:
```typescript
{
  status: 'open' | 'error' | 'connecting';
}
```

### 4.3 SSE 断开处理

- `status !== 'open'` 且 `status !== 'connecting'` → 判定为断开
- 断开时: `isPaused = true`, timer 暂停, 全部 10 source dot 变 gray
- 重连时: `isPaused = false`, timer 恢复, 立即全量扫描

---

## §5 事件契约约束

| 约束 | 描述 |
|------|------|
| **命名空间隔离** | diagnostic 事件前缀 `diagnostic:`，不与 `scan:` / `logs:` / `model.` / `task.` 冲突 |
| **错误隔离** | CustomEvent dispatch 原生支持单个 handler 抛异常不阻塞其他 handler |
| **emit 失败不阻断** | `emit_diagnostic_issue()` 返回 Result — 调用方决定 warn 或静默 |
| **cooldown 防止风暴** | 同一 source 60s 内仅 1 次沉寂 emit |

---

## §6 不变式（Invariants）

| ID | 描述 |
|----|------|
| **INV-DIAG-02** | emit 不阻塞（`block_in_place` 保护） |
| **INV-DIAG-03** | emit 失败不阻断主流程（D6） |
| **INV-SH-01** | 三态互斥，同一 source 同时只处于一种状态 |
