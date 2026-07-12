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
- **替代方案**:
  - A) Electron → 拒绝，体积大、资源消耗高
  - B) 纯 Web 应用(PWA) → 拒绝，需要本地文件系统访问能力
  - C) Tauri v2 → 采纳，原生性能 + 编译时类型安全 IPC + 体积小
- **后果**:
  - ✅ 安装包 <20MB
  - ✅ 单一构建命令 `cargo tauri build`
  - ✅ 无需 Node.js 运行时
  - ⚠️ Windows 需 WebView2 运行时（可自动安装）

---

## ADR-002: Axum作为HTTP框架

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: Rust生态中主要Web框架有Actix-web、Axum、Rocket。需要在类型安全、性能和生态之间选择。
- **决策**: 采用 Axum 0.8+，基于 Tokio 异步运行时
- **替代方案**:
  - A) Actix-web → 拒绝，actor模型学习曲线陡，middleware生态不如Tower
  - B) Rocket → 拒绝，异步支持和社区活跃度不如Axum
  - C) Axum → 采纳，Tower中间件生态成熟，类型安全提取器，与Tokio深度集成
- **后果**:
  - ✅ Tower中间件：trace/timeout/cors/rate-limit开箱即用
  - ✅ 编译时路由校验 + 类型安全请求提取
  - ✅ 与Tauri共用Tokio运行时，零额外开销
  - ✅ SSE原生支持（`axum::response::Sse`）
  - ⚠️ 需手动实现OpenAPI/Swagger文档（或用utoipa）

---

## ADR-003: SQLx替代Prisma

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 需要一个 Rust 生态的数据库访问层。Prisma 等 Node.js 生态的 ORM 不可用。Diesel 是成熟的同步 ORM，SeaORM 提供异步支持。需要综合评估编译时安全、异步支持、SQL 灵活性。
- **决策**: 采用 SQLx 0.8+，编译时SQL校验，异步原生，无DSL
- **替代方案**:
  - A) Diesel → 拒绝，同步API为主，异步支持弱，DSL复杂
  - B) SeaORM → 拒绝，类似ActiveRecord但编译时无SQL校验
  - C) SQLx → 采纳，编译时检查SQL语法，原生异步，零成本抽象
- **后果**:
  - ✅ 编译时SQL校验（`sqlx::query!`宏），消除运行时SQL语法错误
  - ✅ 支持SQLite + PostgreSQL双后端
  - ✅ 嵌入式migrations（`sqlx::migrate!`）
  - ✅ 无ORM overhead，直接写SQL
  - ⚠️ 需手写SQL，无Prisma风格的auto-completion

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
- **替代方案**:
  - A) Next.js with static export → 拒绝，API Routes/SSR全部浪费
  - B) Remix → 拒绝，同样依赖Node.js服务端
  - C) Vite + React Router → 采纳，纯前端SPA，Vite是Tauri官方推荐
- **后果**:
  - ✅ Vite HMR速度极快
  - ✅ 与Tauri官方集成最佳
  - ✅ TypeScript strict模式全开
  - ⚠️ 失去Next.js的文件系统路由和ISR/SSG（桌面应用不需要）
  - ⚠️ 需手动管理路由配置

---

## ADR-006: shadcn/ui替代手写Tailwind组件

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 桌面应用的 UI 组件需要一致性和可访问性。从零手写组件（Modal、Card、Drawer）工作量大，且容易出现交互不一致和 a11y 缺失。
- **决策**: 使用 shadcn/ui（基于Radix UI + Tailwind CSS）
- **替代方案**:
  - A) 继续手写组件 → 拒绝，重复造轮子
  - B) Ant Design / MUI → 拒绝，体积大，与Tailwind不兼容
  - C) shadcn/ui → 采纳，可定制、可访问、与Tailwind无缝集成
- **后果**:
  - ✅ 内置a11y支持
  - ✅ 组件源码在项目中，可完全自定义
  - ✅ 与Tailwind v4兼容
  - ✅ 按需引入，不增加bundle体积
  - ⚠️ 需手动添加需要的组件

---

