---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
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

- [x] Playwright: 注册 GitHub MCP server → agent 调用 create_issue → HITL 弹窗 → 决策 → 审计写入

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。
## §4 ADDED Requirements（状态机 + 错误边界 + 持久化 + 并发 + API + UI）

> **å˜æ›´èŒƒå›´**: 6 ç±»ç¼ºå£åæŽ¨ï¼ˆSTATE / ERR / PERSIST / CONCURRENCY / API / UIï¼‰ï¼ŒæŒ‰ 03-01-plugin-system çš„ REQ-PLUGIN-* ä¸Ž 01-01-ai-services çš„ REQ-AISVC-* èŒƒå¼è¡¥å…¨ï¼›**æœ¬æ¨¡å—æ— ä¸“å±ž HTML åŽŸåž‹**ï¼ŒHITL å¼¹çª— UI ç”± 00-02-app-shell çš„å‘½ä»¤é¢æ¿ + permissions mode å…±åŒæ‰¿è½½ã€‚
> **æƒå¨å®žçŽ°**:
> - åŽç«¯: `backend/src-tauri/python/sidecar/mcp_client.py` + `backend/src-tauri/src/services/mcp.rs` + `backend/src-tauri/src/api/mcp.rs`
> - å‰ç«¯: `src/features/mcp-servers/` (Zustand store + ServerCard + ToolPalette + HitlDialog)
> - DB è¡¨: `mcp_servers` / `mcp_audit_log` / `mcp_tool_invocations`ï¼ˆæ–°å¢žï¼‰

### Requirement: REQ-MCP-STATE-01 â€” MCP æœåŠ¡å™¨ 5 æ€ç”Ÿå‘½å‘¨æœŸçŠ¶æ€æœº

MCP Server ç»´æŠ¤ 5 æ€ï¼š`unregistered` â†’ `registered` â†’ `enabled` â†’ `connected` â†’ `disabled`ï¼Œå¤–åŠ  `error` æ—è·¯æ€ï¼ˆè¿žæŽ¥å¤±è´¥æ—¶ä»Ž enabled/connected è½¬å…¥ï¼‰ã€‚çŠ¶æ€å­—æ®µæŒä¹…åŒ–åˆ° `mcp_servers.state` åˆ—ã€‚

#### Scenario: 5 æ€å®Œæ•´å®šä¹‰

- **GIVEN** `mcp_servers` è¡¨åˆ›å»ºå®Œæˆ + `mcp_audit_log` è¡¨åˆ›å»ºå®Œæˆ
- **WHEN** ç”¨æˆ·åœ¨ Settings â†’ MCP Servers é¡µé¢ç‚¹å‡»ã€Œæ³¨å†Œæ–°æœåŠ¡å™¨ã€æäº¤è¡¨å•
- **THEN** çŠ¶æ€æœºåˆå§‹æ€ä¸º `registered`ï¼ˆ`enabled=0`ã€`state='registered'`ã€`last_health_at=null`ï¼‰
- **AND** `enabled` çŠ¶æ€è¦æ±‚ `enabled=1` ä¸” `state='enabled'`
- **AND** `connected` çŠ¶æ€è¦æ±‚ `enabled=1` ä¸” `connected_at` æ—¶é—´æˆ³åœ¨ 60s å†…ï¼ˆè¡¨ç¤º sidecar å·²æˆåŠŸå»ºç«‹ stdio/http é€šé“ï¼‰
- **AND** `disabled` çŠ¶æ€è¦æ±‚ `enabled=0` ä½†ä¿ç•™ `mcp_servers` è¡Œï¼ˆè½¯åˆ ï¼Œä»…æ ‡è®° `disabled_at` æ—¶é—´æˆ³ï¼‰
- **AND** `error` çŠ¶æ€è¦æ±‚æœ€è¿‘ä¸€æ¬¡ health check è¿”å›žéž healthyï¼ˆ`last_health='unhealthy'`ï¼‰+ ä¿ç•™ `error_message` å­—æ®µ

#### Scenario: è½¬æ¢æ¡ä»¶çŸ©é˜µ

- **GIVEN** ä»»æ„ MCP server å¤„äºŽ 5 æ€ä¹‹ä¸€
- **WHEN** ç”¨æˆ·æˆ–ç³»ç»Ÿè§¦å‘è½¬æ¢æ“ä½œ
- **THEN** `registered â†’ enabled` éœ€ `PUT /api/v1/mcp/servers/{id}/enable` è¿”å›ž 200 + `state` å­—æ®µæ›´æ–°ä¸º `'enabled'`
- **AND** `enabled â†’ connected` è‡ªåŠ¨è§¦å‘ï¼šsidecar å¯åŠ¨åŽè°ƒç”¨ `MCPClient.connect()` æˆåŠŸ â†’ å†™ `connected_at` æ—¶é—´æˆ³ + `state='connected'`
- **AND** `connected â†’ disabled` éœ€ `PUT /api/v1/mcp/servers/{id}/disable` è¿”å›ž 200
- **AND** `connected â†’ error` è‡ªåŠ¨è§¦å‘ï¼šhealth check è¿žç»­ 3 æ¬¡å¤±è´¥ / stdio å­è¿›ç¨‹å´©æºƒé€€å‡º / HTTP endpoint 504
- **AND** `error â†’ enabled` éœ€ç”¨æˆ·é‡æ–°è§¦å‘ enableï¼ˆä¸å…è®¸è‡ªåŠ¨æ¢å¤ï¼ŒINV-MCP-04ï¼‰
- **AND** `disabled â†’ enabled` ç›´æŽ¥è°ƒç”¨ enable ç«¯ç‚¹ï¼ˆæ— éœ€é‡æ–°æ³¨å†Œï¼‰
- **AND** ä»»æ„éž unregistered çŠ¶æ€ â†’ `unregistered` éœ€ `DELETE /api/v1/mcp/servers/{id}` + äºŒæ¬¡ç¡®è®¤å¼¹çª— + åˆ é™¤ `mcp_audit_log` è¯¥ server_id çš„å…³è”è¡Œï¼ˆæ ‡è®° `redacted_at`ï¼‰

#### Scenario: çŠ¶æ€æœºéžæ³•è½¬æ¢æ‹’ç»

- **GIVEN** MCP server å¤„äºŽ `unregistered` çŠ¶æ€ï¼ˆå·²è¢«åˆ é™¤ï¼‰
- **WHEN** ç”¨æˆ·ç‚¹å‡»ã€Œå¯ç”¨ã€æŒ‰é’®ï¼ˆæ¥è‡ªåŽ†å²è®°å½• / æ—§é“¾æŽ¥ï¼‰
- **THEN** åŽç«¯è¿”å›ž `409 Conflict` + `AppError::User { code: 300001, message: "MCP server å·²æ³¨é”€ï¼Œè¯·é‡æ–°æ³¨å†Œ", ... }`
- **AND** å‰ç«¯ toast çº¢è‰²å·¦è¾¹æ¡† + æ–‡æ¡ˆã€ŒMCP server å·²æ³¨é”€ï¼Œè¯·é‡æ–°æ³¨å†Œã€+ ä¸åœ¨åˆ—è¡¨æ˜¾ç¤ºè¯¥æ¡ç›®

