---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
---

# 01-04-mcp-tools — Spec（骨架）

> **状态**: 🟡 Stub（**视需要启用**）
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-029](docs/adr.md#adr-029) + [ADR-030](docs/adr.md#adr-030) + ADR-018 DeepAgents

## Requirements

### REQ-1: mcp_servers 表

DDL（待建）：

```sql
CREATE TABLE mcp_servers (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    transport   TEXT NOT NULL,  -- 'stdio' | 'http'
    endpoint    TEXT NOT NULL,  -- stdin: command+args; http: url
    enabled     INTEGER NOT NULL DEFAULT 0,
    auth        TEXT,           -- token 加密存储
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### REQ-2: MCP Client 集成（编排层内部）

02-01-deepagents-infra 启动时：

1. 读 mcp_servers WHERE enabled=1
2. 对每个启用的 server：`MCPClient(server_config)`
3. 收集 tools → 转 LangChain Tool
4. 注入 `create_deep_agent(tools=[...platform_tools, ...mcp_tools])`

### REQ-3: HITL 强制

所有 MCP 工具调用必须 `permissions[].mode="interrupt"`：

- 不可降级为 allow 或 deny
- 用户在 UI 必须看到 tool 名称 + 参数 + 风险等级
- 决策 resume 才能继续

### REQ-4: 审计日志

`mcp_audit_log` 表（不可删）：

```
agent_session_id | server_id | tool_name | args | decision
                ('approve', 'reject', 'timeout') | ts
```

## Invariants（Stub）

- **INV-MCP-01**: MCP 服务器必须先在 UI 注册才能被 agent 调用（不允许 auto-discover）
- **INV-MCP-02**: HITL 默认开启，不可配置关闭
- **INV-MCP-03**: 任何 MCP 工具调用必须在 30s 内完成（超时 → 拒绝）

## BDD Scenarios（Stub）

#### Scenario: 启停 MCP 服务器
Given 配置了 3 个 MCP servers，其中 2 个 enabled
When 用户在 Settings 切换第 3 个为 enabled
Then agent 下次 invoke 可用这个 server 的工具（重启 sidecar 后生效）

#### Scenario: 工具调用 HITL
Given agent 决定调用 mcp.github.create_issue(repo="x", title="bug")
When tool_call 触发
Then 前端弹窗显示参数 + 风险（写操作），等用户 approve/reject

#### Scenario: 审计 trace
When 一次 MCP 工具被拒绝
Then mcp_audit_log 写入 decision=reject + reason

## E2E Checklist

- [ ] Playwright: 注册 GitHub MCP server → agent 调用 create_issue → HITL 弹窗 → 决策 → 审计写入

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。
