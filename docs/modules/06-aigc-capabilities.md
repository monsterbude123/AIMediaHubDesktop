# 模块 6: AIGC 基础功能集成

> **版本**: v3.0.0-alpha.8  
> **依赖**: AI 服务配置 (02)、任务队列 (03)、共享模块 (05)  
> **被依赖**: 所有 AIGC 应用插件  
> **设计焦点**: 通过 `ai_service_configs` + `OpenAICompatibleClient` 统一管道，覆盖 Chat / Image / TTS / ASR / Vision / Embedding 全部 REST 原子能力  
> **实施状态**: 🔴 未开始 — 依赖 02/03 模块（AI 服务 + 任务队列），将在 06-mvp-integration 阶段实施。01-scaffold-foundation 已创建关联表 migration（aigc_tasks 等）。

## §0 摘要

- **功能**: AIGC 能力集成框架（剧本创作台/视频编辑/无限画布/虚拟人 4 应用样例）
- **职责**: 插件形态的 AIGC 应用；通过 SDK（src/shared）使用平台能力
- **状态**: 🟡 计划中（阶段 1+ 业务阶段）
- **DoD**: SDK 完整 + 4 应用样例（DramaBench/VideoEdit/Canvas/Avatar）

> **何时读**: 设计 AIGC 应用 / 接入 SDK / 写应用原型
> **不读**: 写资产管理 / 任务队列（这些是平台核心，插件消费它们）| [返回 INDEX](../INDEX.md)
---

## 1. 覆盖范围

| 模式 | AI 能力 | 传输协议 | 输出 |
|------|---------|----------|------|
| `chat` | 对话 / LLM 推理 | REST + SSE 流式 | 文本 |
| `image` | 文生图 / 图生图 | REST | 图片文件 |
| `tts` | 文本转语音 | REST | 音频文件 |
| `asr` | 语音转文字 | REST (multipart) | 文本 + JSON |
| `vision` | 图片理解 / OCR | REST SSE (multimodal) | 文本 |
| `embedding` | 文本向量化 | REST | JSON |

所有能力均通过 OpenAI 兼容的 REST 端点接入，走同一套 `ai_service_configs` 配置 → `OpenAICompatibleClient` 执行 → 任务队列调度。

> **与 ComfyUI 的关系**: 两者共用同一个 `aigc_tasks` 任务队列和 `aigc_outputs` 产出表。分流点在执行层：REST 能力交给 `OpenAICompatibleClient`，ComfyUI 工作流交给 `ComfyUIClient`（[modules/07-comfyui-integration.md](07-comfyui-integration.md)）。Scheduler 在 `aigc_tasks` 中按 capability 路由到对应 handler。

---

## 2. 为什么不需要两级架构

这六个能力全部是 REST 协议。OpenAI 已经定义了标准端点路径：

| Capability | OpenAI 端点 | 请求格式 | 响应格式 |
|------------|-------------|----------|----------|
| TextChat | `/chat/completions` | JSON + SSE stream | SSE chunks → 文本 |
| ImageGeneration | `/images/generations` | JSON | JSON -> 下载图片 |
| TextToSpeech | `/audio/speech` | JSON | binary audio |
| SpeechToText | `/audio/transcriptions` | multipart/form-data | JSON |
| VisionAnalysis | `/chat/completions` (multimodal) | JSON + image input | SSE chunks → 文本 |
| TextEmbedding | `/embeddings` | JSON | JSON |

不需要 WebSocket、不需要自定义协议 handler。**一个 `OpenAICompatibleClient` struct 覆盖全部。**

---

## 3. 架构

```
┌──────────────────────────────────────────────────┐
│                  Task Scheduler                    │
│      扫描 aigc_tasks → 按 capability 路由          │
├──────────────────────────────────────────────────┤
│                                                    │
│  capability IN                                     │
│  (text-chat/image-generation/                      │
│   text-to-speech/speech-to-text/                   │
│   text-embedding/vision-analysis)                  │
│    → OpenAICompatibleClient                        │
│                                                    │
│  capability = 'comfyui-workflow'                   │
│    → ComfyUIClient (模块 07)                        │
│                                                    │
├──────────────────────────────────────────────────┤
│  ┌────────────────────────────────────────────┐   │
│  │         OpenAICompatibleClient              │   │
│  │                                             │   │
│  │  execute(capability, params) →              │   │
│  │    match capability.endpoint_path() {       │   │
│  │      "/chat/completions"    → chat(...)     │   │
│  │      "/images/generations"  → image(...)    │   │
│  │      "/audio/speech"        → tts(...)      │   │
│  │      "/audio/transcriptions"→ asr(...)      │   │
│  │      "/embeddings"          → embed(...)    │   │
│  │    }                                        │   │
│  └────────────────────────────────────────────┘   │
│                                                    │
│  端点配置来自 ai_service_configs 表                 │
│  模型列表从 /v1/models 动态发现                      │
└──────────────────────────────────────────────────┘
```

### 3.1 设计原则

1. **一个 struct 覆盖全部** — `OpenAICompatibleClient` 处理所有 REST 对话/生图/TTS/ASR/Embedding
2. **配置驱动** — 新增任意 OpenAI 兼容端点（Groq、Mistral、DeepSeek、通义千问）只需一条 INSERT
3. **协议差异在 struct 内部消化** — multipart upload (ASR)、binary response (TTS)、SSE stream (Chat) 都是 `execute()` 的内部实现细节，调用者不感知
4. **模型自动发现** — `ai_service_configs.models` 列从 `/v1/models` 自动填充，无需手动注册

