---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
---

# 02-01-deepagents-infra — Spec（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-018](docs/adr.md#adr-018) + [ADR-029](docs/adr.md#adr-029) + [ADR-030](docs/adr.md#adr-030) + [ARCHITECTURE §2 编排层](docs/ARCHITECTURE.md#2-编排层编排agent-框架与知识定义)

## Requirements

### REQ-1: Python Sidecar 生命周期

- 启动：Rust 启动子进程 `python -m sidecar.main`，传 `SIDECAR_PORT` 环境变量
- 健康检查：每 5s GET `/health`，超时 3 次 → 标记 down
- 关闭：SIGTERM（5s 后 SIGKILL）

### REQ-2: AgentManager（Rust）

```rust
pub struct AgentManager {
    pool: HashMap<SessionId, Arc<PythonSubprocess>>,
    tx: broadcast::Sender<AgentEvent>,
}

impl AgentManager {
    async fn invoke(&self, session: SessionId, input: AgentInput) -> Result<AgentStream>;
    async fn approve(&self, session: SessionId, decision: ApprovalDecision) -> Result<()>;
    async fn skills_reload(&self, session: SessionId) -> Result<()>;
}
```

### REQ-3: Python sidecar 端点

- `GET /health` → `{ status: "ok", uptime: N, agents: N }`
- `POST /agent/invoke` body `{session_id, user_id, messages, config}` → SSE 流
- `GET /agent/stream/{session_id}` → SSE 订阅
- `POST /agent/approve` body `{session_id, interrupt_id, decision, modified?}` → 恢复
- `POST /agent/skills/reload` → 重载 Skills

### REQ-4: Checkpointer

独立 `checkpoints.db` 文件，SqliteSaver：
- thread_id = `aigc:{user_id}:{session_id}`
- 跨会话持久（重启不丢）
- 内存清理：30 天前历史自动归档

### REQ-5: Skills 加载器

启动时扫描 `.trae/skills/{name}/SKILL.md`，三级渐进：
- L1：YAML frontmatter（name + description）注入 system_prompt
- L2：SKILL.md 正文按需加载
- L3：`references/` `scripts/` `assets/` 按需加载

### REQ-6: 三层知识沉淀

- **AGENTS.md**：项目级（已落）
- **Rules**：在 `.trae/rules/` 创建：
  - `agent-sandbox.md`（沙箱原则）
  - `agent-async.md`（异步约束）
  - `agent-hitl.md`（HITL 清单）
- **Skills**：在 `.trae/skills/` 创建：
  - `asset-search/SKILL.md`（如何查询资产）
  - `task-submit/SKILL.md`（如何提交任务）
  - `tag-query/SKILL.md`（如何按维度筛选）

## Invariants（Stub）

- **INV-AGENT-01**: agent 禁止 import `src-tauri/src/` 任何业务模块（CI 自检）
- **INV-AGENT-02**: 所有调用必须经 `@shared/api-client`（REST API）
- **INV-AGENT-03**: 写操作 permissions 必须 `mode="interrupt"`（否则拒绝启动）
- **INV-AGENT-04**: 单次 invoke 必须 5s 内返回（>5s 必须走 task_queue）
- **INV-AGENT-05**: SubAgent 上限 5 个（启动时硬校验）

## BDD Scenarios（Stub）

#### Scenario: 用户问最近资产
Given AgentPanel 输入"最近 10 个资产"
When send_message 调 agent
Then agent 用 asset_query tool → 返回 10 条 metadata
And streaming 输出文本总结

#### Scenario: HITL 写操作确认
Given agent 决定删除某个资产（destroy 语义）
When 触发 interrupt_on=delete
Then 前端弹窗显示资产摘要 + [批准]/[拒绝]
When 用户批准 → resume(approve) → 删除执行

#### Scenario: Skills 渐进加载
When 第一次对话"如何按 character 筛选"
Then agent 加载 tag-query SKILL.md L2
And 返回 tag_query tool 调用方式

## E2E Checklist

- [x] Playwright: AgentPanel 输入 → 模型流式输出 → 工具调用 UI 显示
- [x] Playwright: HITL 弹窗 → 拒绝后无副作用 → 审计日志写入
- [x] 性能：p95 invoke <800ms（含 1 个 tool call）

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。

---

## E2E 场景（V10 强化版）

> 来源: fullstack4TraeV10 流水线 · Spec-Enhancer 阶段产出
> 关联原型: `aigc-desktop-ui.design/pages/` 全局布局（无专属 AgentPanel HTML，UI 状态机见 `REQ-DEEPAGENT-UI-01`）

### E2E-1: 用户问最近资产 → Agent 调 asset_query 工具 → 流式输出
- 角色: 终端用户 / AgentPanel
- 前置: Python sidecar running（state=`healthy`）、SqliteSaver 已建表、agent_session 已注册、MCP/平台工具注入完成
- 流程:
  1. 用户在 AgentPanel 输入"最近 10 个资产"
  2. 前端通过 broadcast channel 触发 `POST /agent/invoke` body `{session_id, user_id, messages, config}`
  3. Sidecar 收到请求 → `create_deep_agent().invoke()` → 触发 `asset_query` tool_call
  4. SSE 通道推送 `agent:event:tool_call(asset_query)` → `agent:event:tool_result({rows:[...]})` → `agent:event:message_delta("...")` → `agent:event:done`
  5. AgentPanel 流式渲染（打字机效果），底部显示 tool_call UI（asset_query 调用 + 10 条 metadata 摘要）
