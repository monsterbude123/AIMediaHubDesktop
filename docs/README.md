---
layer: fact
---

# AIGC Media Hub v3 — 文档索引

> 遵循 **fullstack4traev8 V7** 规范：DOC FIRST + Cockpit 驾驶舱 + 披露式分阶段开发。
>
> 🛩️ **[项目驾驶舱](specs/.state-card.md)** — 查看当前进度和所有计划阶段
> 📑 **文档地图** — 按模块拆分的代码地图：[后端](CODEMAPS/backend.md) · [前端](CODEMAPS/frontend.md)；机器索引走 `doc-map-manager` 技能（SQLite `docs/.docmap/docmap.db` + ChromaDB / Zvec 向量索引）
>
> ⚙️ **[系统设置中心](standards/module-integration.md)** — 业务模块通过 ModuleConfigContribution 协议贡献配置（[00-02-app-shell §11/§12](modules/00-02-app-shell.md)）

---

## 持久文档层（永远是真相）

| 文档 | 路径 | 内容 |
|------|------|------|
| **架构总览** | [ARCHITECTURE.md](ARCHITECTURE.md) | 平台核心+插件体系架构全景、设计模式映射、模块概览、依赖关系图、通信矩阵 |
| **产品需求文档** | [prd.md](prd.md) | 产品定位、功能模块、非功能需求、技术选型、用户旅程 |
| **架构决策记录** | [adr.md](adr.md) | 30 个 ADR：Tauri/Axum/SQLx/插件体系/标签 scope/事件通知/Storage trait/tracing/figment/moka/DeepAgents/四层架构/模块次序重排 |
| **实施路线图** | [scaffold-roadmap.md](scaffold-roadmap.md) | 完整 6 阶段任务拆解、Cargo.toml 依赖清单、关键技术链路说明（**全部计划永不丢失**） |

### 模块设计

| 编号 | 模块 | 文档 |
|------|------|------|
| 00-00 | 平台共享模块 | [modules/00-00-shared-module.md](modules/00-00-shared-module.md) |
| 00-02 | Workbench App Shell | [modules/00-02-app-shell.md](modules/00-02-app-shell.md) |
| 00-03 | 诊断问题 API | [modules/00-03-diagnostic.md](modules/00-03-diagnostic.md) |
| 00-05 | AIGC 任务队列 | [modules/00-05-task-queue.md](modules/00-05-task-queue.md) |
| 01-01 | AI 服务配置 | [modules/01-01-ai-services.md](modules/01-01-ai-services.md) |
| 01-02 | 标签系统 | [modules/01-02-tag-system.md](modules/01-02-tag-system.md) |
| 01-03 | 资产管理 | [modules/01-03-asset-management.md](modules/01-03-asset-management.md) |
| 03-01 | 插件系统 | [modules/03-01-plugin-system.md](modules/03-01-plugin-system.md) |
| 03-02 | 模型管理 | [modules/03-02-model-management.md](modules/03-02-model-management.md) |
| 03-03 | ComfyUI 集成 | [modules/03-03-comfyui.md](modules/03-03-comfyui.md) |
| 03-04 | AIGC 能力集成 | [modules/03-04-aigc-capabilities.md](modules/03-04-aigc-capabilities.md) |
| 03-05 | 队列平台（多模块基座）| [modules/03-05-queue-platform.md](modules/03-05-queue-platform.md) |
| 03-06 | BottomPanel（logs/terminal/output/problems/queue）| [modules/03-06-bottom-panel-problems.md](modules/03-06-bottom-panel-problems.md) · [modules/03-06-bottom-panel-queue.md](modules/03-06-bottom-panel-queue.md) |

### 公共契约 + 测试方案 + 工程规范

