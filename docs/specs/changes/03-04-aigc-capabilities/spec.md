---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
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

- [x] Playwright: 6 个能力逐一调用验证 DTO 统一
- [x] 性能：组合能力 vision_caption p95 <3s

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。

---

## E2E 场景（V10 强化版）

> 来源: fullstack4TraeV10 流水线 · Spec-Enhancer 阶段产出
> 反推来源: `aigc-desktop-ui.design/pages/recommend-panel.html`（能力卡片 + 状态徽章 + 调用历史 + 链式组合）+ `docs/modules/03-04-aigc-capabilities.md`（6 类 OpenAI 兼容能力）+ `docs/specs/changes/03-03-comfyui/spec.md`（任务队列反推范式）

### E2E-1: 6 类能力统一入口调用 → 输出归一化 DTO
- 角色: 客户端 / 插件 / Web UI
- 前置: `aigc_capabilities` 表 seed 6 个能力、至少 1 个 ai_service_configs Provider 处于 enabled、OpenAICompatibleClient 已初始化
- 流程:
  1. UI 在 RecommendPanel 选中能力卡片「AI 生图」
  2. 客户端 POST `/api/v1/aigc/image_gen/invoke` body `{prompt: "1girl", n: 1, size: "1024x1024"}`
  3. 路由层按 `aigc_capabilities.target_ref = 'ai-services/{id}/image'` 路由
  4. OpenAICompatibleClient 执行 POST `/images/generations`，下载 PNG，写入 `aigc_outputs` 表（media_type=image）
  5. 归一化层把 result 转为统一 DTO：`{task_id, content, artifacts:[{asset_id, kind:"image", mime:"image/png"}], usage:{tokens_in:0, tokens_out:0, cost_usd:0.04}, events_url}`
  6. 自动创建 assets 记录（来自 `aigc_outputs.file_path`）
- 通过条件: 6 个能力（chat/image_gen/tts/asr/vision/embed）逐一调用均返回同一 DTO schema；artifacts 数组对纯 JSON 能力（chat/asr/embed）长度为 0

### E2E-2: 组合能力 vision_caption 链式调用 → vision → chat → 文本输出
- 角色: 插件 / 任务队列 Worker
- 前置: `aigc_capability_chains` 表 seed `vision_caption` 链（step1=vision, step2=chat, final=chat），vision 与 chat Provider 均 enabled
- 流程:
  1. 客户端 POST `/api/v1/aigc/vision_caption/invoke` body `{image_url: "asset://abc", question: "请描述这张图"}`
  2. Router 检测 `target_kind='composite'`，加载 chain definition
  3. Step 1: 调 vision → 提取图像描述 JSON `{caption: "a cat on a table"}`
  4. Step 2: 把 step1.output 作为 context 注入 chat → 调 chat → 返回文本总结
  5. 链路任一步失败 → 整个 chain 标记 failed，DB 写入 `aigc_composite_runs`（含 step_results JSON 数组）
  6. 响应统一 DTO，content 字段为最终 chat 输出文本
- 通过条件: 链式调用 p95 <3s；step_results 数组按顺序记录每步的 task_id、status、duration_ms；任何一步失败立即终止后续步骤

### E2E-3: Chat 流式 SSE 实时推送 → EventSource 接收
- 角色: Web UI / EventSource 客户端
- 前置: chat Provider enabled，OpenAICompatibleClient SSE 模块初始化
- 流程:
  1. UI POST `/api/v1/aigc/chat/invoke?async=true` body `{messages:[{role:"user",content:"hello"}], stream:true}`
  2. API 立即返回 202 + `{task_id, status:"queued", events_url:"/api/v1/aigc/events/{task_id}"}`
  3. Worker 拾取 → 状态机 queued → running → streaming
  4. OpenAICompatibleClient 逐 token 写入 mpsc channel，Scheduler 转发到 broadcast channel
  5. 前端 EventSource 订阅 `events_url`，依次收到 `aigc.progress`（token 片段）→ ... → `aigc.done`
  6. UI 实时渲染文本流，最终 done 事件包含完整 content + usage
- 通过条件: SSE 事件顺序与状态机一致；首字节延迟 <500ms；流式期间客户端断开重连可恢复历史（从 task.progress 表补齐）

---

## Invariants（V10 强化版）

> 继承自 Stub 阶段 3 条 + V10 追加 6 条

### INV-AIGC-01（继承）: 任何能力调用必须经 capability_key 路由
- 禁止直调 OpenAICompatibleClient 或 ai-services 网关
- 由 Router 层强制：所有 `/api/v1/aigc/*` 端点强制走 capability 解析

### INV-AIGC-02（继承）: 6 个内置能力不可删除（只能 disable）
- `enabled=0` 表示禁用，保留 target_ref / input_schema 完整定义
- DELETE 端点对内置能力返回 403 + `AppError::User { code: 300001, message: "Built-in capability cannot be deleted, use disable instead" }`

### INV-AIGC-03（继承）: 异步任务必须能取消
- 继承 00-05-task-queue 的 cancel 接口：`POST /api/v1/aigc/executions/{id}/cancel`
- 仅允许在 queued/running/streaming 状态调用

