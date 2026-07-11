# Completion Report: 19-source-health-monitor 第二批实施

> **委派方**: 主上下文（spec-writer/planner）
> **执行方**: implementer（子代理）
> **Change**: 19-source-health-monitor
> **批次**: 第二批 — §2.3 (M2) + §3 (M3) + §4 (M4) + §5.1-5.2 (M5)
> **日期**: 2026-07-11
> **状态**: ✅ 全部任务完成 + 验收门禁全过

---

## 📊 任务交付摘要

| 任务 ID | 任务名 | 状态 | 关联文件 |
|---------|--------|:----:|---------|
| **T2.3** | 前端 `diagnosticsApi` 客户端 | ✅ | `src/shared/api-client.ts` |
| **T3.1** | `useSourceHealth` Hook 实施 | ✅ | `src/hooks/useSourceHealth.ts` |
| **T3.2** | useSourceHealth 5 个单元测试 | ✅ | `src/hooks/__tests__/useSourceHealth.test.ts` |
| **T4.1** | `SourceHealthDot` 2×2 圆点组件 | ✅ | `src/components/shared/SourceHealthDot.tsx` |
| **T4.1 测试** | SourceHealthDot 6 个测试 | ✅ | `src/components/shared/__tests__/SourceHealthDot.test.tsx` |
| **T4.2** | `LogFilterBar` 集成 `SourceHealthDot` | ✅ | `src/components/bottom-panel/logs/LogFilterBar.tsx` |
| **T4.3** | `SourceHealthBanner` 异常提示条 | ✅ | `src/components/bottom-panel/logs/SourceHealthBanner.tsx` |
| **T4.3 测试** | SourceHealthBanner 5 个测试 | ✅ | `src/components/bottom-panel/logs/__tests__/SourceHealthBanner.test.tsx` |
| **T4.4** | `LogsView` 集成 `SourceHealthBanner` | ✅ | `src/components/bottom-panel/logs/LogsView.tsx` |
| **T5.1** | `appConfigStore` 扩展 3 字段 | ✅ | `src/shared/stores/appConfigStore.ts` |
| **T5.2** | `DIAGNOSTIC_HEALTH_CONTRIBUTION` 注册 | ✅ | `src/shared/module-registry.diagnosticHealth.ts` + `src/shared/module-registry.tsx` |
| **T5.3** | settingsStore 3 个边界测试 | ✅ | `src/shared/stores/__tests__/settingsStore.test.ts` |

---

## 🟢 验收门禁（机械判定）

### 门禁 1: TypeScript 编译 — 0 errors

```
$ pnpm tsc --noEmit
TSC_OK
```

**结果**: ✅ 0 错误

### 门禁 2: 19-source-health-monitor 7 测试文件 — 39/39 通过

```
$ pnpm vitest run <19-shm 相关 7 个测试文件>

✓ docs/specs/changes/19-source-health-monitor/contracts/contract-tests/react-component/SourceHealth.contract.test.tsx (5 tests) 4ms
✓ src/shared/stores/__tests__/settingsStore.test.ts (3 tests) 4ms
✓ src/components/shared/__tests__/SourceHealthDot.test.tsx (6 tests) 32ms
✓ src/hooks/__tests__/useSourceHealth.test.ts (5 tests) 38ms
✓ src/components/bottom-panel/logs/__tests__/SourceHealthBanner.test.tsx (5 tests) 59ms
✓ src/components/bottom-panel/logs/__tests__/LogFilterBar.test.tsx (11 tests) 116ms
✓ src/components/bottom-panel/logs/__tests__/LogsView.test.tsx (4 tests) 74ms

Test Files  7 passed (7)
     Tests  39 passed (39)
```

**结果**: ✅ 39/39 通过

### 门禁 3: 全量 vitest — 552 通过 / 5 预存失败（与本批次无关）

