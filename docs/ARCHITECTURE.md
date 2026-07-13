# AIGC Media Hub v3 — 模块布局全景图

> **版本**: v3.0.0-alpha.27
> **日期**: 2026-07-12
> **核心理念**: 平台是壳（资产/AI路由/任务队列/标签体系），插件是肉（剧本创作台/视频编辑/无限画布/...），零侵入扩展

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
| Phase 5: Plan | 15 | 🟢 Plan |
| Phase 5.5 / 7.5: DOC SYNC | 12 + 18 + 15 + 20 + 21 | 🟢 合并执行中 |
| Phase 5.6: Closure-Define | 15 + 21 | ✅ closure-checklist |
| Phase 6: Implement | 09（等待）+ 15（临界） | 🟡 准备就绪 |
| Phase 7: Review | 02 / 03 / 10 / 12 / 18 / 19 / **21** | ✅ APPROVE |
| Phase 7.5: DOC SYNC #2 | **21** | ✅ 5 持久化文档 + 1 模块 §实施状态 + 索引重建 |
| Phase 8: Accept | 02 / 03 / 10 / 12 / 18 / 19 / **21** | ✅ Accept |
| Phase 9: Archive | 02 / 03 / 10 / 12 / 15 / 18 / 19 / **21** | 📦 已归档 11 个 |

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

## 2. Agent 层

> **决策依据**: ADR-018 采用 DeepAgents 作为 Agent 框架。  
> **参考来源**: [REASONIX 综合集成报告](references/REASONIX/comprehensive-integration-report.md) §3

AIGC Media Hub v3 引入 AI Agent 能力，让用户通过自然语言与资产管理、任务提交、标签操作、插件调用进行交互。Agent 层是平台核心与 AI 对话之间的桥梁，设计上遵循"主 Agent 协调 + 插件专属 SubAgent"的两级架构。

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

### 2.4 关键决策

| ADR | 决策 | 说明 |
|-----|------|------|
| **ADR-018** | 采用 DeepAgents 作为 Agent 框架 | `create_deep_agent()` + SubAgent 模式；替代方案为自研 Agent 循环（如 REASONIX）或 LangGraph 手工搭建；理由：上下文隔离、Skills 渐进加载、Checkpoint 持久化开箱即用 |
| — | Python sidecar 通信方案 | DeepAgents 运行在独立 Python 进程，通过 HTTP localhost + SSE 与 Rust 后端通信；替代方案为 Rust FFI（PyO3），评估中 |

### 2.5 CodeBuddy Agent 清单（`.codebuddy/agents/`）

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
> **当前形态**: AppShell 布局（TitleBar + Sidebar + 主内容区 + StatusBar），7 分区方案渐进演进。

AIGC Media Hub 的 UI 布局借鉴 REASONIX 的分区方法论与设计 Token 体系，适配 AIGC 资产管理场景。核心原则：**分区独立订阅、暗色优先、工业克制、内联交互**。

