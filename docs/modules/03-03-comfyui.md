---
layer: fact
---

# 模块 7: ComfyUI 集成

> **版本**: v3.0.0-alpha.8  
> **依赖**: 资产管理 (01)、任务队列 (03)、共享模块 (05)  
> **被依赖**: ComfyUI 工作流插件  
> **设计原则**: ComfyUI 任务进入同一个 `aigc_tasks` 队列（capability = `comfyui-workflow`），由 Scheduler 路由到 `ComfyUIClient` 执行。与 AIGC 基础功能（06）共用队列和产出表，分流点仅在执行层的 handler。  
> **实施状态**: 🔴 未开始 — 依赖 03 模块（任务队列），将在 06-mvp-integration 阶段实施。01-scaffold-foundation 已创建关联表 migration。

## §0 摘要

- **功能**: ComfyUI 工作流集成（SD/FLUX/Wan/LTX）+ HTTP API 客户端 + 工作流模板
- **职责**: AIGC 视频/图像生成；调用 ComfyUI HTTP API
- **状态**: 🟡 计划中（ComfyUI 接入）
- **DoD**: ComfyUI HTTP API 客户端 + 工作流模板库 + 进度回调

> **何时读**: 接入 ComfyUI / 写工作流模板 / 实现视频生成
> **不读**: 写资产管理 / 标签（ComfyUI 是 AIGC 能力，与资产管理平级）| [返回 INDEX](../INDEX.md)
---

## 1. 职责边界

- ✅ ComfyUI 服务健康检查（本地 `/system_stats` 端点）
- ✅ 提交工作流到 ComfyUI 队列（WebSocket）
- ✅ 轮询执行状态与进度
- ✅ 下载生成的图片/视频/音频到本地输出目录
- ✅ 输出文件自动注册到 `aigc_outputs` → `assets` 表
- ❌ 不负责 ComfyUI 服务本身的启动和停止
- ❌ 不走 `ai_service_configs` + `OpenAICompatibleClient` REST 管道

---

## 2. 数据模型

### 2.1 ComfyUI 输出分类

```rust
struct ComfyUIOutputs {
    output_images: Vec<OutputFile>,  // .png/.jpg/.webp
    output_videos: Vec<OutputFile>,  // .mp4/.webm/.mov/.avi/.mkv
    output_audios: Vec<OutputFile>,  // .mp3/.wav/.ogg/.flac/.aac/.m4a
    output_texts:  Vec<OutputFile>,  // .txt/.md/.json/.csv
}

struct OutputFile {
    filename: String,
    subfolder: String,
    file_type: String,
}
```

### 2.2 执行记录

```sql
CREATE TABLE comfyui_executions (
    id              TEXT PRIMARY KEY,
    task_id         TEXT NOT NULL REFERENCES aigc_tasks(id) ON DELETE CASCADE,
    prompt_id       TEXT,                     -- ComfyUI 返回的 prompt_id
    workflow_json   TEXT NOT NULL,            -- 工作流 JSON 原文
    status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','running','completed','failed','cancelled')),
    progress        REAL NOT NULL DEFAULT 0,
    output_images   TEXT,                     -- JSON: OutputFile[]
    output_videos   TEXT,
    output_audios   TEXT,
    output_texts    TEXT,
    error           TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    started_at      TEXT,
    completed_at    TEXT
);

CREATE INDEX idx_comfyui_task ON comfyui_executions(task_id);
```

---

## 3. API 设计

ComfyUI 通过 WebSocket 通信，但平台暴露 REST 接口供插件调用：

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/v1/comfyui/execute` | 提交工作流执行 |
| GET | `/api/v1/comfyui/executions/:id` | 查询执行状态 |
| GET | `/api/v1/comfyui/executions/:id/stream` | SSE 进度流 |
| POST | `/api/v1/comfyui/executions/:id/cancel` | 取消执行 |
| GET | `/api/v1/comfyui/health` | ComfyUI 服务健康检查 |
| GET | `/api/v1/comfyui/workflows` | 内置工作流模板列表 |

### 提交工作流 Body

```json
{
  "workflow": { "...": "ComfyUI workflow JSON" },
  "params": {
    "prompt": "cyberpunk city",
    "negative_prompt": "...",
    "steps": 20,
    "cfg": 7.0,
    "width": 1024,
    "height": 1024
  }
}
```

---

## 4. 执行流程

```
[POST /api/v1/comfyui/execute]
  → Scheduler 创建 aigc_tasks 记录 (capability = "comfyui-workflow")
  → 创建 comfyui_executions 关联记录
  → Scheduler 轮询时匹配 capability → 路由到 ComfyUIClient
       ↓