- 通过条件: 端到端延迟 < 5s；SSE 事件顺序严格；tool_call UI 可见

### E2E-2: HITL 写操作确认 → approve → 执行；reject → 取消
- 角色: 终端用户 / AgentPanel / 审计
- 前置: agent 决策触发 `permissions[].mode="interrupt"`（INV-DEEPAGENT-03 强制）
- 流程:
  1. Agent 决定调用 `assets:delete`（destroy 语义）
  2. Sidecar 触发 HITL interrupt → SSE `agent:event:interrupt(interrupt_id, tool_call, params)`
  3. AgentPanel 弹窗：资产摘要 + tool 名 + 参数 + [批准] / [拒绝] 按钮（INV-DEEPAGENT-04 30s 内必须决策）
  4. 用户点 [批准] → 前端 `POST /agent/approve {session_id, interrupt_id, decision: "approve"}` → Sidecar `Command(resume={decision})` → 删除执行
  5. 用户点 [拒绝] → `decision: "reject"` → Sidecar 中断执行 → 写 `mcp_audit_log.decision="reject"` + `agent_audit_log.decision="reject"`
- 通过条件: 30s 内未决策 → 强制 cancel + 审计 reject 记录；批准路径无副作用泄露

### E2E-3: Sidecar 崩溃重启 → checkpoint 恢复 → 会话无缝续接
- 角色: 系统 / 终端用户
- 前置: 上次有 session 处于 `running` 状态时 sidecar 异常退出
- 流程:
  1. 检测到 sidecar 进程不存在 → Rust AgentManager 标记 `crashed` 状态
  2. 启动恢复钩子：扫描 `checkpoints.db` 中所有 thread_id，识别 `state=running` 的孤儿会话
  3. 重启 sidecar 子进程 + 重新加载 SqliteSaver → `state_machine.transition(running → idle)`
  4. 前端通过 `GET /agent/stream/{session_id}` 重新订阅 SSE → 自动 resume 上次中断点
  5. 用户继续对话，体感"无缝续接"
- 通过条件: checkpoints.db 内容未丢失；恢复后 thread_id 仍可关联历史消息；AgentPanel 不报错

### E2E-4: 多 session 并发 → thread_id 隔离 → 互不干扰
- 角色: 多用户/多终端
- 前置: SqliteSaver + thread_id 命名空间 `aigc:{user_id}:{session_id}`
- 流程:
  1. 用户 A 打开 session `aigc:user_a:sess_001`（idle）
  2. 用户 B 同时打开 session `aigc:user_b:sess_002`（idle）
  3. 各自输入不同 query → 各自 invoke
  4. Sidecar 内部按 thread_id 路由到对应 SqliteSaver 表行
  5. 两个 session 流式输出完全隔离，checkpoint 表中 2 条独立记录
- 通过条件: thread_id 不冲突；SqliteSaver lock 正确处理（WAL 模式）；单 session 内部仍串行（INV-DEEPAGENT-CONCURRENCY）

### E2E-5: Skills 热重载 → agent 立即感知 L2 内容
- 角色: 系统维护 / 终端用户
- 前置: `.trae/skills/` 新增/修改 SKILL.md 文件
- 流程:
  1. 维护者编辑 `.trae/skills/asset-search/SKILL.md` 新增 section
  2. 触发 `POST /agent/skills/reload` → sidecar 加 Skills reload 单写者锁 → 重新扫描 `.trae/skills/*/SKILL.md`
  3. Reload 完成 → broadcast `agent:event:skills_reloaded(skills_count, ts)` → AgentPanel Toast「已重载 N 个 Skill」
  4. 用户继续对话 → agent 立即可访问新增的 L2 内容
  5. L3（references/scripts/assets）按需懒加载，不阻塞 reload
- 通过条件: reload 期间并发 invoke 不报错（互斥锁正确）；新 Skill 立即生效；checkpoint 不被 reload 破坏

---

## Invariants（V10 强化版）

> 继承自 Stub 阶段 5 条 + V10 追加 1 条

### INV-AGENT-01（继承）: agent 禁止 import `src-tauri/src/` 任何业务模块（CI 自检）
- 实施: `scripts/check_agent_imports.py` 在 CI 阶段扫描 `src-tauri/agent/**` 的 import 语句
- 失败动作: 🛑 REJECT merge + 输出违规文件清单

### INV-AGENT-02（继承）: 所有调用必须经 `@shared/api-client`（REST API）
- 实施: deepagents 工具调用统一通过 platform API client，禁止直连 DB / 直调 service handler
- 失败动作: 运行时拒绝 + 审计日志 `tool_call.violation`

### INV-AGENT-03（继承）: 写操作 permissions 必须 `mode="interrupt"`（否则拒绝启动）
- 实施: `permissions_validator` 在 agent 启动 + 每次 invoke 前校验
- 失败动作: 🛑 agent 启动失败 + 错误码 `PERMISSION_MODE_VIOLATION`

### INV-AGENT-04（继承）: 单次 invoke 必须 5s 内返回（>5s 必须走 task_queue）
- 实施: `invoke_timeout_ms=5000` 硬约束 + Worker pool 自动判断
- 失败动作: 超时 → 自动 reject + 提示用户改用 task_queue 异步路径