| 文档 | 路径 | 内容 |
|------|------|------|
| **数据库 DDL** | [contracts/schema.sql](contracts/schema.sql) | 11 张核心表权威定义 |
| **插件规范** | [contracts/manifest-schema.json](contracts/manifest-schema.json) | manifest.json 格式规范 |
| **质量验收体系** | [test-plan/quality-gating.md](test-plan/quality-gating.md) | 四级门禁 + 测试矩阵 + 债务管理 + 工具链 |
| **贡献指南** | [CONTRIBUTING.md](CONTRIBUTING.md) | 开发环境、分支策略、提交规范、代码风格、测试分层、阻塞协议 |
| **安全策略** | [SECURITY.md](SECURITY.md) | 安全边界、插件安全三不原则、@asset 路径规则、漏洞报告流程 |
| **模块接入标准** | [standards/module-integration.md](standards/module-integration.md) | 业务模块接入 Workbench 的 A/B/C 三级标准、ModuleDef 注册规范、**ModuleConfigContribution 协议**（v1.2 — 增量 C13 2026-07-07 增补 + C15 2026-07-09 响应式 + 紧凑 UI 条款）|

---

## 施工层（分阶段披露）

> 每个阶段一个独立 change 目录，按 `proposal → spec → contract → design → implement` 流水线递进。
> **完整计划见** [scaffold-roadmap.md](scaffold-roadmap.md) + [驾驶舱](specs/.state-card.md)。