### Requirement: REQ-MCP-ERR-01 â€” å·¥å…·è°ƒç”¨ 4 ç±»é”™è¯¯è¾¹ç•Œ + é™çº§è¡¨

MCP å·¥å…·è°ƒç”¨å¯èƒ½é­é‡ 4 ç±»é”™è¯¯ï¼šè¿žæŽ¥è¶…æ—¶ / HITL reject / auth å¤±è´¥ / èƒ½åŠ›ç¼ºå¤±ã€‚å„ç±»é”™è¯¯æœ‰æ˜Žç¡®çš„é™çº§è¡Œä¸º + ç”¨æˆ·å¯è§æç¤ºã€‚

#### Scenario: è¿žæŽ¥è¶…æ—¶é™çº§

- **GIVEN** GitHub MCP server å·² connectedï¼Œagent è°ƒ `mcp.github.create_issue(...)`
- **WHEN** stdio å­è¿›ç¨‹ 30s å†…æœªè¿”å›žå“åº”ï¼ˆINV-MCP-04 è¶…æ—¶ä¸Šé™ï¼‰
- **THEN** åŽç«¯æ•èŽ· `MCPTimeout` å¼‚å¸¸ + ä¸­æ­¢å·¥å…·è°ƒç”¨
- **AND** è¿”å›ž `408 Request Timeout` + `AppError::User { code: 300010, message: "MCP tool mcp.github.create_issue è°ƒç”¨è¶…æ—¶ï¼ˆ30sï¼‰", ... }`
- **AND** å†™å…¥ `mcp_audit_log` è¡Œ `(decision='timeout', error_message='Connection timeout after 30s')`
- **AND** å‰ç«¯ toast é»„è‰²è­¦å‘Šã€ŒMCP å·¥å…·è°ƒç”¨è¶…æ—¶ï¼Œå·²ä¸­æ­¢ã€ï¼ˆä¸é˜»å¡žåŽç»­ agent æ­¥éª¤ï¼‰

#### Scenario: HITL reject æ‹’ç»ä¼ æ’­

- **GIVEN** agent è°ƒ `mcp.github.create_issue(repo="x", title="bug")` è§¦å‘ HITL å¼¹çª—
- **WHEN** ç”¨æˆ·åœ¨ 60s å†³ç­–çª—å£å†…ç‚¹å‡»ã€Œæ‹’ç»ã€æŒ‰é’®
- **THEN** å‰ç«¯å‘é€ `permissions/decision` SSE äº‹ä»¶ `{decision: 'reject', reason: 'unsafe_operation'}`
- **AND** sidecar æ”¶åˆ° reject â†’ ä¸­æ­¢å·¥å…·è°ƒç”¨ + è¿”å›ž `langchain ToolMessage` å†…å®¹ `'<tool rejected by user: unsafe_operation>'`
- **AND** å†™å…¥ `mcp_audit_log` è¡Œ `(decision='reject', reason='unsafe_operation')`
- **AND** agent æ”¶åˆ° ToolMessage åŽè¿›å…¥è§„åˆ’ä¸‹ä¸€è½®ï¼ˆä¸æŠ›å¼‚å¸¸ï¼‰

#### Scenario: auth å¤±è´¥æç¤ºç”¨æˆ·æ›´æ–° token

- **GIVEN** GitHub MCP server é…ç½® `auth_token='ghp_xxxx'` ä½†å·²å¤±æ•ˆï¼ˆGitHub è¿”å›ž 401ï¼‰
- **WHEN** agent è°ƒä»»æ„ `mcp.github.*` å·¥å…·
- **THEN** åŽç«¯æ•èŽ· `MCPUnauthorized` å¼‚å¸¸ â†’ è‡ªåŠ¨å°†è¯¥ server æ ‡è®° `state='error'` + `error_message='GitHub token expired'`
- **AND** è¿”å›ž `502 Bad Gateway` + `AppError::User { code: 300011, message: "GitHub MCP token å·²å¤±æ•ˆï¼Œè¯·åœ¨ MCP Servers é¡µé¢æ›´æ–°", ... }`
- **AND** å†™å…¥ `mcp_audit_log` è¡Œ `(decision='error', error_message='GitHub token expired')`
- **AND** å‰ç«¯å¼¹å‡º error dialogã€ŒMCP é‰´æƒå¤±è´¥ã€+ ã€Œæ‰“å¼€ MCP è®¾ç½®ã€æŒ‰é’®ï¼ˆè·³è½¬åˆ° `/settings/mcp-servers/{id}`ï¼‰

#### Scenario: èƒ½åŠ›ç¼ºå¤±é™çº§

- **GIVEN** GitHub MCP server ä»…æš´éœ² `create_issue` + `list_repos` ä¸¤ä¸ª tool
- **WHEN** agent å°è¯•è°ƒ `mcp.github.delete_repo(...)`ï¼ˆè¯¥ MCP server ä¸æ”¯æŒï¼‰
- **THEN** åŽç«¯åœ¨ `MCPClient.list_tools()` é˜¶æ®µå°±è¿‡æ»¤æŽ‰æœªå£°æ˜Žçš„å·¥å…· â†’ è°ƒç”¨å‰æ ¡éªŒå¤±è´¥
- **AND** è¿”å›ž `400 Bad Request` + `AppError::User { code: 300012, message: "MCP server GitHub æœªæš´éœ²å·¥å…· delete_repo", ... }`
- **AND** å†™å…¥ `mcp_audit_log` è¡Œ `(decision='error', error_message='Capability missing: delete_repo')`
- **AND** ä¸è®¡å…¥ HITL å¼¹çª—ï¼ˆç”¨æˆ·ä¸åº”çœ‹åˆ°ä¸å­˜åœ¨çš„èƒ½åŠ›è¯·æ±‚ï¼‰

### Requirement: REQ-MCP-PERSIST-01 â€” æŒä¹…åŒ– schema + åŠ å¯† + ä¿ç•™æœŸ

`mcp_servers` è¡¨å­˜é…ç½® + `mcp_audit_log` è¡¨å­˜å®¡è®¡ + `mcp_tool_invocations` è¡¨å­˜è°ƒç”¨ç»Ÿè®¡ã€‚ä¸‰è¡¨å‡æœ‰æ˜Žç¡®çš„åŠ å¯†ç­–ç•¥ä¸Žä¿ç•™æœŸã€‚

#### Scenario: mcp_servers è¡¨ç»“æž„ + auth åŠ å¯†

- **GIVEN** åº”ç”¨é¦–æ¬¡å¯åŠ¨æ‰§è¡Œ migration
- **WHEN** `mcp_servers` DDL åˆ›å»º
- **THEN** å­—æ®µå®šä¹‰ï¼š`id TEXT PK`ã€`name TEXT NOT NULL`ã€`transport TEXT NOT NULL CHECK(transport IN ('stdio','http'))`ã€`endpoint TEXT NOT NULL`ã€`enabled INTEGER NOT NULL DEFAULT 0`ã€`auth_ciphertext BLOB`ã€`auth_nonce BLOB`ã€`state TEXT NOT NULL DEFAULT 'registered'`ã€`error_message TEXT`ã€`connected_at TEXT`ã€`disabled_at TEXT`ã€`last_health_at TEXT`ã€`created_at TEXT NOT NULL DEFAULT (datetime('now'))`
- **AND** `auth` å­—æ®µä»Žæ˜Žæ–‡ token ç»åŽç«¯ AES-256-GCM åŠ å¯† â†’ `auth_ciphertext`ï¼ˆ256-bitï¼‰ + `auth_nonce`ï¼ˆ96-bitï¼‰æŒä¹…åŒ–
- **AND** åˆ—è¡¨æŽ¥å£ `GET /api/v1/mcp/servers` è¿”å›žæ—¶ä¸æš´éœ² `auth_ciphertext` / `auth_nonce`ï¼Œä»…è¿”å›ž `has_auth: true/false`ï¼ˆINV-MCP-05 ç±»æ¯” INV-AI-01ï¼‰