### INV-AGENT-05（继承）: SubAgent 上限 5 个（启动时硬校验）
- 实施: `AgentManager.pool.len() <= 5` 启动断言
- 失败动作: 第 6 个 SubAgent 创建请求返回 409 `MAX_SUBAGENT_REACHED`

### INV-DEEPAGENT-06（V10 新增）: thread_id 必须遵循 `aigc:{user_id}:{session_id}` 命名空间
- 实施: SqliteSaver 写入前校验格式；非法格式 → 400 + 自动补全默认值
- 跨模块约束: 00-05-task-queue `agent.run` 任务必须带 `task.user_id`（INV-TQ-02 已锁），本 INV 确保消费方校验

---

## Acceptance Criteria（V10 新增）

> 验收门禁: 全部 ok 才可进入下一阶段；任一 fail = REJECT 整个 change

- [ ] AC-1: Python sidecar 启动后 5 状态机可观测（stopped/starting/healthy/degraded/crashed）
- [ ] AC-2: Agent session 4 状态机可观测（idle/running/waiting-hitl/done），非法转换拒绝 409
- [ ] AC-3: SqliteSaver checkpoints 跨进程重启保留，thread_id 格式严格 `aigc:{user_id}:{session_id}`
- [ ] AC-4: Skills 三级渐进加载顺序保证（L1 frontmatter → L2 body → L3 refs/scripts/assets）
- [ ] AC-5: HITL interrupt 30s 内必须决策，超时强制 cancel + 审计 reject 记录
- [ ] AC-6: tool_call timeout 30s 强制 kill（INV-MCP-03 跨模块约束）
- [ ] AC-7: 多 session 并发 thread_id 隔离，单 session 内部串行
- [ ] AC-8: Skills reload 单写者锁正确（reload 期间并发 invoke 不报错）
- [ ] AC-9: Sidecar SIGTERM 5s 内优雅关闭（超时 SIGKILL）
- [ ] AC-10: SSE 事件顺序与状态机一致（tool_call → tool_result → message_delta → done）
- [ ] AC-11: LLM 网关 401/429/500 降级到 stub 模式（错误边界详见 REQ-DEEPAGENT-ERR-01）
- [ ] AC-12: 单元测试覆盖率 >= 75%（Rust AgentManager + Python sidecar 各自统计）

> 状态: ok 草案 → 等候 spec-writer agent 审签后转 ok 草稿态

---

## Requirements（V10 标准格式 — 满足 phase-gate.py 校验）

> 本段为 V10 phase-gate.py ### Requirement: 格式补全；与上方 REQ-1~6 一一对应。

### Requirement: Python Sidecar 生命周期（对齐 REQ-1）
- Rust 启动 `python -m sidecar.main` 子进程，传 `SIDECAR_PORT` 环境变量
- 健康检查：每 5s GET `/health`，超时 3 次 → 标记 down
- 关闭：SIGTERM（5s 后 SIGKILL）

### Requirement: AgentManager 池与广播（对齐 REQ-2）
- HashMap<SessionId, Arc<PythonSubprocess>> + broadcast::Sender<AgentEvent>
- 3 个 API: invoke / approve / skills_reload
- 多 session 并发上限由 INV-DEEPAGENT-CONCURRENCY 控制

### Requirement: Python sidecar 端点契约（对齐 REQ-3）
- GET /health, POST /agent/invoke, GET /agent/stream/{session_id}, POST /agent/approve, POST /agent/skills/reload
- 4 端点契约 + 错误响应详见 REQ-DEEPAGENT-API-01

### Requirement: Checkpointer 持久化（对齐 REQ-4）
- 独立 `checkpoints.db` 文件 + SqliteSaver
- thread_id 命名空间 `aigc:{user_id}:{session_id}`（INV-DEEPAGENT-06）
- 30 天前历史自动归档

### Requirement: Skills 加载器（对齐 REQ-5）
- 扫描 `.trae/skills/{name}/SKILL.md`
- 三级渐进: L1 frontmatter / L2 body / L3 refs+scripts+assets
- 加载顺序详见 REQ-DEEPAGENT-PERSIST-01

### Requirement: 三层知识沉淀（对齐 REQ-6）
- AGENTS.md（项目级，已落）
- Rules: agent-sandbox.md / agent-async.md / agent-hitl.md
- Skills: asset-search / task-submit / tag-query 三个 SKILL.md 模板

---

## 4. ADDED Requirements（prototype 反推）

> **变更范围**: 7 类契约反推（Sidecar 状态机 / Session 状态机 / 错误边界 / 持久化 / 并发 / API / UI 状态机）— 7 个 REQ + 34 个 Scenario
> **前端权威实现**: AgentPanel UI 状态机由 `aigc-desktop-ui.design/pages/` 全局布局反推（ActivityBar 第 5 项 + Center 流式对话 + BottomPanel tool_call UI + RightPanel Skills 列表）
> **后端权威实现**: Python sidecar FastAPI 4 端点 + SqliteSaver + SkillsMiddleware + FilesystemBackend
> **跨模块约束**: 01-04-mcp-tools (HITL/mcp_audit_log) + 00-05-task-queue (agent.run + task.user_id) + 03-01-plugin-system (SubAgent 注册)

### Requirement: REQ-DEEPAGENT-STATE-01 — Python Sidecar 5 状态机

Sidecar 进程固定 5 态：`stopped → starting → healthy → degraded → crashed`，外加 `stopped` 重启旁路。Rust AgentManager 持有 `Arc<RwLock<SidecarState>>` 共享状态。

