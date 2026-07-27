# v3.0 架构决策记录 (ADR)

> **文档类型**: 架构决策记录  
> **版本**: v3.0.0-alpha.5  
> **日期**: 2026-06-13  
> **状态**: 草案  

---

## ADR-001: Tauri v2 作为桌面框架

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 桌面应用开发中，Electron 是最常用的方案，但存在安装包体积大（150MB+）、需内置 Chromium 和 Node.js 运行时、native 模块（如 better-sqlite3）ABI 兼容困难等问题。需要选型一款更轻量、更安全的桌面框架。
- **决策**: 采用 Tauri v2，Rust 编写后端，系统原生 WebView 渲染前端，React 构建 UI
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-002: Axum作为HTTP框架

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: Rust生态中主要Web框架有Actix-web、Axum、Rocket。需要在类型安全、性能和生态之间选择。
- **决策**: 采用 Axum 0.8+，基于 Tokio 异步运行时
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-003: SQLx替代Prisma

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 需要一个 Rust 生态的数据库访问层。Prisma 等 Node.js 生态的 ORM 不可用。Diesel 是成熟的同步 ORM，SeaORM 提供异步支持。需要综合评估编译时安全、异步支持、SQL 灵活性。
- **决策**: 采用 SQLx 0.8+，编译时SQL校验，异步原生，无DSL
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-004: 精简 Schema 设计（11 张核心表）

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 桌面应用的数据库设计需要平衡功能完整性和维护成本。典型的 AIGC 资产管理系统涉及文件元数据、AIGC 参数、标签、AI 服务配置、任务队列等多个领域。
- **决策**: MVP 阶段采用 11 张核心表，按领域聚合相关数据。AI 服务模型通过 `/v1/models` 动态发现，不单独建表。
- **精简映射**:
  | 领域 | 表 |
  |------|-----|
  | 文件资产 | `assets` + `aigc_meta` + `tags` + `asset_tags` + `tag_categories` |
  | AI 服务 | `ai_service_configs` + `ai_service_keys` |
  | 任务队列 | `aigc_tasks` + `pool_configs` |
  | 插件管理 | `plugin_registry` |
  | 存储挂载 | `storage_mounts` |
  | 系统设置 | `system_settings` |

---

## ADR-005: React Router + Vite 作为前端方案

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 前端需要路由和构建工具。Next.js 适合 SSR 场景但 Tauri 桌面应用不需要服务端渲染。Vite 是 Tauri 官方推荐，HMR 速度快。
- **决策**: Vite + React Router v7，纯 SPA 模式
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-006: shadcn/ui替代手写Tailwind组件

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 桌面应用的 UI 组件需要一致性和可访问性。从零手写组件（Modal、Card、Drawer）工作量大，且容易出现交互不一致和 a11y 缺失。
- **决策**: 使用 shadcn/ui（基于Radix UI + Tailwind CSS）
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-007: SSE 数据管道与视图分离

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: SSE 连接管理与 React 视图混杂会导致：多模块重复连接、服务端资源泄漏、轮询 CPU 开销。业界最佳实践是将数据管道（连接管理）与视图（React 组件）分离。
- **决策**: Rust 端使用 `tokio::sync::broadcast` 作为 SSE 事件总线；前端使用 `EventSource` + Zustand store 分离
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-008: 模块文件上限400行

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 大型文件（1000+ 行）是代码质量的敌人。函数职责模糊、Code Review 困难、bug 修复容易引入新问题。需要从架构层面设定硬性约束。
- **决策**: 强制执行文件行数上限400行（clippy lint + ESLint rule），超过则拆分
- **拆分策略**:
  - 超过300行 → 提示警告
  - 超过400行 → CI失败
  - 按功能拆分：一个文件只做一件事
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-009: 前端严格类型（TypeScript strict=true + 禁止any）

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: TypeScript 的 `strict: false` 和 `any` 类型导致编译期零保护，运行时错误频发。类型安全是代码质量的底线。
- **决策**: 新项目`tsconfig.json`强制`strict: true`，ESLint规则禁止`any`（`@typescript-eslint/no-explicit-any: error`）
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-010: Tauri Command vs HTTP API 通信分工

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: Tauri支持两种前端-后端通信方式：Tauri IPC Commands（invoke）和HTTP API（Axum）。需要明确每种方式的适用场景。
- **决策**: 
  - **Tauri IPC Commands**: 系统级操作（打开文件对话框、读写本地文件、系统通知、获取应用路径）
  - **HTTP API (Axum)**: 业务逻辑（资产管理、AI服务、任务队列）