## ADR-007: SSE 数据管道与视图分离

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: SSE 连接管理与 React 视图混杂会导致：多模块重复连接、服务端资源泄漏、轮询 CPU 开销。业界最佳实践是将数据管道（连接管理）与视图（React 组件）分离。
- **决策**: Rust 端使用 `tokio::sync::broadcast` 作为 SSE 事件总线；前端使用 `EventSource` + Zustand store 分离
- **后果**:
  - ✅ broadcast channel 自动管理订阅者生命周期
  - ✅ 连接共享，避免重复连接
  - ✅ 前端状态管理层（Zustand）与 SSE 数据层解耦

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
- **后果**:
  - ✅ 强制模块化，每个文件职责单一
  - ✅ 降低Code Review难度
  - ⚠️ 文件数会增加，需合理组织目录结构

---

## ADR-009: 前端严格类型（TypeScript strict=true + 禁止any）

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: TypeScript 的 `strict: false` 和 `any` 类型导致编译期零保护，运行时错误频发。类型安全是代码质量的底线。
- **决策**: 新项目`tsconfig.json`强制`strict: true`，ESLint规则禁止`any`（`@typescript-eslint/no-explicit-any: error`）
- **后果**:
  - ✅ 编译期捕获类型错误
  - ✅ 消除类型相关的技术债务
  - ⚠️ 初期需正确书写类型声明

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
- **后果**:
  - ✅ 职责清晰：系统操作走IPC，业务逻辑走HTTP
  - ✅ HTTP API可独立测试（curl/Postman）
  - ✅ 未来扩展Web版时HTTP API直接复用
  - ⚠️ 需管理两套通信通道

---

## ADR-011: 插件体系作为平台基因（非 Phase 2 追加）

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 项目需要支持剧本创作台、视频编辑、无限画布等多个 AIGC 应用。传统做法是每个应用独立部署，但会导致资产和 AI 配置重复管理。插件模式是业界验证的方案（VS Code、Obsidian、Lobechat），让核心平台稳定、应用灵活扩展。
- **决策**: 插件系统从第一版就内置，作为平台"基因"而非后期追加的功能。Plugin Registry 管理插件生命周期，@aigc-hub/sdk 作为插件唯一通信入口（参考 Lobechat 的 Plugin SDK）。
- **替代方案**:
  - A) Phase 2 再追加插件系统 → 拒绝，核心 API 设计会缺少插件扩展点，后期改造代价大
  - B) 不做插件，每个 AIGC 应用独立部署 → 拒绝，资产和 AI 配置重复管理
  - C) Phase 0 内置 Plugin Registry + SDK → 采纳，从一开始就设计扩展点
- **后果**:
  - ✅ 所有 AIGC 应用通过统一的 SDK 接入，对核心零侵入
  - ✅ 标签维度、任务类型、UI贡献点都通过 manifest 声明
  - ✅ 插件隔离：不持有 API Key、不操作数据库、不访问其他插件数据
  - ⚠️ SDK 稳定性和 API 版本管理需要额外关注

---

## ADR-012: 标签系统增加 scope 字段实现多租户隔离

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 标签维度需要区分"平台通用"和"某个插件专用"。如果所有标签都在一个平面 namespace 中，不同插件的标签会互相污染。
- **决策**: `tag_categories` 和 `tags` 表增加 `scope` 字段，取值 `system` / `app:{id}` / `user`。插件只能管理自己 scope 下的标签。
- **替代方案**:
  - A) 每个插件独立建表 → 拒绝，查询跨插件标签时 JOIN 复杂
  - B) 用前缀区分（如 `app.drama-bench.xxx`）→ 拒绝，查询效率差，无数据库层面约束
  - C) scope 字段 → 采纳，数据库层面即可过滤，应用层透明
- **后果**:
  - ✅ 插件标签隔离有数据库约束
  - ✅ 平台通用标签对所有插件可见
  - ✅ 查询时通过 WHERE scope IN ('system', 'app:{current_app_id}') 实现多租户视图
  - ⚠️ 需要 Plugin Registry 管理 app_id 的分配

---

