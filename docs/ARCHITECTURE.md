---
layer: fact
---

# AIGC Media Hub v3 — 模块布局全景图

> **版本**: v3.0.0-alpha.28
> **日期**: 2026-07-22
> **核心理念**: 平台是壳（资产/AI路由/任务队列/标签体系），插件是肉（剧本创作台/视频编辑/无限画布/...），零侵入扩展
> **平台能力清单**: 资产管理（CRUD+扫描）/ AI 路由（OpenAI 兼容）/ 任务队列（SSE）/ 标签体系 / **重复检测 ([25-asset-deduplication](specs/changes/25-asset-deduplication/proposal.md), SHA256 file_hash 分组去重)**

---

## V8 阶段对照（2026-07-12 治理）

> **依据**: [ADR-028](adr.md#adr-028)「fullstack4traev8 → V8 升级治理（一次切换策略，V7 DEPRECATED，兼容期 2026-07-12 ~ 2027-01-12）」

| V8 阶段 | 对应本项目 change | 状态 |
|---------|-----------------|------|
| Phase 0: Cockpit | [docs/specs/.state-card.md](specs/.state-card.md) | 🟢 维护中 |
| Phase 1: Intake | 20-docs-v8-governance | 🟢 2026-07-12 |
| Phase 2: Proposal | 02 / 03 / 10 / 15 | ✅ Accept |
| Phase 3: Spec | 15 / 16 | ✅ Spec |
| Phase 3.5: Prototype | 10 / 02 | ✅ 原型 |
| Phase 4: Contract | 15 / 16 | ✅ Contract |
| Phase 5: Plan | 15 / **25** | 🟢 Plan |
| Phase 5.5 / 7.5: DOC SYNC | 12 + 18 + 15 + 20 + 21 + **25** + **26** | 🟢 合并执行中 |
| Phase 5.6: Closure-Define | 15 + 21 + **25** | ✅ closure-checklist |
| Phase 6: Implement | 09（等待）+ 15（临界）+ **25** + **26** + 00-01 + **00-03-diagnostic** | 🟢 **25 Code 完成**（Phase A 后端 + Phase B 前端 + Phase C E2E 骨架）+ **26 Code 完成**（66 files, 1702+/2055-）+ **00-01** dbe2a3e + **00-03-diagnostic** 32dd7b3 |
| Phase 7: Review | 02 / 03 / 10 / 12 / 18 / 19 / **21 / 25** / **26** / **00-01** / **00-02-app-shell** / **00-03-diagnostic** | ✅ APPROVE / ⏳ 25 + 26 待 Review / ✅ **00-01 V10.3.7 6/6 PASS** / ✅ **00-02-app-shell V10.3.7 6/6 PASS** / ✅ **00-03-diagnostic V10.3.7 6/6 PASS** |
| Phase 7.5: DOC SYNC #2 | **21 / 25** | ✅ 5 持久化文档 + 1 模块 §实施状态 + 索引重建 |
| Phase 8: Accept | 02 / 03 / 10 / 12 / 18 / 19 / **21** | ✅ Accept |
| Phase 9: Archive | 02 / 03 / 10 / 12 / 15 / 18 / 19 / **21** / **00-01** / **00-02-app-shell** / **00-03-diagnostic** | 📦 已归档 14 个（含 V10.3.7 Archived 3 个） |

---

## 0. 设计哲学：借鉴 Lobechat / Hermes 的插件模式

```
                         ┌───────────────────────────────┐
 Lobechat 怎么做:          │  Hermes 怎么做:                │
  核心 = 聊天引擎 + 模型路由  │  核心 = 工作空间 + 文件管理     │
  插件 = 搜索/画图/翻译/...  │  插件 = AI能力按需接入         │
  每个插件 = 独立的能力单元   │  平台不关心插件内部怎么实现     │
                         └───────────────────────────────┘

 v3.0 怎么做:
  核心 = 资产管理 + OpenAI兼容端点 + 任务队列 + 标签分类体系
  插件 = 剧本创作台 / 视频编辑 / 无限画布 / 虚拟人管理 / ...
  每个插件 = 独立的 AIGC 应用，通过 SDK 使用平台能力
  平台对插件: "我给你资产、任务、标签，你用它们做什么，我不关心"
```

**核心铁律**: 一行插件代码都不应侵入 `src-tauri/src/` 的核心模块。主框架不 import 任何插件代码。

### 0.1 四层架构（2026-07-24 治理）

本项目按职责严格划分四层，每层单向依赖向下。

> 依赖方向约束详见 [adr.md](adr.md)（禁止反向依赖）

```
┌────────────────────────────────────────────────────┐
│  应用层 (Application)        ← 用户的端到端业务    │
│    插件注册/资产/标签/AI服务/任务队列业务        │
├────────────────────────────────────────────────────┤
│  编排层 (Orchestration)      ← DeepAgents 框架    │
│    agent 创建 / SubAgent 委派 / Skills 渐进加载    │
│    Checkpointer 持久化 / HITL 审批                 │
├────────────────────────────────────────────────────┤
│  平台能力层 (Platform)       ← 业务功能服务         │
│    资产管理 / 标签系统 / AI 服务网关 / 模型管理 /   │
│    ComfyUI 集成 / AIGC 能力                          │
├────────────────────────────────────────────────────┤
│  基石层 (Foundation)         ← 跨层基础服务         │
│    AppShell 布局 / 诊断反馈 / 系统设置 /             │
│    SQLite / SSE 通道 / 共享模块                    │
└────────────────────────────────────────────────────┘
```

**为什么需要"编排层"**：传统应用层只编排"业务组件"，但本项目还需要编排"已有能力给 AI 调用"——这是 LLM 时代的特殊需求。编排层不实现新功能，只把平台能力封装为 Agent 可用的工具，定义 SubAgent 角色边界，沉淀 AGENTS.md / Rules 让 AI 明确知道"平台有什么、怎么用、什么不能做"。详见 [§2 编排层](#2-编排层编排agent-框架与知识定义)。

---

## 1. 总体架构全景图

```
┌──────────────────────────────────────────────────────────────────────┐
│                    AIGC Media Hub v3 (Tauri桌面壳)                  │
│                                                                       │
│  ┌─────────────────────────────────────────────────────────────┐     │
│  │                     插件层 (Plugins)                         │     │
│  │                                                              │     │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐       │     │
│  │  │剧本创作台 │ │视频编辑器 │ │无限画布   │ │虚拟人管理 │  ...  │     │
│  │  │DramaBench │ │VideoEdit │ │Canvas    │ │Avatar    │       │     │
│  │  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘       │     │
│  │       │            │            │            │              │     │
│  │       └────────────┼────────────┼────────────┘              │     │
│  │                    │            │                            │     │
│  │           ┌────────┴────────────┴────────┐                  │     │
│  │           │     平台共享模块 (Shared)      │  ← 插件唯一入口   │     │
│  │           │   src/shared/api-client.ts    │  API调用封装      │     │
│  │           │   src/shared/hooks/           │  React Hooks     │     │
│  │           │   src/shared/components/      │  可复用UI组件     │     │
│  │           │   src/shared/types/           │  类型定义        │     │
│  │           └────────┬─────────────────────┘                  │     │
│  └────────────────────┼────────────────────────────────────────┘     │
│                       │ HTTP REST + SSE + 事件回调                    │
│  ┌────────────────────┼────────────────────────────────────────┐     │
│  │              平台核心 (Platform Core)                         │     │
│  │                                                              │     │
│  │  ┌──────────────────────────────────────────────────┐      │     │
│  │  │  Plugin Registry  ← 管理所有插件的生命周期          │      │     │
│  │  │  - 注册(register) / 启用(enable) / 禁用(disable)   │      │     │
│  │  │  - 插件元信息(manifest) 持久化                     │      │     │
│  │  │  - 插件 Tag 维度注册  /  插件 UI 贡献点收集        │      │     │
│  │  └──────────────────────────────────────────────────┘      │     │
│  │                                                              │     │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐      │     │
│  │  │ 资产管理  │ │ AI服务    │ │ 任务队列  │ │ 标签系统  │      │     │
│  │  │ Service  │ │ Service  │ │ Service  │ │ Service  │      │     │
│  │  │ + dedupe │ │           │ │           │ │           │      │     │  ← 25 增量
│  │  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘      │     │
│  │       │             │             │             │           │     │
│  │  ┌────┴─────┐  ┌───┴──────┐  ┌───┴──────┐                 │     │
│  │  │ 扫描引擎  │  │ Provider │  │ 队列引擎  │                 │     │
│  │  │ +元数据   │  │ Registry │  │ +SSE广播  │                 │     │
│  │  │ +缩略图   │  │ +Adapter │  │ +池调度   │                 │     │
│  │  └──────────┘  └──────────┘  └──────────┘                 │     │
│  └────────────────────────────────────────────────────────────┘     │
│                              │                                       │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │  基础抽象层: Storage trait / Crypto / EventBus (broadcast) │     │
│  └────────────────────────────────────────────────────────────┘     │
│                              │                                       │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │  持久化层: SQLite + SQLx                                    │     │
│  │                                                              │     │
│  │  核心表:                                                     │     │
│  │  assets │ aigc_meta │ tags │ asset_tags │ tag_categories    │     │
│  │  ai_service_configs │ ai_service_keys                      │     │
│  │  aigc_tasks │ pool_configs │ storage_mounts                 │     │
│  │  plugin_registry │ system_settings                          │     │
│  │  [09 新增] models │ capabilities │ quality_scores            │     │
│  │  recommendations │ dependencies │ model_tags                │     │
│  │  scan_history │ schema_version                              │     │
│  └────────────────────────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────────────────────┘
```

## 2. 编排层：Agent 框架与知识定义

> **决策依据**: ADR-018 采用 DeepAgents 作为 Agent 框架；编排层位于平台能力层之上、应用层之下，专职"编排已有能力给 AI 调用"。
> **参考来源**: [REASONIX 综合集成报告](references/REASONIX/comprehensive-integration-report.md) §3

### 2.0 编排层在四层架构中的定位

```
  应用层 (Application)
       ↑ 消费者：业务模块、插件
  编排层 (Orchestration)            ← 本节
       ↑ SubAgent / Tools / Skills
  平台能力层 (Platform)             ← 业务功能
       ↑
  基石层 (Foundation)               ← 跨层基础设施
```

**编排层的特殊性**：

| 维度 | 平台能力层 | 编排层 | 应用层 |
|------|----------|--------|--------|
| 实现业务功能 | ✅ 是 | ❌ 否 | ✅ 是 |
| 封装工具给 AI | — | ✅ 是 | — |
| 被谁消费 | 应用层/编排层/插件 | AI（LLM） | 用户/UI |
| 失败影响 | 影响业务 | 影响 AI 决策 | 影响体验 |

**关键职责**：
1. **Agent 工厂**：封装 `create_deep_agent()`，管理主 Agent + SubAgent 实例生命周期
2. **能力编排**：把平台能力（5/6/7）包装为 LangChain Tool，注入到 agent.tools
3. **Skills 渐进加载**：把项目知识（AGENTS.md / Rules / 模块文档）转为 SKILL.md 三级渐进格式
4. **记忆与检查点**：跨会话长期记忆（Store）+ 会话级 Checkpointer（SqliteSaver 独立 checkpoints.db）
5. **HITL 审批**：写操作必须人工确认（`permissions[].mode="interrupt"` + `interrupt_on`）

### 2.1 主 Agent + SubAgent 两级架构

```
┌─────────────────────────────────────────────────────────────────┐
│                    Main Orchestrator Agent                       │
│  system_prompt: "你是AIGC Media Hub的主协调助手..."                │
│  tools: [asset_query, task_submit, tag_manage, plugin_invoke]     │
│  subagents: [drama_agent, video_agent, comfyui_agent, ...]       │
│  backend: FilesystemBackend(root_dir=".", virtual_mode=true)      │
│  checkpointer: SqliteSaver(conn)  ← 复用项目的 SQLite             │
└──────────────────────────┬──────────────────────────────────────┘
                           │ task tool 委派
           ┌───────────────┼───────────────┬───────────────────┐
           ▼               ▼               ▼                   ▼
    ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌──────────────┐
    │ drama_agent │ │video_agent  │ │comfyui_agent│ │ bug-triage   │
    │ (SubAgent)  │ │ (SubAgent)  │ │ (SubAgent)  │ │ (Bug Triage) │
    │             │ │             │ │             │ │              │
    │ 剧本创作     │ │ 视频编辑     │ │ ComfyUI     │ │ 诊断包解析   │
    │ 角色管理     │ │ 时间线操作   │ │ 工作流管理   │ │ 复现 + 截图  │
    │ 分镜策划     │ │ 转场特效     │ │ LoRA训练    │ │ 根因分析     │
    └─────────────┘ └─────────────┘ └─────────────┘ └──────────────┘
```

**核心设计**:

| 层级 | 职责 | 框架/组件 |
|------|------|-----------|
| **Main Orchestrator Agent** | 协调助手：接收用户意图，通过 tool 调用分发到资产查询/任务提交/标签管理/插件调用 | DeepAgents `create_deep_agent()` |
| **SubAgent** | 插件专属 Agent：每个 AIGC 插件可声明自己的 Agent 配置，上下文隔离，独立运行 | DeepAgents SubAgent 模式 |
| **Checkpointer** | 会话持久化：保存 Agent 对话状态，支持中断恢复 | `SqliteSaver`，复用项目已有 SQLite |
| **FilesystemBackend** | 文件访问沙箱：控制 Agent 可读写的目录范围，实现插件间文件隔离 | `virtual_mode=true` |

### 2.2 与现有插件体系的融合

Agent 体系不是独立于插件体系的新系统，而是对现有插件体系的**能力扩展**：

```
现有: PluginRegistry → manifest.json → 插件入口(React组件) → @shared/ API调用
新增: PluginRegistry → AgentConfig → create_deep_agent(subagent=plugin_agent)
      → 插件内通过 @shared/agent.ts 与主 Agent 对话
```

**插件 manifest 扩展** — `agent_config` 字段：

```json
{
  "agent_config": {
    "enabled": true,
    "system_prompt": "你是剧本创作助手...",
    "skills": ["./plugins/drama-bench/skills/"],
    "tools": ["asset_query", "tag_manage", "task_submit"],
    "permissions": {
      "allow": ["/workspace/drama-bench/**"],
      "deny": ["/workspace/other-plugins/**"]
    }
  }
}
```

> **说明**: `agent_config` 是对 [manifest-schema.json](contracts/manifest-schema.json) 的扩展。插件声明自己的 Agent 后，PluginRegistry 在注册插件时同步创建对应的 SubAgent 实例。插件前端通过 `@shared/agent.ts` 与自己的 SubAgent 通信。

### 2.3 Agent 通信层设计

**架构**：`PluginRegistry → AgentManager`（管理 DeepAgents 实例生命周期 + broadcast channel 推事件 + 复用 SqlitePool 做 Checkpoint）；前端通过 `@shared/agent.ts`（`invoke('send_message', ...)` + `subscribe(pluginId, onEvent)` + `useAgent` hook）通信；事件流 `agent:thinking → agent:text → agent:tool_call → agent:tool_result → agent:turn_done`。

**通信路径**:

| 方向 | 方式 | 说明 |
|------|------|------|
| 前端 → Agent | Tauri `invoke('send_message', ...)` | 发送用户消息到指定插件的 SubAgent |
| Agent → 前端 | SSE stream (EventSource) | 实时推送 5 类事件 |
| Agent 内部 | Python sidecar 进程 | DeepAgents 独立 Python 进程，通过 HTTP localhost + SSE 与 Rust 后端通信 |
| Agent ↔ 数据库 | SQLite (SqliteSaver) | 复用项目已有的 SQLite 连接池做 Checkpoint 持久化 |

### 2.4 编排层的知识沉淀（AGENTS.md + Rules + Skills）

**职责**：让 AI（DeepAgents + 插件 SubAgent）清楚知道平台有什么、怎么用、什么不能做。仅靠代码约束不够，必须把知识显式写入规则文件。

**三层知识结构**：

| 层 | 物理位置 | 内容 | 大小 | 加载时机 |
|----|---------|------|------|---------|
| **AGENTS.md**（项目级） | `/AGENTS.md` | 平台能力清单 / 模块依赖 / Gate 速查 / 启停脚本 | ~80 行 | Agent 启动时通过 `memory=["AGENTS.md"]` 加载 |
| **Rules**（约束级） | `.trae/rules/*.md` | 不可违反的硬约束（沙箱/Key/数据访问）+ 阶段门禁 | 各 1 文件 | DeepAgents HarnessProfile 注入 system_prompt_suffix |
| **Skills**（领域级） | `.trae/skills/{name}/SKILL.md` | 特定主题的程序性知识（如何扫描资产、如何调 AI 网关、如何提交任务） | 每个 ~50 行（L1） | 按需渐进加载 L1→L2→L3 |

**为什么必须显式沉淀**：

```
没有知识沉淀的 agent → 不知道 ai_services 网关存在 → 直接持有 API Key 违反沙箱
                    → 不知道 task_queue 异步约束 → 同步阻塞 LLM 调用 → SSE 管道不工作
                    → 不知道有什么工具可用 → 重复造轮子或错误使用工具
```

**约束（硬规则）**：

1. **沙箱原则**：Agent **禁止**直接访问 SQLite / 真实文件系统 / API Key。所有调用必须经 REST API（平台能力层提供的端点）。
2. **异步原则**：>5s 的操作必须入队（task_queue），不能阻塞 Agent 主循环。
3. **HITL 原则**：写操作必须 `permissions[].mode="interrupt"`，需用户确认才能继续。
4. **Skills 隔离**：每个 Skill 的 L1+YAML frontmatter 必须 < 200 tokens，确保 L1 注册不过载主 context。
5. **SubAgent 上限**：主 Agent 下挂 SubAgent 不超过 5 个（超过 5 个 LLM 委派决策性能急剧下降）。

**核心决策**：

| ADR | 决策 | 说明 |
|-----|------|------|
| **ADR-018** | 采用 DeepAgents 作为 Agent 框架 | `create_deep_agent()` + SubAgent 模式；替代方案为自研 Agent 循环（如 REASONIX）或 LangGraph 手工搭建；理由：上下文隔离、Skills 渐进加载、Checkpoint 持久化开箱即用 |
| — | Python sidecar 通信方案 | DeepAgents 运行在独立 Python 进程，通过 HTTP localhost + SSE 与 Rust 后端通信；替代方案为 Rust FFI（PyO3），评估中 |
| — | 编排层作为独立的架构层 | 不与应用层合并；原因是编排的是"已有能力"而非"业务功能"，知识沉淀量级不同 |

### 2.5 编排层与项目 Agent 体系的关系（开发期）

> **说明**：本节澄清一个易混淆点——`/AGENTS.md` 与 `.codebuddy/agents/` 是**开发期工程体系**（让 AI 在 IDE 中帮我们开发的功能模块），与第 §2.1~2.4 描述的**运行时编排层**（用户运行 App 时使用的 Agent 能力）虽然有概念同源性，但职责不同。

| Agent | 文件 | 职责 | 流水线 | 状态 |
|-------|------|------|--------|:--:|
| **implementer** | `implementer.md` | 代码实现：按 tasks.md 逐任务执行 TDD 循环 | implement → verify → report | 🟢 |
| **planner** | `planner.md` | 方案设计：proposal → spec → contract → design → tasks | plan → contracts → design → tasks | 🟢 |
| **reviewer** | `reviewer.md` | 代码审查：implementer 量化汇报 + contracts/ 对齐验证 | review → acceptance-scorecard | 🟢 |
| **doc-updater** | `doc-updater.md` | 文档同步：文档版本对齐 + Cockpit 维护 + prototypes/回流 + 索引重建 | update → verify → completion-report | 🟢 |
| **bug-triage** | `bug-triage.md` | Bug 诊断：诊断包解析 → 编号 → 复现 → 截图 → 根因分析 → 结构化报告 | 5 步流水线（diagnostic/bugs/ 目录） | 🟢 |

> **AGENTS.md**: 项目根目录 `AGENTS.md` 注册所有 agent 的委派场景和不可委派边界。

---

## 3. UI 布局

> **决策依据**: ADR-019 参考 REASONIX 7 分区方案；ADR-020 状态管理 5 Store 拆分；ADR-021 OKLCH 暗色优先 + 工业克制风格。  
> **参考来源**: [REASONIX 综合集成报告](references/REASONIX/comprehensive-integration-report.md) §4  
> **当前形态**: ActivityBar 垂直导航 + Workbench 多模块布局（ActivityBar + TitleBar + Sidebar + WorkbenchArea + RightPanel + BottomPanel + StatusBar），26-ui-redesign 完成全局 UI 翻新。
> 
> **2026-07-21 (26-ui-redesign)**: ActivityBar 图标导航替代 TitleBar 模块标签；Sidebar 树形目录实现；RightPanel 属性面板全新实现；设计 Token 从 OKLCH 迁移到 Tailwind v4 @theme CSS 变量；Tasks/Tags/AI-Services 模块从 C 级占位升级为 B 级完整 UI；全局字体 Inter + JetBrains Mono。

AIGC Media Hub 的 UI 布局借鉴 REASONIX 的分区方法论与设计 Token 体系，适配 AIGC 资产管理场景。核心原则：**分区独立订阅、暗色优先、工业克制、内联交互**。

### 3.1 目标 7 分区布局方案

```
┌──┬───────────────────────────────────────────────────────────────────────────────┐
│Ａ│ TitleBar                                                        [─] [□] [×] │
│ｃ│ [🔍 Ctrl+K 搜索资产...]                                     [右侧窗口控件]      │
│ｔ├──────────┬────────────────────────┬────────────────────┬──────────────────────┤
│ｉ│Sidebar   │  WorkbenchArea        │  RightPanel        │                      │
│ｖ│(256px)   │  ┌──────────────────┐ │  (384px)           │                      │
│ｉ│          │  │WorkbenchTabBar   │ │                    │                      │
│ｔ│ [📂资源] │  │[🏠资产] [任务详情]│ │  📋 属性            │                      │
│ｙ│ [🔍筛选] │  ├──────────────────┤ │  ───────────       │                      │
│Ｂ│          │  │                  │ │  文件名: gen_01    │                      │
│ａ│ 📂 本地   │  │   模块内容区域    │ │  尺寸: 1024×1024  │                      │
│ｒ│  ├ 📁角色 │  │   (TabPane)     │ │  格式: PNG        │                      │
│  │  │ ├ gen01│  │                  │ │  大小: 2.3MB     │                      │
│  │  │ └ gen02│  │  资产卡片网格     │ │                    │                      │
│  │  ├ 📁场景 │  │  或其他模块视图   │ │  🏷 标签            │                      │
│  │  └ 📁风格 │  │                  │ │  [角色:主角] [场景]│                      │
│  │          │  └──────────────────┘ │                    │                      │
│  │ 📂 SFTP  │                       │  🤖 AI 元数据       │                      │
│  │ + 挂载   │  [空状态]             │  Model: SD XL       │                      │
│  └──────────┴────────────────────────┴────────────────────┴──────────────────────┤
│ BottomPanel (可折叠)                                            [∧ 折叠]         │
│ [📋任务队列] [📊日志] [⚠问题]                                                │
│ ┌─────────────────────────────────────────────────────────────────────────────┐ │
│ │  17:01:23 INFO  扫描完成: 发现 1247 个资产                                  │ │
│ │  17:00:45  OK   模型 SD XL 加载成功                                         │ │
│ └─────────────────────────────────────────────────────────────────────────────┘ │
├──────────────────────────────────────────────────────────────────────────────────┤
│ StatusBar                                                                        │
│ 🟢 已连接 │ 资产 1,247 │ DeepSeek-V3 │ 任务队列 2/5 │ Ln 12                      │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 六分区对照表（post-26-ui-redesign）

| 分区 | 宽度/高度 | 职责 | 对应组件 |
|------|----------|------|----------|
| **ActivityBar** | 48px 全高 | 模块切换图标导航 + 竖条激活指示器 | `ActivityBar.tsx` |
| **TitleBar** | 全宽 44px | 搜索框 + 窗口控制 | `TitleBar.tsx` |
| **Sidebar** | 256px（可折叠） | 模块侧边栏（资源浏览器/筛选/维度树等），多 Tab 切换 | `Sidebar.tsx` + `SidebarContent.tsx` + `SidebarHeader.tsx` + `SidebarTabBar.tsx` |
| **WorkbenchArea** | flex | 模块主内容区（TabPane），含 WorkbenchTabBar 标签页 | `WorkbenchArea.tsx` + `WorkbenchTabBar.tsx` |
| **RightPanel** | 384px（可折叠） | 属性/详情面板（资产详情/任务详情/标签详情/Provider 配置等），随模块切换 | `RightPanel.tsx` |
| **BottomPanel** | 200px（可折叠） | 任务队列/日志/问题（三 Tab）+ 终端/输出（预留） | `BottomPanel.tsx` + `BottomPanelContent.tsx` + `BottomPanelTabBar.tsx` |
| **StatusBar** | 全宽 28px | 连接状态、资产数、当前模型、队列状态 | `StatusBar.tsx` |

### 3.3 设计 Token — Tailwind v4 @theme 语义体系（post-26-ui-redesign）

采纳 Tailwind v4 `@theme` 块作为设计 Token 载体，从 OKLCH 原始变量迁移到语义化 Token 体系。核心原则：
- **暗色默认**：创作者长时间盯屏幕，暗色减少眼疲劳（基底 `#0B0E14`）
- **面板层次靠背景色**：`background → card → sidebar → muted → elevated → subtle` 六级递进
- **单色 Lucide 图标**：依赖 `lucide-react`，标签可半彩色区分维度

**核心语义 Token**（定义在 `src/index.css` `@theme` 块）：
- 背景层级: `--color-background: #0B0E14`, `--color-card: #11151C`, `--color-sidebar: #0F1218`, `--color-muted: #161B24`
- 表面变体: `--color-elevated: #191E28`, `--color-subtle: #1E2430`, `--color-hover: rgba(255,255,255,0.04)`, `--color-active: rgba(255,255,255,0.06)`
- 边框: `--color-border: #1E2430`, `--color-border-subtle: #161B24`, `--color-border-strong: #2A3140`
- 状态色: `--color-state-success: #22C55E`, `--color-state-warning: #F59E0B`, `--color-state-error: #EF4444`, `--color-state-info: #3B82F6`
- Primary: `--color-primary: #8B5CF6`, `--color-primary-hover: #A78BFA`, `--color-primary-muted: rgba(139,92,246,0.15)`
- 字体: `--font-sans: 'Inter'`, `--font-mono: 'JetBrains Mono'`

**组件引用规则**: 所有颜色必须走 Tailwind 语义类（`bg-background`, `text-muted-foreground`, `border-border`），禁止在 JSX 中硬编码色值。

### 3.4 状态管理 — Zustand Store 体系（post-26-ui-redesign）

采用 Zustand 5 + React Query 拆分策略，避免交叉重渲染：

| Store | 职责 | 关键字段 | 技术 |
|-------|------|----------|------|
| `layoutStore.ts` | 工作台几何状态 + 面板可控性 | `sidebarOpen` / `rightPanelOpen` / `bottomPanelOpen` / `bottomPanelHeight` / `sidebarWidth` / `rightPanelWidth` / `sidebarTabs` / `rightPanelComponent` | Zustand (persist) |
| `moduleRegistryStore.ts` | 模块注册与路由 | `modules: Map<id, ModuleDef>` / `activeModuleId` / `openTabIds` / `activeTabId` | Zustand |
| `useAiServiceStore.ts` | AI 服务 Provider 管理（26 新建） | Provider 列表 / 状态 / 密钥管理 | Zustand |
| `useTagStore.ts` | 标签维度与标签数据（26 新建） | 维度树 / 标签列表 / 自动规则 | Zustand |
| `useTaskStore.ts` | 任务队列数据（26 新建） | 任务列表 / SSE 进度 / 筛选/排序 | Zustand |
| `usePluginStore.ts` | 插件启用/禁用状态 | 插件列表 / 启用状态 | Zustand |
| `useAppConfigStore.ts` | 应用级配置（主题/字体/模块开关） | 主题 / 字体 / 业务设置 | Zustand (persist → localStorage) |
| `useAssetStore.ts` | 资产列表/扫描状态 | 资产缓存 / 扫描进度 | Zustand + React Query |
| `useModelStore.ts` | 模型管理数据 | 模型列表 / 评分 / 依赖 | Zustand + React Query |
| `useDiagnosticStore.ts` | 诊断数据与健康检查 | 健康项 / 指标 / 历史 | Zustand + React Query |

### 3.5 关键决策

| ADR | 决策 | 说明 |
|-----|------|------|
| **ADR-019** | UI 布局 ActivityBar 垂直导航 + 6 分区方案 | ActivityBar(48px) \| Sidebar(256px) \| WorkbenchArea \| RightPanel(384px) \| BottomPanel(200px) \| TitleBar(44px) \| StatusBar(28px)；模块通过 module-registry.tsx 注册，ActivityBar 图标切换模块，Sidebar 随模块 Tab 切换 |
| **ADR-020** | 状态管理 10 Store 拆分策略 | layoutStore / moduleRegistryStore / useAiServiceStore / useTagStore / useTaskStore / usePluginStore / useAppConfigStore / useAssetStore / useModelStore / useDiagnosticStore；理由：避免交叉重渲染，精确订阅 |
| **ADR-021** | 设计 Token 采用 Tailwind v4 @theme 语义体系 | 从 REASONIX OKLCH 迁移到 @theme CSS 变量，32 个 Token（背景 6 + 表面 4 + 边框 3 + 状态 4 + Primary 3 + 字体 2 + 其他），26-ui-redesign 执行 |

---

## 4. 核心模块职责边界

### 4.1 插件系统（平台核心第零模块）

> **核心决策**：插件体系不是 Phase 2 的功能，而是平台基因的一部分 — 平台启动时扫描 `src/plugins/` → 解析 `manifest.json` → 写入 `plugin_registry` 表 → 用户启用后注册路由/侧边栏/标签维度；运行时通过 `src/shared/` 唯一入口通信（沙箱原则详见 [adr.md](adr.md)）。

**职责**: 管理所有 AIGC 应用插件的生命周期（扫描 → 注册 → 启用 → 路由挂载 → 事件通知），提供插件与平台之间的通信桥梁。

**设计模式**:
- **注册表模式 (Registry Pattern)**: `PluginRegistry` 维护所有已注册插件
- **观察者模式**: 任务/资产事件通过 broadcast channel 推送给插件回调
- **策略模式**: 不同插件加载方式 (内联组件 / lazy import) 可替换

**关键边界**:

| 边界 | 插件可以 | 插件不可以 |
|------|----------|------------|
| 数据访问 | 通过 SDK 调用 REST API | 直接访问 SQLite 数据库 |
| 文件系统 | 读写自身插件目录 | 访问其他插件或平台核心文件 |
| AI 调用 | 通过任务队列提交任务 | 直接持有 Provider API Key |
| 标签 | CRUD 自己维度的标签 | 修改其他插件标签维度定义 |

详细 manifest schema 参见 [manifest-schema.json](contracts/manifest-schema.json)。

---

### 4.2 平台共享模块 (`src/shared/`) + 诊断反馈 (`src/support/`)

**职责**: 插件与平台通信的**唯一入口**。这是项目内的共享代码目录，不是外部发布的包。插件通过 TypeScript path alias (`@shared/*`) 引用，源代码直接 `import { useAssets } from '@shared/hooks/useAssets'`。

**组成**:
- `src/shared/api-client.ts` — HTTP 客户端（fetch 封装 + X-Plugin-ID 自动附加 + onApiError 回调注入）
- `src/shared/events.ts` — 事件总线（基于 CustomEvent，插件订阅任务/资产事件）
- `src/shared/hooks/` — useAssets / useTasks / useTags / useHealth / usePlugins
- `src/shared/components/` — AssetPicker / TagSelector / TaskProgressCard 等可复用 UI
- `src/shared/types/` — 与后端 DTO 对齐的前端类型镜像
- `src/support/feedback*.ts` — 07-diagnostic-feedback（环形缓冲 + 错误归一化 + 全局捕获）
- `src/components/ErrorBoundary.tsx` — 路由级 + 全局兜底

**设计模式**:
- **门面模式**: `api-client.ts` 封装所有 HTTP 请求的通用逻辑
- **观察者模式**: `events.ts` 基于浏览器 CustomEvent，插件通过 `addEventListener` 订阅

**tsconfig.json 路径别名**:
```json
{ "compilerOptions": { "paths": { "@shared/*": ["./src/shared/*"] } } }
```

---

### 4.3 核心模块概览

各模块详细设计见 `modules/` 子目录。此处仅做架构级索引，标注核心业务流。

| 编号 | 模块 | 文档 | 核心业务流 |
|------|------|------|------------|
| 03-01 | 插件系统 | — | 详见 §4.1：扫描→注册→启用→路由挂载→事件通知 |
| 01-03 | 资产管理 | [01-03-asset-management.md](modules/01-03-asset-management.md) | 挂载存储→扫描文件→提取元数据/缩略图→写入 assets/aigc_meta→SSE 进度推送；[ADDITIVE 03] 含默认挂载点保护（is_default 字段 + 启动自动创建 + 不可删除）；[26-ui-redesign] AssetDetailRightPanel + AssetCard Badge + Sidebar 增强 | ✅ 已完成 (01-03-asset-management 4.71/5.0 A级 + 25-asset-deduplication 4.43/5.0 B级 + 26-ui-redesign 前端增强) |
| 01-01 | AI 服务配置 | [01-01-ai-services.md](modules/01-01-ai-services.md) | 配置 OpenAI 兼容端点→加密存储 API Key→Key 轮询策略→模型自动发现→供任务队列消费；[26-ui-redesign] ProviderListSidebar + KeyManagementSidebar + ProviderDetailPanel 完整 UI（B 级） | 🟢 前端 UI 已完成（26-ui-redesign），后端待 01-01-ai-services |
| 00-05 | 任务队列 | [00-05-task-queue.md](modules/00-05-task-queue.md) | 插件提交→入队→Worker 消费→状态变更 SSE 广播→完成/失败→产出自动入库；[26-ui-redesign] CategoryListSidebar + FilterSidebar + TaskDetailPanel 完整 UI（B 级） | 🟢 前端 UI 已完成（26-ui-redesign），后端待 00-05-task-queue |
| 01-02 | 标签系统 | [01-02-tag-system.md](modules/01-02-tag-system.md) | 平台预置 system 维度 + 插件注册 app:{id} 维度→多维打标（手动/自动/AI）→筛选资产；[26-ui-redesign] DimensionTreeSidebar + AutoRulesSidebar + TagDetailPanel 完整 UI（B 级） | 🟢 前端 UI 已完成（26-ui-redesign），后端待 01-02-tag-system |
| 00-00 | 共享模块 | — | 详见 §4.2：@shared/ 作为插件唯一入口，api-client + hooks + events 事件总线 |
| 03-04 | AIGC 能力集成 | [03-04-aigc-capabilities.md](modules/03-04-aigc-capabilities.md) | 能力枚举(Chat/Image/TTS/ASR/Vision/Embedding)→端点路由→输出适配→任务队列执行 |
| 03-03 | ComfyUI 集成 | [03-03-comfyui.md](modules/03-03-comfyui.md) | WebSocket 连接→提交工作流→轮询进度→多类型输出解析→自动入库 |
| 00-03 | 诊断问题 API | [00-03-diagnostic.md](modules/00-03-diagnostic.md) | emit 公共 API + 4 端点（list/delete/clear/export ZIP）+ diagnostic_issues 表（提供方→消费方 UI）；[26-ui-redesign] DiagnosticSidebar + DiagnosticDetailPanel 独立模块 UI（B 级） | 🟢 已实现 (00-03-diagnostic-issues-api 4.43/5.0 APPROVE + 26-ui-redesign 前端增强) |
| 03-02 | 模型管理 | [03-02-model-management.md](modules/03-02-model-management.md) | 跨盘符索引→BLAKE3/SHA256 双路径 hash→7 维度评分→依赖图→智能推荐→冷热分层→Civitai 下载；[26-ui-redesign] ModelDetailRightPanel + ModelSidebar 增强 | 📐 Plan 完成 + 🟢 前端 UI 增强（26-ui-redesign） |
| 03-06 | 问题面板 | [03-06-bottom-panel-problems.md](modules/03-06-bottom-panel-problems.md) | BottomPanel Problems Tab — 4 端点消费（list/delete/clear/export）+ 级别 emoji + 多选 + Zustand 持久化筛选 + 30s React Query 轮询 + StatusBar 联动（消费 00-03-diagnostic 端点，零后端/零 schema）| ✅ 已完成（Review 4.34/5.0 APPROVE, 2026-07-12） |
| 03-06 | 任务队列面板 | [03-06-bottom-panel-queue.md](modules/03-06-bottom-panel-queue.md) (新建 2026-07-12) | BottomPanel Queue Tab — 5 必需 + 3 可选 API 端点消费（fetch/cancel/retry/pause/batchPause/deleteCompleted/getTask）+ 8 SSE 事件 + 乐观更新 + Zustand 业务态（Map<id,Task>）+ 偏好态（排序持久化）+ StatusBar 联动（消费 00-05-task-queue 端点，零后端/零 schema）| ✅ 已实现 (批次 A, **Review APPROVE 4.27/5.0**, commit 93b7268, 2026-07-12, 20/20 [NOW] 任务 + 76 测试新增 + L1 编译门 0 errors + tsconfig.json paths 同步 F1 修复 + 4 [BLOCKED-05] 任务等 00-05 Accept) |
| 03-05 | 队列平台（多模块基座）| [03-05-queue-platform](modules/03-05-queue-platform.md) | BottomPanel Queue Tab 多模块升级 — `GenericTask<TaskKind,TaskPayload>` 联合类型（4 Kind 判别）+ 32 SSE 事件命名空间（task.* / model.* / asset.* / diagnostic.* + EVENT_ALIAS 桥接）+ `useTaskPlatformStore` 17 actions（11 沿用 + 6 跨 module）+ `TaskPlatformView` 3 视图模式（grouped/switcher/mixed）+ 持久化 v1→v2 迁移 + 03-02/00-03/01-03 接入示例；项目级标准见 [standards/queue-integration.md](standards/queue-integration.md) 5 段必含 | ✅ **Accept 4.04/5.00 CONDITIONAL PASS**（2026-07-13，22 [NOW] 任务 100% + 178/178 单元测试 + 0 硬门禁触发 + 16 章节 DRIFT 100% 对齐 + 78% 复用 16 archive，**6 已知遗留 V1 阶段补**）|
| 01-03 | 资产去重 | [01-03-asset-management.md](modules/01-03-asset-management.md) §25 增量 | 基于 SHA256 `file_hash` 分组去重：3 端点（GET /duplicates + POST /dedupe + GET /assets?duplicates_only）+ `dedupe_lock` try_lock 与扫描互斥 + 单事务整批 + 缩略图 best-effort 清理 + 跨盘保护 + 3 策略（keep_newest/oldest/all）| 🟢 **Code 阶段完成**（2026-07-19，Phase A 后端 2.0d + Phase B 前端 1.8d + Phase C E2E+DocSync 0.5d = 4.3d；12 contract + 8 unit + 5 E2E 场景骨架 + 38 截图代码；待 dev-service 启动后跑通 E2E）|

### 4.4 模块间依赖关系（四层单向依赖流）

**自上而下单向流**：

> 依赖方向约束详见 [adr.md](adr.md)（禁止反向依赖）

```
                ┌──────────────────────────────────┐
                │   应用层 (Application)            │
                │   03-01. 插件注册表（manifest 扫描→│
                │     路由挂载→agent_config 绑定→   │
                │     SubAgent 实例创建）           │
                └─────────────┬────────────────────┘
                              ↑ 消费
                ┌─────────────┴────────────────────┐
                │   编排层 (Orchestration)          │
                │   02-01. DeepAgents-Infra        │
                │   Agent 工厂 / SubAgent 注册表   │
                │   Skills 渐进加载 / Checkpointer │
                │   rules + AGENTS.md 注入         │
                └─────────────┬────────────────────┘
                              ↑ 工具调用（包装为 LangChain Tool）
                ┌─────────────┴────────────────────┐
                │   平台能力层 (Platform)           │
                │   01-01. AI 服务网关             │
                │   01-02. 标签系统                │
                │   01-03. 资产管理                │
                │   03-02. 模型管理                │
                │   03-03. ComfyUI 集成            │
                │   03-04. AIGC 能力               │
                └─────────────┬────────────────────┘
                              ↑ 依赖基础设施
                ┌─────────────┴────────────────────┐
                │   基座层 (Foundation)             │
                │   00-01. foundation              │
                │   00-02. AppShell (Workbench)    │
                │   00-03. Diagnostic (日志/诊断)  │
                │   00-04. System-Settings         │
                │   00-05. Task-Queue (异步/SSE)   │
                │   @shared/ (唯一跨界入口)        │
                └──────────────────────────────────┘
```

**关键约束**：

1. **禁止反向依赖**：应用层不定义平台工具，编排层不实现业务功能，平台层不绕过基石层。
2. **所有跨界访问走 @shared/ 门面**：见 [§4.2 平台共享模块](#42-平台共享模块-shared--诊断反馈-support)。
3. **编排层的工具源**：02-01（编排层）只能调用 01-01/01-02/01-03/03-02/03-03/03-04 暴露的 REST/SSE 端点，不能直接 import 内部模块。
4. **SubAgent → 平台工具**：每个 SubAgent 持有自己的 tools 子集，定义于 `manifest.agent_config`。
5. **Agent 沙箱**：见 [§2.4 编排层硬规则](#24-编排层的知识沉淀agentsmd--rules--skills)。

**模块编号说明**：编号为实现次序（同 scaffold-roadmap），层级为依赖位置。同一层内模块可平级依赖。

### 4.5 跨模块通信方式

| 方向 | 方式 | 说明 |
|------|------|------|
| 前端 → Rust 后端 | HTTP REST (fetch) | CRUD 操作 |
| Rust 后端 → 前端 | SSE (EventSource) | 扫描进度、任务进度 |
| Rust 后端 → 前端（插件） | CustomEvent (events.ts) | 插件专属事件 |
| Rust 模块间 | 直接调用 + broadcast channel | 同步数据库操作、异步事件广播 |
| 前端模块间（平台 ↔ 插件） | @shared/ 共享模块 | 通过 API client + hooks |
| 插件间 | 无直接通信 | 插件隔离原则 |
| 前端 → Agent | Tauri invoke | 发送消息到指定插件 SubAgent |
| Agent → 前端 | SSE stream (EventSource) | Agent 事件流（thinking/text/tool_call/tool_result/turn_done） |
| Agent ↔ 后端 | HTTP localhost + SSE | Python sidecar 进程通过 HTTP 与 Rust AgentManager 通信 |
| ApiClient → feedbackNotifier | `onApiError` 回调注入 | `main.tsx` 启动时注入 `reportApiError`；零循环依赖（ApiClient 不 import feedback 模块） |
| ErrorBoundary / window.onerror → feedbackNotifier | 直接函数调用 | `reportReactError()` / `reportUnhandledRejection()` → toast + 环形缓冲 |
| 用户 → 诊断包 | `navigator.clipboard.writeText()` | 用户点击"复制诊断"→ `buildFeedbackBundle()` → `serializeBundleToText()` → 剪贴板 |
| useAppConfigStore → 业务模块订阅者 | `window.dispatchEvent('app-config:change')` + Zustand `subscribe` | 主题/业务模块开关变更通知；业务模块通过 `useAppConfigStore.subscribeSetting(id, cb)` 精确订阅 |
| 业务模块 → useAppConfigStore | `registerContribution(c)` / `unregisterContribution(moduleId)` | 业务模块通过协议贡献设置项；invocation 在应用启动时或模块 lazy mount 时 |
| 跨标签页 → useAppConfigStore | `window.addEventListener('storage', ...)` | 监听 `localStorage['aigc-app-config-v1']` 变化，4 边界：正常 / null / 非法 JSON / 不匹配 key |

### 4.6 架构级章节索引

以下章节属于架构顶层设计，不归入具体模块：

| 章节 | 内容 | 关键决策 |
|------|------|----------|
| §2 Agent 层 | 主 Agent + SubAgent 两级架构、插件 Agent 融合、通信层设计 | ADR-018 (DeepAgents) |
| §3 UI 布局 | 6 分区布局（ActivityBar + Sidebar + WorkbenchArea + RightPanel + BottomPanel + StatusBar）、Tailwind v4 @theme 设计 Token、**10 Store 状态管理** | ADR-019~021 |

---

## 5. 设计模式映射表（更新版）

| 模块 | 场景 | 使用模式 |
|------|------|----------|
| 插件系统 | 插件生命周期管理 | **注册表模式** |
| 插件系统 | 不同加载方式 | **策略模式** |
| 共享模块 | 统一API入口 | **门面模式** |
| 共享模块 | 插件事件通知 | **观察者模式** |
| 文件系统抽象层 | 多存储后端 | **策略模式** + **适配器模式** |
| 资产管理 | 多资产类型元数据提取 | **注册表模式** |
| 资产管理 | SSE进度推送 | **观察者模式** |
| 标签系统 | 层次化分类树 | **组合模式** |
| 标签系统 | 标签实例共享 | **享元模式** |
| AI服务 | 端点管理 + Key轮询 | **工厂方法** + **策略模式** |
| 任务队列 | 任务状态生命周期 | **状态模式** |
| 任务队列 | SSE广播+事件回调 | **观察者模式** |
| 任务队列 | 任务对象 | **命令模式** |
| AIGC元数据 | 与资产1:1绑定 | **值对象** |
| 模型管理 | 7 子 service 聚合 | **门面模式** |
| 模型管理 | BLAKE3/SHA256 双路径降级 | **策略模式** |
| 模型管理 | 可取消扫描操作 | **命令模式** |
| 模型管理 | 模型 lifecycle_state | **状态模式** |
| 平台事件 | 插件回调 | **发布-订阅** |
| 平台事件 | 外部AI API隔离 | **防腐层** |
| Agent 层 | SubAgent 上下文隔离 | **委派模式** + **策略模式** |
| Agent 层 | 会话状态持久化 | **备忘录模式** (Checkpointer) |
| Agent 层 | Agent 事件流推送 | **观察者模式** (SSE stream) |
| UI 布局 | 分区独立订阅 | **观察者模式** (Zustand selector) |
| UI 布局 | DOM 缓存 + LRU 淘汰 | **缓存模式** |
| UI 布局 | 设计 Token 变量化 | **策略模式** (OKLCH 主题切换) |

---

## 6. 暂不包含的模块（明确排除）

| 模块 | 原因 | 处理 |
|------|------|------|
| 本地模型库管理 | 功能零散，非平台核心 | 后续由 ComfyUI 插件整合 |
| 用户认证 | MVP为单用户桌面应用 | Plugin Registry 预留 user_id 字段 |
| ONNX本地推理 | Rust ONNX生态不成熟 | Phase 4 |
| 插件市场/商店 | 需要平台成熟后再建 | Phase 3 |

**当前架构关键决策**：5 大模式（注册表/观察者/策略/门面/分层隔离） + 模块依赖单向流 + Workbench 7 分区布局（参考 `standards/module-integration.md` v1.2 接入标准）。