### INV-AIGC-04（V10 新增）: 能力状态机非法转换必须拒绝
- capability 注册表 5 态（draft/active/deprecated/disabled/error）转换由 StateValidator 强制
- 拒绝示例：active → draft（已发布不可回退）、deprecated → active（需走 re-enable 流程）

### INV-AIGC-05（V10 新增）: invoke 任务 7 状态机合法转换
- queued → running → streaming → done（终态）
- 任意状态 → failed / cancelled / timeout（终态）
- 由 00-05-task-queue 状态机共享校验器强制（INV-TQ-01）

### INV-AIGC-06（V10 新增）: 能力 Key 调用记录必须在 ai_service_usage_log
- 每次 invoke 完成（done 或 failed）→ INSERT INTO ai_service_usage_log(provider_id, capability, tokens_in, tokens_out, cost_usd, duration_ms, created_at)
- 每日聚合由后端 cron 触发

### INV-AIGC-07（V10 新增）: 输入 schema 校验失败必须返回 422 + 字段错误
- jsonschema crate 校验，违规返回 `{error:"input_schema_violation", path, expected, received}`
- 不重试（用户错误而非 provider 问题）

### INV-AIGC-08（V10 新增）: 流式 SSE 单连接，禁止并发
- 同 task_id 仅允许 1 个 EventSource 订阅
- 第 2 个连接返回 409 + `{error:"sse_already_subscribed", existing_session:"..."}`

### INV-AIGC-09（V10 新增）: 输出归一化失败标 warning 而不拒
- 自动按 output_schema 校验，校验失败 → 响应 warning 字段 + 原始 content 双通道返回
- 不阻断 invoke 成功（避免归一化 bug 阻塞业务）

---

## Acceptance Criteria（V10 新增）

> 验收门禁: 全部 ok 才可进入下一阶段；任一 fail = REJECT 整个 change

- [ ] AC-1: `GET /api/v1/aigc/capabilities` 返回 6 个内置能力 + 启停状态
- [ ] AC-2: `POST /api/v1/aigc/{key}/invoke` 6 个能力逐一返回统一 DTO schema
- [ ] AC-3: 输入参数违反 input_schema 返回 422 + 字段错误路径
- [ ] AC-4: 异步模式返回 task_id + events_url，SSE 推送 progress → done
- [ ] AC-5: 组合能力 vision_caption 链式执行按顺序，step_results 完整记录
- [ ] AC-6: 同 session 同能力并发请求 FIFO 排队（INV-AIGC-CONCURRENCY）
- [ ] AC-7: 流式 SSE 单连接限制生效，第 2 个连接 409
- [ ] AC-8: 6 类错误（404/422/401/429/502/504）覆盖并降级合理
- [ ] AC-9: 6 个内置能力不可 DELETE，disable 操作通过 PATCH enabled=0
- [ ] AC-10: 每次 invoke 完成 INSERT ai_service_usage_log（含 cost_usd）
- [ ] AC-11: 输出文件（image/audio）自动入库 assets 表，aigc_outputs.media_type 校验
- [ ] AC-12: 性能基线: chat 同步 p95 <800ms；vision_caption p95 <3s

> 状态: ok 草案 → 等候 spec-writer agent 审签后转 ok 草稿态

---

## Requirements（V10 标准格式 — 满足 phase-gate.py 校验）

> 本段为 V10 phase-gate.py ### Requirement: 格式补全；与上方 REQ-1~5 一一对应。
> 反推 6 类契约: STATE / ERR / PERSIST / CONCURRENCY / API / UI

### Requirement: 能力注册表 5 态状态机（对齐 REQ-1）
- 5 态联合类型：`draft | active | deprecated | disabled | error`
- 合法转换表由 StateValidator 强制
- 非法转换必须拒绝并返回 409

### Requirement: 通用入口 + 异步支持（对齐 REQ-2 + REQ-3）
- POST /api/v1/aigc/{capability_key}/invoke，body 按 input_schema 校验
- ?async=true 立即返回 task_id + events_url
- SSE 推送 aigc.progress / aigc.done 事件

### Requirement: 组合能力 + Schema 校验（对齐 REQ-4 + REQ-5）
- aigc_capability_chains 表定义 step_1_cap / step_2_cap / join_logic / final_cap
- 输入按 jsonschema 校验，违反返回 422
- 输出按 output_schema 自动校验，失败仅 warning

---

## 4. ADDED Requirements（contract 反推）

> **变更范围**: 6 类契约 — STATE 状态机 + ERR 错误边界 + PERSIST 持久化 + CONCURRENCY 并发 + API 行为 + UI 触发
> **反推来源**: `recommend-panel.html`（能力卡片网格 + 状态徽章 + 调用历史 + 链式组合）+ `modules/03-04-aigc-capabilities.md`（6 类 OpenAI 兼容能力 + aigc_outputs + aigc_tasks 队列）+ `01-01-ai-services/spec.md`（ai-service 网关 + Key failover）+ `03-03-comfyui/spec.md`（任务队列 + 输出解析反推范式）

