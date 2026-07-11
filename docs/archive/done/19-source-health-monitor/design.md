# Design: 19-source-health-monitor

> **Change**: 19-source-health-monitor | **阶段**: Phase 5 Plan
> **Spec**: [spec.md](./spec.md) ✅ Approved v1
> **Contract**: [contracts/](./contracts/) ✅ Approved (5 files + 12 contract test skeletons)
> **日期**: 2026-07-11 | **作者**: planner
> **策略**: 方案 A（单 PR 完整提交，用户决策固化 R11）
> **输入**:
> - [proposal.md](./proposal.md)（v2 重审 328 行，含 C24-C28 破坏性迁移 + M1-M5 策略）
> - [spec.md](./spec.md)（v1 471 行，5 BDD + 3 Invariants + 4 E2E）
> - [contracts/api-contracts.md](./contracts/api-contracts.md)（5 端点：1 新 + 4 改名 + M1-M5 双路由）
> - [contracts/domain-models.md](./contracts/domain-models.md)（3 新模型 + 3 不变式集）
> - [contracts/events.md](./contracts/events.md)（零事件新增，零复用 logs:log/sse:status/emit）
> - [contracts/validation-rules.md](./contracts/validation-rules.md)（6 规则 + 9 错误码）
> - [prototypes/](./prototypes/)（5 段必出：线框图/交互/样式/状态/移交）
> - [docs/ARCHITECTURE.md](../../ARCHITECTURE.md) + [docs/adr.md](../../adr.md)（项目架构 + 26 ADR）
> **产出**: design.md（本文件）+ tasks.md + closure-checklist.md
> **不修改**: 已 approved 的 contracts/、spec.md、proposal.md、prototypes/、schema.sql

---

## 0. 范围声明

本设计文档是 **19 自有 Capabilities (C1-C23) + 18-diagnostic 破坏性迁移 (C24-C28)** 的实施规划：

- 19 主战场：10 source × {启动联通 + 实时活跃度 + UI 圆点 + 双重反馈 + 配置化阈值}
- 18 迁移：4 端点路径字符串从单数 `/api/diagnostic/*` 改为复数 `/api/diagnostics/*` + 1 release 双路由兼容 + 文档全量同步

架构上下文、领域模型、API 契约、错误码、事件全部**引用**已 approved 的 contracts/，本文档只描述**本变更的增量决策 D1-D8**。

---

## 1. 背景与目标

### 1.1 业务目标

10 个日志源（AXUM / SCANNER / DB / ASSET / PLUGIN / AIGC / HTTP / DIAGNOSTIC / SSE / WORKBENCH）的实时健康度监控 + 启动联通测试 + 异常双重反馈 + 18-diagnostic 路径复数化迁移。

### 1.2 三大核心诉求

1. **启动可观测**：应用启动 1.5s 内识别 10 个 source 中哪些没起来（红点 🔴）
2. **运行可观测**：实时发现沉寂 source（灰点 ⚫），不需用户主动排查
3. **API 命名统一**：18-diagnostic 4 端点从单数 `/api/diagnostic/*` 改为复数 `/api/diagnostics/*`，全栈 diagnostic 子系统路径前缀一致

### 1.3 验收硬指标（来自 spec §13 DoD）

- 联通测试响应 < 200ms；timer 扫描 < 5ms；圆点状态切换 < 16ms
- 单元测试覆盖率 ≥ 80%；contract test 22 个 100% 通过
- 双重反馈：diagnostic warn 日志 + SourceHealthBanner 同时显示
- 18-diagnostic 旧路径 1 release 兼容 + 文档全量同步

---

## 2. 文档影响清单