- **通信矩阵**:
  | 操作类型 | 通信方式 | 原因 |
  |----------|----------|------|
  | 扫描目录选择 | Tauri Command (dialog) | 需要原生文件对话框 |
  | 读取/写入资产文件 | Tauri Command (fs) | 直接文件系统访问 |
  | 资产管理CRUD | HTTP API | 业务逻辑，统一REST接口 |
  | AI服务配置 | HTTP API | 业务逻辑 |
  | 任务提交/查询 | HTTP API | 业务逻辑 |
  | SSE进度推送 | HTTP SSE | 标准Web API |
  | 获取应用版本/路径 | Tauri Command | 系统信息 |
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-011: 插件体系作为平台基因（非 Phase 2 追加）

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 项目需要支持剧本创作台、视频编辑、无限画布等多个 AIGC 应用。传统做法是每个应用独立部署，但会导致资产和 AI 配置重复管理。插件模式是业界验证的方案（VS Code、Obsidian、Lobechat），让核心平台稳定、应用灵活扩展。
- **决策**: 插件系统从第一版就内置，作为平台"基因"而非后期追加的功能。Plugin Registry 管理插件生命周期，@aigc-hub/sdk 作为插件唯一通信入口（参考 Lobechat 的 Plugin SDK）。
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-012: 标签系统增加 scope 字段实现多租户隔离

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 标签维度需要区分"平台通用"和"某个插件专用"。如果所有标签都在一个平面 namespace 中，不同插件的标签会互相污染。
- **决策**: `tag_categories` 和 `tags` 表增加 `scope` 字段，取值 `system` / `app:{id}` / `user`。插件只能管理自己 scope 下的标签。
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-013: 插件事件通知使用进程内事件总线（非 Webhook）

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 插件是同一进程中的 React 组件，没有独立的 HTTP 服务器。webhook 机制假设插件有自己的后端，这在 Tauri 桌面应用中不成立。
- **决策**: 使用浏览器 CustomEvent 作为插件事件通知机制。`src/shared/events.ts` 封装事件订阅 API，插件的 React 组件通过 `addEventListener` 订阅。SSE 用于前端全局进度（扫描/任务），CustomEvent 用于插件专属事件。
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-014: 平台 Storage trait 自研，不绑定 stowage

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: stowage crate (0.1.0, 2026-03) 提供了完善的 Storage trait 抽象，但仅有 1 个 unstable release，作为基础依赖有成熟度风险。
- **决策**: 平台自行定义 `Storage` trait（只包含当前需要的方法），`stowage` 等第三方 crate 仅作为可选的 feature gate 后端实现之一。
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-015: tracing 作为可观测性框架

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 桌面应用需要结构化日志、链路追踪和分级过滤。Rust 生态中 `log` crate 是轻量级 facade，`tracing` 是 Tokio 团队维护的现代可观测性框架。
- **决策**: 采用 `tracing` + `tracing-subscriber` + `tracing-appender`。生产环境 JSON 格式 + 文件轮转，开发环境人类可读 + 彩色。通过 `EnvFilter` 动态控制日志级别。
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
## ADR-016: figment 作为配置管理框架

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 桌面应用需要多层配置（默认值 → 打包配置 → 用户配置 → 环境变量），类似 VSCode 的 settings.json 覆盖机制。
- **决策**: 采用 `figment` crate，支持 JSON/TOML/YAML 格式，四层配置自动合并。`system_settings` 表作为运行时用户配置的持久化存储。
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
## ADR-017: moka 作为内存缓存方案

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 资产列表、标签维度树、端点模型列表等高频查询数据需要缓存，减少 SQLite 读压力。需要异步友好的缓存库。
- **决策**: 采用 `moka` crate（异步内存缓存），TTL 30s，最大容量 10,000 条目。用于缓存：资产列表分页、标签维度树、端点模型列表。
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-018: 采用 DeepAgents 作为 Agent 框架

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 需要为 AIGCMediaDesktop 选择 Agent 框架。REASONIX 使用自研 Agent 引擎（Go 实现），但本项目需要 Rust+Tauri 桌面场景下的 Agent 编排能力。
- **决策**: 使用 DeepAgents 的 `create_deep_agent()` + SubAgent 模式作为 Agent 编排框架。事件驱动设计参考 REASONIX Controller 模式。Checkpointer 复用项目已有 SQLite。
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-019: UI 布局参考 REASONIX 7 分区方案

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 需要为 AIGCMediaDesktop 设计主界面布局。传统两栏（sidebar + content）无法同时展示资产、AI 对话、属性面板。REASONIX 的 7 分区方案经过大量验证，分区独立订阅、DOM 缓存策略成熟。
- **决策**: 采用 7 分区布局：AssetPanel（260px）| PreviewPanel（flex）| AgentPanel（320px）| DetailPanel（260px）+ TitleBar + BottomPanel + StatusBar
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-020: 状态管理采用 5 Store 拆分策略

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 7 分区 UI 布局下，所有状态放到单一 Store 会导致不必要的重渲染。需要按 UI 分区和数据类型独立管理状态。
- **决策**: Zustand 按职责拆分为 5 个 Store：layout（几何状态）、assetCache（资产缓存+LRU）、panels（面板折叠/Tab切换）、assetTabs（资产预览Tab管理）、taskStore（通过 @tanstack/react-query 管理 SSE 实时数据）
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-021: 设计 Token 采用 OKLCH 暗色优先 + 工业克制风格

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 创作者长时间盯屏幕，暗色主题减少眼疲劳。REASONIX 的 OKLCH 色彩系统 + 工业克制风格经过验证，暗色优先 + 面板层次靠背景色而非阴影。
- **决策**: 从 REASONIX 迁移 OKLCH 核心变量，暗色默认 + 亮色覆盖。3 套主题（Dark/Light/Aubergine），3 级字号缩放（小/标准/大）。单色 Lucide 图标，21 级 Z-index 体系。
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-022: 采纳 REASONIX 五层测试架构（经 Rust 适配）

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: REASONIX 的 520+ 测试文件证明多层测试能有效隔离失败根因。需要在 AIGCMediaDesktop 建立同等质量的测试体系，但需要适配 Rust + TypeScript 双语言栈。
- **决策**: G0 协议稳定性守卫 + G1 Rust 单元测试 + G2 Rust 集成测试 + G3 前端组件测试(Vitest) + G4 E2E(Playwright) + G5 契约测试 + G6 静态分析 + G7 本地预检查
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-023: 采用 Mock Provider 模式测试 AI 集成

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: AI 服务调用涉及网络，测试中直接调用真实 API 会导致速度慢（10min+）、结果不确定、费用消耗。REASONIX 的 scriptedProvider + fakeTool 模式证明零网络 E2E 完全可行。
- **决策**: Rust 侧实现 ScriptedProvider（预设响应序列的 AiProvider），前端 Mock HTTP layer。所有 AI 集成测试零网络、完全确定性。
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-024: Pre-push CI 模拟脚本

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: CI 反馈周期 3-8 分钟，频繁的格式/编译错误浪费 CI 资源。REASONIX 的 Pre-push Simulation 通过本地预检查把 80% 问题拦截在提交前。
- **决策**: 创建 `scripts/pre-push.ps1`（Windows）脚本，包含 cargo fmt + clippy + cargo test（核心包），在每次 git push 前本地运行。
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-025: 契约测试前置门禁

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 传统开发中测试在实现之后补充，常导致实现与契约不一致。REASONIX 的契约测试前置理念（编码前必须有测试骨架）完全符合项目的 Contract-First 纪律。
- **决策**: 编码前 `contracts/` 下必须有契约测试骨架（Rust: `*_contract_test.rs`，TS: `*.contract.test.ts`），未实现可用 t.Skip 标记。契约测试覆盖 happy-path + error-case。
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-026: 7 维度验收打分体系

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 需要量化的代码审查和交付质量标准。REASONIX 的 7 维度打分体系（总分 ≥ 4.0、安全 ≥ 4.0 一票否决）提供了清晰的验收门禁。
- **决策**: 从 REASONIX AGENTS.md 迁移 7 维度验收体系，适配 Rust+TS 双语言项目：Spec对齐(20%)、契约一致(20%)、测试质量(15%)、代码质量(15%)、文档一致(10%)、安全(10%,一票否决<4.0)、影响面(10%)。总分 ≥ 4.0 才可交付。
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-027: 源健康度监控设计（被动轮询 vs 主动推送）

