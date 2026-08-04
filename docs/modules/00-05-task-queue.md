---
layer: fact
---

# 模块 3: AIGC 任务队列

> **版本**: v3.0.0-alpha.9  
> **依赖**: AI服务配置、资产管理、插件系统  
> **被依赖**: 共享模块（通过 hooks 消费任务状态）、Workbench App Shell（00-02-app-shell — BottomPanel 队列 Tab 将消费任务数据）  
> **实施状态**: 🟢 **前端 UI 已完成** — 26-ui-redesign 已交付 TaskList + TaskItem + TaskDetail 完整 UI 组件（接入等级 B），含 CategoryListSidebar + FilterSidebar + TaskDetailPanel，通过 `module-registry.tsx` 注册为 Workbench 模块。后端表结构已创建（01-scaffold-foundation），任务队列将在 05-task-queue 阶段实施。  
> **00-02-app-shell 预留**: 已完成 — BottomPanel 队列 Tab 消费任务数据；TasksPage 已注册为 Workbench 模块。

## §0 摘要

- **功能**: AIGC 任务调度（状态机/池调度/SSE 进度/启动恢复/暂停取消）
- **职责**: 任务调度执行引擎；不处理 AI 认证；不管理资产标签
- **状态**: 🟢 前端 UI 已完成（26-ui-redesign），后端待 05-task-queue 阶段实施
- **DoD**: 状态机 + 池调度 + SSE 推送 + 启动恢复 + 5 task kind (task/model/asset/diagnostic)

> **何时读**: 实现任务队列 / 消费 05 API / 实现 SSE 进度推送
> **不读**: 写资产管理 / AI 服务 / 标签（这些模块只引用任务概念）| [返回 INDEX](../INDEX.md)
---

## 1. 职责边界

任务队列是所有 AIGC 生成请求的调度和执行引擎。它持久化任务状态，控制并发，推送实时进度。

**做什么**:
- 接收任务提交（来自平台 UI 或插件）
- 按池调度，控制并发
- 调用 AI 服务（通过 OpenAICompatibleClient）
- 持久化任务状态到数据库
- 通过 SSE + 事件总线推送进度
- 任务完成后产出文件自动入库
- 支持暂停/取消/恢复

**不做什么**:
- 不处理 AI 服务的认证（委托给 AI 服务模块）
- 不管理资产标签（委托给标签系统）
- 不限定任务类型（通过 capability 参数化）

---

## 2. 设计模式

| 模式 | 场景 | 实现 |
|------|------|------|
| **状态模式** | 任务状态机：pending→processing→completed/failed/cancelled | enum + 转换表 |
| **生产者-消费者** | 提交者(API) → 队列 → Worker | tokio::sync::mpsc + SQLite 持久化 |
| **观察者模式** | 进度推送 | broadcast channel → SSE + CustomEvent |
| **命令模式** | 任务对象携带 capability + params | AigcTask 结构体 |

---

## 3. 状态机

```
                  ┌──────────┐
                  │  pending  │
                  └────┬─────┘
                       │ Worker 拉取 (CAS UPDATE)
                       ▼
                  ┌──────────┐
            ┌─────│processing│─────┐
            │     └────┬─────┘     │
            │          │           │
         cancel      success     error
            │          │           │
            ▼          ▼           ▼
      ┌──────────┐ ┌──────────┐ ┌──────────┐
      │cancelled │ │completed │ │  failed   │
      └──────────┘ └──────────┘ └────┬──────┘
                                     │
                            resume (重新入队)
                                     │
                                     ▼
                                ┌──────────┐
                                │  pending  │ (重新排队)
                                └──────────┘

合法转换:
  pending     → processing, cancelled
  processing  → completed, failed, cancelled
  failed      → pending (retry)
  completed   → (终态)
  cancelled   → (终态)
```

---

## 4. 数据模型

> **Database Schema**: 完整 DDL（含 FK 约束、索引）在 [schema.sql](../contracts/schema.sql)。本节展示任务队列相关的表。