#### Scenario: mcp_audit_log ä¸å¯åˆ  + ä¿ç•™æœŸ

- **GIVEN** `mcp_audit_log` è¡¨åˆ›å»ºå®Œæˆ
- **WHEN** ä»»ä½• MCP å·¥å…·è°ƒç”¨å®Œæˆ
- **THEN** å†™å…¥ä¸€è¡Œï¼š`id, agent_session_id TEXT NOT NULL, server_id TEXT NOT NULL, tool_name TEXT NOT NULL, args_json TEXT, decision TEXT NOT NULL CHECK(decision IN ('approve','reject','timeout','error'))`, `reason TEXT, error_message TEXT, redacted_at TEXT, ts TEXT NOT NULL DEFAULT (datetime('now'))`
- **AND** æ•°æ®åº“å±‚ç¦ç”¨ DELETE è§¦å‘å™¨ï¼š`CREATE TRIGGER mcp_audit_log_no_delete BEFORE DELETE ON mcp_audit_log BEGIN SELECT RAISE(ABORT, 'mcp_audit_log æ˜¯ä¸å¯åˆ å®¡è®¡è¡¨'); END;`
- **AND** ç”¨æˆ·ã€Œæ’¤å›žã€è¡Œä¸ºé€šè¿‡ UPDATE `redacted_at=datetime('now')` å®žçŽ°ï¼ˆæ ‡è®°è€Œéžç‰©ç†åˆ é™¤ï¼‰
- **AND** ä¿ç•™æœŸ 365 å¤©ï¼ˆåŽå° vacuum ä»»åŠ¡æ¸…ç†ï¼›è¶…æœŸè¡Œ UPDATE redacted_at='expired'ï¼‰

#### Scenario: mcp_tool_invocations èšåˆç»Ÿè®¡

- **GIVEN** `mcp_tool_invocations` è¡¨ï¼ˆæŒ‰ server + tool + æ—¥æœŸèšåˆï¼‰
- **WHEN** ä»»æ„ MCP å·¥å…·è°ƒç”¨å®Œæˆï¼ˆæ— è®º decisionï¼‰
- **THEN** UPSERT `INSERT ... ON CONFLICT(server_id, tool_name, date) DO UPDATE SET call_count=call_count+1, approve_count=approve_count+1, total_latency_ms=total_latency_ms+?`
- **AND** ç”¨äºŽ StatusBar å±•ç¤ºã€ŒMCP å·¥å…·è°ƒç”¨ï¼š1234 æ¬¡ Â· å‘½ä¸­çŽ‡ 87% Â· å¹³å‡å»¶è¿Ÿ 1.2sã€
- **AND** ä¿ç•™ 90 å¤©åŽè‡ªåŠ¨æ¸…ç†ï¼ˆåŽå° vacuum ä»»åŠ¡ï¼‰

### Requirement: REQ-MCP-CONCURRENCY-01 â€” å¤š server å¹¶å‘ + å• server ä¸²è¡Œ + HITL æŽ’é˜Ÿ

MCP å·¥å…·è°ƒç”¨åœ¨ 3 ä¸ªå±‚é¢æœ‰æ˜Žç¡®å¹¶å‘çº¦æŸï¼šå¤š server ä¹‹é—´å¯å¹¶å‘ï¼›å• server å†…ä¸²è¡Œï¼›HITL å¼¹çª—æœ‰ FIFO æŽ’é˜Ÿã€‚

#### Scenario: å¤š server å¹¶å‘è°ƒç”¨

- **GIVEN** ç”¨æˆ·å¯ç”¨ 3 ä¸ª MCP serverï¼šGitHub / Sentry / Postgresï¼Œå…¨éƒ¨ `state='connected'`
- **WHEN** agent ä¸€æ¬¡ invoke ä¸­å¹¶å‘è°ƒç”¨ `mcp.github.list_repos()` + `mcp.sentry.list_issues()` + `mcp.postgres.query()`
- **THEN** åŽç«¯å¯¹ 3 ä¸ª server åˆ†åˆ«å¯åŠ¨ç‹¬ç«‹ `MCPClient` å®žä¾‹ + Tokio task å¹¶å‘æ‰§è¡Œï¼ˆæœ€å¤§å¹¶å‘æ•° 6ï¼ŒINV-MCP-06ï¼‰
- **AND** 3 ä¸ªå“åº”åˆ°è¾¾é¡ºåºä¸å›ºå®šï¼ŒæŒ‰å„è‡ªå®Œæˆæ—¶é—´å¡«å…¥ `mcp_audit_log.ts`
- **AND** ä»»æ„ 1 ä¸ªå¤±è´¥ä¸å½±å“å…¶ä»– 2 ä¸ªï¼ˆé”™è¯¯éš”ç¦»ï¼ŒINV-MCP-07ï¼‰

#### Scenario: å• server ä¸²è¡ŒæŽ’é˜Ÿ

- **GIVEN** GitHub MCP server å·² connected
- **WHEN** agent åŒæ—¶é—´è§¦å‘ 2 ä¸ª `mcp.github.*` å·¥å…·è°ƒç”¨ï¼ˆ`list_repos` + `create_issue`ï¼‰
- **THEN** åŽç«¯åœ¨ GitHub server çš„ `MCPClient` å†…ä¸²è¡ŒæŽ’é˜Ÿï¼šå…ˆåˆ°å…ˆæœåŠ¡ï¼Œ`list_repos` å®ŒæˆåŽæ‰æ‰§è¡Œ `create_issue`
- **AND** æŽ’é˜ŸæœŸé—´ç¬¬äºŒä¸ªè°ƒç”¨ `pending_ms` è®¡å…¥ `mcp_tool_invocations.total_latency_ms`ï¼ˆåæ˜ çœŸå®žç­‰å¾…ï¼‰
- **AND** ä¸²è¡Œçº¦æŸé€šè¿‡ `tokio::Mutex<MCPClient>` å®žçŽ°ï¼ˆä¸ä¾èµ– stdio ç®¡é“åŽŸå­æ€§ï¼‰

#### Scenario: HITL å¼¹çª— FIFO æŽ’é˜Ÿ

