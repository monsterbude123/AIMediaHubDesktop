---
layer: fact
---

# 03-04-aigc-capabilities — Define（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [modules/03-04-aigc-capabilities.md](docs/modules/03-04-aigc-capabilities.md) 已有设计 + [ADR-030](docs/adr.md#adr-030) 重排到应用层 4c
> **所属层**: 应用层（Phase 4c）
> **视觉源**: ⚠️ 无专属 HTML 页面（应用层组合页面），待 Designer 评估是否新建 → 详见 `docs/prototypes/HANDOFF-DESIGNER.md`

## Why

AIGC 能力（Chat / Image / TTS / ASR / Vision / Embedding）是平台向插件暴露的"能力枚举"。能力不是实现能力，而是把已有服务（01-01-ai-services / 03-03-comfyui / 00-05-task-queue）按能力维度路由给上层 agent/插件。

## Capabilities (≤5)

1. **能力枚举注册表** — `aigc_capabilities` 表（key + description + target_service + schema）
2. **能力路由** — `POST /api/v1/aigc/{capability_key}/invoke` 通用入口
3. **输出归一化** — 不同服务的 output 转统一 DTO（content / artifacts / usage）
4. **组合能力** — 一个 capability 可链式调多个子能力（如 vision_caption = vision → llm_summarize）
5. **schema 校验** — 输入按 `input_schema` JSON Schema 校验

## Non-Goals

- 不重复实现 LLM（TTS/ASR/Vision 等通过 01-01-ai-services 网关调）
- 不做能力市场（Phase 5）
- 不实现内置工作流编排（用 00-05-task-queue 替代）

## Design（简略）

```
aigc_capabilities:
  chat       → target: ai-services/{id}/chat
  image_gen  → target: comfy.run OR ai-services/{id}/image
  tts        → target: ai-services/{id}/audio/speech
  asr        → target: ai-services/{id}/audio/transcription
  vision     → target: ai-services/{id}/vision (multimodal)
  embed      → target: ai-services/{id}/embeddings

POST /api/v1/aigc/{key}/invoke → 路由 → 调目标 → 归一化 → DTO 回
```

## Closure

`backend/src-tauri/src/modules/aigc/` 下 4 文件（registry/router/normalize/schema）。6 个内置能力 seed。验收：调 6 个能力都返回统一 DTO。

> Capabilities: 5 | Lines: 28 | Stub phase
