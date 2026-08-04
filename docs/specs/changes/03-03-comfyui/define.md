---
layer: fact
---

# 03-03-comfyui — Define（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [modules/03-03-comfyui.md](docs/modules/03-03-comfyui.md) 已有设计 + [ADR-030](docs/adr.md#adr-030) 重排到应用层 4b
> **所属层**: 应用层（Phase 4b）

## Why

ComfyUI 是工作流式 AIGC 工具（SD/FLUX/Wan/LTX 等），用 WebSocket 通信。本项目把 ComfyUI 适配为一个标准能力（不阻塞 AIGC 主流，作为可选 backend）。agent 通过 task_queue 提交任务 → ComfyUI 后端执行 → 图片入库走 asset-management。

## Capabilities (≤5)

1. **WebSocket 客户端** — 连接到 ComfyUI 后端，订阅 progress/executing/done 事件
2. **工作流模板管理** — `comfy_workflows` 表（JSON 模板，含 input/output schema）
3. **任务提交** — 走 00-05-task-queue，payload 引用 workflow_id + inputs
4. **多类型输出解析** — PNG/GIF/MP4，从 output 字段抽取 → 走 asset-mgmt 自动入库
5. **LoRA / Model 选择协议** — 通过 03-02-model-management 选模（不重复）

## Non-Goals

- 不打包 ComfyUI 安装（用户自备）
- 不支持 ComfyUI 之外的 SD 引擎（自研/StableSwarm 等留 Phase 5）

## Design（简略）

```
agent 提交 → 00-05-task-queue (capability=comfy.run)
   ↓
ComfyClient (Rust):
  ├─ WS handshake 到 ws://localhost:8188
  ├─ POST /prompt with workflow_json
  └─ stream: progressing → executing(node_X) → completed
   ↓
output 解析 → POST /api/v1/assets (multipart) → tag-system 自动打标
```

## Closure

`backend/src-tauri/src/modules/comfyui/` 下 5 文件（client/templates/parser/api）。前端 `comfyui-designer` UI（可选插件）。验收：跑通一份 SDXL 工作流（10 步），输出 PNG 入库 + 打 character tag。

> Capabilities: 5 | Lines: 30 | Stub phase