[WebSocket] 提交 prompt 到 ComfyUI
  POST ws://localhost:8188/ws → { type: "prompt", prompt: workflow }
       ↓
[轮询] 监听 WebSocket 消息:
  → type: "progress"   → 更新 comfyui_executions.progress
                       → broadcast → 前端 SSE
  → type: "executed"   → 提取输出文件列表
  → type: "execution_error" → 记录错误
       ↓
[下载输出]
  GET /view?filename=...&subfolder=...
  → 保存到 data_dir/comfyui/{execution_id}/
       ↓
[入库]
  → 写入 aigc_outputs (image/video/audio)
  → 写入 assets 表 (资产扫描自动注册)
  → 更新 aigc_tasks.status = 'completed'
  → broadcast → 通知前端
```

---

## 5. Rust 实现骨架

```rust
// comfyui_client.rs
pub struct ComfyUIClient {
    base_url: String,
    ws_url: String,
    output_dir: PathBuf,
}

impl ComfyUIClient {
    pub async fn health_check(&self) -> Result<ComfyUIStatus, AppError> {
        // GET {base_url}/system_stats
    }

    pub async fn execute_workflow(
        &self,
        task_id: &str,
        workflow: &serde_json::Value,
    ) -> Result<ComfyUIOutputs, AppError> {
        // 1. WebSocket 连接 ws://{host}:8188/ws?clientId={task_id}
        // 2. 发送 prompt 消息
        // 3. 循环接收消息直到 execution_complete 或 error
        // 4. 下载输出文件
        // 5. 返回 ComfyUIOutputs
    }

    pub async fn cancel_execution(&self, prompt_id: &str) -> Result<(), AppError> {
        // POST /interrupt
    }
}
```

---

## 6. 与 AIGC 基础功能的关系

| | AIGC 基础功能 (06) | ComfyUI (07) |
|:---|------|------|
| 任务入队 | `aigc_tasks` 表 | 同（capability = `comfyui-workflow`） |
| 调度 | Scheduler 扫描 `aigc_tasks` | 同 |
| 协议 | REST (OpenAI 兼容) | WebSocket |
| 客户端 | `OpenAICompatibleClient` | `ComfyUIClient` |
| 配置来源 | `ai_service_configs` 表 | 本地服务地址 `settings.json` |
| 输出入库 | `aigc_outputs` → `assets` | 同 |

统一在队列层，分流在执行层。

---

## 7. 工作流模板管理

内置工作流模板位于 `config/comfyui-workflows/`:

| 模板 | 类型 | 描述 |
|------|------|------|
| `sdxl-turbo.json` | t2i | SDXL Turbo 文生图 |
| `wan-video.json` | t2v | Wan 视频生成 |
| `img2img.json` | i2i | 图生图 |

用户可通过 API 管理自定义工作流。

---

## 8. RunningHub 云端替代

RunningHub 是 ComfyUI 工作流的云执行平台。其接入同样不走 AI service REST 管道，而是作为 `ComfyUIClient` 的一个执行目标：

```
ComfyUIClient.execute_workflow(task_id, workflow)
  → 检查 settings.json 中的 execution_target:
    "local"       → 连接本地 ws://localhost:8188
    "runninghub"  → 连接 RunningHub API (自定义 REST)
```

RunningHub 的执行流程（轮询已完成任务的 status、下载输出文件）与本地 ComfyUI 完全一致，只是传输层不同。

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-06-13 | 初始版本：从 06 拆分出 ComfyUI 独立模块 |
