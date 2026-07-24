# AIGC Media Hub v3 — 文档索引

> 遵循 **fullstack4traev8 V7** 规范：DOC FIRST + Cockpit 驾驶舱 + 披露式分阶段开发。
> 
> 🛩️ **[项目驾驶舱](specs/.state-card.md)** — 查看当前进度和所有计划阶段  
> 📑 **文档地图** — 按模块拆分的代码地图：[后端](CODEMAPS/backend.md) · [前端](CODEMAPS/frontend.md)；机器索引走 `doc-map-manager` 技能（SQLite `docs/.docmap/docmap.db` + ChromaDB / Zvec 向量索引）
>
> ⚙️ **[系统设置中心](standards/module-integration.md)** — 业务模块通过 ModuleConfigContribution 协议贡献配置（10-app-shell §11/§12）

---

## 持久文档层（永远是真相）

| 文档 | 路径 | 内容 |
|------|------|------|
| **架构总览** | [ARCHITECTURE.md](ARCHITECTURE.md) | 平台核心+插件体系架构全景、设计模式映射、模块概览、依赖关系图、通信矩阵 |
| **产品需求文档** | [prd.md](prd.md) | 产品定位、功能模块、非功能需求、技术选型、用户旅程 |
| **架构决策记录** | [adr.md](adr.md) | 17 个 ADR：Tauri/Axum/SQLx/插件体系/标签 scope/事件通知/Storage trait/tracing/figment/moka |
| **实施路线图** | [scaffold-roadmap.md](scaffold-roadmap.md) | 完整 6 阶段任务拆解、Cargo.toml 依赖清单、关键技术链路说明（**全部计划永不丢失**） |

### 模块设计（10 个模块）

| 编号 | 模块 | 文档 |
|------|------|------|
| 0 | 插件系统 | [modules/00-plugin-system.md](modules/00-plugin-system.md) |
| 1 | 资产管理 | [modules/01-asset-management.md](modules/01-asset-management.md) |
| 2 | AI 服务配置 | [modules/02-ai-services.md](modules/02-ai-services.md) |
| 3 | 任务队列 | [modules/03-task-queue.md](modules/03-task-queue.md) |
| 4 | 标签系统 | [modules/04-tag-system.md](modules/04-tag-system.md) |
| 5 | 共享模块 | [modules/05-shared-module.md](modules/05-shared-module.md) |
| 6 | AIGC 能力集成 | [modules/06-aigc-capabilities.md](modules/06-aigc-capabilities.md) |
| 7 | ComfyUI 集成 | [modules/07-comfyui-integration.md](modules/07-comfyui-integration.md) |
| 9 | 模型管理 | [modules/09-model-management.md](modules/09-model-management.md) |
| 10 | Workbench App Shell | [modules/10-app-shell.md](modules/10-app-shell.md) |

### 公共契约 + 测试方案 + 工程规范

| 文档 | 路径 | 内容 |
|------|------|------|
| **数据库 DDL** | [contracts/schema.sql](contracts/schema.sql) | 11 张核心表权威定义 |
| **插件规范** | [contracts/manifest-schema.json](contracts/manifest-schema.json) | manifest.json 格式规范 |
| **质量验收体系** | [test-plan/quality-gating.md](test-plan/quality-gating.md) | 四级门禁 + 测试矩阵 + 债务管理 + 工具链 |
| **贡献指南** | [CONTRIBUTING.md](CONTRIBUTING.md) | 开发环境、分支策略、提交规范、代码风格、测试分层、阻塞协议 |
| **安全策略** | [SECURITY.md](SECURITY.md) | 安全边界、插件安全三不原则、@asset 路径规则、漏洞报告流程 |
| **模块接入标准** | [standards/module-integration.md](standards/module-integration.md) | 业务模块接入 Workbench 的 A/B/C 三级标准、ModuleDef 注册规范、**ModuleConfigContribution 协议**（v1.2 — 增量 C13 2026-07-07 增补 + C15 2026-07-09 响应式 + 紧凑 UI 条款）|
| **10-app-shell 验收卡（增量批次）** | [archive/done/10-app-shell/acceptance-scorecard-T28T29T30-2026-07-07.md](archive/done/10-app-shell/acceptance-scorecard-T28T29T30-2026-07-07.md) | 10-app-shell 增量 C11/C12/C13 复评（4.857/5.0 A 级，2026-07-07）|