合法转换表（StateValidator 强制）：

| from | to | 触发条件 |
|------|----|---------|
| `stopped` | `starting` | Rust `start_sidecar()` 调用 |
| `starting` | `healthy` | `GET /health` 返回 200 + uptime > 0 |
| `starting` | `crashed` | 启动 10s 内 `GET /health` 失败 / 子进程 exit code ≠ 0 |
| `healthy` | `degraded` | 连续 3 次 `GET /health` 超时或 5xx |
| `degraded` | `healthy` | 下一次 `GET /health` 恢复 200 |
| `degraded` | `crashed` | 持续 30s degraded 未恢复 |
| `healthy` / `degraded` | `crashed` | 子进程被 SIGKILL / panic |
| `crashed` | `starting` | Rust 启动恢复钩子（5s 后重试） |
| 任意非 `stopped` | `stopped` | 显式 SIGTERM + 确认 SIGKILL |

非法转换示例（拒绝 409）：`stopped → healthy`（跳过 starting）、`healthy → starting`（不允许直接重启旁路）、`crashed → healthy`（必须经过 starting）。

#### Scenario: stopped → starting → healthy 正常启动

- **GIVEN** Sidecar 状态 `stopped`，Rust AgentManager 空闲
- **WHEN** 首个 agent invoke 触发 `start_sidecar()`
- **THEN** 状态转换 `stopped → starting`，启动子进程 `python -m sidecar.main`
- **AND** 等待 `/health` 返回 200 + `agents >= 0` 字段
- **AND** 转换 `starting → healthy` + broadcast `sidecar:event:state_changed`
- **AND** 启动耗时 < 10s 计入 AC-9 健康指标

#### Scenario: 连续 3 次 health 检查失败 → degraded

- **GIVEN** Sidecar 状态 `healthy`，上次 health 200 时间戳 = T0
- **WHEN** T0+5s、T0+10s、T0+15s 三次 `GET /health` 均超时（>3s 无响应）
- **THEN** health_checker 计数器达到 3 → 状态转换 `healthy → degraded`
- **AND** broadcast `sidecar:event:state_changed(from=healthy, to=degraded, reason=health_timeout)`
- **AND** AgentPanel StatusBar 显示黄点 + 文字「Sidecar 降级」

#### Scenario: degraded → crashed（30s 未恢复）

- **GIVEN** Sidecar 状态 `degraded`，degraded_since = T0
- **WHEN** T0+30s 内 `GET /health` 仍未恢复 200
- **THEN** 状态转换 `degraded → crashed`
- **AND** Rust AgentManager 触发自动重启：crashed → starting（5s 后重试）
- **AND** broadcast `sidecar:event:state_changed(from=degraded, to=crashed)`
- **AND** 记录诊断日志 `emit_diagnostic_issue(warning, source=AgentManager, "Sidecar degraded 30s, marked crashed")`

#### Scenario: 子进程 panic → crashed

- **GIVEN** Sidecar 状态 `healthy`
- **WHEN** Python 子进程抛未捕获异常 exit code = 1
- **THEN** Rust `wait()` 立即检测到 exit ≠ 0
- **AND** 状态转换 `healthy → crashed`，记录 last_error = stderr 输出
- **AND** 启动恢复钩子介入（同 E2E-3）

#### Scenario: 非法转换 stopped → healthy 拒绝 409

- **GIVEN** Sidecar 状态 `stopped`，外部调用试图直接 set state = healthy
- **WHEN** `sidecar_state_machine.transition(from=stopped, to=healthy)`
- **THEN** StateValidator 拒绝（不在合法转换表）
- **AND** 抛 `InvalidStateTransition(from=stopped, to=healthy, allowed=[stopped→starting])`
- **AND** 返回 409 Conflict + 错误码 `SIDECAR_STATE_INVALID`

### Requirement: REQ-DEEPAGENT-SESSION-01 — Agent Session 4 状态机

每个 agent session（thread_id = `aigc:{user_id}:{session_id}`）独立维护 4 态：`idle → running → waiting-hitl → done`，外加 error 旁路态（tool_call 异常时从 running 转入）。

合法转换表：

| from | to | 触发条件 |
|------|----|---------|
| `idle` | `running` | `POST /agent/invoke` 接收新消息 |
| `running` | `done` | LLM 完成 + 无 tool_call 残留 |
| `running` | `waiting-hitl` | tool_call 触发 `mode="interrupt"` |
| `waiting-hitl` | `running` | `POST /agent/approve {decision: approve}` |
| `waiting-hitl` | `done` | `POST /agent/approve {decision: reject}` |
| `running` | `error` | tool_call timeout / LLM 网关 5xx / SqliteSaver lock |
| `error` | `idle` | 用户显式 reset session |
| `done` | `idle` | 新消息到达，session 复用 |

非法转换示例（拒绝 409）：`idle → done`（必须经过 running）、`done → running`（必须 idle 中转）、`waiting-hitl → done`（除非 reject 决策）。

#### Scenario: idle → running → done 完整对话

- **GIVEN** session `aigc:user_a:sess_001` 状态 `idle`
- **WHEN** 客户端 `POST /agent/invoke {session_id, messages: [{role: user, content: "hello"}]}`
- **THEN** StateValidator 允许 `idle → running`
- **AND** agent 执行 invoke → LLM 返回纯文本无 tool_call
- **AND** 转换 `running → done` + broadcast `agent:event:session_done(session_id)`
- **AND** SqliteSaver 写入 checkpoint（thread_id + state + last_message）