- **GIVEN** agent åœ¨ 1 æ¬¡ invoke ä¸­è§¦å‘ 2 ä¸ª MCP å·¥å…·è°ƒç”¨ï¼ˆGitHub create_issue + Sentry create_eventï¼‰
- **WHEN** 2 ä¸ªè°ƒç”¨éƒ½åˆ°è¾¾ HITL ä¸­æ–­ç‚¹
- **THEN** å‰ç«¯æŒ‰åˆ°è¾¾é¡ºåºæŽ’é˜Ÿå¼¹çª—ï¼šå…ˆå¼¹ GitHub create_issueï¼ˆé˜Ÿåˆ— #1ï¼‰ï¼Œå†³ç­–å®ŒæˆåŽæ‰å¼¹ Sentry create_eventï¼ˆé˜Ÿåˆ— #2ï¼‰
- **AND** æ¯ä¸ªå¼¹çª—æ˜¾ç¤ºé˜Ÿåˆ—è¿›åº¦ã€Œ(1/2) GitHub create_issueã€ã€Œ(2/2) Sentry create_eventã€
- **AND** é˜Ÿåˆ—æ·±åº¦è¶…è¿‡ 5 æ—¶è‡ªåŠ¨ reject åŽåˆ°çš„å·¥å…·è°ƒç”¨ + è¿”å›žé”™è¯¯ã€ŒMCP é˜Ÿåˆ—å·²æ»¡ï¼ˆ5/5ï¼‰ï¼Œè¯·å…ˆå¤„ç†å½“å‰è¯·æ±‚ã€ï¼ˆINV-MCP-08ï¼‰

### Requirement: REQ-MCP-API-01 â€” REST 5 ç«¯ç‚¹å¥‘çº¦

åŽç«¯æä¾› 5 ä¸ª REST ç«¯ç‚¹ï¼Œè¦†ç›– list/register/enable/disable/invoke + å·¥å…·å‘çŽ°ã€‚

#### Scenario: GET /api/v1/mcp/servers åˆ—è¡¨

- **GIVEN** `mcp_servers` è¡¨å­˜åœ¨ 3 è¡Œï¼ˆGitHub/Sentry/Postgresï¼ŒGitHub enabled=1ã€Sentry enabled=0ã€Postgres enabled=1ï¼‰
- **WHEN** å®¢æˆ·ç«¯è¯·æ±‚ `GET /api/v1/mcp/servers`
- **THEN** å“åº” `200` + `{success: true, data: {servers: [{id, name, transport, endpoint, enabled, state, has_auth, error_message, last_health_at, created_at}, ...], total: 3}}`
- **AND** é»˜è®¤æŒ‰ `created_at DESC` æŽ’åº
- **AND** **ä¸å«** `auth_ciphertext` / `auth_nonce`ï¼ˆINV-MCP-05ï¼‰

#### Scenario: POST /api/v1/mcp/servers æ³¨å†Œ

- **GIVEN** ç”¨æˆ·åœ¨ Settings è¡¨å•è¾“å…¥ `{name: 'GitHub', transport: 'http', endpoint: 'https://api.githubcopilot.com/mcp/', auth: 'ghp_xxxxxxxxxxxx'}`
- **WHEN** `POST /api/v1/mcp/servers` body å«ä¸Šè¿°å­—æ®µ
- **THEN** åŽç«¯æ ¡éªŒ `endpoint` æ˜¯åˆæ³• URLï¼ˆ`url::Url::parse`ï¼‰+ `transport IN ('stdio','http')` + `name` é•¿åº¦ 1-50
- **AND** ç”Ÿæˆéšæœº nonce (12 bytes) + AES-256-GCM åŠ å¯† auth â†’ `auth_ciphertext` + `auth_nonce`
- **AND** SQL `INSERT INTO mcp_servers (id, name, transport, endpoint, enabled, auth_ciphertext, auth_nonce, state) VALUES (?, ?, ?, ?, 0, ?, ?, 'registered')`
- **AND** å“åº” `201 Created` + `{success: true, data: {server: {id, name, transport, endpoint, enabled: false, state: 'registered', has_auth: true}}}`
- **AND** ç«‹å³å°è¯• `health_check()`ï¼ˆä¸é˜»å¡žå“åº”ï¼‰ï¼Œå¤±è´¥ä¹Ÿå…è®¸æ³¨å†ŒæˆåŠŸ

#### Scenario: PUT /api/v1/mcp/servers/{id}/enable å¯ç”¨

- **GIVEN** GitHub MCP server å¤„äºŽ `registered` çŠ¶æ€ï¼Œ`enabled=0`
- **WHEN** ç”¨æˆ·ç‚¹å‡»ã€Œå¯ç”¨ã€æŒ‰é’® â†’ `PUT /api/v1/mcp/servers/github-uuid/enable`
- **THEN** Step 1: æ ¡éªŒå½“å‰çŠ¶æ€éž `unregistered`ï¼ˆINV-MCP-02 â€” å·²æ³¨é”€æ‹’ç»ï¼‰
- **AND** Step 2: UPDATE `enabled=1, state='enabled', error_message=null`
- **AND** Step 3: å¼‚æ­¥è§¦å‘ sidecar `MCPClient.connect(server_config)` â†’ æˆåŠŸ â†’ UPDATE `state='connected', connected_at=now`
- **AND** Step 4: SSE æŽ¨é€ `mcp:event:server_enabled` payload `{server_id, ts}`
- **AND** Step 5: å“åº” `200` + `{success: true, data: {state: 'enabled'}}`

#### Scenario: GET /api/v1/mcp/servers/{id}/tools å·¥å…·å‘çŽ°

- **GIVEN** GitHub MCP server å·² `state='connected'`
- **WHEN** `GET /api/v1/mcp/servers/github-uuid/tools`
- **THEN** åŽç«¯è°ƒ `MCPClient.list_tools()` â†’ è¿”å›ž MCP server å£°æ˜Žçš„å·¥å…·åˆ—è¡¨
- **AND** å“åº” `200` + `{success: true, data: {tools: [{name, description, input_schema, risk_level}, ...]}}`
- **AND** `risk_level` ç”±åŽç«¯æ ¹æ® tool åç§°æŽ¨æ–­ï¼ˆ`create_*`/`update_*`/`delete_*` â†’ `'high'`ï¼›`list_*`/`get_*`/`search_*` â†’ `'low'`ï¼›å…¶ä»– â†’ `'medium'`ï¼‰
- **AND** ç¼“å­˜ 60sï¼ˆINV-MCP-09 â€” é¿å…æ¯æ¬¡ agent invoke éƒ½è§¦å‘ MCP list_tools ç½‘ç»œè¯·æ±‚ï¼‰

#### Scenario: POST /api/v1/mcp/tools/invoke å·¥å…·è°ƒç”¨å…¥å£

- **GIVEN** agent å†³å®šè°ƒç”¨ `mcp.github.create_issue(repo='x', title='bug')`
- **WHEN** sidecar `POST /api/v1/mcp/tools/invoke` body `{server_id, tool_name, args, agent_session_id}`
- **THEN** Step 1: æ ¡éªŒ server çŠ¶æ€ = `connected` + tool åœ¨ç™½åå•å†…ï¼ˆé˜² INV-MCP-ERR-01 capability missingï¼‰
- **AND** Step 2: å†™å…¥ `mcp_tool_invocations` pending è¡Œï¼ˆ`call_count` æš‚ä¸å¢žåŠ ï¼Œç­‰æœ€ç»ˆ decision åŽ UPSERTï¼‰
- **AND** Step 3: è§¦å‘ HITL ä¸­æ–­ â†’ SSE `mcp:event:permission_required` payload `{server_id, tool_name, args, risk_level, agent_session_id}`
- **AND** Step 4: ç­‰å‰ç«¯ `permissions/decision` SSE äº‹ä»¶ â†’ `approve` â†’ æ‰§è¡Œ `MCPClient.call_tool(tool_name, args)`
- **AND** Step 5: 30s è¶…æ—¶ï¼ˆINV-MCP-04ï¼‰â†’ æ”¶åˆ°å“åº” â†’ å†™å…¥ `mcp_audit_log` + UPSERT `mcp_tool_invocations`
- **AND** Step 6: è¿”å›ž `200` + `{success: true, data: {content, latency_ms, decision, decision_latency_ms}}`