### Requirement: REQ-AIGC-STATE-01 — 能力注册表 5 态状态机 + invoke 7 态机

能力注册表 5 态（draft/active/deprecated/disabled/error）+ invoke 任务 7 态（queued/running/streaming/done/failed/cancelled/timeout）。注册表状态机控制能力可调用性；invoke 状态机继承 00-05-task-queue INV-TQ-01 校验器。

合法转换表（注册表 StateValidator 强制）：

| from | to | 触发条件 |
|------|----|---------|
| `draft` | `active` | seed 完成 + Schema 校验通过 |
| `draft` | `error` | seed 校验失败 / target_ref 缺失 |
| `active` | `disabled` | 用户手动 disable（PATCH enabled=0） |
| `active` | `error` | 连续 5 次 invoke 失败 / Provider 全 offline |
| `active` | `deprecated` | 维护者标记废弃（不可逆，需新版本替代） |
| `disabled` | `active` | 用户重新 enable（PATCH enabled=1） |
| `disabled` | `error` | 后端校验 Schema 失效 |
| `error` | `active` | 错误修复（重建 target_ref / 恢复 Provider） |
| `deprecated` | `active` | 撤销废弃标记（仅维护者可） |

非法转换示例（拒绝 409）：`active → draft`（已发布不可回退）、`deprecated → draft`（需新建能力）、`error → draft`（错误状态不可逆）。

invoke 任务 7 态合法转换（继承 INV-TQ-01）：
`pending → queued → running → streaming → done`，任意态 → `failed` / `cancelled` / `timeout`（终态）。

#### Scenario: 注册表 active → disabled 合法转换

- **GIVEN** `aigc_capabilities` 表存在 chat 能力，status=`active`
- **WHEN** 用户调用 `PATCH /api/v1/aigc/capabilities/chat` body `{status: "disabled"}`
- **THEN** StateValidator 校验 `active → disabled` 在合法表
- **AND** DB UPDATE status=disabled + 响应 200 + `{success:true, data:{key:"chat", status:"disabled"}}`
- **AND** 后续 chat 调用返回 503 + `{error:"capability_disabled"}`

#### Scenario: 注册表 active → draft 非法转换拒绝 409

- **GIVEN** chat 能力 status=`active`
- **WHEN** 用户误发 `PATCH /api/v1/aigc/capabilities/chat` body `{status: "draft"}`
- **THEN** StateValidator 拒绝（active → draft 不在合法表）
- **AND** 响应 409 + `{error:"invalid_state_transition", from:"active", to:"draft", allowed:["active → disabled", "active → error", "active → deprecated"]}`

#### Scenario: invoke queued → running 状态推进

- **GIVEN** POST `/api/v1/aigc/chat/invoke?async=true` 提交后 task_id=`t-1`, status=`queued`
- **WHEN** Worker 拾取任务并开始执行
- **THEN** 状态机校验 `queued → running` 合法
- **AND** DB UPDATE + SSE 推送 `aigc.status_changed(running)`
- **AND** 5s 内进入 running（INV-TQ-03 触发阈值）

#### Scenario: 错误状态自动恢复 active

- **GIVEN** image_gen 能力 status=`error`（Provider 全 offline）
- **WHEN** 后端 cron 检测 Provider 至少 1 个恢复 online
- **THEN** 自动执行 `error → active` 转换
- **AND** 记录 `aigc_capability_status_log` (capability_key, from_status, to_status, reason, changed_at)
- **AND** 响应触发 webhook（若有订阅）

### Requirement: REQ-AIGC-ERR-01 — 6 类错误边界 + 降级策略

6 类错误（404 capability 不存在 / 422 schema 校验失败 / 401 auth 失效 / 429 限流 / 502 后端不可达 / 504 超时）独立处理，统一错误响应 schema。

| 错误类型 | HTTP | 响应体 schema | 降级策略 |
|---------|------|--------------|---------|
| 404 capability 不存在 | 404 | `{error:"capability_not_found", key, available_keys:[...]}` | UI 提示并刷新能力列表 |
| 422 schema 校验失败 | 422 | `{error:"input_schema_violation", path, expected, received, schema_ref}` | 不重试，引导用户修正 |
| 401 auth 失效 | 401 | `{error:"auth_failed", provider, hint:"请检查 API Key 是否过期"}` | 跳转到 Provider 配置面板 |
| 429 限流 | 429 | `{error:"rate_limited", provider, retry_after:30}` | 客户端按 retry_after 退避 |
| 502 后端不可达 | 502 | `{error:"provider_unreachable", provider, hint:"Provider 离线"}` | 触发 01-01-ai-services 故障转移 |
| 504 超时 | 504 | `{error:"timeout", duration_ms, hint:"调用超过 60s"}` | 标记 task timeout，重试由用户决定 |

#### Scenario: 404 capability 不存在

- **GIVEN** `aigc_capabilities` 表无 key=`foo` 的记录
- **WHEN** 客户端 POST `/api/v1/aigc/foo/invoke` body `{any:"value"}`
- **THEN** Router 校验失败，响应 404 + `{error:"capability_not_found", key:"foo", available_keys:["chat","image_gen","tts","asr","vision","embed"]}`
- **AND** UI 弹 warning toast「能力 foo 不存在」+ 列表项灰显

