# Proposal: 01-scaffold-foundation — 项目脚手架

> **变更编号**: 01  
> **阶段**: intake → proposal  
> **日期**: 2026-07-05  
> **更新**: 2026-07-06（缩小范围，移除 S7 前端基础骨架至 00-base-prepare）  
> **来源**: [scaffold-roadmap.md §阶段 0](../../../scaffold-roadmap.md)

---

## Why（为什么要做）

AIGC Media Hub v3 是一个全新的 Rust + React (Tauri) 项目。[00-base-prepare](../00-base-prepare/) 已完成 Tauri 项目创建、前端依赖安装、shadcn/ui 初始化、Vite/Tailwind 配置和最小前端骨架。01-scaffold-foundation **继承** 00 的项目骨架，在此基础上添加：

- **后端**: Axum HTTP 框架 + SQLite 连接池 + 统一错误处理 + tracing 日志 + figment 配置
- **数据库**: 全部 11 张核心表 migration
- **前端共享模块**: `@shared/` 目录（api-client、types、events、Zustand stores）
- **插件体系**: PluginRegistry 作为平台基因从 Phase 0 就存在

没有脚手架，后续 5 个阶段的资产管理、AI 服务、任务队列、标签系统、MVP 整合都无法开展。

> **依赖关系**: 01 依赖 00 完成。00 提供 Tauri 项目骨架 + 前端构建管线，01 在此基础上搭建后端和插件体系。

---

## What（做什么）

### 范围内 (In Scope)

| 编号 | 能力 | 描述 | 参考文档 |
|------|------|------|----------|
| S1 | 后端基础骨架 | Axum 框架、config.rs（figment 四层配置合并）、SQLx 连接池（WAL 模式） | [ARCHITECTURE.md §1](../../../ARCHITECTURE.md) |
| S2 | 数据库 migration | 全部 11 张核心表 | [contracts/schema.sql](../../../contracts/schema.sql) |
| S3 | 统一错误处理 | AppError 枚举 + 四级分类 + HTTP 状态码（IntoResponse） | [ADR-003](../../adr.md) |
| S4 | 日志可观测性 | tracing + tracing-subscriber + tracing-appender | [ADR-015](../../adr.md) |
| S5 | Health API | `GET /api/v1/health` | — |
| S6 | 通用类型定义 | ApiResponse\<T\>、Pagination、DTO 基类 | [modules/01-asset-management.md](../../../modules/01-asset-management.md) |
| S7 | @shared/ 共享模块 | api-client（HTTP 封装）、types（与后端 DTO 对齐）、events（CustomEvent 事件总线）、Zustand stores 基础 | [ARCHITECTURE.md §2.2](../../../ARCHITECTURE.md) |
| S8 | PluginRegistry（Rust 后端） | 扫描 `src/plugins/` → 解析 manifest → 写入 plugin_registry 表 | [modules/00-plugin-system.md](../../../modules/00-plugin-system.md) |
| S9 | 前端插件动态路由 | 侧边栏菜单 + 路由挂载 | [ARCHITECTURE.md §2.1](../../../ARCHITECTURE.md) |

> **编号重排说明**: 原 S7（前端基础骨架：Vite/Tailwind/shadcn/ui/Router/Zustand 安装初始化）已移至 00-base-prepare。S8→S7、S9→S8、S10→S9。

### 明确排除 (Non-Goals)

| 排除项 | 原因 | 将在哪个 Change 做 |
|--------|------|-------------------|
| Tauri 项目创建 / 前端依赖安装 | 已在 00-base-prepare 完成 | `00-base-prepare` |
| shadcn/ui 初始化 / Vite 配置 | 已在 00-base-prepare 完成 | `00-base-prepare` |
| 项目基础目录创建 | 已在 00-base-prepare 完成 | `00-base-prepare` |
| 资产管理（扫描/元数据/缩略图） | Phase 0 只搭骨架 | `02-asset-management` |
| AI 服务配置 | 依赖基础骨架就绪 | `03-ai-services` |
| AIGC 任务队列 | 依赖 AI 服务配置 | `04-task-queue` |
| 标签系统 | 依赖资产管理 | `05-tag-system` |
| iframe 沙箱隔离 | Phase 3 预留方案 | 后续 change |
| 端到端测试 | 待模块功能就绪 | `06-mvp-integration` |

---

## 影响面

| 影响维度 | 说明 |
|----------|------|
| 数据库 | 创建全部 11 张表，此后所有 change 在已有表上扩展 |
| 代码 | 在 00 创建的项目骨架中，添加 `src-tauri/src/` 后端代码和 `src/shared/` 前端共享模块 |
| 配置 | figment 四层配置体系：default → config.toml → env → cli |
| 构建 | 依赖 00 已建立的 Tauri v2 + Vite 6 构建管线，新增 Rust crate 编译目标 |

---

## 完成标准

1. `cargo check` + `tsc --noEmit` 零 errors
2. `sqlx::migrate!` 全部 11 张表创建成功
3. `GET /api/v1/health` 返回 `{ "status": "ok" }`
4. `RUST_LOG=debug cargo run` 日志正常输出
5. demo 插件放入 `src/plugins/` → 侧边栏出现对应菜单
6. **前端测试 ≥ 8 个非空测试文件**，`npx vitest run` 全绿
7. **Rust 集成测试 ≥ 5 个独立文件**，`cargo test` 全绿
8. **零硬编码**：Axum 监听地址来自 `AppConfig.server.host:port`，代码中不出现 `127.0.0.1:18080` 硬编码字面量
9. `GET /api/v1/plugins/:id` 返回的 `PluginDetail.manifest_json` 为完整 JSON 对象（非 null）

> **移除项**: 原第 4 条 `npm run dev` 前端页面可导航 → 由 00-base-prepare 验证。

---

## 参考文档

| 文档 | 用途 |
|------|------|
| [ARCHITECTURE.md](../../../ARCHITECTURE.md) | 架构全景图 + 设计模式 |
| [prd.md](../../../prd.md) | 产品需求 |
| [adr.md](../../../adr.md) | 技术决策记录 |
| [scaffold-roadmap.md §0.1-§0.3](../../../scaffold-roadmap.md) | 详细任务拆解 + 依赖清单 |
| [contracts/schema.sql](../../../contracts/schema.sql) | 数据库 DDL 权威来源 |
| [contracts/manifest-schema.json](../../../contracts/manifest-schema.json) | 插件 manifest 规范 |
| [test-plan/quality-gating.md](../../../test-plan/quality-gating.md) | L1 编译门禁标准 |
| [00-base-prepare](../00-base-prepare/) | 前置 change：项目创建 + 前端基础设施 |