### 4.1 aigc_tasks 表

```sql
CREATE TABLE aigc_tasks (
    id              TEXT PRIMARY KEY,         -- UUID
    capability      TEXT NOT NULL,            -- enum值: text-chat / image-generation / ...（见下方 Capability 枚举）
    service_id      TEXT,                     -- FK → ai_service_configs
    model_id        TEXT,                     -- 模型名称，如 "gpt-4o"（从 endpoint /v1/models 返回）
    prompt          TEXT,
    params_json     TEXT,                     -- 任务参数 JSON
    status          TEXT NOT NULL DEFAULT 'pending',
    progress        REAL NOT NULL DEFAULT 0,  -- 0-100
    result_json     TEXT,                     -- 产出结果
    error           TEXT,
    pool_key        TEXT,                     -- 任务池标识
    queue_position  INTEGER,
    abort_signal_id TEXT,
    metrics_json    TEXT,                     -- {latency_ms, token_count}
    source          TEXT NOT NULL DEFAULT 'manual',  -- 'manual' | 'plugin:{id}'
    priority        INTEGER NOT NULL DEFAULT 0,      -- 任务优先级，越大越先执行
    retry_count     INTEGER NOT NULL DEFAULT 0,
    max_retries     INTEGER NOT NULL DEFAULT 3,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_tasks_status ON aigc_tasks(status);
CREATE INDEX idx_tasks_pool ON aigc_tasks(pool_key);
```

### 4.1.1 Capability 枚举（编译时校验）

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum Capability {
    TextChat, ImageGeneration, TextToSpeech,
    SpeechToText, TextEmbedding, VisionAnalysis,
}

/// capability → OpenAI 端点路径映射（endpoint_path）
pub fn endpoint_path(&self) -> &'static str {
    match self {
        Self::TextChat | Self::VisionAnalysis => "/chat/completions",
        Self::ImageGeneration => "/images/generations",
        Self::TextToSpeech => "/audio/speech",
        Self::SpeechToText => "/audio/transcriptions",
        Self::TextEmbedding => "/embeddings",
    }
}
```

> **为什么数据库存 TEXT**: SQLite 无原生 enum 类型。应用层 enum + CHECK 约束双重保证。ComfyUI 工作流执行不经过此 enum——它有独立的 `comfyui-workflow` 类型，由 [03-03-comfyui.md](03-03-comfyui.md) 的 handler 处理。

### 4.2 pool_configs 表

```sql
CREATE TABLE pool_configs (
    id             TEXT PRIMARY KEY,
    pool_key       TEXT NOT NULL UNIQUE,
    display_name   TEXT,
    max_concurrent INTEGER NOT NULL DEFAULT 1,
    priority       INTEGER NOT NULL DEFAULT 0,
    enabled        INTEGER NOT NULL DEFAULT 1
);
```

### 4.3 默认池配置

| pool_key | max_concurrent | priority | 说明 |
|----------|:---:|:---:|------|
| `default` | 2 | 0 | 默认池 |
| `plugin:drama-bench` | 1 | 1 | 剧本创作台专用池 |
| `plugin:video-editor` | 1 | 1 | 视频编辑器专用池 |

---

## 5. 调度算法

```
TaskScheduler::run() 循环 (每秒一次):

> **热更新**: `max_concurrent`、`priority`、`enabled` 在 `pool_configs` 表中的修改即时生效（Scheduler 每秒读取一次）。不需要重启应用或手动刷新。

  1. 查询所有 enabled=true 的 pools，按 priority DESC 排序
  2. 对每个 pool:
     a. COUNT status='processing' AND pool_key=? → active
     b. 可用槽位 = max_concurrent - active
     c. 如果槽位 > 0:
        SELECT id FROM aigc_tasks
        WHERE status='pending' AND pool_key=?
        ORDER BY priority DESC, created_at ASC
        LIMIT {可用槽位}
     d. 对每个任务: CAS UPDATE status='processing' WHERE status='pending' AND id=?
        (防止并发重复认领)
     e. spawn Worker(task)
  3. sleep(1s)
