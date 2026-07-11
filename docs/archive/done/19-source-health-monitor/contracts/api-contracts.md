# API Contracts: 19-source-health-monitor

> **Change**: 19-source-health-monitor | **阶段**: contract (Phase 4)
> **日期**: 2026-07-11
> **模式**: **混合模式** — 1 后端新增（`/api/diagnostics/connectivity`）+ 4 后端改名迁移（18-diagnostic 路径 `/api/diagnostic/*` → `/api/diagnostics/*`）+ 0 个前端 SSE 新增
> **关联**: [domain-models.md](domain-models.md) · [events.md](events.md) · [validation-rules.md](validation-rules.md) · [spec.md §5](../spec.md) · [proposal.md §5.5](../proposal.md#55-破坏性迁移计划18-diagnostic-api-路径复数化-) · [18-diagnostic-issues-api/contracts/](../../18-diagnostic-issues-api/) (迁移源)
> **权威源**: 本文件定义 5 端点的最终契约（1 新 + 4 迁移）

---

## 0. 端点总览

| # | Method | Path | 状态 | 用途 | 责任方 | 关联 Spec/Proposal |
|---|--------|------|------|------|--------|---------------------|
| 1 | `GET` | `/api/diagnostics/connectivity` | 🆕 **新增** | 启动联通测试（10 source readiness） | implementer (19) | spec §5.1 / proposal C1-C4 |
| 2 | `GET` | `/api/diagnostics/issues` | 🔀 **改名迁移** | 列出诊断问题 | implementer (19) | 18 design §4.3 / proposal C24 |
| 3 | `DELETE` | `/api/diagnostics/issues` | 🔀 **改名迁移** | 批量清除已解决 | implementer (19) | 18 design §4.3 / proposal C24 |
| 4 | `DELETE` | `/api/diagnostics/issues/{id}` | 🔀 **改名迁移** | 删除单条问题 | implementer (19) | 18 design §4.3 / proposal C24 |
| 5 | `GET` | `/api/diagnostics/export` | 🔀 **改名迁移** | 导出诊断包 ZIP | implementer (19) | 18 design §4.3 / proposal C24 |

> 🛑 **M1-M5 双路由策略**：本 change 实施期间，**1 个 release** 内**同时**注册新旧两条路径（4 端点 × 2 = 8 路由注册 + 1 联通端点 = 9 路由）。M4 下一个 release 删除旧路径。详见 §3。

---

## 1. 实施责任划分

```
┌──────────────────────────────────────────────────────────────────┐
│  19-source-health-monitor = 路由注册方                            │
│  ────────────────────────────────────────────────────────────    │
│  ✓ 1 新端点：GET /api/diagnostics/connectivity                   │
│  ✓ 4 端点迁移：18 的 /api/diagnostic/* → /api/diagnostics/*      │
│  ✓ 4 旧路径 301 重定向（1 release 兼容期）                       │
│  ✓ 22 个 contract test 骨架（18 改路径 + 4 旧路径 301）         │
│  ✗ 不修改 schema.sql                                            │
│  ✗ 不修改 18 既有 handler 函数签名                               │
│  ✗ 不修改 18 既有 DiagnosticIssue 域模型                          │
└──────────────────────────────────────────────────────────────────┘
                            ↕ HTTP
┌──────────────────────────────────────────────────────────────────┐
│  18-diagnostic-issues-api = handler 实现方（已落地，函数不动）    │
│  ────────────────────────────────────────────────────────────    │
│  ✓ list_issues / clear_resolved_issues / delete_one_issue /     │
│    export_diagnostic_bundle  函数签名 100% 不变                   │
│  ✗ 不修改 src-tauri/src/api/diagnostic.rs 函数体                  │
│  ✗ 不修改 diagnostic_issues 表 DDL                                │
└──────────────────────────────────────────────────────────────────┘
```

> 🛑 **本 change 是路由层变更 + 1 个新 handler，不动 18 handler 函数体**。

---

## 2. 端点详细契约

### 2.1 GET /api/diagnostics/connectivity — 启动联通测试（**新增**）

#### 2.1.1 端点签名

| 项 | 值 |
|----|----|
| **Method** | `GET` |
| **Path** | `/api/diagnostics/connectivity` |
| **Authority** | **本 change 定义**（19 implementer 实现） |
| **Consumed by** | `useSourceHealth` hook（[domain-models.md §1.5](../contracts/domain-models.md)）|
| **触发时机** | 应用启动 1s 内（spec BDD-1） |
| **超时** | 后端 200ms / 前端 2s（AbortController） |

#### 2.1.2 请求

```http
GET /api/diagnostics/connectivity HTTP/1.1
Host: localhost:1430
Accept: application/json
```

无 Query 参数 / 无 Body。

#### 2.1.3 响应（200 OK）

**JSON 形状**（与 spec §5.1 字面一致）：

```json
{
  "checked_at": "2026-07-11T12:00:00.000Z",
  "sources": {
    "axum":      { "status": "healthy",   "ready_ms": 230 },
    "scanner":   { "status": "healthy",   "ready_ms": 180 },
    "db":        { "status": "unhealthy", "error": "connection refused" },
    "asset":     { "status": "healthy",   "ready_ms": 150 },
    "plugin":    { "status": "healthy",   "ready_ms": 90  },
    "aigc":      { "status": "healthy",   "ready_ms": 120 },
    "http":      { "status": "healthy",   "ready_ms": 80  },
    "diagnostic":{ "status": "healthy",   "ready_ms": 50  },
    "sse":       { "status": "healthy",   "ready_ms": 60  },
    "workbench": { "status": "healthy",   "ready_ms": 30  }
  }
}
```

**字段约束**：

| 字段 | 类型 | 必填 | 约束 |
|------|------|:----:|------|
| `checked_at` | `string` (ISO 8601) | ✅ | UTC RFC 3339 格式 |
| `sources` | `Object<LogSource, SourceReadiness>` | ✅ | **必须**含 10 source 全部 |
| `sources[X].status` | `"healthy" \| "unhealthy"` | ✅ | 启动检测二态（**无 idle**） |
| `sources[X].ready_ms` | `number` | 仅 healthy | 启动耗时 ms，≥ 0 |
| `sources[X].error` | `string` | 仅 unhealthy | ≤ 200 字符 |

#### 2.1.4 三栏对照

| API 定义 | 业务约束 | 错误码 |
|---------|---------|--------|
| 10 source × `{status, ready_ms?, error?}` | 必须 10 source 全部返回（缺一即 500） | SH-CONNECTIVITY-001（5xx）|
| `status ∈ {healthy, unhealthy}` | 启动检测无 idle 态 | SH-CONNECTIVITY-004（JSON 非法）|
| `ready_ms ≥ 0` | healthy 时必填 | — |
| `error.length ≤ 200` | unhealthy 时必填 | — |
| `checked_at` ISO 8601 UTC | 后端 `chrono::Utc::now().to_rfc3339()` | SH-CONNECTIVITY-004 |

#### 2.1.5 错误响应

| HTTP | 触发场景 | 错误体 code | 客户端降级行为 |
|------|---------|------------|---------------|
| `200 OK` | 正常 | — | 解析 sources |
| `400` | 内部参数错误（**理论上不应发生**，无 query） | 130001 (SH-CONNECTIVITY-001) | 圆点全灰 |
| `500` | 任一 service init 失败 | 130001 (SH-CONNECTIVITY-001) | 圆点全灰 + banner 提示「启动联通失败」+ 1 次自动重试 |
| `503` | Tauri 后端未就绪 | 130001 (SH-CONNECTIVITY-001) | 同上 |
| 超时 (>2s) | 前端 AbortController | — | 同上，1 次自动重试（10s 后）|

#### 2.1.6 后端实现契约（伪代码）

```rust
// src-tauri/src/api/diagnostic.rs (追加 1 个 handler, 不修改既有 4 个)

pub async fn connectivity(
    State(state): State<AppState>,
) -> Result<Json<ConnectivityReport>, AppError> {
    // 1. 遍历 10 source service init 状态（来自 AppState）
    // 2. 构造 SourceReadiness（healthy + ready_ms / unhealthy + error）
    // 3. 包装为 ConnectivityReport（checked_at = Utc::now().to_rfc3339()）
    // 4. 返回 200 + JSON
    todo!("implementer: 与 AppState 字段对齐")
}
```

#### 2.1.7 前端实现契约

```typescript
// src/hooks/useSourceHealth.ts (新增)
async function getConnectivity(): Promise<ConnectivityResponse> {
  const res = await fetch('/api/diagnostics/connectivity', {
    signal: AbortSignal.timeout(2000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<ConnectivityResponse>;
}
```

```typescript
// src/shared/api-client.ts (在 logsApi 之后追加 diagnosticsApi)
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

---

### 2.2-2.5 18-diagnostic 4 端点迁移契约

> 🛑 **本节是 v2 决策的核心**：18-diagnostic 4 端点路径字符串从单数 `/api/diagnostic/*` 改为复数 `/api/diagnostics/*`。
> 
> - **2.2-2.5**: 4 端点的新路径权威契约（与 18 contract **字段 100% 一致**，仅路径变）
> - **3. M1-M5**: 双路由兼容迁移策略

#### 2.2 GET /api/diagnostics/issues — 列出诊断问题

| 项 | 值 |
|----|----|
| **Method** | `GET` |
| **Path (新)** | `/api/diagnostics/issues` ✅ |
| **Path (旧, M1 双路由)** | `/api/diagnostic/issues`（301 → 新路径） |
| **Authority** | 18-diagnostic-issues-api（handler 不动）+ 19 (路由注册) |
| **Consumed by** | 15-bottom-panel-problems `useProblemsData` + 19 `diagnosticsApi.listIssues()` |
| **字段** | 与 18 contract §1.1.3 100% 一致（issues, total, unresolved） |

#### 2.3 DELETE /api/diagnostics/issues?resolved=true — 批量清除

| 项 | 值 |
|----|----|
| **Method** | `DELETE` |
| **Path (新)** | `/api/diagnostics/issues?resolved=true` ✅ |
| **Path (旧, M1 双路由)** | `/api/diagnostic/issues?resolved=true`（301 → 新路径 + 保留 query） |
| **Authority** | 18 (handler 不动) + 19 (路由注册) |
| **Consumed by** | 15 `ProblemsToolbar`「清除已解决」+ 19 `diagnosticsApi.clearResolvedIssues()` |

#### 2.4 DELETE /api/diagnostics/issues/{id} — 删除单条

| 项 | 值 |
|----|----|
| **Method** | `DELETE` |
| **Path (新)** | `/api/diagnostics/issues/{id}` ✅ |
| **Path (旧, M1 双路由)** | `/api/diagnostic/issues/{id}`（301 → 新路径 + 透传 `{id}`） |
| **Authority** | 18 (handler 不动) + 19 (路由注册) |
| **Consumed by** | 15 `deleteIssue()` + 19 `diagnosticsApi.deleteOneIssue()` |

> 🛑 **路由参数透传**：旧路径 `/api/diagnostic/issues/{id}` 重定向到 `/api/diagnostics/issues/{id}` 时，`{id}` 必须从 Path 提取并填入新 URL（spec §5.2 强调）。

#### 2.5 GET /api/diagnostics/export — 导出诊断包 ZIP

| 项 | 值 |
|----|----|
| **Method** | `GET` |
| **Path (新)** | `/api/diagnostics/export` ✅ |
| **Path (旧, M1 双路由)** | `/api/diagnostic/export`（301 → 新路径） |
| **Authority** | 18 (handler 不动) + 19 (路由注册) |
| **Response** | `Content-Type: application/zip`（与 18 contract §1.4.2 一致） |
| **Consumed by** | 15 `exportDiagnosticBundle()` + 19 `diagnosticsApi.exportBundle()` |

---

## 3. M1-M5 双路由兼容策略

> **本节是 19 change 的核心破坏性迁移策略**，落实 proposal §5.5.2 的 M1-M5 五阶段。

### 3.1 M1 — 双路由注册（19 implementer 落地，1 release 兼容期）

**后端 `src-tauri/src/api/diagnostic.rs`** — 修改 `build_routes()`（不动函数体）：

```rust
pub fn build_routes() -> axum::Router<AppState> {
    use axum::routing::{delete, get};
    use axum::extract::Path;
    use axum::response::Redirect;

    // === 新路径（v0.2 之后唯一保留） ===
    let new_routes = axum::Router::new()
        .route("/api/diagnostics/issues",
            get(list_issues).delete(clear_resolved_issues))
        .route("/api/diagnostics/issues/{id}", delete(delete_one_issue))
        .route("/api/diagnostics/export", get(export_diagnostic_bundle))
        .route("/api/diagnostics/connectivity", get(connectivity));  // 🆕 19 新增

    // === 旧路径（仅 v0.1 → v0.2 期间保留，301 → 新路径） ===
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

**关键约束**：
- `list_issues` / `clear_resolved_issues` / `delete_one_issue` / `export_diagnostic_bundle` 函数 100% 不动
- `connectivity` 是本 change 新增 handler
- 路由合并用 `axum::Router::merge()`
- 模块名 `diagnostic` 保留（D2 决策：标识符不重构）

### 3.2 M2 — 前端切到新路径 + api-client 集中化

**`src/shared/api-client.ts`**（新增 `diagnosticsApi`，见 §2.1.7）：

| 消费方 | 改前 | 改后 |
|--------|------|------|
| 15 `useProblemsData` | `fetch('/api/diagnostic/issues?...')` | `diagnosticsApi.listIssues()` |
| 15 `clearResolvedIssues` | `fetch('/api/diagnostic/issues?resolved=true', { method: 'DELETE' })` | `diagnosticsApi.clearResolvedIssues()` |
| 15 `deleteIssue(id)` | `fetch('/api/diagnostic/issues/${id}', ...)` | `diagnosticsApi.deleteOneIssue(id)` |
| 15 `exportDiagnosticBundle` | `fetch('/api/diagnostic/export')` | `diagnosticsApi.exportBundle()` |
| 19 `useSourceHealth` | — | `diagnosticsApi.getConnectivity()` |

**grep 验证**（proposal C25）：
```bash
grep -r "fetch.*'/api/diagnostic[^s]'" src/   # 必须零命中
```

### 3.3 M3 — 双路径测试覆盖

**`src-tauri/tests/diagnostic_api_contract_test.rs`**（M3 测试覆盖，22 个）：

| 端点 | 新路径测试数 | 旧路径 301 测试数 | 合计 |
|------|:-----------:|:---------------:|:----:|
| GET /issues | 3 | 1 | 4 |
| DELETE /issues (bulk) | 3 | 1 | 4 |
| DELETE /issues/{id} | 6 | 1 | 7 |
| GET /export | 3 | 1 | 4 |
| GET /connectivity | 3 | — | 3 |
| **合计** | **18** | **4** | **22** |

**旧路径 301 测试断言清单**：

```rust
// 伪代码：旧路径返回 301 + Location 头 + Content-Length: 0
#[tokio::test]
async fn test_legacy_path_issues_301_redirect() {
    let app = build_test_app();
    let res = app.get("/api/diagnostic/issues").await;
    assert_eq!(res.status(), 301);
    assert_eq!(res.headers().get("Location").unwrap(), "/api/diagnostics/issues");
}

#[tokio::test]
async fn test_legacy_path_issues_id_301_with_path_param() {
    let app = build_test_app();
    let res = app.delete("/api/diagnostic/issues/abc-123").await;
    assert_eq!(res.status(), 301);
    assert_eq!(res.headers().get("Location").unwrap(), "/api/diagnostics/issues/abc-123");
}
```

### 3.4 M4 — 1 个 release 后删除旧路径

- **触发**：v0.2 release 后（proposal NG9 约束）
- **动作**：删除 `legacy_redirects` Router + 4 个旧路径 301 test
- **新行为**：旧路径直接返回 404
- **关联错误码**：SH-LEGACY-410（V0.2+ 客户端）
- **独立 change**：M4 不在 19 PR 范围（v0.2 cleanup backlog）

### 3.5 M5 — 文档全量同步

**M5 文档同步清单**（proposal §5.5.1 + spec §13.2）：

| # | 文档 | 改动量 | 责任方 |
|---|------|--------|--------|
| 1 | `docs/specs/changes/18-diagnostic-issues-api/proposal.md` | 4 处 URL | doc-updater (19) |
| 2 | `docs/specs/changes/18-diagnostic-issues-api/design.md` | 6+ 处 URL | doc-updater (19) |
| 3 | `docs/specs/changes/18-diagnostic-issues-api/tasks.md` | 5+ 处 URL | doc-updater (19) |
| 4 | `docs/specs/changes/18-diagnostic-issues-api/contracts/api-contracts.md` | 4 处 URL | doc-updater (19) |
| 5 | `docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md` | §1.1.1/1.2.1/1.3.1/1.4.1 4 处 | 15 contract-writer 24h 内 |
| 6 | `docs/contracts/api-contracts.md`（项目根） | 18-diagnostic 章节 | doc-updater (19) |
| 7 | `docs/ARCHITECTURE.md` | 1-2 处 | doc-updater (19) |

**M5 grep 验证**：
```bash
grep -r '/api/diagnostic[^s]' docs/ src/ src-tauri/src/ src-tauri/tests/ \
  --exclude-dir=archive --exclude='*v0.1*'  # 排除归档后零命中
```

---

## 4. SSE 事件契约

> 🛑 **本 change 不新增 SSE 事件**。联通检测是 1 次性 GET，状态变化通过前端周期 timer 检测。

### 4.1 现有事件复用

| 事件 | 来源 | 用途 |
|------|------|------|
| `logs:log` (CustomEvent) | 12-bottom-panel-logs | 每次新日志条目 → 更新 `lastSeenBySource` |
| `sse:reconnect` | 12-bottom-panel-logs | SSE 断开/重连 → 暂停/恢复 `useSourceHealth` timer |

### 4.2 不新增事件的理由

| 候选事件 | 拒绝理由 |
|---------|---------|
| `source:health:changed` | ❌ 周期 timer 检测 5s 粒度足够，SSE 推送反而增加耦合 |
| `source:idle:entered` | ❌ 状态机简单，10 source × 5s 扫描 = 50 次/秒，量级可接受 |
| `connectivity:refreshed` | ❌ 启动 1 次性调用，无需 SSE 推 |

### 4.3 替代方案（不采用，备查）

| 方案 | 评估 | 决策 |
|------|------|------|
| SSE `source:health:stream` 推送 | 后端每 source idle/healthy 变化时推 | ❌ 过度工程，10 source × 5s = 50 msg/s，无业务价值 |
| WebSocket 双向通信 | 全双工更灵活 | ❌ 项目已用 SSE（12 logs），新增 WebSocket 增加基础设施 |
| 启动后 1s 一次性 GET（已采用）| 最简实现 | ✅ 接受 |

详见 [events.md](events.md)。

---

## 5. 错误处理表

### 5.1 联通端点（19 新增）

| HTTP | AppError code | SH 错误码 | 触发 | 前端降级 |
|------|:------------:|:---------|------|---------|
| 200 | — | — | 正常 | 解析 sources |
| 400 | 130001 | SH-CONNECTIVITY-003 | 内部参数错误（**理论不应**） | 圆点全灰 + console.error |
| 500 | 130001 | SH-CONNECTIVITY-001 | service init 失败 | 圆点全灰 + banner 提示 + 1 次重试 |
| 503 | 130001 | SH-CONNECTIVITY-001 | Tauri 未就绪 | 同上 |
| 超时 | — | SH-CONNECTIVITY-002 | > 2s | 圆点全灰 + 10s 后重试 |
| JSON 解析失败 | — | SH-CONNECTIVITY-004 | 后端 schema bug | 圆点全灰 + console.error |
| 10 source 不全 | — | SH-CONNECTIVITY-004 | 后端实现遗漏 | 圆点全灰 + console.error |

### 5.2 18 迁移 4 端点（既有 18 错误码 + 新增 SH-LEGACY-*）

| HTTP | 18 既有 code | SH 新增 | 触发 |
|------|:------------:|:------:|------|
| 200 | — | — | 正常（18 handler 不动）|
| 400 | 18 既有 | — | query 参数非法（18 既有逻辑）|
| 404 | 18 既有 | — | id 不存在 |
| 500 | 18 既有 | — | DB 错误 |
| 301 | — | SH-LEGACY-301 | 旧路径访问（仅 M1-M3 期间）|
| 404（V0.2+） | — | SH-LEGACY-410 | 旧路径已删除（M4 后）|

### 5.3 端点 × 错误码映射（消费者速查）

| 端点 | 4xx | 5xx | 特殊 |
|------|-----|-----|------|
| `GET /connectivity` | 130001 | 130001 + 503 | 超时 + JSON 解析失败 |
| `GET /issues` | 18 既有 | 18 既有 | — |
| `DELETE /issues?resolved=true` | 18 既有 | 18 既有 | — |
| `DELETE /issues/{id}` | 18 既有 + 404 | 18 既有 | — |
| `GET /export` | 18 既有 + 404 | 18 既有 | — |
| 任意旧路径 | — | — | 301（仅 M1-M3）→ 410（M4+） |

---

## 6. 三栏对照（Spec ↔ API ↔ Validation）

| Spec 引用 | API 端点 | Validation 规则 |
|----------|---------|-----------------|
| spec BDD-1（启动联通）| `GET /api/diagnostics/connectivity` | INV-CR-01~05 + 联通响应校验 |
| spec BDD-2（运行时沉寂）| — (前端周期 timer) | INV-SH-03 + R4 cooldown |
| spec BDD-3（配置化阈值）| — (前端 useAppConfigStore) | INV-SHC-01~05 + R1-R3 |
| spec BDD-4（双路由兼容）| 18 4 端点新路径 + 旧路径 301 | M3 测试 22 个 |
| spec §5.1 联通 API 形状 | `GET /api/diagnostics/connectivity` | INV-CR-01~05 + 字段约束表 |
| spec §5.2 旧路径 301 | 4 旧路径 | 路由参数透传 + Location 头 |
| spec §5.3 ModuleConfigContribution | — (前端配置) | INV-SHC + 字段边界 |
| spec §6.4 diagnosticsApi | `src/shared/api-client.ts` | 函数签名 + 返回类型 |
| spec §6.5 路由迁移 | 18 4 端点双路由 | M1-M5 + D2-D4 决策 |
| spec §13.2 18-diagnostic DoD | 22 个 contract test | M3 覆盖完整 |

---

## 7. 去重声明

经 grep 模式验证（**未读 SQLite `docs/.docmap/docmap.db`**）：

| API / 端点 | 查询结果 |
|------------|----------|
| `GET /api/diagnostics/connectivity` | ✅ 新增，0 冲突 |
| `GET /api/diagnostics/issues` (新路径) | ✅ 与 18 `/api/diagnostic/issues` 行为一致（handler 不动） |
| `DELETE /api/diagnostics/issues?resolved=true` (新路径) | ✅ 同上 |
| `DELETE /api/diagnostics/issues/{id}` (新路径) | ✅ 同上 |
| `GET /api/diagnostics/export` (新路径) | ✅ 同上 |
| 旧路径 `/api/diagnostic/*` (M1-M3 期间) | ✅ 双路由注册，301 跳转 |
| `diagnosticsApi` 客户端 | ✅ 12 logsApi 同形命名空间独立 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-11 | 初稿：定义 1 新端点（connectivity）+ 4 迁移端点（新路径 100% 与 18 handler 一致）+ M1-M5 双路由迁移策略 + 22 contract test 分布 + 错误码表（SH-* 前缀不污染 18 DIAG-*）+ 三栏对照 + 文档同步清单 |
