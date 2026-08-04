---
layer: fact
---

# 02-01-deepagents-infra — Define（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-018 DeepAgents](docs/adr.md#adr-018) + [ADR-029 四层架构](docs/adr.md#adr-029) + [ADR-030 模块次序](docs/adr.md#adr-030)
> **所属层**: 编排层（Phase 3a，特殊层）

## Why

LLM Agent 必须有"基础设施"才能跑——目前 ADR-018 已决策采用 DeepAgents，但 Python sidecar、AgentManager、Checkpointer、Skills 加载器均未落地。本 change 把这些能力聚合成编排层的唯一入口，与平台能力层、应用层解耦。

## Capabilities (≤5)

1. **Python Sidecar 进程管理** — 启动/停止/健康检查，与 Rust 通过 localhost HTTP + SSE 通信
2. **AgentManager** — 主 Agent + SubAgent 实例池，broadcast channel 推事件
3. **Checkpointer 持久化** — `checkpoints.db` 独立 SQLite，SqliteSaver 跨会话记忆
4. **Skills 渐进加载** — 扫描 `.trae/skills/{name}/SKILL.md`，三级渐进注入
5. **三层知识沉淀** — AGENTS.md（已落）+ Rules + Skills，agent 启动时通过 `memory=` + `HarnessProfile`

## Non-Goals

- 不实现 LLM 调用（依赖 01-01-ai-services 网关）
- 不替代 03-01-plugin-system 的 manifest 扫描（plugin-system 加载后调用本模块创建 SubAgent）
- 不做 RAG / Embedding（先简单 keyword match 即可）

## Design（简略）

```
Rust: AgentManager
  ├─ 实例池: HashMap<session_id, PythonSubprocess>
  └─ broadcast::channel() → SSE

Python sidecar (FastAPI):
  ├─ /agent/invoke  → create_deep_agent().invoke()
  ├─ /agent/stream  → astream()
  ├─ /agent/approve → Command(resume={decision})
  └─ /agent/skills  → reload 技能
     ├─ SqliteSaver(checkpoints.db)
     ├─ SkillsMiddleware(.trae/skills/)
     └─ FilesystemBackend(virtual_mode=True)
```

## Closure

5 文件（Rust）+ 8 文件（Python sidecar）+ 3 个 Skills 模板 + 1 个 AGENTS.md 知识骨架 + 1 set rules。验收："用户在 AgentPanel 问最近 10 个资产" → agent 调 assets API → 返回。p95 <800ms。

> Capabilities: 5 | Lines: 38 | Stub phase