- **状态**: 已采纳
- **日期**: 2026-07-11
- **背景**: [19-source-health-monitor](archive/done/19-source-health-monitor/) 需要实时反映 10 个日志源（AXUM / SCANNER / DB / ASSET / PLUGIN / AIGC / HTTP / DIAGNOSTIC / SSE / WORKBENCH）的健康度，并在启动 1.5s 内识别未启动的源。需决定事件推送模式。
- **决策**: 采用**被动轮询 + 现有 `logs:log` 事件聚合**，**不新增** SSE 事件类型 / health 推送
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
    - 启动 1s 内主动调 `GET /api/diagnostics/connectivity`
    - 运行时通过订阅现有 `logs:log` CustomEvent 维护 `lastSeenBySource: Map<LogSource, number>`
    - 每 5s `setInterval` 扫描判定 idle 状态
    - 优势：零新事件、零后端推送、向后兼容、零新依赖
    - 劣势：依赖现有日志流（若日志流挂掉则 idle 检测失效 — 符合"看不见=异常"语义）
  - B) 主动推送 health 事件（`health:source-changed`） → 拒绝
    - 后端检测 source 状态变化时主动推 `health:source-changed` 事件
    - 优势：实时性高、不依赖日志流
    - 劣势：需新增事件类型 + 后端推送逻辑 + 复杂度高、需维护状态机
  - C) 独立 health 心跳（`health:heartbeat` 5s 周期） → 拒绝
    - 后端每 5s 发 `health:heartbeat` 事件，含 10 source 状态
    - 优势：状态集中、实时
    - 劣势：固定周期事件流量 ~50 字节 × 10 source = 500B / 5s、新增 API、需双向同步