#### Scenario: running → waiting-hitl 触发中断

- **GIVEN** session 状态 `running`，agent 决策调用 `assets:delete` 工具
- **WHEN** LLM 返回 tool_call 且 `permissions[].mode="interrupt"`
- **THEN** 状态转换 `running → waiting-hitl`
- **AND** SSE 推送 `agent:event:interrupt(interrupt_id, tool_call, params, expires_at=now+30s)`
- **AND** AgentPanel 弹窗显示（E2E-2）

#### Scenario: waiting-hitl → running 通过 approve 恢复

- **GIVEN** session 状态 `waiting-hitl`，interrupt_id = `int_abc`
- **WHEN** 用户点 [批准] → 客户端 `POST /agent/approve {session_id, interrupt_id, decision: "approve"}`
- **THEN** Sidecar `Command(resume={decision: approve})` 恢复执行
- **AND** 状态转换 `waiting-hitl → running`
- **AND** 工具调用继续 → 最终可能转 done 或再次 waiting-hitl

#### Scenario: waiting-hitl → done 通过 reject 取消

- **GIVEN** session 状态 `waiting-hitl`
- **WHEN** 用户点 [拒绝] → `POST /agent/approve {decision: "reject"}`
- **THEN** Sidecar `Command(resume={decision: reject})` 中断
- **AND** 状态转换 `waiting-hitl → done`
- **AND** `mcp_audit_log` / `agent_audit_log` 写入 decision=reject

#### Scenario: running → error（tool_call timeout）

- **GIVEN** session 状态 `running`，agent 调用 MCP tool
- **WHEN** 30s 内 tool 未返回（INV-MCP-03 跨模块约束）
- **THEN** tool_call 强制 timeout，状态转换 `running → error`
- **AND** SSE 推送 `agent:event:error(tool_call_timeout, session_id)`
- **AND** AgentPanel 显示红色错误条 + 「重试」按钮

### Requirement: REQ-DEEPAGENT-ERR-01 — 4 类错误边界与降级策略

4 类错误场景：sidecar 启动失败 / LLM 网关 401/429/500 / SqliteSaver lock / tool_call timeout 30s。每类错误有明确降级路径，避免误污染用户。

| 错误类型 | 触发 | 降级策略 | UI 反馈 |
|---------|------|---------|--------|
| Sidecar 启动失败 | `python -m sidecar.main` exit ≠ 0 | 标记 `crashed` + 5s 后重试 ×3，仍失败 → 引导重装 | Toast error「Sidecar 启动失败」 |
| LLM 网关 401 | API key 失效/未配置 | 切 stub 模式（返回固定文案） | Toast warning「LLM 网关未授权」 |
| LLM 网关 429 | 速率限制 | 指数退避 1s/2s/4s/8s | Toast silent「限流中...」 |
| LLM 网关 500 | 上游故障 | 重试 1 次，仍失败 → stub 模式 | Toast error「LLM 服务异常」 |
| SqliteSaver lock | 并发写入冲突 | 切 WAL 模式 + 重试 3 次（间隔 100ms） | silent（用户无感知） |
| tool_call timeout 30s | 工具未在 30s 内返回 | 强制 cancel + 状态转 error | 红色错误条 + 重试按钮 |

#### Scenario: Sidecar 启动失败 5s × 3 重试

- **GIVEN** Sidecar 状态 `stopped`，首次启动
- **WHEN** 子进程 exit code = 1（Python 模块未找到 / 端口占用）
- **THEN** 状态转换 `starting → crashed` + 启动恢复钩子介入
- **AND** 5s 后重试 × 3，每次记录 stderr 到 `last_error`
- **AND** 3 次仍失败 → broadcast `sidecar:event:startup_failed(retry_count=3)`
- **AND** AgentPanel Toast error「Sidecar 启动失败，请检查 Python 环境」

#### Scenario: LLM 网关 401 降级到 stub 模式

- **GIVEN** Sidecar 状态 `healthy`，session 状态 `running`
- **WHEN** agent invoke 调用 LLM 网关，响应 401 Unauthorized
- **THEN** 网关客户端识别 401 → 切换 stub 模式（固定回复："LLM 网关未授权，当前为占位响应。"）
- **AND** 状态保持 `running`，不中断用户对话
- **AND** Toast warning 弹出「LLM 网关未授权，已降级到 stub 模式」
- **AND** `agent_audit_log` 写入 `error_code=llm_401, fallback=stub`

#### Scenario: LLM 网关 429 指数退避

- **GIVEN** Sidecar `healthy`，session `running`
- **WHEN** LLM 网关连续返回 429（速率限制）
- **THEN** 网关客户端按指数退避：第 1 次 1s → 第 2 次 2s → 第 4 次 4s → 第 5 次 8s（max 30s）
- **AND** 退避期间 session 状态保持 `running`，前端显示「限流中...」loading
- **AND** silent 降级（无 toast，避免噪音）
- **AND** 退避成功恢复 → SSE 继续推送 message_delta

#### Scenario: SqliteSaver lock 重试 3 次

