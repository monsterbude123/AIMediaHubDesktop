# Proposal: 19-source-health-monitor

> **Change**: 19-source-health-monitor | **阶段**: Phase 2 Proposal（**重审 v2**）
> **日期**: 2026-07-11 | **优先级**: P1 | **复杂度**: 🟡 中（含破坏性迁移）
> **状态**: ⏳ 草案 v2（待用户审批）
> **重审原因**: 用户决策 (a) 编号 13→19；(b) API 路径统一带 s（破坏性）→ 触发 18-diagnostic 4 端点同步迁移
> **决策记录**: 见文件末尾「决策日志」

---

## 0. 重审 diff 摘要（v1 → v2）

| 维度 | v1（已删除 13-source-health-monitor） | v2（本文件 19-source-health-monitor） | 变更原因 |
|------|---------------------------------------|---------------------------------------|----------|
| 编号 | 13（与 13-bottom-panel-terminal 冲突） | **19** | 用户决策：避免编号冲突 |
| 联通 API 路径 | `/api/diagnostics/connectivity`（带 s） | `/api/diagnostics/connectivity`（带 s） | 不变（v1 已正确） |
| 18-diagnostic 旧路径 | 维持 `/api/diagnostic/*`（带冲突） | **改为 `/api/diagnostics/*`（带 s）** | 用户决策：全栈命名统一 |
| 18-diagnostic 迁移 | 未覆盖 | **新增 C5-C7 + §5.5 破坏性迁移计划** | 决策 b 的连锁影响 |
| Open Questions | 5 项（含编号、路径） | **3 项**（OQ1 编号、OQ2 路径已解决） | 用户决策消除 2 项 |

---

## 1. 背景与动机

### 1.1 现状

- `src\components\bottom-panel\logs\LogFilterBar.tsx` 已有 10 个 source 按钮（AXUM / SCANNER / DB / ASSET / PLUGIN / AIGC / HTTP / DIAGNOSTIC / SSE / WORKBENCH），目前**仅作日志过滤维度**。
- `src\components\bottom-panel\logs\useLogStream.ts` 维护 SSE 订阅 + entries 状态，但**未对 source 维度聚合活跃度**。
- 后端 `src-tauri\src\api\diagnostic.rs` 已有 4 个 `/api/diagnostic/*` 端点（18-diagnostic-issues-api 已落地），但**无 source readiness 检测**。
- 18-diagnostic-issues-api 提供的 `emit_diagnostic_issue()` 公共 API 是本 change 沉寂日志的承载点。
- 18-diagnostic 路由前缀当前为 `/api/diagnostic/*`（**单数**），与本 change 联通 API 的 `/api/diagnostics/*`（**复数**）不一致 → 触发本 v2 决策统一为复数。

### 1.2 痛点

| 痛点 | 反向语义失败 |
|------|--------------|
| 用户在 UI 看到「AXUM」按钮但**不知道 AXUM 真的在工作吗** | 「按钮存在」≠「source 健康」 |
| 「看不见消息 = 异常」无法实现 | 当前仅按 entries 列表长度判断，沉寂 source 被淹没在海量日志中 |
| 后端启动失败（如 SCANNER 卡死）**无任何 UI 提示** | 必须等到用户主动查看日志才能发现 |
| 跨多 source 联合诊断时**缺乏统一健康度视图** | 每个 source 独立判断，缺乏"哪个 source 拖了后腿"的总览 |
| 现有 API 命名 `/api/diagnostic/*` 单复数混用，与 `/api/diagnostics/connectivity` 不一致 | 命名规则破坏 → 调用方记忆负担、文档分散 |

### 1.3 价值

- **启动可观测**：应用启动 1.5s 内即能识别 10 个 source 中哪些没起来（红点 🔴）。
- **运行可观测**：实时发现沉寂 source（灰点 ⚫），不需要等用户主动排查。
- **配置化阈值**：适应不同负载场景（开发环境 30s，生产环境可调 5min）。
- **双重反馈**：diagnostic 日志条目（机器可读） + UI 提示条（人可读），双通道保障可见性。
- **闭环到诊断基础设施**：与 AGENTS.md 0.2 节"诊断基础设施已建设完成"对齐，所有异常都进入诊断体系。
- **API 命名统一**：18-diagnostic 同步迁移到 `/api/diagnostics/*` 后，全栈 diagnostic 子系统路径前缀一致（`/api/diagnostics/{issues,export,connectivity}`），降低文档分裂 + 调用方认知成本。

---

