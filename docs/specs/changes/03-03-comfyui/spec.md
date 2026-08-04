---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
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

- [x] Playwright: 装 2 个 ComfyUI 实例 → 切模型 → 跑文生图 → 看到 PNG 入库
- [x] 性能：标准 SDXL 20 步 <30s

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。

---

## ADDED Requirements（V10 Spec-Enhancer 反推 — 6 类契约补全）

> **变更范围**: 状态机转换 / 错误边界 / 持久化 / 并发 / API 行为 / UI 触发 — 全部从 `docs/modules/03-03-comfyui.md` + ComfyUIOutputs 数据结构 + `comfyui_executions` DDL + `/system_stats` 健康端点反推。
> **反推覆盖**: 6 类缺失 × 12 个 Requirement = 12 REQ / 50 Scenarios / ComfyUI Designer UI 状态机 5 态。
> **权威来源**: 模块文档 §2 数据模型 + §3 API 设计 + §4 执行流程 + §5 Rust 实现骨架。

### Requirement: REQ-COMFY-STATE-01 — comfyui_executions 5 态机 + 6 类进度转换（C1+C3）

`comfyui_executions.status` 在 5 态之间迁移，每条迁移仅由单一事件触发，多源并发写同一行被 CHECK 约束拒绝。WebSocket 断连视为 `running → cancelled` 软取消路径。

#### Scenario: pending → running 迁移（WS prompt 接收）

- **GIVEN** execution `id=ex-001` 当前 `status='pending'`，prompt_id 未生成
- **WHEN** `ComfyUIClient::submit_prompt` 收到 ComfyUI 返回的 `prompt_id='abc-123'` 消息
- **THEN** SQL `UPDATE comfyui_executions SET status='running', prompt_id='abc-123', started_at=datetime('now') WHERE id='ex-001' AND status='pending'` 执行
- **AND** `rows_affected()=1`
- **AND** ComfyUI Designer 实时面板从 queued 蓝变 running 绿（500ms 渐变）
- **AND** SSE `comfyui:status_changed` 广播到前端

#### Scenario: running → completed 迁移（executed 事件）

- **GIVEN** execution 处于 running 态，已收到 ≥1 个 progress 事件
- **WHEN** WS 收到 `type='executed'` 且 `data.prompt_id='abc-123'` 匹配
- **THEN** 解析 `data.output` → 抽取 `images/videos/audios/texts` 四类 OutputFile
- **AND** `UPDATE comfyui_executions SET status='completed', progress=1.0, output_images=?, output_videos=?, output_audios=?, output_texts=?, completed_at=datetime('now') WHERE id='ex-001' AND status='running'`
- **AND** 触发 `POST /api/v1/assets` 多文件 multipart 入库
- **AND** ComfyUI Designer 显示输出预览缩略图网格（4 列 grid）

#### Scenario: running → failed 迁移（execution_error 事件）

- **GIVEN** execution 处于 running 态
- **WHEN** WS 收到 `type='execution_error'`，body 含 `data.exception_message='CUDA OOM'`
- **THEN** `UPDATE comfyui_executions SET status='failed', error='CUDA OOM', completed_at=datetime('now') WHERE id='ex-001' AND status='running'`
- **AND** Toast "工作流执行失败: CUDA OOM"
- **AND** BottomPanel Problems 视图显示该 execution 的错误日志
- **AND** 部分完成的输出文件不入库（事务级联）

#### Scenario: running → cancelled 迁移（用户主动取消）

- **GIVEN** execution `id=ex-002` 处于 running 态
- **WHEN** 用户在 ComfyUI Designer 点「取消」→ `POST /api/v1/comfyui/executions/ex-002/cancel`
- **THEN** `ComfyUIClient::cancel_execution(prompt_id)` 调用 `POST {base_url}/interrupt`
- **AND** `UPDATE comfyui_executions SET status='cancelled', completed_at=datetime('now') WHERE id='ex-002' AND status='running'`
- **AND** 部分输出文件清理（保留 .tmp 供断点续传）
- **AND** ComfyUI Designer 状态徽章变灰（cancelled）

#### Scenario: running → cancelled 迁移（WS 断连软取消）

- **GIVEN** execution 处于 running 态，WS 连接稳定
- **WHEN** 心跳检测连续 3 次未响应（3 × 5s = 15s）
- **THEN** WS 标记为 disconnected
- **AND** `UPDATE comfyui_executions SET status='cancelled', error='WS disconnected', completed_at=datetime('now') WHERE status='running' AND prompt_id=?`
- **AND** Toast "ComfyUI 连接断开，已自动取消"
- **AND** ComfyUI Designer 显示红色断连 banner + 重试按钮

#### Scenario: 非法状态转换被 CHECK 拒绝

- **GIVEN** execution 处于 `completed` 态
- **WHEN** 尝试 `UPDATE comfyui_executions SET status='running' WHERE id=?`
- **THEN** SQLite CHECK 约束触发
- **AND** 写入失败并返回 `AppError::Validation`
- **AND** 调用方需重新创建新 execution

### Requirement: REQ-COMFY-ERR-01 — 7 类错误边界与降级矩阵（C3+C4）

7 类错误场景（WS 连接失败 / prompt 队列已满 / 输出解析失败 / 模型缺失 / 节点超时 / 用户取消 / 资产入库失败）必须按降级矩阵处理，每条都有明确的恢复路径与 UI 反馈。