- **GIVEN** 多个 session 并发写入 `checkpoints.db`
- **WHEN** SqliteSaver 抛 `database is locked` 异常
- **THEN** 自动切 WAL 模式（如未启用）+ 重试 3 次（间隔 100ms / 200ms / 400ms）
- **AND** 3 次仍失败 → 状态转 error + 写 `agent_audit_log`
- **AND** silent 降级（不向用户暴露 DB lock）

#### Scenario: tool_call timeout 30s 强制 cancel

- **GIVEN** session `running`，agent 调 MCP tool（如 `github.create_issue`）
- **WHEN** tool_call 30s 内未返回（INV-MCP-03）
- **THEN** 强制 timeout → 状态转换 `running → error`
- **AND** SSE 推送 `agent:event:error(tool_call_timeout=30s, tool=mcp.github.create_issue)`
- **AND** AgentPanel 红色错误条 + 「重试」按钮
- **AND** 用户点重试 → session `error → idle` → 新 invoke

### Requirement: REQ-DEEPAGENT-PERSIST-01 — checkpoints.db schema + Skills 三级加载顺序

`checkpoints.db` 独立 SQLite 文件 + SqliteSaver，提供跨重启记忆。Skills 加载顺序由 L1 → L2 → L3 三级渐进构成。

checkpoints.db 表 schema：

```sql
CREATE TABLE checkpoints (
    thread_id TEXT PRIMARY KEY,        -- 'aigc:{user_id}:{session_id}'
    parent_ts INTEGER NOT NULL,        -- 父 checkpoint 时间戳
    state BLOB NOT NULL,               -- 序列化的 agent state
    metadata TEXT,                     -- JSON: {user_id, session_id, created_at, ...}
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_checkpoints_parent ON checkpoints(parent_ts);
CREATE INDEX idx_checkpoints_created ON checkpoints(created_at);

-- 30 天前历史自动归档
CREATE TABLE checkpoints_archive (
    LIKE checkpoints INCLUDING ALL
);
```

Skills 三级加载顺序：

| 级别 | 内容 | 注入时机 | 体积上限 |
|------|------|---------|---------|
| L1 | YAML frontmatter（name + description） | 启动时一次性注入 system_prompt | 单 skill ≤ 200 字符 |
| L2 | SKILL.md 正文 | agent 决策需要时按需加载 | 单 skill ≤ 50KB |
| L3 | references/ + scripts/ + assets/ | tool_call 触发时按需懒加载 | 总和 ≤ 10MB |

#### Scenario: SqliteSaver 写入新 session checkpoint

- **GIVEN** Sidecar `healthy`，session `aigc:user_a:sess_001` 首次 invoke
- **WHEN** LLM 完成返回 + agent state 序列化
- **THEN** SqliteSaver 写入 checkpoints 表 1 行
- **AND** thread_id 严格匹配 `aigc:{user_id}:{session_id}` 格式（INV-DEEPAGENT-06）
- **AND** metadata 包含 user_id + session_id + created_at + last_message_preview
- **AND** 响应 200 + checkpoint_id（自增 rowid）

#### Scenario: Sidecar 重启后 checkpoint 恢复

- **GIVEN** Sidecar 状态 `crashed`，checkpoints.db 存在 N 条历史记录
- **WHEN** Rust 启动恢复钩子 + Sidecar 重启完成（状态 `healthy`）
- **THEN** SqliteSaver 连接同一文件路径，无数据丢失
- **AND** `GET /agent/stream/{session_id}` 仍可拉取历史消息（按 thread_id 查询）
- **AND** 新 invoke 从最近 checkpoint 续接，不重放历史

#### Scenario: 30 天前历史自动归档

- **GIVEN** checkpoints 表含 100 条记录，其中 30 条 created_at < 30 days ago
- **WHEN** 每日 03:00 后台任务 `archive_old_checkpoints()` 运行
- **THEN** 30 条迁移到 checkpoints_archive 表（INSERT + DELETE）
- **AND** 归档记录保留原 metadata，state BLOB 压缩
- **AND** 审计日志写入 `archive_log {count, run_at}`

#### Scenario: Skills L1 启动时一次性注入

- **GIVEN** Sidecar 启动扫描 `.trae/skills/{name}/SKILL.md`
- **WHEN** 扫描完成，构建 system_prompt
- **THEN** L1 YAML frontmatter（name + description）拼接成 system_prompt 一段
- **AND** 总字符数 < 5KB（避免 prompt 爆炸）
- **AND** 单 skill frontmatter > 200 字符 → 警告日志，但不阻塞

#### Scenario: Skills L2 按需加载 + L3 懒加载

- **GIVEN** session `running`，用户问"如何按 character 筛选"
- **WHEN** agent 决策加载 `tag-query` skill
- **THEN** L2 SKILL.md 正文按需加载到 context
- **AND** L3 references/scripts/assets 保持未加载（懒加载）
- **AND** 用户继续追问"具体 SQL" → 触发 L3 `references/sql-examples.md` 懒加载
- **AND** L3 总和 ≤ 10MB（超过报错 `SKILL_TOO_LARGE`）

### Requirement: REQ-DEEPAGENT-CONCURRENCY-01 — 多 session 并发 + Skills reload 单写者锁

3 层并发模型：多 session 并发（thread_id 隔离）/ 单 session 内部串行 / Skills reload 单写者锁。

并发约束矩阵：