---

## 施工层（分阶段披露）

> 每个阶段一个独立 change 目录，按 `proposal → spec → contract → design → implement` 流水线递进。  
> **完整计划见** [scaffold-roadmap.md](scaffold-roadmap.md) + [驾驶舱](specs/.state-card.md)。

| # | Change | 状态 | 内容 |
|---|--------|------|------|
| 00 | [base-prepare](specs/changes/00-base-prepare/) | ✅ 已完成 | 项目最小初始化：Tauri v2 壳 + React 前端骨架 + shadcn/ui + AppShell 布局 |
| 01 | [scaffold-foundation](specs/changes/01-scaffold-foundation/) | ✅ 已完成 | 后端+前端骨架 + 插件体系 + 全部表 migration（Rust 29 files + FE 18 files，Review 4.580/5 CONDITIONAL PASS，tsc 0 errors + vitest 34/34） |
| 07 | [diagnostic-feedback](specs/changes/07-diagnostic-feedback/) | ✅ 已完成 | 诊断反馈系统：全局错误捕获 + 环形缓冲 + 诊断包 + ErrorBoundary + 诊断测试页面 + 404 页面 + bug-triage agent（Review 8.875/10 APPROVED，E2E 验收通过，tsc 0 errors + vitest 62/62 + cargo test 21/21） |
| 02 | [asset-management](archive/done/02-asset-management/) | ✅ 已完成（Phase 9 Archive 2026-07-11） | 资产管理（Storage trait / 扫描 / 元数据 / 缩略图 / 画廊 / Lightbox）— Review 4.36/5.0 B+ 级，207 测试 pass，DOC SYNC #1 + #2 + Phase 9 Archive 完成 |
| 03 | [default-asset-mount](archive/done/03-default-asset-mount/) | ✅ 已完成（Phase 9 Archive 2026-07-11） | 默认挂载点（is_default 字段 + 启动自动创建 + DELETE 403 保护）— 与 02 同步实现 + 归档，47 测试 pass，DOC SYNC #1 + #2 + Phase 9 Archive 完成 |
| 10 | [app-shell](archive/done/10-app-shell/) | ✅ 已完成（增量归档） | Workbench App Shell 框架 + **系统设置中心**（ActivityBar → Sidebar → TabBar → 分屏 → 响应式 → AppConfig 中心 → ModuleConfigContribution 协议），258/258 测试通过，TSC 0 errors，23 组件 + 5 Store + 4 hooks + 3 类型 + 2 utils，复评 4.857/5.0 A 级 APPROVED，DOC SYNC #3 完成；**C14 增量批次**（Tab 拖拽吸附 vscode 化 — DropOverlay + 25%/75% 阈值 + 边缘磁吸 + SplitPreview + DragGhost）；**C15 增量批次**（Workbench 布局 4 个回归 Bug 修复 — TabPane per-leaf TabBar + SplitResizeHandle 拖动无抖动 + 嵌套 split wrapper 强制 flex 容器 + mousedown 容器锁定，spec/contract/closure 已就位，2026-07-09）|
| 12 | [bottom-panel-logs](archive/done/12-bottom-panel-logs/) | ✅ 已完成（Phase 9 Archive） | 日志 Tab 完整实现（tracing Layer + ring buffer 10K + SSE 推送 + react-virtuoso 10K ≥ 55 FPS + 4 端点契约 + 22 Rust contract test + 8 React 测试文件 + LogsView 崩溃修复 Round 1+2+3），31 文件 8 后端 + 12 前端，复评 **4.45/5.0 A 级** APPROVED（acceptance-scorecard-ea9d303.md，含 Round 1+2+3 验证），DOC SYNC #1 + #2 完成，19 文件归档至 `docs/archive/done/12-bottom-panel-logs/`，2026-07-10 |
| 18 | [diagnostic-issues-api](archive/done/18-diagnostic-issues-api/) | ✅ 已完成（Review 4.43/5.0 B级 APPROVED, Phase 9 Archive 2026-07-11） | 诊断问题 API（4 端点 + 1 公共 API + SQLite 持久化 + ZIP 导出），18 contract test 100% PASS，31 tests，DOC SYNC #1 + #2 完成；**M1 迁移备注**（2026-07-11，19-source-health-monitor 引发）：4 端点 URL 从 `/api/diagnostic/*` 改为 `/api/diagnostics/*`（复数），旧路径 301 重定向兼容 1 release，命名空间 `api/diagnostic.rs` 保持单数 |
| 19 | [source-health-monitor](archive/done/19-source-health-monitor/) | ✅ 已完成（Phase 9 Archive 2026-07-11，Review 4.43/5.0 APPROVE） | 源健康度监控（10 个日志源通道实时监控 + 联通测试 + 阈值配置 + ModuleConfigContribution 协议集成到 SystemSettingsPage），24 个 source 端点，2 增量批次（M1 URL 迁移 + M2 文档回流），**ADR-027 决策**：被动轮询 + 现有 `logs:log` 事件聚合（不新增 SSE 事件）|
| 09 | [model-management](specs/changes/09-model-management/) | 📐 Plan 完成 | 模型管理（跨盘符索引 / BLAKE3+ SHA256 / 7 维度评分 / 依赖图 / 智能推荐 / 冷热分层 / Civitai 下载），35 task / 7 capability / ~14-19 天 |
| 03 | **system-settings**（待建） | ⏳ 计划中 | 系统设置（KV 配置中心 + SystemSettingsPage + agent LLM 默认项读取）— 依 ADR-030 |
| 08 | **deepagents-infra**（待建） | ⏳ 计划中 | DeepAgents 编排层（Python sidecar + AgentManager + checkpointer + Skills 加载器 + AGENTS.md/Rules/Skills 三层知识）— 依 ADR-029+030 |
| 04 | ai-services | ⏳ 计划中 | AI 服务配置（OpenAI 兼容端点 / Key 轮询 / 故障转移）— 编排层上游依赖 |
| 05 | task-queue | ⏳ 计划中 | AIGC 任务队列（状态机 / SSE / 启动恢复）— 提级至基座层 |
| 06 | tag-system | ⏳ 计划中 | 标签系统（多维树 / scope 隔离 / 自动标签） |
| 13 | mvp-integration | ⏳ 计划中 | MVP 整合（E2E / 打包 / 性能基准） |

---

**文档状态**: v3.0.0-alpha.28 | 框架: fullstack4TraeV9.2 | 已完成: 8 (00-base-prepare + 01-scaffold-foundation + 07-diagnostic-feedback + 02-asset-management + 03-default-asset-mount + 10-app-shell 含增量 C11/C12/C13/C14/C15 + 12-bottom-panel-logs 含崩溃修复 Round 1+2+3 + 18-diagnostic-issues-api 含 19 M1 URL 迁移) | Plan 完成: 2 (09-model-management + 19-source-health-monitor) | 计划: 7 (新 03-system-settings + 新 08-deepagents-infra + 04-ai-services + 05-task-queue + 06-tag-system + 04-plugin-system + 13-mvp-integration) | 最近变更: **2026-07-24 架构治理**（[ADR-029](adr.md#adr-029) 四层架构 + [ADR-030](adr.md#adr-030) 模块次序重排 + ARCHITECTURE.md §0.1 + §2 重写 + 状态卡新增 03-system-settings / 08-deepagents-infra 两条活跃变更）