- **决策理由**:
  - **反向异常语义"看不见=异常"**：用户正常时所有 source 应有消息，源无消息=异常。方案 A 的"日志流挂掉则 idle 检测失效"恰好是**符合用户预期的行为**（日志流挂=异常=应有反馈）
  - **性能**：方案 A 5s 扫描 10 source × 简单比较 < 5ms，方案 C 5s 推送 10 source 状态 ~100 字节（差距不显著但有 4 倍频次差）
  - **兼容性**：方案 A 不改事件格式、不动后端 SSE，方案 B/C 需新事件 + 双向同步
  - **复杂度**：方案 A 复用现有 `useLogStream` + 1 个新 hook，方案 B/C 需新事件总线 + 服务端推送逻辑
  - **配置化阈值走 ModuleConfigContribution 协议**：不另起炉灶，直接在 `module-registry.tsx` 末尾追加 `DIAGNOSTIC_HEALTH_CONTRIBUTION`，3 个滑块（thresholdMs / checkIntervalMs / diagCooldownMs）自动出现在 SystemSettingsPage
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

## ADR-028: fullstack4traev8 → V8 升级治理（一次切换策略，V7 DEPRECATED）

- **状态**: 已采纳
- **日期**: 2026-07-12
- **背景**: 项目已在 fullstack4TraeV8 上运行（最近 20 change 全部按 V8 规范推进），但项目级文档（config.yaml / adr / ARCHITECTURE / scaffold-roadmap / module-integration）仍声明 V7，造成主驾驶舱与技能版本不一致的文档漂移。需统一规范版本。
- **决策**: **一次切换策略** —— fullstack4TraeV8 为唯一规范，fullstack4traev8 标记 DEPRECATED
  - 保留 V7 技能调用入口（`fullstack4traev8` skill name 仍可加载），但默认 V8
  - 项目级 5 文档（config.yaml L2 / adr ADR-028 / ARCHITECTURE §0 阶段表 + §1.1 模块对照 / scaffold-roadmap V8 技能版本同步 / module-integration §8 V8 治理条款）全部对齐 V8
  - DEPRECATED 兼容期：6 个月（2026-07-12 ~ 2027-01-12）
  - 6 阶段业务（阶段 0a/b/c + 1/1a/1b/1c + 2/3/4/5）保持不变，V8 治理的是流水线阶段表（11 phase），不涉及业务阶段
- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论
- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告
---

- **后果**: → 详见 [changes/.history.md](specs/changes.md) 与实施报告
---

## ADR-029: 四层架构（基座/平台/编排/应用）

- **状态**: 已采纳
- **日期**: 2026-07-24
- **背景**: 项目演进至引入 LLM Agent 编排层（DeepAgents-Infra）后，原两段式依赖图（平台核心 + 插件）无法清晰表达"Agent 编排"在架构中的独立位置。任务队列、Agent 框架都不是传统"业务模块"，而是横向支撑多业务的核心服务。试图将它们强行塞进原有分类会产生语义冲突。
- **决策**: 本项目按职责严格划分四层，每层单向依赖向下、禁止反向依赖：

| 层 | 职责 | 当前内容 |
|------|------|-----------|
| **基座层 (Foundation)** | 跨层基础设施 | AppShell / Diagnostic / **System-Settings（待建）** / **Task-Queue（待提升）** / @shared/ 门面 |
| **平台能力层 (Platform)** | 业务功能服务 | AI 服务 / 标签系统 / 资产管理 / 模型管理 / ComfyUI 集成 / AIGC 能力 |
| **编排层 (Orchestration)** | 不实现业务，只把已有能力包装给 AI | **DeepAgents-Infra（待建）** + AGENTS.md / Rules / Skills 知识沉淀 |
| **应用层 (Application)** | 用户可见端到端业务 | 插件注册表 + 业务模块调用 |

  关键约束：
  - **禁止反向依赖**：应用层不定义平台工具，编排层不实现业务功能，平台层不绕过基座层。
  - **所有跨界访问走 @shared/ 门面**
  - **编排层只能调用平台能力层暴露的 REST/SSE 端点**，不能直接 import 内部模块
  - **Agent 沙箱**：禁止直接访问 SQLite / 真实文件系统 / API Key
- **替代方案**:
  - A) 保持两段式平台 + 插件 → 拒绝：Agent 框架无处归类，表述混乱
  - B) 把 DeepAgents 作为插件 → 拒绝：违背插件隔离原则（业务插件 → 依赖 agent 插件 → 横向依赖）
- **决策理由**:
  - 编排层与平台能力层的核心区别是**消费者不同**：平台能力层被应用层和插件消费，编排层被 LLM 消费
  - 三层知识沉淀（AGENTS.md / Rules / Skills）的体量与平台模块不同，更像"配置"而非"代码"
  - 单独成层能让"Agent 沙箱"约束在物理位置上独立于业务模块
- **后果**:
  - ARCHITECTURE.md §0.1 增加四层架构图、§2 重命名为"编排层"
  - scaffold-roadmap 阶段需要重排：任务队列从"阶段 3"前移到"基座层阶段 1e"
  - 需要新增两个 change：`00-04-system-settings` 和 `02-01-deepagents-infra`
