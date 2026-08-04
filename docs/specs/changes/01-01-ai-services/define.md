---
layer: fact
---

# 01-01-ai-services — Define（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-030](docs/adr.md#adr-030) AI 服务作为编排层上游
> **所属层**: 平台能力层（Phase 2a）
> **视觉源**: [`aigc-desktop-ui.design/pages/ai-services.html`](../../../../aigc-desktop-ui.design/pages/ai-services.html)（标题: AI 服务 — AIGC Media Hub）← ⚠️ Designer 缺失，详见 `docs/prototypes/HANDOFF-DESIGNER.md`

## Why

LLM 调用是 agent 工作的前提。`ai_service_configs` + `ai_service_keys` 表已存在但后端未实施，前端 UI 已完成（26-ui-redesign）。编排层 agent 必须有 AI 服务网关才能工作：模型列表发现、Key 轮询、故障转移、并发限流。OpenAI 兼容协议是统一标准。

## Capabilities (≤5)

1. **OpenAI 兼容 Client** — 唯一 Adapter，调 `/v1/chat/completions`、`/v1/models`
2. **Provider 管理** — `POST /api/v1/ai-services` 注册 Provider，`refresh-models` 自动发现
3. **Key 加密 + 轮询** — AES-256-GCM，`Arc<AtomicUsize>` 轮询
4. **故障转移** — 主 Key 失败切换到备 Key，指数退避 + retry
5. **模型预算 + 配额** — 跟踪 token count，per-user/per-day 限额

## Non-Goals

- 不在 01-01-ai-services 存 LLM 默认配置（依 ADR-030，agent 默认项归 00-04-system-settings）
- 不实现 Anthropic / Google 原生协议（统一通过 OpenAI 兼容层，第三方转发即可）
- 不做 fine-tuning

## Design（简略）

```
ai_service_configs ─┬─ key: ai_service_keys (AES-GCM 加密)
                    ├─ adapter: OpenAICompatibleClient
                    └─ policy: round_robin | failover | priority

agent 调用：
   POST /api/v1/ai-services/{id}/chat
   body: { model, messages, stream }
   → LLM 调用 → stream 回写 → SSE 推前端
```

## Closure

`backend/src/modules/ai-services/` 下 5 文件（providers/keys/adapter/policy/endpoints）+ `frontend/src/modules/ai-services/` UI 升级（B 级已有）。验收：OpenAI/Anthropic 双向 fallback、Key 轮询流畅。

> Capabilities: 5 | Lines: 28 | Stub phase，待 spec-writer 完整化