| # | Change | 状态 | 内容 |
|---|--------|------|------|
| 00-01 | [foundation](specs/changes/00-01-foundation/) | ✅ 已完成 | DB/migrations/Cargo.toml/package.json + 全部表 migration（Rust 29 files + FE 18 files，Review 4.580/5 CONDITIONAL PASS，tsc 0 errors + vitest 34/34）|
| 00-02 | [app-shell](specs/changes/00-02-app-shell/) | ✅ 已完成 | Workbench App Shell 框架 + **系统设置中心**（ActivityBar → Sidebar → TabBar → 分屏 → 响应式 → AppConfig 中心 → ModuleConfigContribution 协议），258/258 测试通过，TSC 0 errors，23 组件 + 5 Store + 4 hooks + 3 类型 + 2 utils，复评 4.857/5.0 A 级 APPROVED，DOC SYNC #3 完成；**C14 增量批次**（Tab 拖拽吸附 vscode 化 — DropOverlay + 25%/75% 阈值 + 边缘磁吸 + SplitPreview + DragGhost）；**C15 增量批次**（Workbench 布局 4 个回归 Bug 修复 — TabPane per-leaf TabBar + SplitResizeHandle 拖动无抖动 + 嵌套 split wrapper 强制 flex 容器 + mousedown 容器锁定，spec/contract/closure 已就位，2026-07-09）|
| 00-03 | [diagnostic](specs/changes/00-03-diagnostic/) | ✅ 已完成 | 诊断问题 API（4 端点 + 1 公共 API + SQLite 持久化 + ZIP 导出），18 contract test 100% PASS，31 tests，DOC SYNC #1 + #2 完成；**M1 迁移备注**（2026-07-11，[19-source-health-monitor](archive/done/19-source-health-monitor/) 引发）：4 端点 URL 从 `/api/diagnostic/*` 改为 `/api/diagnostics/*`（复数），旧路径 301 重定向兼容 1 release，命名空间 `api/diagnostic.rs` 保持单数 |
| 01-03 | [asset-management](specs/changes/01-03-asset-management/) | ✅ 已完成 | 资产管理（Storage trait / 扫描 / 元数据 / 缩略图 / 画廊 / Lightbox）— Review 4.36/5.0 B+ 级，207 测试 pass，DOC SYNC #1 + #2 完成；含 25 增量：默认挂载点（is_default 字段 + 启动自动创建 + DELETE 403 保护）+ 资产去重（SHA256 file_hash 分组 + 3 端点 + 跨盘保护）|
| 03-02 | [model-management](specs/changes/03-02-model-management/) | 📐 Plan 完成 | 模型管理（跨盘符索引 / BLAKE3+ SHA256 / 7 维度评分 / 依赖图 / 智能推荐 / 冷热分层 / Civitai 下载），35 task / 7 capability / ~14-19 天 |
| 03-05 | [queue-platform](specs/changes/03-05-queue-platform/) | ✅ Accept 4.04/5.00 CONDITIONAL PASS | 统一队列平台页（消费 task/model/asset/diagnostic 任务流）— Review 4.04/5.00，22/22 [NOW] 任务，178/178 单元测试，0 硬门禁触发，16 章节 DRIFT 100% 对齐，2026-07-13 |
| 03-06 | [bottom-panel](specs/changes/03-06-bottom-panel/) | ✅ 已完成 | BottomPanel 5-Tab（logs / terminal / output / problems / queue），批次 A 78% 复用基线，Review APPROVE 4.27/5.0，20/20 [NOW] 任务，76 测试新增 |
| 00-04 | **system-settings**（待建） | ⏳ 计划中 | 系统设置（KV 配置中心 + SystemSettingsPage + agent LLM 默认项读取）— 依 [ADR-030](adr.md#adr-030) |
| 00-05 | **task-queue**（提级） | ⏳ 计划中 | AIGC 任务队列（状态机 / SSE / 启动恢复）— 提级至基座层 |
| 01-01 | **ai-services**（待建） | ⏳ 计划中 | AI 服务配置（OpenAI 兼容端点 / Key 轮询 / 故障转移）— 编排层上游依赖 |
| 01-02 | **tag-system**（待建） | ⏳ 计划中 | 标签系统（多维树 / scope 隔离 / 自动标签） |
| 01-04 | **mcp-tools**（可选） | ⏳ 视需要 | MCP 工具源（外部能力网关）|
| 02-01 | **deepagents-infra**（待建） | ⏳ 计划中 | DeepAgents 编排层（Python sidecar + AgentManager + checkpointer + Skills 加载器 + AGENTS.md/Rules/Skills 三层知识）— 依 [ADR-029](adr.md#adr-029)+[ADR-030](adr.md#adr-030) |
| 03-01 | **plugin-system**（待建） | ⏳ 计划中 | 插件注册表 + manifest.agent_config 协议 + SubAgent 自动创建 |
| 03-03 | **comfyui**（待建） | ⏳ 计划中 | ComfyUI 集成（WebSocket / 工作流 / 节点编排）|
| 03-04 | **aigc-capabilities**（待建） | ⏳ 计划中 | AIGC 能力注册（应用层统一封装）|
| 13 | **mvp-integration**（待建） | ⏳ 计划中 | MVP 整合（E2E / 打包 / 性能基准）|

---

**文档状态**: v3.0.0-alpha.28 | 框架: fullstack4TraeV10.2 | 已完成: 7（[00-01-foundation](specs/changes/00-01-foundation/) + [00-02-app-shell](specs/changes/00-02-app-shell/) 含增量 C11/C12/C13/C14/C15 + [00-03-diagnostic](specs/changes/00-03-diagnostic/) + [01-03-asset-management](specs/changes/01-03-asset-management/) 含 25 增量 + [03-05-queue-platform](specs/changes/03-05-queue-platform/) + [03-06-bottom-panel](specs/changes/03-06-bottom-panel/) 批次 A） | Plan 完成: 1（[03-02-model-management](specs/changes/03-02-model-management/)）| 计划: 8（[00-04-system-settings](specs/changes/00-04-system-settings/) + [00-05-task-queue](specs/changes/00-05-task-queue/) + [01-01-ai-services](specs/changes/01-01-ai-services/) + [01-02-tag-system](specs/changes/01-02-tag-system/) + [01-04-mcp-tools](specs/changes/01-04-mcp-tools/) + [02-01-deepagents-infra](specs/changes/02-01-deepagents-infra/) + [03-01-plugin-system](specs/changes/03-01-plugin-system/) + [03-03-comfyui](specs/changes/03-03-comfyui/) + [03-04-aigc-capabilities](specs/changes/03-04-aigc-capabilities/) + 13-mvp-integration）| 最近变更: **2026-07-24 架构治理**（[ADR-029](adr.md#adr-029) 四层架构 + [ADR-030](adr.md#adr-030) 模块次序重排 + ARCHITECTURE.md §0.1 + §2 重写 + 状态卡新增 00-04-system-settings / 02-01-deepagents-infra 两条活跃变更）