#### Scenario: 422 schema 校验失败（path 提示）

- **GIVEN** chat 能力 input_schema 要求 `messages` 为非空数组
- **WHEN** 客户端 POST `/api/v1/aigc/chat/invoke` body `{messages:"not_an_array"}`
- **THEN** jsonschema 校验失败，响应 422 + `{error:"input_schema_violation", path:"$.messages", expected:"array", received:"string", schema_ref:"aigc_capabilities.chat.input_schema"}`
- **AND** UI 高亮 `messages` 字段显示错误提示

#### Scenario: 401 auth 失效跳配置

- **GIVEN** OpenAI Provider Key 已过期
- **WHEN** 客户端 POST `/api/v1/aigc/chat/invoke` body `{messages:[...]}`
- **THEN** OpenAICompatibleClient 收到 401，响应 401 + `{error:"auth_failed", provider:"openai-uuid", hint:"请检查 API Key 是否过期"}`
- **AND** UI 跳转至 ai-services 配置面板（路由 `/settings/ai-services/openai-uuid`）

#### Scenario: 429 限流退避 30s

- **GIVEN** OpenAI Provider 返回 429 + Retry-After: 30
- **WHEN** OpenAICompatibleClient 收到 429
- **THEN** 响应 429 + `{error:"rate_limited", provider:"openai-uuid", retry_after:30}`
- **AND** 客户端（前端）按 retry_after=30 自动 setTimeout 30s 后重试
- **AND** 不触发 failover（INV-AISVC-04 — 429 不切 Key）

#### Scenario: 502 后端不可达触发 failover

- **GIVEN** chat 能力用 OpenAI Provider（key_strategy=failover），主 Key k1 连接超时
- **WHEN** OpenAICompatibleClient 调用失败
- **THEN** 触发 failover：选 k2 调用（最多 3 Key）
- **AND** 若全部 Key 失败 → 响应 502 + `{error:"provider_unreachable", provider:"openai-uuid", hint:"Provider 离线"}`

#### Scenario: 504 超时标记 task timeout

- **GIVEN** image_gen 异步调用，task_id=`t-1` 已运行 60s
- **WHEN** 后端 watchdog 检测 elapsed > 60000ms 且无 progress
- **THEN** 状态机 `running → timeout`（终态）
- **AND** DB UPDATE + SSE 推送 `aigc.status_changed(timeout)`
- **AND** 响应保留 task_id 以便用户决定重试

### Requirement: REQ-AIGC-PERSIST-01 — 能力注册表 + 产出归档 schema

`aigc_capabilities` 表 + `aigc_outputs` 归档表 + 30 天保留策略 + 输入输出永久归档。

```sql
-- 能力注册表（已存在）
CREATE TABLE aigc_capabilities (
    key             TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    description     TEXT NOT NULL,
    target_kind     TEXT NOT NULL CHECK (target_kind IN ('ai_service','task_queue','composite')),
    target_ref      TEXT NOT NULL,
    input_schema    TEXT NOT NULL,           -- JSON Schema
    output_schema   TEXT NOT NULL,
    enabled         INTEGER NOT NULL DEFAULT 1,
    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft','active','deprecated','disabled','error')),
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 产出归档表（已存在）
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

-- 新增: 组合能力执行轨迹
CREATE TABLE aigc_composite_runs (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_task_id  TEXT NOT NULL REFERENCES aigc_tasks(id) ON DELETE CASCADE,
    chain_key       TEXT NOT NULL,
    step_results    TEXT NOT NULL,           -- JSON: [{step_index, capability, task_id, status, duration_ms, output_ref}]
    final_status    TEXT NOT NULL,
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 新增: 能力状态机审计
CREATE TABLE aigc_capability_status_log (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    capability_key  TEXT NOT NULL,
    from_status     TEXT NOT NULL,
    to_status       TEXT NOT NULL,
    reason          TEXT,
    changed_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
```

30 天保留策略由 `aigc_reaper` 后台任务每日 03:00 扫描：删除 `aigc_tasks.created_at < now - 30 days AND status IN ('done','failed','cancelled','timeout')` 的记录，级联删除 `aigc_outputs` / `aigc_composite_runs`。

#### Scenario: image_gen 产出自动入库

- **GIVEN** 客户端 POST `/api/v1/aigc/image_gen/invoke` body `{prompt:"1girl", n:1}`
- **WHEN** OpenAICompatibleClient 调 `/images/generations`，下载 PNG 到 `~/.aigc/outputs/{task_id}/image_0.png`
- **THEN** INSERT INTO `aigc_outputs` (task_id, file_path, media_type='image', mime_type='image/png', file_size, width=1024, height=1024, sort_order=0)
- **AND** 自动 INSERT INTO `assets` (file_path, kind='image', tags=auto)（来自 01-02-tag-system）
- **AND** 响应 DTO `artifacts` 字段含 `{asset_id, kind:"image", mime:"image/png"}`

#### Scenario: 30 天 reaper 自动清理