### 1.4 范围对比（v1 vs v2）

| 维度 | v1（13 旧目录） | v2（19 新目录） | 增量 |
|------|----------------|----------------|------|
| 19 自身能力 | C1-C23（启动联通 + 实时监控 + UI 圆点 + 异常反馈 + 阈值） | C1-C23 不变 | 0 |
| 18-diagnostic 迁移 | 未覆盖 | **C24-C28**（路由改名 + api-client 集中化 + 双路由兼容 + 文档同步 + 15 contract 回流） | +5 |
| 工作量 | 1-2 天 | 2-3 天（**+100%**） | 主要是 M1-M5 迁移 |
| 风险等级 | MEDIUM | **MEDIUM+**（R8 破坏性迁移） | +1 风险条目 |
| 跨 change 协调 | 0 项回流 | **2 项回流**（15 contract + 18 docs） | +2 |

---

## 2. Capabilities（可验证）

### 2.1 启动联通测试

| # | 能力 | 验证方式 |
|---|------|---------|
| C1 | 启动后 1s 内前端调用 `GET /api/diagnostics/connectivity`（**带 s**） | E2E：Playwright 启动应用 → 在 `t=1.5s` 截图 |
| C2 | 后端响应 JSON 含 10 个 source 的 readiness 状态（healthy/unhealthy） | 集成：单测 + curl 验证 JSON shape |
| C3 | 启动失败的 source 在 LogFilterBar 上显示 **🔴 红点** | 视觉回归：mock 后端返回 9 healthy + 1 unhealthy，截图断言红点位置 |
| C4 | 联通检测**不依赖日志流**（即使 AXUM 沉寂也能联通） | 单元：模拟 AXUM 无日志 → 联通仍返回 healthy（AXUM 进程在） |

### 2.2 实时活跃度监控

| # | 能力 | 验证方式 |
|---|------|---------|
| C5 | `useLogStream` 维护 `lastSeenBySource: Map<LogSource, number>` 状态 | 单元：mock SSE entry → 验证 lastSeen 更新 |
| C6 | 每次新 log entry 到达 → 更新对应 source 的 `lastSeen` | 单元：mock 3 entries（AXUM/SCANNER/DB）→ 验证 map 3 项 |
| C7 | 周期 timer（默认 5s）扫描所有 source，对比 `lastSeen` 与 `now` | 单元：fake timer → 验证扫描触发 |
| C8 | 超过阈值（默认 30s，可配置）的 source 在 UI 变 **⚫ 灰点** | 单元：注入 35s 前的 lastSeen → 验证圆点状态 |
| C9 | timer 在 SSE 断开 / 组件 unmount 时清理 | 单元：unmount → 验证 `clearInterval` 被调用 |

### 2.3 UI 状态可视化

| # | 能力 | 验证方式 |
|---|------|---------|
| C10 | LogFilterBar 每个 source 按钮右上角叠加 **2×2 圆点** | 视觉：Storybook 截图 + CSS 检查 `::after` 伪元素 |
| C11 | 圆点颜色三态：🟢 绿（活跃，`< threshold`） / ⚫ 灰（沉寂，`≥ threshold`） / 🔴 红（启动失败） | 视觉：3 个状态截图 + 像素采样 |
| C12 | hover tooltip 显示「最后消息: X秒前 / 沉寂 X秒 / 启动失败」 | 组件：Playwright hover → 断言 tooltip 文本 |
| C13 | 圆点动画：状态切换时 200ms 颜色淡入淡出（不闪烁） | 视觉：transition 截图前后帧 |

### 2.4 异常反馈（双重通道）

| # | 能力 | 验证方式 |
|---|------|---------|
| C14 | 首次检测到 source 沉寂时，调用 `emit_diagnostic_issue(level=warn, source, description="AXUM 已沉寂 45s")` | 单元：mock emit → 验证调用参数 |
| C15 | 同一 source 在沉寂周期内**只 emit 一次**（避免日志风暴） | 单元：连续 3 个 timer tick → 验证 emit 仅调用 1 次 |
| C16 | source 恢复活跃后，下次沉寂**重新 emit**（可计数） | 单元：沉寂→活跃→沉寂 序列 → 验证 emit 调用 2 次 |
| C17 | 在 `SseReconnectBanner` 下方新增 `SourceHealthBanner` 组件 | 组件：渲染测试 + 视觉截图 |
| C18 | `SourceHealthBanner` 实时显示「AXUM 已沉寂 45s」「SCANNER 启动失败」 | 组件：mock 2 个异常 source → 断言 banner 文本 |
| C19 | 启动失败的 source 在 banner 中**单独分组**（区别于"沉寂"） | 视觉：截图对比"沉寂"（黄字）vs"启动失败"（红字） |