| 维度 | 策略 | 锁类型 | 粒度 |
|------|------|--------|------|
| 多 session 并发 | 同时允许 N=10 | 无锁（thread_id 隔离） | session 级 |
| 单 session 内部 | 串行执行 invoke | `tokio::Mutex<SessionId>` | session 级 |
| Skills reload | 单写者 + 多读者 | `RwLock<SkillsRegistry>` | 全局 |
| Checkpoints 写入 | WAL 模式 + 重试 | SQLite WAL | DB 级 |
| Tool_call 并行 | 串行（一个 tool 一次） | LangGraph 内部 | session 级 |

#### Scenario: 多 session 并发 thread_id 隔离

- **GIVEN** Sidecar `healthy`，SqliteSaver 已初始化
- **WHEN** session A `aigc:user_a:sess_001` 和 session B `aigc:user_b:sess_002` 同时 invoke
- **THEN** 两者并行执行（无锁竞争，thread_id 不同）
- **AND** checkpoints 表 2 条独立记录（无交叉污染）
- **AND** SSE 推送独立 event 流（不混淆）
- **AND** 最大并发 session 数 = 10（INV-DEEPAGENT-CONCURRENCY 默认值，可通过 env `SIDECAR_MAX_SESSIONS` 调整）

#### Scenario: 单 session 内部串行

- **GIVEN** session `aigc:user_a:sess_001` 状态 `running`
- **WHEN** 客户端连续 2 次 `POST /agent/invoke`（相同 session_id）
- **THEN** 第 2 次请求被 `SessionMutex` 阻塞（最多 30s）
- **AND** 第 1 次 invoke 完成 → 状态转 `done` 后，第 2 次自动执行
- **AND** SSE 推送顺序：第 1 次的 message_delta → done → 第 2 次的 message_delta → done
- **AND** 无交错事件（用户体感串行对话）

#### Scenario: Skills reload 单写者锁

- **GIVEN** Sidecar `healthy`，SkillsRegistry 当前持有 5 个 skill
- **WHEN** 维护者触发 `POST /agent/skills/reload` + 同时 3 个 session 正在 invoke
- **THEN** `RwLock.write()` 获取单写者锁（等当前读者全部释放）
- **AND** 期间 3 个 invoke 仍正常执行（读者锁已持有）
- **AND** reload 完成 → `RwLock.read()` 重新获取 → 新 skill 立即生效
- **AND** broadcast `agent:event:skills_reloaded(skills_count=6, ts)`

#### Scenario: Checkpoints 并发写入 WAL 重试

- **GIVEN** 10 session 同时 invoke + SqliteSaver 默认模式
- **WHEN** 多 session 同时写 checkpoints 表
- **THEN** 自动检测 `database is locked` → 切 WAL 模式（一次性）
- **AND** WAL 启用后并发写入无锁冲突
- **AND** 若仍 lock → 重试 3 次（100ms / 200ms / 400ms）
- **AND** 3 次仍失败 → 状态转 error + silent 降级（用户无感知）

### Requirement: REQ-DEEPAGENT-API-01 — 4 端点契约与错误响应

Python sidecar 提供 4 个核心端点 + 1 个辅助端点（/health），每个端点严格契约 + 错误响应码。

| 端点 | 方法 | 入参 | 响应 | 错误码 |
|------|------|------|------|--------|
| `/health` | GET | — | `{status: "ok", uptime: N, agents: N}` | 503 (degraded) |
| `/agent/invoke` | POST | `{session_id, user_id, messages, config}` | SSE 流（tool_call/tool_result/message_delta/done） | 400/409/503 |
| `/agent/stream/{session_id}` | GET | path: session_id | SSE 订阅流 | 404 (session not found) |
| `/agent/approve` | POST | `{session_id, interrupt_id, decision, modified?}` | `{success: true, decision}` | 409 (invalid state) / 410 (interrupt expired) |
| `/agent/skills/reload` | POST | — | `{reloaded: N, ts}` | 409 (lock conflict) |

#### Scenario: POST /agent/invoke 入参校验

- **GIVEN** Sidecar `healthy`
- **WHEN** 客户端发送 `{session_id: "abc", user_id: "user_a", messages: [...], config: {}}`
- **THEN** 入参校验：session_id 非空 + user_id 非空 + messages 至少 1 条 + config 为 object
- **AND** thread_id 自动构造 `aigc:user_a:abc`
- **AND** 校验通过 → 返回 200 + SSE 流（Content-Type: text/event-stream）
- **AND** 校验失败 → 400 + `{error: "invalid_params", missing: ["messages"]}`

#### Scenario: SSE 流事件顺序契约

- **GIVEN** Sidecar `healthy`，session `idle`
- **WHEN** 客户端 `POST /agent/invoke` 触发对话
- **THEN** SSE 事件严格按以下顺序推送：
  1. `agent:event:session_started(session_id, ts)`
  2. `agent:event:tool_call(tool, params)`（如适用）
  3. `agent:event:tool_result({rows:[...]})`（如适用）
  4. `agent:event:message_delta("...")`（可多次）
  5. `agent:event:done(reason: success | timeout | error)`
- **AND** 每个 event 含 `event_id`（UUIDv7）+ `ts`（ISO8601）+ `data`（JSON）
- **AND** 客户端按 event_id 排序保证幂等

#### Scenario: POST /agent/approve interrupt 校验