- **GIVEN** `aigc_tasks` 表存在 1 条 task created_at=2026-06-29, status=`done`
- **WHEN** `aigc_reaper` 在 2026-07-30 03:00 扫描
- **THEN** 检测 `now - created_at > 30 days` → DELETE FROM aigc_tasks WHERE id=...
- **AND** 级联 DELETE FROM aigc_outputs WHERE task_id=...
- **AND** 删除磁盘文件 `~/.aigc/outputs/{task_id}/*` + 对应 assets 记录

#### Scenario: 组合能力轨迹记录

- **GIVEN** vision_caption 链执行完成（vision step 成功 + chat step 成功）
- **WHEN** INSERT INTO `aigc_composite_runs`
- **THEN** step_results JSON 数组 `[{step_index:0, capability:"vision", task_id:"t-1", status:"done", duration_ms:1200, output_ref:"asset://vision-out-id"}, {step_index:1, capability:"chat", task_id:"t-2", status:"done", duration_ms:800, output_ref:"text://final"}]`
- **AND** final_status = "done"

### Requirement: REQ-AIGC-CONCURRENCY-01 — 同能力 FIFO 排队 + 同 session 串行 + 流式单连接

并发约束 3 类：同能力 FIFO 排队（INV-AIGC-CONCURRENCY-01）、同 session 串行（INV-AIGC-CONCURRENCY-02）、流式 SSE 单连接（INV-AIGC-08）。

| 场景 | 约束 | 实现 |
|------|------|------|
| 同能力并发请求 | FIFO 排队 | `aigc_tasks_queue` 按 capability_key 分桶，桶内 FIFO |
| 同 session 同能力并发 | 串行执行 | session_id + capability_key 复合锁，第 2 个请求等待 |
| 流式 SSE | 单连接 | `aigc_sse_subscriptions` 表记 task_id → session_id，第 2 个连接 409 |

#### Scenario: 同能力 FIFO 排队

- **GIVEN** chat 能力当前处理中 task A（status=running）
- **WHEN** 客户端同时提交 task B + task C（POST `/api/v1/aigc/chat/invoke`）
- **THEN** B + C 入 chat 桶 FIFO 队列
- **AND** A 完成 → 拾取 B → B 完成 → 拾取 C
- **AND** 响应 `{task_id: "B-id", status:"queued", position: 1}`

#### Scenario: 同 session 串行锁

- **GIVEN** session_id=`s-1` 已提交 chat 任务，task status=`running`
- **WHEN** 同 session 提交新 chat 任务
- **THEN** 复合锁 `(session_id, capability_key)` 检查发现运行中
- **AND** 新任务入 session 队列等待前一个完成
- **AND** 响应 `{task_id:"new-id", status:"queued", reason:"session_serial_lock"}`

#### Scenario: 流式 SSE 单连接限制

- **GIVEN** task_id=`t-1` 已建立 SSE 连接 session=`sess-A`
- **WHEN** 同 task_id 第 2 个 EventSource 连接 session=`sess-B`
- **THEN** 后端查询 `aigc_sse_subscriptions` 发现已存在记录
- **AND** 响应 409 + `{error:"sse_already_subscribed", existing_session:"sess-A"}`
- **AND** 第 2 个 EventSource 自动关闭

### Requirement: REQ-AIGC-API-01 — 6 端点行为契约

能力模块 6 端点：GET /aigc/capabilities 列表、GET /:key schema、POST /:key/invoke、GET /executions、GET /executions/:id、POST /executions/:id/cancel。

| 端点 | 方法 | 用途 | 响应 schema |
|------|------|------|------------|
| `/api/v1/aigc/capabilities` | GET | 列出所有能力 | `{success:true, data:{capabilities:[{key, name, description, status, target_kind, enabled, input_schema_ref}]}}` |
| `/api/v1/aigc/capabilities/:key` | GET | 获取单个能力 schema | `{success:true, data:{key, name, input_schema, output_schema, target_ref, status}}` |
| `/api/v1/aigc/:key/invoke` | POST | 同步/异步调用 | `{success:true, data:{task_id, content?, artifacts?, usage?, events_url?}}` |
| `/api/v1/aigc/executions` | GET | 列出执行记录 | `{success:true, data:{executions:[{task_id, capability_key, status, created_at, duration_ms}], total, next_cursor?}}` |
| `/api/v1/aigc/executions/:id` | GET | 单条执行详情 | `{success:true, data:{task_id, capability_key, status, input, output, artifacts, usage, created_at, finished_at, error?}}` |
| `/api/v1/aigc/executions/:id/cancel` | POST | 取消执行（仅 queued/running/streaming） | `{success:true, data:{task_id, status:"cancelling"}}` |

#### Scenario: GET /aigc/capabilities 列出 6 个内置能力

- **GIVEN** `aigc_capabilities` 表 seed 6 个能力（chat/image_gen/tts/asr/vision/embed），全部 status=active
- **WHEN** 客户端 GET `/api/v1/aigc/capabilities`
- **THEN** 响应 200 + `{success:true, data:{capabilities:[{key:"chat", name:"AI 对话", status:"active", enabled:true, input_schema_ref:"..."}, ...6 项...]}}`