## ADR-013: 插件事件通知使用进程内事件总线（非 Webhook）

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 插件是同一进程中的 React 组件，没有独立的 HTTP 服务器。webhook 机制假设插件有自己的后端，这在 Tauri 桌面应用中不成立。
- **决策**: 使用浏览器 CustomEvent 作为插件事件通知机制。`src/shared/events.ts` 封装事件订阅 API，插件的 React 组件通过 `addEventListener` 订阅。SSE 用于前端全局进度（扫描/任务），CustomEvent 用于插件专属事件。
- **替代方案**:
  - A) Webhook → 拒绝，插件没有服务器
  - B) 只提供 SSE → 部分可用但不够精准：SSE 是全局广播，插件需要过滤
  - C) CustomEvent + SSE 双通道 → 采纳，SSE 做全局广播，CustomEvent 做插件专属通知
- **后果**:
  - ✅ 零网络依赖，进程内通信
  - ✅ 插件代码自然（标准 Web API addEventListener）
  - ✅ SSE 通道保持不变，平台前端UI继续使用
  - ⚠️ CustomEvent 不支持跨进程（但桌面应用本来就只有单进程）

---

## ADR-014: 平台 Storage trait 自研，不绑定 stowage

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: stowage crate (0.1.0, 2026-03) 提供了完善的 Storage trait 抽象，但仅有 1 个 unstable release，作为基础依赖有成熟度风险。
- **决策**: 平台自行定义 `Storage` trait（只包含当前需要的方法），`stowage` 等第三方 crate 仅作为可选的 feature gate 后端实现之一。
- **替代方案**:
  - A) 直接依赖 stowage → 拒绝，unstable release 风险高
  - B) 自研所有后端实现 → 拒绝，SFTP/S3 自研工作量大
  - C) 自研 trait + feature gate 后端 → 采纳，核心干净，后端可换
- **后果**:
  - ✅ trait签名独立，换后端不影响上层
  - ✅ 本地存储用 std::fs 零依赖
  - ✅ stowage 作为可选 feature 体验新后端类型
  - ⚠️ trait 设计需要足够通用

---

## ADR-015: tracing 作为可观测性框架

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 桌面应用需要结构化日志、链路追踪和分级过滤。Rust 生态中 `log` crate 是轻量级 facade，`tracing` 是 Tokio 团队维护的现代可观测性框架。
- **决策**: 采用 `tracing` + `tracing-subscriber` + `tracing-appender`。生产环境 JSON 格式 + 文件轮转，开发环境人类可读 + 彩色。通过 `EnvFilter` 动态控制日志级别。
- **后果**:
  - ✅ 结构化日志（字段查询替代正则 grep）
  - ✅ `#[instrument]` 宏自动生成函数级 span
  - ✅ 与 Axum/Tower/Tokio 深度集成
  - ✅ 日志文件按天轮转，保留 30 天
  - ⚠️ 需要正确配置 `tracing-log` bridge 兼容使用 `log` crate 的第三方库

## ADR-016: figment 作为配置管理框架

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 桌面应用需要多层配置（默认值 → 打包配置 → 用户配置 → 环境变量），类似 VSCode 的 settings.json 覆盖机制。
- **决策**: 采用 `figment` crate，支持 JSON/TOML/YAML 格式，四层配置自动合并。`system_settings` 表作为运行时用户配置的持久化存储。
- **后果**:
  - ✅ 声明式配置合并，不需要手写覆盖逻辑
  - ✅ 用户 UI 修改配置即时写入 `settings.json` + 数据库
  - ✅ 通过 broadcast channel 广播 `ConfigChanged` 事件实现热加载
  - ⚠️ 敏感字段（如 API Key）不经过 figment 配置层

## ADR-017: moka 作为内存缓存方案

- **状态**: 已采纳
- **日期**: 2026-06-13
- **背景**: 资产列表、标签维度树、端点模型列表等高频查询数据需要缓存，减少 SQLite 读压力。需要异步友好的缓存库。
- **决策**: 采用 `moka` crate（异步内存缓存），TTL 30s，最大容量 10,000 条目。用于缓存：资产列表分页、标签维度树、端点模型列表。
- **后果**:
  - ✅ 减少 SQLite 重复查询
  - ✅ 异步原生（基于 Tokio）
  - ✅ 内置 TTL 和容量控制，防止内存溢出
  - ⚠️ 写操作后需主动失效对应缓存 key