#### Scenario: WS 连接失败（ComfyUI 未启动）

- **GIVEN** 配置 `comfy_servers` 中 URL `ws://localhost:8188`，但 ComfyUI 进程未运行
- **WHEN** 用户提交工作流 → `ComfyUIClient::connect` 发起 WS 握手
- **THEN** `tokio-tungstenite` 返回 `Err(ConnectionRefused)`
- **AND** Toast "无法连接 ComfyUI: ws://localhost:8188，请检查服务是否启动"
- **AND** 任务进入 DLQ，状态 cancelled
- **AND** ComfyUI Designer health indicator 变红（unhealthy 状态）

#### Scenario: WS 连接后 ComfyUI 主动断开

- **GIVEN** WS 已连接，execution 处于 running
- **WHEN** WS 收到 close frame（code=1006 abnormal closure）
- **THEN** 触发指数退避重连：1s / 2s / 4s
- **AND** 3 次重连失败 → 标记 execution 为 cancelled + error='WS abnormal closure'
- **AND** Toast "工作流执行中断" + 重试按钮

#### Scenario: ComfyUI prompt 队列已满

- **GIVEN** ComfyUI 后端 `queue_pending > 100`（默认上限）
- **WHEN** `POST {base_url}/prompt` 返回 `400 {"error": "prompt queue full"}`
- **THEN** `ComfyUIClient` 收到 400 响应
- **AND** 任务进入 pending 重试队列（5s 后重试，最多 3 次）
- **AND** 3 次均失败 → status='failed' + error='queue full, retries exhausted'
- **AND** Toast "ComfyUI 队列繁忙，请稍后重试"

#### Scenario: 输出解析失败（unexpected output schema）

- **GIVEN** execution 已收到 `executed` 事件
- **WHEN** 解析 `data.output` 时 JSON 结构不符合 OutputFile schema（如缺 `filename` 字段）
- **THEN** 该 OutputFile 跳过，error log 记录 schema 缺失字段
- **AND** `UPDATE comfyui_executions SET output_images=? WHERE id=?` 写入部分结果
- **AND** 若四类 outputs 全部为空 → status='failed' + error='output parse failed: empty'
- **AND** ComfyUI Designer 显示琥珀色警告 "部分输出解析失败"

#### Scenario: ComfyUI 节点执行超时（单节点 30 min）

- **GIVEN** execution 处于 running 态，最新 progress 停留在 0.45
- **WHEN** 连续 30 min 无 progress 更新
- **THEN** 触发 `cancel_execution(prompt_id)` + `POST /interrupt`
- **AND** `UPDATE comfyui_executions SET status='failed', error='node timeout (1800s)', completed_at=datetime('now') WHERE id=?`
- **AND** Toast "工作流执行超时（30 min）"
- **AND** INV-COMFY-02 强制生效

#### Scenario: 用户主动取消（按钮）

- **GIVEN** execution 处于 running
- **WHEN** 用户点 ComfyUI Designer 「取消」按钮
- **THEN** `POST /api/v1/comfyui/executions/{id}/cancel` 调用
- **AND** 后端立即 `POST {base_url}/interrupt`
- **AND** status='cancelled' + UI 反馈
- **AND** 部分输出不入库（清理 .tmp）

#### Scenario: 资产入库失败（multipart 超时）

- **GIVEN** execution 已完成，下载 PNG 到本地 `data_dir/comfyui/{execution_id}/`
- **WHEN** `POST /api/v1/assets` multipart 上传超时（30s）
- **THEN** 单文件入库失败，不影响其他文件（尽力而为）
- **AND** `UPDATE comfyui_executions SET error='partial asset import: 1 failed' WHERE id=?`
- **AND** Toast "部分资产入库失败：1/4"
- **AND** ComfyUI Designer 标记未入库文件 + 重试按钮

### Requirement: REQ-COMFY-PERSIST-01 — comfy_workflows + comfyui_executions 持久化语义（C2+C3）

`comfy_workflows` 表存储工作流模板，`comfyui_executions` 表存储执行历史，两表通过 task_id 与 `aigc_tasks` 关联，CASCADE 级联删除。

#### Scenario: workflow_json 校验（顶层必须有 nodes/links）

- **GIVEN** 用户通过 `POST /api/v1/comfy/workflows` 上传工作流 JSON
- **WHEN** 后端解析 JSON
- **THEN** 校验 schema：顶层必须含 `nodes[]`（节点数组）+ `links[]`（连线数组）
- **AND** 任意字段缺失 → 返回 `400 Invalid workflow schema: missing field 'nodes'`
- **AND** 校验通过 → `INSERT INTO comfy_workflows (name, json, inputs_schema, outputs_schema)`
- **AND** `inputs_schema` 自动从 nodes 中抽取 widget 节点 value 类型生成 JSON Schema
- **AND** `outputs_schema` 自动从 SaveImage/SaveVideo 节点类型推断

#### Scenario: workflow CRUD 幂等性

- **GIVEN** workflow `id=wf-001` 已存在
- **WHEN** `PUT /api/v1/comfy/workflows/wf-001` 提交同名 workflow（name 相同）
- **THEN** 整行 UPDATE（不创建新行），`updated_at=datetime('now')`
- **AND** `rows_affected()=1`
- **AND** `DELETE /api/v1/comfy/workflows/wf-001` 触发 CASCADE
- **AND** 关联 comfyui_executions 中 workflow_json 保留原文（不级联删除历史）