### 2.5 配置化阈值

| # | 能力 | 验证方式 |
|---|------|---------|
| C20 | settings store 新增 `sourceHealthThresholdMs: number` 字段（默认 30000） | 单元：store 初始值断言 |
| C21 | 设置页加「源活跃度阈值」滑块（范围 5000-300000ms，步长 5000） | 组件：拖动滑块 → 验证 store 更新 |
| C22 | 阈值变化**实时影响 UI**（不需重启、不需刷新） | 集成：从 30000 改到 5000 → 圆点立刻变红 |
| C23 | 阈值持久化（Zustand persist） | 单元：设置值 → reload → 值保留 |

---

## 3. 18-diagnostic 破坏性迁移能力（**新增**）

> 🛑 **本章节是 v2 重审新增**。决策 b 要求 18-diagnostic 现有 4 端点路径同步从单数 `/api/diagnostic/*` 改为复数 `/api/diagnostics/*`。这是**破坏性变更**，必须在本 change 范围内处理。

| # | 能力 | 验证方式 |
|---|------|---------|
| **C24** | 后端 `src-tauri/src/api/diagnostic.rs` 4 个路由路径改名 `/api/diagnostic/X` → `/api/diagnostics/X` | 集成：18 个 contract test 全部用新路径通过 |
| **C25** | 前端 `src/shared/api-client.ts` 新增 `diagnosticsApi` 集中化 client（15 消费方当前直接 fetch，统一到 client） | 单元：api-client 单测 + 调用方迁移 grep 验证 |
| **C26** | 旧路径 `/api/diagnostic/*` **双路由注册 1 个 release**（301 兼容），新前端代码统一用 `/api/diagnostics/*` | 集成：curl 旧路径返回 301 → 新路径 200；新路径直接 200 |
| **C27** | 18 contract / 18 proposal / 18 design / 18 tasks 全部 URL 字符串同步更新 | 文档：grep `/api/diagnostic[^s]` 在 18 docs/ 下零命中 |
| **C28** | 15 contract 文档 §1.1.1/1.2.1/1.3.1/1.4.1 4 处 URL 同步校准（**§0 校准触发条件 #1 触发**） | 文档：15 contract URL grep 全 `/api/diagnostics/` |

> **C26 重要约束**：双路由是**保险措施**，但**不是长期方案**。具体执行见 §5.5 迁移策略。

---

## 4. Non-Goals（明确不做）

| # | 排除项 | 理由 |
|---|--------|------|
| NG1 | **不做"自动修复 source 沉寂"**（仅监测 + 提示，不干预） | 修复属于各 source 自身职责，本 change 不跨界 |
| NG2 | **不做跨实例/多租户监控** | 仅本机单体应用 |
| NG3 | **不做历史活跃度图表** | 仅实时状态，趋势图 v2 再议 |
| NG4 | **不做源消息速率统计**（msg/s、p99 等） | 仅活跃/沉寂二态 + 沉寂时长 |
| NG5 | **不做自定义 source** | 10 个固定：AXUM / SCANNER / DB / ASSET / PLUGIN / AIGC / HTTP / DIAGNOSTIC / SSE / WORKBENCH |
| NG6 | **不做 source 优先级排序** | LogFilterBar 按既有顺序排列，不引入权重 |
| NG7 | **不做跨 Tab 联动** | 仅 BottomPanel logs Tab 可见，不联动到 StatusBar / TopBar |
| NG8 | **不做后端主动健康心跳** | 仅前端 lastSeen 机制，不引入后端 heartbeat 协议（v2） |
| NG9 | **18-diagnostic 旧路径无限期保留** | 仅 1 个 release 双路由后删除（详见 §5.5 M4） |
| NG10 | **不带 `/api/v1/` 前缀** | 与 18-diagnostic 既定方案 D1 决策一致——diagnostic 子系统独立子域，**不带版本号**（18 design §2.1） |

---

## 5. 影响面（粗估，Phase 1 Context 阶段细化）

### 5.1 前端改动（本 change 主战场）

