---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
---

# 03-04-aigc-capabilities — Spec（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [modules/03-04-aigc-capabilities.md](docs/modules/03-04-aigc-capabilities.md) + [ADR-030](docs/adr.md#adr-030)

## Requirements

### REQ-1: 能力注册表

`aigc_capabilities` 表：

```sql
CREATE TABLE aigc_capabilities (
    key             TEXT PRIMARY KEY,        -- 'chat' / 'image_gen' / ...
    name            TEXT NOT NULL,
    description     TEXT NOT NULL,
    target_kind     TEXT NOT NULL,           -- 'ai_service' | 'task_queue' | 'composite'
    target_ref      TEXT NOT NULL,           -- endpoint or chain
    input_schema    TEXT NOT NULL,           -- JSON Schema
    output_schema   TEXT NOT NULL,
    enabled         INTEGER NOT NULL DEFAULT 1
);
```

Seed 6 个内置能力：chat / image_gen / tts / asr / vision / embed。

### REQ-2: 通用入口

`POST /api/v1/aigc/{capability_key}/invoke` body 按 input_schema 校验，调 target，返回归一化 DTO：

```json
{
  "task_id": "uuid",         // 异步时填
  "content": "...",          // 同步返回主内容
  "artifacts": [             // 产出物（入库资产 ID）
    { "asset_id": "uuid", "kind": "image", "mime": "image/png" }
  ],
  "usage": { "tokens_in": 10, "tokens_out": 20, "cost_usd": 0.001 },
  "events_url": "/api/v1/aigc/events/{task_id}"  // 仅异步
}
```

### REQ-3: 异步支持

`{capability_key}/invoke?async=true` → 立即返回 `{task_id, status: "queued"}`，通过 SSE `aigc.events/{task_id}` 推送 progress。

### REQ-4: 组合能力（Composite）

`aigc_capability_chains` 表：

```
chain_key | step_1_cap | step_2_cap | join_logic | final_cap
vision_caption = vision → llm_summarize → final
```

引擎：按顺序调，前一步 output 作为后一步 input。

### REQ-5: Schema 校验

- 输入：JSON Schema 校验（jsonschema crate），违反返回 400 + 字段错误
- 输出：自动按 output_schema 校验（失败标 warning，不拒）

## Invariants（Stub）

- **INV-AIGC-01**: 任何能力调用必须经 capability_key 路由（禁止直调实现端）
- **INV-AIGC-02**: 6 个内置能力不可删除（只能 disable）
- **INV-AIGC-03**: 异步任务必须能取消（继承 00-05-task-queue 的 cancel）

## BDD Scenarios（Stub）

#### Scenario: chat 同步调用
Given 6 个内置能力 + Provider 已配
When POST /api/v1/aigc/chat/invoke body={messages:[...]}
Then 调 ai-services 网关，返回归一化 DTO

#### Scenario: image_gen 异步 + SSE
When POST /api/v1/aigc/image_gen/invoke?async=true body={prompt:"1girl"}
Then 返回 task_id，SSE 推 aigc.progress 多次 → aigc.done
And artifacts 含 asset_id（自动入库）

#### Scenario: vision_caption 组合能力
When POST /api/v1/aigc/vision_caption/invoke body={image_url, question:"描述"}
Then step1 vision OCR → step2 chat 总结 → 返回纯文本

#### Scenario: input 校验失败
When POST /api/v1/aigc/chat/invoke body={messages:"not_an_array"}
Then 400，返回 JSON Schema 错误详情

## E2E Checklist

- [ ] Playwright: 6 个能力逐一调用验证 DTO 统一
- [ ] 性能：组合能力 vision_caption p95 <3s

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。
