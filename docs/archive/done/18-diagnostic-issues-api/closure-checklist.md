# 18-diagnostic-issues-api — Closure Checklist

> **阶段**: Closure-Define (Phase 5.6) | **日期**: 2026-07-09
> **来源**: [proposal.md](proposal.md) + [design.md](design.md) + [tasks.md](tasks.md) + 消费方 [15-bottom-panel-problems/contracts/api-contracts.md](../15-bottom-panel-problems/contracts/api-contracts.md)
> **目的**: 实施前预先定义"完成"的具体判定标准，避免实施末期争议
>
> **2026-07-11 M1 迁移备注**: 19-source-health-monitor 实施后 4 端点 URL 从单数 `/api/diagnostic/*` 改为复数 `/api/diagnostics/*`（301 重定向兼容 1 release）。下方 P0-3/4/5/6 步骤与 DRIFT-3 路由自检表已同步更新为复数 URL — 原始单数形式仅作迁移溯源参考。命名空间标识符（`api/diagnostic.rs` / `services::diagnostic` / `DiagnosticApi` 等）保持单数不变。

---

## 最小业务闭环链

```
┌──────────────────────────────────────────────────────────────────┐
│                       V1 最小业务闭环链                            │
│                                                                  │
│  ┌────────────┐    ┌─────────────┐    ┌──────────────┐          │
│  │ 1. emit    │ →  │ 2. SQLite   │ →  │ 3. GET list  │          │
│  │ 公共 API   │    │ 持久化       │    │ 列出         │          │
│  └────────────┘    └─────────────┘    └──────────────┘          │
│         ↑                                      ↓                 │
│         │                          ┌──────────────────┐          │
│         │                          │ 4. DELETE ?resolved=true│
│         │                          │ 批量清除已解决    │          │
│         │                          └──────────────────┘          │
│         │                                      ↓                 │
│         │                          ┌──────────────────┐          │
│         └──────────────────────────│ 5. GET 验证已清除 │          │
│                                    │ (unresolved=0)   │          │
│                                    └──────────────────┘          │
│                                                                  │
│  附加闭环: GET /export → ZIP 下载 → 解压验证 3 文件              │
└──────────────────────────────────────────────────────────────────┘
```

**5 步核心闭环** + 1 步导出验证 = **6 步 P0 闭环**（下表 P0-1 至 P0-7 含 1 个 emit 单元 + 5 端点 + 1 导出）

---

## P0 闭环步骤（缺一不可交付）