---

## 4. Capability 枚举

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum Capability {
    TextChat,              // POST /chat/completions           → SSE stream
    ImageGeneration,       // POST /images/generations         → JSON → download images
    TextToSpeech,          // POST /audio/speech               → binary audio
    SpeechToText,          // POST /audio/transcriptions       → JSON
    TextEmbedding,         // POST /embeddings                 → JSON
    VisionAnalysis,        // POST /chat/completions (multimodal) → SSE stream
}

impl Capability {
    pub fn endpoint_path(&self) -> &'static str {
        match self {
            Self::TextChat | Self::VisionAnalysis => "/chat/completions",
            Self::ImageGeneration => "/images/generations",
            Self::TextToSpeech => "/audio/speech",
            Self::SpeechToText => "/audio/transcriptions",
            Self::TextEmbedding => "/embeddings",
        }
    }

    // DB 字符串映射 / JSON 序列化参见 03 模块完整定义
}
```

---

## 5. 任务队列适配：多输出类型

不同 capability 的输出格式不同，统一通过 `aigc_outputs` 表管理：

```sql
CREATE TABLE aigc_outputs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id     TEXT NOT NULL REFERENCES aigc_tasks(id) ON DELETE CASCADE,
    file_path   TEXT NOT NULL,
    media_type  TEXT NOT NULL CHECK (media_type IN ('image','video','audio','text','json')),
    mime_type   TEXT,
    file_size   INTEGER,
    width       INTEGER,
    height      INTEGER,
    duration    REAL,
    sort_order  INTEGER DEFAULT 0,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
```

输出路由：

```
execute_task() 完成 → 根据 capability 解析 result:
  TextChat / VisionAnalysis   → result_json + 零个文件
  ImageGeneration              → result_json + aigc_outputs 插入图片文件
  TextToSpeech                 → result_json + aigc_outputs 插入音频文件
  SpeechToText / TextEmbedding → result_json (纯 JSON, 零个文件)
```

任务完成后，`aigc_outputs` 中的文件路径自动创建 `assets` 记录。

---

## 6. 流式处理

Chat 和 Vision 的 SSE 流式响应：

```
OpenAICompatibleClient.execute(TextChat, params)
  → POST /chat/completions (stream: true)
  → 逐 token 写入 mpsc channel
  → Scheduler 转发到 broadcast channel
  → 前端 EventSource 接收
```

非流式（Image/TTS/ASR/Embedding）直接等 HTTP response 完成后返回。

---

## 7. 插件集成

插件通过 `@shared/hooks/useAigc.ts` 调用，不感知底层协议：

```typescript
const { submit } = useAigc();
await submit({
  capability: Capability.ImageGeneration,
  service_id: "openai",
  params: { prompt: "...", n: 4, size: "1024x1024" }
});
```

---

## 8. 扩展分析

### 8.1 新端点

| 场景 | 动作 | 代码变更 |
|------|------|:---:|
| 新增 OpenAI 兼容端点 (Groq, Mistral) | `INSERT INTO ai_service_configs` | 零 |
| 新模型发布 | `/v1/models` 自动发现 | 零 |

### 8.2 新 AI 能力

| 新能力 | 处理方式 |
|--------|---------|
| 音乐生成 (Suno) | 如果走 REST → 新增 Capability 变体 + endpoint_path |
| 代码补全 (FIM) | 复用 TextChat |
| 图像编辑 | 复用 ImageGeneration |
| 声音克隆 | 新增 Capability（独立 REST 端点或通过 TTS 端点扩展） |

### 8.3 非 REST 协议能力

如果未来需要接入 WebSocket 或 gRPC 协议的能力（如 MCP），不会在 `OpenAICompatibleClient` 中打补丁。而是新增独立的协议客户端模块，通过 `task.service_id` 的配置字段路由到对应 handler。这是 [07-comfyui-integration.md](07-comfyui-integration.md) 已经证明的模式。

---

## 9. 能力插件清单

| 插件 | Capability | 输出 |
|:---|------|------|
| AI 对话 | TextChat | 文本 |
| AI 生图 | ImageGeneration | 图片文件 |
| TTS | TextToSpeech | 音频文件 |
| ASR | SpeechToText | 文本 + JSON |
| 图片理解 | VisionAnalysis | 文本 |
| 文本向量化 | TextEmbedding | JSON |

---

## 10. Phase 规划

| Phase | 范围 | Capability |
|:---|------|------|
| **Phase 0** | OpenAICompatibleClient + 任务队列基础 | TextChat, TextEmbedding |
| **Phase 1** | + Image, TTS, ASR, Vision | ImageGeneration, TextToSpeech, SpeechToText, VisionAnalysis |

> AudioGeneration（TextToSpeech 的别名，语义更广）、VideoGeneration、ComfyUI 工作流 —— 这些属于 ComfyUI 模块（07），不是 AI 服务层的 REST 原子能力。

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-06-13 | 初始版本 |
| 2026-06-13 | **架构修正**: 剥离 ComfyUI/Workflow/Video/Tier2 → 独立为 07-comfyui-integration；06 聚焦纯 REST AI 服务管道 |