> 引用 [`doc-map-manager`](https://localhost) 查询确认（planner 内部使用，未走外部依赖）。
> 必须由 19 implementer 阶段同步或委派 doc-updater 处理。

### 2.1 P0 模块文档（必须更新）

| 文档 | 增量说明 | 同步时机 | 责任方 |
|------|---------|:---:|--------|
| [docs/ARCHITECTURE.md](../../ARCHITECTURE.md) | §API 列表：新增 `/api/diagnostics/connectivity` + 4 端点改名说明（18 → 19） | DOC SYNC #2 | doc-updater (19) |
| [docs/specs/changes/18-diagnostic-issues-api/proposal.md](../18-diagnostic-issues-api/proposal.md) | URL 字符串 `/api/diagnostic/*` → `/api/diagnostics/*` 同步 4 处 | DOC SYNC #2 | doc-updater (19) |
| [docs/specs/changes/18-diagnostic-issues-api/design.md](../18-diagnostic-issues-api/design.md) | URL 字符串 + 方案对比叙事 §2.1 同步 6+ 处 | DOC SYNC #2 | doc-updater (19) |
| [docs/specs/changes/18-diagnostic-issues-api/tasks.md](../18-diagnostic-issues-api/tasks.md) | URL 字符串 任务标题/契约引用 5+ 处 | DOC SYNC #2 | doc-updater (19) |
| [docs/specs/changes/18-diagnostic-issues-api/contracts/api-contracts.md](../18-diagnostic-issues-api/contracts/api-contracts.md) | URL 字符串 4 处（权威源）| DOC SYNC #2 | doc-updater (19) |
| [docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md](../15-bottom-panel-problems/contracts/api-contracts.md) | §1.1.1/1.2.1/1.3.1/1.4.1 4 处 URL 同步 | DOC SYNC #2 | **15 contract-writer 24h 内**（proposal §0 校准触发 #1）|

### 2.2 P1 模块文档（增量更新）

| 文档 | 增量说明 | 同步时机 |
|------|---------|:---:|
| [docs/adr.md](../../adr.md) | 新增 **ADR-27**：源健康度监控设计（被动轮询 vs 主动推送）| DOC SYNC #2 |
| [docs/modules/05-shared-module.md](../../modules/05-shared-module.md) | 新增 source-health 子节（useSourceHealth 边界）| DOC SYNC #2 |
| [docs/contracts/api-contracts.md](../../contracts/api-contracts.md) | 18-diagnostic 章节 URL 同步 | DOC SYNC #2 |
| [docs/README.md](../../README.md) | 19-source-health-monitor 索引更新 | DOC SYNC #2 |
| [docs/.docmap/docmap.db](../../.docmap/docmap.db) | rebuild 索引 | DOC SYNC #2 |

### 2.3 P0 contracts/（保持 approved 不变 — 19 引用而非重写）

`contracts/api-contracts.md` + `domain-models.md` + `events.md` + `validation-rules.md` + `contract-tests/` 全部 approved，本设计 **§3 决策引用** 而不重写。19 implementer 严格遵守契约。

### 2.4 P0 prototypes/（保持不变 — 已是最新）

`prototypes/01-wireframes.md` + `02-interactions.md` + `03-styles.md` + `04-states.md` + `05-handoff.md` + `_shared/` 已是权威设计意图，本次实现**仅消费**不修改。

### 2.5 P0 schema.sql（保持不变）

`docs/contracts/schema.sql` **不修改**（不涉及表变更）。本 change 通过 `emit_diagnostic_issue()` 公共 API 写入 diagnostic_issues 表（18 既有 schema），source 字段 V1 用 `'manual'`（proposal NG 约束）。

---

## 3. 关键差异识别（D0 — 实施前必读）

> 通过 `grep -r "diagnostic/issues\|diagnostic/export" src/ src-tauri/` 全局扫描得出。

### 3.1 当前实现 vs spec 要求的核心差距

| # | 位置 | 当前实现 | spec/prototype 要求 | 实施工作量 |
|:-:|------|---------|-------------|:---:|
| **D0.1** | [src/components/bottom-panel/logs/LogFilterBar.tsx](../../../src/components/bottom-panel/logs/LogFilterBar.tsx) | 10 source 按钮但**无圆点** | 每个按钮右上角 2×2 圆点（绿/灰/红）| 1h |
| **D0.2** | [src/components/bottom-panel/logs/useLogStream.ts](../../../src/components/bottom-panel/logs/useLogStream.ts) | SSE 订阅 + entries 列表，**无 source 聚合** | 维护 `lastSeenBySource: Map<LogSource, number>` | 30min |
| **D0.3** | [src/hooks/useSourceHealth.ts](../../../src/hooks/useSourceHealth.ts) | **不存在** | 新建活跃度判定 hook（含 5s timer + 联通整合）| 1.5h |
| **D0.4** | [src/components/bottom-panel/logs/SourceHealthBanner.tsx](../../../src/components/bottom-panel/logs/SourceHealthBanner.tsx) | **不存在** | 新建异常提示条（折叠/展开）| 1.5h |
| **D0.5** | [src/shared/api-client.ts](../../../src/shared/api-client.ts) | 已有 `logsApi`，**无 `diagnosticsApi`** | 新增 5 方法集中化 client | 1h |
| **D0.6** | [src-tauri/src/api/diagnostic.rs](../../../src-tauri/src/api/diagnostic.rs) | 4 个 `/api/diagnostic/*` 路由 | 改 4 个为 `/api/diagnostics/*` + 旧路径 301 + 新增 connectivity handler | 2h |
| **D0.7** | [src-tauri/src/services/diagnostic.rs](../../../src-tauri/src/services/diagnostic.rs) | 18 emit 函数已存在 | 新增 `connectivity()` 10 source readiness 检测 | 1h |
| **D0.8** | [src/shared/stores/settingsStore.ts](../../../src/shared/stores/settingsStore.ts) | 10 既有字段，**无 sourceHealth 字段** | 新增 3 字段（threshold/checkInterval/cooldown）| 30min |
| **D0.9** | [src/shared/module-registry.tsx](../../../src/shared/module-registry.tsx) | 10 既有 contributions，**无 DIAGNOSTIC_HEALTH_CONTRIBUTION** | 末尾追加源健康度 contribution | 30min |
| **D0.10** | [src-tauri/tests/connectivity_test.rs](../../../src-tauri/tests/connectivity_test.rs) | 7 个骨架，**无严格断言** | 严格断言（10 source × status/ready_ms/error + Location 头）| 1.5h |

### 3.2 实施关键发现

1. **后端双路由 1 release 兼容期**：M1 阶段同时注册新旧 8 路由（4 端点 × 2 + 1 connectivity），M4 下一 release 删除旧路径。详见 §6。

2. **前端 0 个直接 fetch 调用点**：通过 grep 全局扫描，15 消费方（[src/components/bottom-panel/problems/](../../../src/components/bottom-panel/problems/)）尚未实现 `fetch('/api/diagnostic/...')` 字面调用 → 19 change 不需要做 15 的回流校准（proposal §5.5.1 关键发现）。但 15 contract 文档 §1.1.1/1.2.1/1.3.1/1.4.1 仍需文档回流（C28）。

3. **useLogStream 事件复用**：19 不新增 CustomEvent / SSE，**零事件新增**（[events.md §0 决策](./contracts/events.md)）。仅消费 12 既有 `logs:log` + `sse:status` + 18 既有 `emit_diagnostic_issue`。

4. **配置化阈值走 10 ModuleConfigContribution 协议**：不另起炉灶，直接在 `module-registry.tsx` 末尾追加 `DIAGNOSTIC_HEALTH_CONTRIBUTION`，3 个滑块自动出现在 SystemSettingsPage。

5. **schema.sql 零修改**：19 是纯配置 + 纯派生数据（启动 readiness + 运行时 lastSeen），**不写 SQLite**。`diagnostic_issues` 表由 18 提供，本 change 仅作为消费方通过 18 `emit_diagnostic_issue()` 写入（V1 用 `'manual'` 源字段）。

---

## 4. 架构决策（D1-D8）

### D1: 联通检测实现位置

**背景**：spec §5.1 要求应用启动 1s 内调用 `GET /api/diagnostics/connectivity`，前端 1.5s 内显示红/绿点。需要决定联通检测在后端 vs 前端。

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| **A** | 后端独立 Axum handler `GET /api/diagnostics/connectivity` | ✅ | 1h | 🟢 独立可测，不依赖日志流 |
| **B** | 前端直接读 `useLogStream.lastSeenBySource` 启动前 1s 内状态 | ✅ | 0h | 🔴 启动失败 source 无法识别（无日志流入）|

**决策**：**A**（与 Intake 决策一致，proposal §1.2 + §5.5.5 一致）

**依据**：
- 反向异常语义"看不见 = 异常"需要启动期检测 → 日志流可能尚未启动
- 后端可一次性聚合 10 source readiness（基于 `service_registry.readiness_report()`）
- 前端仅消费响应，状态机简单

**实施**：
- `src-tauri/src/api/diagnostic.rs` 新增 `connectivity()` handler（追加 1 个）
- `src-tauri/src/services/source_health.rs` 新建 10 source readiness 检测逻辑
- `src-tauri/src/api/mod.rs` 注册新路由

**契约一致**：✅ 严格按 [api-contracts.md §2.1](./contracts/api-contracts.md) + [domain-models.md §3](./contracts/domain-models.md) 实施。

**后果**：
- ✅ 启动期可识别 9 healthy + 1 unhealthy 场景
- ✅ 联通 API 可独立 health check（`curl -w "%{time_total}"` 验证 < 200ms）
- 🟡 多 1 个 API 表面需维护

---

### D2: useSourceHealth hook 状态管理

**背景**：spec §6.2 要求 hook 维护 `lastSeenBySource` + 周期 timer + 联通整合。需决定 useState vs Zustand。

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| **A** | useState + useEffect + setInterval（纯 React）| ✅ | 1.5h | 🟡 多个 LogFilterBar 实例会各自启动 timer（性能浪费）|
| **B** | Zustand store（全局单例）| ✅ | 2h | 🟢 单一 timer，多组件共享 |

**决策**：**A**（项目其余 hook 也用 useState + setInterval 范式，如 useLogStream）

**依据**：
- LogFilterBar 通常仅 1 个实例（BottomPanel logs Tab），性能开销 < 1ms / 5s
- 零新依赖，零 store 复杂度
- 项目内 `useLogStream` / `useResponsive` / `useUrlSearchParams` 均用 useState 范式，保持一致

**实施**：
- `src/hooks/useSourceHealth.ts`（新建）
- 内部维护 `lastSeenBySource: Map<LogSource, number>` + `healthMap: SourceHealthMap`
- setInterval 5s 周期扫描（可在 R5 中监听 sse:status 暂停/恢复）

**契约一致**：✅ 按 [domain-models.md §1.3](./contracts/domain-models.md) `UseSourceHealthResult` 类型定义。

**后果**：
- ✅ 零新依赖
- 🟡 性能开销可忽略（10 source × 简单比较 = 0.5ms CPU / 5s）

---

### D3: 圆点组件实现

**背景**：spec §6.1 + [prototypes/03-styles.md](./prototypes/03-styles.md) 要求 2×2 圆点 + hover tooltip。需决定原生 div vs Radix UI。

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| **A** | 原生 div + absolute 定位 + Tailwind className | ✅ | 1h | 🟢 零新依赖，灵活 |
| **B** | Radix UI Tooltip + dot 组件 | ✅ | 2h | 🟡 增加依赖 + 复杂 |

**决策**：**A**

**依据**：
- spec.md 圆点 2×2 极简，自定义 tooltip 成本低（< 50 行）
- 项目其余 tooltip 多用原生 div + Radix 混合，避免引入新依赖
- hover tooltip 仅展示文字，无需复杂定位算法

**实施**：
- `src/components/shared/SourceHealthDot.tsx`（新建，2×2 圆点组件）
- `src/components/shared/SourceHealthTooltip.tsx`（新建，hover tooltip）
- Tailwind className 控制颜色：`source-health--healthy/idle/unhealthy`

**契约一致**：✅ 按 [prototypes/03-styles.md](./prototypes/03-styles.md) 视觉规范。

**后果**：
- ✅ 零新依赖
- 🟡 tooltip 需手写定位（不复杂）

---

### D4: SourceHealthBanner 折叠阈值

**背景**：spec §6.3 + [prototypes/02-interactions.md](./prototypes/02-interactions.md) 要求超过 3 个 source 异常时显示「N 个 source 异常」+ 展开按钮。需决定折叠策略。

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| **A** | 超过 3 个 source 异常时显示「N 个 source 异常」+ 展开按钮 | ✅ | 1.5h | 🟢 信息密度可控 |
| **B** | 始终显示所有异常 source 列表 | ✅ | 1h | 🔴 10 source 全部异常时 banner 过高 |

**决策**：**A**（spec §6.3 已定）

**依据**：
- spec 已明确阈值（3 个），无歧义
- 信息密度 + 用户体验平衡
- 折叠状态变化时 200ms 淡入淡出（已包含在原型中）

**实施**：
- `src/components/bottom-panel/logs/SourceHealthBanner.tsx`（新建）
- 位置：SseReconnectBanner 下方（同级别 banner）
- 文案格式：idle =「AXUM 已沉寂 35s」 / unhealthy =「SCANNER 启动失败: connection refused」

**契约一致**：✅ 严格按 spec §6.3 实施。

**后果**：
- ✅ 10 source 异常时不爆 banner
- ✅ 用户主动展开可看详情

---

### D5: 18-diagnostic 迁移执行策略

**背景**：proposal §5.5.2 M1-M5 迁移策略 + R11 决策。需决定单 PR vs 拆 19-A/19-B。

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| **A** | 本 change 单 PR 一次完成全部 5 端点改名（用户决策）| ✅ | 2-3 天 | 🟡 2-3 天工作量，commit 大 |
| **B** | 拆 19-A 联通 + 19-B 迁移 | ✅ | 4-5 天 | 🟢 评审轻，2 个 PR 流程长 |

**决策**：**A**（用户已决策，proposal §10 决策日志）

**依据**：
- 两阶段共享测试 + 文档同步成本，拆分会重复劳动
- 18 4 端点迁移是 19 的**前置条件**（避免命名不一致）
- 1 release 兼容期（M1-M5）已定义清晰

**实施**：
- 单 PR 含 8 个 commit（spec §11 实施拆分）：
  1. 后端联通 API + 18 路由迁移（M1 + connectivity handler）
  2. 后端 22 contract test（18 改 + 4 旧兼容）
  3. 前端 `diagnosticsApi` 集中化（C25）
  4. 前端 `useSourceHealth` hook + `useLogStream` 集成
  5. 前端 `LogFilterBar` 圆点 + `SourceHealthBanner`
  6. 前端 `ModuleConfigContribution` 接入 SystemSettingsPage
  7. 视觉回归 + E2E 测试
  8. 文档全量同步（C27 + C28 + ARCHITECTURE）

**契约一致**：✅ 按 [api-contracts.md §3 M1-M5](./contracts/api-contracts.md) 实施。

**后果**：
- ✅ 单 PR 简单直接
- 🟡 2-3 天工作量（用户接受）
- 🟡 M4 下一 release 必须删除旧路径（避免技术债）

---

### D6: 联通超时重试

**背景**：spec §6.1 + [validation-rules.md §3.1](./contracts/validation-rules.md) 提到联通 API 超时降级。需决定重试策略。

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| **A** | 失败后 5s 自动重试 1 次 | ✅ | 30min | 🟢 启动抖动兼容 |
| **B** | 仅显示失败，让用户手动刷新 | ✅ | 0min | 🔴 用户需操作 |

**决策**：**A**（与 spec §6.1 一致）

**依据**：
- 启动抖动 1-2s 常见，1 次重试 5s 足够
- 用户体验优先：自动恢复 > 手动操作
- 实施简单：useEffect retry counter

**实施**：
- `useSourceHealth` hook 内置 retry 逻辑：`retryCount` + `setTimeout(retry, 5000)`
- retry 上限 1 次（避免无限循环）
- 重试仍失败 → 圆点全灰 + banner「启动联通失败」

**契约一致**：✅ 按 [validation-rules.md §2.1 R1](./contracts/validation-rules.md) + §3.1 SH-CONNECTIVITY-001/002。

**后果**：
- ✅ 启动抖动自动恢复
- 🟡 多 1 次 API 请求（量级可忽略）

---

### D7: 配置存储

**背景**：spec §5.3 + [domain-models.md §2.4](./contracts/domain-models.md) 要求 3 字段持久化。需决定存储介质。

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| **A** | localStorage（key=`aigc-app-config-v1`）| ✅ | 30min | 🟢 零后端，现有 settings store 已用此 key |
| **B** | 后端 settings API | ✅ | 2h | 🔴 需新增后端 API + 跨设备同步价值低 |

**决策**：**A**（项目其余配置都用此方案）

**依据**：
- 项目其余设置（主题/语言/视图模式）都用 localStorage
- 零后端依赖
- 10 既有 `useAppConfigStore` 已用 Zustand persist + localStorage

**实施**：
- `src/shared/stores/settingsStore.ts` 末尾追加 3 字段
- Zustand persist 自动序列化到 `aigc-app-config-v1`
- `migrate` 函数：v1 → v2 缺失字段用 DEFAULT 填充（[validation-rules.md §2.3 R3](./contracts/validation-rules.md)）

**契约一致**：✅ 按 [domain-models.md §2.4](./contracts/domain-models.md) + [validation-rules.md §2.3 R3](./contracts/validation-rules.md)。

**后果**：
- ✅ 零后端
- 🟡 localStorage 跨标签页同步通过 `storage` 事件（已有）

---

### D8: 反馈触发频率

**背景**：spec §6.3 + proposal §1.3 价值提到"双重反馈"。需决定单通道 vs 多通道。

| 方案 | 描述 | 契约一致 | 工作量 | 风险 |
|------|------|:---:|:---:|:---:|
| **A** | diagnostic 日志 + SourceHealthBanner 双重反馈 | ✅ | 1.5h | 🟢 多通道保障可见性 |
| **B** | 仅 diagnostic 日志（UI 圆点已显示）| ✅ | 1h | 🔴 用户可能漏看圆点 |

**决策**：**A**（用户已决策，proposal §1.3 价值明确）

**依据**：
- 反向异常语义"看不见 = 异常"需要主动反馈
- 双重通道：机器可读（diagnostic 日志）+ 人可读（UI banner）
- 幂等性保证不风暴（[validation-rules.md §2.4 R4](./contracts/validation-rules.md)）

**实施**：
- `useSourceHealth` 检测到 healthy → idle → 调用 `emitDiagnosticIssue({level: 'warning', source: 'manual', description: 'AXUM 已沉寂 35s', context: {...}})`
- 同时 `SourceHealthBanner` 显示「AXUM 已沉寂 35s」
- 同一 source 同 cooldown（60s）窗口内仅 1 次

**契约一致**：✅ 按 [events.md §1.3](./contracts/events.md) + [validation-rules.md §2.4 R4](./contracts/validation-rules.md)。

**后果**：
- ✅ 多通道保障可见性
- 🟡 信息冗余（圆点 + banner + 日志 = 3 处显示同一异常，幂等性保证不爆）

---

## 5. 整体方案对比

| 维度 | 方案 A: 保守 | **方案 B: 平衡（推荐）** | 方案 C: 激进 |
|------|-------------|----------------------|------------|
| 19 自身能力 | 仅圆点 + 沉默检测 | **19 全部 C1-C23 + 18 迁移 C24-C28** | 19 + 历史图表 + 速率统计 + 跨 Tab 联动 |
| 18 迁移 | 不做 | **M1-M5 完整迁移** | M1-M5 + 自动 V0.1 客户端检测 |
| 改动文件数 | 3-4（仅前端）| **15-20**（前端 + 后端 + 文档）| 30+ |
| 实施时间 | 1 天 | **2-3 天** | 5-7 天 |
| 风险等级 | LOW | **MEDIUM** | HIGH |
| 契约一致性 | ✅ | **✅** | ✅ |
| 用户体验提升 | 30% | **100%** | 100% |
| 回归风险 | LOW | **MEDIUM**（需回归所有日志面板测试）| HIGH |
| API 命名统一 | ❌ | **✅** | ✅ |
| 原型 v1 覆盖率 | 50% | **100%** | 100% |

**推荐方案 B**（平衡，最小破坏既有架构 + 完整 18 迁移，2-3 天可交付）。

---

## 6. 架构设计

### 6.1 模块结构（增量 ADDITIVE）

> 仅列出本变更涉及的修改/新增文件，不重述完整模块结构。

```
src/
├── pages/
│   └── SettingsPage.tsx                       [修改] 新增 1 个 SettingItem（源健康度阈值滑块组）
├── components/
│   ├── bottom-panel/logs/
│   │   ├── LogFilterBar.tsx                   [修改] 集成 10 source × 2×2 圆点
│   │   ├── LogsView.tsx                       [修改] 集成 SourceHealthBanner
│   │   ├── useLogStream.ts                    [修改] 暴露 entries.sources + logs:log event
│   │   └── SourceHealthBanner.tsx             [新增] 异常提示条（折叠/展开）
│   └── shared/
│       ├── SourceHealthDot.tsx                [新增] 2×2 圆点组件 + hover tooltip
│       └── SourceHealthTooltip.tsx            [新增] hover tooltip 文案
├── hooks/
│   ├── useSourceHealth.ts                     [新增] 活跃度 + 联通整合 hook（5s timer）
│   └── __tests__/
│       ├── useSourceHealth.test.ts            [新增] hook 单元测试（5 场景）
│       ├── useSourceHealth.contract.test.tsx  [新增] contract test 骨架 16 个
│       ├── LogFilterBar.health.test.tsx       [新增] 圆点视觉测试
│       └── SourceHealthBanner.test.tsx        [新增] banner 折叠行为
├── shared/
│   ├── api-client.ts                          [修改] 新增 diagnosticsApi（5 方法）
│   ├── module-registry.tsx                    [修改] 末尾追加 DIAGNOSTIC_HEALTH_CONTRIBUTION
│   ├── stores/
│   │   └── settingsStore.ts                   [修改] 新增 3 字段（threshold/checkInterval/cooldown）
│   └── types/
│       ├── sourceHealth.ts                    [新增] SourceHealth / SourceHealthMap / UseSourceHealthResult
│       ├── sourceHealthConfig.ts              [新增] SourceHealthConfigFields + DEFAULT + BOUNDS
│       └── connectivity.ts                    [新增] ConnectivityResponse / SourceReadiness
└── modules/
    └── bottom-panel/problems/                 [零修改] 15 消费方未直接调用 /api/diagnostic/*

src-tauri/
├── src/
│   ├── api/
│   │   ├── diagnostic.rs                      [修改] 4 路由改名为复数 + 旧路径 301 + 新增 connectivity handler
│   │   └── mod.rs                             [修改] 注册新路由
│   ├── services/
│   │   ├── source_health.rs                   [新增] 10 source readiness 检测逻辑
│   │   └── diagnostic.rs                      [修改] 导出 connectivity 函数
│   └── models/
│       ├── connectivity.rs                    [新增] ConnectivityReport / SourceReadiness / ReadinessStatus
│       └── diagnostic.rs                      [修改] 文档注释同步（路径字符串）
└── tests/
    └── connectivity_test.rs                   [修改] 严格断言（10 source × status/ready_ms/error + Location 头）

docs/
├── ARCHITECTURE.md                            [修改] §API 列表 + 4 端点改名说明
├── adr.md                                     [修改] 追加 ADR-27
├── modules/05-shared-module.md                [修改] 追加 source-health 子节
├── README.md                                  [修改] 19-source-health-monitor 索引
└── specs/changes/
    ├── 18-diagnostic-issues-api/              [修改] 4 文件 URL 同步
    ├── 15-bottom-panel-problems/              [修改] contracts/api-contracts.md §1.1.1-1.4.1 URL 同步
    └── 19-source-health-monitor/              [本 change 输出]
        ├── design.md                          [本文件]
        ├── tasks.md                           [任务清单]
        └── closure-checklist.md               [P0 闭环链]
```

### 6.2 数据流（增量）

```
┌─────────────────────────────────────────────────────────────┐
│ Tauri v2 启动（Rust 后端）                                    │
│  → 10 service init（AXUM / SCANNER / DB / ...）              │
│  → service_registry.readiness_report() 缓存到 OnceCell       │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│ 前端启动（React 19）                                          │
│  → t=0s 渲染 LogFilterBar（10 按钮，圆点全灰 idle 初态）     │
│  → t=1s useSourceHealth 调用 diagnosticsApi.getConnectivity() │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼  HTTP GET /api/diagnostics/connectivity
┌─────────────────────────────────────────────────────────────┐
│ 后端 connectivity() handler                                    │
│  → 读取 service_registry.readiness_report()                   │
│  → 构造 10 source × {status, ready_ms/error}                  │
│  → 返回 ConnectivityReport JSON                               │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼  Response 200
┌─────────────────────────────────────────────────────────────┐
│ useSourceHealth 整合                                           │
│  → 联通 healthy → status='healthy' + readyMs                 │
│  → 联通 unhealthy → status='unhealthy' + error                │
│  → 暴露 healthMap + lastSeenBySource                          │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│ LogFilterBar 圆点渲染                                          │
│  → 10 source × {healthy=绿, idle=灰, unhealthy=红}            │
│  → hover tooltip: "AXUM 最后消息: 12秒前 / 沉寂 35s / 启动失败"│
└─────────────────────────────────────────────────────────────┘
                     │
        持续 logs:log CustomEvent
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│ useSourceHealth 周期 timer (5s)                                │
│  → 每次 logs:log → 更新 lastSeenBySource[source]             │
│  → 5s 扫描 → 对比 now - lastSeenMs vs thresholdMs             │
│  → healthy → idle → emit_diagnostic_issue + SourceHealthBanner │
│  → 同一 source 60s cooldown 内仅 emit 1 次                    │
└─────────────────────────────────────────────────────────────┘
```

### 6.3 接口契约（**引用，不重写**）

涉及接口（已在 [contracts/api-contracts.md](./contracts/api-contracts.md) approved）：

| 端点 | 用途 | 契约引用 |
|------|------|---------|
| `GET /api/diagnostics/connectivity` | 启动联通测试（10 source readiness）| [api-contracts.md §2.1](./contracts/api-contracts.md) |
| `GET /api/diagnostics/issues` | 列出诊断问题（新路径）| [api-contracts.md §2.2](./contracts/api-contracts.md) + [18 contract §1.1](../../18-diagnostic-issues-api/contracts/api-contracts.md) |
| `DELETE /api/diagnostics/issues?resolved=true` | 批量清除已解决（新路径）| [api-contracts.md §2.3](./contracts/api-contracts.md) + [18 contract §1.2](../../18-diagnostic-issues-api/contracts/api-contracts.md) |
| `DELETE /api/diagnostics/issues/{id}` | 删除单条问题（新路径）| [api-contracts.md §2.4](./contracts/api-contracts.md) + [18 contract §1.3](../../18-diagnostic-issues-api/contracts/api-contracts.md) |
| `GET /api/diagnostics/export` | 导出诊断包 ZIP（新路径）| [api-contracts.md §2.5](./contracts/api-contracts.md) + [18 contract §1.4](../../18-diagnostic-issues-api/contracts/api-contracts.md) |
| 旧路径 `/api/diagnostic/*` | M1-M3 期间 301 重定向，M4 后 410 | [api-contracts.md §3 M1-M5](./contracts/api-contracts.md) |

### 6.4 领域模型（**引用，不重写**）

涉及模型（已在 [contracts/domain-models.md](./contracts/domain-models.md) approved）：

| 模型 | 用途 | 契约引用 |
|------|------|---------|
| `SourceHealth` | 单 source 状态机（前端内存态）| [domain-models.md §1](./contracts/domain-models.md) |
| `SourceHealthMap` | 10 source × 三态映射（hook 暴露）| [domain-models.md §1.3](./contracts/domain-models.md) |
| `SourceHealthConfigFields` | 3 字段持久化配置 | [domain-models.md §2](./contracts/domain-models.md) |
| `ConnectivityReport` / `SourceReadiness` | 后端响应 DTO | [domain-models.md §3](./contracts/domain-models.md) |
| `LogSource` (10 source 联合类型) | 复用 12-bottom-panel-logs | [domain-models.md §0 复用清单](./contracts/domain-models.md) |
| `DiagnosticIssue` (18 既有) | emit 公共 API 入参 | [domain-models.md §4.2](./contracts/domain-models.md) |

### 6.5 错误码（**引用，不重写**）

本 change 错误码全部以 `SH-` 前缀（130000+ 区间），不污染 18 既有 `DIAG-*`：

| 错误码 | 数值 | 触发场景 | 契约引用 |
|--------|:----:|---------|---------|
| `SH-CONNECTIVITY-001` | 130001 | 联通 API 5xx | [validation-rules.md §3.2](./contracts/validation-rules.md) |
| `SH-CONNECTIVITY-002` | 130002 | 联通 API 超时 (>2s) | 同上 |
| `SH-CONNECTIVITY-003` | 130003 | 联通 API 4xx | 同上 |
| `SH-CONNECTIVITY-004` | 130004 | 联通响应 JSON 解析失败 / 10 source 缺失 | 同上 |
| `SH-LEGACY-301` | 130100 | 旧路径 301 重定向 | 同上 |
| `SH-LEGACY-410` | 130110 | 旧路径已删除（M4 后）| 同上 |
| `SH-CONFIG-001` | 130201 | 阈值字段越界 | 同上 |
| `SH-CONFIG-002` | 130202 | 阈值字段 NaN / 负数 | 同上 |
| `SH-EMIT-001` | 130301 | emit_diagnostic_issue 失败 | 同上 |

### 6.6 事件契约（**引用，不重写**）

本 change **零事件新增**，仅消费 12 既有 `logs:log` + `sse:status` + 18 既有 `emit_diagnostic_issue`：

| 事件/API | 来源 | 消费方式 | 契约引用 |
|---------|------|---------|---------|
| `logs:log` CustomEvent | 12-bottom-panel-logs | 更新 lastSeenBySource | [events.md §1.1](./contracts/events.md) |
| `sse:status` CustomEvent | 12-bottom-panel-logs | 暂停/恢复 timer | [events.md §1.2](./contracts/events.md) |
| `emit_diagnostic_issue` API | 18-diagnostic-issues-api | 写入 diagnostic_issues 表 | [events.md §1.3](./contracts/events.md) |

---

## 7. 迁移计划（M1-M5 from contract-writer）

> 每步 M1-M5 独立可发布、独立可回滚（`git revert`），符合 V7 增量交付原则。
> 注意：M4（删除旧路径）**不在 19 PR 范围**（v0.2 cleanup backlog），但 M1-M3+M5 在 19 PR 范围。

| 阶段 | 内容 | 涉及文件 | 关联决策 | 风险 | 回滚 |
|------|------|---------|---------|:---:|------|
| **M1** | 后端双路由注册（4 端点 + 旧路径 301）| `src-tauri/src/api/diagnostic.rs` | D5 | MEDIUM | git revert + 删除 legacy_redirects |
| **M2** | 前端 `diagnosticsApi` 集中化 + 15 消费方迁移（如有）| `src/shared/api-client.ts` | D5, D7 | LOW | git revert |
| **M3** | 22 个 contract test（18 改路径 + 4 旧兼容）| `src-tauri/tests/connectivity_test.rs` | D5 | LOW | git revert |
| **M4** | 1 release 后删除旧路径（**独立 change**）| `src-tauri/src/api/diagnostic.rs` (v0.2) | D5 | LOW | git revert |
| **M5** | 文档全量同步（18 + 15 + ARCHITECTURE）| 7 个 docs/ 文件 | D5 | LOW | git revert（仅文档）|

**迁移顺序原则**：M1 → M2 → M3 → M5（**M4 下一 release 独立**），每步完成后跑 `pnpm tsc && cargo test && pnpm vitest run` 验证。

### 7.1 M1 — 双路由注册（后端）

详见 [api-contracts.md §3.1](./contracts/api-contracts.md)。关键代码：

```rust
pub fn build_routes() -> axum::Router<AppState> {
    use axum::routing::{delete, get};
    use axum::extract::Path;
    use axum::response::Redirect;

    // 新路径（v0.2 之后唯一保留）
    let new_routes = axum::Router::new()
        .route("/api/diagnostics/issues",
            get(list_issues).delete(clear_resolved_issues))
        .route("/api/diagnostics/issues/{id}", delete(delete_one_issue))
        .route("/api/diagnostics/export", get(export_diagnostic_bundle))
        .route("/api/diagnostics/connectivity", get(connectivity));  // 🆕 19 新增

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

**关键约束**：
- `list_issues` / `clear_resolved_issues` / `delete_one_issue` / `export_diagnostic_bundle` 函数 100% 不动
- `connectivity` 是本 change 新增 handler
- 路由合并用 `axum::Router::merge()`
- 模块名 `diagnostic` 保留（D2 决策：标识符不重构）

### 7.2 M2 — 前端 api-client 集中化

详见 [api-contracts.md §3.2](./contracts/api-contracts.md)。关键代码：

```typescript
// src/shared/api-client.ts (在 logsApi 之后追加)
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

**grep 验证**（proposal C25）：

```bash
grep -r "fetch.*'/api/diagnostic[^s]'" src/   # 必须零命中
```

### 7.3 M3 — 双路径测试覆盖

详见 [api-contracts.md §3.3](./contracts/api-contracts.md)。共 22 个 contract test：

| 端点 | 新路径测试 | 旧路径 301 测试 | 合计 |
|------|:---:|:---:|:---:|
| GET /issues | 3 | 1 | 4 |
| DELETE /issues (bulk) | 3 | 1 | 4 |
| DELETE /issues/{id} | 6 | 1 | 7 |
| GET /export | 3 | 1 | 4 |
| GET /connectivity | 3 | — | 3 |
| **合计** | **18** | **4** | **22** |

### 7.4 M4 — 1 release 后删除旧路径（v0.2 cleanup backlog）

**不在 19 PR 范围**，v0.2 release 后**独立 change** 实施。详见 [api-contracts.md §3.4](./contracts/api-contracts.md)。

### 7.5 M5 — 文档全量同步

详见 [api-contracts.md §3.5](./contracts/api-contracts.md)。共 7 个文档：

| # | 文档 | 改动量 | 责任方 |
|---|------|--------|--------|
| 1 | 18-proposal.md | 4 处 URL | doc-updater (19) |
| 2 | 18-design.md | 6+ 处 URL | doc-updater (19) |
| 3 | 18-tasks.md | 5+ 处 URL | doc-updater (19) |
| 4 | 18-contracts/api-contracts.md | 4 处 URL | doc-updater (19) |
| 5 | 15-contracts/api-contracts.md | §1.1.1/1.2.1/1.3.1/1.4.1 4 处 | **15 contract-writer 24h 内** |
| 6 | docs/contracts/api-contracts.md | 18-diagnostic 章节 | doc-updater (19) |
| 7 | docs/ARCHITECTURE.md | 1-2 处 | doc-updater (19) |

**M5 grep 验证**：

```bash
grep -r '/api/diagnostic[^s]' docs/ src/ src-tauri/src/ src-tauri/tests/ \
  --exclude-dir=archive --exclude='*v0.1*'  # 排除归档后零命中
```

---

## 8. 不变量约束（必须遵守）

| ID | 约束 | 来源 |
|----|------|------|
| **INV-SH-01** | ∀ source ∈ 10 source: SourceHealth.status ∈ {healthy, idle, unhealthy} | [domain-models.md §1.5](./contracts/domain-models.md) |
| **INV-SH-02** | status = 'healthy' → lastSeenMs 在 [startTime, now] 区间内 | 同上 |
| **INV-SH-03** | status = 'idle' → now - lastSeenMs ≥ thresholdMs | 同上 |
| **INV-SH-04** | status = 'unhealthy' → error !== undefined | 同上 |
| **INV-SH-05** | status 变化 = healthy → idle 必触发 emit_diagnostic_issue（idempotent）| 同上 |
| **INV-SH-06** | 同一 source 同一 idle 周期内仅 emit 1 次（firstSeenIdleAtMs 锁定）| 同上 |
| **INV-SHC-01** | SourceHealthConfigFields 3 字段均 ∈ [对应 min, max] 区间 | [domain-models.md §2.6](./contracts/domain-models.md) |
| **INV-SHC-02** | 设置变更 < 100ms 传播到所有 LogFilterBar 实例 | 同上 |
| **INV-SHC-03** | 应用重启后 3 字段持久（localStorage aigc-app-config-v1）| 同上 |
| **INV-SHC-04** | localStorage 中值非法 → migrate 降级为 DEFAULT | 同上 |
| **INV-CR-01** | ConnectivityReport.sources 必须包含 10 source 全部 | [domain-models.md §3.6](./contracts/domain-models.md) |
| **INV-CR-02** | status = 'healthy' → ready_ms 必填 | 同上 |
| **INV-CR-03** | status = 'unhealthy' → error 必填 | 同上 |
| **INV-EV-01** | logs:log 事件触发时, lastSeenBySource 必更新 | [events.md §1.1](./contracts/events.md) |
| **INV-EV-02** | source 字段缺失/非法 → 忽略该事件 | 同上 |
| **INV-EV-04** | 同一 source 在 cooldownMs 窗口内仅调用 emit 1 次 | [events.md §1.3](./contracts/events.md) |
| **CONSTRAINT-V01** | sourceHealthCheckIntervalMs < sourceHealthThresholdMs | [validation-rules.md §1.3](./contracts/validation-rules.md) |
| **CONSTRAINT-V02** | sourceHealthDiagCooldownMs >= sourceHealthThresholdMs | 同上 |
| **CONSTRAINT-V03** | sourceHealthThresholdMs / sourceHealthCheckIntervalMs >= 2 | 同上 |

---

## 9. 风险矩阵

| # | 风险 | 影响 | 概率 | 等级 | 缓解策略 |
|:-:|------|:---:|:---:|:---:|------|
| **R1** | 后端启动时序：10 source readiness 检测必须等所有 service init 完成 | 中 | 中 | 🟡 M | 后端用 `tokio::sync::OnceCell` 缓存 readiness，启动后 1s 第一次请求时强制刷新（[validation-rules.md §2.1](./contracts/validation-rules.md)）|
| **R2** | SSE 消息 `source` 字段是否可靠（必须非空）| 低 | 低 | 🟢 L | 既有 `services\logs\layer.rs` 已保证非空，19 useSourceHealth 加 `if (!entry?.source) return;` 防御 |
| **R3** | SettingsPage 存在性 | — | — | ✅ | 已确认存在 SystemSettingsPage（via ModuleConfigContribution，10 既有）|
| **R4** | 圆点视觉对 2×2 像素要求严格（高 DPI 屏幕）| 低 | 中 | 🟢 L | 用 `box-shadow` 双重描边确保 1px 视觉等效（[prototypes/03-styles.md](./prototypes/03-styles.md)）|
| **R5** | 周期 timer 与 SSE 重连竞态 | 中 | 中 | 🟡 M | `useSourceHealth` 内部监听 sse:status，断开时暂停 timer（[events.md §1.2](./contracts/events.md)）|
| **R6** | emit_diagnostic_issue 风暴 | 低 | 低 | 🟢 L | emit 失败时静默吞掉（不递归抛错），cooldown 60s 限流（[validation-rules.md §2.4 R4 + §2.6 R6](./contracts/validation-rules.md)）|
| **R7** | 跨 change 协调：与 12-bottom-panel-logs 复用 useLogStream | 中 | 低 | 🟢 L | Phase 1 Context 已确认 12 已合并 |
| **R8** | 18-diagnostic 破坏性迁移影响未消费方 | 中 | 中 | 🟡 M | M1-M5 完整迁移策略；M3 测试覆盖双路径一致（[api-contracts.md §3](./contracts/api-contracts.md)）|
| **R9** | 15 contract 文档回流校准未及时 | 中 | 中 | 🟡 M | C28 显式纳入 DoD；contract-writer 24h 内完成（按 18 design §0 校准责任方协议）|
| **R10** | 旧路径 1 release 后忘记删除 | 低 | 中 | 🟢 L | 1 release 后纳入 v0.2 cleanup backlog；M4 显式定义（[api-contracts.md §3.4](./contracts/api-contracts.md)）|
| **R11** | 19 膨胀到 2-3 天工作量 | 中 | 高 | 🟡 M | 用户决策（proposal §10）：单 PR 完整提交 |
| **R12** | 圆点性能 | 低 | 低 | 🟢 L | 10 source × 简单比较，< 5ms / 5s（spec §7.1 性能指标）|
| **R13** | settings store 字段冲突 | 低 | 低 | 🟢 L | 用 extend 而非覆盖（Zustand 既有模式）|

---

## 10. 整体验收标准（DoD — spec §13 完整化）

### 10.1 功能性（19 自身）

- [ ] 后端 `GET /api/diagnostics/connectivity` 返回 200 + 正确 JSON shape（10 source × {status, ready_ms?/error?}）
- [ ] 前端 1.5s 内显示启动联通结果（红点/绿点）
- [ ] 运行时沉寂检测准确：mock 35s 前 lastSeen → 圆点变灰；mock 5s 前 lastSeen → 圆点保持绿
- [ ] 配置化阈值生效：设置页修改 → UI 圆点状态**实时**变化（不需 reload）
- [ ] 双重反馈：检测到 AXUM 沉寂 → (a) emit warn 日志条目；(b) SourceHealthBanner 显示提示
- [ ] 启动失败分组：SCANNER 启动失败时，banner 中**单独标注**「启动失败」（非"沉寂"）

### 10.2 18-diagnostic 破坏性迁移

- [ ] **C24** 后端 4 个路由注册路径字符串全部 `/api/diagnostics/*`（带 s）
- [ ] **C25** 前端 `api-client.ts` 新增 `diagnosticsApi` 集中化 client，单测通过
- [ ] **C26** M1 双路由注册：curl 旧路径 `/api/diagnostic/issues` 返回 301 + Location: `/api/diagnostics/issues`
- [ ] **C26** M1 双路由注册：curl 新路径 `/api/diagnostics/issues` 返回 200
- [ ] **C27** 18-diagnostic docs/（proposal/design/tasks/contracts）4 文件 ~30 处 URL 字符串同步
- [ ] **C28** 15 contract §1.1.1/1.2.1/1.3.1/1.4.1 4 处 URL 同步（**回流校准**）
- [ ] **M3** 22 个 contract test 全过（18 改 + 4 旧兼容）
- [ ] **ARCHITECTURE.md / docs/contracts/api-contracts.md** 同步更新
- [ ] `grep -r '/api/diagnostic[^s]' docs/ src/ src-tauri/src/ src-tauri/tests/` 排除 v0.1 归档后零命中

### 10.3 非功能性

- [ ] 单元测试覆盖率 ≥ 80%（hook + 组件 + store）
- [ ] 视觉回归测试通过（3 状态截图 + tooltip 截图）
- [ ] `detect_changes()` 输出符合预期（影响面 < 15 文件）
- [ ] 无 N+1 / 无内存泄漏（timer 清理 / map 容量上限）
- [ ] 暗色 / 亮色主题下圆点均可识别（对比度 ≥ 3:1）

### 10.4 全栈工作流

- [ ] Phase 2-9 全部 PASS（Proposal → Context → Spec → Contract → Plan → Code → Review → Doc-Sync → Commit）
- [ ] GitNexus impact() 风险等级 ≤ MEDIUM（R8 已识别为 M 级）
- [ ] 视觉验收（vision-audit）通过
- [ ] E2E 全链路（启动 → 沉寂 → 恢复）通过

---

## 11. 任务依赖图

```
M1 (§1 后端联通 + 18 迁移) ─┐
                            ├─→ M2 (§2 前端 api-client + diagnosticsApi) ─→ M3 (§3 useSourceHealth) ─→ M4 (§4 UI 圆点 + Banner) ─→ M5 (§5 SettingsPage) ─→ §6 文档同步 ─→ §7 E2E ─→ §8 Review/Commit
                            ↑                                                       ↑
                            │                                                       └─ T5.3 settings store 边界测试
                            └─ T2.4 legacy_compat test 验证 301 重定向
```

---

## 12. 与 18-diagnostic 同步

| 18 既有契约 | 19 实施 | 状态 |
|-----------|---------|:---:|
| [18 contract §1.1-1.4](../../18-diagnostic-issues-api/contracts/api-contracts.md) 4 端点 | 后端 4 路由改名为复数 + 旧路径 301（M1）| ✅ 覆盖 |
| [18 design §4.3](../../18-diagnostic-issues-api/design.md) D1 路由决策（不带 v1）| 19 继承 D3 决策（不带 v1）| ✅ 覆盖 |
| [18 design §4.5](../../18-diagnostic-issues-api/design.md) emit 公共 API | 19 useSourceHealth 调用 `emitDiagnosticIssue()` 写入沉寂日志 | ✅ 覆盖 |
| [18 §API Contract](../../18-diagnostic-issues-api/contracts/api-contracts.md) 4 端点权威定义 | 19 同步修改文档 URL 字符串（C27）| ✅ 覆盖 |

**结论**：19 与 18 通过 M1-M5 迁移策略无缝衔接，18 handler 函数体 100% 不动，仅路由注册 + 文档同步。

---

## 13. 变更记录

| 日期 | 变更 | 作者 |
|------|------|------|
| 2026-07-11 | 初始 v1 — Phase 5 Plan（D1-D8 决策 + M1-M5 迁移 + 文档影响清单 + 13 风险 + DoD）| planner |

---

## 14. 关联文档

- [proposal.md](./proposal.md) — v2 决策基础（C1-C28 + M1-M5 + R1-R11）
- [spec.md](./spec.md) — v1 实施规范（5 BDD + 3 Invariants + 4 E2E）
- [contracts/](./contracts/) — 5 文件契约（api-contracts / domain-models / events / validation-rules / contract-tests）
- [prototypes/](./prototypes/) — 5 段必出（线框图/交互/样式/状态/移交）
- [docs/ARCHITECTURE.md](../../ARCHITECTURE.md) — 项目架构
- [docs/adr.md](../../adr.md) — 26 个 ADR（拟追加 ADR-27）
- [18-diagnostic-issues-api/](../../18-diagnostic-issues-api/) — 迁移源
- [15-bottom-panel-problems/](../../15-bottom-panel-problems/) — 15 contract 回流目标
- [12-bottom-panel-logs/](../../12-bottom-panel-logs/) — useLogStream 复用基线
- [10-app-shell/](../../10-app-shell/) — ModuleConfigContribution 协议
- [tasks.md](./tasks.md) — 任务清单（本变更）
- [closure-checklist.md](./closure-checklist.md) — 闭环链（本变更）