---

## ADR-018: 采用 DeepAgents 作为 Agent 框架

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 需要为 AIGCMediaDesktop 选择 Agent 框架。REASONIX 使用自研 Agent 引擎（Go 实现），但本项目需要 Rust+Tauri 桌面场景下的 Agent 编排能力。
- **决策**: 使用 DeepAgents 的 `create_deep_agent()` + SubAgent 模式作为 Agent 编排框架。事件驱动设计参考 REASONIX Controller 模式。Checkpointer 复用项目已有 SQLite。
- **替代方案**:
  - A) 自研 Agent 循环（如 REASONIX）→ 拒绝，Go 实现无法直接复用，Rust 重写代价大
  - B) LangGraph 手工搭建 → 拒绝，需要大量胶水代码
  - C) DeepAgents → 采纳，SubAgent 上下文隔离天然适合插件场景，Skills 渐进加载对标已有技能包，Checkpoint 持久化开箱即用
- **后果**:
  - ✅ SubAgent 上下文隔离机制天然匹配插件场景
  - ✅ Skills 渐进式加载对标 comfyui-api-skills / coding-xinfa 等技能包
  - ✅ Checkpointer 复用项目 SQLite（SqliteSaver）
  - ✅ FilesystemBackend 权限控制对应插件隔离需求
  - ⚠️ DeepAgents Python sidecar 与 Tauri 进程通信需额外设计（HTTP localhost + SSE）

---

## ADR-019: UI 布局参考 REASONIX 7 分区方案

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 需要为 AIGCMediaDesktop 设计主界面布局。传统两栏（sidebar + content）无法同时展示资产、AI 对话、属性面板。REASONIX 的 7 分区方案经过大量验证，分区独立订阅、DOM 缓存策略成熟。
- **决策**: 采用 7 分区布局：AssetPanel（260px）| PreviewPanel（flex）| AgentPanel（320px）| DetailPanel（260px）+ TitleBar + BottomPanel + StatusBar
- **替代方案**:
  - A) 传统两栏（sidebar + content）→ 拒绝，无法同时展示资产树+预览+AI对话+属性
  - B) 单页全屏 → 拒绝，频繁切换视图用户体验差
  - C) 7 分区方案 → 采纳，同时展示资产/AI对话/属性，无需切换视图
- **后果**:
  - ✅ 分区独立 Zustand Store，避免交叉重渲染
  - ✅ display:none DOM 缓存策略，资产切换 <16ms
  - ✅ 内联审批而非模态弹窗，保持上下文
  - ⚠️ 5 个 Zustand Store 拆分增加初始复杂度

---

## ADR-020: 状态管理采用 5 Store 拆分策略

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 7 分区 UI 布局下，所有状态放到单一 Store 会导致不必要的重渲染。需要按 UI 分区和数据类型独立管理状态。
- **决策**: Zustand 按职责拆分为 5 个 Store：layout（几何状态）、assetCache（资产缓存+LRU）、panels（面板折叠/Tab切换）、assetTabs（资产预览Tab管理）、taskStore（通过 @tanstack/react-query 管理 SSE 实时数据）
- **替代方案**:
  - A) 单一 Store → 拒绝，交叉重渲染
  - B) Redux Toolkit → 拒绝，boilerplate 过多
  - C) 5 Store Zustand → 采纳，精确订阅，性能最优
- **后果**:
  - ✅ 精确订阅避免交叉重渲染
  - ✅ assetCache 独立 LRU 淘汰策略
  - ✅ taskStore 用 react-query 自带缓存/重试/乐观更新
  - ⚠️ Store 间协调需要通过事件或共享 selector

---

## ADR-021: 设计 Token 采用 OKLCH 暗色优先 + 工业克制风格

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 创作者长时间盯屏幕，暗色主题减少眼疲劳。REASONIX 的 OKLCH 色彩系统 + 工业克制风格经过验证，暗色优先 + 面板层次靠背景色而非阴影。
- **决策**: 从 REASONIX 迁移 OKLCH 核心变量，暗色默认 + 亮色覆盖。3 套主题（Dark/Light/Aubergine），3 级字号缩放（小/标准/大）。单色 Lucide 图标，21 级 Z-index 体系。
- **替代方案**:
  - A) 传统 Hex 色彩 → 拒绝，不支持 P3 广色域
  - B) 6 套主题（REASONIX 做法）→ 精简为 3 套（桌面应用减少选择负担）
  - C) OKLCH + 3 套主题 → 采纳，工业克制风格适合创作者工具