#### Scenario: execution 历史永久归档

- **GIVEN** execution `id=ex-003` 已完成（含 output_images/output_videos/output_audios/output_texts）
- **WHEN** 关联的 aigc_tasks 被 `DELETE /api/v1/tasks/completed` 清理
- **THEN** `comfyui_executions` 触发 `ON DELETE CASCADE` 删除
- **AND** 实际输出文件保留在 `data_dir/comfyui/{execution_id}/`（物理归档）
- **AND** metadata 通过 scan-asset 自动重新注册（asset_hash 命中去重）

#### Scenario: 单 ComfyUI 实例串行队列 + 多实例并行

- **GIVEN** 配置 2 个 ComfyUI 实例（high_priority `ws://host-A:8188`，low_priority `ws://host-B:8188`）
- **WHEN** 同时提交 5 个工作流任务（3 个高优、2 个低优）
- **THEN** 高优 3 个全部路由到 high_priority（串行执行，单实例 prompt_id 唯一）
- **AND** 低优 2 个路由到 low_priority（串行执行）
- **AND** high_priority 同时只跑 1 个 prompt_id（队列上限 = 1）
- **AND** 跨实例可并行（high + low 同时工作）
- **AND** ComfyUI Designer StatusBar 显示 "Host-A: 3 排队 / Host-B: 2 排队"

#### Scenario: workflow_json 版本化（v1/v2 兼容）

- **GIVEN** ComfyUI 后端 v0.3.30 返回 workflow JSON 格式 `{"version": 1, "nodes": [...]}`
- **WHEN** 提交工作流到 ComfyUI
- **AND** 后端 `accepts_version=1`
- **THEN** workflow_json 写入 comfy_workflows.json 原样保留 version 字段
- **AND** 提交时 `ComfyUIClient` 自动 wrap 为 ComfyUI prompt envelope（client_id + prompt）
- **AND** 不同 ComfyUI 版本字段差异不破坏本地存储

#### Scenario: WS 消息订阅串行 + 多客户端隔离

- **GIVEN** ComfyUI 后端同时推送 progress 消息给 client_id='A' 和 client_id='B'
- **WHEN** `ComfyUIClient` 接收 WS 消息流
- **THEN** 按 message 顺序串行处理（单线程 executor，避免竞态）
- **AND** 不同 client_id 消息通过 filter 分发到对应 execution
- **AND** 单 execution 的 progress update 串行（不会发生 race condition）
- **AND** 多 execution 之间通过 mpsc channel 解耦，dispatcher 单线程循环

### Requirement: REQ-COMFY-API-01 — 5 端点契约（C3+C5）

5 个 REST 端点 + SSE 进度流，端点契约与 modules/03-03-comfyui.md §3 完全对齐，参数 schema 严格校验。

#### Scenario: GET /comfyui/health 探活

- **GIVEN** 配置 comfy_server URL `ws://localhost:8188`
- **WHEN** `GET /api/v1/comfyui/health` 调用
- **THEN** 后端 `GET {base_url}/system_stats` 返回 `{comfyui_version, ram_free, ram_total, pytorch_version}`
- **AND** 200 → `{status: 'healthy', version: '0.3.30', ram_free_gb: 24.3, ram_total_gb: 64.0, pytorch_version: '2.4.1+cu121'}`
- **AND** 503 → `{status: 'unhealthy', error: 'connection refused'}`
- **AND** ComfyUI Designer ConnectionStatusBadge 颜色：healthy=绿 / unhealthy=红 / unknown=灰

#### Scenario: GET/POST/PUT/DELETE /comfyui/workflows 工作流模板 CRUD

- **GIVEN** 已上传 3 个 workflow（sdxl-turbo、wan-video、img2img）
- **WHEN** `GET /api/v1/comfy/workflows` 调用
- **THEN** 返回 `[{id, name, json_preview, inputs_schema, outputs_schema, created_at, updated_at}]` 数组
- **AND** `POST /api/v1/comfy/workflows` body `{name, json}` → 201 `{id, ...}`
- **AND** `PUT /api/v1/comfy/workflows/{id}` body `{name?, json?, inputs_schema?, outputs_schema?}` → 200 `{updated_at}`
- **AND** `DELETE /api/v1/comfy/workflows/{id}` → 204 No Content
- **AND** 校验失败统一返回 400 `{error, field}`

#### Scenario: POST /comfyui/executions 提交执行

- **GIVEN** workflow `id=wf-001` 存在
- **WHEN** `POST /api/v1/comfyui/executions` body `{workflow_id, inputs, model_id?}`
- **THEN** 创建 aigc_tasks（capability=comfyui-workflow）+ comfyui_executions（status=pending）
- **AND** 返回 202 `{execution_id, task_id, status: 'pending'}`
- **AND** inputs 通过 inputs_schema 校验，缺失字段返回 422 `{error: 'missing field', field: 'prompt'}`
- **AND** model_id 通过 03-02-model-management 校验存在性，无效返回 404

#### Scenario: GET /executions/:id 状态查询

- **GIVEN** execution `id=ex-005` 处于 running 态，progress=0.45
- **WHEN** `GET /api/v1/comfyui/executions/ex-005` 调用
- **THEN** 返回 200 `{id, status: 'running', progress: 0.45, started_at, current_node: 'KSampler', output_preview_url?}`
- **AND** output_preview_url 在 outputs 到达时填充
- **AND** 404 → execution 不存在