#### Scenario: GET /aigc/capabilities/:key 返回 input_schema

- **GIVEN** chat 能力存在
- **WHEN** GET `/api/v1/aigc/capabilities/chat`
- **THEN** 响应 200 + `{success:true, data:{key:"chat", name:"AI 对话", input_schema:{type:"object", required:["messages"], properties:{messages:{type:"array", items:{type:"object"}}}}}}`

#### Scenario: POST /aigc/chat/invoke 同步返回

- **GIVEN** chat Provider enabled
- **WHEN** POST `/api/v1/aigc/chat/invoke` body `{messages:[{role:"user", content:"hello"}], stream:false}`
- **THEN** 同步调用 OpenAI 兼容 chat 接口
- **AND** 响应 200 + `{success:true, data:{task_id:"t-1", content:"你好！", artifacts:[], usage:{tokens_in:5, tokens_out:8, cost_usd:0.0001}}}`

#### Scenario: POST /aigc/chat/invoke?async=true 异步返回

- **GIVEN** 客户端传 `?async=true`
- **WHEN** POST `/api/v1/aigc/chat/invoke?async=true` body `{messages:[...], stream:true}`
- **THEN** 立即返回 202 + `{success:true, data:{task_id:"t-2", status:"queued", events_url:"/api/v1/aigc/events/t-2"}}`
- **AND** 后续 SSE 推送 `aigc.progress` / `aigc.done`

#### Scenario: GET /aigc/executions 分页列表

- **GIVEN** `aigc_tasks` 表存在 150 条执行记录
- **WHEN** GET `/api/v1/aigc/executions?limit=50&cursor=eyJ0IjoxNzI5OTk5OTk5fQ==`
- **THEN** 响应 200 + `{success:true, data:{executions:[...50 条...], total:150, next_cursor:"..."}}`

#### Scenario: POST /aigc/executions/:id/cancel 取消 running 任务

- **GIVEN** task_id=`t-1` status=running
- **WHEN** POST `/api/v1/aigc/executions/t-1/cancel`
- **THEN** 状态机 `running → cancelling`（cancelling 中间态）
- **AND** 响应 200 + `{success:true, data:{task_id:"t-1", status:"cancelling"}}`
- **AND** Worker 在 2s 内确认中断 → `cancelling → cancelled`

### Requirement: REQ-AIGC-UI-01 — RecommendPanel 能力网格 + 调用历史 + 输出预览 + 链式组合

RecommendPanel（参考 `recommend-panel.html`）渲染 6 个能力卡片网格 + 调用历史侧栏 + 输出预览 + 链式组合入口。能力卡片显示名称 + 描述 + 状态徽章 + 操作按钮。

| 区域 | 内容 | 触发 |
|------|------|------|
| 能力网格（主区） | 6 张能力卡片（chat/image_gen/tts/asr/vision/embed），每卡含图标 + 名称 + 状态徽章 + 操作按钮 | 页面挂载 |
| 调用历史（侧栏） | 最近 N 条执行记录（task_id + capability + status + duration），点查看输出预览 | 用户点击历史项 |
| 输出预览（Modal） | 显示 text 直接渲染、image 显示缩略图、audio 播放控件 | 用户点击输出项 |
| 链式组合（按钮） | 「添加为下一步」按钮，把当前任务输出作为下一能力输入 | 用户点 |

#### Scenario: 6 张能力卡片渲染 + 状态徽章

- **GIVEN** `aigc_capabilities` 表 seed 6 个能力，chat=active, image_gen=active, tts=active, asr=disabled, vision=active, embed=active
- **WHEN** RecommendPanel 挂载调用 `aigcStore.fetchCapabilities()`
- **THEN** 6 张卡片按 grid grid-cols-3 gap-3 渲染（来自 recommend-panel.html Capability Chips 模式）
- **AND** 5 张 active 卡片右上角显示「在线」徽章（`background:var(--aigc-primary-muted);color:var(--aigc-state-success)`）
- **AND** asr 卡片显示「未配置」徽章（`background:var(--aigc-muted-foreground);color:var(--aigc-muted-foreground)`）且操作按钮替换为「启用」

#### Scenario: 点击能力卡片打开输入表单

- **GIVEN** 6 张能力卡片渲染
- **WHEN** 用户点击 image_gen 卡片
- **THEN** 触发 `aigcStore.openInvokeDialog("image_gen")`
- **AND** Dialog 渲染 image_gen.input_schema 字段（prompt / n / size 三个输入）
- **AND** 输入字段按 JSON Schema required 标记必填星号

#### Scenario: 调用历史侧栏显示最近 10 条

- **GIVEN** `aigc_tasks` 表存在最近 10 条执行记录
- **WHEN** 调用历史面板挂载
- **THEN** 渲染 10 条历史项，每项含 `{task_id_short, capability_key, status_badge, duration_ms}`
- **AND** status_badge 按状态着色（done=绿、failed=红、running=蓝脉冲、queued=灰）

#### Scenario: 输出预览 Modal 按 media_type 渲染