- **索引**: → [ARCHITECTURE.md §0.1](ARCHITECTURE.md#01-四层架构)
---

## ADR-030: 模块实施次序重排序（2026-07-24 治理）

- **状态**: 已采纳
- **日期**: 2026-07-24
- **背景**: scaffold-roadmap 原计划将任务队列（task-queue）放在"阶段 3 业务模块"、AI 服务放在"阶段 2"、agent 框架未规划。但实际任务队列已经被设计为 SSE 基础设施基座，AI 服务是 agent 的工具源，agent 是编排层独立的能力。三者位置与依赖关系与原计划严重错位。
- **决策**: 调整后的实施次序按依赖流自下而上：

```
基座层 (Phase 0+1)：
  Phase 1a: 00-01-foundation        ✅      DB/migrations/Cargo.toml/package.json
  Phase 1b: 00-02-app-shell        ✅      AppShell + Workbench + 模块注册表
  Phase 1c: 00-03-diagnostic       ✅      诊断/日志/反馈
  Phase 1d: 00-04-system-settings  ❌ 新建  KV 配置中心（含 LLM 默认 model）+ SystemSettingsPage
  Phase 1e: 00-05-task-queue       🟡 提级  任务队列引擎（基座层，非业务）+ SSE 管道
平台能力层 (Phase 2)：
  Phase 2a: 01-01-ai-services      🟡      AI 网关（Provider/Key/轮询/故障转移）+ 模型发现
  Phase 2b: 01-02-tag-system       🟡      标签维度 + scope 隔离 + 多维筛选
  Phase 2c: 01-03-asset-management ✅      资产管理（已完成，重新编号为 01-03）
  Phase 2d: 01-04-mcp-tools        ❌ 可选 MCP 工具源（视需要）
编排层 (Phase 3)：
  Phase 3a: 02-01-deepagents-infra ❌ 新建  Python sidecar + AgentManager + checkpointer
                                        + skills 加载器 + AGENTS.md / Rules / Skills 三层知识沉淀
应用层 (Phase 4)：
  Phase 4a: 03-01-plugin-system    ❌ 新建  插件注册表 + manifest.agent_config 协议
  Phase 4b: 03-03-comfyui          ❌      ComfyUI 集成
  Phase 4c: 03-04-aigc-capabilities ❌     AIGC 能力
  Phase 4d: 13-mvp-integration     ❌      MVP 整合（E2E / 打包 / 性能基准）

跨层辅助：
  Phase 2e: 03-02-model-management 📐 Plan  模型管理（被 ComfyUI/AIGC/插件消费）
  Phase 4x: 03-05-queue-platform   ✅      统一队列平台页（消费 task/model/asset/diagnostic 任务流）
  Phase 4y: 03-06-bottom-panel     ✅      固定 5-Tab 底部面板（logs / terminal / output / problems / queue）
```

  关键变化：
  1. **任务队列提级**：从"业务模块"提升到"基座层"。原因：SSE 管道是 agent streaming 的物理依赖。
  2. **AI 服务 → Agent 工具源**：从"业务模块"重新定位为"编排层的上游"。原因：Agent 必须有 LLM 才能跑，ai-services 必须先就绪。
  3. **新增 00-04-system-settings**：补原计划的 KV 配置中心空缺，agent 读 LLM 默认配置走 system_settings（不重复建 Key 池）。
  4. **新增 02-01-deepagents-infra**：单独编排层 change，不与 plugin-system 合并。manifest 的 agent_config 协议在 04-plugin-system 阶段定义，但执行能力由 02-01-deepagents-infra 提供。
  5. **agent_config 与 plugin 的关系**：plugin-system 加载 manifest → 解析 agent_config → 调用 deepagents-infra 创建 SubAgent（单向：plugin → deepagents）。
- **替代方案**:
  - A) 维持原 6 阶段次序 → 拒绝：因果关系颠倒
  - B) DeepAgents 合并到 plugin-system → 拒绝：丢失"编排层独立"语义
  - C) DeepAgents 作为元插件 → 拒绝：违反插件隔离原则（产生横向依赖）
- **决策理由**:
  - 满足依赖闭包：每个阶段的输入只依赖前面已就绪的阶段
  - 与 ADR-029（四层架构）严格对齐：层 → 阶段一一对应
  - 让 ADR-018（DeepAgents 决策）有可执行的落地路径
- **后果**:
  - docs/scaffold-roadmap.md 重写阶段表
  - docs/specs/.state-card.md 活跃变更列表新增 00-04-system-settings / 02-01-deepagents-infra
  - docs/INDEX.md / docs/README.md 模块表格补新模块
- **索引**: → [scaffold-roadmap.md](scaffold-roadmap.md)
---

## 变更记录

> 变更记录迁移至 → [changes/.history.md](specs/changes.md) 与 22 V10.2 报告。