#### Scenario: POST /executions/:id/cancel 取消

- **GIVEN** execution 处于 running
- **WHEN** `POST /api/v1/comfyui/executions/ex-005/cancel` 调用
- **THEN** 立即调用 `POST {base_url}/interrupt`
- **AND** 200 `{status: 'cancelled'}`
- **AND** 409 `{error: 'invalid state'}` 当 execution 已 completed/failed
- **AND** 幂等性：cancelled 状态再调 cancel → 200（无副作用）

#### Scenario: GET /executions/:id/stream SSE 进度流

- **GIVEN** execution 处于 running
- **WHEN** `GET /api/v1/comfyui/executions/ex-005/stream` 打开 SSE 连接
- **THEN** 服务端推送事件：
  - `comfyui:status_changed` `{status: 'running' | 'completed' | 'failed' | 'cancelled'}`
  - `comfyui:progress` `{value: 0.0~1.0, current_node: 'KSampler', step: 12, total_steps: 20}`
  - `comfyui:output` `{type: 'image' | 'video' | 'audio' | 'text', filename, subfolder, preview_url}`
  - `comfyui:done` `{status: 'completed', execution_id}`
- **AND** 连接断开后 5s 自动重连（指数退避 1s/2s/4s/8s）
- **AND** 完成事件触发后服务端主动关闭 SSE

### Requirement: REQ-COMFY-MODEL-01 — LoRA / Model 选择协议复用 03-02（C5）

工作流模型选择完全委托 03-02-model-management，本模块不维护独立的模型索引。

#### Scenario: workflow.inputs.checkpoint 自动注入

- **GIVEN** workflow `name='sdxl-turbo'` 的 inputs_schema 含 `checkpoint: {type: 'model_ref'}`
- **WHEN** 用户在 ComfyUI Designer 选模型 `models.id=42`（SDXL checkpoint）
- **THEN** `POST /api/v1/comfyui/executions` body 自动组装 `inputs.checkpoint = '42'`
- **AND** 后端从 `models` 表查询 file_path，转换为 ComfyUI 期望的 `models/checkpoints/xxx.safetensors` 路径
- **AND** `inputs.checkpoint` 缺失 → 422 `{error: 'missing model selection for field checkpoint'}`

#### Scenario: LoRA 多选叠加

- **GIVEN** workflow inputs_schema 含 `loras: {type: 'model_ref[]', cardinality: '0..5'}`
- **WHEN** 用户选 3 个 LoRA（model_id 10/11/12）
- **THEN** `inputs.loras = ['10', '11', '12']`
- **AND** 后端按数组顺序转换为 ComfyUI MODEL_STACK 节点
- **AND** 任一 model_id 不存在 → 422 `{error: 'unknown model', model_id: '11'}`

#### Scenario: 模型被归档后 workflow 校验失败

- **GIVEN** workflow 引用 model_id=99（已 archived）
- **WHEN** 提交 workflow
- **THEN** 后端查 `models WHERE id=99 AND is_archived=0`，无结果
- **AND** 返回 422 `{error: 'model archived', model_id: '99', suggestion: 'restore or pick another'}`
- **AND** ComfyUI Designer 提示 "模型已归档，请恢复或选择其他"

### Requirement: REQ-COMFY-CONCURRENCY-01 — 单实例串行 + 多实例并行（C3+C4）

ComfyUI 后端单实例串行执行（queue_pending 上限），本模块通过 comfy_servers 表实现多实例 worker pool。

#### Scenario: 单实例 prompt 队列上限 1

- **GIVEN** 单 ComfyUI 实例 `ws://localhost:8188`，无并发配置
- **WHEN** 同时提交 3 个 workflow（task_id T1/T2/T3）
- **THEN** T1 进入 ComfyUI 队列，running 立即开始
- **AND** T2 进入 pending，T3 进入 pending（全部排队）
- **AND** T1 完成 → 自动晋升 T2 → 再晋升 T3
- **AND** ComfyUI Designer 显示队列深度 "1 running / 2 pending"

#### Scenario: 多实例 worker pool 哈希分配

- **GIVEN** comfy_servers 2 个实例（high_priority priority=10, low_priority priority=1）
- **WHEN** 提交 5 个 workflow（priority 分别为 [10, 1, 10, 1, 10]）
- **THEN** high_priority 接收 priority=10 的 3 个任务
- **AND** low_priority 接收 priority=1 的 2 个任务
- **AND** 同实例内按 FIFO 处理
- **AND** 跨实例可同时执行（high + low 并行）

#### Scenario: 实例健康降级自动迁移任务

- **GIVEN** high_priority 实例健康，连续 3 次心跳失败
- **WHEN** ComfyUIClient 检测到 unhealthy
- **THEN** 该实例上 pending 任务自动迁移到 low_priority
- **AND** running 任务标记 cancelled（无法跨实例接续）
- **AND** Toast "high_priority 离线，2 任务已迁移到 low_priority"

#### Scenario: WS 消息订阅串行处理（race-free）

- **GIVEN** execution 处于 running，ComfyUI 同时推送 progress 12 和 progress 13
- **WHEN** 两条消息几乎同时到达 WS stream
- **THEN** `ComfyUIClient` 使用单线程 executor 串行处理
- **AND** progress 数据库写入顺序与消息顺序一致
- **AND** UI 进度条不会出现回退（13 一定在 12 之后）
- **AND** 多 execution 通过 mpsc channel 解耦

