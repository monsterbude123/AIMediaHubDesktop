---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
---

# 01-01-ai-services — Spec（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-030](docs/adr.md#adr-030) + 26-ui-redesign UI

## Requirements

### REQ-1: Provider CRUD

`ai_service_configs` 表结构（已存在），新增 4 端点：

- `GET /api/v1/ai-services` — 列表（过滤 enabled / type）
- `POST /api/v1/ai-services` — 注册（base_url + name + protocol = "openai"）
- `PUT /api/v1/ai-services/{id}` — 更新
- `DELETE /api/v1/ai-services/{id}` — 删除（受限：被 agent 引用的 provider 不允许删）

### REQ-2: Key 管理 + 加密

`ai_service_keys` 表结构（已存在）：

- `POST /api/v1/ai-services/{id}/keys` — 添加 Key（明文 → AES-256-GCM 加密存储）
- `GET /api/v1/ai-services/{id}/keys` — 列表（隐藏后 4 位）
- `DELETE /api/v1/ai-services/{id}/keys/{key_id}` — 删除

策略：
- **round_robin**: 循环轮询
- **failover**: 按顺序尝试，主失败切备
- **priority**: 按 priority 字段选最低编号

### REQ-3: 模型发现

`POST /api/v1/ai-services/{id}/refresh-models` → 调 `/v1/models` 列表，写入 `ai_service_models` 表（待建）。
返回 `{added: N, removed: M, unchanged: K}`。

### REQ-4: Chat 端点（编排层入口）

`POST /api/v1/ai-services/{id}/chat`：

- body: `{ model, messages, stream, max_tokens, temperature }`
- 鉴权：agent 必须提供 `agent.session_id`（HITL 中断用）
- 返回 SSE 流（stream=true）或同步 JSON（stream=false）

### REQ-5: 故障转移语义

- 主 Key 失败时，5xx/网络错误切到下一个 Key（最多 3 次）
- 全部 Key 失败 → 返回 503（不重试）
- 4xx 不切 Key（用户错误）

## Invariants（Stub）

- **INV-AI-01**: Key 永不明文返回 API（必须后 4 位脱敏）
- **INV-AI-02**: Provider 必须有至少 1 个活跃 Key 才能被 agent 调用
- **INV-AI-03**: agent 调用记录必须在 `ai_service_usage_log` 表（每日聚合）

## BDD Scenarios（Stub）

#### Scenario: 注册 OpenAI Provider
Given 新 base_url = "https://api.openai.com/v1"
When POST /api/v1/ai-services 提交 + POST 一个 Key
Then refresh-models 返回 GPT-4 / 4o 等

#### Scenario: failover 三 Key 第一失败
Given 3 个 Key（k1, k2, k3），k1 已被速率限制（429）
When POST chat 用 k1
Then 自动重试 k2，成功；response 标记 fallback=true

#### Scenario: agent chat HITL 中断
Given agent 调 chat 但模型请求外部函数调用（含敏感操作）
When 触发 interrupt_on
Then SSE 推送 `ai-service:permission-required`，等 UI Command(resume)

## E2E Checklist

- [ ] Playwright: 添加 Provider → 选 model → 提交对话 → 流式返回
- [ ] 性能：3 Key 轮询，p95 latency <800ms（不重试）

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。