| 文件 | 类型 | 说明 |
|------|------|------|
| `src\components\bottom-panel\logs\LogFilterBar.tsx` | 修改 | 加 2×2 圆点 + hover tooltip |
| `src\components\bottom-panel\logs\useLogStream.ts` | 修改 | 增 `lastSeenBySource` 状态 + 周期 timer |
| `src\hooks\useSourceHealth.ts` | **新增** | 独立 hook，封装活跃度判定逻辑（便于单测） |
| `src\components\bottom-panel\logs\SourceHealthBanner.tsx` | **新增** | SseReconnectBanner 下的次级 banner |
| `src\components\bottom-panel\logs\__tests__\useSourceHealth.test.ts` | **新增** | hook 单元测试 |
| `src\components\bottom-panel\logs\__tests__\LogFilterBar.health.test.tsx` | **新增** | 圆点视觉测试 |
| `src\stores\settingsStore.ts` | 修改 | 加 `sourceHealthThresholdMs` 字段 |
| `src\pages\SettingsPage.tsx`（或同等位置） | 修改 | 加阈值滑块 |
| `src\api\diagnostics.ts` | **新增** | `getConnectivity()` 函数（与 15 消费方同形） |

### 5.2 后端改动

| 文件 | 类型 | 说明 |
|------|------|------|
| `src-tauri\src\services\diagnostic.rs` | 修改 | 新增 `connectivity` handler（10 source × `{status, last_emit_at?}`） |
| `src-tauri\src\services\logs\layer.rs` | 复用 | 已有 `source` 字段，无需改动 |
| `src-tauri\src\api\mod.rs` | 修改 | 注册 `/api/diagnostics/connectivity` 路由 |
| `src-tauri\src\models\diagnostic.rs` | 修改 | 新增 `SourceReadiness` 模型（详见 §5.5 C24） |

### 5.3 文档改动

| 文件 | 说明 |
|------|------|
| `docs\ARCHITECTURE.md` | 加 1 段「源健康度监控」模块说明 |
| `docs\contracts\api-contracts.md` | 加 `GET /api/diagnostics/connectivity` 契约 |
| `docs\contracts\domain-models.md` | 加 `SourceReadiness` 模型 |
| `docs\modules\05-shared-module.md`（或新建） | 描述 useSourceHealth hook 边界 |
| **18-diagnostic 全套文档** | **详见 §5.5 破坏性迁移计划（C27）** |

### 5.4 测试改动

- 单元测试：~10 个（hook 5 + 组件 3 + store 2）
- 集成测试：~3 个（联通 API + banner + settings 联动）
- E2E 场景：~2 个（启动红点 + 沉寂灰点）
- 18 contract test：18 个测试路径断言批量替换（**C24 衍生**）

### 5.5 破坏性迁移计划（**18-diagnostic API 路径复数化**）🛑

> 🛑 **本章是 v2 重审核心**。用户决策 b 要求 18-diagnostic 4 端点路径全部统一为复数 `/api/diagnostics/*`。这是对 18 已落地实现的**破坏性变更**，本节给出明确迁移策略与工作量估算。

#### 5.5.1 影响清单（基于扫描结果）

**后端源代码层**（3 文件）：

| 旧路径 | 新路径 | 后端文件:行 | 类型 | 备注 |
|--------|--------|-------------|------|------|
| `GET /api/diagnostic/issues` | `GET /api/diagnostics/issues` | `src-tauri/src/api/diagnostic.rs:369` | 路由注册 | `list_issues` |
| `DELETE /api/diagnostic/issues` | `DELETE /api/diagnostics/issues` | `src-tauri/src/api/diagnostic.rs:370` | 路由注册 | `clear_resolved_issues` |
| `DELETE /api/diagnostic/issues/{id}` | `DELETE /api/diagnostics/issues/{id}` | `src-tauri/src/api/diagnostic.rs:372-373` | 路由注册 | `delete_one_issue` |
| `GET /api/diagnostic/export` | `GET /api/diagnostics/export` | `src-tauri/src/api/diagnostic.rs:376` | 路由注册 | `export_diagnostic_bundle` |
| `/api/diagnostic/*`（注释） | `/api/diagnostics/*` | `src-tauri/src/api/diagnostic.rs:5, 8-11, 30, 155, 183, 195, 217, 360-363` | 注释/doc comment | 7+ 处字符串 |
| 路由注册 | — | `src-tauri/src/api/mod.rs:7, 44, 45` | 模块声明 + merge 调用 | 模块名 `diagnostic` 保留（**函数名/模块名不重构**，仅路径变） |
| Doc 注释 | — | `src-tauri/src/models/diagnostic.rs:140, 165` | doc 注释 | 2 处 |

**测试层**（1 文件）：