### Requirement: REQ-COMFY-OUTPUT-01 — 4 类输出解析与入库（C4）

PNG/GIF/MP4/3 类文本输出按 ComfyUIOutputs 解析，自动调用 `POST /api/v1/assets` 入库。

#### Scenario: PNG 输出自动入库

- **GIVEN** workflow 含 SaveImage 节点，执行完成后 WS 推送 executed 事件
- **WHEN** 解析 `data.output.images = [{filename: 'ComfyUI_00001_.png', subfolder: '', type: 'output'}]`
- **THEN** `GET {base_url}/view?filename=ComfyUI_00001_.png&type=output` 下载到本地
- **AND** 保存到 `data_dir/comfyui/{execution_id}/ComfyUI_00001_.png`
- **AND** `POST /api/v1/assets` multipart 上传 + tag-system 自动打标：`format=PNG`, `model={workflow.models}`, `workflow={workflow.name}`
- **AND** `UPDATE comfyui_executions SET output_images=?` 写入解析结果

#### Scenario: MP4 视频输出（VHS_VideoCombine）

- **GIVEN** workflow 含 VHS_VideoCombine 节点
- **WHEN** executed 事件含 `data.output.gifs = [{filename: 'video.mp4', subfolder: 'video', type: 'output'}]`
- **THEN** 通过扩展名 `.mp4` 识别为 video 类型
- **AND** 下载到本地，metadata 提取用 ffmpeg ffprobe（duration/codec/resolution）
- **AND** 入库到 `aigc_outputs` 表（video 类型）+ `assets` 表
- **AND** ComfyUI Designer 显示视频预览（HTML5 video 标签）

#### Scenario: 音频输出（WAV）

- **GIVEN** workflow 含 SaveAudio 节点
- **WHEN** executed 事件含 `data.output.audios = [{filename: 'audio.wav', type: 'output'}]`
- **THEN** 下载到本地 + ffmpeg ffprobe 提取 metadata
- **AND** 入库到 aigc_outputs + assets
- **AND** ComfyUI Designer 显示音频播放控件

#### Scenario: 文本输出（captioning）

- **GIVEN** workflow 含 SaveText 节点
- **WHEN** executed 事件含 `data.output.texts = [{filename: 'caption.txt', type: 'output'}]`
- **THEN** 下载 .txt 到本地（UTF-8 编码）
- **AND** 入库到 assets（file_type='text'）
- **AND** ComfyUI Designer 显示文本预览（monospace 渲染）

#### Scenario: 多类型混合输出入库

- **GIVEN** workflow 同时含 SaveImage + VHS_VideoCombine + SaveAudio + SaveText
- **WHEN** executed 事件 4 类 outputs 全部到达
- **THEN** 4 个文件并行下载（tokio::spawn 4 个 task）
- **AND** 4 个文件分别入库 aigc_outputs（image/video/audio/text）+ assets
- **AND** 任意一个失败 → 不阻塞其他 3 个（尽力而为）
- **AND** comfyui_executions.output_* 写入完整列表（含失败文件名）

#### Scenario: 空 outputs（INV-COMFY-03 触发失败）

- **GIVEN** workflow 执行完成
- **WHEN** executed 事件 data.output 4 类数组全部为空
- **THEN** `UPDATE comfyui_executions SET status='failed', error='empty outputs' WHERE id=?`
- **AND** INV-COMFY-03 强制生效
- **AND** Toast "工作流执行失败：未生成任何输出"

### Requirement: REQ-COMFY-UI-01 — ComfyUI Designer 5 态 UI 状态机（C5）

ComfyUI Designer 前端组件维护 5 态：idle / connecting / editing / executing / completed，每态对应不同组件树与操作集。

#### Scenario: idle → editing 迁移（打开 Designer）

- **GIVEN** 用户未触发任何 ComfyUI 操作
- **WHEN** 点 ActivityBar ComfyUI 图标
- **THEN** ComfyUI Designer 组件树挂载，state='idle'
- **AND** 展示 3 个内置工作流卡片（sdxl-turbo / wan-video / img2img）+ 上传按钮
- **AND** 同时启动 health check（GET /comfyui/health）

#### Scenario: editing → executing 迁移（提交工作流）

- **GIVEN** state='editing'，用户已选 workflow + inputs + model
- **WHEN** 点「执行」按钮 → `POST /api/v1/comfyui/executions`
- **AND** 返回 202 + execution_id
- **THEN** state='executing'
- **AND** 实时进度面板显示：execution_id + status='pending' + progress=0
- **AND** SSE 连接打开 `GET /executions/{id}/stream`

#### Scenario: executing → completed 迁移（SSE done 事件）

- **GIVEN** state='executing'，SSE 持续推送 progress
- **WHEN** SSE 收到 `comfyui:done` 事件
- **THEN** state='completed'
- **AND** 进度面板切换到输出预览（4 列 grid）
- **AND** 输出文件点击 → Lightbox 详情（复用 01-03 Lightbox）
- **AND** 「再跑一次」按钮回到 editing 态（保留 inputs）

#### Scenario: executing → connecting 迁移（WS 重连）

- **GIVEN** state='executing'，execution 处于 running
- **WHEN** WS 断连检测触发重连
- **THEN** state='connecting'
- **AND** 进度面板显示琥珀色 "重连中…"
- **AND** 重连失败 → state='idle' + cancelled status