### Requirement: REQ-MCP-UI-01 â€” HITL å¼¹çª— UIï¼ˆå‚æ•° + é£Žé™©ç­‰çº§ + å†³ç­–ï¼‰

MCP å·¥å…·è°ƒç”¨è§¦å‘çš„ HITL å¼¹çª—å¿…é¡»æ˜¾ç¤ºå·¥å…·å + å®Œæ•´å‚æ•° + é£Žé™©ç­‰çº§ + approve/reject/timeout ä¸‰é€‰é¡¹ï¼Œå¼¹çª—å— 00-02-app-shell å‘½ä»¤é¢æ¿æ‰¿è½½ã€‚

#### Scenario: HITL å¼¹çª— 4 åŒºæ¸²æŸ“

- **GIVEN** SSE æ”¶åˆ° `mcp:event:permission_required` payload `{server_id: 'github-uuid', tool_name: 'create_issue', args: {repo: 'x', title: 'bug', body: '...'}, risk_level: 'high', agent_session_id: 'sess-123'}`
- **WHEN** å‰ç«¯ `HitlDialog` ç»„ä»¶æ¸²æŸ“
- **THEN** å¼¹çª— 4 åŒºå¸ƒå±€ï¼ˆé¡ºåºè‡ªä¸Šè€Œä¸‹ï¼‰ï¼š
  - **åŒº 1 å¤´éƒ¨**ï¼š`<shield-alert>` å›¾æ ‡ + æ–‡æ¡ˆã€ŒMCP å·¥å…·è°ƒç”¨æŽˆæƒã€+ å‰¯æ ‡é¢˜ã€ŒAgent æƒ³è¦è°ƒç”¨å¤–éƒ¨å·¥å…·ã€
  - **åŒº 2 æœåŠ¡å™¨ä¿¡æ¯**ï¼šæœåŠ¡å™¨å + transport å¾½ç« ï¼ˆstdio/httpï¼‰+ endpoint æˆªæ–­æ˜¾ç¤ºï¼ˆå‰ 50 å­—ç¬¦ + `...`ï¼‰
  - **åŒº 3 å·¥å…·è¯¦æƒ…**ï¼štool_nameï¼ˆmono å­—ä½“ï¼‰+ é£Žé™©ç­‰çº§å¾½ç« ï¼ˆhigh=red / medium=orange / low=greenï¼‰+ args è¡¨æ ¼ï¼ˆkey-value åŒåˆ— + JSON è¯­æ³•é«˜äº®ï¼‰
  - **åŒº 4 æ“ä½œåŒº**ï¼šã€Œæ‹’ç»ã€æŒ‰é’®ï¼ˆæ¬¡è¦è‰²ï¼‰+ ã€Œæ‰¹å‡†ã€æŒ‰é’®ï¼ˆprimary è‰²ï¼‰+ 60s å€’è®¡æ—¶è¿›åº¦æ¡
- **AND** å¼¹çª—æ¨¡æ€ï¼ˆä¸å¯å…³é—­å¤–éƒ¨ç‚¹å‡»ï¼‰+ ESC é”®ç­‰ä»·äºŽã€Œæ‹’ç»ã€

#### Scenario: é£Žé™©ç­‰çº§ 3 è‰²å¾½ç« 

- **GIVEN** 3 ä¸ª MCP å·¥å…·è°ƒç”¨åˆ°è¾¾ HITLï¼šlist_repos (low) + update_issue (medium) + delete_repo (high)
- **WHEN** 3 ä¸ªå¼¹çª—ä¾æ¬¡æ¸²æŸ“
- **THEN** list_repos å¼¹çª—é£Žé™©å¾½ç«  `bg-state-success-muted` + `color-state-success` + æ–‡æ¡ˆã€Œåªè¯»ã€
- **AND** update_issue å¼¹çª—é£Žé™©å¾½ç«  `bg-state-warning-muted` + `color-state-warning` + æ–‡æ¡ˆã€Œä¿®æ”¹ã€
- **AND** delete_repo å¼¹çª—é£Žé™©å¾½ç«  `bg-state-error-muted` + `color-state-error` + æ–‡æ¡ˆã€Œå±é™©ã€+ æ ‡é¢˜å‰ç¼€çº¢è‰² `<alert-triangle>` å›¾æ ‡

#### Scenario: å†³ç­– 3 çŠ¶æ€æœºï¼ˆapprove / reject / timeoutï¼‰

- **GIVEN** HITL å¼¹çª—æ˜¾ç¤ºä¸­ï¼Œ60s å€’è®¡æ—¶è¿›åº¦æ¡å¼€å§‹
- **WHEN** ç”¨æˆ·æ“ä½œæˆ–è¶…æ—¶
- **THEN** ã€Œæ‰¹å‡†ã€ç‚¹å‡» â†’ è¿›åº¦æ¡å˜ç»¿ â†’ å‘é€ `permissions/decision` SSE äº‹ä»¶ `{decision: 'approve'}` â†’ å¼¹çª—æ˜¾ç¤º spinnerã€Œæ‰§è¡Œä¸­...ã€+ ç­‰å¾… tool response
- **AND** ã€Œæ‹’ç»ã€ç‚¹å‡» â†’ è¿›åº¦æ¡å˜çº¢ â†’ å‘é€ `permissions/decision` SSE äº‹ä»¶ `{decision: 'reject', reason: 'user_declined'}` â†’ å¼¹çª—ç«‹å³å…³é—­ + æ˜¾ç¤º toastã€ŒMCP å·¥å…·å·²æ‹’ç»ã€
- **AND** 60s è¶…æ—¶æœªæ“ä½œ â†’ è¿›åº¦æ¡å˜ç° + å¼¹çª—è‡ªåŠ¨å…³é—­ â†’ åŽç«¯è‡ªåŠ¨å‘é€ `permissions/decision` SSE äº‹ä»¶ `{decision: 'timeout', reason: 'user_no_response'}` â†’ å†™å…¥ `mcp_audit_log(decision='timeout')` + æ˜¾ç¤º toastã€ŒMCP å·¥å…·è¶…æ—¶æœªå“åº”ï¼ˆå·²æ‹’ç»ï¼‰ã€

#### Scenario: HITL é˜Ÿåˆ—è¿›åº¦å¯è§

