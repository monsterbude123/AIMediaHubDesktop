---
layer: process
---

# v3.0 基础框架脚手架 & MVP 实施路线图

> **版本**: v3.0.0-alpha.23  
> **日期**: 2026-07-09  
> **同步状态**: 依赖清单与 [ARCHITECTURE.md](ARCHITECTURE.md) 对齐，数据库定义见 [contracts/schema.sql](contracts/schema.sql)，质量体系见 [test-plan/quality-gating.md](test-plan/quality-gating.md)  
> **最新变更**: DOC SYNC #4（00-02-app-shell C15 增量批次 — Workbench 布局 4 个回归 Bug 修复的 spec/contract/closure 文档补写）。阶段 1b 标记更新为「C15 增量批次 — 文档/Contract/闭环补写完成 — 2026-07-09」，新增 1b.14 C15 任务表 + 4 个核心术语（`WorkbenchTabBar.leafScope` / `SplitResizeHandle.containerSizeRef` / `FlexContainerHint` / `GlobalTabBarCondition`）+ 4 个 INV-LAYOUT-01~04。

---

## 0. 依赖清单 — Cargo.toml / package.json

> **事实源**：`src-tauri/Cargo.toml` + `package.json`（权威定义）。本节仅给出索引。
> **精简内容**（关键依赖项）：
>
> - **Rust 核心**（Cargo.toml）：`tauri 2` + `axum 0.8` + `tokio 1` + `tower 0.5` + `tower-http 0.6` + `sqlx 0.8`（sqlite+chrono+migrate）+ `serde 1` + `tracing 0.1` + `figment 0.10` + `thiserror 2` + `uuid 1` + `chrono 0.4` + `async-trait 0.1` + `aes-gcm 0.10`（API Key 加密）+ `walkdir 2` + `image 0.25`（缩略图）+ `reqwest 0.12` + `sha2 0.10` + `async-stream 0.3` + `moka 0.12`（缓存）+ `human-panic 2` + 5 个 tauri-plugin
> - **React 前端**（package.json）：`react 19` + `react-dom 19` + `react-router-dom 7` + `zustand 5` + `@tanstack/react-query 5` + `tailwindcss 4` + `lucide-react 0.400` + `typescript 5.5` + `vite 6` + `vitest 2` + `@testing-library/react 16`

---

## 1. 新仓库初始化

> **精简内容**：核心 4 步 — `npm create tauri-app@latest` → `npm install` 依赖 → `npx shadcn@latest init/add` → 复制 Cargo.toml 到 src-tauri/。

---

## 2. MVP 实施路线图（详细任务拆解）

### 阶段 1d: 队列平台（多模块基座）✅ Accept + Archive 完成 (4-5d) — 03-05-queue-platform

> ✅ **阶段 1d 全部闭环** (03-05-queue-platform, 2026-07-13): Intake → Proposal → Spec → Contract → Plan → DOC SYNC #1 → Closure-Define → Implement → Review → DOC SYNC #2 → Accept → Archive。  
> 📦 **产出**: 项目级标准 [docs/standards/queue-integration.md](standards/queue-integration.md)（947 行 / 9 段 / 5 段必含）+ `contracts/` 4 件套（domain-models 729 + api-contracts 713 + events 845 + validation-rules 1014 行）+ `contract-tests/` 3 文件 89 cases（mock-first 模式，超额 78% ≥ 50 任务要求）+ 12 INV（10 强制 + 2 建议）+ `design.md` 845 行 / 10 决策 / 11 段 + `tasks.md` 829 行 / 26 任务 / 8 阶段 / 22 [NOW] + 4 [OPTIONAL] + `closure-checklist.md` 5 P0 + 3 P1 + 4 BLOCKED。  
> 🎯 **实施**: 22/22 [NOW] 任务 100% + 178/178 单元测试 + tsc 0 errors + 12 INV 全部实现 + 16 章节 DRIFT 100% 对齐 + 78% 复用 16 + 0 硬编码端口 + 0 安全漏洞。  
> 🏆 **验收**: **Accept 4.04/5.00 CONDITIONAL PASS**（7 维度 4.0/4.2/3.8/4.5/4.3/4.0/3.5，0 硬门禁触发，单维度均 ≥ 3.0，安全 4.3 ≥ 4.0）。  
> ⚠️ **6 已知遗留 V1 阶段补**: 1 P1（合同测试 41 失败 RED 骨架）+ 2 P2（vite alias / eslint）+ 3 P3（E2E / 压测 / 视觉验收）。  
> 🔗 **依赖**: 03-06-bottom-panel-queue 批次 A（78% 复用基线 ✅）· 11-bottom-panel-shared ✅ Intake · 03-02-model-management 📐 Plan（21 接入为消费方 0 修改）· 00-03-diagnostic-issues-api ✅ Accept + Archive（21 消费 emit 公共 API）· 05-task-queue 📐 Plan（不阻塞，21 mock-first，CL-009/010 等待 05 Accept）。  
> 🎯 **目标**: 16 沉淀的项目级标准化 + 多模块基座（4 module × 8 SSE 事件 + GenericTask 联合类型 + 3 视图模式），后续任务类模块（V2 视频转码/AI 推理/资产扫描）按 21 标准接入。