### 3.1 目标 7 分区布局方案

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ TitleBar                                                           [─] [□] [×]│
│ [🏠资产] [🤖AI服务] [📋任务] [🏷标签] [🔌插件] [⚙设置]        [DeepSeek-V3 ▼] │
├──────────┬────────────────────────┬────────────────────┬──────────────────────┤
│AssetPanel│   PreviewPanel (flex)  │  AgentPanel (320px)│  DetailPanel (260px) │
│(260px)   │                        │                    │                      │
│          │                        │ [💬 Chat] [📋Todo] │ [📋属性][🏷标签][🤖AI]  │
│ 🔍 搜索   │  ┌──────────────────┐ │                    │                      │
│ ──────── │  │                  │ │ ────────────────── │  📋 文件属性           │
│          │  │                  │ │                    │  文件名: gen_001.png   │
│ 📂 本地存储│  │   资产预览区域    │ │ Agent 正在分析...   │  尺寸: 1024×1024      │
│  ├ 📁角色 │  │   (图片/视频/3D) │ │                    │  格式: PNG            │
│  │ ├ gen01│  │                  │ │ 这张图使用了       │  大小: 2.3MB          │
│  │ └ gen02│  └──────────────────┘ │ SD XL 模型,        │                       │
│  ├ 📁场景 │                        │ prompt 是...       │  🏷 标签              │
│  └ 📁风格 │  [←] [→] [↻] [🔍]    │                    │  [角色:主角] [场景:城市]│
│          │                        │ ────────────────── │  [风格:赛博朋克]       │
│ 📂 SFTP  │                        │ @agent 分析这张图  │                       │
│ ──────── │                        │ [输入...]    [发送] │  🤖 AI 元数据          │
│ + 挂载存储│                        │                    │  Model: SD XL         │
│          │                        │                    │  Seed: 1234567890     │
│          │                        │                    │  Steps: 30            │
├──────────┴────────────────────────┴────────────────────┴──────────────────────┤
│ BottomPanel (可折叠)                                            [∧ 折叠]       │
│ [📋任务队列] [📊进度] [📜日志] [🔍产出]                                          │
│ ┌───────────────────────────────────────────────────────────────────────────┐ │
│ │ 任务ID        │ 类型    │ 状态      │ 进度  │ 模型          │ 创建时间      │ │
│ │ task_001      │ 文生图   │ ✅ 完成   │ 100%  │ SD XL        │ 2分钟前       │ │
│ │ task_002      │ 图生视频 │ 🔄 处理中 │ 67%   │ Wan2.1       │ 5分钟前       │ │
│ │ task_003      │ TTS     │ ⏳ 排队中 │ 0%    │ CosyVoice    │ 10分钟前      │ │
│ └───────────────────────────────────────────────────────────────────────────┘ │
├───────────────────────────────────────────────────────────────────────────────┤
│ StatusBar                                                                     │
│ 🟢 已连接 │ 资产 1,247 │ DeepSeek-V3 │ 任务队列 2/5 │ 缓存 82% │ Ln 12        │
└───────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 七分区对照表

| 分区 | 宽度 | 职责 | 对应组件 |
|------|------|------|----------|
| **TitleBar** | 全宽 44px | 功能模块切换（资产/AI服务/任务/标签/插件/设置）+ 模型选择 | `TitleBar.tsx` |
| **AssetPanel** | 260px | 存储挂载树 + 标签分类筛选 + 搜索 | `AssetPanel.tsx` → `StorageTree.tsx` |
| **PreviewPanel** | flex | 资产预览区域（图片/视频/3D），多 Tab 资产切换 | `AssetPreview.tsx` + `AssetTabBar.tsx` |
| **AgentPanel** | 320px | AI 对话（Chat + Todo Tab）、@asset 引用、/skill 命令 | `AgentChat.tsx` + `AgentComposer.tsx` |
| **DetailPanel** | 260px | 文件属性、标签编辑、AI 元数据（三 Tab） | `DetailPanel.tsx` → `MetadataPanel.tsx` + `TagEditor.tsx` |
| **BottomPanel** | 200px（可折叠） | 任务队列 / 进度 / 日志 / 产出（四 Tab） | `BottomPanel.tsx` → `TaskQueuePanel.tsx` + `TaskProgressPanel.tsx` |
| **StatusBar** | 全宽 28px | 连接状态、资产数、当前模型、队列状态 | `StatusBar.tsx` |

### 3.3 设计 Token — OKLCH 色彩系统 + 暗色优先

采纳 REASONIX 的 OKLCH 色彩系统与"工业克制"风格（ADR-021）。核心原则：
- **暗色默认 + 亮色覆盖**：创作者长时间盯屏幕，暗色减少眼疲劳
- **面板层次靠背景色而非阴影**：`bg → bg-soft → bg-elev → bg-elev-2` 四级递进（OKLCH 260 hue）
- **单色 Lucide 图标**：依赖 `lucide-react`，标签可半彩色区分维度

**核心变量**（OKLCH 格式，hue=260 蓝灰）：`--bg` (0.15) / `--bg-soft` (0.18) / `--bg-elev` (0.22) / `--bg-elev-2` (0.26) / `--fg` (0.90) / `--fg-dim` (0.65) / `--fg-faint` (0.45) / `--accent` (0.65, 0.20) / `--accent-soft` (0.25, 0.10)。

**AIGC 专属扩展**：`--asset-card-bg` / `--tag-chip-bg` (200 hue) / `--task-processing` (220) / `--task-completed` (150 绿) / `--task-failed` (25 红)。

**主题策略**: 3 套主题（Dark / Light / Aubergine），3 级字号缩放（小/标准/大）。