```

---

## 6. Worker 执行流程

```
Worker::execute(task):
  1. 发布 TaskStarted 事件
  2. 根据 task.service_id 查询 ai_service_configs → 获取 endpoint
     解密当前活跃的 API Key
  3. 根据 task.capability 路由到对应 OpenAI endpoint:
      text-chat         → POST {endpoint}/chat/completions
      image-generation   → POST {endpoint}/images/generations
  4. 创建 OpenAICompatibleClient(endpoint, key)
  5. 创建 cancel_rx watch channel，注册到 cancel_signals map
  6. spawn client 执行:
     adapter.execute(task, key, progress_tx, cancel_rx)
  5. loop (监听 progress_tx + cancel_rx + adapter_result):
     - Progress { percent, message } → 更新 DB progress → 发布 TaskProgress 事件
     - Streaming { chunk } → 发布 TaskStreaming 事件
     - Completed(result) → 更新 DB status='completed' → 发布 TaskCompleted 事件
     - Failed(error) → 更新 DB status='failed' → 发布 TaskFailed 事件
     - cancel_rx received → adapter abort → 更新 DB status='cancelled'
  6. 如果 completed 且产出包含文件路径:
     ScannerService::scan_single(file_path) → 自动入库
     → 发布 AssetCreated 事件（通知订阅的插件）
  7. 记录 metrics_json（延迟、token 数）
```

---

## 7. API 设计

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/aigc/tasks` | 任务列表（按 pool/source 筛选） |
| POST | `/api/v1/aigc/tasks` | 提交任务 |
| GET | `/api/v1/aigc/tasks/:id` | 任务详情 |
| POST | `/api/v1/aigc/tasks/:id/cancel` | 取消任务 |
| POST | `/api/v1/aigc/tasks/:id/resume` | 重试失败任务 |
| GET | `/api/v1/aigc/stream` | SSE 全局任务状态流 |
| GET | `/api/v1/aigc/stream/:id` | SSE 单任务进度流 |
| GET | `/api/v1/aigc/pools` | 池配置列表 |
| PUT | `/api/v1/aigc/pools/:key` | 更新池配置 |

### 7.1 任务提交 Body

```json
{
  "capability": "image-generation",
  "service_id": "svc-xxx",
  "model_id": "dall-e-3",
  "prompt": "A cyberpunk city at night",
  "params": { "size": "1024x1024", "quality": "hd" },
  "pool_key": "default"
}
```

### 7.2 SSE 事件格式

```
event: task_started
data: {"task_id":"...","status":"processing"}

event: task_progress
data: {"task_id":"...","progress":45.0,"message":"Generating..."}

event: task_completed
data: {"task_id":"...","result":{"urls":[...],"file_paths":[...]}}

event: task_failed
data: {"task_id":"...","error":"Provider timeout after 3 retries"}
```

---

## 8. 启动恢复

```
平台启动时:
  → 查询所有 status='processing' 的任务
  → 分为两类:
      A. 有 abortSignalId → Provider 端可能还在执行，尝试 abort
      B. 无 abortSignalId → 进程崩溃，Provider 端状态未知
  → 策略:
      A 类: 尝试 abort → 标记 failed (error="shutdown_incomplete")
      B 类: 标记 failed (error="recovery_unknown")
  → **不自动重新执行**（防止重复扣费和重复生成），用户手动 resume


平台关闭时:
  → 设置 shutdown_flag = true
  → Scheduler 停止拉取新任务
  → 等待所有进行中的 Worker 完成（最多 30s）
  → 未完成的任务标记为 failed (error="shutdown")
  → 退出
```

---

## 11. 错误处理

| 错误码 | 场景 |
|--------|------|
| 301001 | 任务不存在 |
| 301002 | 任务状态不允许此操作（如 cancel 一个 completed 任务） |
| 301003 | 任务池已满 |
| 301004 | 取消失败（任务已进入终态） |
| 301005 | 任务提交失败（参数校验不通过） |

---