#### Scenario: connecting → idle 迁移（重连失败）

- **GIVEN** state='connecting'，已尝试 3 次重连
- **WHEN** 第 4 次重连仍失败
- **THEN** state='idle'
- **AND** 当前 execution 标记 cancelled
- **AND** Toast "ComfyUI 连接失败，请检查服务状态"
- **AND** health badge 变红

### Requirement: REQ-COMFY-LOG-01 — BottomPanel Problems 联动 + 执行历史（C4）

ComfyUI execution 错误接入 00-03-diagnostic 的 Problems 视图，执行历史可在 BottomPanel 查询。

#### Scenario: execution 失败 → Problems 视图

- **GIVEN** execution `id=ex-007` 因 CUDA OOM 失败
- **WHEN** `UPDATE comfyui_executions SET status='failed', error='CUDA OOM'` 写入
- **THEN** 自动 emit `DiagnosticService::report_problem({source: 'comfyui', execution_id, error})`
- **AND** Problems 视图新增一行 {source='comfyui', severity='error', message='CUDA OOM', execution_id}
- **AND** 点击行 → 跳转 ComfyUI Designer + 该 execution 详情

#### Scenario: 执行历史 BottomPanel 摘要

- **GIVEN** 今日有 5 次 ComfyUI execution（3 成功 / 1 失败 / 1 取消）
- **WHEN** 用户打开 BottomPanel 「Queue」Tab
- **THEN** ComfyUI execution 任务混入队列展示（capability=comfyui-workflow）
- **AND** 状态徽章颜色映射：running=绿 / completed=灰 / failed=红 / cancelled=琥珀
- **AND** 点击 execution → ComfyUI Designer 自动定位到该 execution

#### Scenario: 日志导出含 ComfyUI 执行轨迹

- **GIVEN** BottomPanel Logs 视图，过滤 source='comfyui'
- **WHEN** 点「导出」按钮
- **THEN** ZIP 文件含全部 ComfyUI execution 日志 + progress 事件 + WS 消息
- **AND** 文件命名格式 `comfyui-{YYYY-MM-DD}.log` 每 execution 一段
- **AND** 30s 超时降级为前 1000 行 + Toast 警告

### Requirement: REQ-COMFY-CFG-01 — 配置与默认值（C5）

ComfyUI 配置通过 `system_settings` 表持久化，runtime 改动通过 `GET/PUT /api/v1/config/comfyui` 端点。

#### Scenario: 默认配置初始化

- **GIVEN** 首次访问 ComfyUI 模块，`system_settings` 表无 comfyui.* 配置
- **WHEN** `ComfyUIClient::init` 调用
- **THEN** 写入默认值：
  - `comfyui.servers` = `[{url: 'ws://localhost:8188', enabled: true, priority: 10}]`
  - `comfyui.health_check_interval` = 5000（ms）
  - `comfyui.reconnect_backoff` = [1000, 2000, 4000]（ms）
  - `comfyui.execution_timeout` = 1800（s，30 min）
  - `comfyui.output_dir` = `dirs::data_dir()/AIGCMediaDesktop/comfyui`
  - `comfyui.workflows_dir` = `dirs::config_dir()/AIGCMediaDesktop/comfyui-workflows`

#### Scenario: 修改 ComfyUI 服务地址

- **GIVEN** 用户在 SettingsPage 「AI 服务」Tab 修改 ComfyUI URL 为 `ws://192.168.1.100:8188`
- **WHEN** `PUT /api/v1/config/comfyui` body `{servers: [{url: 'ws://192.168.1.100:8188', ...}]}` 调用
- **THEN** 后端更新 system_settings + 触发 WS 重连（异步）
- **AND** 重连成功后 health badge 变绿
- **AND** 重连失败 → 保留旧 URL + Toast "新地址连接失败，已保留旧地址"

#### Scenario: 配置导入导出

- **GIVEN** 用户导出配置（含 comfyui.servers 配置）
- **WHEN** `GET /api/v1/config/export?include=comfyui`
- **THEN** 返回 JSON `{comfyui: {servers: [...], health_check_interval: 5000, ...}}`
- **AND** `POST /api/v1/config/import` body `{comfyui: {...}}` 覆盖写入
- **AND** 导入触发 WS 重连验证新配置

### Requirement: REQ-COMFY-RUNNINGHUB-01 — RunningHub 云端替代（C4+C5）

RunningHub 是 ComfyUI 工作流的云执行平台，通过 `execution_target` 配置切换 local / runninghub。

#### Scenario: execution_target=local

- **GIVEN** settings.json `execution_target = 'local'`
- **WHEN** `ComfyUIClient::execute_workflow` 调用
- **THEN** 连接 `ws://localhost:8188` + `POST {base_url}/prompt`
- **AND** 走标准本地流程（§4 执行流程）

#### Scenario: execution_target=runninghub

- **GIVEN** settings.json `execution_target = 'runninghub'` + runninghub.api_key 配置
- **WHEN** `ComfyUIClient::execute_workflow` 调用
- **THEN** 调用 RunningHub REST API `POST https://www.runninghub.cn/api/queue/prompt`
- **AND** body 含 `{api_key, workflow_json, inputs}`
- **AND** 轮询 `GET /api/queue/status?task_id` 获取状态（5s 间隔）
- **AND** 完成后下载 outputs（RunningHub CDN URL）
- **AND** 走相同入库流程（assets + aigc_outputs）