| 文件 | 类型 | 改动量 |
|------|------|--------|
| `src-tauri/tests/diagnostic_api_contract_test.rs` | 18 个 contract test 路径断言 | 18 处 URL 字符串替换 |

**前端层**（关键发现：**0 个直接调用点**）：

| 文件 | 现状 | 改动量 |
|------|------|--------|
| `src/shared/api-client.ts` | **无 diagnostic 集中化 client**（仅 `logsApi`） | 0（19 change 内新增 `diagnosticsApi` 是 C25 的产出） |
| `src/components/bottom-panel/problems/`（15 消费方） | 尚未发现 `fetch('/api/diagnostic/...')` 字面调用 | 0（15 可能在 V2 阶段实现，已与 19 C25 合并到 api-client） |

> ⚠️ **前端"零调用点"的关键含义**：
> - 15 消费方变更面比预想小——19 change 不需要做 15 的回流校准（§0 校准触发条件 #1 不触发）
> - 但 15 contract 文档 §1.1.1/§1.2.1/§1.3.1/§1.4.1 仍然写死了 URL → 仍需文档回流（详见 C28）

**文档层**（6+ 文件）：

| 文件 | 改动类型 | 改动量 |
|------|----------|--------|
| `docs/specs/changes/18-diagnostic-issues-api/proposal.md` | URL 字符串 | §API Contracts 4 处 |
| `docs/specs/changes/18-diagnostic-issues-api/design.md` | URL 字符串 + 方案对比叙事 | §2.1 6+ 次出现 |
| `docs/specs/changes/18-diagnostic-issues-api/tasks.md` | URL 字符串 | 任务标题/契约引用 5+ 处 |
| `docs/specs/changes/18-diagnostic-issues-api/contracts/api-contracts.md` | URL 字符串 | 4 处（权威源） |
| `docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md` | URL 字符串 | §1.1.1/§1.2.1/§1.3.1/§1.4.1 4 处（**回流校准**） |
| `docs/contracts/api-contracts.md`（项目根） | URL 字符串 | 18-diagnostic 章节 |
| `docs/ARCHITECTURE.md` | 路径描述 | 1-2 处 |

**总影响范围**：
- **后端 1 文件 7+ 处 + 测试 1 文件 18 处 + 文档 7 文件 30+ 处**
- **前端 0 处直接调用**（仅新增 api-client 集中化）
- **合计 ~10 文件 ~60 处字符串改动**

#### 5.5.2 迁移策略（M1-M5）

| 阶段 | 动作 | 责任方 | 验证 |
|------|------|--------|------|
| **M1 双路由注册** | 后端 `build_routes()` 同时注册 4 个新路由 `/api/diagnostics/*` + 保留 4 个旧路由 `/api/diagnostic/*`（1 个 release） | implementer | 18 个 contract test 改用新路径 + 4 个旧路径测试保留 + curl 验证双 200 |
| **M2 前端切到新路径 + api-client 集中化** | (a) `api-client.ts` 新增 `diagnosticsApi`（与 `logsApi` 同形）；(b) 15 消费方（实现时）从 `diagnosticsApi` 调 | implementer (19 change) | 单元：`diagnosticsApi` 单测；grep `'/api/diagnostic[^s]'` 前端 0 命中 |
| **M3 测试覆盖两种路径响应一致** | 新增 4 个 contract test 验证旧路径 301 → 新路径 200 | implementer (19 change) | `cargo test diagnostic_api_contract_test` 22 个全过（18 改 + 4 旧兼容） |
| **M4 1 个 release 后删除旧路径** | 下一个 release (v0.2) 删除 `build_routes()` 中 4 个旧路由 + 4 个旧路径 contract test | implementer (独立 change) | 旧路径 curl 返回 404；新路径 200 |
| **M5 文档全量同步** | 18 全部文档 + 15 contract + ARCHITECTURE + api-contracts 7 个文件 URL 字符串替换 | doc-updater (19 change) | `grep -r '/api/diagnostic[^s]' docs/` 零命中（排除 v0.1 归档引用） |

#### 5.5.3 关键设计决策

**D2: 保留模块名 `diagnostic::build_routes()` 不变**
- 理由：模块名 / 函数名是 Rust 内部标识符，外部 HTTP 路径才需要"复数化"
- 重构模块名会触发跨文件 import 链更新（mod.rs + diagnostic.rs 内部），ROI 低
- 19 change 改的是**字符串字面量**（路径），不动标识符