- **后果**:
  - ✅ CSS 原生支持 OKLCH（Chrome 111+）
  - ✅ 面板层次靠背景色而非阴影，视觉干净
  - ✅ 标签半彩色区分维度
  - ⚠️ 需为 AIGCMediaDesktop 扩展资产卡片/标签/进度条专属变量

---

## ADR-022: 采纳 REASONIX 五层测试架构（经 Rust 适配）

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: REASONIX 的 520+ 测试文件证明多层测试能有效隔离失败根因。需要在 AIGCMediaDesktop 建立同等质量的测试体系，但需要适配 Rust + TypeScript 双语言栈。
- **决策**: G0 协议稳定性守卫 + G1 Rust 单元测试 + G2 Rust 集成测试 + G3 前端组件测试(Vitest) + G4 E2E(Playwright) + G5 契约测试 + G6 静态分析 + G7 本地预检查
- **替代方案**:
  - A) 仅单测 + E2E 两层 → 拒绝，失败根因定位困难
  - B) 照搬 REASONIX Go 测试体系 → 拒绝，语言差异大
  - C) 八层测试体系 → 采纳，多层隔离失败根因，CI 反馈效率 5x
- **后果**:
  - ✅ G0 协议守卫确保 SSE/插件/schema 稳定性
  - ✅ G2 集成测试借鉴 scriptedProvider 零网络设计
  - ✅ G7 预检查把 80% 失败拦截在本地
  - ⚠️ 初始搭建成本较高，但长期收益显著

---

## ADR-023: 采用 Mock Provider 模式测试 AI 集成

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: AI 服务调用涉及网络，测试中直接调用真实 API 会导致速度慢（10min+）、结果不确定、费用消耗。REASONIX 的 scriptedProvider + fakeTool 模式证明零网络 E2E 完全可行。
- **决策**: Rust 侧实现 ScriptedProvider（预设响应序列的 AiProvider），前端 Mock HTTP layer。所有 AI 集成测试零网络、完全确定性。
- **替代方案**:
  - A) 真实 API 调用 → 拒绝，CI 慢且不稳定
  - B) HTTP Mock 库（wiremock）→ 部分可用但不够灵活
  - C) ScriptedProvider trait → 采纳，完全确定性 + CI 速度 ~2min
- **后果**:
  - ✅ CI 测试时间从 10min+ 降至 ~2min
  - ✅ 完全确定性，无网络波动
  - ✅ 预设边界情况响应（超时/错误/畸形响应）
  - ⚠️ 需维护 ScriptedProvider 的 response fixtures

---

## ADR-024: Pre-push CI 模拟脚本

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: CI 反馈周期 3-8 分钟，频繁的格式/编译错误浪费 CI 资源。REASONIX 的 Pre-push Simulation 通过本地预检查把 80% 问题拦截在提交前。
- **决策**: 创建 `scripts/pre-push.ps1`（Windows）脚本，包含 cargo fmt + clippy + cargo test（核心包），在每次 git push 前本地运行。
- **替代方案**:
  - A) Git hooks（pre-push）→ 部分可用但需要每个开发者配置
  - B) 仅依赖 CI → 拒绝，反馈太慢
  - C) 推荐脚本 + 文档说明 → 采纳，简单可靠
- **后果**:
  - ✅ 拦截 80% 的 CI 快速失败
  - ✅ CI 资源利用率 5x 提升
  - ✅ 开发者自行选择是否使用
  - ⚠️ 需在 CONTRIBUTING.md 中引导使用

---