#### Scenario: RunningHub 凭证缺失降级

- **GIVEN** execution_target=runninghub 但 api_key 未配置
- **WHEN** 提交工作流
- **THEN** 返回 400 `{error: 'runninghub api_key missing'}`
- **AND** ComfyUI Designer Toast "RunningHub 凭证缺失，请在 AI 服务配置"
- **AND** 不回退到 local（避免误执行本地后端）

---

## Enhanced Acceptance（V10 Spec-Enhancer 强化段）

> 验收门禁: 全部 ok 才可进入下一阶段；任一 fail = REJECT 整个 change。

### E2E Scenarios

- **E2E-1: 端到端 ComfyUI 工作流执行 + 资产入库**
  - 角色: 客户端 / Web UI / ComfyUI 后端 / 资产服务
  - 前置: ComfyUI 服务运行（`/system_stats` 200）、workflow 已上传、模型已选
  - 流程:
    1. UI 选 workflow + inputs + model → `POST /api/v1/comfyui/executions`
    2. API 创建 aigc_tasks（capability=comfyui-workflow）+ comfyui_executions（status=pending）
    3. ComfyUIClient WS 握手 → 提交 prompt → 收到 prompt_id
    4. status: pending → running，started_at 写入
    5. SSE 推送 `comfyui:progress` 20 次（SDXL 20 步）
    6. WS 收到 executed → 解析 outputs → 下载 PNG → `POST /api/v1/assets` 入库
    7. status: running → completed，completed_at 写入
    8. UI 切换 ComfyUI Designer state=completed，输出预览 4 列 grid
  - 通过条件: 端到端 < 30s（20 步 SDXL）；资产入库成功 + 自动打 character tag

- **E2E-2: WS 断连重连 + 自动迁移任务到备用实例**
  - 角色: ComfyUIClient / 多 ComfyUI 实例
  - 前置: 配置 2 个实例（high_priority + low_priority）、execution 处于 running
  - 流程:
    1. high_priority 实例被 kill -9
    2. 心跳连续 3 次失败（15s）
    3. WS 触发指数退避重连（1s/2s/4s/8s），4 次失败
    4. high_priority 标记 unhealthy
    5. 当前 execution 标记 cancelled
    6. pending 任务自动迁移到 low_priority
    7. UI Toast "high_priority 离线，N 任务已迁移"
    8. health badge 高优变红、低优变绿
  - 通过条件: 15s 内检测断连；4 次重连失败后降级；pending 任务无丢失

- **E2E-3: 工作流模板上传 + 校验失败 + 删除关联执行**
  - 角色: 客户端 / workflow 服务 / execution 历史
  - 前置: 无 workflow
  - 流程:
    1. 用户上传 SDXL Turbo workflow（合法）
    2. `POST /api/v1/comfy/workflows` → 201 + 自动生成 inputs_schema
    3. 用户上传缺 nodes 字段的非法 workflow
    4. → 400 `{error: 'Invalid workflow schema: missing field nodes'}`
    5. 用户跑合法 workflow → execution 创建 + 历史写入
    6. 用户删除 workflow
    7. `DELETE /api/v1/comfy/workflows/{id}` → 204
    8. comfyui_executions 中 workflow_json 保留原文（不级联删除）
  - 通过条件: 校验失败有明确错误信息；CASCADE 不影响历史

- **E2E-4: 用户取消 + 节点超时 + 空 outputs 三大错误路径**
  - 角色: 用户 / ComfyUIClient
  - 前置: execution 处于 running
  - 流程:
    1. 用户点取消 → status=cancelled + 部分 outputs 清理
    2. 同时模拟另一 execution 节点超时 30 min → status=failed + error='node timeout'
    3. 同时模拟空 outputs workflow → INV-COMFY-03 触发 status=failed
    4. 三个 execution 都正确反映在 Problems 视图
  - 通过条件: 三种失败路径互不干扰；状态机合法转换；错误信息明确

- **E2E-5: 多实例并行 + 哈希分配 + 单实例串行**
  - 角色: Worker pool / 多 ComfyUI 实例
  - 前置: 2 个实例 + 同时提交 5 任务（priority 10/1/10/1/10）
  - 流程:
    1. high_priority 接收 priority=10 的 3 个任务（串行）
    2. low_priority 接收 priority=1 的 2 个任务（串行）
    3. 跨实例并行执行
    4. 同实例 FIFO，跨实例并行
    5. StatusBar 显示 "Host-A: 3 queued / Host-B: 2 queued"
  - 通过条件: 哈希分配符合 priority；单实例 prompt_id 唯一；跨实例并行生效

### Invariants

### INV-COMFY-01（继承）: ComfyUI 实例 URL 必须是 ws:// 或 wss://
- 协议前缀校验：启动时验证 settings 配置
- 非法 URL → 配置校验失败 400

### INV-COMFY-02（继承）: 单次执行超时 30 min
- 默认 1800s，可通过 env COMFYUI_EXECUTION_TIMEOUT_SEC 覆盖
- 超时后自动 failed + interrupt 调用

### INV-COMFY-03（继承）: 输出必须含至少 1 个 image/video/audio/text
- 空 outputs 视为失败
- INV-COMFY-03 强制检查在 `running → completed` 迁移前

### INV-COMFY-04（V10 新增）: comfyui_executions.status 仅 5 态
- CHECK 约束：`status IN ('pending','running','completed','failed','cancelled')`
- 非法状态写入 → SQLite CHECK 拒绝