**D3: 不引入 `/api/v1/diagnostics/*`**
- 理由：18 design §2.1 D1 决策已确定 `diagnostic` 子系统独立子域不带 v1
- 19 继承此决策
- 唯一例外：旧路径保留期（NG9）也不加 v1

**D4: 不做路径版本协商（`Accept: application/vnd.amh.v2+json`）**
- 理由：破坏性变更通过 URL 路径显式表达，更简单可控
- 客户端不升级也能通过 301 自动跳转（若浏览器/EventSource 支持；本场景是 fetch 故 OK）

#### 5.5.4 工作量估算

| 任务 | 工作量 | 估时 |
|------|--------|------|
| 后端 routes 字符串替换（4 路由 + 1 个 mod.rs + 注释） | ~10 行 | 30 min |
| 后端 18 个 contract test URL 替换 | ~18 处字符串 | 30 min |
| 后端 4 个旧路径兼容路由 + 4 个 301 测试 | ~30 行 + 4 测试 | 1.5 h |
| 前端 `diagnosticsApi` client 新增 | ~50 行 | 1 h |
| 前端 15 消费方迁移到 client（如有） | ~20 行 | 1 h |
| 文档全量同步（7 文件 ~30 处） | — | 2 h |
| 集成测试 + 回归 | — | 1 h |
| **合计** | — | **~7-8 h** |

> ⚠️ **本 change 工作量从 v1 估算的 1-2 天膨胀到 v2 估算的 2-3 天**。这是用户决策 b 的连锁影响，必须在 DoD 中显式声明。

---

#### 5.5.5 旧路径 301 重定向实现细节

```rust
// src-tauri/src/api/diagnostic.rs (M1 阶段伪代码)
pub fn build_routes() -> axum::Router<AppState> {
    use axum::routing::{delete, get};
    use axum::response::Redirect;

    // 新路径（v0.2 之后唯一保留）
    let new_routes = axum::Router::new()
        .route("/api/diagnostics/issues", get(list_issues).delete(clear_resolved_issues))
        .route("/api/diagnostics/issues/{id}", delete(delete_one_issue))
        .route("/api/diagnostics/export", get(export_diagnostic_bundle));

    // 旧路径（仅 v0.1 → v0.2 期间保留，301 → 新路径）
    let legacy_redirects = axum::Router::new()
        .route("/api/diagnostic/issues", get(|| async { Redirect::permanent("/api/diagnostics/issues") }))
        .route("/api/diagnostic/issues/{id}", delete(|| async { Redirect::permanent("/api/diagnostics/issues/{id}") }))
        .route("/api/diagnostic/export", get(|| async { Redirect::permanent("/api/diagnostics/export") }));

    new_routes.merge(legacy_redirects)
}
```

> ⚠️ **路由参数透传**：旧路径 `/api/diagnostic/issues/{id}` 重定向到 `/api/diagnostics/issues/{id}` 时，`{id}` 必须从 Path 提取并填入新 URL。上面伪代码用闭包占位，implementer 阶段需用 `Path<String>` extractor 接管。

---

## 6. 风险与依赖

| # | 风险 | 等级 | 缓解 | Phase 4 Contract 待确认 |
|---|------|------|------|------------------------|
| R1 | 后端启动时序：10 个 source readiness 检测必须等所有 service init 完成 | 🟡 M | 后端在 router 层用 `tokio::sync::OnceCell` 缓存 readiness，启动后 1s 第一次请求时强制刷新 | 联通 API 是否带 `?force_refresh=true` 参数 |
| R2 | SSE 消息 `source` 字段是否可靠（必须非空） | 🟢 L | 既有 `services\logs\layer.rs` 已保证非空，需 Phase 1 验证 | 10 个 source 字符串是否与前端 enum 严格匹配 |
| R3 | 设置页存在性：当前项目可能没有 settings page | 🟡 M | 最低成本：在 StatusBar 加一个阈值按钮（popover）作为 v1 入口 | UI 入口位置 |
| R4 | 圆点视觉对 2×2 像素要求严格（高 DPI 屏幕） | 🟢 L | 用 `box-shadow` 双重描边确保 1px 视觉等效 | Storybook 视觉基线 |
| R5 | 周期 timer 与 SSE 重连竞态：SSE 断开时 timer 仍跑 | 🟡 M | `useSourceHealth` 内部监听 SSE status，断开时暂停 timer | useLogStream 暴露 `status` 状态 |
| R6 | emit_diagnostic_issue 风暴：检测到沉寂 → emit → 但 emit 本身失败 | 🟢 L | emit 失败时静默吞掉（不递归抛错），记录到 console.error 即可 | emit 失败处理策略 |
| R7 | 跨 change 协调：与 12-bottom-panel-logs 复用 useLogStream | 🟡 M | 通过 gitnexus query 验证 12 是否在主分支已合并 | 12 状态确认 |
| **R8** | **18-diagnostic 破坏性迁移影响未消费方** | 🟡 M | M1-M5 完整迁移策略；M3 测试覆盖双路径一致 | — |
| **R9** | **15 contract 文档回流校准未及时** | 🟡 M | C28 显式纳入 19 DoD；contract-writer 24h 内完成（按 18 design §0 校准责任方协议） | — |
| **R10** | **旧路径 1 个 release 后忘记删除** | 🟢 L | 1 个 release 后纳入 v0.2 cleanup backlog；M4 显式定义 | — |
| **R11** | **19 膨胀到 2-3 天工作量** | 🟡 M | 拆分为 19-A（联通 + UI）和 19-B（18 迁移）两阶段提交 | 是否拆分？ |