- **GIVEN** 调用历史选中 task_id=`t-1`，输出含 1 张 PNG（image）+ 1 段文本（chat 总结）
- **WHEN** 用户点 t-1 的「查看输出」
- **THEN** Modal 打开
- **AND** PNG 区域显示缩略图 + 「下载」按钮（lucide `<download>` 图标）
- **AND** 文本区域直接渲染 chat 总结 + 「复制」按钮

#### Scenario: 链式组合「添加为下一步」

- **GIVEN** 用户刚完成 vision 调用 task=`t-1`，输出为图像描述文本
- **WHEN** 用户点输出预览的「添加为下一步」按钮
- **THEN** Dialog 切换到链式模式 `chain_mode=true`
- **AND** 上一步输出作为 context 注入新能力的 input_schema 字段（如 chat 的 messages[0].content）
- **AND** 自动推荐组合（如 vision → chat 自动链 vision_caption）
- **AND** 用户可手动选择其他能力（embed、tts 等）

#### Scenario: 已禁用能力调用返回 503

- **GIVEN** chat 能力 status=`disabled`（用户主动 PATCH 关闭）
- **WHEN** 客户端 POST `/api/v1/aigc/chat/invoke` body `{messages:[...]}`
- **THEN** Router 检测 status=disabled，**不调用** OpenAICompatibleClient
- **AND** 响应 503 + `{error:"capability_disabled", key:"chat", hint:"该能力已禁用，请在设置中启用"}`
- **AND** UI 弹 error toast + 跳转至能力管理面板

#### Scenario: 输出归一化 warning 双通道

- **GIVEN** chat 能力 output_schema 严格校验，但 Provider 返回的 content 含未声明字段 `metadata_extra`
- **WHEN** 调用完成，Normalizer 检测 `metadata_extra` 不在 output_schema
- **THEN** 响应 200 + 原始 content 完整返回（不阻断）
- **AND** response 含 `warning: ["output_schema_violation: $.metadata_extra unexpected field"]`
- **AND** INSERT INTO ai_service_usage_log 记录 warning 字段
- **AND** UI 显示黄色 warning 徽章 + tooltip 解释字段

#### Scenario: 异步任务 SSE 重连恢复

- **GIVEN** task_id=`t-2` 流式调用中，前端 EventSource 意外断开（status=closed）
- **WHEN** 前端自动重连 `/api/v1/aigc/events/t-2`（reconnect_sse 触发）
- **THEN** 后端查询 `aigc_sse_subscriptions` 发现历史 session=`sess-A`
- **AND** 返回 200 + `Last-Event-ID` 头（支持断点续传）
- **AND** 后端从 `aigc_task_progress` 表补齐 client 断连期间的 events
- **AND** EventSource 收到 reconnect 后的 events 后继续渲染流

#### Scenario: tts 输出二进制音频自动入库

- **GIVEN** tts 能力 enabled，Provider 返回 binary audio/mpeg
- **WHEN** 客户端 POST `/api/v1/aigc/tts/invoke` body `{text:"hello world", voice:"alloy"}`
- **THEN** OpenAICompatibleClient POST `/audio/speech`，接收 binary → 保存到 `~/.aigc/outputs/{task_id}/audio.mp3`
- **AND** INSERT INTO `aigc_outputs` (task_id, file_path, media_type='audio', mime_type='audio/mpeg', file_size, duration)
- **AND** 响应 DTO `artifacts` 字段含 `{asset_id, kind:"audio", mime:"audio/mpeg"}`
- **AND** UI 输出预览 Modal 显示 audio player 控件（HTML5 `<audio>` + 播放/暂停/进度条）

#### Scenario: asr 上传音频 multipart/form-data

- **GIVEN** asr 能力 enabled，Provider 接受 multipart/form-data
- **WHEN** 客户端 POST `/api/v1/aigc/asr/invoke` (Content-Type: multipart/form-data) 含 file=`recording.wav` + model=`whisper-1`
- **THEN** OpenAICompatibleClient 转发 multipart 至 `/audio/transcriptions`
- **AND** 接收 JSON 响应 `{text:"转写文本", language:"zh", duration:5.2}`
- **AND** 响应 DTO `content` 字段 = 转写文本，`artifacts` 数组为空（纯 JSON 能力）
- **AND** usage 字段记录 audio_seconds=5.2 → 按 Provider 计费规则换算 cost_usd

## 5. ADDED Requirements (prototype 反推)

### Requirement: AIGCCAP-PROTO-STATE-01 — 能力生命周期与用户启用状态转换
能力注册状态严格按 `draft → active → disabled → deprecated` 转换；仅 `draft → active`、`active → disabled`、`disabled → active`、`disabled → deprecated` 合法。用户启用集合只允许包含 `active` 能力，用户禁用时从集合移除并立即阻止新调用。

#### Scenario: draft 发布为 active
- **GIVEN** `chat` 为 `draft`，用户启用集合为空
- **WHEN** 管理端将 `chat` 转换为 `active`
- **THEN** 注册状态为 `active`，新用户默认集合包含 `chat`，已有用户集合不被改写