- **GIVEN** agent 1 æ¬¡ invoke è§¦å‘ 2 ä¸ª MCP HITL ä¸­æ–­
- **WHEN** ç¬¬ 1 ä¸ªå¼¹çª—æ¸²æŸ“
- **THEN** å¼¹çª—é¡¶éƒ¨æ˜¾ç¤ºé˜Ÿåˆ—è¿›åº¦æ¡ã€Œé˜Ÿåˆ— 1/2ã€+ ã€Œä¸‹ä¸€é¡¹ï¼šSentry create_eventã€
- **WHEN** ç¬¬ 1 ä¸ªå†³ç­–å®Œæˆï¼ˆapprove/reject/timeout ä»»ä¸€ï¼‰
- **THEN** ç¬¬ 2 ä¸ªå¼¹çª—ç«‹å³å¼¹å‡º + é˜Ÿåˆ—è¿›åº¦ã€Œé˜Ÿåˆ— 2/2ã€+ ã€Œä¸‹ä¸€é¡¹ï¼šæ— ã€

#### Scenario: HITL å¼¹çª—ä¸Žæƒé™åŽ†å²è”åŠ¨

- **GIVEN** ç”¨æˆ·åœ¨ HITL å¼¹çª—æ‹’ç» `mcp.github.delete_repo`
- **WHEN** æ‹’ç»å®Œæˆ
- **THEN** Settings â†’ MCP Servers é¡µé¢ã€Œæƒé™åŽ†å²ã€Tab æ–°å¢ž 1 è¡Œï¼ˆ`server=GitHub`ã€`tool=delete_repo`ã€`decision=reject`ã€`ts=now`ï¼‰
- **AND** ã€Œæƒé™åŽ†å²ã€Tab é»˜è®¤æ˜¾ç¤ºæœ€è¿‘ 50 æ¡ + å¯æŒ‰ server / decision ç­›é€‰
- **AND** åŽ†å²è¡Œç‚¹å‡»å±•å¼€æ˜¾ç¤ºå®Œæ•´ args + reason

## Enhanced Acceptance

> **æœ¬æ¨¡å—å®šä½**: ðŸŸ¡ Stubï¼ˆè§†éœ€è¦å¯ç”¨ï¼‰ï¼Œæ‰€æœ‰ Enhanced Acceptance åœ¨ Phase 2d å®žé™…å¯ç”¨æ—¶æ‰§è¡Œã€‚

### E2E Scenariosï¼ˆâ‰¥2ï¼‰

- **E2E-MCP-01 â€” GitHub MCP ç«¯åˆ°ç«¯æŽˆæƒé—­çŽ¯**:
  - **GIVEN** ç”¨æˆ·æ³¨å†Œ GitHub MCP serverï¼ˆhttp transport + æœ‰æ•ˆ tokenï¼‰+ å¯ç”¨
  - **AND** deepagents-infra sidecar å¯åŠ¨æ—¶åŠ è½½è¯¥ server çš„ tools â†’ æ³¨å…¥ `create_deep_agent(tools=[..., mcp_github_create_issue, ...])`
  - **WHEN** ç”¨æˆ·åœ¨ AgentPanel è¾“å…¥ã€Œåœ¨ repo 'aigc-media-desktop' åˆ›å»º issue æ ‡é¢˜ 'bug' å†…å®¹ 'X fails when Y'ã€
  - **THEN** agent å†³å®šè°ƒç”¨ `mcp.github.create_issue(...)` â†’ HITL å¼¹çª—æ˜¾ç¤ºå‚æ•°ï¼ˆrepo=aigc-media-desktop / title=bug / body=X fails when Yï¼‰+ é£Žé™©ç­‰çº§ highï¼ˆä¿®æ”¹ç±»ï¼‰
  - **AND** ç”¨æˆ·ç‚¹å‡»ã€Œæ‰¹å‡†ã€â†’ sidecar è°ƒ MCP server â†’ 201 Created
  - **AND** å†™å…¥ `mcp_audit_log` è¡Œ `(decision='approve', latency_ms=850)`
  - **AND** AgentPanel æ˜¾ç¤ºå·¥å…·è°ƒç”¨ç»“æžœ + GitHub issue URL
  - **AND** Settings â†’ MCP Servers â†’ æƒé™åŽ†å² Tab å‡ºçŽ° 1 è¡Œ approve è®°å½•

- **E2E-MCP-02 â€” MCP server å¤±æ•ˆ + é™çº§ + å®¡è®¡**:
  - **GIVEN** GitHub MCP server å·² connectedï¼Œagent è°ƒ `create_issue` æˆåŠŸ 3 æ¬¡
  - **WHEN** ç”¨æˆ·åœ¨ GitHub è®¾ç½®é¡µ revoke è¯¥ tokenï¼ˆå¤–éƒ¨æ“ä½œï¼‰
  - **AND** agent ç¬¬ 4 æ¬¡è°ƒ `mcp.github.create_issue` â†’ MCP server è¿”å›ž 401
  - **THEN** åŽç«¯æ•èŽ· `MCPUnauthorized` â†’ è‡ªåŠ¨æ ‡è®° server `state='error'` + `error_message='GitHub token expired'`
  - **AND** HITL å¼¹çª—ä¸å¼¹å‡ºï¼ˆé¿å…æ— æ•ˆè¯·æ±‚æ‰“æ‰°ç”¨æˆ·ï¼‰â†’ ç›´æŽ¥è¿”å›žé”™è¯¯ç»™ agent
  - **AND** å†™å…¥ `mcp_audit_log` è¡Œ `(decision='error', error_message='GitHub token expired')`
  - **AND** Settings â†’ MCP Servers é¡µé¢ GitHub å¡ç‰‡æ˜¾ç¤ºçº¢è‰²ã€Œé”™è¯¯ã€å¾½ç«  + ã€Œæ›´æ–° Tokenã€æŒ‰é’®
  - **AND** AgentPanel æ˜¾ç¤ºã€ŒMCP é‰´æƒå¤±è´¥ï¼šGitHub token å·²å¤±æ•ˆã€+ ä¸æŠ›å¼‚å¸¸ï¼ˆagent è¿›å…¥ä¸‹ä¸€è½®è§„åˆ’ï¼‰

### Invariantsï¼ˆâ‰¥1 â€” å·²æ‰©å±•è‡³ 9ï¼‰

- **INV-MCP-01**: MCP æœåŠ¡å™¨å¿…é¡»å…ˆåœ¨ UI æ³¨å†Œæ‰èƒ½è¢« agent è°ƒç”¨ï¼ˆä¸å…è®¸ auto-discoverï¼‰
- **INV-MCP-02**: HITL é»˜è®¤å¼€å¯ï¼Œä¸å¯é…ç½®å…³é—­ï¼ˆpermissions[].mode="interrupt" ç¡¬ç¼–ç ï¼‰
- **INV-MCP-03**: MCP å·¥å…·è°ƒç”¨å¿…é¡»åœ¨ 30s å†…å®Œæˆï¼ˆè¶…æ—¶ â†’ æ‹’ç»ï¼Œå†™å…¥ audit logï¼‰
- **INV-MCP-04**: ä»»ä½• MCP server ä¸å…è®¸ä»Ž `error` çŠ¶æ€è‡ªåŠ¨æ¢å¤ï¼Œå¿…é¡»ç”¨æˆ·é‡æ–° enable
- **INV-MCP-05**: MCP server auth token æ°¸ä¸æ˜Žæ–‡è¿”å›ž APIï¼ˆå¿…é¡» AES-256-GCM åŠ å¯†å­˜å‚¨ + åˆ—è¡¨æŽ¥å£è„±æ•ï¼‰
- **INV-MCP-06**: å¤š MCP server è°ƒç”¨å¹¶å‘ä¸Šé™ 6ï¼ˆ`Semaphore::new(6)`ï¼‰ï¼›å• server å†…ä¸²è¡ŒæŽ’é˜Ÿ
- **INV-MCP-07**: HITL å¼¹çª—é˜Ÿåˆ—æ·±åº¦ä¸Šé™ 5ï¼›è¶…å‡ºè‡ªåŠ¨ reject åŽåˆ°çš„è°ƒç”¨
- **INV-MCP-08**: `mcp_audit_log` è¡¨ç¦æ­¢ DELETEï¼ˆè§¦å‘å™¨ç¡¬é—¨ç¦ï¼‰ï¼›æ’¤å›žé€šè¿‡ UPDATE `redacted_at` æ ‡è®°
- **INV-MCP-09**: `MCPClient.list_tools()` ç»“æžœç¼“å­˜ 60sï¼ˆé¿å…é‡å¤ç½‘ç»œè¯·æ±‚ï¼‰