---

## 7. 验收标准（DoD）

### 7.1 功能性（本 change 主战场）

- [ ] 后端 `GET /api/diagnostics/connectivity` 返回 200 + 正确 JSON shape（10 source × `{status, last_emit_at?}`）
- [ ] 前端 1.5s 内显示启动联通结果（红点/绿点）
- [ ] 运行时沉寂检测准确：mock 35s 前 lastSeen → 圆点变灰；mock 5s 前 lastSeen → 圆点保持绿
- [ ] 配置化阈值生效：设置页修改 → UI 圆点状态**实时**变化（不需 reload）
- [ ] 双重反馈：检测到 AXUM 沉寂 → (a) emit warn 日志条目；(b) SourceHealthBanner 显示提示
- [ ] 启动失败分组：SCANNER 启动失败时，banner 中**单独标注**「启动失败」（非"沉寂"）

### 7.2 18-diagnostic 破坏性迁移（v2 新增）

- [ ] **C24** 后端 4 个路由注册路径字符串全部 `/api/diagnostics/*`（带 s）
- [ ] **C25** 前端 `api-client.ts` 新增 `diagnosticsApi` 集中化 client，单测通过
- [ ] **C26** M1 双路由注册：curl 旧路径 `/api/diagnostic/issues` 返回 301 + Location: `/api/diagnostics/issues`
- [ ] **C26** M1 双路由注册：curl 新路径 `/api/diagnostics/issues` 返回 200
- [ ] **C27** 18-diagnostic docs/（proposal/design/tasks/contracts）4 文件 ~30 处 URL 字符串同步
- [ ] **C28** 15 contract §1.1.1/1.2.1/1.3.1/1.4.1 4 处 URL 同步（**回流校准**）
- [ ] **M3** 22 个 contract test 全过（18 改 + 4 旧兼容）
- [ ] **ARCHITECTURE.md / docs/contracts/api-contracts.md** 同步更新
- [ ] `grep -r '/api/diagnostic[^s]' docs/ src/ src-tauri/src/ src-tauri/tests/` 排除 v0.1 归档后零命中

### 7.3 非功能性

- [ ] 单元测试覆盖率 ≥ 80%（hook + 组件 + store）
- [ ] 视觉回归测试通过（3 状态截图 + tooltip 截图）
- [ ] `detect_changes()` 输出符合预期（影响面 < 15 文件）
- [ ] 无 N+1 / 无内存泄漏（timer 清理 / map 容量上限）
- [ ] 暗色 / 亮色主题下圆点均可识别（对比度 ≥ 3:1）

### 7.4 全栈工作流

- [ ] Phase 2-9 全部 PASS（Proposal → Context → Spec → Contract → Plan → Code → Review → Doc-Sync → Commit）
- [ ] GitNexus impact() 风险等级 ≤ MEDIUM（R8 已识别为 M 级）
- [ ] 视觉验收（vision-audit）通过
- [ ] E2E 全链路（启动 → 沉寂 → 恢复）通过

---

## 8. Open Questions（待主上下文 / 用户确认）

> v1 5 项 OQ，v2 已解决 2 项（OQ1 编号、OQ2 路径前缀决策完成）。剩 3 项 + 1 项 v2 新增。

