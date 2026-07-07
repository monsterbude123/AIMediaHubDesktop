# 模块 3: AIGC 任务队列

> **版本**: v3.0.0-alpha.9  
> **依赖**: AI服务配置、资产管理、插件系统  
> **被依赖**: 共享模块（通过 hooks 消费任务状态）、Workbench App Shell（10-app-shell — BottomPanel 队列 Tab 将消费任务数据）  
> **实施状态**: 🟡 表结构已创建 — 01-scaffold-foundation 已创建 `aigc_tasks`/`pool_configs` 表 migration，完整任务队列将在 05-task-queue 阶段实施。00-base-prepare 已交付 TasksPage 占位页面。  
> **10-app-shell 预留**: BottomPanel 队列 Tab 将消费任务数据；TasksPage 将注册为 Workbench 模块。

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

> **Database Schema**: 完整 DDL（含 FK 约束、索引）在 [schema.sql](../schema.sql)。本节展示任务队列相关的表。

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

数据库 TEXT 字段在应用层通过 enum 做编译时映射：

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum Capability {
    TextChat,
    ImageGeneration,
    TextToSpeech,
    SpeechToText,
    TextEmbedding,
    VisionAnalysis,
}

impl Capability {
    /// DB 字符串 → enum
    pub fn from_str(s: &str) -> Result<Self, AppError> {
        match s {
            "text-chat" => Ok(Self::TextChat),
            "image-generation" => Ok(Self::ImageGeneration),
            "text-to-speech" => Ok(Self::TextToSpeech),
            "speech-to-text" => Ok(Self::SpeechToText),
            "text-embedding" => Ok(Self::TextEmbedding),
            "vision-analysis" => Ok(Self::VisionAnalysis),
            _ => Err(AppError::invalid_argument(format!("Unknown capability: {s}"))),
        }
    }

    /// enum → DB 字符串
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::TextChat => "text-chat",
            Self::ImageGeneration => "image-generation",
            Self::TextToSpeech => "text-to-speech",
            Self::SpeechToText => "speech-to-text",
            Self::TextEmbedding => "text-embedding",
            Self::VisionAnalysis => "vision-analysis",
        }
    }

    /// capability → OpenAI 端点路径映射
    pub fn endpoint_path(&self) -> &'static str {
        match self {
            Self::TextChat | Self::VisionAnalysis => "/chat/completions",
            Self::ImageGeneration => "/images/generations",
            Self::TextToSpeech => "/audio/speech",
            Self::SpeechToText => "/audio/transcriptions",
            Self::TextEmbedding => "/embeddings",
        }
    }
}
```

> **为什么数据库存 TEXT**: SQLite 无原生 enum 类型。应用层 enum + CHECK 约束双重保证。ComfyUI 工作流执行不经过此 enum——它有独立的 `comfyui-workflow` 类型，由 [07-comfyui-integration.md](07-comfyui-integration.md) 的 handler 处理。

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

## 9. 任务重试策略

```rust
struct RetryConfig {
    max_retries: u32,             // 最大重试次数 (默认 3)
    initial_backoff_ms: u64,      // 初始退避 (1000ms)
    backoff_multiplier: f64,      // 退避倍数 (2.0 → 1s, 2s, 4s)
    max_backoff_ms: u64,          // 最大退避 (60s)
    retryable_codes: Vec<ErrorCode>,
}

可重试错误:
  201001 — Provider 连接失败（网络瞬时）
  201007 — 网络超时
  900001 — 数据库连接失败（瞬时）
  
不可重试错误:
  201002 — API Key 无效（重试无意义）
  201005 — Provider 不支持该 capability
  Critical 级别 — 任何系统级故障
```

---

## 10. 队列防饥饿

调度算法补充 aging 机制：

```
TaskScheduler::run() 循环 (每秒一次):
  ...现有逻辑...
  额外步骤:
    → 查询 status='pending' 且 created_at < NOW() - 5min 的任务
    → 这些任务 priority += 10 (aging boost)
    → 防止低优先级池中的任务永远等待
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

## 12. Phase 范围

| 功能 | Phase 1 | 说明 |
|------|---------|------|
| 任务提交/查询/取消 | ✅ | |
| 池化调度 | ✅ | |
| SSE 进度推送 | ✅ | |
| 启动恢复 | ✅ | |
| 产出自动入库 | ✅ | |
| Webhook 回调 | Phase 3 | 预留：插件需要自建后端时才需要 |
| 任务优先级 | Phase 2 | 当前先到先服务 |
| 任务依赖（链式） | Phase 4 | |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-06-13 | 初始版本 |
