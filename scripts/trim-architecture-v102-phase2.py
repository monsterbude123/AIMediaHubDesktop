#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
V10.2 阶段 2 精简 ARCHITECTURE.md

输入: 625 行
目标: ≤ 500 行
方法: 用 Python 字符串操作逐段精简

注意: 用 'utf-8' 编码（不是 'utf-8-sig'）写文件，确保无 BOM
"""
import re
import sys

PATH = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md'

with open(PATH, 'r', encoding='utf-8') as f:
    text = f.read()

original_lines = len(text.splitlines())
print(f"Original lines: {original_lines}")

# ========== 精简 1: V8 阶段对照 (L9-48) ==========
# 删除 V7→V8 阶段编号映射表 (L29-47) + 业务阶段说明
old_v8_section = """## V8 阶段对照（2026-07-12 治理）

> **依据**: [ADR-028](adr.md#adr-028)「fullstack4traev8 → V8 升级治理（一次切换策略，V7 DEPRECATED）」
> **状态**: 本项目遵循 fullstack4TraeV8 规范，V7 已 DEPRECATED（保留 6 个月兼容期 2026-07-12 ~ 2027-01-12）

| V8 阶段 | 对应本项目 change | 状态 |
|---------|-----------------|------|
| Phase 0: Cockpit | [docs/specs/.state-card.md](specs/.state-card.md) | 🟢 维护中 |
| Phase 1: Intake | 20-docs-v8-governance | 🟢 2026-07-12 |
| Phase 2: Proposal | 02 / 03 / 10 / 15 | ✅ 已 Accept |
| Phase 3: Spec | 15 / 16 | ✅ 已 Spec |
| Phase 3.5: Prototype | 10 / 02 | ✅ 已原型 |
| Phase 4: Contract | 15 / 16 | ✅ 已 Contract |
| Phase 5: Plan | 15 | 🟢 已 Plan |
| Phase 5.5+7.5: DOC SYNC | 12 + 18 + 15 + 20 | 🟢 进行中（合并执行） |
| Phase 5.6: Closure-Define | 15 | ✅ 已 closure-checklist |
| Phase 6: Implement | 09（等待） + 15（临界） | 🟡 准备就绪 |
| Phase 7: Review | 02 / 03 / 10 / 12 / 18 / 19 | ✅ 已 APPROVE |
| Phase 8: Accept | 02 / 03 / 10 / 12 / 18 / 19 | ✅ 已 Accept |

**V7 → V8 阶段编号映射**：

| V7 phase | V8 phase | 差异说明 |
|----------|----------|----------|
| Phase 0: Cockpit | Phase 0: Cockpit | 完全对齐 |
| Phase 1: Intake | Phase 1: Intake | 完全对齐 |
| Phase 2: Proposal | Phase 2: Proposal | 完全对齐 |
| Phase 3: Spec | Phase 3: Spec | 完全对齐 |
| Phase 3.5: Prototype | Phase 3.5: Prototype | V8 新增强制触发（涉及 UI 必须） |
| Phase 4: Contract | Phase 4: Contract | 完全对齐（V8 加 Delta-Check 硬门禁） |
| Phase 5: Plan | Phase 5: Plan | 完全对齐（V8 加方案对比 + Delta-Check） |
| — | **Phase 5.5: DOC SYNC #1** | 🆕 V8 新增（Plan 后立即知识回流） |
| — | **Phase 5.6: Closure-Define** | 🆕 V8 新增（不可跳过，提取 P0 闭环） |
| Phase 6: Code | Phase 6: Implement | 名称变更（Code → Implement）+ V8 加入 CLOSURE GATE / DOC SYNC GATE / CONTRACT GATE 三重前置 |
| Phase 7: Review | Phase 7: Review | 完全对齐（V8 加 DOC SYNC 验证） |
| — | **Phase 7.5: DOC SYNC #2** | 🆕 V8 新增（Review APPROVE 后二次知识回流） |
| Phase 8: Commit | Phase 8: Accept | 名称变更（Commit → Accept，更准确反映交付状态） |

**业务阶段（不变）**：阶段 0a/b/c + 阶段 1/1a/1b/1c + 阶段 2/3/4/5 = 10 个业务阶段，与 V7 完全一致。

---"""

new_v8_section = """## V8 阶段对照（2026-07-12 治理）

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
| Phase 5.5 / 7.5: DOC SYNC | 12 + 18 + 15 + 20 | 🟢 合并执行中 |
| Phase 5.6: Closure-Define | 15 | ✅ closure-checklist |
| Phase 6: Implement | 09（等待）+ 15（临界） | 🟡 准备就绪 |
| Phase 7: Review | 02 / 03 / 10 / 12 / 18 / 19 | ✅ APPROVE |
| Phase 8: Accept | 02 / 03 / 10 / 12 / 18 / 19 | ✅ Accept |

---"""

if old_v8_section in text:
    text = text.replace(old_v8_section, new_v8_section, 1)
    print("  ✅ V8 阶段对照精简")
else:
    print("  ❌ V8 阶段对照未找到（可能已删或字符不匹配）")

# ========== 精简 2: §2.3 Agent 通信层设计 ==========
# 删除 ASCII 流程图（L209-238，30 行），保留表格
old_23_section = """### 2.3 Agent 通信层设计

```
┌──────────────────────────────────────────────────────────────────┐
│                      Rust Backend                                │
│                                                                  │
│  PluginRegistry ──→ AgentManager (新增)                          │
│    ├── register_agent(plugin_id, config)                         │
│    ├── get_agent(plugin_id) → DeepAgent instance                 │
│    ├── send_message(plugin_id, content)                          │
│    └── stream_events(plugin_id) → SSE stream                     │
│                                                                  │
│  AgentManager                                                    │
│    ├── 管理 DeepAgents 实例生命周期                               │
│    ├── 通过 broadcast channel 推送事件到前端                      │
│    └── 复用已有 SqlitePool 做 Checkpoint 持久化                   │
└──────────────────────────────────────────────────────────────────┘
         │                                      │
    Tauri invoke                             SSE stream
         │                                      │
┌────────┴──────────────────────────────────────┴──────────────────┐
│                      Frontend                                    │
│                                                                  │
│  @shared/agent.ts (新增)                                         │
│    ├── invoke('send_message', { pluginId, content })             │
│    ├── subscribe(pluginId, onEvent) → EventSource               │
│    └── useAgent(pluginId) → { messages, send, isStreaming }      │
│                                                                  │
│  事件流: agent:thinking → agent:text → agent:tool_call            │
│         → agent:tool_result → agent:turn_done                     │
└──────────────────────────────────────────────────────────────────┘
```

**通信路径**:

| 方向 | 方式 | 说明 |
|------|------|------|
| 前端 → Agent | Tauri `invoke('send_message', ...)` | 发送用户消息到指定插件的 SubAgent |
| Agent → 前端 | SSE stream (EventSource) | 实时推送 thinking/text/tool_call/tool_result/turn_done 事件 |
| Agent 内部 | Python sidecar 进程 | DeepAgents 在独立 Python 进程中运行，通过 HTTP localhost + SSE 与 Rust 后端通信 |
| Agent ↔ 数据库 | SQLite (SqliteSaver) | 复用项目已有的 SQLite 连接池做 Checkpoint 持久化 |"""

new_23_section = """### 2.3 Agent 通信层设计

**架构**：`PluginRegistry → AgentManager`（管理 DeepAgents 实例生命周期 + broadcast channel 推事件 + 复用 SqlitePool 做 Checkpoint）；前端通过 `@shared/agent.ts`（`invoke('send_message', ...)` + `subscribe(pluginId, onEvent)` + `useAgent` hook）通信；事件流 `agent:thinking → agent:text → agent:tool_call → agent:tool_result → agent:turn_done`。

**通信路径**:

| 方向 | 方式 | 说明 |
|------|------|------|
| 前端 → Agent | Tauri `invoke('send_message', ...)` | 发送用户消息到指定插件的 SubAgent |
| Agent → 前端 | SSE stream (EventSource) | 实时推送 5 类事件 |
| Agent 内部 | Python sidecar 进程 | DeepAgents 独立 Python 进程，通过 HTTP localhost + SSE 与 Rust 后端通信 |
| Agent ↔ 数据库 | SQLite (SqliteSaver) | 复用项目已有的 SQLite 连接池做 Checkpoint 持久化 |"""

if old_23_section in text:
    text = text.replace(old_23_section, new_23_section, 1)
    print("  ✅ §2.3 通信层精简")
else:
    print("  ❌ §2.3 通信层未找到")

# ========== 精简 3: §4.2 平台共享模块 ==========
# 删除 src/shared/ 目录树（L447-471，25 行）
old_42_section = """### 4.2 平台共享模块 (`src/shared/`) + 诊断反馈 (`src/support/`)

**职责**: 插件与平台通信的**唯一入口**。这是项目内的共享代码目录，不是外部发布的包。插件通过 TypeScript path alias (`@shared/`) 引用。

**组成**:
```
src/shared/
├── api-client.ts      — HTTP客户端 (封装 fetch + 自动附加 X-Plugin-ID + onApiError 回调注入)
├── events.ts           — 事件总线 (基于 CustomEvent，插件订阅任务/资产事件)
├── hooks/
│   ├── useAssets.ts    — 资产列表/详情/筛选
│   ├── useTasks.ts     — 任务提交/进度/结果
│   └── useTags.ts      — 标签查询/维度管理
├── components/
│   ├── AssetPicker.tsx      — 资产选择弹窗
│   ├── TagSelector.tsx      — 标签选择器(多维度筛选)
│   └── TaskProgressCard.tsx — 任务进度卡片
└── types/
    ├── asset.ts        — 与后端 DTO 对齐的前端类型
    ├── task.ts
    └── tag.ts

src/support/                    ← 07-diagnostic-feedback 新增
├── feedback.ts          — 纯数据层：类型定义 + 环形缓冲 + 诊断包构建/序列化
└── feedbackNotifier.ts  — 行为层：错误归一化 + 通知 + 全局捕获安装

src/components/
└── ErrorBoundary.tsx    — 视图层：React ErrorBoundary + Fallback UI（路由级 + 全局兜底）
```

**设计模式**:
- **门面模式**: `api-client.ts` 封装所有 HTTP 请求的通用逻辑
- **观察者模式**: `events.ts` 基于浏览器 CustomEvent，插件通过 `addEventListener` 订阅

**tsconfig.json 路径别名**:
```json
{ "compilerOptions": { "paths": { "@shared/*": ["./src/shared/*"] } } }
```

这样插件代码中直接 `import { useAssets } from '@shared/hooks/useAssets'`。"""

new_42_section = """### 4.2 平台共享模块 (`src/shared/`) + 诊断反馈 (`src/support/`)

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
```"""

if old_42_section in text:
    text = text.replace(old_42_section, new_42_section, 1)
    print("  ✅ §4.2 共享模块精简")
else:
    print("  ❌ §4.2 共享模块未找到")

# ========== 精简 4: §4.4 模块间依赖关系 ==========
# 删除 ASCII 图（L508-550，43 行）
old_44_section = """### 4.4 模块间依赖关系

```
                    ┌──────────────┐
                    │ 0. 插件系统   │ ← 平台基因：扫描/注册/启用插件
                    └──────┬───────┘
                           │ manifest 解析 → 自动创建标签维度
                           ▼
     ┌─────────────────────────────────────────────────┐
     │           4. 标签系统（多维分类树）                │
     │   scope: system / app:{id} / user               │
     └──────────────────┬──────────────────────────────┘
                        │ 标签筛选依赖资产
                        ▼
 ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
 │ 1. 资产管理       │  │ 2. AI 服务配置    │  │ 3. 任务队列       │
 │ Storage trait    │  │ OpenAI兼容端点   │  │ 状态机 + 调度     │
 │ 扫描/元数据/缩略图 │  │ 端点管理/Key轮询  │  │ SSE + 事件总线    │
 └──────┬───────────┘  └────────┬─────────┘  └────────┬─────────┘
        │                       │                     │
        │                       ├─────────────────────┤
        │                       ▼                     ▼
        │              ┌──────────────────────────────────┐
        │              │ 6. AIGC 能力集成                  │
        │              │ REST AI 服务管道                │
        │              │ Capability枚举/端点路由/输出适配   │
        │              └──────────────────────────────────┘
        │                                │
        ├────────────────────────────────┤
        │                                │
        ▼                                ▼
 ┌──────────────────┐           ┌──────────────────┐
 │ 9. 模型管理       │           │ 5. 平台共享模块   │
 │ 8 张表+BLAKE3/   │           │ @shared/*         │
 │ SHA256+冷热分层   │           └──────────────────┘
 │ 复用 Storage/标签  │
 │ /下载(Capability)  │
 └────────┬─────────┘
          │ 暴露模型选择 API
          ▼
 ┌──────────────────┐
 │ 7. ComfyUI 集成   │
 │ WebSocket 客户端  │
 └──────────────────┘
```"""

new_44_section = """### 4.4 模块间依赖关系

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

**关键约束**：模块间只允许单向依赖（无环），所有跨模块访问必须经 `src/shared/` 门面。"""

if old_44_section in text:
    text = text.replace(old_44_section, new_44_section, 1)
    print("  ✅ §4.4 依赖关系精简")
else:
    print("  ❌ §4.4 依赖关系未找到")

# ========== 写回文件 ==========
new_lines = len(text.splitlines())
print(f"\nNew lines: {new_lines} (was {original_lines}, removed {original_lines - new_lines})")

# 关键：用 'utf-8' 不是 'utf-8-sig' 避免 BOM
with open(PATH, 'w', encoding='utf-8') as f:
    f.write(text)

# 验证
with open(PATH, 'rb') as f:
    raw = f.read()

print(f"\n=== Verification ===")
print(f"File size: {len(raw)} bytes")
print(f"First 3 bytes: {raw[:3].hex().upper()}")
if raw[:3] == b'\xef\xbb\xbf':
    print("  ❌ BOM PRESENT!")
    sys.exit(1)
else:
    print("  ✅ No BOM (UTF-8)")

# 显示关键章节
print(f"\n=== Final Section Headers ===")
final_lines = text.splitlines()
for i, line in enumerate(final_lines, 1):
    s = line.rstrip()
    if s.startswith('## '):
        print(f"L{i:4d}: {s[:90]}")
