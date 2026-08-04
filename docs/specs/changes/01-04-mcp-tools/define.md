---
layer: fact
---

# 01-04-mcp-tools — Define（骨架）

> **状态**: 🟡 Stub（**视需要**，仅当编排层需要外部工具源时启用）
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-029](docs/adr.md#adr-029) + [ADR-030](docs/adr.md#adr-030)
> **所属层**: 平台能力层（Phase 2e，可选）

## Why

MCP（Model Context Protocol）是 Anthropic 推动的"工具即插座"协议——第三方服务（GitHub / Notion / Sentry / Postgres）通过 MCP Server 暴露能力给 LLM 调用。本项目编排层 agent 可能需要外部工具源，但 MCP 引入会显著增加复杂度（协议桥接、远程进程编排、OAuth 鉴权）。**只在确有外部工具需求时才实施**。

## Capabilities (≤5)

1. **MCP Client Wrapper** — 02-01-deepagents-infra 内部通过 `langchain-mcp-adapters` 桥接
2. **MCP Server 配置管理** — `mcp_servers` 表（stdin/http），tool 白名单
3. **HITL 拦截** — MCP 工具调用必走 `permissions[].mode="interrupt"`（外部服务副作用强）
4. **Tool 注册表** — 把 MCP tool 注入 `create_deep_agent(tools=[...])`，与平台 REST tool 共存
5. **审计日志** — 所有 MCP 调用写入 `mcp_audit_log` 表（不可删）

## Non-Goals

- 不实现 MCP Server 端（只做 Client）
- 不支持 stdio 之外的 transports（MCP 0.x 仅 stdio/http）
- 不做 OAuth 流程跳转（先 off-screen auth 即可）

## Design（简略）

```
[02-01-deepagents-infra]
   ↓ init langchain-mcp-adapters
[MCP Client] ← HTTP ← MCP Server (GitHub/Notion...)
   ↓ tool_name → LangChain Tool
[DeepAgents tools=[...,mcp_tool_1, mcp_tool_2]]
   ↓ agent.tool_call
[HITL 中断 → 用户 UI 确认 → resume]
```

## Closure

`backend/src-tauri/python/sidecar/mcp_client.py` + `mcp_servers` 表 + `mcp_audit_log` 表 + 3 个内置 MCP server 配置模板（GitHub / Sentry / Postgres）。

> Capabilities: 5 | Lines: 27 | Stub phase
