---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
---

# 03-03-comfyui — Spec（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [modules/03-03-comfyui.md](docs/modules/03-03-comfyui.md) + [ADR-030](docs/adr.md#adr-030)

## Requirements

### REQ-1: ComfyClient 连接管理

- `comfy_servers` 表（多 ComfyUI 实例支持）：
  ```
  id | url | enabled | last_heartbeat | created_at
  ```
- 每 5s 心跳，断线重连（指数退避）
- 多实例：worker pool 哈希分配

### REQ-2: Workflow 模板 CRUD

- `comfy_workflows` 表：
  ```
  id | name | json | inputs_schema | outputs_schema | created_at
  ```
- API：
  - `GET /api/v1/comfy/workflows`
  - `POST /api/v1/comfy/workflows`（multipart 或 JSON upload）
  - `PUT /api/v1/comfy/workflows/{id}`
  - `DELETE /api/v1/comfy/workflows/{id}`

### REQ-3: 任务执行

`POST /api/v1/comfy/run`：

```json
{
  "workflow_id": "uuid",
  "inputs": { "prompt": "1girl", "seed": 42, "steps": 20 },
  "model_id": "model-uuid"  // 可选，从 03-02-model-management 选
}
```

走 00-05-task-queue，capability = "comfy.run"。

### REQ-4: 输出解析

监听 WS `progress` / `executed` 事件，匹配 outputs 节点：

| 节点类型 | 资产类型 | 入库标签 |
|---------|---------|---------|
| SaveImage | image | format=PNG, model from workflow |
| SaveGIF | image | format=GIF |
| SaveVideo | video | extension-based |
| VHS_VideoCombine | video | codec-based |

通过 `POST /api/v1/assets` 自动入库，触发 01-02-tag-system 自动规则。

### REQ-5: 模型选择

通过 `03-02-model-management` 模型选择 API，不在 ComfyUI 单独做：

- `GET /api/v1/models?format=checkpoint`
- 用户在 UI 选 → 自动写入 workflow.inputs.checkpoint

## Invariants（Stub）

- **INV-COMFY-01**: ComfyUI 实例 URL 必须是 ws:// 或 wss://
- **INV-COMFY-02**: 单次执行超时 30 min（长任务自动取消）
- **INV-COMFY-03**: 输出必须含至少 1 个 image/video（空 outputs 视为失败）

## BDD Scenarios（Stub）

#### Scenario: 提交 SDXL 文生图
Given workflow "txt2img" 已上传
When POST /api/v1/comfy/run workflow_id="txt2img" inputs={prompt:"1girl"}
Then task 走 00-05-task-queue
And 30s 内收到 progress 事件 20 次（steps）
And 执行完成 → PNG 自动入库（tag: format=PNG, model=SDXL）

#### Scenario: 断线重连
Given ComfyUI 进程被 kill
When 客户端尝试 WS
Then 5s 后重试，30s 后仍未恢复 → 心跳 down

#### Scenario: 多实例分配
Given 2 个 comfy_servers（high_priority, low_priority）
When POST /api/v1/comfy/run
Then 按 priority 选择实例

## E2E Checklist

- [ ] Playwright: 装 2 个 ComfyUI 实例 → 切模型 → 跑文生图 → 看到 PNG 入库
- [ ] 性能：标准 SDXL 20 步 <30s

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。