| # | 任务 | 验证 | 状态 |
|---|------|------|:----:|
| 1d.1 | GenericTask<TaskKind, TaskPayload> 联合类型 + 4 Kind 判别 + 7 状态机 | TDD 8+ cases / pnpm tsc --noEmit 0 errors | ✅ |
| 1d.2 | 32 SSE 事件命名空间 + EVENT_ALIAS 桥接 (camelCase ↔ snake_case) | sseEvents.contract.test.ts 48 cases | ✅ |
| 1d.3 | useTaskPlatformStore 17 actions（11 沿用 + 6 跨 module） + SortStore v2 + migrate | vitest 单测 + 持久化 roundtrip | ✅ |
| 1d.4 | TaskPlatformView 3 视图模式（grouped/switcher/mixed）+ 6 视图状态派生 | 组件测试 + 性能预算 P95 < 500ms | ✅ |
| 1d.5 | 03-02-model-management 接入示例（ModelDownloadPayload + useModelDownloadQueue）| 09 API 零修改 + hook 单测 | ✅ |
| 1d.6 | 18-diagnostic 接入示例（DiagnosticCollectPayload + useDiagnosticCollectQueue）| 18 emit API 零修改 + hook 单测 | ✅ |
| 1d.7 | 测试 + DOC SYNC + 集成（vitest + playwright 3 视图模式 E2E）| L1-L5 门禁 + closure-checklist 5 P0 闭环 | ✅ |

> **关键决策**: D1 GenericTask 联合类型（4 Kind 判别）/ D2 useTaskPlatformStore 17 actions / D3 32 SSE 事件 + EVENT_ALIAS 桥接 / D4 TaskPlatformView 3 视图模式 / D5 持久化 v1→v2 迁移 / D6 6 视图状态派生 / D7 接入标准 5 段必含 / D8 03-02-model-management 接入（消费方扩展 0 修改）/ D9 00-03-diagnostic 接入 / D10 7 状态机扩展（+cancelling）。详见 [21/design.md](archive/done/21-queue-platform/design.md) §0.2 + [21/proposal.md](archive/done/21-queue-platform/proposal.md)。

| # | 任务 | 验证 | 状态 |
|---|------|------|:----:|
| 1c.1 | c1 Data Layer — 8 张表 migration + 域模型 + 04 兼容性检查 + 路由注册 | `sqlx::migrate!` + cargo check | 📐 |
| 1c.2 | c2 Scanner — BLAKE3/SHA256 双路径 + 三级跳过 + SSE 进度 + 孤儿检测 | 集成测试：mock 文件系统 | 📐 |
| 1c.3 | c3 Detail View — 列表 API (14 params) + 详情 CRUD + 前端 ModelsPage + FilterBar + ModelDetail | 契约测试 + vitest | 📐 |
| 1c.4 | c4 Organization — 5 张子表 CRUD + 标签复用 + 依赖图 + 反向查询 + TagPicker/DependencyList | 契约测试 + vitest | 📐 |
| 1c.5 | c5 Recommend — 4 步 JOIN + moka 缓存 + RecommendPanel 前端 | 单元测试 + vitest | 📐 |
| 1c.6 | c6 Cold Storage — 同盘/跨盘归档 + 磁盘使用 + ArchiveDialog/DiskUsagePanel | 契约测试 + vitest | 📐 |
| 1c.7 | c7 Ecosystem — 03 Capability::ModelDownload 扩展 + Civitai 下载 + DownloadDialog | 契约测试 + vitest | 📐 |

