---
layer: fact
---

# Reasonix 新布局设计 — 借鉴 Trae IDE + VS Code 理念

> **版本**: v1.0　**日期**: 2026-06-30　**作者**: Layout Revamp Design
> **背景**: 基于用户反馈 + Trae IDE 等现代 AI IDE 最佳实践，对 Reasonix 桌面端进行结构性重新分区。

---

## 目录

1. [新布局整体架构](#1-新布局整体架构)
2. [分区详细设计](#2-分区详细设计)
   - [2.1 TitleBar](#21-titlebar)
   - [2.2 TaskPanel（左侧）](#22-taskpanel左侧)
   - [2.3 AgentChat（中心左 320px）](#23-agentchat中心左-320px)
   - [2.4 Editor（中心右）](#24-editor中心右)
   - [2.5 RightPanel（右侧切换面板 260px）](#25-rightpanel右侧切换面板-260px)
   - [2.6 BottomPanel（底部可折叠）](#26-bottompanel底部可折叠)
   - [2.7 StatusBar](#27-statusbar)
3. [数据流设计](#3-数据流设计)
4. [组件拆分方案](#4-组件拆分方案)
5. [Tab 化会话机制设计](#5-tab-化会话机制设计)
6. [与 VS Code / Trae 的设计对比](#6-与-vs-code--trae-的设计对比)
7. [实施路线图](#7-实施路线图)

---

## 1. 新布局整体架构

### 1.1 总览线框图 — 默认状态

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ TitleBar                                                          [─] [□] [×]│
│ [实时跟随] [智能体] [编辑器] [文本编辑] [文档] [设置] [终端]  [DeepSeek-V3 ▼]│
├──────────┬──────────────────────┬───────────────────┬───────────────────────┤
│TaskPanel │  AgentChat (320px)   │  Editor (flex)    │  RightPanel (260px)   │
│(260px)   │                      │                   │                       │
│          │ [💬 Chat] [📋Builder]│ ┌ tab1.ts ┐tab2.ts│ [📁文件] [🔍检查][🛠Skills]│
│ 🔍 搜索   │                      │ │ Toolbar         │                       │
│ ──────── │ ─────────────────── │ │ [预览][MD切换]   │  📁 项目文件树          │
│          │                      │ ├─────────────────│  ├ src/               │
│ ▼ 项目A   │  Agent 正在思考...   │ │                 │  │ ├ components/      │
│  ├ 会话1 ●│  ┌─────────────────┐│ │  const foo = 1;  │  │ ├ lib/             │
│  │  会话中 │  │ Thinking (折叠)  ││ │                 │  │ └ App.tsx          │
│  ├ 会话2 ○│  └─────────────────┘│ │                 │  └ package.json       │
│  │  已完成 │                      │ │                 │                       │
│  └ 会话3 ○│  我来帮你重构这段代码 │ │                 │                       │
│          │                      │ │                 │                       │
│ ▼ 项目B   │  ┌─────────────────┐│ │                 │                       │
│  └ 会话4 ○│  │ 代码引用: App.tsx││ │                 │                       │
│          │  │ (点击可跳转)      ││ │                 │                       │
│ ──────── │  └─────────────────┘│ │                 │                       │
│ + 新建会话 │                      │ │                 │                       │
│          │ ─────────────────── │ │                 │                       │
│          │ @agent /skill       │ │                 │                       │
│          │ [输入消息...]  [发送] │ │                 │                       │
├──────────┴──────────────────────┴───────────────────┴───────────────────────┤
│ BottomPanel (可折叠)                                          [∧ 折叠]       │
│ [输出] [终端] [管线] [问题]                                                    │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ > npm run build                                                         │ │
│ │ > Build completed successfully                                          │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────────────────────┤
│ StatusBar                                                                   │
│ 🟢 已连接  │  main  │  DeepSeek-V3  │  1.2K tokens  │  ¥0.003  │  Ln 12    │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 加载中状态

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ TitleBar                                                          [─] [□] [×]│
├──────────┬──────────────────────┬───────────────────┬───────────────────────┤
│TaskPanel │  AgentChat (320px)   │  Editor (flex)    │  RightPanel (260px)   │
│          │                      │                   │                       │
│  ░░░░░░░░│ [💬 Chat] [📋Builder]│ ┌ tab1.ts ┐        │ [📁文件] [🔍检查][🛠Skills]│
│  ░░ 加载 ░│                      │ │ Toolbar         │                       │
│  ░░ 中  ░│ ─────────────────── │ │                 │  ░░░░░░░░░░░░░░░░░░░ │
│  ░░░░░░░░│                      │ │  ░░░░░░░░░░░░░░░│  ░░ 加载中...        │
│          │  ⟳ 正在连接 Agent...  │ │  ░░ 加载中...  ░░│  ░░░░░░░░░░░░░░░░░░░ │
│          │                      │ │  ░░░░░░░░░░░░░░░│                       │
│          │                      │ │                 │                       │
│          │ ─────────────────── │ │                 │                       │
│          │ [输入消息...]  [发送] │ │                 │                       │
├──────────┴──────────────────────┴───────────────────┴───────────────────────┤
│ StatusBar                                                                   │
│ 🟡 连接中...  │  main  │  DeepSeek-V3  │  —  │  —  │  Ln 1                │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1.3 空数据状态

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ TitleBar                                                          [─] [□] [×]│
├──────────┬──────────────────────┬───────────────────┬───────────────────────┤
│TaskPanel │  AgentChat (320px)   │  Editor (flex)    │  RightPanel (260px)   │
│          │                      │                   │                       │
│ 🔍 搜索   │ [💬 Chat] [📋Builder]│                    │ [📁文件] [🔍检查][🛠Skills]│
│ ──────── │                      │                   │                       │
│          │ ─────────────────── │  ┌────────────────┐│                       │
│          │                      │  │                ││  ── 暂无已打开文件夹 ──│
│  尚无会话 │                      │  │  打开文件或     ││                       │
│          │  👋 你好！我是       │  │  选择一个项目   ││  📂 打开文件夹         │
│          │  Reasonix AI 助手   │  │  开始编码       ││                       │
│ ──────── │                      │  │                ││                       │
│ + 新建会话 │ 开始一个新对话来     │  └────────────────┘│                       │
│          │ 获得帮助             │                   │                       │
│          │                      │                   │                       │
│          │ ─────────────────── │                   │                       │
│          │ [输入消息...]  [发送] │                   │                       │
├──────────┴──────────────────────┴───────────────────┴───────────────────────┤
│ StatusBar                                                                   │
│ 🟢 就绪  │  未打开工作区  │  DeepSeek-V3  │  —  │  —  │  Ln 1, Col 1       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. 分区详细设计

### 2.1 TitleBar

取代现有的 AppChrome 作为顶层导航，融合菜单模式切换 + 模型选择器 + 窗口控件。

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ [实时跟随] [智能体] [编辑器] [文本编辑] [文档] [设置] [终端]    [DeepSeek-V3 ▼] [─][□][×]│
└─────────────────────────────────────────────────────────────────────────────┘
```

**菜单项定义**:

| 菜单项 | 图标 | 功能 | 对应现有模式 |
|--------|------|------|-------------|
| **实时跟随** | `Activity` | 当前会话的实时响应面板（默认视图） | creation 模式 |
| **智能体** | `Bot` | Agent 管理和编排视图 | — |
| **编辑器** | `FileCode` | 纯代码编辑模式，编辑器最大化 | workbench 模式 |
| **文本编辑** | `FileText` | 纯文本编辑模式，chat 最小化 | — |
| **文档** | `BookOpen` | 文档浏览器 / Markdown 预览 | — |
| **设置** | `Settings` | 设置面板 (已存在, 改为内嵌面板) | settings panel |
| **终端** | `Terminal` | 内置终端（新功能） | — |

**模型选择器**: 复用现有 `ModelSwitcher`，移至 TitleBar 右侧，窗口按钮左侧。
**窗口控件**: macOS 红绿灯 (左上) 或 Windows 三键 (右上)，复用现有逻辑。

**交互行为**:
- 点击菜单项 → 切换中心区域主视图
- 菜单项高亮当前激活模式
- 菜单项支持 Ctrl+1~7 快捷键切换
- 模型选择器点击展开下拉菜单

**与现有 AppChrome 的关系**:
- AppChrome 当前职责：Tab 标签栏 + 侧边栏/工作区切换按钮 + 命令面板按钮
- 新 TitleBar **取代** AppChrome 的大部分职责
- Tab 标签栏移入 Editor 区域子头部
- 侧边栏/工作区切换按钮移入各面板自身标题栏

---

### 2.2 TaskPanel（左侧 260px）

取代现有 Sidebar 中的会话题目树，专门展示对话任务列表。

```
┌──────────────────┐
│ 🔍 搜索会话...    │
│ ──────────────── │
│                  │
│ ▼ 项目A (3)      │
│  ├ 重构认证模块 ● │  ← ● 对话中 / ○ 已完成
│  │   DeepSeek-V3  │
│  │   2分钟前       │
│  ├ 修复登录Bug  ○ │
│  │   DeepSeek-V3  │
│  │   1小时前       │
│  └ 添加单元测试 ○ │
│     DeepSeek-V3  │
│     3小时前       │
│                  │
│ ▼ 项目B (1)      │
│  └ 优化查询性能 ○ │
│     DeepSeek-V3  │
│     昨天          │
│                  │
│ ──────────────── │
│ + 新建会话        │
│ 📂 打开文件夹      │
│ ⚙ 设置            │
└──────────────────┘
```

**状态指示器**:
- ● 绿色脉冲圆点 = 对话进行中（streaming）
- ○ 灰色空心圆 = 对话已完成
- ◐ 黄色半圆 = 等待用户输入（Ask/Approval 阻塞中）

**右键菜单**:
- 重命名会话
- 复制会话 ID
- 导出会话 (Markdown/JSON/PDF)
- 删除会话
- 查看会话详情

**拖拽排序**:
- 会话可拖拽到不同项目分组
- 项目分组可折叠/展开
- 折叠状态持久化到 localStorage

**搜索功能**:
- 输入框实时过滤会话标题
- 支持模糊匹配
- Ctrl+Shift+F 聚焦搜索框

**宽度规范**:
- 默认: 260px
- 最小: 200px
- 最大: 400px
- 可拖拽调整（复用 ResizableDrawer 拖拽逻辑）

---

### 2.3 AgentChat（中心左 320px）

聊天面板，当前主区域的精简版，专用 Tab 切换 Chat/Builder 模式。

```
┌──────────────────────────────────┐
│ [💬 Chat] [📋 Builder]          │  ← Tab 切换
├──────────────────────────────────┤
│                                  │
│  ┌────────────────────────────┐  │
│  │ ▼ Thinking (点击展开)       │  │  ← 思考过程可折叠
│  │  正在分析代码结构...         │  │
│  └────────────────────────────┘  │
│                                  │
│  我来帮你重构这个认证模块。      │  ← 聊天消息
│  主要改进点:                     │
│  1. 提取公共验证逻辑             │
│  2. 用 JWT 替换 Session         │
│                                  │
│  ┌────────────────────────────┐  │
│  │ 📄 src/auth/login.ts       │  │  ← 可点击跳转到编辑器
│  │ + function validate() {}   │  │
│  └────────────────────────────┘  │
│                                  │
│  ┌────────────────────────────┐  │
│  │ Diff: auth.ts              │  │  ← 内联 Diff
│  │ + function validate() {}   │  │
│  │ ~ const user = await ...   │  │
│  │ - session.set(user)        │  │
│  │ [Accept] [Reject]          │  │
│  └────────────────────────────┘  │
│                                  │
├──────────────────────────────────┤
│ @agent /skill                   │  ← Composer 输入区
│ [输入消息...]              [发送] │
└──────────────────────────────────┘
```

**Chat Tab** (复用现有 Transcript + Composer):
- 对话流渲染（三温分层 hot/warm/cold 机制不变）
- 思考过程可折叠（`<details>` 或 GSAP 折叠动画）
- 代码引用可点击跳转 Editor
- 内联 Diff 逐条 accept/reject
- @agent 提及（复用 @文件匹配逻辑）
- /skill 斜杠命令

**Builder Tab** (新增):
- 显示当前 Agent 的工具调用列表
- 每个工具调用：名称 + 参数摘要 + 状态（运行中/成功/失败）
- 点击工具调用展开参数和结果
- 批量操作：全部接受 / 全部拒绝
- Todo 面板嵌入 Builder Tab 内

**与现有 Transcript + Composer 的关系**:
- 两者直接复用到 AgentChat 中
- 外层新增 Tab 切换逻辑
- Composer 保留全部现有功能（@文件匹配、SlashMenu、拖拽、Goal 模式等）

---

### 2.4 Editor（中心右）

全新编辑器区域，多 Tab 文件编辑 + 工具栏 + 内联 Diff。

```
┌──────────────────────────────────────────┐
│ ┌ auth.ts ┐ login.ts ┐ utils.ts ┐ +     │  ← 文件标签页 (复用 TabBar 组件)
├──────────────────────────────────────────┤
│ Toolbar: [📄 预览] [📝 MD切换] [🔍 搜索] │  ← 编辑器工具栏
├──────────────────────────────────────────┤
│   1 │ import { AuthService } from './auth';│
│   2 │                                     │
│   3 │ + async function validateUser(      │  ← 新增行 (绿色背景)
│   4 │ +   username: string,               │
│   5 │ +   password: string                │
│   6 │ + ): Promise<boolean> {             │
│   7 │     const user = await db.find(     │  ← 修改行 (黄色背景)
│   8 │ -     { session: req.sessionId }    │  ← 删除行 (红色背景)
│   9 │ +     { token: req.jwt }           │
│  10 │     );                              │
│  11 │     return user !== null;           │
│  12 │   }                                 │
│                                           │
├──────────────────────────────────────────┤
│ 内联 Diff 操作栏:                         │
│ [Accept All] [Reject All] [Accept] [Reject]│  ← 逐条 accept/reject 按钮
└──────────────────────────────────────────┘
```

**编辑器核心**:
- 代码编辑器缝: 复用 `CodeViewer.tsx` 的懒加载架构
- 第一阶段: 保持 highlight.js 只读视图
- 第二阶段: 切换为 Monaco Editor（支持编辑 + 语法高亮）
- 支持语言自动检测（基于文件扩展名）

**Tab 标签页**:
- 复用 `TabBar.tsx` 组件（拖拽重排、右键菜单、project color 标识）
- 每个 Tab = 一个打开的文件
- 右键菜单：关闭 / 关闭其他 / 关闭右侧 / 复制路径 / 在文件浏览器中显示
- Tab 拖拽到 AgentChat → 以 @文件 形式发送
- Tab 拖拽到编辑器外部 → 分离为新窗口（Wails 多窗口）

**内联 Diff 渲染**:
- 复用 `DiffView.tsx` / `InlineDiff.tsx` / `HljsDiff.tsx`
- 新增：逐条 accept/reject 按钮（每条 hunks 的 gutter 上）
- 新增：Accept All / Reject All 批量操作栏
- accept → 发送 `approve(..., persist=true)` 到后端
- reject → 发送 `approve(..., persist=false)` 到后端

**文件同步**:
- Go 后端 workspace_changes 系统已支持文件变更通知
- Editor 打开的文件通过 `app.ReadFile(path)` 读取
- 文件外部变更（如 git checkout）通过 `onProjectTreeChanged` 事件实时更新

---

### 2.5 RightPanel（右侧切换面板 260px）

三个 Tab 切换视图，取代现有的单一 workbench-dock。

```
┌───────────────────────┐
│ [📁文件] [🔍检查] [🛠Skills]│  ← Tab 切换
├───────────────────────┤
│                       │
│  ── 文件浏览器 ──      │  ← 📁 文件 Tab (复用 ProjectTree + WorkspacePanel)
│                       │
│  📂 src/              │
│   ├ 📂 components/    │
│   │  ├ AppChrome.tsx  │
│   │  ├ TabBar.tsx     │
│   │  └ ...            │
│   ├ 📂 lib/           │
│   │  ├ bridge.ts      │
│   │  └ types.ts       │
│   ├ App.tsx           │
│   └ styles.css        │
│                       │
│  ── 右键菜单 ──        │  ← 增强文件树右键菜单
│  打开                  │
│  在终端中打开           │
│  复制路径               │
│  复制相对路径            │
│  重命名                 │
│  删除                  │
│  新建文件               │
│  新建文件夹              │
│  在文件浏览器中显示       │
│  Git: 查看历史          │
│  ─────────────        │
│  添加到对话             │
│  设为工作区根目录        │
└───────────────────────┘
```

**三个 Tab 定义**:

| Tab | 图标 | 内容 | 复用现有组件 |
|-----|------|------|-------------|
| **📁 文件** | `Folder` | 项目文件树 + 文件预览 + 增强右键菜单 | ProjectTree + WorkspacePanel |
| **🔍 检查器** | `Search` | 上下文使用情况 + Token 用量分析 + 缓存命中率 | ContextPanel |
| **🛠 Skills** | `Wrench` | 已安装 Skills 列表 + 启用/禁用开关 + 详情 | 新增组件 |

**增强右键菜单**:
- 现有: 仅有基本的打开/删除功能
- 新增: 终端打开、复制路径、Git 历史、新建文件/文件夹、添加到对话

**与现有 workbench-dock 的关系**:
- workbench-dock 当前有 context/files/changed 三个 Tab
- 新 RightPanel 保留 files + context，新增 skills Tab
- changed Tab 移入 BottomPanel 的 "管线" Tab

---

### 2.6 BottomPanel（底部可折叠）

全新功能区域，VS Code 风格的底部面板。

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ [输出] [终端] [管线] [问题]                                      [∧ 折叠]    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  > npm run build                                                            │
│  > Build completed successfully                                             │
│                                                                             │
│  [当前工作目录: /home/user/project]                                          │
│  > _                                                                        │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

**四个 Tab 定义**:

| Tab | 图标 | 内容 | 数据来源 |
|-----|------|------|---------|
| **输出** | `Terminal` | Agent 运行日志 / 构建输出 / 调试信息 | Go 后端 `tool_progress` 事件 |
| **终端** | `TerminalSquare` | 内置终端（PTY 或 Wails Shell） | 新增: Go backend PTY |
| **管线** | `GitBranch` | 当前会话的文件变更列表 (changed files) | 现有: workspace_changes |
| **问题** | `AlertTriangle` | 编译错误 / Lint 警告 / 测试失败 | LSP 诊断 + 测试结果 |

**内置终端 (新增)**:
- 通过 Wails 后端启动 PTY (伪终端)
- 支持: bash / zsh / PowerShell / cmd
- 支持多终端实例（Tab 内的子 Tab）
- Shell 集成：当前工作目录同步到 Editor 上下文
- 命令输出可选中复制

**面板行为**:
- 默认高度: 200px (折叠时 0)
- 可拖拽调整高度
- 折叠按钮 (∧) 收起面板
- 展开按钮在 StatusBar 左侧，始终可见
- 点击 StatusBar 中的 Issue 计数可自动切换到 "问题" Tab
- 折叠状态持久化

**底部面板交互**:
- 点击 StatusBar 错误计数 → 展开 BottomPanel 并切换到 "问题" Tab
- 工具调用出错 → 自动展开 BottomPanel 并显示 "输出" Tab
- Ctrl+` 快捷键切换 BottomPanel 展开/折叠

---

### 2.7 StatusBar

复用现有 StatusBar 组件，增强上下文信息展示。

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ 🟢 已连接 │ main │ DeepSeek-V3 │ 1.2K/128K tokens │ 缓存82% │ ¥0.003 │ Ln 12, Col 5 │
└─────────────────────────────────────────────────────────────────────────────┘
```

**从左到右**:

| 项 | 内容 | 来源 |
|----|------|------|
| 🟢 连接状态 | 已连接 / 连接中 / 错误 | `state.running` / `controllerReady` |
| Git 分支 | main / feature/xxx | `state.meta?.gitBranch` |
| 模型 | DeepSeek-V3 / ... | `state.meta?.label` |
| Token 用量 | turn / session | `state.usage` |
| 缓存命中率 | 82% | `state.usage.cacheHitTokens` |
| 费用 | ¥0.003 | `state.turnCost` |
| 光标位置 | Ln 12, Col 5 | Editor 光标事件 (新增) |

**增强交互**:
- 点击 Token 用量 → 展开流量统计详情 Tooltip
- 点击模型 → 展开 ModelSwitcher 下拉
- 点击 Git 分支 → 展开分支切换菜单
- 点击错误/警告计数 → 展开 BottomPanel 问题 Tab

---

## 3. 数据流设计

### 3.1 整体数据流架构

```
┌───────────────────────────────────────────────────────────────────────┐
│                         Go Backend (control.Controller)               │
│                                                                       │
│  ┌─────────────┐    ┌───────────────┐    ┌────────────────────────┐   │
│  │ event.Sink   │    │ workspace pkg │    │ terminal PTY          │   │
│  │ (20 events)  │    │ (file changes)│    │ (新增)                 │   │
│  └──────┬───────┘    └───────┬───────┘    └───────────┬────────────┘   │
│         │                    │                        │                │
└─────────┼────────────────────┼────────────────────────┼────────────────┘
          │ Wails EventsEmit   │ Wails Bindings         │ Wails Bindings
          ▼                    ▼                        ▼
┌───────────────────────────────────────────────────────────────────────┐
│                    Wails Bridge (desktop/frontend/src/lib/bridge.ts)  │
│                                                                       │
│  app.EventsOn("agent:event", ...)   app.ReadFile / app.WriteFile      │
│  app.On("project-tree-changed")     app.TerminalCreate / .Write / ... │
└───────────────────────────────────────────────────────────────────────┘
          │
          ▼
┌───────────────────────────────────────────────────────────────────────┐
│                    React Frontend (Zustand + useState)                 │
│                                                                       │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────┐ │
│  │TaskPanel │  │AgentChat │  │ Editor   │  │RightPanel│  │Bottom  │ │
│  │ Store    │  │ Store    │  │ Store    │  │ Store    │  │ Store   │ │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘  └────────┘ │
│       │             │             │             │             │       │
│       └─────────────┴──────┬──────┴─────────────┴─────────────┘       │
│                            │                                          │
│                    ┌───────▼────────┐                                 │
│                    │ useController  │  ← 唯一桥接到 Go backend        │
│                    │ (现有)          │                                 │
│                    └────────────────┘                                 │
└───────────────────────────────────────────────────────────────────────┘
```

### 3.2 各分区数据通信

| 分区 | 读取数据 | 写入/触发数据 | 通信方式 |
|------|---------|-------------|---------|
| **TaskPanel** | `TabMeta[]` + `SessionMeta[]` | `NewTab()` / `openTopic()` | Wails: `app.GetTabs()` + `app.OpenTopic()`, 现有 |
| **AgentChat** | `Item[]` + `LiveStream` | `app.Send()` / `app.Cancel()` | useController (现有), 不变 |
| **Editor** | `app.ReadFile(path)` | `app.WriteFile(path, content)` | Wails bindings (现有), 增加 `ReadFile`/`WriteFile` |
| **RightPanel** | ProjectTree nodes + ContextInfo | `app.OpenTopic()` / `app.DeleteFile()` | 现有 ProjectTree + ContextPanel 通道 |
| **BottomPanel** | tool_progress events + PTY output | `app.TerminalWrite()` / `app.TerminalResize()` | 新增 Terminal PTY bindings |
| **StatusBar** | `ContextInfo` + `WireUsage` + Editor cursor | — | 现有 useController + 新增 Editor 光标事件 |

### 3.3 新增 Wails Bindings

```
Go Backend                          Frontend (bridge.ts)
─────────────────────────────────────────────────────
app.TerminalCreate(shell)       →   terminalId: string
app.TerminalWrite(id, data)     →   —
app.TerminalResize(id, cols, rows) → —
app.TerminalClose(id)           →   —
app.OnTerminalOutput(id, data)  ←   (event listener)
app.ReadFile(path)              →   content: string
app.WriteFile(path, content)    →   —
app.CreateFile(path)            →   —
app.CreateFolder(path)          →   —
app.DeleteFileOrFolder(path)    →   —
app.RenameFileOrFolder(old, new)→   —
app.RevealInExplorer(path)      →   —
app.CopyFilePath(path)          →   —
app.CopyRelativePath(path)      →   —
app.GitHistory(path)            →   history: GitLogEntry[]
```

---

## 4. 组件拆分方案

### 4.1 组件树

```
App.tsx (重构)
├── TitleBar.tsx (新)
│   ├── MenuItems (内联)       — 模式切换按钮组
│   └── ModelSwitcher (复用)
│
├── Layout.tsx (重构自现有 layout div)
│   ├── TaskPanel.tsx (新)
│   │   ├── SessionSearch (新) — 会话搜索输入框
│   │   ├── SessionList (新)   — 会话列表虚拟滚动
│   │   │   └── SessionItem (新) — 单条会话行
│   │   └── ProjectGroup (新)  — 项目分组容器
│   │
│   ├── AgentChat.tsx (重构自 chat-pane)
│   │   ├── ChatTabs (新)      — [💬Chat][📋Builder] TabBar
│   │   ├── Transcript (复用)  — 对话流
│   │   ├── BuilderPanel (新)  — Builder 视图 (工具调用列表)
│   │   └── Composer (复用)    — 输入框
│   │
│   ├── EditorArea.tsx (新)
│   │   ├── EditorTabBar (复用 TabBar) — 文件标签页
│   │   ├── EditorToolbar (新) — 预览/MD切换/搜索
│   │   ├── CodeViewer (复用)  — 编辑区域
│   │   └── DiffActionBar (新) — Accept/Reject 操作栏
│   │
│   ├── RightPanel.tsx (重构自 workbench-dock)
│   │   ├── RightPanelTabs (新) — [📁文件][🔍检查][🛠Skills]
│   │   ├── FileBrowser (复用 ProjectTree + WorkspacePanel)
│   │   ├── ContextPanel (复用)
│   │   └── SkillsPanel (新)
│   │
│   └── BottomPanel.tsx (新)
│       ├── BottomPanelTabs (新) — [输出][终端][管线][问题]
│       ├── OutputTab (新)    — tool_progress 日志流
│       ├── TerminalTab (新)  — xterm.js 终端
│       ├── PipelineTab (复用 WorkspacePanel changed 视图)
│       └── ProblemsTab (新)  — 诊断列表
│
└── StatusBar (复用)
```

### 4.2 可复用现有组件一览

| 现有组件 | 在新布局中的位置 | 是否修改 |
|---------|----------------|---------|
| `Transcript.tsx` | AgentChat → Chat Tab | 不修改（外层包 Tab 切换） |
| `Composer.tsx` | AgentChat → 底部输入区 | 不修改 |
| `TabBar.tsx` | EditorArea → 文件标签页 | 增强：右键菜单项 |
| `CodeViewer.tsx` | EditorArea → 编辑区 | 增强：可编辑模式 |
| `DiffView.tsx` | EditorArea → Diff 渲染 | 增强：内联 Accept/Reject 按钮 |
| `InlineDiff.tsx` | EditorArea → 内联 Diff | 不修改 |
| `HljsDiff.tsx` | EditorArea → 语法高亮 Diff | 不修改 |
| `ProjectTree.tsx` | RightPanel → 文件 Tab | 增强：右键菜单项 |
| `WorkspacePanel.tsx` | RightPanel → 文件 Tab | 改造：嵌入而非独立面板 |
| `ContextPanel.tsx` | RightPanel → 检查器 Tab | 不修改 |
| `StatusBar.tsx` | 底部 StatusBar | 增强：可点击交互 |
| `ModelSwitcher.tsx` | TitleBar + StatusBar | 不修改 |
| `ComposerContextCard.tsx` | AgentChat | 不修改 |
| `SlashMenu.tsx` | AgentChat | 不修改 |
| `ResizableDrawer.tsx` | BottomPanel | 改造：水平方向改为垂直方向 |
| `AnchoredPopover.tsx` | 多处以 Tooltip 形式 | 不修改 |
| `ErrorBoundary.tsx` | 每个分区包裹 | 不修改 |
| `CommandPalette.tsx` | 全局覆盖层 | 不修改 |
| `CrashOverlay` | 全局崩溃覆盖 | 不修改 |

### 4.3 新增组件清单

| 新组件 | 职责 | 依赖 |
|--------|------|------|
| `TitleBar.tsx` | 菜单模式切换 + 模型选择 + 窗口控件 | ModelSwitcher |
| `TaskPanel.tsx` | 会话任务列表 + 搜索 + 项目分组 | bridge.ts (Wails bindings) |
| `SessionList.tsx` | 虚拟滚动会话列表 | bridge.ts |
| `SessionItem.tsx` | 单条会话行（状态指示器） | bridge.ts |
| `AgentChat.tsx` | Chat + Builder Tab 容器 | Transcript, Composer |
| `ChatTabs.tsx` | Chat/Builder Tab 切换 | — |
| `BuilderPanel.tsx` | Builder 视图 — 工具调用列表 | useController |
| `EditorArea.tsx` | 编辑器容器（Tab 管理 + 工具栏） | CodeViewer, TabBar |
| `EditorToolbar.tsx` | 编辑器工具栏（预览/MD切换/搜索） | — |
| `DiffActionBar.tsx` | 内联 Diff 逐条 Accept/Reject | DiffView |
| `RightPanel.tsx` | 右侧面板容器（Tab 切换） | ProjectTree, ContextPanel |
| `RightPanelTabs.tsx` | 📁文件/🔍检查/🛠Skills Tab | — |
| `SkillsPanel.tsx` | Skills 列表 + 管理 | bridge.ts |
| `BottomPanel.tsx` | 底部面板容器（可折叠 + Tab 切换） | ResizableDrawer |
| `BottomPanelTabs.tsx` | 输出/终端/管线/问题 Tab | — |
| `TerminalTab.tsx` | 内置终端（xterm.js） | bridge.ts (PTY) |
| `ProblemsTab.tsx` | 诊断列表 | LSP / bridge.ts |

---

## 5. Tab 化会话机制设计

### 5.1 问题分析

当前切换会话卡顿的根因：
1. **会话数据全量加载** — 每次切换 Tab 时，Transcript 需要重新构建 hot/warm/cold 三层渲染状态
2. **Markdown 重渲染** — 切换会话时所有 Message 组件重新渲染 Markdown
3. **Composer 状态重建** — 草稿、Goal 模式、token 模式等状态需重新初始化
4. **Wails 桥调用** — 每次切换触发多次 `app.OpenTopic()` → `app.GetItems()` 等 RPC 调用
5. **ProjectTree 刷新** — 侧边栏 ProjectTree 与会话列表耦合，切换会话时整体刷新

### 5.2 解决方案：DOM 缓存 + 三级分层（统一策略）

> **已解决圆桌会议 R02**: design.md 旧版 SessionManager 方案与 tab-session-design.md 的 DOM 缓存策略互斥。统一为以下方案。

```
┌──────────────────────────────────────────────────────────────┐
│                 Tab DOM 缓存策略（三级分层）                    │
│                                                              │
│  活跃 Tab (1个)      后台 Tab (最多2个)     冷 Tab (其余)     │
│  ┌─────────────┐  ┌─────────────┐     ┌─────────────┐       │
│  │ display:block│ │ display:none │     │ DOM 已卸载   │       │
│  │ 完整 DOM+数据 │ │ 完整 DOM+数据 │     │ items[] 保留 │       │
│  │ SSE 实时更新  │ │ stateRef 更新 │     │ TabMeta 保留 │       │
│  │              │  │ 不触发 bump() │     │ 冷启动重建   │       │
│  └─────────────┘  └─────────────┘     └─────────────┘       │
│                                                              │
│  硬上限: 3 个 Tab 保留完整 DOM（1 active + 2 background）     │
│  冷 Tab 切换: 从 items[] 重建 DOM，约 ~50ms                  │
│  淘汰: 超出 3 个后最久未访问的 Tab 卸载 DOM（数据不丢）       │
└──────────────────────────────────────────────────────────────┘
```

### 5.3 具体优化措施

| 优化措施 | 实现方式 | 预期效果 |
|---------|---------|---------|
| **DOM 缓存（display:none）** | 活跃 + 最近 2 个后台 Tab 保留完整 React 子树，切换时只 display 切换，不重建 | 热切换 ~16ms（单帧） |
| **后台 SSE 事件静默更新** | 后台 Tab 通过 `dispatchTo` 更新 stateRef，不触发 `bump()`（React 重渲染），切回时从 stateRef 读取最新数据 | 后台 Tab 零渲染开销 |
| **Markdown 延迟渲染** | 非当前会话的 Message 组件渲染纯文本，切换后异步渲染 Markdown | 首次渲染量减少 70% |
| **Transcript 状态保持** | 离开会话时保存 `WarmLayerState`（包括展开的 thinking、滚动位置），回来时恢复 | 无缝切换体验 |
| **Wails 调用批量化** | 多个 RPC 调用合并为一个 `BatchGetSessions(ids[])` 调用 | 减少 RPC 往返次数 |
| **Composer 草稿分离** | Composer 草稿与会话绑定，存储在独立 `sessionCacheStore` 而非 React state | 切换时无需重建 |
| **ProjectTree 惰性刷新** | 切换会话不触发 ProjectTree 全局刷新，仅在文件系统事件时更新 | 消除无关渲染 |
| **content-visibility 兜底** | 后台 Tab 容器加 `content-visibility:auto; contain:strict`，浏览器跳过不可见子树的 style/layout/paint | CSS 层面的零成本后台 Tab |
| **GC 压力监控**（Phase 5）| 每 30s 采样 `performance.memory.usedJSHeapSize`，>800MB 强制淘汰非活跃 Tab | 安全网，防止内存泄漏积累 |

### 5.4 TaskPanel 与 AgentChat 的会话同步

```
TaskPanel                          AgentChat
─────────                          ─────────
点击会话 → sessionManager.activate(id)
              │
              ├→ 当前会话 DOM display:none (保留)
              ├→ 目标会话 DOM display:block (已缓存则秒切)
              └→ 目标会话未缓存 → loadItems(id) → 渲染
              
                              切换完成后:
                              ← onSessionActivated(id) 事件
                              更新 TaskPanel 选中高亮
                              更新 StatusBar 上下文信息
```

### 5.5 Store 拆分（4 独立 Store）

> **已解决圆桌会议 R01**: 原方案将所有新状态塞入 LayoutState 会导致单一 Store 膨胀。拆分为 4 个独立 Zustand store，各司其职。

```typescript
// ── store/layout.ts (保持现状，纯几何状态) ──
type LayoutState = {
  sidebarWidth: number;
  rightPanelWidth: number;
  bottomPanelHeight: number;
  // ... 现有几何字段不变 ...
};

// ── store/sessionCache.ts (新增 — 会话缓存 LRU) ──
type SessionCacheEntry = {
  items: Item[];
  warmLayerState: WarmLayerState;
  composerDraft: string;
  composerProfile: ComposerProfile;
  lastActiveAt: number;
};

type SessionCacheState = {
  entries: Map<string, SessionCacheEntry>;
  activeSessionId: string | null;
  maxDomTabs: number;   // 3（1 active + 2 background）
  maxCachedTabs: number; // 无硬上限，受 GC 监控兜底
};

// ── store/panels.ts (新增 — 面板展开/折叠/Tab 切换) ──
type PanelsState = {
  bottomPanelOpen: boolean;
  bottomPanelActiveTab: "output" | "terminal" | "pipeline" | "problems";
  rightPanelActiveTab: "files" | "inspector" | "skills";
  titleBarActiveMode: "follow" | "agent" | "editor" | "text" | "docs" | "settings" | "terminal";
};

// ── store/tabs.ts (新增 — Tab 类型切换 + 编辑器文件管理) ──
type TabsState = {
  editorOpenFiles: string[];
  editorActiveFile: string | null;
  editorFileContents: Map<string, string>;
};
```

**拆分理由**:
- `layout.ts` 保持现有设计哲学："interaction ephemera stays as useState"
- `sessionCache.ts` 含 `Item[]` 大数据，独立 store 避免触发布局几何组件重渲染
- `panels.ts` 面板状态变更频率高（折叠/展开/Tab 切换），独立 store 精确订阅
- `tabs.ts` 编辑器文件管理与聊天会话无关，独立 Store 防止交叉耦合

---

## 6. 与 VS Code / Trae 的设计对比

### 6.1 分区映射

| 分区 | Reasonix 新布局 | VS Code | Trae IDE | 说明 |
|------|---------------|---------|----------|------|
| 左侧面板 | **TaskPanel** (260px) | Explorer / Search / SCM | 对话任务列表 | Reasonix 以 Agent 会话为中心，VS Code 以文件为中心 |
| 中心区左 | **AgentChat** (320px) | — | Chat Panel | Reasonix + Trae 特有，VS Code 无内置 AI 聊天 |
| 中心区右 | **Editor** (flex) | Editor (主体) | Editor | 相同：多 Tab 代码编辑 |
| 右侧面板 | **RightPanel** (260px) | — | — | Reasonix 定制，替换 VS Code 的辅助面板 |
| 底部面板 | **BottomPanel** | Panel (Terminal/Output/Problems) | Terminal/Output | 高度一致：终端+输出+问题 |
| 顶部栏 | **TitleBar** | Title Bar + Menu Bar | Title Bar | 模式切换是 Reasonix 创新点 |
| 底栏 | **StatusBar** | Status Bar | Status Bar | 完全一致 |

### 6.2 设计理念对比

| 维度 | VS Code | Trae IDE | Reasonix (新) |
|------|---------|----------|---------------|
| **核心隐喻** | 文件编辑器 | AI 编码助手 (Chat+Editor) | Agent 工作台 (Chat+Editor+Agent) |
| **左侧面板** | 文件浏览器/搜索/Git | 聊天历史 + 文件 | 会话任务列表 (按项目分组) |
| **中心区** | 纯编辑器 | 聊天 (左) + 编辑器 (右) | 聊天 (左) + 编辑器 (右) 水平分屏 |
| **右侧面板** | N/A (通过 ActivityBar 切换) | 文件树 / 检查器 / Skills | Tab 切换 (文件/检查器/Skills) |
| **AI 集成深度** | Copilot 扩展 | 原生集成 | 原生 LangGraph Agent |
| **会话管理** | N/A | 单个 Chat 面板 | 多会话 TaskPanel + 会话缓存 |
| **终端** | 内置 PTY | 内置 PTY | 内置 PTY (新增) |
| **主题** | 3 套 (Dark/Light/HC) | 多套 | 6 套 OKLCH 主题 |

### 6.3 差异化优势

1. **Agent 优先**：TaskPanel 以 Agent 会话为单位组织，而非文件 — 这更符合 AI 编码工具的心智模型
2. **三栏水平分屏**：AgentChat | Editor | RightPanel — 同时查看 AI 对话、代码、文件树，无需切换
3. **会话缓存机制**：5 会话 LRU 缓存确保秒级切换，超越 VS Code 的 Tab 切换体验
4. **模式切换 TitleBar**：实时跟随/编辑器/文档/终端七种模式一键切换，比 VS Code 的 ActivityBar 更直观
5. **国产模型原生集成**：TitleBar 直接展示模型选择器，支持 DeepSeek/千问/文心等
6. **设计系统一致性**：OKLCH 色彩 + 面板层次化背景 + 无拟物设计，比 VS Code 更现代

---

## 7. 实施路线图

### Phase 1: 基础架构 (1-2 周)

```
[ ] 创建 SessionManager Zustand store
[ ] 创建新 layout store 扩展字段
[ ] 拆解现有 App.tsx 布局为独立分区组件
[ ] 实现 5-会话 LRU 缓存
[ ] 实现 TitleBar 静态骨架
```

### Phase 2: 左/中/右面板 (2-3 周)

```
[ ] TaskPanel — 会话列表 + 搜索 + 项目分组
[ ] AgentChat — Chat/Builder Tab + Transcript + Composer
[ ] EditorArea — Tab 标签页 + CodeViewer 可编辑化
[ ] RightPanel — 文件浏览器 + 检查器 + Skills Tab
[ ] 增强文件树右键菜单
```

### Phase 3: 底部面板 + 终端 (2 周)

```
[ ] BottomPanel — 折叠/展开 + Tab 切换
[ ] Output Tab — tool_progress 日志流
[ ] Terminal Tab — Go 后端 PTY + xterm.js 前端
[ ] Pipeline Tab — 文件变更列表
[ ] Problems Tab — 诊断列表
```

### Phase 4: 内联 Diff + 精细化 (1-2 周)

```
[ ] 内联 Diff Accept/Reject 逐条操作
[ ] DiffActionBar 批量操作
[ ] Editor → AgentChat 文件引用跳转
[ ] StatusBar 交互增强
[ ] 键盘快捷键完整映射
```

### Phase 5: 测试 + 性能 (1 周)

```
[ ] 布局组件单元测试
[ ] 会话切换性能测试 (目标: < 50ms)
[ ] 大型项目 (1000+ 文件) 文件树性能测试
[ ] 视觉验收：所有 4 状态通过
[ ] 无障碍审计
```

---

## 附录 A: 配色变量扩展

新布局在现有 OKLCH 变量基础上，新增以下区域专用变量:

```css
:root {
  /* TaskPanel */
  --taskpanel-bg: var(--sidebar-bg);
  --taskpanel-item-hover: var(--sidebar-hover);
  --taskpanel-item-active: var(--sidebar-active);
  --taskpanel-indicator-active: #22c55e;     /* ● 进行中 */
  --taskpanel-indicator-idle: #6b7280;       /* ○ 已完成 */
  --taskpanel-indicator-waiting: #d9a441;    /* ◐ 等待输入 */

  /* AgentChat */
  --agentchat-bg: var(--chat-bg);
  --agentchat-tab-active: var(--accent-soft);

  /* Editor */
  --editor-bg: var(--bg);
  --editor-tab-active-bg: var(--bg-elev);
  --editor-tab-inactive-bg: var(--bg-soft);
  --editor-gutter-bg: var(--bg-soft);
  --editor-line-add-bg: var(--add-bg);
  --editor-line-del-bg: var(--del-bg);

  /* BottomPanel */
  --bottompanel-bg: var(--bg-elev);
  --bottompanel-tab-active: var(--accent-soft);
  --bottompanel-height: 200px;
}
```

## 附录 B: 键盘快捷键

| 快捷键 | 功能 |
|--------|------|
| `Ctrl+1~7` | 切换 TitleBar 模式 |
| `Ctrl+Shift+F` | 聚焦 TaskPanel 搜索 |
| `Ctrl+Shift+E` | 聚焦 Editor |
| `Ctrl+Tab` | 切换 Editor 文件 Tab |
| `Ctrl+`` | 切换 BottomPanel |
| `Ctrl+Shift+`` | 新建终端 |
| `Ctrl+B` | 切换 TaskPanel 可见性 |
| `Ctrl+Shift+R` | 切换 RightPanel |
| `Ctrl+Shift+P` | CommandPalette (保持) |
| `Ctrl+N` | 新建会话 |
| `Ctrl+S` | 保存文件 |
| `Ctrl+W` | 关闭当前文件 Tab |
| `Alt+←/→` | AgentChat ↔ Editor 焦点切换 |

---

> **下一步**: 本设计文档经评审批准后，进入 spec 阶段产出详细 BDD 场景 + 原型文档。