## ADR-025: 契约测试前置门禁

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 传统开发中测试在实现之后补充，常导致实现与契约不一致。REASONIX 的契约测试前置理念（编码前必须有测试骨架）完全符合项目的 Contract-First 纪律。
- **决策**: 编码前 `contracts/` 下必须有契约测试骨架（Rust: `*_contract_test.rs`，TS: `*.contract.test.ts`），未实现可用 t.Skip 标记。契约测试覆盖 happy-path + error-case。
- **替代方案**:
  - A) 实现完后补测试 → 拒绝，契约漂移风险高
  - B) 强制所有契约测试必须通过 → 拒绝，未实现时无法通过
  - C) 骨架前置 + t.Skip 允许 → 采纳，契约测试是"写实现的导航仪"
- **后果**:
  - ✅ 实现前明确接口契约
  - ✅ 防止"实现完了再补"的劣化
  - ✅ t.Skip 机制允许渐进实现
  - ⚠️ 需要 discipline 确保不在门禁阶段移除契约测试

---

## ADR-026: 7 维度验收打分体系

- **状态**: 已采纳
- **日期**: 2026-07-05
- **背景**: 需要量化的代码审查和交付质量标准。REASONIX 的 7 维度打分体系（总分 ≥ 4.0、安全 ≥ 4.0 一票否决）提供了清晰的验收门禁。
- **决策**: 从 REASONIX AGENTS.md 迁移 7 维度验收体系，适配 Rust+TS 双语言项目：Spec对齐(20%)、契约一致(20%)、测试质量(15%)、代码质量(15%)、文档一致(10%)、安全(10%,一票否决<4.0)、影响面(10%)。总分 ≥ 4.0 才可交付。
- **替代方案**:
  - A) 无量化标准 → 拒绝，主观判断不一致
  - B) 简化3维度 → 拒绝，覆盖不全面
  - C) 7 维度打分 → 采纳，全覆盖+量化可追溯
- **后果**:
  - ✅ 量化验收，消除主观争议
  - ✅ 安全一票否决确保安全底线
  - ✅ 每维度可追溯证据
  - ⚠️ 需要 reviewer agent 正确执行打分

---

## ADR-027: 源健康度监控设计（被动轮询 vs 主动推送）

- **状态**: 已采纳
- **日期**: 2026-07-11
- **背景**: [19-source-health-monitor](specs/changes/19-source-health-monitor/) 需要实时反映 10 个日志源（AXUM / SCANNER / DB / ASSET / PLUGIN / AIGC / HTTP / DIAGNOSTIC / SSE / WORKBENCH）的健康度，并在启动 1.5s 内识别未启动的源。需决定事件推送模式。
- **决策**: 采用**被动轮询 + 现有 `logs:log` 事件聚合**，**不新增** SSE 事件类型 / health 推送
- **替代方案**:
  - A) 被动轮询 + 现有事件聚合 → 采纳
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
- **后果**:
  - ✅ 零新事件、零后端推送逻辑、零新依赖
  - ✅ 与 12-bottom-panel-logs `useLogStream` 天然兼容（复用现有 events）
  - ✅ 与 18-diagnostic `emit_diagnostic_issue` 公共 API 协同（异常反馈 = 双重通道：UI 圆点 + diagnostic 日志）
  - ⚠️ 日志流挂掉时 idle 检测失效（这是设计意图：日志流挂本身就是异常）
  - ⚠️ 启动期需 1 次额外 GET `/api/diagnostics/connectivity` 调用（D6 决策：5s 内 1 次重试）
- **契约引用**:
  - [19 design.md §4 D2](specs/changes/19-source-health-monitor/design.md) useSourceHealth hook 状态管理
  - [19 events.md §0 决策](specs/changes/19-source-health-monitor/contracts/events.md) 零事件新增
  - [19 validation-rules.md §2.4 R4](specs/changes/19-source-health-monitor/contracts/validation-rules.md) emit 幂等性保证

---

## ADR-028: fullstack4TraeV7 → V8 升级治理（一次切换策略，V7 DEPRECATED）