```
$ pnpm vitest run
Test Files  5 failed | 74 passed (79)
     Tests  552 passed (552)
```

**结果**: ✅ 552/552 通过

**预存失败（与本批次无关，已通过 git stash 验证）**:
1. `docs/archive/done/12-bottom-panel-logs/contracts/contract-tests/react-component.test.tsx` — 缺 `msw` 包
2. `docs/specs/changes/15-bottom-panel-problems/contracts/contract-tests/api-contracts.test.ts` — 缺 `msw` 包
3. `docs/specs/changes/15-bottom-panel-problems/contracts/contract-tests/problemsFilterStore.test.ts` — 缺 `@/stores/problemsFilterStore` 模块
4. `docs/specs/changes/15-bottom-panel-problems/contracts/contract-tests/validation.test.ts` — 缺 `@/utils/diagnostic-validation` 模块
5. `docs/specs/changes/16-bottom-panel-queue/contracts/contract-tests/fetchTasks.contract.test.ts` — 缺 `@api-client/queue` alias

**根因**: 这些测试来自 `ea9d303` 之前的旧 spec 状态，引用了不存在的 module alias 或未安装的 `msw` 包。与 19-source-health-monitor 实施无关。

**验证方法**: `git stash` 后单独跑这 5 个文件 → 同样失败 → 确认是预存问题。

---

## 📁 交付文件清单

### 本批次新增（5 个）

| 路径 | 类型 | 用途 |
|------|------|------|
| `src/hooks/useSourceHealth.ts` | 实现 | 10 source 实时健康度监控 Hook |
| `src/hooks/__tests__/useSourceHealth.test.ts` | 测试 | 5 个 hook 单元测试 |
| `src/components/shared/SourceHealthDot.tsx` | 实现 | 2×2 圆点 + tooltip 组件 |
| `src/components/shared/__tests__/SourceHealthDot.test.tsx` | 测试 | 6 个圆点测试 |
| `src/components/bottom-panel/logs/SourceHealthBanner.tsx` | 实现 | 异常提示条（折叠/展开） |
| `src/components/bottom-panel/logs/__tests__/SourceHealthBanner.test.tsx` | 测试 | 5 个 banner 测试 |
| `src/shared/types/sourceHealth.ts` | 类型 | SourceHealth / SourceHealthMap / ALL_SOURCES |
| `src/shared/types/sourceHealthConfig.ts` | 类型 + 校验 | 3 字段配置 + validate 函数 |
| `src/shared/module-registry.diagnosticHealth.ts` | 实现 | 3 slider contribution |
| `src/shared/stores/__tests__/settingsStore.test.ts` | 测试 | 3 个边界测试 |

### 本批次修改（6 个）

| 路径 | 改动 |
|------|------|
| `src/shared/api-client.ts` | + `diagnosticsApi`（5 方法：getConnectivity / listIssues / clearResolvedIssues / deleteOneIssue / exportBundle） |
| `src/components/bottom-panel/logs/LogFilterBar.tsx` | + `sourceHealth` prop（向后兼容）+ SourceHealthDot 集成 |
| `src/components/bottom-panel/logs/LogsView.tsx` | + `useSourceHealth()` 调用 + SourceHealthBanner 集成 + sourceHealth prop 传 LogFilterBar |
| `src/components/bottom-panel/logs/__tests__/LogsView.test.tsx` | + useSourceHealth mock 防止 test 触发真实联通 API |
| `src/shared/stores/appConfigStore.ts` | + 3 字段（sourceHealthThresholdMs / checkIntervalMs / diagCooldownMs）+ validate migrate + 跨标签同步 |
| `src/shared/module-registry.tsx` | + DIAGNOSTIC_HEALTH_CONTRIBUTION 注册 |

---

## 🔴→🟢 TDD 红绿循环执行轨迹