### 3.4 状态管理 — 5 Store 拆分

依据 ADR-020，采用 Zustand 5 + React Query 拆分策略，避免交叉重渲染：

| Store | 职责 | 关键字段 | 技术 |
|-------|------|----------|------|
| `layout.ts` | 纯几何状态 | `assetPanelWidth` / `agentPanelWidth` / `detailPanelWidth` / `bottomPanelHeight` | Zustand |
| `assetCache.ts` | 资产元数据缓存（LRU + DOM 缓存策略）| `entries: Map` / `activeAssetId` / `maxDomTabs: 3` | Zustand |
| `panels.ts` | 面板展开/折叠 + Tab 切换 + TitleBar 模式 | `bottomPanelOpen` / `bottomPanelTab` / `detailPanelTab` / `titleBarMode` | Zustand |
| `assetTabs.ts` | 打开的资产 Tab + 活跃 Tab + 脏标记 | `openAssets[]` / `activeAsset` / `dirtyFlags` / `previewCache` | Zustand |
| `taskStore.ts` | 任务队列数据（SSE 实时更新 + 乐观更新）| 委托给 React Query | `@tanstack/react-query` |

**DOM 缓存策略**: 活跃 Tab `display:block` 完整渲染；后台 Tab（最多 2 个）`display:none` 保留 DOM；冷 Tab（其余）卸载 DOM 保留元数据，切换时重建。

### 3.5 关键决策

| ADR | 决策 | 说明 |
|-----|------|------|
| **ADR-019** | UI 布局参考 REASONIX 7 分区方案 | AssetPanel \| PreviewPanel \| AgentPanel \| DetailPanel \| BottomPanel \| TitleBar \| StatusBar；替代方案为传统两栏（sidebar + content）或单页全屏；理由：同时展示资产、AI 对话、属性，无需切换视图 |
| **ADR-020** | 状态管理 5 Store 拆分策略 | layout / assetCache / panels / assetTabs / taskStore（react-query）；理由：避免交叉重渲染，精确订阅 |
| **ADR-021** | 设计 Token 采用 OKLCH 暗色优先 + 工业克制风格 | 从 REASONIX UI_UX_DESIGN_PURE.md 迁移核心变量，3 套主题（Dark/Light/Aubergine） |

---

## 4. 核心模块职责边界

### 4.1 插件系统（平台核心第零模块）

