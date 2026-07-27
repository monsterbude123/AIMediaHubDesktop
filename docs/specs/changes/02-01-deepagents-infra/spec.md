---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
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

- [ ] Playwright: AgentPanel 输入 → 模型流式输出 → 工具调用 UI 显示
- [ ] Playwright: HITL 弹窗 → 拒绝后无副作用 → 审计日志写入
- [ ] 性能：p95 invoke <800ms（含 1 个 tool call）

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。