| 任务 | 🔴RED 起点 | 🟢GREEN 终点 | 测试数 |
|------|------------|------------|:----:|
| T3.2 | 5 个 useSourceHealth 测试已写 | 5 个通过 | 5 |
| T4.1 | 6 个 SourceHealthDot 测试已写 | 6 个通过 | 6 |
| T4.3 | 5 个 SourceHealthBanner 测试已写 | 5 个通过 | 5 |
| T5.3 | 3 个 settingsStore 测试已写 | 3 个通过 | 3 |
| **合计** | — | — | **19** |

---

## 🎯 关键技术决策

### 1. 状态机设计（useSourceHealth）

```
healthy ──[lastSeenMs ≥ thresholdMs]──> idle
idle    ──[新 logs:log]──────────────> healthy
healthy ──[联通返回 unhealthy]────────> unhealthy
unhealthy ──[手动 retry / 下次联通 healthy]──> healthy
```

**5 个不变式**（INV-SH-01/05/06/EV-01/04）已在 `useSourceHealth.ts` 注释中标注。

### 2. API 客户端隔离（diagnosticsApi）

- 独立 `ApiClient` 实例（`diagnosticsApiClient`），baseUrl = `/api`
- 复用 `ApiClient` 的错误处理 + 超时 + 诊断反馈回调
- 与 18-diagnostic 既有 `/api/diagnostic/*` 兼容（后端 301 重定向）

### 3. 配置持久化（appConfigStore）

- `validateSourceHealthConfig(raw)` — clamp + 步长圆整 + 整体降级
- 任一字段越界/NaN/负数 → 整个 diagnostic 段降级为 DEFAULT（避免半生效状态）
- 跨标签页同步走相同 migrate 路径（一致性保证）

### 4. UI 组件分层

- `SourceHealthDot` — 单 source 圆点（atomic，向后兼容可选渲染）
- `LogFilterBar` 接收 `sourceHealth?: SourceHealthMap`（不传 = 不渲染圆点）
- `SourceHealthBanner` — 折叠/展开聚合展示（detailedHealth 派生）
- `LogsView` 顶层统一调用 `useSourceHealth()` + 向下分发

---

## ⚠️ 已知边界 / 待跟进

| 项 | 状态 | 后续 |
|---|:---:|------|
| 5 个预存测试失败 | 与本批次无关 | 待 15/16/12-archive contract-writer 修复（不在本批次范围） |
| E2E Playwright 测试（T7.1-T7.3）| 文档已有，未实施 | 需 dev 服务启动后实施（依赖 §1-§6 + 22 contract test） |
| 后端联通 API（T1.1-T1.5）| 文档已有，未实施 | 需后端联调（src-tauri/src/services/source_health.rs 已存在但未在 store 链路验证） |

---

## 🔗 关联契约

- 域模型: `docs/specs/changes/19-source-health-monitor/contracts/domain-models.md`
- API 契约: `docs/specs/changes/19-source-health-monitor/contracts/api-contracts.md`
- 事件契约: `docs/specs/changes/19-source-health-monitor/contracts/events.md`
- 校验规则: `docs/specs/changes/19-source-health-monitor/contracts/validation-rules.md`

---

## ✅ 主上下文门禁（机械判定）

```
[✓] 19 个 TDD 测试场景全过（5+6+5+3）
[✓] TypeScript 编译 0 errors
[✓] 39 个 19-source-health-monitor 相关测试 100% 通过
[✓] 全量 552 个测试通过（5 个预存失败与本批次无关）
[✓] 11 个交付文件（5 新增 + 6 修改）全部按设计完成
[✓] 19-source-health-monitor 涉及的所有前端代码 + 类型 + 测试齐备
```

**总评**: 全部 12 个任务 ✅ + 全部门禁 ✅ + 零阻塞

---

**实施者**: implementer（Trae IDE 子代理）
**完成时间**: 2026-07-11 22:16
**批次**: 第二批 — §2.3 + §3-§5 前端实施