> **核心决策**：插件体系不是 Phase 2 的功能，而是平台基因的一部分 — 平台启动时扫描 `src/plugins/` → 解析 `manifest.json` → 写入 `plugin_registry` 表 → 用户启用后注册路由/侧边栏/标签维度；运行时通过 `src/shared/` 唯一入口通信，**禁止直接访问 SQLite / 文件系统 / API Key**（沙箱原则）。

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
| 0 | 插件系统 | — | 详见 §4.1：扫描→注册→启用→路由挂载→事件通知 |
| 1 | 资产管理 | [01-asset-management.md](modules/01-asset-management.md) | 挂载存储→扫描文件→提取元数据/缩略图→写入 assets/aigc_meta→SSE 进度推送；[ADDITIVE 03] 含默认挂载点保护（is_default 字段 + 启动自动创建 + 不可删除） | ✅ 已完成 (02-asset-management 4.71/5.0 A级 + 03-default-asset-mount 4.43/5.0 B级，双 change 全部实现) |
| 2 | AI 服务配置 | [02-ai-services.md](modules/02-ai-services.md) | 配置 OpenAI 兼容端点→加密存储 API Key→Key 轮询策略→模型自动发现→供任务队列消费 |
| 3 | 任务队列 | [03-task-queue.md](modules/03-task-queue.md) | 插件提交→入队→Worker 消费→状态变更 SSE 广播→完成/失败→产出自动入库 |
| 4 | 标签系统 | [04-tag-system.md](modules/04-tag-system.md) | 平台预置 system 维度 + 插件注册 app:{id} 维度→多维打标（手动/自动/AI）→筛选资产 |
| 5 | 共享模块 | — | 详见 §4.2：@shared/ 作为插件唯一入口，api-client + hooks + events 事件总线 |
| 6 | AIGC 能力集成 | [06-aigc-capabilities.md](modules/06-aigc-capabilities.md) | 能力枚举(Chat/Image/TTS/ASR/Vision/Embedding)→端点路由→输出适配→任务队列执行 |
| 7 | ComfyUI 集成 | [07-comfyui-integration.md](modules/07-comfyui-integration.md) | WebSocket 连接→提交工作流→轮询进度→多类型输出解析→自动入库 |
| 8 | 诊断问题 API | [08-diagnostic.md](modules/08-diagnostic.md) | emit 公共 API + 4 端点（list/delete/clear/export ZIP）+ diagnostic_issues 表（18 提供方，15 消费方 UI） | 🟢 已实现 (18-diagnostic-issues-api 4.43/5.0 APPROVE) |
| 9 | 模型管理 | [09-model-management.md](modules/09-model-management.md) | 跨盘符索引→BLAKE3/SHA256 双路径 hash→7 维度评分→依赖图→智能推荐→冷热分层→Civitai 下载 | 📐 Plan 完成（35 task，7 capability，~14-19 天） |
| 15 | 问题面板 | [15-bottom-panel-problems.md](modules/15-bottom-panel-problems.md) | BottomPanel Problems Tab — 4 端点消费（list/delete/clear/export）+ 级别 emoji + 多选 + Zustand 持久化筛选 + 30s React Query 轮询 + StatusBar 联动（消费 18 端点，零后端/零 schema）| ✅ 已完成（Review 4.34/5.0 APPROVE, 2026-07-12） |
| 16 | 任务队列面板 | [16-bottom-panel-queue.md](modules/16-bottom-panel-queue.md) (新建 2026-07-12) | BottomPanel Queue Tab — 5 必需 + 3 可选 API 端点消费（fetch/cancel/retry/pause/batchPause/deleteCompleted/getTask）+ 8 SSE 事件 + 乐观更新 + Zustand 业务态（Map<id,Task>）+ 偏好态（排序持久化）+ StatusBar 联动（消费 05-task-queue 端点，零后端/零 schema）| ✅ 已实现 (批次 A, **Review APPROVE 4.27/5.0**, commit 93b7268, 2026-07-12, 20/20 [NOW] 任务 + 76 测试新增 + L1 编译门 0 errors + tsconfig.json paths 同步 F1 修复 + 4 [BLOCKED-05] 任务等 05 Accept) |
| 21 | 队列平台（多模块基座）| [21-queue-platform](modules/21-queue-platform.md) | BottomPanel Queue Tab 多模块升级 — `GenericTask<TaskKind,TaskPayload>` 联合类型（4 Kind 判别）+ 32 SSE 事件命名空间（task.* / model.* / asset.* / diagnostic.* + EVENT_ALIAS 桥接）+ `useTaskPlatformStore` 17 actions（11 沿用 + 6 跨 module）+ `TaskPlatformView` 3 视图模式（grouped/switcher/mixed）+ 持久化 v1→v2 迁移 + 09/18/02 接入示例；项目级标准见 [standards/queue-integration.md](standards/queue-integration.md) 5 段必含 | ✅ **Accept 4.04/5.00 CONDITIONAL PASS**（2026-07-13，22 [NOW] 任务 100% + 178/178 单元测试 + 0 硬门禁触发 + 16 章节 DRIFT 100% 对齐 + 78% 复用 16 archive，**6 已知遗留 V1 阶段补**）|

### 4.4 模块间依赖关系

**单向依赖流**（自上而下，避免循环）：
```
[0. 插件系统]  ← 平台基因（扫描/注册/启用，manifest 解析自动创建标签维度）
       ↓
[4. 标签系统]  ← 多维分类树（scope: system / app:{id} / user）
       ↓
[1. 资产] ←→ [2. AI 服务] ←→ [3. 任务队列]
       │           │              │
       │           └──→ [6. AIGC 能力集成] ←──┘
       │                  │ Capability/端点路由
       ↓                  ↓
[9. 模型管理]      [5. 共享模块 @shared/*]
       ↓
[7. ComfyUI 集成]  ← 通过模型选择 API
```

**关键约束**：模块间只允许单向依赖（无环），所有跨模块访问必须经 `src/shared/` 门面。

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
| §3 UI 布局 | 7 分区布局、OKLCH 设计 Token、**6 Store 状态管理**（layout / workbench / panel / moduleRegistry / **appConfig** / 已废弃的 assetCache） | ADR-019~021 |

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