### INV-COMFY-05（V10 新增）: 单 ComfyUI 实例 prompt_id 同时只 1 个
- queue_pending 上限 1 强制
- 多实例并行但单实例串行

### INV-COMFY-06（V10 新增）: workflow_json 必须含 nodes[] + links[]
- 顶层 schema 校验
- 缺字段 → 400 Invalid workflow schema

### INV-COMFY-07（V10 新增）: 输出文件保留在 data_dir/comfyui/{execution_id}/
- 即使 aigc_tasks 删除（CASCADE 触发 comfyui_executions 删除），物理文件归档
- 通过 scan-asset 重新注册（asset_hash 命中去重）

### INV-COMFY-08（V10 新增）: comfy_workflows 删除不级联 comfyui_executions.workflow_json
- execution 历史独立保留
- JSON 原样归档（不引用外键约束）

### INV-COMFY-09（V10 新增）: WS 消息订阅串行处理（race-free）
- 单线程 executor 处理进度更新
- progress 数据库写入顺序与消息顺序一致

### INV-COMFY-10（V10 新增）: execution_id 全局唯一（UUIDv7）
- 由 API 层生成；不依赖数据库自增

### Acceptance Criteria

- [ ] AC-1: `POST /api/v1/comfyui/executions` 接受 `{workflow_id, inputs, model_id?, priority?}` 参数集
- [ ] AC-2: `GET /api/v1/comfyui/executions/{id}` 返回 `{id, status, progress, started_at?, completed_at?, output_preview_url?, error?}` 字段集
- [ ] AC-3: `GET /api/v1/comfyui/health` 5s 间隔心跳，返回 200/503 + version + ram 信息
- [ ] AC-4: `GET/POST/PUT/DELETE /api/v1/comfy/workflows` 完整 CRUD，workflow_json schema 校验
- [ ] AC-5: SSE `GET /executions/{id}/stream` 推送 4 类事件（status_changed/progress/output/done）
- [ ] AC-6: 5 状态机合法转换（pending→running→completed/failed/cancelled），非法转换被 CHECK 拒绝
- [ ] AC-7: 7 类错误降级（WS 失败/队列满/输出解析失败/节点超时/用户取消/资产入库失败/空 outputs）
- [ ] AC-8: 单实例串行（prompt_id 同时 1 个）+ 多实例并行
- [ ] AC-9: LoRA / 模型选择完全委托 03-02-model-management，本模块不维护独立索引
- [ ] AC-10: 4 类输出（image/video/audio/text）按扩展名自动入库到 aigc_outputs + assets
- [ ] AC-11: ComfyUI Designer 5 态 UI 状态机（idle/connecting/editing/executing/completed）
- [ ] AC-12: 单元测试覆盖率 ≥ 80%（comfyui_client + parser + output 模块）
- [ ] AC-13: 集成测试覆盖 5 个 E2E 场景
- [ ] AC-14: 性能基线：SDXL 20 步 < 30s 端到端延迟
- [ ] AC-15: BottomPanel Problems 联动 ComfyUI 错误日志

> 状态: ok 草案 → 等候 spec-writer agent 审签后转 ok 草稿态

---

## ComfyUI Designer UI 状态机（V10 反推 — 本模块无专属 HTML）

> 来源: `docs/modules/03-03-comfyui.md §3 API + §4 执行流程 + §5 Rust 实现骨架` 反推
> **原状态**: 本模块无专属 `aigc-desktop-ui.design/pages/comfyui-designer.html`，UI 状态机以本节文字描述为准。

### UI 5 态组件树

| 状态 | 组件树 | 操作集 |
|------|-------|-------|
| `idle` | `<ConnectionStatusBadge>` + `<WorkflowCardGrid>` (3 内置 + 用户上传) + `<UploadButton>` | 浏览工作流 / 上传 / 删除 |
| `connecting` | `<ConnectionStatusBadge>` (琥珀色) + `<ProgressRing>` + `<CancelButton>` | 取消重连 |
| `editing` | `<WorkflowEditor>` + `<InputsForm>` + `<ModelSelector>` (复用 03-02) + `<ExecuteButton>` | 编辑参数 / 选模型 / 执行 |
| `executing` | `<ProgressBar>` (0~100%) + `<CurrentNodeLabel>` + `<StepCounter>` + `<CancelButton>` + `<SSEStreamIndicator>` | 取消 / 查看实时日志 |
| `completed` | `<OutputGrid>` (4 列) + `<MetadataSidebar>` + `<RetryButton>` + `<ImportToAssetsButton>` | 再跑一次 / 入库 / 详情 |

### 状态转换矩阵

```
idle ──[open designer]──> editing
editing ──[execute]──> executing
executing ──[WS done]──> completed
executing ──[WS reconnect]──> connecting
executing ──[cancel]──> idle
connecting ──[reconnect success]──> executing
connecting ──[reconnect fail]──> idle (with toast)
completed ──[retry]──> editing (preserve inputs)
```

---

## 版本记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-07-22 | v1.0.0 | 初始版本 — 从 09-comfyui 迁移至 03-03-comfyui |
| 2026-07-29 | v1.1.0 | V10 Spec-Enhancer 强化: 12 REQ / 50 Scen / 5 E2E / 10 Invariants / 15 Acceptance / ComfyUI Designer UI 状态机（来自 `prototype-spec-enhancer` 第二轮） |