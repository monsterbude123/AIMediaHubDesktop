# Validation Rules: 19-source-health-monitor

> **Change**: 19-source-health-monitor | **阶段**: contract (Phase 4)
> **日期**: 2026-07-11
> **核心**: 3 个配置字段边界 + 6 条校验规则 (R1-R6) + 9 个错误码定义
> **关联**: [domain-models.md](domain-models.md) · [api-contracts.md](api-contracts.md) · [events.md](events.md) · [spec.md §5.3](../spec.md#53-前端-store-扩展useappconfigstore--moduleconfigcontribution) · [proposal.md §6 R1-R6](../proposal.md#6-风险与依赖)

---

## 0. 校验总览

| 类别 | 规则数 | 范围 |
|------|:----:|------|
| 配置字段边界 | 9 条（3 字段 × 3 维度 min/max/step） | 前端持久化 |
| 校验规则 | 6 条 (R1-R6) | 跨前后端 + 集成行为 |
| 错误码定义 | 9 个 (SH-CONNECTIVITY/LEGACY/CONFIG/EMIT 前缀) | 跨前后端 |
| 不变式 | 16 条 (INV-SH/SHC/CR/EV) | 跨前后端（详见其他契约文件）|

---

## 1. 配置字段边界表（spec §5.3 权威源）

### 1.1 三字段总览

| 字段 | 默认值 | 最小值 | 最大值 | 步长 | 单位 | 类型 | 持久化 |
|------|--------|:------:|:------:|:----:|------|------|:------:|
| `sourceHealthThresholdMs` | 30000 | 5000 | 300000 | 5000 | 毫秒 | `number` | ✅ |
| `sourceHealthCheckIntervalMs` | 5000 | 1000 | 30000 | 1000 | 毫秒 | `number` | ✅ |
| `sourceHealthDiagCooldownMs` | 60000 | 10000 | 600000 | 10000 | 毫秒 | `number` | ✅ |

### 1.2 字段 × 维度交叉表

#### 1.2.1 `sourceHealthThresholdMs`（源活跃度阈值）

| 维度 | 范围 | 错误处理 |
|------|------|---------|
| **最小值** | 5000 ms（5 秒） | < 5000 → 截断为 5000（spec §5.3 滑块 min）|
| **最大值** | 300000 ms（5 分钟） | > 300000 → 截断为 300000（spec §5.3 滑块 max）|
| **步长** | 5000 ms | 非整数倍 → 圆整到最近步长（如 23456 → 25000）|
| **NaN** | — | migrate 降级为默认值 30000 |
| **负数** | — | migrate 降级为默认值 30000 |
| **小数** | — | 圆整为整数（向下取整） |

#### 1.2.2 `sourceHealthCheckIntervalMs`（扫描周期）

| 维度 | 范围 | 错误处理 |
|------|------|---------|
| **最小值** | 1000 ms（1 秒） | < 1000 → 截断为 1000（spec §5.3 滑块 min）|
| **最大值** | 30000 ms（30 秒） | > 30000 → 截断为 30000（spec §5.3 滑块 max）|
| **步长** | 1000 ms | 非整数倍 → 圆整到最近步长 |
| **NaN** | — | migrate 降级为默认值 5000 |
| **负数** | — | migrate 降级为默认值 5000 |

#### 1.2.3 `sourceHealthDiagCooldownMs`（诊断防抖时长）

| 维度 | 范围 | 错误处理 |
|------|------|---------|
| **最小值** | 10000 ms（10 秒） | < 10000 → 截断为 10000（spec §5.3 滑块 min）|
| **最大值** | 600000 ms（10 分钟） | > 600000 → 截断为 600000（spec §5.3 滑块 max）|
| **步长** | 10000 ms | 非整数倍 → 圆整到最近步长 |
| **NaN** | — | migrate 降级为默认值 60000 |
| **负数** | — | migrate 降级为默认值 60000 |

### 1.3 字段间关系约束

```
CONSTRAINT-V01: sourceHealthCheckIntervalMs < sourceHealthThresholdMs
                 (扫描周期必须小于阈值, 否则 timer 永远检测不到 idle)

CONSTRAINT-V02: sourceHealthDiagCooldownMs >= sourceHealthThresholdMs
                 (防抖时长 ≥ 阈值, 否则同一 idle 周期内可能 emit 多次)

CONSTRAINT-V03: sourceHealthThresholdMs / sourceHealthCheckIntervalMs >= 2
                 (阈值至少为扫描周期 2 倍, 给状态机留反应时间)
```

**违规处理**：前端不主动校验（**简化设计**），但后端可在 `connectivity` handler 返回 400 时带 `SH-CONFIG-002`。

---

## 2. 校验规则 R1-R6（proposal §6 风险对应的校验）

### 2.1 R1 — 启动时序校验

**规则**：10 source readiness 检测必须等所有 service init 完成。

| 项 | 值 |
|----|----|
| 触发场景 | 启动后 0-1s（service init 阶段）|
| 校验位置 | 后端 `connectivity()` handler |
| 实现 | `tokio::sync::OnceCell<ConnectivityReport>` 缓存 readiness，启动后 1s 第一次请求时强制刷新 |
| 失败处理 | 任一 service 未就绪 → 标记为 `unhealthy`（不阻塞响应）|
| 错误码 | SH-CONNECTIVITY-001（5xx 兜底）|

**契约**：

```rust
// src-tauri/src/api/diagnostic.rs (伪代码)
pub async fn connectivity(State(state): State<AppState>) -> Result<Json<ConnectivityReport>, AppError> {
    // 1. 等待所有 service init（timeout 5s）
    let readiness = state.service_registry.readiness_report().await;
    
    // 2. 构造 10 source × SourceReadiness
    let mut sources = BTreeMap::new();
    for source in ALL_SOURCES {  // 10 项
        match readiness.get(source) {
            Some(Ready) => sources.insert(source, SourceReadiness {
                status: ReadinessStatus::Healthy,
                ready_ms: Some(readiness.elapsed_ms(source)),
            }),
            Some(Failed(err)) => sources.insert(source, SourceReadiness {
                status: ReadinessStatus::Unhealthy,
                error: Some(err.message()),
            }),
            None => sources.insert(source, SourceReadiness {
                status: ReadinessStatus::Unhealthy,
                error: Some("service not registered".to_string()),
            }),
        }
    }
    
    // 3. 包装响应
    Ok(Json(ConnectivityReport {
        checked_at: chrono::Utc::now().to_rfc3339(),
        sources,
    }))
}
```

### 2.2 R2 — SSE 消息 source 字段校验

**规则**：SSE 推送的 `source` 字段必须非空且 ∈ 10 source 联合类型。

| 项 | 值 |
|----|----|
| 触发场景 | 每次 `logs:log` 事件 |
| 校验位置 | 前端 `useSourceHealth` 内部 |
| 实现 | `if (!entry?.source || !ALL_SOURCES.includes(entry.source)) return;` |
| 失败处理 | console.warn + 忽略该事件（**不污染** lastSeenBySource）|
| 错误码 | — （本地日志，不上报 diagnostic）|

**契约**：

```typescript
// src/hooks/useSourceHealth.ts
const ALL_SOURCES: LogSource[] = [
  'axum', 'scanner', 'db', 'asset', 'plugin',
  'aigc', 'http', 'diagnostic', 'sse', 'workbench',
];

const handler = (e: Event) => {
  const entry = (e as CustomEvent<LogEntry>).detail;
  if (!entry?.source || !ALL_SOURCES.includes(entry.source)) {
    console.warn('[useSourceHealth] invalid log source:', entry?.source);
    return;  // INV-EV-02
  }
  // ... 更新 lastSeenBySource
};
```

### 2.3 R3 — 配置边界校验

**规则**：3 配置字段值必须 ∈ 对应 [min, max] 区间。

| 项 | 值 |
|----|----|
| 触发场景 | (a) SystemSettingsPage 滑块拖动（前端）；(b) localStorage 读取（migrate）|
| 校验位置 | (a) 前端 10 store migrate function；(b) 字段 setter |
| 实现 | (a) clamp 到 [min, max]；(b) 越界 → 截断为边界值 |
| 失败处理 | migrate 降级为 DEFAULT（见 §3 SH-CONFIG-001/002）|
| 错误码 | SH-CONFIG-001/002 |

**契约**：

```typescript
// src/types/sourceHealthConfig.ts (与 10 store migrate 配合)
import type { SourceHealthConfigFields } from '@/types/sourceHealthConfig';
import { DEFAULT_SOURCE_HEALTH_CONFIG, SOURCE_HEALTH_CONFIG_BOUNDS } from '@/types/sourceHealthConfig';

export function validateSourceHealthConfig(
  raw: unknown,
): { ok: true; value: SourceHealthConfigFields } | { ok: false; reason: 'invalid' } {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'invalid' };
  const obj = raw as Record<string, unknown>;

  const result: SourceHealthConfigFields = { ...DEFAULT_SOURCE_HEALTH_CONFIG };
  for (const bound of SOURCE_HEALTH_CONFIG_BOUNDS) {
    const rawValue = obj[bound.key];
    const n = Number(rawValue);
    if (!Number.isFinite(n) || n < bound.min || n > bound.max) {
      // SH-CONFIG-001/002
      console.warn(`[validateSourceHealthConfig] invalid ${bound.key}:`, rawValue);
      return { ok: false, reason: 'invalid' };
    }
    result[bound.key] = Math.round(n / bound.step) * bound.step;  // 步长圆整
  }
  return { ok: true, value: result };
}

// 10 store migrate function（片段）
migrate: (persisted, version) => {
  if (version === 1) {
    const validation = validateSourceHealthConfig(persisted);
    if (!validation.ok) {
      return { ...DEFAULT_SOURCE_HEALTH_CONFIG };  // 降级
    }
    return validation.value;
  }
  return persisted;
},
```

### 2.4 R4 — 反馈幂等性校验

**规则**：同一 source 在 cooldownMs 窗口内仅 emit 1 次 diagnostic 沉寂日志。

| 项 | 值 |
|----|----|
| 触发场景 | source 状态 healthy → idle 转换时 |
| 校验位置 | 前端 `useSourceHealth` 内部 |
| 实现 | `firstSeenIdleAtMs` 锁定 + `now - firstSeenIdleAtMs >= cooldownMs` 才 emit |
| 失败处理 | cooldown 内跳过 emit，banner 仍显示（去重）|
| 错误码 | — （正常逻辑）|

**契约**（spec Invariant 3）：

```typescript
// src/hooks/useSourceHealth.ts
async function maybeEmitIdleIssue(source: LogSource, idleDurationMs: number) {
  const firstIdle = firstSeenIdleAtMsBySource.get(source);
  const now = Date.now();
  
  // 首次进入 idle → 锁定 firstSeenIdleAtMs
  if (firstIdle === undefined) {
    firstSeenIdleAtMsBySource.set(source, now);
    await emitDiagnosticIssue(/* ... */);
    return;
  }
  
  // 仍在 idle 状态 → 检查 cooldown 窗口
  if (now - firstIdle >= cooldownMs) {
    // cooldown 已过, 但仍在 idle 状态 → 仍不 emit (避免风暴)
    // 仅当状态变化 (healthy→idle 或 idle→healthy→idle) 时才重置 firstSeenIdleAtMs
    return;
  }
}

// 状态机转换时
if (oldStatus === 'healthy' && newStatus === 'idle') {
  firstSeenIdleAtMsBySource.delete(source);  // 重置, 下次 emit
  await maybeEmitIdleIssue(source, idleDurationMs);
}
```

### 2.5 R5 — Timer 与 SSE 竞态校验

**规则**：SSE 断开时 timer 暂停，避免基于过期 lastSeen 误判。

| 项 | 值 |
|----|----|
| 触发场景 | `sse:status` 事件 status='disconnected' |
| 校验位置 | 前端 `useSourceHealth` 内部 useEffect |
| 实现 | `setInterval` 仅在 sseConnected=true 时启动，断开时 clearInterval |
| 失败处理 | timer 暂停，lastSeenBySource 保留（不重置）|
| 错误码 | — （设计内）|

**契约**：

```typescript
// src/hooks/useSourceHealth.ts
const [sseConnected, setSseConnected] = useState(true);

useEffect(() => {
  const handler = (e: Event) => {
    const { status } = (e as CustomEvent<{ status: string }>).detail;
    setSseConnected(status === 'connected' || status === 'connecting');
  };
  window.addEventListener('sse:status', handler);
  return () => window.removeEventListener('sse:status', handler);
}, []);

useEffect(() => {
  if (!sseConnected) return;  // 🛑 SSE 断开 → 不启动 timer
  
  const id = setInterval(() => {
    scanHealthMap(lastSeenBySource, thresholdMs);
  }, checkIntervalMs);
  return () => clearInterval(id);  // unmount / sseConnected=false 时清理
}, [sseConnected, checkIntervalMs, thresholdMs, scanHealthMap]);
```

### 2.6 R6 — Emit 失败处理校验

**规则**：`emit_diagnostic_issue` 失败时静默吞掉（不递归抛错），不阻断主流程。

| 项 | 值 |
|----|----|
| 触发场景 | DB 错误 / 网络错误 / 18 emit 函数返回 Err |
| 校验位置 | 前端 19 useSourceHealth 调用处 |
| 实现 | try/catch + console.warn + 继续执行 |
| 失败处理 | 静默吞掉，banner 仍显示（用户感知不阻断）|
| 错误码 | SH-EMIT-001 |

**契约**：

```typescript
// src/hooks/useSourceHealth.ts
async function safeEmitIdleIssue(source: LogSource, idleDurationMs: number) {
  try {
    await emitDiagnosticIssue({
      level: 'warning',
      source: 'manual',
      description: `${source.toUpperCase()} 已沉寂 ${Math.round(idleDurationMs / 1000)}s`,
      context: { /* ... */ },
    });
  } catch (err) {
    // SH-EMIT-001: 不抛错, 不阻断主流程
    console.warn('[useSourceHealth] emit idle diagnostic failed:', err);
  }
}
```

---

## 3. 错误码定义表

### 3.1 错误码空间

```
SH-<CATEGORY>-<NUMBER>
  ├─ SH-CONNECTIVITY-*  (联通检测相关, 130001-130099)
  ├─ SH-LEGACY-*        (旧路径迁移相关, 130100-130199)
  ├─ SH-CONFIG-*        (配置相关, 130200-130299)
  └─ SH-EMIT-*          (emit 相关, 130300-130399)
```

> 🛑 **不污染 18 既有 DIAG-* 错误码**：本 change 全部错误码以 `SH-` 前缀（130000+ 区间）。

### 3.2 错误码完整清单

| 错误码 | 数值 | HTTP 状态 | 触发场景 | 客户端降级 | 严重度 |
|--------|:----:|:--------:|---------|-----------|:------:|
| `SH-CONNECTIVITY-001` | 130001 | 500 / 503 | service init 失败 / Tauri 未就绪 | 圆点全灰 + banner 提示 + 1 次自动重试 | error |
| `SH-CONNECTIVITY-002` | 130002 | 504 | 联通超时 (>2s) | 圆点全灰 + 10s 后自动重试 | warn |
| `SH-CONNECTIVITY-003` | 130003 | 400 | 联通端点参数非法 | 圆点全灰 + console.error | error |
| `SH-CONNECTIVITY-004` | 130004 | 500 | 联通响应 JSON 解析失败 / 10 source 缺失 | 圆点全灰 + console.error | error |
| `SH-LEGACY-301` | 130100 | 301 | 旧路径访问（M1-M3 期间）| 自动跟随 redirect（fetch 行为）| info |
| `SH-LEGACY-410` | 130110 | 410 | 旧路径已删除（M4 后）| 强制刷新 + 提示用户 | error |
| `SH-CONFIG-001` | 130201 | — | 阈值字段越界 | migrate 降级为 DEFAULT + toast 提示 | warn |
| `SH-CONFIG-002` | 130202 | — | 阈值字段 NaN / 负数 | migrate 降级为 DEFAULT | warn |
| `SH-EMIT-001` | 130301 | — | emit_diagnostic_issue 失败 | console.warn + 静默吞掉 | warn |

### 3.3 错误响应体（与 18 既有格式对齐）

```typescript
// src/types/common.ts (已有, 19 复用)
export interface ApiErrorResponse {
  error: {
    code: number;        // 业务错误码 (130001-130399)
    severity: 'error' | 'warning' | 'info';
    message: string;     // 人类可读
  };
  request_id: string;    // 18 既有字段, 19 沿用
}
```

### 3.4 错误码 × 端点映射

| 端点 | 可能错误码 |
|------|-----------|
| `GET /api/diagnostics/connectivity` | SH-CONNECTIVITY-001/002/003/004 |
| `GET /api/diagnostics/issues` (新路径) | 18 既有 DIAG-* + SH-LEGACY-301（若旧路径）|
| `DELETE /api/diagnostics/issues?resolved=true` (新路径) | 18 既有 DIAG-* + SH-LEGACY-301 |
| `DELETE /api/diagnostics/issues/{id}` (新路径) | 18 既有 DIAG-* + SH-LEGACY-301 |
| `GET /api/diagnostics/export` (新路径) | 18 既有 DIAG-* + SH-LEGACY-301 |
| 旧路径 `/api/diagnostic/*` (M1-M3) | SH-LEGACY-301（自动跟随）|
| 旧路径（M4 后）| SH-LEGACY-410 |

---

## 4. 字段级校验函数契约

### 4.1 TypeScript 校验函数

```typescript
// src/types/sourceHealthConfig.ts (新增, 与 §2.3 R3 配合)

export function clampToBounds(
  value: number,
  key: keyof SourceHealthConfigFields,
): number {
  const bound = SOURCE_HEALTH_CONFIG_BOUNDS.find((b) => b.key === key)!;
  if (!Number.isFinite(value)) return DEFAULT_SOURCE_HEALTH_CONFIG[key];
  const clamped = Math.max(bound.min, Math.min(bound.max, value));
  return Math.round(clamped / bound.step) * bound.step;
}

export function validateLogSource(source: unknown): source is LogSource {
  return typeof source === 'string' && ALL_SOURCES.includes(source as LogSource);
}

export function validateSourceReadiness(
  raw: unknown,
): { ok: true; value: SourceReadiness } | { ok: false; reason: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'not_object' };
  const obj = raw as Record<string, unknown>;
  if (obj.status !== 'healthy' && obj.status !== 'unhealthy') {
    return { ok: false, reason: 'invalid_status' };
  }
  if (obj.status === 'healthy') {
    if (typeof obj.ready_ms !== 'number' || obj.ready_ms < 0) {
      return { ok: false, reason: 'missing_ready_ms' };
    }
  }
  if (obj.status === 'unhealthy') {
    if (typeof obj.error !== 'string' || obj.error.length === 0 || obj.error.length > 200) {
      return { ok: false, reason: 'invalid_error' };
    }
  }
  return { ok: true, value: obj as SourceReadiness };
}

export function validateConnectivityResponse(
  raw: unknown,
): { ok: true; value: ConnectivityResponse } | { ok: false; reason: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'not_object' };
  const obj = raw as Record<string, unknown>;
  if (typeof obj.checked_at !== 'string') return { ok: false, reason: 'missing_checked_at' };
  if (!obj.sources || typeof obj.sources !== 'object') return { ok: false, reason: 'missing_sources' };
  
  const sources = obj.sources as Record<string, unknown>;
  for (const expected of ALL_SOURCES) {
    if (!(expected in sources)) return { ok: false, reason: `missing_source_${expected}` };
    const validation = validateSourceReadiness(sources[expected]);
    if (!validation.ok) return { ok: false, reason: `invalid_${expected}_${validation.reason}` };
  }
  return { ok: true, value: obj as ConnectivityResponse };
}
```

### 4.2 Rust 校验函数

```rust
// src-tauri/src/models/connectivity.rs (新增, 与 §2.1 R1 配合)

impl ConnectivityReport {
    /// 校验 10 source 完整 + 字段约束
    pub fn validate(&self) -> Result<(), String> {
        const ALL_SOURCES: &[&str] = &[
            "axum", "scanner", "db", "asset", "plugin",
            "aigc", "http", "diagnostic", "sse", "workbench",
        ];
        
        for &source in ALL_SOURCES {
            match self.sources.get(source) {
                None => return Err(format!("missing source: {}", source)),
                Some(r) => r.validate().map_err(|e| format!("invalid {}: {}", source, e))?,
            }
        }
        Ok(())
    }
}

impl SourceReadiness {
    pub fn validate(&self) -> Result<(), String> {
        match self.status {
            ReadinessStatus::Healthy => {
                if self.ready_ms.is_none() {
                    return Err("healthy source must have ready_ms".to_string());
                }
            }
            ReadinessStatus::Unhealthy => {
                if self.error.is_none() {
                    return Err("unhealthy source must have error".to_string());
                }
                if self.error.as_ref().unwrap().len() > 200 {
                    return Err("error length > 200".to_string());
                }
            }
        }
        Ok(())
    }
}
```

---

## 5. 不变式 × 校验规则交叉表

| 不变式 | 校验位置 | 错误码 |
|--------|---------|--------|
| INV-SH-01（状态机 3 态）| `useSourceHealth.scanHealthMap` | — （状态机内部）|
| INV-SH-03（idle = now - lastSeen ≥ threshold）| `useSourceHealth` 派生计算 | — |
| INV-SH-05（healthy→idle 必 emit）| R4 反馈幂等 | — |
| INV-SH-06（cooldown 内仅 1 次）| R4 反馈幂等 | — |
| INV-SHC-01（3 字段 ∈ 边界）| 10 store migrate + 滑块 setter | SH-CONFIG-001/002 |
| INV-SHC-03（持久化）| 10 store persist | — |
| INV-SHC-04（NaN/负数 → DEFAULT）| 10 store migrate | SH-CONFIG-002 |
| INV-CR-01（10 source 全）| 后端 connectivity handler + 前端 validate | SH-CONNECTIVITY-004 |
| INV-CR-02（healthy → ready_ms 必填）| validate | SH-CONNECTIVITY-004 |
| INV-CR-03（unhealthy → error 必填）| validate | SH-CONNECTIVITY-004 |
| INV-EV-02（非法 source 忽略）| R2 SSE 校验 | — |
| INV-EV-04（cooldown 内仅 1 次）| R4 | — |
| INV-EV-07（emit 失败静默）| R6 | SH-EMIT-001 |

---

## 6. 错误处理决策表

| 错误场景 | 检测点 | 降级行为 | 恢复条件 |
|---------|--------|---------|---------|
| 联通 API 5xx | fetch catch | 圆点全灰 + banner + 1 次重试 | 下次联通成功 |
| 联通 API 超时 | AbortController | 圆点全灰 + 10s 后重试 | 下次联通成功 |
| 联通 API 4xx | fetch catch | 圆点全灰 + console.error | 下次联通成功 |
| JSON 解析失败 | validate 函数 | 圆点全灰 + console.error | 下次联通成功 |
| 10 source 缺失 | validate 函数 | 圆点全灰 + console.error | 下次联通成功 |
| SSE 断开 | sse:status 事件 | timer 暂停 + lastSeen 保留 | SSE 重连 |
| localStorage 写入失败 | Zustand persist | 配置仅运行时有效 | 下次正常写入 |
| emit 失败 | emit catch | console.warn + 不阻塞 | 下次 emit |
| 旧路径 301 | fetch 自动跟随 | （无感）| — |
| 旧路径 410（V0.2+）| fetch catch | 强制刷新 + 提示 | 用户刷新 |

---

## 7. Contract Test 校验矩阵

| 规则 | 测试位置 | 测试名 |
|------|---------|--------|
| R1 启动时序 | rust-integration/connectivity_test.rs | test_connectivity_returns_all_10_sources |
| R1 启动时序 | rust-integration/connectivity_test.rs | test_connectivity_partial_failure (1 unhealthy) |
| R2 SSE source 校验 | react-component/SourceHealth.contract.test.tsx | test_ignores_invalid_log_source |
| R3 配置边界 | react-component/SourceHealth.contract.test.tsx | test_config_migrate_invalid_to_default |
| R3 配置边界 | react-component/SourceHealth.contract.test.tsx | test_config_clamp_to_bounds |
| R4 反馈幂等 | react-component/SourceHealth.contract.test.tsx | test_emit_idempotent_within_cooldown |
| R4 反馈幂等 | react-component/SourceHealth.contract.test.tsx | test_emit_after_recovery_repeats |
| R5 timer 与 SSE 竞态 | react-component/SourceHealth.contract.test.tsx | test_timer_pauses_on_sse_disconnect |
| R6 emit 失败处理 | react-component/SourceHealth.contract.test.tsx | test_emit_failure_silent |

---

## 8. 三栏对照（Spec ↔ Validation ↔ Error Code）

| Spec 引用 | 校验规则 | 错误码 |
|----------|---------|--------|
| spec §3 Invariant 1（状态机）| R1 + R5 | SH-CONNECTIVITY-* |
| spec §3 Invariant 2（配置持久化）| R3 | SH-CONFIG-001/002 |
| spec §3 Invariant 3（反馈幂等）| R4 | SH-EMIT-001 |
| spec §5.3 滑块配置 | §1 边界表 + R3 | SH-CONFIG-* |
| spec §6.2 useSourceHealth 依赖 | R2 + R5 + R6 | SH-EMIT-001 |
| spec §6.4 api-client 集中化 | — （无新增校验）| — |
| spec §7.1 性能指标 | R5（timer 清理）| — |
| spec §7.2 兼容性 | M1-M5（旧路径 301）| SH-LEGACY-301/410 |
| spec §7.3 可观察性 | R6（emit 失败不阻塞）| SH-EMIT-001 |

---

## 9. 去重声明

经 grep 模式验证（**未读 SQLite `docs/.docmap/docmap.db`**）：

| 规则 / 错误码 | 查询结果 |
|--------------|----------|
| `sourceHealthThresholdMs` / `sourceHealthCheckIntervalMs` / `sourceHealthDiagCooldownMs` | ✅ 无冲突（"sourceHealth" 命名空间独立） |
| `SH-*` 错误码前缀 | ✅ 不污染 18 `DIAG-*` 错误码 |
| 130001-130399 错误码区间 | ✅ 与 18 既有 100001 区间不冲突（100000+ 是 18 写 DB 错误）|
| 滑块边界 5000-300000 / 1000-30000 / 10000-600000 | ✅ 无冲突（spec §5.3 权威定义）|
| 10 source 联合类型 | ✅ 复用 12 既有 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-11 | 初稿：3 字段边界表 + 6 校验规则（R1-R6 对应 proposal §6 风险）+ 9 错误码（SH-* 前缀 130000+ 区间）+ 字段间关系约束（V01-V03）+ 前后端校验函数契约 + 不变式交叉表 + 错误处理决策表 + contract test 校验矩阵 |
