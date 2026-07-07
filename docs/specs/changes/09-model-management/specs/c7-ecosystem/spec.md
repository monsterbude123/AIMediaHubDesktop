# C7: Ecosystem（下载 + 跨平台 by-hash 弱化接入 + 03-task-queue 扩展）

> **Workbench 映射**: Dialog — 详情依赖缺失 [自动补全] / 列表 [+] 菜单触发下载对话框
> **Capability**: 模型下载（Civitai URL） + 在线元数据 by-hash 单点匹配 + 03-task-queue `Capability::ModelDownload` 扩展
> **来源**: [design.md §6.9](../design.md#69-modeldownload-流程下载走-03-task-queue) + [design.md §8](../design.md#8-capability-枚举扩展) + [design.md §9.6](../design.md#96-在线元数据弱化-phase-3) + [design.md §11 Phase 2 F-18 + Phase 3 F-21/F-22](../design.md#phase-2--元数据与组织-3-周)
> **依赖**: c1（models 表已迁移）+ c2（扫描已就绪）+ 03-task-queue（aigc_tasks 表 + Worker + SSE + RetryConfig）
> **产出**: 03-task-queue 扩展 `Capability::ModelDownload` + 09 端 `ModelDownload` 提交 API + CivitaiMatcher 弱化接入 + by-hash 端点 + 下载对话框

---

## 1. Capability 范围

本 capability 包含：

1. **03-task-queue 扩展**: `Capability::ModelDownload` enum variant + `TaskHandler::ModelDownloadHandler` 分发
2. **aigc_tasks CHECK 约束扩展**: 包含 `'model-download'` capability 值
3. **下载提交 API**: `POST /api/v1/models/civitai/download` → INSERT aigc_tasks (capability='model-download', service_id=NULL)
4. **下载 Worker 流程**: reqwest HTTP Range 流式下载 + 流式 BLAKE3 + expected_blake3 校验 + 自动入库
5. **Civitai by-hash 单点匹配（弱化 Phase 3）**: `GET /api/v1/models/civitai/by-hash/:blake3`（仅占位 API，实现由 Phase 3）
6. **下载进度 SSE 推送**: 复用 03-task-queue 的 `/api/v1/aigc/stream/:id` SSE
7. **下载对话框 UI**: URL 输入 + 目标路径 + 预期 BLAKE3 + 实时进度
8. **下载失败重试**: 复用 03-task-queue 的 RetryConfig（max_retries=3, exponential backoff）
9. **下载完成回填**: INSERT models + 下载 previews + publish model:index_changed

**不包含**：

- 在线搜索主流程（Phase 3 `GET /api/v1/models/civitai/search` 弱化）
- HuggingFace / ModelScope 在线匹配（Phase 3 评估）
- 实际 by-hash 实现（仅占位 API，Phase 3 委派）
- ComfyUI 工作流校验（Phase 4 F-29）

---

## 2. 前置依赖

- **c1**: models 表已迁移（INSERT models 需要）
- **c2**: 扫描已就绪（expected_blake3 校验逻辑复用）
- **03-task-queue**:
  - `aigc_tasks` 表已存在
  - `Capability` enum 已定义
  - `TaskHandler::OpenAICompatible` 已有
  - SSE 推送已实现
  - RetryConfig 已就绪
- **配置**: 用户必须先在 system_settings 配置 `model_repo.hot_path`

---

## 3. BDD Scenarios

### Scenario 1: 下载提交（Civitai URL → aigc_tasks）

```
Given 09 端 POST /api/v1/models/civitai/download
  body: {
    civitai_url: "https://civitai.com/api/download/models/12345",
    civitai_model_id: 12345,
    civitai_version_id: 67890,
    expected_blake3: "a1b2c3d4...64 字符小写十六进制",
    target_path: "D:\\AIGC\\models\\hot\\SDXL-perfect-pixel.safetensors",
    preview_urls: ["https://image.civitai.com/.../image1.png"],
    pre_download_metadata: { name: "...", type: "LORA", baseModel: "SDXL 1.0" }
  }
When  POST 请求
Then  1. 校验 expected_blake3 是 64 字符小写十六进制
      2. INSERT INTO aigc_tasks (id=UUID, capability='model-download', service_id=NULL, params_json=body)
      3. 返回 201 + { task_id, status: "pending" }
And   后续 03-task-queue 的 Scheduler 拉取该任务，dispatch 到 ModelDownloadHandler
```

### Scenario 2: 下载 Worker 执行（reqwest HTTP Range + 流式 BLAKE3）

```
Given aigc_tasks 表 id=task-uuid, capability='model-download', status='processing'
When  Worker::execute(task)
Then  1. 解析 params_json → 提取 civitai_url, expected_blake3, target_path, preview_urls
      2. tokio::fs::create_dir_all(target_path.parent())  // 创建目标目录
      3. reqwest::Client 下载 civitai_url，支持 HTTP Range 断点续传
         └─ 流式 chunk 下载，每个 chunk 计算 BLAKE3
      4. 边下载边写入 target_path.tmp
      5. 完成后:
         ├─ tokio::fs::rename(.tmp, target_path)  // 原子改名
         ├─ BLAKE3 实际值比对 expected_blake3
         │   ├─ 一致 → 继续
         │   └─ 不一致 → DELETE target_path + UPDATE aigc_tasks SET status='failed', error='blake3_mismatch'
         ├─ INSERT INTO models (file_path=target_path, blake3_hash=actual, hash_algorithm='blake3', lifecycle_state='scanned')
         ├─ 下载 preview_urls 到 .mymodelscope/previews/{id}-{n}.png
         └─ UPDATE aigc_tasks SET status='completed', result_json={model_id, blake3_actual, size_bytes, preview_paths[]}
And   SSE 推送 task_progress 事件（downloaded_bytes / total_bytes / percent）
And   publish model:index_changed
```

### Scenario 3: 下载失败重试（RetryConfig 自动）

```
Given aigc_tasks 表 id=task-uuid, capability='model-download', retry_count=2, max_retries=3
When  下载失败 (网络中断 5s)
Then  1. UPDATE aigc_tasks SET status='failed', error='connection_reset' WHERE id=?
      2. 03-task-queue 的 RetryPolicy 触发: retry_count < max_retries → 重新入队
      3. UPDATE aigc_tasks SET status='pending', retry_count=3
      4. 1s 后 Worker 重新拉取
      5. 重新执行下载
And   第二次成功 → status='completed'
And   失败次数耗尽（retry_count=3 时仍失败）→ 保留 status='failed'，等待用户手动 retry
```

### Scenario 4: BLAKE3 校验失败

```
Given 下载完成后 actual_blake3 != expected_blake3
When  校验步骤
Then  1. tokio::fs::remove_file(target_path)  // 删除已下载的损坏文件
      2. UPDATE aigc_tasks SET status='failed', error='blake3_mismatch: expected=... actual=...'
      3. 触发 RetryConfig 重试
And   3 次重试均失败 → 保留 status='failed'
And   用户可在 UI 上点 [重新下载]（重置 retry_count=0）
```

### Scenario 5: 取消下载

```
Given aigc_tasks 表 id=task-uuid, status='processing'
When  POST /api/v1/aigc/tasks/task-uuid/cancel
Then  1. UPDATE aigc_tasks SET status='cancelled' WHERE id=?
      2. Worker 的 cancel_rx 收到信号
      3. tokio::fs::remove_file(target_path + '.tmp')  // 清理半截文件
      4. publish task_cancelled 事件
And   客户端 SSE 收到 task_cancelled 后关闭进度条
```

### Scenario 6: 预览图下载（previews）

```
Given download 完成后, preview_urls = ["https://...image1.png", "https://...image2.png"]
When  Worker 处理 preview_urls
Then  1. 遍历 preview_urls
      2. 对每个 url: reqwest GET → tokio::fs::write('.mymodelscope/previews/{new_model_id}-{n}.png')
      3. 失败一个不影响其他（仅记录 warning）
      4. INSERT INTO models.preview_paths = [...]
And   previews 用于详情页缩略图
```

### Scenario 7: 跨平台 by-hash（弱化 Phase 3 占位 API）

```
Given models 表 id=42, blake3_hash='a1b2...'
When  GET /api/v1/models/civitai/by-hash/a1b2c3d4... (占位 API)
Then  1. 参数校验: blake3 必须 64 字符小写十六进制
      2. 占位响应: 200 + {
           blake3: "a1b2...",
           civitai_model_id: null,  // 留空
           civitai_version_id: null,
           description: null,
           source: "not_implemented",
           message: "CivitaiMatcher 在 Phase 3 接入"
         }
And   不调任何外部 API
And   仅作为 API 占位，Phase 3 由独立 spec 委派
```

### Scenario 8: aigc_tasks CHECK 约束扩展

```
Given 当前 aigc_tasks.capability CHECK 约束不含 'model-download'
When  09 端 INSERT INTO aigc_tasks (capability='model-download')
Then  1. SQLite CHECK 约束失败 → 500 error
And   必须在 migration 中扩展 CHECK 约束:
      CHECK (capability IN ('text-chat', 'image-generation', 'text-to-speech', 'speech-to-text',
                            'text-embedding', 'vision-analysis', 'comfyui-workflow', 'model-download'))
And   03-task-queue 团队负责 migration，09 端仅依赖新约束存在
```

### Scenario 9: 并发下载限制

```
Given 用户同时提交 5 个下载任务（不同 model）
When  03 Scheduler 拉取
Then  5 个任务同时 status='processing'（不同 model 不互斥）
And   同一 model 重复下载 → 409 Conflict（避免双写）
And   资源约束: 默认 pool='default' 的 max_concurrent=2 → 第 3 个任务排队
```

### Scenario 10: 幂等提交（同一 expected_blake3 已存在）

```
Given models 表已有 blake3_hash='a1b2...'
When  POST /api/v1/models/civitai/download { expected_blake3: "a1b2..." }
Then  1. SELECT id FROM models WHERE blake3_hash='a1b2...' → 命中
      2. 返回 409 Conflict + { code: 907001, message: "模型已存在", existing_model_id: 42 }
And   不创建新任务，避免重复下载
```

---

## 4. Invariants

### I1: ModelDownload 不调任何 AI 端点（service_id=NULL）

```
aigc_tasks.service_id for ModelDownload = NULL
DB 层: 不强制 CHECK 约束（service_id 已可空），应用层硬编码 NULL
Worker dispatch: 不查 ai_service_configs 表，直接走 ModelDownloadHandler
```

**为什么**: 下载任务与 02-ai-services 完全隔离；service_id 留 NULL 防止误调 AI 端点。

### I2: 下载产物完整性由 BLAKE3 保证

```
任意 ModelDownload 完成的模型:
  models.blake3_hash = expected_blake3 (来自 params_json)
  hash_algorithm = 'blake3'
应用层: 下载完成后必须做 BLAKE3 校验，不符则失败 + 删除文件
```

**为什么**: 防止"下载 99% 失败留下半截文件"。

### I3: 下载原子性（临时文件 + rename）

```
跨盘 / 同盘 / 任何情况下:
  1. 写到 target_path.tmp
  2. tokio::fs::rename(.tmp, target_path)  // 原子
  3. INSERT INTO models
  4. 下载 previews
  5. UPDATE aigc_tasks SET status='completed'
失败边界:
  - 步骤 1 失败 → 直接返回 500
  - 步骤 2 失败 → 清理 .tmp + 返回 500
  - 步骤 3 失败 → 删除 target_path + 清理 .tmp + 返回 500
  - 步骤 4 失败 → 不影响步骤 5（仅 warning）
  - 步骤 5 失败 → 重试（aigc_tasks UPDATE 重试）
```

**为什么**: 原子性保证"目标位置要么有完整文件，要么没有"。

### I4: 下载取消必须清理半截文件

```
任意 cancel 中的 ModelDownload:
  - Worker 收到 cancel_rx 信号
  - tokio::fs::remove_file(target_path + '.tmp')  // 清理
  - UPDATE aigc_tasks SET status='cancelled'
  - 不 UPDATE models 表（无记录创建）
```

**为什么**: 避免"取消后留下几 MB 的 .tmp 文件"。

### I5: 重复下载幂等性（按 expected_blake3 判定）

```
任意 ModelDownload 提交:
  - SELECT id FROM models WHERE blake3_hash=? OR (sha256_hash=? AND hash_algorithm='sha256')
  - 命中 → 409 Conflict + existing_model_id
  - 未命中 → 创建新任务
```

**为什么**: 防止"用户重复点下载 → 同一个文件下 3 份"。

### I6: 03-task-queue 的 RetryConfig 自动接管重试

```
ModelDownload 任务失败:
  - 03-task-queue 的 RetryPolicy 判定（不在 09 范围）
  - 可重试错误: 网络瞬时错误（201001, 201007）
  - 不可重试错误: blake3_mismatch, 404 not found, 403 forbidden
  - 默认 max_retries=3, exponential backoff
```

**为什么**: 复用 03 现有重试机制，避免 09 重复实现。

### I7: 下载对话框支持 03 SSE 进度订阅

```
任意 ModelDownload 任务:
  - 前端订阅 GET /api/v1/aigc/stream/:id
  - 收到 event: task_progress { percent, message }
  - 收到 event: task_completed / task_failed / task_cancelled
  - 自动断连 + 重连（复用 03 现有 SSE 桥接）
```

**为什么**: 不在 09 重复实现 SSE 客户端。

---

## 5. E2E Scenarios

### E2E-1: 完整下载链路

```
1. 用户在依赖图详情页看到 "⚠ 缺失 VAE: sdxl_vae"
2. 点 [自动补全] → 弹下载对话框
3. 自动填充:
   - URL: https://civitai.com/api/download/models/12345
   - 目标: D:\AIGC\models\hot\sdxl_vae.safetensors
   - expected_blake3: a1b2c3d4...（从 known-models.yaml 读取）
4. 用户点 [开始下载]
5. POST /api/v1/models/civitai/download
6. 返回 201 + { task_id }
7. UI 切换到下载进度面板
8. SSE 推送 task_progress（0% → 50% → 100%）
9. UI 进度条从 0% 增到 100%（耗时 ~30s）
10. 收到 task_completed → UI 跳转到新 model 详情页（id=43）
11. 详情页显示 VAE 信息 + preview 图
12. 全部通过
```

### E2E-2: 下载失败重试链路

```
1. 用户提交 1GB 模型下载
2. 下载到 50% 时网络中断
3. UI 显示"网络中断，3s 后自动重试"
4. 1s 后 RetryConfig 触发
5. UI 进度条从 0% 重新开始（HTTP Range 断点续传）
6. 重试成功 → task_completed
7. 全部通过
```

### E2E-3: 下载取消链路

```
1. 用户提交 10GB 下载
2. 下载到 5% 时用户点 [取消]
3. POST /api/v1/aigc/tasks/task-id/cancel
4. Worker 收到 cancel_rx → 删除 .tmp 文件
5. SSE 推送 task_cancelled
6. UI 关闭进度条 + 跳回列表
7. 5GB 的 .tmp 文件已清理（无残留）
8. 全部通过
```

### E2E-4: 重复下载检测链路

```
1. 用户重复点击 [下载 SDXL-1.0-base]
2. 第 2 次提交时 expected_blake3 已存在
3. 返回 409 Conflict + { existing_model_id: 42 }
4. UI 弹 "模型已存在，是否打开详情？"
5. 用户点 [打开] → 跳转到 /models/42
6. 全部通过
```

### E2E-5: 在线 by-hash 占位 API 链路（Phase 3）

```
1. 用户在扫描完成后看到某 model 无 description
2. 点 [在线匹配元数据] → 弹占位响应
3. UI 显示 "by-hash 匹配功能在 Phase 3 接入"
4. 用户关闭对话框
5. 全部通过
```

---

## 6. API Contract

| Method | Path | Request | Response |
|--------|------|---------|----------|
| POST | `/api/v1/models/civitai/download` | 见 §6.1 | `201 { task_id, status: "pending" }` / `409 { existing_model_id }` |
| GET  | `/api/v1/models/civitai/by-hash/:blake3` | — | `200 { blake3, civitai_model_id: null, source: "not_implemented" }` |
| GET  | `/api/v1/aigc/tasks/:id` | — | `200 AigcTask` (复用 03) |
| POST | `/api/v1/aigc/tasks/:id/cancel` | — | `200 { cancelled: true }` (复用 03) |
| GET  | `/api/v1/aigc/stream/:id` | — | SSE 进度流 (复用 03) |

### 6.1 Download Request Body

```json
{
  "civitai_url": "https://civitai.com/api/download/models/12345",
  "civitai_model_id": 12345,
  "civitai_version_id": 67890,
  "expected_blake3": "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
  "target_path": "D:\\AIGC\\models\\hot\\sdxl_vae.safetensors",
  "preview_urls": [
    "https://image.civitai.com/.../image1.png"
  ],
  "pre_download_metadata": {
    "name": "SDXL-VAE",
    "type": "VAE",
    "baseModel": "SDXL 1.0",
    "triggerWords": [],
    "nsfw": false
  }
}
```

### 6.2 Download Task Schema（aigc_tasks 行）

```sql
INSERT INTO aigc_tasks (
  id, capability, service_id, model_id, prompt, params_json, status, pool_key, source
) VALUES (
  :task_id,           -- UUID
  'model-download',   -- 新 capability
  NULL,               -- 不关联 AI 服务
  NULL,               -- model_id 由下载完成后回填
  :pre_download_metadata,  -- JSON metadata
  :body,              -- 完整 params_json
  'pending',
  'default',
  'manual'
);
```

### 6.3 Worker Result Schema（task_completed 时 result_json）

```json
{
  "model_id": 43,
  "blake3_actual": "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
  "size_bytes": 335544320,
  "preview_downloaded": 1,
  "preview_paths": [
    ".mymodelscope/previews/43-1.png"
  ],
  "duration_sec": 12.34,
  "avg_speed_mbps": 27.2
}
```

---

## 7. 03-task-queue 扩展（Rust 伪代码）

### 7.1 Capability enum 扩展

```rust
// src-tauri/src/services/task_queue/capability.rs
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum Capability {
    TextChat,
    ImageGeneration,
    TextToSpeech,
    SpeechToText,
    TextEmbedding,
    VisionAnalysis,
    ComfyuiWorkflow,
    ModelDownload,   // ← 新增
}

impl Capability {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::ComfyuiWorkflow => "comfyui-workflow",
            Self::ModelDownload   => "model-download",  // ← 新增
            _ => /* existing */
        }
    }

    pub fn handler(&self) -> TaskHandler {
        match self {
            Self::ModelDownload => TaskHandler::ModelDownloadHandler,  // ← 新增
            Self::ComfyuiWorkflow => TaskHandler::ComfyuiWorkflowHandler,
            _ => TaskHandler::OpenAICompatible,
        }
    }
}
```

### 7.2 TaskHandler enum 扩展

```rust
// src-tauri/src/services/task_queue/handler.rs
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TaskHandler {
    OpenAICompatible,
    ComfyuiWorkflowHandler,
    ModelDownloadHandler,  // ← 新增
}
```

### 7.3 ModelDownloadHandler 实现

```rust
// src-tauri/src/services/task_queue/handlers/model_download.rs
use std::path::Path;
use blake3::Hasher;
use tokio::io::AsyncWriteExt;

pub async fn execute(task: AigcTask, cancel_rx: watch::Receiver<bool>, progress_tx: mpsc::Sender<TaskProgress>) -> Result<AigcTaskResult> {
    let params: ModelDownloadParams = serde_json::from_str(&task.params_json)?;
    let target_path = Path::new(&params.target_path);
    let temp_path = target_path.with_extension("tmp");

    // 1. 创建目标目录
    if let Some(parent) = target_path.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }

    // 2. HTTP Range 下载 + 流式 BLAKE3
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(300))
        .build()?;

    let mut response = client.get(&params.civitai_url)
        .header("User-Agent", "AIGC-Media-Hub/3.0")
        .send()
        .await?
        .error_for_status()?;

    let total_bytes = response.content_length().unwrap_or(0);
    let mut file = tokio::fs::File::create(&temp_path).await?;
    let mut hasher = Hasher::new();
    let mut downloaded: u64 = 0;
    let mut last_progress = Instant::now();

    while let Some(chunk) = response.chunk().await? {
        // 取消检查
        if *cancel_rx.borrow() {
            file.flush().await?;
            drop(file);
            tokio::fs::remove_file(&temp_path).await.ok();
            return Err(AppError::cancelled());
        }

        // 写入 + hash
        file.write_all(&chunk).await?;
        hasher.update(&chunk);
        downloaded += chunk.len() as u64;

        // 进度推送（500ms 间隔）
        if last_progress.elapsed() > Duration::from_millis(500) {
            progress_tx.send(TaskProgress {
                percent: (downloaded as f64 / total_bytes as f64) * 100.0,
                message: format!("Downloaded {} / {} bytes", downloaded, total_bytes),
            }).await.ok();
            last_progress = Instant::now();
        }
    }

    file.flush().await?;
    drop(file);

    // 3. BLAKE3 校验
    let actual_blake3 = hasher.finalize().to_hex().to_string();
    if actual_blake3 != params.expected_blake3 {
        tokio::fs::remove_file(&temp_path).await.ok();
        return Err(AppError::blake3_mismatch(&params.expected_blake3, &actual_blake3));
    }

    // 4. 原子 rename
    tokio::fs::rename(&temp_path, target_path).await?;

    // 5. INSERT INTO models
    let model_id = sqlx::query!(
        "INSERT INTO models (name, file_path, blake3_hash, sha256_hash, hash_algorithm,
                              model_type, model_family, source, lifecycle_state, last_scanned_at)
         VALUES (?, ?, ?, NULL, 'blake3', ?, ?, 'civitai', 'scanned', datetime('now'))
         RETURNING id",
        params.pre_download_metadata.name,
        params.target_path,
        actual_blake3,
        params.pre_download_metadata.model_type,
        params.pre_download_metadata.base_model
    )
    .fetch_one(pool)
    .await?;

    // 6. 下载 previews
    let mut preview_paths = Vec::new();
    for (n, url) in params.preview_urls.iter().enumerate() {
        match download_preview(url, &model_id.id, n).await {
            Ok(path) => preview_paths.push(path),
            Err(e) => tracing::warn!(?e, "preview download failed"),
        }
    }

    // 7. 写 scan_history
    sqlx::query!(
        "INSERT INTO scan_history (models_added, models_updated, duration_sec, trigger_source)
         VALUES (1, 0, ?, 'download')",
        /* duration */
    )
    .execute(pool)
    .await?;

    // 8. publish event
    publish_event("model:index_changed", json!({ "model_id": model_id.id, "action": "download" })).await;

    Ok(AigcTaskResult {
        result_json: json!({
            "model_id": model_id.id,
            "blake3_actual": actual_blake3,
            "size_bytes": downloaded,
            "preview_downloaded": preview_paths.len(),
            "preview_paths": preview_paths,
        }),
    })
}
```

---

## 8. aigc_tasks CHECK 约束扩展（SQL migration）

```sql
-- src-tauri/src/db/migrations/20260706_009_add_model_download.sql
-- 09 模块扩展
PRAGMA foreign_keys = OFF;

CREATE TABLE aigc_tasks_new (
    id              TEXT PRIMARY KEY,
    capability      TEXT NOT NULL CHECK (capability IN (
        'text-chat','image-generation','text-to-speech','speech-to-text',
        'text-embedding','vision-analysis','comfyui-workflow','model-download'
    )),
    service_id      TEXT REFERENCES ai_service_configs(id) ON DELETE SET NULL,
    model_id        TEXT,
    prompt          TEXT,
    params_json     TEXT,
    status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed','cancelled')),
    progress        REAL NOT NULL DEFAULT 0,
    result_json     TEXT,
    error           TEXT,
    pool_key        TEXT NOT NULL DEFAULT 'default',
    queue_position  INTEGER,
    abort_signal_id TEXT,
    metrics_json    TEXT,
    source          TEXT NOT NULL DEFAULT 'manual',
    retry_count     INTEGER NOT NULL DEFAULT 0,
    max_retries     INTEGER NOT NULL DEFAULT 3,
    priority        INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    started_at      TEXT,
    completed_at    TEXT
);

INSERT INTO aigc_tasks_new SELECT * FROM aigc_tasks;
DROP TABLE aigc_tasks;
ALTER TABLE aigc_tasks_new RENAME TO aigc_tasks;

CREATE INDEX idx_tasks_status ON aigc_tasks(status);
CREATE INDEX idx_tasks_service ON aigc_tasks(service_id);
CREATE INDEX idx_tasks_pool ON aigc_tasks(pool_key);
CREATE INDEX idx_tasks_priority ON aigc_tasks(status, priority, created_at);

PRAGMA foreign_keys = ON;
```

---

## 9. 错误码

| 码 | 场景 |
|----|------|
| 907001 | 模型已存在（expected_blake3 命中 models 表） |
| 907002 | expected_blake3 格式错误（非 64 字符小写十六进制） |
| 907003 | target_path 父目录不存在且无法创建 |
| 907004 | Civitai URL 格式错误 |
| 907005 | 下载失败（HTTP 错误，RetryConfig 重试后耗尽） |
| 907006 | BLAKE3 校验失败（actual != expected） |
| 907007 | 下载超时（>5min） |
| 907008 | 目标盘空间不足（ENOSPC） |
| 907009 | aigc_tasks CHECK 约束未扩展（DB schema 早于 09 要求） |

---

## 10. Out of Scope

- **在线搜索主流程**（Phase 3 `GET /api/v1/models/civitai/search`）
- **HuggingFace / ModelScope 在线匹配**（Phase 3 评估）
- **实际 by-hash 实现**（仅占位 API，Phase 3 委派）
- **ComfyUI 工作流校验**（Phase 4 F-29）
- **跨平台元数据融合**（Phase 4 F-31）
- **批量下载**（每次只下 1 个）
- **下载队列 UI**（复用 03 任务队列页）
- **HTTP Range 引擎自实现**（复用 reqwest 现有能力）
- **网络盘下载**（01 资产管理负责）

---

## 11. 与 design v1.2.0-final 的对齐

| design 章节 | 引用 | 本 spec 体现 |
|------------|------|------------|
| §6.9 ModelDownload 流程 | reqwest + 流式 BLAKE3 | §3 Scenario 2 + §7 伪代码 |
| §6.2 元数据 by-hash | Phase 3 弱化 | §3 Scenario 7 + §6 by-hash API |
| §8 Capability 扩展 | ModelDownload variant | §7.1-7.2 enum 扩展 |
| §8.2 aigc_tasks CHECK 扩展 | 包含 model-download | §8 SQL migration |
| §8.3 ModelDownload params_json | 完整 schema | §6.1 Request Body |
| §8.4 result_json schema | 完整 schema | §6.3 Worker Result |
| §8.5 service_id = NULL | 不调 AI 端点 | I1 |
| §9.6 在线元数据 API | 3 个端点 | §6 API Contract |
| §11 Phase 2 F-18 | ModelDownload capability | Capability 范围 |
| §11 Phase 3 F-21 | by-hash 接入 | §3 Scenario 7 (占位) |
| §11 Phase 3 F-22 | 在线搜索 | Out of Scope |
| §12.1 风险 #5 | known-models 维护 | 不在本 spec（c5 消费） |
| §12.1 风险 #8 | by-hash 命中率 | Out of Scope + I5 幂等保护 |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-06 | 初始版本 — 03 扩展 + 下载提交 + Worker 流程 + by-hash 占位，10 BDD + 7 Invariants + 5 E2E + 9 错误码 |