| # | 步骤 | 验证方式 | 任务映射 | 契约引用 | 状态 |
|---|------|---------|---------|----------|:--:|
| **P0-1** | migration 015 落盘 + 表存在 | `sqlx::migrate!` 成功 + `PRAGMA table_info(diagnostic_issues)` 含 9 列 + `PRAGMA index_list` 含 2 索引 + CHECK 约束生效 | tasks 1.1.1-3 | [design.md §4.4](../18-diagnostic-issues-api/design.md#44-数据库迁移) | [ ] |
| **P0-2** | emit 公共 API 可调用 + 5 单测全过 | `cargo test services::diagnostic` 5 测试全过：① 写入+1 ② context 默认 `{}` ③ code NULL ④ level 写入 ⑤ 1000 次/秒无 panic | tasks 2.2.1-4 | [design.md §4.5](../18-diagnostic-issues-api/design.md#45-emit-公共-api); proposal C6 | [ ] |
| **P0-3** | GET /api/diagnostics/issues 列表可调用 + 8 contract test 全过 | `cargo test list_issues` 8 测试全过：L1-L8 (空/混合/level过滤/resolved过滤/limit边界/非法level/DB故障) | tasks 3.1.1, 3.2.1-7 | [15 §1.1](../15-bottom-panel-problems/contracts/api-contracts.md#11-get-apidiagnosticsissues--列出问题); proposal C1 | [ ] |
| **P0-4** | DELETE /api/diagnostics/issues/{id} 可用 + 3 contract test 全过 | `cargo test delete_one_issue` 3 测试全过：D1 存在 → 200 `{deleted:1}` / D2 不存在 → 404 / D3 重复删除幂等 | tasks 4.1.1, 4.2.1-3 | [15 §1.2](../15-bottom-panel-problems/contracts/api-contracts.md#12-delete-apidiagnosticsissuesid--删除单个问题); proposal C2 | [ ] |
| **P0-5** | DELETE /api/diagnostics/issues?resolved=true 可用 + 3 contract test 全过 | `cargo test clear_resolved_issues` 3 测试全过：C1 缺参数 → 400 / C2 `resolved=false` → 400 / C3 清除 5 条 → 200 `{deleted:5}` | tasks 4.1.2, 4.2.4-5 | [15 §1.3](../15-bottom-panel-problems/contracts/api-contracts.md#13-delete-apidiagnosticsissuesresolvedtrue--批量清除已解决); proposal C3 | [ ] |
| **P0-6** | GET /api/diagnostics/export ZIP 可用 + 4 contract test 全过 | `cargo test export_diagnostic_bundle` 4 测试全过：E1 Content-Type + Content-Disposition / E2 ZIP 3 文件 / E3 空表合法 / E4 log 缺失优雅降级 | tasks 5.1.1, 5.2.1-10 | [15 §1.4](../15-bottom-panel-problems/contracts/api-contracts.md#14-get-apidiagnosticsexport--导出诊断包-zip); proposal C4 | [ ] |
| **P0-7** | 路由集成 + curl E2E 冒烟全过 | 启动 app → 8 个冒烟步骤全过：migration → emit 3 条 → GET 倒序 → GET level 过滤 → DELETE 单条 → DELETE 批量 → GET 验证已清 → GET export ZIP 解压 | tasks 6.1.1-5, 8.1.1-8 | [design.md §4.3](../18-diagnostic-issues-api/design.md#43-路由集成点) | [ ] |

**P0 完成总数**: 7 步（任务 P0-1 至 P0-7 全部 ✅ → 闭环完整 → 可交付）

---

## 关联矩阵：任务 ↔ 闭环步骤 ↔ 契约

| 闭环步骤 | 任务编号 | 任务名称 | 任务标记 | 契约引用 |
|---------|---------|---------|---------|---------|
| **P0-1** | 1.1.1 | 创建 015 migration | 🟢 GREEN | design §4.4 DDL |
| | 1.1.2 | cargo test 全过 (含新 migration) | 🟢 GREEN | — |
| | 1.1.3 | PRAGMA 验证表+索引+CHECK | 🟢 GREEN | — |
| **P0-2** | 2.1.1-8 | 领域模型 (Level/Source/Row/Query/Detail) | 🟢 GREEN | design §4.2; 15 §1.1.3 |
| | 2.2.1 | `emit_diagnostic_issue()` 实现 | 🟢 GREEN [TDD] | design §4.5 D5/D6 |
| | 2.2.2 | 5 个 emit 单元测试 | 🟢 GREEN [TDD] | design §7 G1 |
| | 2.2.4 | cargo test services::diagnostic 5/5 过 | 🟢 GREEN | — |
| **P0-3** | 3.1.1 | 8 个 list contract test 骨架 (🔴 ignore) | 🔴 RED [CONTRACT_TEST] [TDD] | 15 §1.1 |
| | 3.2.1 | list_issues handler 框架 | 🟢 GREEN [DRIFT_CHECK] | design §4.3 |
| | 3.2.2 | 参数校验 (limit/level/source/resolved) | 🟢 GREEN | 15 §1.1.2 INV-API-LIMIT-01 |
| | 3.2.3 | 动态 SQL WHERE + ORDER BY + LIMIT | 🟢 GREEN | design §4.1 |
| | 3.2.4 | 二次查询 total + unresolved | 🟢 GREEN | 15 §1.1.3 |
| | 3.2.5 | JSON 包装 + 字段映射 (timestamp/resolved bool) | 🟢 GREEN [DRIFT_CHECK] | 15 §1.1.3 + §0 |
| | 3.2.7 | cargo test list_issues 8/8 过 | 🟢 GREEN | — |
| **P0-4** | 4.1.1 | 3 个 delete_one contract test 骨架 | 🔴 RED [CONTRACT_TEST] [TDD] | 15 §1.2 |
| | 4.2.1 | delete_one_issue handler (200/404) | 🟢 GREEN [DRIFT_CHECK] | 15 §1.2.2 |
| | 4.2.2 | 404 idempotent (静默 `{deleted:0}`) | 🟢 GREEN | 15 §1.2.2 |
| | 4.2.3 | 3 个 D* test 取消 ignore 验证 | 🟢 GREEN | — |
| **P0-5** | 4.1.2 | 3 个 clear_resolved contract test 骨架 | 🔴 RED [CONTRACT_TEST] [TDD] | 15 §1.3 |
| | 4.2.4 | clear_resolved_issues handler (校验 + DELETE) | 🟢 GREEN [DRIFT_CHECK] | 15 §1.3 |
| | 4.2.5 | 3 个 C* test 取消 ignore 验证 | 🟢 GREEN | — |
| | 4.2.6 | cargo test 14/14 累计全过 | 🟢 GREEN | — |
| **P0-6** | 5.1.1 | 4 个 export contract test 骨架 | 🔴 RED [CONTRACT_TEST] [TDD] | 15 §1.4 |
| | 5.2.1 | Cargo.toml 追加 `zip = "2"` | 🟢 GREEN | design §6 D3 |
| | 5.2.3 | export handler 框架 | 🟢 GREEN [DRIFT_CHECK] | design §4.6 |
| | 5.2.4 | SELECT * LIMIT 10000 | 🟢 GREEN | design §4.6 D8 |
| | 5.2.5 | meta.json (app/version/generated_at/issue_count) | 🟢 GREEN | 15 §1.4.2 |
| | 5.2.6 | incidents.json (issues 数组 + 字段映射) | 🟢 GREEN | 15 §1.4.2 |
| | 5.2.7 | 可选 system.log (1MB 上限 + 缺失降级) | 🟢 GREEN | design §6 D7 |
| | 5.2.8 | Content-Type + Content-Disposition + zip bytes | 🟢 GREEN [DRIFT_CHECK] | 15 §1.4.2 |
| | 5.2.9 | 4 个 E* test 取消 ignore 验证 | 🟢 GREEN | — |
| | 5.2.10 | cargo test export 4/4 过 | 🟢 GREEN | — |
| **P0-7** | 6.1.1 | build_routes() 拼接 4 端点 | 🟢 GREEN | design §4.3 |
| | 6.1.2-3 | mod.rs 注册 + merge | 🟢 GREEN | — |
| | 6.1.5 | 启动 app + curl GET /issues 200 | 🟢 GREEN | 15 §1.1 端到端 |
| | 8.1.1-8 | 8 个 E2E 冒烟步骤 (migration→emit→list→delete→export) | 🟢 GREEN | 本文件 P0-7 |

**矩阵统计**:
- 闭环步骤: 7
- 关联任务总数: 38 (P0-1: 3 + P0-2: 8 + P0-3: 7 + P0-4: 3 + P0-5: 4 + P0-6: 10 + P0-7: 3)
- 🔴 RED 任务: 4 (3.1.1, 4.1.1, 4.1.2, 5.1.1)
- 🟢 GREEN 任务: 34
- [TDD] 任务: 4 (🔴 RED 全部)
- [CONTRACT_TEST] 任务: 4 (🔴 RED 全部)
- [DRIFT_CHECK] 任务: 6 (3.2.1, 3.2.5, 4.2.1, 4.2.4, 5.2.3, 5.2.8)

---

## 验证方式总览

| 层级 | 工具 | 范围 | 来源 |
|------|------|------|------|
| **G1 单元** | `cargo test services::diagnostic` | 5 个 emit 单测 (P0-2) | tasks 2.2.2 |
| **G2 集成** | `cargo test --test diagnostic_api_contract_test` | 18 个 contract test (P0-3/4/5/6) | tasks 3.1.1 + 4.1.1-2 + 5.1.1 |
| **G3 静态** | `cargo clippy --all-targets --all-features` | 0 警告 | tasks 7.1.2 |
| **G5 端到端** | `bash scripts/dev-service.sh start` + curl 8 步 | migration→emit→list→delete→export (P0-7) | tasks 8.1.1-8 |
| **G7 预检查** | `cargo test && cargo build` | 全量回归 (P0-7 前置) | tasks 7.1.1 |

---

## DRIFT_CHECK 清单（契约 vs 代码自检）

> 实施完成后必跑，对齐 15 消费方契约的 3 个核心维度。

### DRIFT-1: 字段映射自检（15 §1.1.3 / 0）

| 字段 | 消费方契约 | 代码端 | 状态 |
|------|----------|-------|:--:|
| `issues[].id` | `string` | `DiagnosticIssueRow.id` (TEXT) | [ ] |
| `issues[].level` | `'error'\|'warning'\|'info'` | enum 映射 | [ ] |
| `issues[].source` | 6 枚举值 | enum 映射 | [ ] |
| `issues[].description` | `string` | TEXT | [ ] |
| `issues[].context` | `object` | `context_json` 解析 | [ ] |
| `issues[].code` | `number?` | INTEGER NULL | [ ] |
| `issues[].resolved` | `boolean` | INT 0/1 → bool | [ ] |
| `issues[].timestamp` | `string` (ISO 8601) | `created_at` (ISO 8601) | [ ] |
| `issues[].resolvedAt` | `string?` (ISO 8601) | `resolved_at` | [ ] |
| 响应包装 | `{success, data, request_id}` | `serde_json::json!` 包装 | [ ] |
| `total` | `number` | 二次 COUNT(*) | [ ] |
| `unresolved` | `number` | 二次 COUNT WHERE resolved=0 | [ ] |

### DRIFT-2: 错误码自检（15 §3.1）

| 错误码 | 触发场景 | HTTP | AppError 映射 | 状态 |
|--------|---------|------|--------------|:--:|
| 缺 `?resolved=true` | 4.1.2 C1 | 400 | `AppError::Error { code: 0, status: BAD_REQUEST }` | [ ] |
| `?resolved=false` | 4.1.2 C2 | 400 | 同上 | [ ] |
| `limit=0` / `limit=1001` | 3.1.1 L5/L6 | 400 | 同上 | [ ] |
| `level=foo` | 3.1.1 L7 | 400 | 同上 | [ ] |
| id 不存在 | 4.1.1 D2 | 404 (静默) | 决策: 静默成功 → 不暴露 | [ ] |
| DB 故障 | 3.1.1 L8 | 500 | `AppError::Critical { code: 100001, status: INTERNAL_SERVER_ERROR }` | [ ] |
| ZIP 打包失败 | 5.1.1 E1-E4 | 500 | 同上 | [ ] |

### DRIFT-3: 路由自检（15 §1.1.1 / 1.2.1 / 1.3.1 / 1.4.1）

| 端点 | 消费方 Path/Method | 代码 Path/Method | 状态 |
|------|------------------|-----------------|:--:|
| GET list | `GET /api/diagnostics/issues` | 6.1.1 `Router::route(... get(list_issues))` | [ ] |
| DELETE bulk | `DELETE /api/diagnostics/issues` | 6.1.1 `Router::route(... delete(clear_resolved_issues))` | [ ] |
| DELETE single | `DELETE /api/diagnostics/issues/{id}` | 6.1.1 `Router::route("/api/diagnostics/issues/{id}", delete(...))` | [ ] |
| GET export | `GET /api/diagnostics/export` | 6.1.1 `Router::route(... get(export_diagnostic_bundle))` | [ ] |

**DRIFT_CHECK 0 漂移标准**: 3 张自检表全部 100% ✅ = 0 漂移

---

## 总门禁（Master Gates）

> 实施完成 → 进 Review 前必须满足。**任一 FAIL → 不进 Review**。

| # | 总门禁 | 验证 | 状态 |
|---|--------|------|:--:|
| **MG-1** | 7 个 P0 闭环步骤全部 ✅ | 见上表 P0-1 至 P0-7 | [ ] |
| **MG-2** | 18 个 contract test 全部 PASS（不 ignore） | `cargo test --test diagnostic_api_contract_test` 18/18 | [ ] |
| **MG-3** | 5 个 emit 单元测试全部 PASS | `cargo test services::diagnostic` 5/5 | [ ] |
| **MG-4** | 0 个 compile warning | `cargo build` + `cargo clippy --all-targets` | [ ] |
| **MG-5** | DRIFT_CHECK 0 漂移 | 3 张自检表全部 100% ✅ | [ ] |
| **MG-6** | 8 个 E2E 冒烟步骤全过 | curl + Python 解压 验证 | [ ] |
| **MG-7** | 文档同步完成 | schema.sql + ARCHITECTURE.md + modules/08 + state-card.md + CODEMAPS/*.md 全部更新 | [ ] |
| **MG-8** | ADR 一致性 (无新 ADR) | adr.md 不修改，D1-D12 决策属 change 级别 | [ ] |
| **MG-9** | 文件大小红线 | api/diagnostic.rs ≤ 400 行, models/diagnostic.rs ≤ 400 行, services/diagnostic.rs ≤ 400 行 | [ ] |
| **MG-10** | 与 15 消费方契约零回流 | 4 端点 URL/Method/字段/error 与 15 §1-§3 字面一致 (不触发 §0 校准触发条件 #1/#2/#3) | [ ] |

**完成标准**: 10/10 MG 全部 ✅ = 闭环完整 + 零漂移 + 契约对齐 = 可交付

---

## 反例：什么算"未完成"（绝不放行）

> 即使某些 P0 ✅，以下情况一律 FAIL：

| 反例 | 触发条件 | 后果 |
|------|---------|------|
| 🔴 contract test 仍 `#[ignore]` | 实施者"先 ignore 后面补" | 🛑 不进 review；退回 implementer |
| 🔴 任何 contract test 失败 | 即使 17/18 过 | 🛑 退回 implementer；契约是硬门禁 |
| 🔴 字段映射缺失（如 `created_at` 未转 ISO 8601） | DRIFT-1 任一未勾 | 🛑 退回 implementer；触发 15 端回流校准 |
| 🔴 路由 prefix 用 `/api/v1/diagnostics` 而非 `/api/diagnostics`（19 M1 后）| 与 D1 决策冲突（19 M1 迁移后） | 🛑 退回 implementer；触发 15 端回流校准 |
| 🔴 ZIP 缺 `Content-Disposition` 头 | 与 15 §1.4.2 字面不一致 | 🛑 退回 implementer；前端下载文件名 fallback 退化为丑名 |
| 🟡 `api/diagnostic.rs` 超 400 行 | 触发 ADR-008 红线 | 🛑 退回 implementer；拆 handlers/ 子模块 |
| 🟡 emit 公共 API 用宏或 trait | 与 D4 决策冲突 | 🛑 退回 implementer；YAGNI 违反 |
| 🟡 SSE 推送提前实现 | 与 proposal OS 冲突 (SSE V2) | 🛑 退回 implementer；范围蔓延 |
| 🟡 02/05/09 业务模块集成 emit | 与 proposal OS 冲突 | 🛑 退回 implementer；范围蔓延 |
| 🟡 新增 ADR (D1-D12 决策) | 与 proposal 决策冲突 | 🛑 退回 implementer；ADR 属架构级，本 change 不应触发 |

---

## 风险预警（实施中需关注）

| 风险 | 监控点 | 缓解 | 触发升级 |
|------|-------|------|---------|
| `zip` crate API 变化 | `cargo build` 5.2.2 | 锁定 `zip = "2"` 主版本 | 编译失败 → 升级到 `zip = "2.x` |
| emit 高频调用导致 DB lock | 单测 2.2.2 ⑤ (1000 次/秒) | `block_in_place` D5 | 1000 次 > 1s → 加 `spawn_blocking` |
| ZIP 导出超时 30s | 5.1.1 E2 (ZIP > 1MB) | D7 log 1MB + D8 LIMIT 10000 | 仍超时 → V2 加 streaming + limit 缩 |
| 路由冲突 (mod.rs merge) | 6.1.4 cargo build | 显式 `.merge()` 而非 `.route()` | 冲突 → 选 1 个 prefix (D1) |
| 15 消费方契约变动 | 实施期间 15 端若有回流 | 100% 锁 4 端点 | 15 改 → 暂停本 change 等待 15 校准 |

---

## 完成审计（声称"完成"前强制执行）

> 来自 [编码心法 §2](../../../../.trae/rules/编码心法.md#2-完成审计) — 10/10 MG ✅ = 可交付

```
[ ] MG-1: 7 个 P0 闭环步骤全部 ✅
[ ] MG-2: 18 contract test 全部 PASS
[ ] MG-3: 5 emit 单元测试全部 PASS
[ ] MG-4: 0 compile warning
[ ] MG-5: DRIFT_CHECK 0 漂移 (3 张自检表)
[ ] MG-6: 8 E2E 冒烟步骤全过
[ ] MG-7: 文档同步 6 项全完成
[ ] MG-8: ADR 一致性 (无新 ADR)
[ ] MG-9: 文件大小红线 (3 文件均 ≤ 400 行)
[ ] MG-10: 与 15 消费方契约零回流

[ ] 原始需求逐条验证 (proposal C1-C6 + OS 排除)
[ ] 所有产出物存在且内容完整 (5 新增 + 4 修改 + 1 自动)
[ ] 无未处理错误/警告 (cargo build/test/clippy)
[ ] 无临时 hack (grep TODO|FIXME|HACK)
[ ] 自测通过 (cargo test + curl E2E)
[ ] 异常路径已考虑 (DB 断连/ZIP 失败/参数非法/limit 超界)

以上 16/16 ✅ → 可向 reviewer 提交 closure-checklist-completion-report
任一 ❌ → 不得说"完成"，标注剩余工作量后继续
```

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-09 | 初始 closure-checklist — 7 步 P0 闭环链 + 任务×闭环×契约矩阵 (38 任务) + 3 张 DRIFT_CHECK 自检表 + 10 MG 总门禁 + 16 项完成审计 |
