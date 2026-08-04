---
layer: fact
---

# AIGC Media Hub v3 — 文档入口（agent 按需检索）

> **何时读这份**: 不知道读哪份文档 / 第一次进入项目 / 跨阶段切换
> **不读这份**: 已经知道要读什么文档（直接 cd 到目标文件）
> **大小上限**: 10KB（INV-INDEX-01 硬约束）| **24 治理变更**（2026-07-24）

---

## 1. 架构全景（先读这 1 份）

| 文档 | 用途 | 何时读 | 链接 |
|------|------|--------|------|
| ARCHITECTURE | 平台+插件架构全景 / 设计模式 / 模块依赖 / 通信矩阵 | 任何架构决策前 | [ARCHITECTURE.md](ARCHITECTURE.md) |

## 2. 模块文档（13 个 + 1 横切，按需读）

| 编号 | 模块 | 何时读 | 链接 |
|------|------|--------|------|
| 00-00 | 共享模块 | 改 src/shared/ | [modules/00-00-shared-module.md](modules/00-00-shared-module.md) |
| 00-02 | App Shell | 改 Workbench 容器 | [modules/00-02-app-shell.md](modules/00-02-app-shell.md) |
| 00-03 | 诊断 | 读 diagnostic_issues / 加诊断 | [modules/00-03-diagnostic.md](modules/00-03-diagnostic.md) |
| 00-04 | **系统设置**（实现中 / spec 🟢 review） | 改运行时 KV 配置 / agent LLM 默认项 | [modules/00-04-system-settings.md](modules/00-04-system-settings.md) |
| 00-05 | 任务队列 | 改 AIGC 任务状态机 | [modules/00-05-task-queue.md](modules/00-05-task-queue.md) |
| 01-01 | AI 服务 | 加 AI 端点 / 改 Key 轮询 | [modules/01-01-ai-services.md](modules/01-01-ai-services.md) |
| 01-02 | 标签系统 | 改标签维度 / scope | [modules/01-02-tag-system.md](modules/01-02-tag-system.md) |
| 01-03 | 资产管理（含 25 增量：重复检测 + 去重）| 改资产扫描/索引/缩略图/去重 | [modules/01-03-asset-management.md](modules/01-03-asset-management.md) |
| 02-01 | **DeepAgents 编排层**（规划） | 接 agent / 改 SubAgent 注册表 / 改 Skills | → [ADR-018](adr.md#adr-018) + [ADR-030](adr.md#adr-030) + [ARCHITECTURE §2](ARCHITECTURE.md#2-编排层编排agent-框架与知识定义) |
| 03-01 | 插件系统 | 写插件 / 理解 SDK 边界 | [modules/03-01-plugin-system.md](modules/03-01-plugin-system.md) |
| 03-02 | 模型管理 | 改模型索引 / hash / 推荐 | [modules/03-02-model-management.md](modules/03-02-model-management.md) |
| 03-03 | ComfyUI | 接 ComfyUI 后端 | [modules/03-03-comfyui.md](modules/03-03-comfyui.md) |
| 03-04 | AIGC 能力 | 注册新 AIGC 应用 | [modules/03-04-aigc-capabilities.md](modules/03-04-aigc-capabilities.md) |
| 03-05 | 队列平台 | 改 GenericTask / SSE 命名空间 | [modules/03-05-queue-platform.md](modules/03-05-queue-platform.md) |
| 03-06 | 问题面板 / 队列面板 | 改 BottomPanel Problems/Queue Tab | [modules/03-06-bottom-panel-problems.md](modules/03-06-bottom-panel-problems.md) · [modules/03-06-bottom-panel-queue.md](modules/03-06-bottom-panel-queue.md) |

## 3. 契约与规范（先读这 4 份）

| 文档 | 用途 | 何时读 | 链接 |
|------|------|--------|------|
| schema.sql | 13 张核心表 DDL（权威）| 改数据库字段 | [contracts/schema.sql](contracts/schema.sql) |
| manifest-schema.json | 插件 manifest 规范 | 写新插件 | [contracts/manifest-schema.json](contracts/manifest-schema.json) |
| module-integration | 业务模块接入 Workbench v1.2 | 接入 Workbench | [standards/module-integration.md](standards/module-integration.md) |
| quality-gating | 4 级门禁 + 测试矩阵 | 写测试 / 验收 | [test-plan/quality-gating.md](test-plan/quality-gating.md) |

## 4. 路线图与决策（先读这 3 份）

| 文档 | 用途 | 何时读 | 链接 |
|------|------|--------|------|
| scaffold-roadmap | 6 阶段任务拆解 | 了解全局计划 | [scaffold-roadmap.md](scaffold-roadmap.md) |
| adr | 30 个架构决策记录 | 找技术选型理由 | [adr.md](adr.md) |
| prd | 产品需求 [只读] | 了解产品定位 | [prd.md](prd.md) |

## 5. 代码地图（机器索引）

| 文档 | 用途 | 何时读 | 链接 |
|------|------|--------|------|
| CODEMAPS/backend | 后端模块+端点+表索引 | 改后端代码前 | [CODEMAPS/backend.md](CODEMAPS/backend.md) |
| CODEMAPS/frontend | 前端组件+Store+Hook 索引 | 改前端代码前 | [CODEMAPS/frontend.md](CODEMAPS/frontend.md) |

## 6. 驾驶舱（agent 启动必读）

| 文档 | 用途 | 何时读 | 链接 |
|------|------|--------|------|
| 项目驾驶舱 | 当前进度+所有阶段+健康度 | 任何会话启动时 | [specs/.state-card.md](specs/.state-card.md) |
| 文档地图（机器索引）| 全文搜索 / 模糊查询 | 按关键词找文档 | 用 `doc-map-manager` 技能（ChromaDB 向量）|

---

> **不复制任何 doc 内容**（INV-INDEX-02）— 本表仅作入口，事实唯一源在各文件。
> **大小**: ≤10KB（INV-INDEX-01）| **CI 检查**: `scripts/check-index-size.ps1`
> **维护**: 任何新模块/契约更新 → 本表对应行 +1（每行 ~300 bytes，增量 ≤0.5KB）