#### Scenario: 用户禁用 active 能力
- **GIVEN** `image_gen` 为 `active` 且用户已启用
- **WHEN** POST `/api/v1/aigc/capabilities/disable` body `{ "capability_id":"image_gen" }`
- **THEN** 返回 200，集合移除该 id，后续 invoke 返回 503 `capability_disabled`，执行中任务继续到终态

### Requirement: AIGCCAP-PROTO-ERR-01 — invoke 错误边界
服务区分输入校验、凭据、限流和 Provider 执行失败，返回稳定错误码、HTTP 状态与操作字段，凭据内容不得进入响应或日志。

#### Scenario: 输入 schema 校验失败
- **GIVEN** `chat` 的 input_schema 要求非空 `messages`
- **WHEN** invoke body 缺少 `messages`
- **THEN** 返回 422 `{ "error":"invalid_input", "field":"messages" }`，不创建任务且不调用 Provider

#### Scenario: 凭据缺失与限流
- **GIVEN** `tts` 没有可用 Provider 凭据
- **WHEN** 客户端调用 tts invoke
- **THEN** 返回 401 `{ "error":"credentials_missing", "action":"configure_provider" }`
- **AND** Provider 返回 429 时响应 429、`Retry-After: 30`，任务标记 `rate_limited` 且最多重试一次

### Requirement: AIGCCAP-PROTO-PERSIST-01 — localStorage 偏好持久化
前端使用 `localStorage` key `aigc-capabilities-store-v1` 保存 `{ enabledCapabilityIds: string[], updatedAt: string }`；JSON 无效或版本不匹配时恢复默认集合并覆盖为合法 JSON。

#### Scenario: 启用切换跨刷新保持
- **GIVEN** 用户启用集合为 `['chat','vision']`
- **WHEN** 用户禁用 `vision` 后刷新应用
- **THEN** localStorage 集合和初始化结果均为 `['chat']`，capability id 去重并排序

#### Scenario: 存储损坏时恢复默认值
- **GIVEN** `aigc-capabilities-store-v1` 不是合法 JSON
- **WHEN** RecommendPanel 初始化
- **THEN** 使用内置默认集合并写回 v1 合法对象

### Requirement: AIGCCAP-PROTO-CONCURRENCY-01 — 防抖、SSE 单连接与记录去重
同一 capability 的 invoke 点击防抖 1 秒；同一 task 的 streaming SSE 仅允许一个活动连接；相同用户、capability、输入哈希的调用记录在 60 秒内只保留一条。

#### Scenario: 1 秒内重复点击只创建一个任务
- **GIVEN** 用户已提交一次 `chat` invoke
- **WHEN** 1 秒内再次提交相同请求
- **THEN** 第二次返回首个 `task_id`，不新增任务且不重复扣费

#### Scenario: SSE 单连接且记录去重
- **GIVEN** task `t-1` 已有活动 SSE，且相同输入哈希记录创建于 60 秒内
- **WHEN** 客户端再次连接 SSE 并提交相同 invoke
- **THEN** SSE 返回 409 `stream_already_connected`，invoke 返回首条记录的 `task_id`，窗口内仅一条记录

### Requirement: AIGCCAP-PROTO-API-01 — 列表、启停、invoke 与 SSE 行为
API 提供 `POST /api/v1/aigc/capabilities/invoke`、`GET /api/v1/aigc/capabilities/list`、`POST /api/v1/aigc/capabilities/enable`、`POST /api/v1/aigc/capabilities/disable`；异步 invoke 返回 `task_id`，SSE `/api/v1/aigc/events/{task_id}` 推送 `queued`、`progress`、`completed` 或 `failed`。

#### Scenario: 列表与启停状态一致
- **GIVEN** `chat` 为 active 且用户未启用
- **WHEN** GET list 后 POST enable body `{ "capability_id":"chat" }`
- **THEN** 首次列表为 `enabled=false`，enable 返回 200，随后列表为 `enabled=true` 且包含 input_schema

#### Scenario: 异步 invoke 推送终态
- **GIVEN** `image_gen` 已启用且 `stream=true`
- **WHEN** POST invoke body `{ "capability_id":"image_gen", "input":{ "prompt":"sunrise" }, "stream":true }`
- **THEN** 返回 202 和 `task_id`，SSE 推送 `queued`、至少一个 `progress`、最终 `completed`；失败终态为 `failed` 并含稳定 error code

### Requirement: AIGCCAP-PROTO-DEFAULTS-01 — 内置 key、默认值与记录保留
系统内置 6 个 key：`chat=true`、`image_gen=true`、`tts=true`、`asr=true`、`vision=true`、`embed=false`；用户可禁用列表仅接受这 6 个 key，调用记录保留 30 天后由 reaper 删除。

#### Scenario: 首次初始化固定默认表
- **GIVEN** capability 注册表为空且用户首次打开设置页
- **WHEN** 系统初始化
- **THEN** 写入 6 个 key 和对应默认值，未知 key 的 enable/disable 返回 404 `capability_not_found`

#### Scenario: 30 天后清理调用记录
- **GIVEN** 一条记录早于当前时间 30 天，另一条未满 30 天
- **WHEN** 每日 reaper 执行
- **THEN** 删除过期记录及去重索引，保留未过期记录，不影响注册表和用户启用集合