# AIGC Media Hub v3

> 本地优先的 AIGC 媒资管理中心 — 桌面端多 AI 服务统一调度与资产平台

[![Tauri v2](https://img.shields.io/badge/Tauri-v2-FFC131?logo=tauri)](https://v2.tauri.app)
[![Rust](https://img.shields.io/badge/Rust-edition2021-orange?logo=rust)](https://www.rust-lang.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript)](https://www.typescriptlang.org)

---

## 是什么

**AIGC Media Hub** 是一款桌面端 AIGC 资产管理与 AI 服务调度平台。它为创作者提供统一的基础设施：本地资产扫描入库、多 AI Provider 统一接入、任务队列调度、多维标签检索，并通过插件体系让剧本创作、视频编辑、ComfyUI 集成等 AIGC 应用零侵入扩展。

| 价值点 | 说明 |
|--------|------|
| 本地优先 | 数据在 SQLite，隐私可控，离线可用 |
| 零配置桌面 | Tauri v2 打包原生应用，安装即用 |
| 统一 AI 接入 | OpenAI 兼容协议标准化，配置一处，全平台共享 |
| 插件扩展 | AIGC 应用通过 `@shared/` 共享模块接入，核心零侵入 |
| 类型安全 | Rust 编译期 + TypeScript strict，消灭运行时错误 |

---

## 技术栈

```
┌──────────────────────────────────────────────┐
│  Tauri v2 (桌面壳)                            │
│  ├── Rust 后端 (src-tauri/)                   │
│  │   ├── Axum 0.8       — HTTP/SSE 服务       │
│  │   ├── SQLx 0.8       — SQLite 持久化 (WAL) │
│  │   ├── figment 0.10   — 四层配置合并         │
│  │   └── tracing        — 结构化日志           │
│  └── React 前端 (src/)                        │
│      ├── React 19 + TypeScript 5              │
│      ├── Tailwind CSS 4 + shadcn/ui           │
│      ├── Zustand 5      — 状态管理            │
│      └── React Router 7 — 前端路由            │
│                                               │
│  未来: DeepAgents (Python sidecar)            │
│  主 Agent + SubAgent 两级 AI Agent 体系         │
└──────────────────────────────────────────────┘
```

| 层级 | 选型 | 理由 |
|------|------|------|
| 桌面框架 | Tauri v2 | <20MB 安装包，Rust 后端复用 |
| Web 框架 | Axum 0.8 | Tokio 官方，Tower 中间件生态 |
| 数据库 | SQLite + SQLx | 零配置桌面友好，编译时 SQL 校验 |
| 前端框架 | React 19 + TS strict | 生态成熟 |
| UI 组件 | shadcn/ui + Tailwind v4 | 可定制，可访问 |
| 状态管理 | Zustand 5 | 轻量，分区订阅，避免交叉渲染 |
| Agent 框架 | DeepAgents | Python sidecar 独立进程，主 Agent + SubAgent 两级架构 |

---

## 快速开始

### 前置要求

- **Rust** ≥ 1.80（[rustup](https://rustup.rs)）
- **Node.js** ≥ 20
- **pnpm**（推荐）或 npm

### 本地开发

```bash
# 1. 克隆仓库
git clone <repo-url>
cd AIGCMediaDesktop

# 2. 安装前端依赖
pnpm install

# 3. 启动 Tauri 开发模式（同时启动 Vite + Rust 后端）
pnpm tauri dev
```

服务管理脚本（启停/重启/状态/健康检查，跨平台 Git Bash 可用）：
```bash
npm run service:start      # 后台启动
npm run service:stop       # 停止并清理
npm run service:status     # 查看状态
npm run service:health     # 健康检查
```

首次启动时 Tauri 会自动下载 WebView2（Windows）/ 无需额外安装（macOS/Linux）。

### 仅启动前端

```bash
pnpm dev          # Vite dev server，适合纯前端调试
```

### 构建生产版本

```bash
pnpm tauri build  # 输出到 src-tauri/target/release/
```

---

## 项目结构

```
AIGCMediaDesktop/
├── src/                          # React 前端
│   ├── main.tsx                  # 入口：ThemeProvider + Router
│   ├── App.tsx                   # 路由表 + AppShell 布局
│   ├── index.css                 # Tailwind v4 + @theme 深色色板
│   ├── components/
│   │   ├── layout/               # AppShell / TitleBar / Sidebar / StatusBar
│   │   └── ui/                   # shadcn/ui 组件封装 (16 个)
│   ├── pages/                    # 页面组件 (7 个占位页)
│   └── shared/                   # 插件共享模块（规划中）
├── src-tauri/                    # Rust 后端
│   ├── Cargo.toml                # Rust 依赖 (Axum/SQLx/figment/tracing)
│   ├── src/
│   │   ├── main.rs               # Tauri 入口
│   │   ├── lib.rs                # Tauri 命令注册
│   │   ├── config.rs             # 配置管理（待实现）
│   │   ├── db/                   # 数据库连接池 + migrations（待实现）
│   │   ├── models/               # 通用 DTO（待实现）
│   │   ├── api/                  # REST 端点（待实现）
│   │   ├── services/             # 业务服务（待实现）
│   │   └── utils/                # 错误/日志工具（待实现）
│   └── icons/                    # 应用图标
├── docs/                         # 文档体系（真相源）
│   ├── ARCHITECTURE.md           # 架构全景图
│   ├── prd.md                    # 产品需求文档
│   ├── adr.md                    # 架构决策记录 (26 ADR)
│   ├── scaffold-roadmap.md       # 6 阶段实施路线图
│   ├── modules/                  # 8 个模块详细设计
│   ├── contracts/                # 公共契约 (schema.sql + manifest-schema.json)
│   ├── test-plan/                # 质量门禁 + 测试策略
│   └── specs/changes/            # 施工变更目录（按阶段递进）
├── .codebuddy/                   # IDE Agent 配置
│   ├── agents/                   # 6 个专项代理定义
│   ├── skills/                   # 技能包
│   └── rules/                    # 项目规则 (严格模式)
├── package.json                  # 前端依赖
├── vite.config.ts                # Vite 构建配置
├── tsconfig.json                 # TypeScript 配置
├── components.json               # shadcn/ui 配置
└── config.toml                   # 应用运行配置
```

---

## 开发状态

| 阶段 | 内容 | 状态 |
|------|------|:---:|
| 00 | 项目最小初始化（Tauri 壳 + 前端骨架 + AppShell 布局） | ✅ 已完成 |
| 01 | 后端脚手架 + 全量 migration + 插件体系骨架 | 🟡 待实现 |
| 02 | 资产管理（Storage trait / 扫描 / 元数据 / 缩略图） | ⏳ 计划中 |
| 03 | AI 服务配置（端点管理 / Key 轮询 / 故障转移） | ⏳ 计划中 |
| 04 | AIGC 任务队列（状态机 / SSE / 启动恢复） | ⏳ 计划中 |
| 05 | 标签系统（多维树 / scope 隔离 / 自动标签） | ⏳ 计划中 |
| 06 | MVP 整合（E2E / 打包 / 性能基准） | ⏳ 计划中 |

> 完整计划见 [`docs/scaffold-roadmap.md`](docs/scaffold-roadmap.md) | 驾驶舱 [`docs/specs/.state-card.md`](docs/specs/.state-card.md)

---

## 核心能力

### 资产管理
本地/远程存储挂载 → 递归扫描入库 → AIGC 元数据提取（PNGInfo/ffprobe） → 缩略图生成 → 多维标签筛选

### AI 服务网关
OpenAI 兼容端点统一管理 → 模型自动发现 → Key 轮询 + 故障转移 → 全平台共享

### 任务队列
AIGC 任务提交 → SQLite 持久化 → 池化调度 → SSE 实时进度 → 产出自动入库

### 多维标签
平台预置维度 + 插件注册维度 → 嵌套分类树 → scope 隔离（system / app / user） → 自动标签 + AI 辅助标注

### 插件体系
自动发现 `src/plugins/` → manifest 声明（权限/标签/UI 贡献点/Agent 配置） → `@shared/` 共享模块通信 → 事件总线通知

### AI Agent（规划中）
DeepAgents 主 Agent + SubAgent 两级架构 → 插件可声明专属 Agent → Python sidecar 独立进程 → HTTP + SSE 与 Rust 通信

---

## 文档导航

| 文档 | 说明 |
|------|------|
| [架构总览](docs/ARCHITECTURE.md) | 平台核心 + 插件体系全景图、设计模式映射 |
| [产品需求](docs/prd.md) | 功能模块、非功能需求、用户旅程 |
| [架构决策](docs/adr.md) | 26 个 ADR：Tauri/Axum/SQLx/插件/Agent/UI |
| [实施路线图](docs/scaffold-roadmap.md) | 6 阶段任务拆解 + 依赖清单 |
| [模块设计](docs/modules/) | 8 个模块详细设计文档 |
| [公共契约](docs/contracts/) | schema.sql DDL + manifest-schema.json |
| [质量体系](docs/test-plan/quality-gating.md) | L1-L5 质量门禁 + G0-G7 测试分层 |

---

## 贡献

本项目采用 **DOC FIRST + Contract-First + Spec-Driven + TDD** 五位一体开发流程，通过 6 个专项 Agent 协作推进。开发规范见 [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md)。

---

## License

MIT