### Acceptance Criteriaï¼ˆâ‰¥3ï¼‰

- **AC-MCP-01**: 5 æ€çŠ¶æ€æœºåœ¨ `mcp_servers.state` å­—æ®µæ­£ç¡®è½¬æ¢ï¼Œéžæ³•è½¬æ¢è¿”å›ž 409 + `code=300001`
- **AC-MCP-02**: 4 ç±»é”™è¯¯ï¼ˆè¿žæŽ¥è¶…æ—¶ / HITL reject / auth å¤±è´¥ / èƒ½åŠ›ç¼ºå¤±ï¼‰å‡å†™å…¥ `mcp_audit_log` + å‰ç«¯æœ‰æ˜Žç¡®ç”¨æˆ·å¯è§æç¤º
- **AC-MCP-03**: `mcp_audit_log` è¡¨ DELETE è§¦å‘å™¨å®žæµ‹æœ‰æ•ˆï¼ˆå°è¯• SQL `DELETE FROM mcp_audit_log` è¿”å›ž `abort` é”™è¯¯ï¼‰
- **AC-MCP-04**: HITL å¼¹çª— 4 åŒºå¸ƒå±€ + 3 è‰²é£Žé™©å¾½ç«  + 60s å€’è®¡æ—¶è¿›åº¦æ¡ + 3 çŠ¶æ€æœºï¼ˆapprove/reject/timeoutï¼‰å®žæµ‹é€šè¿‡
- **AC-MCP-05**: 5 ä¸ª REST ç«¯ç‚¹å¥‘çº¦ï¼ˆGET/POST /servers, PUT /{id}/enable, GET /{id}/tools, POST /tools/invokeï¼‰å‡è¿”å›žå­—æ®µç¬¦åˆ spec æè¿° + é‰´æƒå­—æ®µè„±æ•
- **AC-MCP-06**: å¤š server å¹¶å‘ 6 + å• server ä¸²è¡Œ + HITL é˜Ÿåˆ— 5 ä¸‰å±‚å¹¶å‘çº¦æŸé€šè¿‡å¹¶å‘åŽ‹æµ‹ï¼ˆPlaywright å¤š Tab æ¨¡æ‹Ÿï¼‰


### Requirement: REQ-MCP-HEALTH-01 â€” å¥åº·æ£€æŸ¥ä¸Žå¿ƒè·³çŠ¶æ€è½®è¯¢

MCP server è¿žæŽ¥æˆåŠŸåŽå¯åŠ¨åŽå° health check å¿ƒè·³ï¼ˆ5s é—´éš”ï¼‰ï¼Œè¿žç»­ 3 æ¬¡å¤±è´¥è§¦å‘çŠ¶æ€æœºè½¬ `error`ã€‚å‰ç«¯è®¢é˜…å¿ƒè·³ç»“æžœå®žæ—¶æ›´æ–°å¡ç‰‡çŠ¶æ€ã€‚

#### Scenario: 5s å¿ƒè·³ + 3 æ¬¡å¤±è´¥è½¬ error

- **GIVEN** GitHub MCP server å·² `state='connected'`
- **WHEN** åŽç«¯ health check å®šæ—¶å™¨å¯åŠ¨ï¼ˆ5s é—´éš”ï¼‰
- **THEN** æ¯ 5s è°ƒä¸€æ¬¡ `MCPClient.ping()` â†’ å†™å…¥ `mcp_servers.last_health_at` æ—¶é—´æˆ³
- **AND** è¿žç»­ 3 æ¬¡å¤±è´¥ï¼ˆ15s å†…ï¼‰â†’ çŠ¶æ€æœºè½¬ `error` + `error_message='Health check failed 3 times'`
- **AND** SSE æŽ¨é€ `mcp:event:health_changed` payload `{server_id, from: 'connected', to: 'error', error_message, ts}`

#### Scenario: å¥åº·çŠ¶æ€ 4 è‰²å¡ç‰‡å¾½ç« 

- **GIVEN** Settings â†’ MCP Servers é¡µé¢æ¸²æŸ“ 3 ä¸ª server å¡ç‰‡
- **WHEN** 3 ä¸ª server çŠ¶æ€åˆ†åˆ«æ˜¯ `connected` / `registered` / `error`
- **THEN** `connected` å¡ç‰‡æ˜¾ç¤ºç»¿è‰²åœ†ç‚¹ `bg-state-success` + å‰¯æ ‡é¢˜ã€Œå·²è¿žæŽ¥ã€
- **AND** `registered` å¡ç‰‡æ˜¾ç¤ºç°è‰²åœ†ç‚¹ `bg-muted-foreground; opacity:0.5` + å‰¯æ ‡é¢˜ã€Œæœªå¯ç”¨ã€
- **AND** `error` å¡ç‰‡æ˜¾ç¤ºçº¢è‰²åœ†ç‚¹ `bg-state-error` + å‰¯æ ‡é¢˜ã€Œç¦»çº¿ã€+ ã€Œæ›´æ–° Tokenã€æŒ‰é’®ï¼ˆå¦‚æžœ error_message å« 'token'ï¼‰

### Requirement: REQ-MCP-EVENTS-01 â€” MCP äº‹ä»¶æ€»çº¿ï¼ˆSSE æŽ¨é€ï¼‰

`GET /api/v1/mcp/events` SSE é€šé“ï¼Œäº‹ä»¶å‘½åç©ºé—´ `mcp:event:{name}`ï¼Œæ”¯æŒ 5 ç±»äº‹ä»¶ï¼šserver_enabled / server_disabled / health_changed / permission_required / tool_invokedã€‚

#### Scenario: SSE è¿žæŽ¥å»ºç«‹

- **GIVEN** å‰ç«¯ `useMcpEventBus` hook å¯åŠ¨
- **WHEN** å»ºç«‹ `EventSource('/api/v1/mcp/events')`
- **THEN** åŽç«¯è¿”å›ž `Content-Type: text/event-stream` + `Cache-Control: no-cache`
- **AND** è¿žæŽ¥ä¿æŒï¼Œå¿ƒè·³äº‹ä»¶æ¯ 30s æŽ¨é€ä¸€æ¬¡ï¼ˆä¿æ´»ï¼‰
- **AND** æ–­çº¿è‡ªåŠ¨é‡è¿žï¼ˆæŒ‡æ•°é€€é¿ 1s/2s/4s/8s/30s ä¸Šé™ï¼‰