> **关键决策**: D1 ModelService 门面聚合 7 子 service；D2 ScannerService 内部管理取消令牌；D3 moka sync cache 推荐查询；D4 标签复用 01-02-tag-system；D5 下载复用 00-05-task-queue；D6 单文件 migration；D7 力导向依赖图延后 Phase 3；D8 Phase 1 即实现 rightPanelComponent。详见 [design.md](specs/changes/03-02-model-management/design.md) §2。

### 阶段 2: AI 服务配置 (3-4天) — 平台能力层 2a

> **2026-07-24 重排**：本阶段从"业务模块"前移到编排层上游（[ADR-030](adr.md#adr-030)）。Agent 必须有 LLM 才能跑，AI 服务是 02-01-deepagents-infra 的工具源。

| # | 任务 | 验证 |
|---|------|------|
| 2.1 | `ai_service_configs` + `ai_service_keys` 表 migration | migration |
| 2.2 | 实现 `services/ai/openai_client.rs` — OpenAICompatibleClient（**唯一的 Adapter**） | 集成测试：调 OpenAI |
| 2.3 | 实现 `services/ai/service_manager.rs` — 多服务管理 + failover | 集成测试：双服务故障转移 |
| 2.4 | 实现 `utils/crypto.rs` — API Key 加解密 (AES-256-GCM) | 往返测试 |
| 2.5 | 实现多 Key 轮询 (Arc<AtomicUsize> + failover) | 集成测试 |
| 2.6 | 实现 `api/ai_services/` — CRUD + validate + refresh-models | curl 测试 |
| 2.7 | 前端: ServiceList + ServiceForm + KeyManager | 组件测试 |

> **只实现 OpenAICompatibleClient。** 所有 AI 服务通过 OpenAI 兼容端点统一接入。新增服务只需一条数据库 INSERT。
>
> **依 ADR-030**：LLM 默认配置入口在 `00-04-system-settings`（不是本表），AI 服务只负责 Provider 注册 / Key 轮询 / 模型发现，不重复实现 KV 配置。

### 阶段 3: AIGC 任务队列 (5-7天) → 基座层阶段 1e（已提级）

> **2026-07-24 重排**：任务队列从"业务模块"提升至"基座层"，编号 `05-task-queue` ([ADR-030](adr.md#adr-030))。原因：SSE 管道是 02-01-deepagents-infra streaming 的物理依赖，必须排在 agent 之前。
> **依 03-05-queue-platform 项目标准**：`docs/standards/queue-integration.md` 5 段必含 + GenericTask 联合类型。

| # | 任务 | 验证 |
|---|------|------|
| 3.1 | `aigc_tasks` + `pool_configs` 表 migration | migration |
| 3.2 | 实现任务队列引擎 (SQLite 持久化) | 单元测试 |
| 3.3 | 实现池调度 (含防饥饿 — aging/priority boost) | 单元测试 |
| 3.4 | 实现 Worker 执行器 + Provider 调用（agent-driven 模式：agent 提交 → 入队 → Worker 执行 → SSE 回调） | 集成测试 |
| 3.5 | 实现 SSE 进度推送 (broadcast channel → Axum SSE) | curl -N 测试 |
| 3.6 | 实现启动恢复 — 查询 processing 任务 → 重置为 pending | 模拟崩溃→重启 |
| 3.7 | 实现 中断/恢复 (cancel_rx watch channel + HITL) | 集成测试 |
| 3.8 | 实现 `api/aigc/` — CRUD + stream | curl 测试 |
| 3.9 | 前端: TaskList + TaskForm + QueueStatus | 组件测试 |

### 阶段 4: 标签系统 (3-4天) — 平台能力层 2b

> **2026-07-24 重排**：标签系统从"业务模块"前移到编排层上游（[ADR-030](adr.md#adr-030)）。Agent 需要标签维度作为查询工具（按 category/model/character 等筛选资产）。

| # | 任务 | 验证 |
|---|------|------|
| 4.1 | `tag_categories` + `tags` + `asset_tags` 表 migration | migration |
| 4.2 | 实现标签 CRUD + scope 隔离 + 维度树 | 单元测试 |
| 4.3 | 实现 `api/tags/` — CRUD + 按维度筛选 | curl 测试 |
| 4.4 | 实现自动标签规则 (模型名/工具来源) | 扫描时自动打标签 |
| 4.5 | 前端: TagSelector + 标签筛选面板 | 组件测试 |

### 阶段 5: MVP 整合 (3-4天) — 应用层阶段 4d

| # | 任务 | 验证 |
|---|------|------|
| 5.1 | E2E: 扫描→配置 AI→提交任务→产出入库→标签筛选 | Playwright |
| 5.2 | Tauri 打包 Windows (.msi) | 安装/启动/功能验证 |
| 5.3 | Tauri 打包 macOS (.dmg) | 安装/启动/功能验证 |
| 5.4 | 性能基准: 扫描 1000 文件 <5s, 内存 <200MB | metrics |
| 5.5 | 文档同步: 更新模块文档 + 变更记录 | doc review |
| 5.6 | lint + test 全覆盖 | CI green |

### 新增阶段（2026-07-24 治理后插入）

#### 阶段 1d: 系统设置（基座层 1d）
```
- system_settings 表已存在（012_system_settings.sql）
- 实现 4 端点：GET/PUT/DELETE/POST /api/v1/config
- 实现 useAppConfigStore 后端持久化（持久到 system_settings）
- 实现 SystemSettingsPage：主题/语言/窗口/扫描默认 + agent LLM 默认项
  agent LLM 默认项 keys:
    - agent.default_model: "claude-sonnet-4" / "gpt-4o"
    - agent.default_provider: <ai_service_configs.id>
    - agent.system_prompt_suffix: 业务特定附加指令（空字符串）
- 验收：设置变更后 live 生效、reload 不丢、跨标签页同步（'storage' event）
```

#### 阶段 1e: 任务队列引擎（基座层 1e）
```
- 见"阶段 3"已被合并重排到此处
- 与 03-05-queue-platform 协议对齐（GenericTask / SSE 事件命名空间）
```

#### 阶段 3a: DeepAgents 编排层
```
目标：让 LLM 能消费平台能力
- Python sidecar 生命周期管理（FastAPI 启动/停止/健康检查脚本）
- AgentManager（Rust）：维护 agent 实例池 + broadcast channel 推事件
- Python sidecar 通过 localhost HTTP + SSE 与 Rust 通信
- create_deep_agent() 工厂 + SubAgent 注册表
- Checkpointer：checkpoints.db 独立 SQLite（SqliteSaver）
- Skills 加载器：扫描 .trae/skills/{name}/SKILL.md 三级渐进加载
- 知识沉淀（[ARCHITECTURE §2.4](ARCHITECTURE.md#24-编排层的知识沉淀agentsmd--rules--skills)）：
  - AGENTS.md（已落）
  - .trae/rules/agent-sandbox.md（沙箱原则）
  - .trae/rules/agent-async.md（异步约束）
  - .trae/rules/agent-hitl.md（HITL 审批清单）
  - .trae/skills/asset-search/SKILL.md（如何查询资产）
  - .trae/skills/task-submit/SKILL.md（如何提交任务）
  - .trae/skills/tag-query/SKILL.md（如何按维度筛选）
- 5 条硬约束（自检脚本）：
  - agent 禁止 import src-tauri/src/ 业务模块
  - 所有调用必须经 REST API（@shared/api-client）
  - 写操作 permissions[].mode="interrupt"
  - 5s 内必须返回（>5s 走 task_queue）
  - SubAgent 上限 5 个
- 验收：最小闭环"用户在 AgentPanel 问"最近 10 个资产" → agent 调 assets API → 返回结果"
```

#### 阶段 4a: 插件注册表（应用层 4a）
```
- 实现 ManifestSchema 扩展：agent_config 字段（system_prompt / skills / tools / permissions）
- 实现 PluginRegistry：扫描 → 解析 manifest → 注册到 plugin_registry 表
- 实现 SubAgent 自动创建：manifest 包含 agent_config 时，调用 02-01-deepagents-infra
- 实现路由挂载 + 侧边栏注册 + 标签维度自动创建
- 验收：装载一个最小插件（含 agent_config）+ 通过 AgentPanel 调通
```

---

## 3. 开发环境启动

```bash
# 1. 安装依赖
npm install

# 2. 启动开发模式 (Rust 后端 + React 前端 + HMR)
cargo tauri dev

# 3. 单独测试后端
cargo test

# 4. 构建生产包
cargo tauri build

# 5. 运行数据库 migration
cargo run --bin migrate

# 迁移前自动备份: 复制 app_data.db → app_data.db.backup-{timestamp}
# 迁移失败 → 自动还原备份 → 记录错误日志
# 开发环境: 提供了 `cargo run --bin migrate-revert` 用于回滚最近的迁移
```
> `sqlx::migrate!` 只支持正向迁移。手动回滚流程: 1) 关闭应用 2) 替换回备份文件 3) 重启。生产发布前必须做迁移测试。

---

## 4. 关键技术链路说明（反馈 P1 补全）

### 4.1 Rust → 浏览器 CustomEvent 桥接

```
Rust 后端事件 (broadcast channel)
  → SSE endpoint (/api/v1/events/plugin)
  → 前端 EventSource 接收
  → 解析事件 → 包含 plugin_id + event_type
  → dispatch CustomEvent 到对应插件的 EventTarget
```

插件的 `events.ts` 订阅 SSE 并转译为 CustomEvent：
```typescript
// src/shared/events.ts 核心逻辑
const es = new EventSource('/api/v1/events/plugin');
es.onmessage = (msg) => {
  const { pluginId, event, data } = JSON.parse(msg.data);
  window.dispatchEvent(new CustomEvent(event, { detail: { pluginId, ...data } }));
};
```

### 4.2 插件编译与加载

Phase 1 方案：插件与平台**共用同一个 Vite 构建**。插件代码在 `src/plugins/{id}/index.tsx`，通过 React.lazy 动态导入。

隔离说明：Phase 1 的隔离是**基于约定的**（通过 @shared/ 调用、通过 events 订阅），不是沙箱级别的。文档明确标注此边界。

Phase 3 预留 iframe 隔离方案。

### 4.3 启动恢复策略

```
平台启动:
  → 查询 status='processing' 的任务
  → 分为两类:
      A. 有 abortSignalId → AI Provider 端可能还在执行
      B. 无 abortSignalId → 进程崩溃，AI Provider 端状态未知
  → 策略:
      A 类: 尝试 abort → 标记 failed (reason="shutdown_incomplete")
      B 类: 标记 failed (reason="recovery_unknown")
  → 不自动重新执行 → 由用户手动 resume
```

### 4.4 api-client 统一方案

只保留 `src/shared/api-client.ts` 一个版本。平台 UI 自身也使用 `@shared/api-client`（不传 `X-Plugin-ID` 或传 null）。

scaffold-roadmap 中旧的 `src/lib/api-client.ts` 删除。

---

## 变更记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-07-12 | v3.0.0-alpha.24 | V8 技能版本同步（[ADR-028](adr.md#adr-028)「fullstack4traev8 → V8 升级治理（一次切换策略，V7 DEPRECATED）」）：本路线图自 V8 起由 [docs/standards/module-integration.md](standards/module-integration.md) §8 V8 治理条款统一管理。V8 阶段表 11 phase（Cockpit/Intake/Proposal/Spec/Prototype/Contract/Plan/DOC SYNC #1/Closure-Define/Implement/Review/DOC SYNC #2/Accept）覆盖全栈流水线，业务 6 阶段不变（阶段 0a/b/c + 1/1a/1b/1c + 2/3/4/5）。 |
| 2026-07-09 | v3.0.0-alpha.23 | DOC SYNC #4（00-02-app-shell C15 增量批次 — Workbench 布局 4 个回归 Bug 修复）：阶段 1b 新增 1b.14 C15 任务表（4 个核心术语 + 4 个 INV-LAYOUT-01~04 + 6 个 V-LAYOUT-01~06 + c15-layout-contract.test.tsx + spec/contract/closure 补写）。状态标记为 🟡 文档/Contract/闭环补写完成（实现已落到 working tree，等待 reviewer 复评 + 主上下文 commit）。版本号 alpha.22 → alpha.23 |
| 2026-07-07 | v3.0.0-alpha.22 | DOC SYNC #3（00-02-app-shell 增量批次 C11/C12/C13 知识回流）：阶段 1b 标记为「🟢 增量归档完成」+ 新增 T26~T30 增量任务表（1b.8~1b.12）+ 关键决策追加 5 Store 隔离 + useAppConfigStore 与 layoutStore 职责切分。版本号 alpha.21 → alpha.22 |
| 2026-07-06 | v3.0.0-alpha.21 | DOC SYNC #1（03-02-model-management Plan 后知识回流）：新增阶段 1c 模型管理（7 任务组 / 35 task / ~14-19 天），状态标记为 📐 Plan 完成。8 项关键决策摘要。依赖清单无新增（复用 Storage/BLAKE3/moka/reqwest 等现有依赖） |
| 2026-07-06 | v3.0.0-alpha.19 | DOC SYNC #2（00-02-app-shell Implement 后同步）：阶段 1b 标记为 🟢 已完成；任务表全部 📐→🟢；产出更新为 23 组件 + 4 Store + 3 hooks + 3 类型 + 2 utils + 14 测试文件；版本号 alpha.18 → alpha.19 |
| 2026-07-06 | v3.0.0-alpha.18 | DOC SYNC #1（00-02-app-shell Contract + Plan 后知识回流）：新增阶段 1b Workbench App Shell 框架（25 任务 / 7 Phase / ~59h），状态标记为 📐 Plan Ready；标注与 02-asset-management 的前置依赖关系；版本号 alpha.17 → alpha.18 |
| 2026-07-06 | v3.0.0-alpha.17 | DOC SYNC #2（02-asset-management + 03-default-asset-mount 双 Review APPROVED）：阶段 1a 全部 🟡→🟢 已完成（含 migration 013 补充）。产出更新为 9 文件（2 migrations + 7 修改）。Review 数据补全（02: 4.71/5.0 A级, 03: 4.43/5.0 B级）。测试数据更新（03: 52 后端 + 45 前端）。版本号从 alpha.15 → alpha.17 |
| 2026-07-06 | v3.0.0-alpha.15 | 07-diagnostic-feedback DOC SYNC #2（E2E 验收后）：阶段 0c 产出说明更新（新增 DiagnosticTestPage + NotFoundPage + bug-triage agent）；E2E 验证结果标注（5 场景通过，3 问题修复） |
| 2026-07-06 | v3.0.0-alpha.14 | 03-default-asset-mount DOC SYNC #1：阶段 1a 新增 03 子任务表（7 项任务，全部 🟡 待实现）+ 关键决策摘要。阶段 1a 状态更新为 📐 Plan APPROVED。产出说明更新 |
| 2026-07-06 | v3.0.0-alpha.13 | 02-asset-management DOC SYNC #2：阶段 1 标记为 🟢 已完成；§2 任务表全部标记 🟢 并更新为实际实现细节（11 REST endpoints + SSE + 16 前端组件 + 6 共享模块）。产出说明更新（241 tests, 0 failures, tsc 0 errors） |
| 2026-07-06 | v3.0.0-alpha.12 | 07-diagnostic-feedback DOC SYNC：阶段 0c 标记为 🟢 已完成；新增 §0.4 诊断反馈系统任务表（6 项任务，全部 🟢）；阶段 0 产出说明新增 0c（3 文件新增 + 2 文件增强，vitest 62/62 + cargo test 21/21） |
| 2026-07-06 | v3.0.0-alpha.11 | 01-scaffold-foundation DOC SYNC #3：Review 4.580/5 CONDITIONAL PASS 知识回流；tsc 0 errors + vitest 34/34 门禁数据确认；阶段 0b 产出更新为全流水线完成 |
| 2026-07-06 | v3.0.0-alpha.9 | 01-scaffold-foundation DOC SYNC #2：阶段 0.1/0.2/0.3 全部标记为 🟢 已完成；阶段 0b 产出更新为 Rust 29 + FE 18 files |
| 2026-07-06 | v3.0.0-alpha.8 | 01-scaffold-foundation DOC SYNC #1：阶段 0.1/0.2/0.3 标记为 🟡 已规划待实现；阶段 0b 状态更新为 plan → implement 切换点；spec/contracts/design/tasks 均已 approved |
| 2026-07-06 | v3.0.0-alpha.7 | 00-base-prepare 完成：标记 0.2.1/0.2.4/0.3.4 已完成，补全阶段 0a 产出说明 |
| 2026-06-13 | v3.0.0-alpha.5 | 全面重写：同步 architecture-quality-review 依赖版本；插件体系纳入 Phase 0；修正文档索引；config.rs 使用 figment；main.rs 包含 PluginRegistry + tracing；补全关键技术链路说明 |
| 2026-06-13 | v3.0.0-alpha | 初始版本 |