- **状态**: 已采纳
- **日期**: 2026-07-12
- **背景**: 项目已在 fullstack4TraeV8 上运行（最近 20 change 全部按 V8 规范推进），但项目级文档（config.yaml / adr / ARCHITECTURE / scaffold-roadmap / module-integration）仍声明 V7，造成主驾驶舱与技能版本不一致的文档漂移。需统一规范版本。
- **决策**: **一次切换策略** —— fullstack4TraeV8 为唯一规范，fullstack4TraeV7 标记 DEPRECATED
  - 保留 V7 技能调用入口（`fullstack4TraeV7` skill name 仍可加载），但默认 V8
  - 项目级 5 文档（config.yaml L2 / adr ADR-028 / ARCHITECTURE §0 阶段表 + §1.1 模块对照 / scaffold-roadmap V8 技能版本同步 / module-integration §8 V8 治理条款）全部对齐 V8
  - DEPRECATED 兼容期：6 个月（2026-07-12 ~ 2027-01-12）
  - 6 阶段业务（阶段 0a/b/c + 1/1a/1b/1c + 2/3/4/5）保持不变，V8 治理的是流水线阶段表（11 phase），不涉及业务阶段
- **替代方案**:
  - A) 渐进式（按需增量同步）→ 拒绝，长期双轨导致主驾驶舱与技能版本持续漂移
  - B) 混合双轨（6 个月兼容期 + V7 标 DEPRECATED）→ 接受，本 ADR-028 即此方案
  - C) 立即废弃 V7 → 拒绝，旧 change 中残留的 V7 引用短期无法清零，破坏可追溯性
- **后果**:
  - ✅ 主驾驶舱 [docs/specs/.state-card.md](specs/.state-card.md) 顶部「框架」字段从 V7 升级到 V8
  - ✅ config.yaml L2 单一事实源：遵循 V8 规范
  - ✅ ARCHITECTURE.md §0 阶段表 V8 引用 + §1.1 V8 模块对照 + scaffold-roadmap V8 技能版本同步 + module-integration §8 V8 治理条款 = 5 项目级文档全对齐
  - ✅ 模块文档（modules/）+ 公共契约（contracts/）+ 测试方案（test-plan/）+ CODEMAPS 无变更（已对齐 V7→V8 阶段编号）
  - ✅ V7 技能调用入口保留，旧 change 工件（如 12/18/19 等已 Accept 归档）可继续引用 V7 阶段术语而不报错
  - ⚠️ DEPRECATED 窗口期（2027-01-12 之前）需关注：所有新 change 必须按 V8 推进，禁止引用 V7
  - ⚠️ V7→V8 阶段编号映射需在 [docs/standards/module-integration.md §8](standards/module-integration.md) 记录（V7 6 phase → V8 11 phase）
- **契约引用**:
  - [fullstack4TraeV8 SKILL.md §0 骨架流程](file:///c:/Users/septe/.trae-cn/skills/fullstack4TraeV8/SKILL.md) — V8 11 phase 流水线
  - [fullstack4TraeV8 SKILL.md §1 相位门禁链](file:///c:/Users/septe/.trae-cn/skills/fullstack4TraeV8/SKILL.md) — V8 硬门禁表
  - [20-docs-v8-governance .state-card.md](specs/changes/20-docs-v8-governance/.state-card.md) — 本决策执行 context
  - [20-docs-v8-governance Completion Report](reports/20260712-doc-sync-1-20-completion-report.md) — 本决策交付凭证

---

## 变更记录

| 日期 | 变更 | 说明 |
|------|------|------|
| 2026-07-12 | 新增 ADR-028 | fullstack4TraeV7 → V8 升级治理（一次切换策略，V7 DEPRECATED，6 个月兼容期 2026-07-12 ~ 2027-01-12） |
| 2026-07-11 | 新增 ADR-027 | 19-source-health-monitor 源健康度监控设计决策（被动轮询 + 现有事件聚合，零新 SSE 事件，配置化阈值走 ModuleConfigContribution 协议） |
| 2026-07-05 | 新增 ADR-018~026 | 基于 REASONIX 调研：Agent框架/UI布局/状态管理/设计Token/测试架构/Mock Provider/Pre-push/契约门禁/验收打分 |
| 2026-06-13 | 新增 ADR-015~017 | tracing/figment/moka 选型决策 |
| 2026-06-13 | 新增 ADR-011~014 | 插件体系、标签scope、事件通知、Storage trait |
| 2026-06-13 | 新增 ADR-001~010 | v3.0架构决策初始版本 |