#### Scenario: 5 ç±»äº‹ä»¶è®¢é˜…

- **GIVEN** SSE è¿žæŽ¥ active
- **WHEN** åŽç«¯è§¦å‘äº‹ä»¶
- **THEN** `mcp:event:server_enabled` payload `{server_id, ts}`
- **AND** `mcp:event:server_disabled` payload `{server_id, ts}`
- **AND** `mcp:event:health_changed` payload `{server_id, from, to, error_message?, ts}`
- **AND** `mcp:event:permission_required` payload `{server_id, tool_name, args, risk_level, agent_session_id}`
- **AND** `mcp:event:tool_invoked` payload `{server_id, tool_name, decision, latency_ms, ts}`
- **AND** å‰ç«¯ Zustand store æŽ¥æ”¶ + æ›´æ–°å¯¹åº” slice + è§¦å‘ UI é‡æ¸²æŸ“

#### Scenario: SSE æ–­çº¿æš‚åœ health check

- **GIVEN** SSE è¿žæŽ¥æ–­å¼€ï¼ˆ`readyState !== OPEN`ï¼‰
- **WHEN** `useMcpEventBus` æ£€æµ‹åˆ°æ–­å¼€
- **THEN** è§¦å‘ `useMcpHealth` çš„ `isPaused = true` é€»è¾‘
- **AND** health check å®šæ—¶å™¨æš‚åœï¼Œé¿å… idle è¯¯æŠ¥
- **AND** é‡è¿žæˆåŠŸåŽå…¨é‡é‡æ‰«æ‰€æœ‰ server çŠ¶æ€

### Requirement: REQ-MCP-REGISTRY-01 â€” UI ServerCard åˆ—è¡¨ + å·¥å…·é¢„è§ˆ

Settings â†’ MCP Servers é¡µé¢ç”¨å¡ç‰‡ç½‘æ ¼ï¼ˆgrid grid-cols-2 gap-3ï¼‰å±•ç¤ºå·²æ³¨å†Œ serverï¼Œæ¯å¼ å¡ç‰‡æ˜¾ç¤º 6 å±žæ€§ + å·¥å…·é¢„è§ˆæŒ‰é’® + æ“ä½œåŒºã€‚

#### Scenario: 4 å±žæ€§å¡ç‰‡æ¸²æŸ“

- **GIVEN** `mcp_servers` è¡¨å­˜åœ¨ 3 è¡Œï¼ˆGitHub connected / Sentry registered / Postgres errorï¼‰
- **WHEN** ServerCard ç½‘æ ¼æ¸²æŸ“
- **THEN** æ¯å¼ å¡ç‰‡æ˜¾ç¤º 4 å±žæ€§ï¼šname / transport å¾½ç«  / endpoint æˆªæ–­ / çŠ¶æ€å¾½ç« 
- **AND** GitHub å¡ç‰‡å³ä¸‹è§’ã€ŒæŸ¥çœ‹å·¥å…·ã€æŒ‰é’® + ã€Œç¦ç”¨ã€æŒ‰é’®ï¼ˆæ¬¡è¦è‰²ï¼‰+ ã€Œåˆ é™¤ã€æŒ‰é’®ï¼ˆå±é™©è‰²ï¼‰
- **AND** Sentry å¡ç‰‡ã€Œå¯ç”¨ã€æŒ‰é’®ï¼ˆprimary è‰²ï¼‰+ ã€Œç¼–è¾‘ã€æŒ‰é’® + ã€Œåˆ é™¤ã€æŒ‰é’®
- **AND** Postgres å¡ç‰‡ã€Œæ›´æ–° Tokenã€æŒ‰é’®ï¼ˆwarning è‰²ï¼‰+ ã€Œé‡è¯•è¿žæŽ¥ã€æŒ‰é’® + ã€Œåˆ é™¤ã€æŒ‰é’®

#### Scenario: å·¥å…·é¢„è§ˆ Modal

- **GIVEN** ç”¨æˆ·ç‚¹å‡» GitHub å¡ç‰‡ã€ŒæŸ¥çœ‹å·¥å…·ã€æŒ‰é’®
- **WHEN** ToolPreviewModal æ¸²æŸ“
- **THEN** è°ƒ `GET /api/v1/mcp/servers/github-uuid/tools` â†’ åˆ—å‡º 5 ä¸ªå·¥å…·
- **AND** æ¯ä¸ªå·¥å…·æ˜¾ç¤º nameï¼ˆmono å­—ä½“ï¼‰+ description + é£Žé™©ç­‰çº§å¾½ç« ï¼ˆé«˜/ä¸­/ä½Ž 3 è‰²ï¼‰+ input_schema JSON æŠ˜å é¢æ¿
- **AND** Modal é¡¶éƒ¨æ˜¾ç¤ºã€Œé£Žé™©åˆ†å¸ƒã€ç»Ÿè®¡æ¡ï¼šé«˜é£Žé™© 2 / ä¸­é£Žé™© 1 / ä½Žé£Žé™© 2

### Requirement: REQ-MCP-CONFIG-01 â€” è¿è¡Œæ—¶é…ç½®é»˜è®¤å€¼

5 ä¸ªè¿è¡Œæ—¶é…ç½®é¡¹ï¼šå¥åº·æ£€æŸ¥é—´éš” / HITL è¶…æ—¶ / å·¥å…·è°ƒç”¨è¶…æ—¶ / åˆ—è¡¨ç¼“å­˜ TTL / æœ€å¤§å®¡è®¡è¡Œæ•°ã€‚

#### Scenario: 5 é…ç½®é¡¹é»˜è®¤å€¼è¡¨

- **GIVEN** ç³»ç»Ÿé¦–æ¬¡å¯åŠ¨
- **WHEN** `useMcpConfig` hook åˆå§‹åŒ–
- **THEN** `healthCheckIntervalMs` = 5000ï¼ˆ5sï¼ŒèŒƒå›´ 1000-30000ï¼‰
- **AND** `hitlTimeoutSeconds` = 60ï¼ˆ60sï¼ŒèŒƒå›´ 10-300ï¼‰
- **AND** `toolCallTimeoutMs` = 30000ï¼ˆ30sï¼ŒèŒƒå›´ 5000-120000ï¼‰
- **AND** `toolsListCacheTtlMs` = 60000ï¼ˆ60sï¼ŒèŒƒå›´ 10000-600000ï¼‰
- **AND** `maxAuditRowsPerServer` = 10000ï¼ˆèŒƒå›´ 1000-100000ï¼‰

#### Scenario: SH-CONFIG çº¦æŸæ ¡éªŒ

- **GIVEN** ç”¨æˆ·åœ¨ SystemSettingsPage è°ƒæ•´ 2 æ»‘å—
- **WHEN** è®¾ç½® `healthCheckIntervalMs=1000` + `toolCallTimeoutMs=30000`
- **THEN** `validateMcpConfig` æ ¡éªŒ `toolCallTimeout >= healthCheckInterval * 2`ï¼ˆ30000 >= 2000 é€šè¿‡ï¼‰
- **AND** å†™å…¥ store + è§¦å‘ health check å®šæ—¶å™¨é‡å»º