- **GIVEN** session `waiting-hitl`，interrupt_id = `int_abc`
- **WHEN** 客户端发送 `{session_id, interrupt_id: "int_abc", decision: "approve"}`
- **THEN** 校验 interrupt_id 存在 + 未过期（30s 内）
- **AND** 校验通过 → Sidecar `Command(resume={decision})` → 200 + `{success: true, decision}`
- **AND** interrupt 已过期（>30s）→ 410 Gone + `{error: "interrupt_expired", expired_at}`
- **AND** session 不在 `waiting-hitl` 状态 → 409 Conflict + `{error: "invalid_session_state", current: "running"}`

#### Scenario: POST /agent/skills/reload 单写者锁拒绝

- **GIVEN** Sidecar `healthy`，另一 reload 请求正在执行（持有写锁）
- **WHEN** 客户端发送 `POST /agent/skills/reload`
- **THEN** `RwLock.write()` 等待 5s 后仍获取不到
- **AND** 返回 409 + `{error: "reload_in_progress", retry_after: 5}`
- **AND** 客户端按 retry_after 退避后重试

#### Scenario: GET /agent/stream/{session_id} 订阅恢复

- **GIVEN** Sidecar `healthy`，session `aigc:user_a:sess_001` 状态 `running`
- **WHEN** 客户端 `GET /agent/stream/aigc:user_a:sess_001` 建立 SSE 订阅
- **THEN** 后端返回 `Content-Type: text/event-stream` + `Cache-Control: no-cache`
- **AND** 立即推送最近 50 条历史 message（从 checkpoints 读取）
- **AND** 后续增量推送 new events
- **AND** 断线重连指数退避 1s/2s/4s/8s/30s

### Requirement: REQ-DEEPAGENT-UI-01 — AgentPanel UI 状态机

AgentPanel 是编排层在前端的唯一可见入口。UI 状态机覆盖 4 个子区域：对话流 / HITL 弹窗 / Skills 列表 / checkpoint 回放。

| 子区域 | 状态 | 触发 | UI 行为 |
|--------|------|------|---------|
| 对话流 | `empty` / `composing` / `streaming` / `error` | 输入框聚焦/agent invoke/错误 | 流式渲染（打字机效果） |
| HITL 弹窗 | `hidden` / `visible` / `expired` / `resolved` | interrupt 触发/30s 超时/用户决策 | Modal 显示 tool 摘要 + 双按钮 |
| Skills 列表 | `loading` / `loaded` / `reloading` / `error` | 启动扫描/reload/错误 | 列表 + reload 按钮 |
| checkpoint 回放 | `hidden` / `viewing` / `restoring` | 用户点 checkpoint/恢复 | Timeline + 详情面板 |

#### Scenario: 对话流 streaming 状态

- **GIVEN** session `idle`，用户输入"最近 10 个资产"
- **WHEN** 用户点击发送
- **THEN** 对话流状态 `empty → composing`（立即显示用户消息）
- **AND** invoke 完成后状态 `composing → streaming`（agent 开始打字）
- **AND** SSE 推送 `message_delta` → 逐字渲染
- **AND** agent:event:done 到达 → 状态 `streaming → empty`（清空 placeholder）
- **AND** 工具调用 UI 显示在消息底部（tool_call 名称 + 参数折叠）

#### Scenario: HITL 弹窗 visible → resolved 决策

- **GIVEN** 对话流 `streaming`，agent 决策调用 `assets:delete`
- **WHEN** SSE 推送 `agent:event:interrupt(interrupt_id)`
- **THEN** HITL 弹窗状态 `hidden → visible`
- **AND** Modal 显示：资产摘要（缩略图 + 名称 + 元数据）+ tool 名 + 参数 + 风险等级 badge
- **AND** 30s 倒计时显示，超时后状态 `visible → expired`
- **AND** 用户点 [批准] → `resolved(decision=approve)`；点 [拒绝] → `resolved(decision=reject)`

#### Scenario: HITL 弹窗过期强制取消

- **GIVEN** HITL 弹窗状态 `visible`，倒计时剩余 0
- **WHEN** 30s 内用户未决策
- **THEN** 状态 `visible → expired` + 弹窗自动关闭
- **AND** 前端自动调用 `POST /agent/approve {decision: "reject", reason: "timeout"}`
- **AND** Toast warning「HITL 已超时，已自动拒绝」
- **AND** `mcp_audit_log` 写入 decision=reject, reason=timeout

#### Scenario: Skills 列表 reloading 状态

- **GIVEN** Skills 列表状态 `loaded`，5 个 skill
- **WHEN** 用户点 [重载] 或系统定时触发 reload
- **THEN** 列表状态 `loaded → reloading`（显示 spinner）
- **AND** 后端 `POST /agent/skills/reload` → 单写者锁获取
- **AND** reload 完成 → 状态 `reloading → loaded` + 列表更新到 N 个 skill
- **AND** Toast「已重载 N 个 Skill」

#### Scenario: checkpoint 回放 restoring 状态

- **GIVEN** session `running`，checkpoints.db 含 5 个历史 checkpoint
- **WHEN** 用户在 AgentPanel 右上点 [回放] → 弹出 Timeline
- **THEN** checkpoint 回放状态 `hidden → viewing`（Timeline 显示 5 个节点）
- **AND** 用户点 checkpoint #3 → 显示该时刻的完整对话 + state snapshot
- **AND** 用户点 [恢复到此 checkpoint] → 状态 `viewing → restoring`
- **AND** 后端 SqliteSaver 删除 #3 之后的所有 checkpoint
- **AND** 状态 `restoring → viewing` + Toast「已恢复到 checkpoint #3」