1. **R11 工作量膨胀** — 19 拆分为 19-A（联通 + UI）和 19-B（18 迁移）两阶段，还是单 PR 完成？推荐：**单 PR 完整提交**，因两阶段共享测试 + 文档同步成本。
2. **设置页位置** — 项目内是否存在 settings page？若无，v1 是否在 StatusBar 放 popover 入口？
3. **timer 周期** — 任务说默认 5s，是否需要做成可配置（与阈值一样）？
4. **暗色主题** — 圆点颜色在暗色背景下是否需要切换（绿/灰/红 三态在 #1a1a1a 下的对比度）？
5. **🆕 18-diagnostic 旧路径保留期** — 1 个 release 是否足够？还是无限期保留（直到所有客户端升级）？推荐：1 个 release（NG9 约束）。

---

## 9. 下一步

主上下文收到本提案后：

1. 解决 §8 Open Questions（尤其 OQ1 拆分策略、OQ5 旧路径保留期）
2. 委派 spec-writer 进入 Phase 3 → 撰写 `spec.md`（BDD ≥ 3 + Invariants ≥ 2 + E2E ≥ 3 + **§X 破坏性迁移场景**）
3. 涉及 UI（圆点、banner、tooltip）→ spec 阶段必须出 prototypes/
4. 涉及 18-diagnostic 路由变更 → spec 阶段必须出 **migration-test spec**（M3 双路径测试场景）
5. 涉及 15 contract 文档回流 → spec 阶段通知 15 contract-writer 启动校准（24h SLA）

---

## 10. 决策日志

| 日期 | 决策 | 决策人 | 影响 |
|------|------|--------|------|
| 2026-07-11 | 编号 13 → 19（避免与 13-bottom-panel-terminal 冲突） | 用户 | 目录重命名，13 旧 proposal.md 已删除 |
| 2026-07-11 | API 路径带 s（统一为 `/api/diagnostics/*`） | 用户 | 19 联通 API 用复数；触发 18-diagnostic 4 端点同步迁移 |
| 2026-07-11 | 18-diagnostic 迁移纳入 19 change 范围 | **待用户确认（§8 OQ-R11）** | 决定工作量和拆分粒度 |
| 2026-07-11 | 旧路径双路由保留 1 个 release | **待用户确认（§8 OQ-5）** | 决定是否无限期保留 |
| 2026-07-11 | 15 contract 文档回流校准触发 | **自动**（§0 校准触发条件 #1） | 15 contract-writer 24h 内完成 4 处 URL 校准 |
| 2026-07-11 | D2-D4 设计决策（保留模块名 / 不带 v1 / 不做版本协商） | implementer 建议，主上下文确认 | 已在 §5.5.3 固化 |

---

**审批门禁**：用户签字（确认 R11 拆分策略 + OQ5 旧路径保留期 + 整体方案）→ Phase 1 Context（gitnexus impact 覆盖 19 + 18）→ Phase 3 Spec。

---

## 11. References（权威源引用）

| 引用 | 路径 | 用途 |
|------|------|------|
| 18-diagnostic proposal | [docs/specs/changes/18-diagnostic-issues-api/proposal.md](../18-diagnostic-issues-api/proposal.md) | D1 路由决策（不带 v1） |
| 18-diagnostic design | [docs/specs/changes/18-diagnostic-issues-api/design.md](../18-diagnostic-issues-api/design.md) | §2.1 方案对比 / §4.5 emit 公共 API |
| 18-diagnostic 权威 API contract | [docs/specs/changes/18-diagnostic-issues-api/contracts/api-contracts.md](../18-diagnostic-issues-api/contracts/api-contracts.md) | 4 端点权威定义（本 change 修改） |
| 15 消费方契约 | [docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md](../15-bottom-panel-problems/contracts/api-contracts.md) | **回流校准目标**（§0 校准触发条件 #1） |
| 12-bottom-panel-logs 父 change | [docs/specs/changes/11-bottom-panel-shared/](../11-bottom-panel-shared/) | useLogStream 复用基线 |
| 项目架构 | `docs/ARCHITECTURE.md` | 诊断子系统定位 + 模块边界 |
| 项目 ADR | `docs/adr.md` | ADR-005 REST 设计（与 D3 一致） |
| Schema 权威 | `docs/contracts/schema.sql` §13 | diagnostic_issues 表 DDL |
| 既有 api-client | `src/shared/api-client.ts` | `logsApi` 同形新增 `diagnosticsApi` |
| 模块集成标准 | `docs/specs/changes/10-app-shell/module-integration-standard.md` | AGENTS.md 0.4 要求 |
| GitNexus 索引 | `npx gitnexus analyze` 跑前必跑 | 19 + 18 跨 change 索引同步 |

---

**End of Proposal v2** — 主上下文请用户审批。
