// ── ModelDownloadHandler (T22-C / T23-E) ──
//
// 实现 CapabilityHandler,处理 capability='model-download' 的任务
// 双模式:
//   1. url 模式: GET url → 流式下载 + 流式 hash → 原子 rename → INSERT models
//   2. hash 模式:
//      a) 本地命中 (DB 已有此 hash) → 直接 completed
//      b) 本地未命中 → Civitai 反查 by-hash → 取 downloadUrl → 委托 handle_url
//         (T23-E 替换原 phase 2 桩)
//
// 路径规则: <root>/<model_type>/<base_model>/<filename>
//   详细 sanitize 见 path.rs
//
// 错误码:
//   907003 blake3 mismatch
//   907005 hash lookup failed (Civitai 404 / HTTP error / parse error)
//   907006 unsupported algorithm
//   907010 sha256 mismatch
//   907011 invalid model_type
//   907012 file write failed
//   907013 file rename failed
//
// ponytail: 真实下载,不允许 mock | 触发条件: 永远

use crate::config::ModelsConfig;
use crate::modules::task_queue::domain::capability::Capability;
use crate::modules::task_queue::domain::task::AigcTask;
use crate::modules::task_queue::services::scheduler::{
    CapabilityHandler, TaskContext, TaskError, TaskResult,
};
use crate::modules::task_queue::services::sse_broadcaster::{SseBroadcaster, TaskEvent};
use async_trait::async_trait;
use futures::StreamExt;
use sha2::{Digest, Sha256};
use sqlx::{Row, SqlitePool};
use std::path::Path;
use std::sync::Arc;
use std::time::Instant;
use tokio::io::AsyncWriteExt;
use tokio::sync::Semaphore;
use tracing::{debug, error, info, warn};

use super::path;

// ═══════════════════════════════════════════════════════════════════
// Handler struct
// ═══════════════════════════════════════════════════════════════════

pub struct ModelDownloadHandler {
    pool: SqlitePool,
    config: Arc<ModelsConfig>,
    sse: Arc<SseBroadcaster>,
    http_client: reqwest::Client,
    /// 并发信号量: max_concurrent_downloads permits
    permits: Arc<Semaphore>,
}

impl ModelDownloadHandler {
    pub fn new(pool: SqlitePool, config: Arc<ModelsConfig>, sse: Arc<SseBroadcaster>) -> Self {
        let max = config.max_concurrent_downloads.max(1) as usize;
        Self {
            pool,
            config,
            sse,
            http_client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(3600))
                .connect_timeout(std::time::Duration::from_secs(30))
                .user_agent("AIGC-MediaHub/0.1")
                .build()
                .expect("reqwest client"),
            permits: Arc::new(Semaphore::new(max)),
        }
    }
}

#[async_trait]
impl CapabilityHandler for ModelDownloadHandler {
    fn capability(&self) -> Capability {
        Capability::ModelDownload
    }

    async fn handle(
        &self,
        task: AigcTask,
        _ctx: TaskContext,
    ) -> Result<TaskResult, TaskError> {
        info!(target: "model_download", task_id = %task.id, "handler dispatching task");

        // 0) 解析 params_json
        let params: serde_json::Value = serde_json::from_str(
            task.params_json.as_deref().unwrap_or("{}"),
        )
        .map_err(|e| TaskError::Handler(format!("parse params_json failed: {e}")))?;

        let mode = params["mode"]
            .as_str()
            .ok_or_else(|| TaskError::Handler("missing 'mode' in params_json".into()))?;

        // 1) 拿并发 permit (拿不到会 await,不抛错)
        let _permit = self
            .permits
            .clone()
            .acquire_owned()
            .await
            .map_err(|e| TaskError::Handler(format!("semaphore closed: {e}")))?;

        let result = match mode {
            "url" => self.handle_url(task.id.clone(), params).await,
            "hash" => self.handle_hash(task.id.clone(), params).await,
            other => Err(TaskError::Handler(format!(
                "unknown mode: '{other}', expected 'url'|'hash'"
            ))),
        };

        if let Err(ref e) = result {
            error!(target: "model_download", task_id = %task.id, error = %e, "handler failed");
        }

        result
    }
}

// ═══════════════════════════════════════════════════════════════════
// URL mode
// ═══════════════════════════════════════════════════════════════════

#[derive(Debug, Clone, serde::Deserialize)]
struct UrlParams {
    url: String,
    #[serde(default)]
    target_path: Option<String>,
    #[serde(default)]
    expected_blake3: String,
    #[serde(default)]
    expected_sha256: String,
    // T23-F: Civitai metadata (可选, hash 模式注入, URL 模式为 None)
    // 用于让 hash 下载的结果"见名知意" (file.name / model.type / baseModel)
    #[serde(default)]
    civitai_file_name: Option<String>,
    #[serde(default)]
    civitai_model_type: Option<String>,
    #[serde(default)]
    civitai_base_model: Option<String>,
}

impl ModelDownloadHandler {
    async fn handle_url(
        &self,
        task_id: String,
        params: serde_json::Value,
    ) -> Result<TaskResult, TaskError> {
        let p: UrlParams = serde_json::from_value(params)
            .map_err(|e| TaskError::Handler(format!("invalid url params: {e}")))?;

        info!(target: "model_download", task_id = %task_id, url = %p.url, "starting URL download");

        let start = Instant::now();

        // 1) 推 started
        self.publish_progress(&task_id, 0, 0, None, "starting download").await;

        // 2) 推断 model_type / base_model / filename
        //    T23-F: hash 模式注入 civitai_* metadata 时优先用, 让 file_path "见名知意"
        //    URL 模式 (无 metadata) 保持原行为 (infer_model_type + "unknown")
        let filename_from_url = p
            .url
            .rsplit('/')
            .next()
            .unwrap_or("model.safetensors")
            .split('?')
            .next()
            .unwrap_or("model.safetensors")
            .to_string();

        // T23-F: final_filename 优先级 — 用户显式 target_path > Civitai files[0].name > URL 末尾
        let final_filename = p
            .target_path
            .as_ref()
            .and_then(|t| std::path::Path::new(t).file_name().map(|f| f.to_string_lossy().to_string()))
            .or_else(|| p.civitai_file_name.clone().filter(|s| !s.is_empty()))
            .unwrap_or(filename_from_url);

        // T23-F: model_type 优先用 Civitai model.type (lowercase + 在 VALID_MODEL_TYPES 内)
        //   Civitai 返回大写 (如 "LORA"), 转小写后传给 generate_target_path
        //   不在支持列表 → fallback "checkpoint" + warn
        //   无 civitai metadata → infer_model_type(filename) (URL 模式原行为)
        //   注: KNOWN_MODEL_TYPES 是 path.rs VALID_MODEL_TYPES 的副本 (workers 不依赖 domain)
        const KNOWN_MODEL_TYPES: &[&str] = &[
            "checkpoint",
            "lora",
            "vae",
            "tts",
            "llm",
            "embedding",
            "upscaler",
            "controlnet",
            "ipadapter",
        ];
        let model_type = match p.civitai_model_type.as_deref() {
            Some(t) if !t.is_empty() => {
                let lower = t.to_lowercase();
                if KNOWN_MODEL_TYPES.contains(&lower.as_str()) {
                    lower
                } else {
                    warn!(
                        target: "model_download",
                        civitai_type = %t,
                        "Civitai model_type not in valid list, falling back to 'checkpoint'"
                    );
                    "checkpoint".to_string()
                }
            }
            _ => infer_model_type(&final_filename).to_string(),
        };

        // T23-F: base_model 优先用 Civitai baseModel (lowercase + whitespace→_)
        //   传给 generate_target_path 时, path::sanitize_base_model 还会处理 dot→_
        //   如 "Anima" → "anima"; "SDXL 1.0" → "sdxl_1.0" → (sanitize_base_model) → "sdxl_1_0"
        let base_model = match p.civitai_base_model.as_deref() {
            Some(s) if !s.is_empty() => {
                s.to_lowercase()
                    .chars()
                    .map(|c| if c.is_whitespace() { '_' } else { c })
                    .collect::<String>()
            }
            _ => "unknown".to_string(),
        };

        // 3) 生成 target_path (validate)
        let target_path = path::generate_target_path(
            &self.config.root_path,
            &model_type,
            &base_model,
            &final_filename,
        )
        .map_err(|e| TaskError::Handler(format!("generate target_path failed: {e}")))?;

        // 4) 预检查: 文件已存在 + DB 有记录 → 直接返回（避免浪费带宽重复下载）
        let file_path_str = target_path.to_string_lossy().to_string();
        if target_path.exists() {
            if let Some(existing) = self.lookup_model_by_path(&file_path_str).await {
                info!(target: "model_download", task_id = %task_id, model_id = existing.0, file_path = %file_path_str, "file already exists, skipping download");
                let result = serde_json::json!({
                    "model_id": existing.0,
                    "file_path": file_path_str,
                    "file_name": final_filename,
                    "file_size": existing.1,
                    "blake3_hash": existing.2,
                    "sha256_hash": existing.3,
                    "model_type": model_type,
                    "model_family": base_model,
                    "framework": infer_framework(&final_filename),
                    "duration_ms": 0,
                    "match": "already_exists",
                });
                self.publish_completed(
                    &task_id,
                    existing.0,
                    &target_path,
                    &existing.2.unwrap_or_default(),
                    &existing.3.unwrap_or_default(),
                    existing.1.unwrap_or(0),
                    0,
                )
                .await;
                return Ok(TaskResult {
                    result_json: Some(result.to_string()),
                    message: Some(format!("file already exists: model_id={}", existing.0)),
                });
            }
            // 文件存在但 DB 无记录（脏状态）→ 删除原文件后重新下载
            warn!(target: "model_download", task_id = %task_id, file_path = %file_path_str, "file exists but no DB record, removing and re-downloading");
            let _ = std::fs::remove_file(&target_path);
        }

        // 5) 准备父目录
        if let Some(parent) = target_path.parent() {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|e| TaskError::Handler(format!("create_dir_all failed (907012): {e}")))?;
        }

        // 6) 下载 + 流式 hash
        let tmp_path = {
            let mut p = target_path.clone();
            let mut name = p
                .file_name()
                .map(|f| f.to_string_lossy().to_string())
                .unwrap_or_else(|| "model".to_string());
            name.push_str(".tmp");
            p.set_file_name(name);
            p
        };

        let dl = self
            .stream_download(&task_id, &p.url, &tmp_path, p.expected_blake3.as_str(), p.expected_sha256.as_str())
            .await
            .map_err(|e| {
                // 清理 .tmp
                let _ = std::fs::remove_file(&tmp_path);
                e
            })?;

        // 7) 原子 rename（预检查已处理文件存在情况，此处理论上不会冲突，但保留竞态保护）
        if target_path.exists() {
            let _ = std::fs::remove_file(&tmp_path);
            return Err(TaskError::Handler(format!(
                "target_path already exists (race condition): {target_path:?} (907013)"
            )));
        }
        debug!(target: "model_download", tmp = ?tmp_path, target = ?target_path, "atomic rename");
        std::fs::rename(&tmp_path, &target_path).map_err(|e| {
            let _ = std::fs::remove_file(&tmp_path);
            TaskError::Handler(format!(
                "rename .tmp -> target_path failed: {e} (907013)"
            ))
        })?;

        // 7) INSERT models
        let model_id = self
            .insert_model(
                &target_path,
                &final_filename,
                dl.file_size,
                &model_type,
                &base_model,
                &dl.blake3,
                &dl.sha256,
            )
            .await
            .map_err(|e| TaskError::Handler(format!("insert_model failed: {e}")))?;

        let duration_ms = start.elapsed().as_millis() as i64;

        info!(target: "model_download", task_id = %task_id, duration_ms = duration_ms, bytes = dl.file_size, "download complete");

        // 8) SSE Completed
        self.publish_completed(
            &task_id,
            model_id,
            &target_path,
            &dl.blake3,
            &dl.sha256,
            dl.file_size,
            duration_ms,
        )
        .await;

        // 9) 返回 TaskResult
        let result = serde_json::json!({
            "model_id": model_id,
            "file_path": target_path.to_string_lossy().to_string(),
            "file_name": final_filename,
            "file_size": dl.file_size,
            "blake3_hash": dl.blake3,
            "sha256_hash": dl.sha256,
            "hash_algorithm": "blake3",
            "model_type": model_type,
            "model_family": base_model,
            "framework": infer_framework(&final_filename),
            "duration_ms": duration_ms,
        });
        Ok(TaskResult {
            result_json: Some(result.to_string()),
            message: Some(format!(
                "downloaded {} ({} bytes) in {}ms",
                final_filename, dl.file_size, duration_ms
            )),
        })
    }

    /// 流式下载 + 流式 hash 校验
    /// 返回 (file_size, blake3, sha256) hex
    async fn stream_download(
        &self,
        task_id: &str,
        url: &str,
        tmp_path: &Path,
        expected_blake3: &str,
        expected_sha256: &str,
    ) -> Result<DownloadResult, TaskError> {
        debug!(target: "model_download", url = %url, "sending HTTP GET");
        let resp = self
            .http_client
            .get(url)
            .send()
            .await
            .map_err(|e| TaskError::Handler(format!("HTTP send failed: {e}")))?;

        let status = resp.status();
        debug!(target: "model_download", status = %status.as_u16(), "got HTTP response");
        if !status.is_success() {
            return Err(TaskError::Handler(format!(
                "HTTP {} for {url}",
                status.as_u16()
            )));
        }

        let total_bytes = resp.content_length().unwrap_or(0) as i64;
        let mut stream = resp.bytes_stream();
        let mut file = tokio::fs::File::create(tmp_path)
            .await
            .map_err(|e| TaskError::Handler(format!("create tmp file failed: {e} (907012)")))?;

        let mut hasher_blake3 = blake3::Hasher::new();
        let mut hasher_sha2 = Sha256::new();
        let mut downloaded: i64 = 0;
        let mut last_publish: i64 = 0;
        let publish_interval: i64 = 64 * 1024; // 每 64KB 推一次
        // 进度日志: 每 25% bucket 推一次 (0/25/50/75); 100% 由 handle_url 的 success log 推
        let mut last_pct_log: i64 = 0;

        while let Some(chunk_res) = stream.next().await {
            let chunk = chunk_res
                .map_err(|e| TaskError::Handler(format!("stream chunk error: {e}")))?;
            file.write_all(&chunk)
                .await
                .map_err(|e| TaskError::Handler(format!("write chunk failed: {e} (907012)")))?;
            hasher_blake3.update(&chunk);
            hasher_sha2.update(&chunk);
            downloaded += chunk.len() as i64;

            if downloaded - last_publish >= publish_interval {
                self.publish_progress(task_id, downloaded, total_bytes, None, "downloading")
                    .await;
                last_publish = downloaded;
            }

            // 25% 进度点 info!
            if total_bytes > 0 {
                let cur_pct = (downloaded * 100 / total_bytes) as i64;
                if cur_pct < 100 && cur_pct / 25 > last_pct_log / 25 {
                    info!(target: "model_download", task_id = %task_id, progress_pct = cur_pct, bytes_written = downloaded, "downloading");
                    last_pct_log = cur_pct;
                }
            }
        }
        file.flush()
            .await
            .map_err(|e| TaskError::Handler(format!("flush tmp file failed: {e} (907012)")))?;
        drop(file);

        let blake3_hex = hasher_blake3.finalize().to_hex().to_string();
        let sha256_hex = format!("{:x}", hasher_sha2.finalize());

        // 终态 hash 校验 (大小写不敏感: Civitai 返回大写, blake3::Hasher::to_hex() 输出小写)
        let blake3_cmp = expected_blake3.eq_ignore_ascii_case(&blake3_hex);
        let sha256_cmp = expected_sha256.eq_ignore_ascii_case(&sha256_hex);
        debug!(
            target: "model_download",
            blake3_checked = !expected_blake3.is_empty(),
            blake3_ok = expected_blake3.is_empty() || blake3_cmp,
            "blake3 verify"
        );
        if !expected_blake3.is_empty() && !blake3_cmp {
            return Err(TaskError::Handler(format!(
                "blake3 mismatch: expected={expected_blake3}, got={blake3_hex} (907003)"
            )));
        }
        debug!(
            target: "model_download",
            sha256_checked = !expected_sha256.is_empty(),
            sha256_ok = expected_sha256.is_empty() || sha256_cmp,
            "sha256 verify"
        );
        if !expected_sha256.is_empty() && !sha256_cmp {
            return Err(TaskError::Handler(format!(
                "sha256 mismatch: expected={expected_sha256}, got={sha256_hex} (907010)"
            )));
        }

        Ok(DownloadResult {
            file_size: downloaded,
            blake3: blake3_hex,
            sha256: sha256_hex,
        })
    }

    /// INSERT INTO models (T22-C: source='civitai_download', lifecycle_state='scanned')
    /// D-3 放宽 (migration 020): blake3 + sha256 双列并存
    async fn insert_model(
        &self,
        target_path: &Path,
        filename: &str,
        file_size: i64,
        model_type: &str,
        base_model: &str,
        blake3: &str,
        sha256: &str,
    ) -> Result<i64, String> {
        let file_path_str = target_path.to_string_lossy().to_string();
        let framework = infer_framework(filename);
        let name = filename.to_string();

        sqlx::query(
            "INSERT INTO models (name, file_path, file_size, model_type, model_family, framework, \
                                 blake3_hash, sha256_hash, hash_algorithm, hash_computed_at, source, storage, \
                                 lifecycle_state, last_scanned_at, created_at, updated_at) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'blake3', datetime('now'), 'civitai_download', 'hot', \
                     'scanned', datetime('now'), datetime('now'), datetime('now'))",
        )
        .bind(&name)
        .bind(&file_path_str)
        .bind(file_size)
        .bind(model_type)
        .bind(base_model)
        .bind(&framework)
        .bind(blake3)
        .bind(sha256)
        .execute(&self.pool)
        .await
        .map_err(|e| format!("INSERT models failed: {e}"))?;

        // 取回新行 id (按 file_path 唯一,刚 INSERT 的行 id 最大)
        let row = sqlx::query("SELECT id FROM models WHERE file_path = ? ORDER BY id DESC LIMIT 1")
            .bind(&file_path_str)
            .fetch_one(&self.pool)
            .await
            .map_err(|e| format!("SELECT id failed: {e}"))?;
        let id: i64 = row.try_get("id").map_err(|e| format!("id type: {e}"))?;
        Ok(id)
    }

    /// 按 file_path 查询已存在的模型记录
    /// 返回 (id, file_size, blake3_hash, sha256_hash)
    async fn lookup_model_by_path(
        &self,
        file_path: &str,
    ) -> Option<(i64, Option<i64>, Option<String>, Option<String>)> {
        sqlx::query_as(
            "SELECT id, file_size, blake3_hash, sha256_hash FROM models WHERE file_path = ? LIMIT 1",
        )
        .bind(file_path)
        .fetch_optional(&self.pool)
        .await
        .ok()
        .flatten()
    }

    async fn publish_progress(
        &self,
        task_id: &str,
        downloaded: i64,
        total: i64,
        percent: Option<f64>,
        message: &str,
    ) {
        let pct = percent.unwrap_or_else(|| {
            if total > 0 {
                (downloaded as f64 / total as f64) * 100.0
            } else {
                0.0
            }
        });
        let data = serde_json::json!({
            "downloaded_bytes": downloaded,
            "total_bytes": total,
            "percent": pct,
        });
        self.sse
            .publish(
                task_id,
                TaskEvent {
                    task_id: task_id.to_string(),
                    kind: "progress".to_string(),
                    percent: Some(pct),
                    message: Some(message.to_string()),
                    data_json: Some(data.to_string()),
                    ..Default::default()
                },
            )
            .await;
    }

    async fn publish_completed(
        &self,
        task_id: &str,
        model_id: i64,
        file_path: &Path,
        blake3: &str,
        sha256: &str,
        file_size: i64,
        duration_ms: i64,
    ) {
        let data = serde_json::json!({
            "model_id": model_id,
            "file_path": file_path.to_string_lossy().to_string(),
            "blake3_hash": blake3,
            "sha256_hash": sha256,
            "file_size": file_size,
            "duration_ms": duration_ms,
        });
        self.sse
            .publish(
                task_id,
                TaskEvent {
                    task_id: task_id.to_string(),
                    kind: "completed".to_string(),
                    percent: Some(100.0),
                    message: Some(format!("completed in {duration_ms}ms")),
                    data_json: Some(data.to_string()),
                    ..Default::default()
                },
            )
            .await;
    }
}

struct DownloadResult {
    file_size: i64,
    blake3: String,
    sha256: String,
}

// ═══════════════════════════════════════════════════════════════════
// Hash mode (T23-E: 真实 Civitai 反查 + 委托 handle_url)
// ═══════════════════════════════════════════════════════════════════

impl ModelDownloadHandler {
    async fn handle_hash(
        &self,
        task_id: String,
        params: serde_json::Value,
    ) -> Result<TaskResult, TaskError> {
        info!(target: "model_download", task_id = %task_id, "starting hash download");

        let hash = params["hash"]
            .as_str()
            .ok_or_else(|| TaskError::Handler("missing 'hash' in params".into()))?
            .trim()
            .to_string();
        let algorithm = params["algorithm"]
            .as_str()
            .unwrap_or("blake3")
            .to_string();

        if hash.is_empty() {
            return Err(TaskError::Handler(
                "hash is empty (907005)".into(),
            ));
        }

        // 本地命中查询
        let col = match algorithm.as_str() {
            "blake3" => "blake3_hash",
            "sha256" => "sha256_hash",
            other => {
                return Err(TaskError::Handler(format!(
                    "unsupported algorithm: '{other}' (907006)"
                )))
            }
        };

        let sql = format!(
            "SELECT id, name, file_path, file_size, blake3_hash, sha256_hash, model_type, model_family, framework, source, lifecycle_state \
             FROM models WHERE {col} = ? LIMIT 1"
        );
        let row: Option<(
            i64,
            String,
            String,
            Option<i64>,
            Option<String>,
            Option<String>,
            Option<String>,
            Option<String>,
            Option<String>,
            Option<String>,
            Option<String>,
        )> = sqlx::query_as(&sql)
            .bind(&hash)
            .fetch_optional(&self.pool)
            .await
            .map_err(|e| TaskError::Handler(format!("local hash lookup failed: {e}")))?;

        if let Some((
            id,
            name,
            file_path,
            file_size,
            blake3,
            sha256,
            model_type,
            model_family,
            framework,
            source,
            lifecycle,
        )) = row
        {
            // 本地命中 → 直接 Completed
            info!(target: "model_download", task_id = %task_id, model_id = id, "local hash hit, skipping download");
            let result = serde_json::json!({
                "model_id": id,
                "name": name,
                "file_path": file_path,
                "file_size": file_size.unwrap_or(0),
                "blake3_hash": blake3,
                "sha256_hash": sha256,
                "model_type": model_type,
                "model_family": model_family,
                "framework": framework,
                "source": source,
                "lifecycle_state": lifecycle,
                "match": "local_hit",
                "algorithm": algorithm,
            });
            self.publish_completed_hash(&task_id, id, &file_path).await;
            return Ok(TaskResult {
                result_json: Some(result.to_string()),
                message: Some(format!("local hit: model_id={id}")),
            });
        }

        // ── T23-E: 本地未命中 → Civitai by-hash 反查 ──
        // civitai_base_url 从 params 读 (默认 https://civitai.com), 允许测试/镜像覆盖.
        // civitai_api_key 从 params 读 (可选), 拼到 download URL ?token=xxx.
        let civitai_base_url = params["civitai_base_url"]
            .as_str()
            .unwrap_or("https://civitai.com")
            .trim_end_matches('/')
            .to_string();
        let api_key = params["civitai_api_key"]
            .as_str()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let target_path = params["target_path"]
            .as_str()
            .map(|s| s.to_string());

        info!(target: "model_download", task_id = %task_id, hash = %hash, algorithm = %algorithm, base = %civitai_base_url, "local miss, looking up hash on Civitai");

        // Step 1: 反查 Civitai
        let lookup_url = format!("{civitai_base_url}/api/v1/model-versions/by-hash/{hash}");
        let resp = match self.http_client.get(&lookup_url).send().await {
            Ok(r) => r,
            Err(e) => {
                warn!(target: "model_download", task_id = %task_id, error = %e, "Civitai hash lookup HTTP failed");
                return Err(TaskError::Handler(format!(
                    "Civitai hash lookup HTTP failed: {e} (907005)"
                )));
            }
        };

        let status = resp.status();
        if status == reqwest::StatusCode::NOT_FOUND {
            warn!(target: "model_download", task_id = %task_id, hash = %hash, "hash not found on Civitai (404)");
            return Err(TaskError::Handler(format!(
                "hash not found on Civitai (404): {hash} (907005)"
            )));
        }
        if !status.is_success() {
            warn!(target: "model_download", task_id = %task_id, status = %status.as_u16(), "Civitai hash lookup non-success HTTP");
            return Err(TaskError::Handler(format!(
                "Civitai hash lookup HTTP {status} (907005)"
            )));
        }

        // 解析 Civitai version JSON
        // T23-F: 扩展字段以提取 file.name / model.type / baseModel,
        //        让 hash 下载的结果"见名知意" (不再用 hash 当 filename, 不再默认 checkpoint/unknown).
        #[derive(serde::Deserialize)]
        struct CivitaiVersion {
            id: i64,
            #[allow(dead_code)]
            #[serde(default)]
            model_id: Option<i64>,
            #[allow(dead_code)]
            #[serde(default)]
            name: Option<String>,
            #[serde(default, rename = "baseModel")]
            base_model: Option<String>,
            #[serde(default)]
            model: Option<CivitaiModel>,
            #[serde(default)]
            files: Vec<CivitaiFile>,
        }
        #[derive(serde::Deserialize)]
        struct CivitaiModel {
            #[allow(dead_code)]
            #[serde(default)]
            name: Option<String>,
            #[serde(default, rename = "type")]
            type_: Option<String>,
        }
        #[derive(serde::Deserialize)]
        struct CivitaiFile {
            #[serde(default)]
            url: String,
            #[serde(default)]
            name: Option<String>,
            #[serde(default, rename = "downloadUrl")]
            download_url: Option<String>,
        }

        let version: CivitaiVersion = match resp.json().await {
            Ok(v) => v,
            Err(e) => {
                warn!(target: "model_download", task_id = %task_id, error = %e, "parse Civitai version JSON failed");
                return Err(TaskError::Handler(format!(
                    "parse Civitai version JSON failed: {e} (907005)"
                )));
            }
        };

        info!(target: "model_download", task_id = %task_id, version_id = version.id, "Civitai lookup success");

        // 取第一个 file (T23-F: 优先用 downloadUrl, fallback 到 url, 再 fallback 到 /api/download/models/{id})
        let first_file = version.files.first();
        let mut download_url = first_file
            .and_then(|f| f.download_url.clone())
            .filter(|u| !u.is_empty())
            .or_else(|| {
                first_file.and_then(|f| {
                    if !f.url.is_empty() {
                        Some(f.url.clone())
                    } else {
                        None
                    }
                })
            })
            .unwrap_or_else(|| format!("{civitai_base_url}/api/download/models/{}", version.id));

        if download_url.is_empty() {
            return Err(TaskError::Handler(
                "no download URL available from Civitai (907005)".into(),
            ));
        }

        // T23-F: 提取 Civitai metadata (file.name / model.type / baseModel)
        // 传给 handle_url 用于生成"见名知意"的 file_path
        let civitai_file_name = first_file
            .and_then(|f| f.name.clone())
            .filter(|s| !s.is_empty());
        let civitai_model_type = version
            .model
            .as_ref()
            .and_then(|m| m.type_.clone())
            .filter(|s| !s.is_empty());
        let civitai_base_model = version
            .base_model
            .clone()
            .filter(|s| !s.is_empty());

        if civitai_file_name.is_some() || civitai_model_type.is_some() || civitai_base_model.is_some() {
            debug!(
                target: "model_download",
                task_id = %task_id,
                civitai_file_name = ?civitai_file_name,
                civitai_model_type = ?civitai_model_type,
                civitai_base_model = ?civitai_base_model,
                "extracted Civitai metadata for naming"
            );
        }

        // 拼接 api_key token (如提供)
        if let Some(k) = &api_key {
            download_url = append_query_param(&download_url, "token", k);
        }

        info!(target: "model_download", task_id = %task_id, url = %download_url, "switching to URL download from Civitai-resolved URL");

        // Step 2: 委托 handle_url 下载
        // hash 校验: 把 hash 作为 expected_blake3/expected_sha256 传给 handle_url, 下载完自动校验
        // T23-F: 同时注入 Civitai metadata, 让 handle_url 生成"见名知意"的 file_path
        let url_params = serde_json::json!({
            "url": download_url,
            "target_path": target_path,
            "expected_blake3": if algorithm == "blake3" { hash.clone() } else { String::new() },
            "expected_sha256": if algorithm == "sha256" { hash.clone() } else { String::new() },
            "civitai_file_name": civitai_file_name,
            "civitai_model_type": civitai_model_type,
            "civitai_base_model": civitai_base_model,
        });

        self.handle_url(task_id, url_params).await
    }

    async fn publish_completed_hash(&self, task_id: &str, model_id: i64, file_path: &str) {
        let data = serde_json::json!({
            "model_id": model_id,
            "file_path": file_path,
            "match": "local_hit",
        });
        self.sse
            .publish(
                task_id,
                TaskEvent {
                    task_id: task_id.to_string(),
                    kind: "completed".to_string(),
                    percent: Some(100.0),
                    message: Some(format!("local hit: model_id={model_id}")),
                    data_json: Some(data.to_string()),
                    ..Default::default()
                },
            )
            .await;
    }
}

/// 把 query param 追加到 url 上 (处理已有 ? 的情况)
fn append_query_param(url: &str, key: &str, value: &str) -> String {
    let sep = if url.contains('?') { '&' } else { '?' };
    format!("{url}{sep}{key}={value}")
}

// ═══════════════════════════════════════════════════════════════════
// Inference helpers
// ═══════════════════════════════════════════════════════════════════

/// 从 filename 推断 model_type (D-11)
/// 规则: lora/LoRA → lora; VAE/vae → vae; 其它 → checkpoint
fn infer_model_type(filename: &str) -> String {
    let lower = filename.to_lowercase();
    if lower.contains("lora") {
        "lora".to_string()
    } else if lower.contains("vae") {
        "vae".to_string()
    } else if lower.contains("controlnet") {
        "controlnet".to_string()
    } else if lower.contains("embedding") || lower.contains("textual") {
        "embedding".to_string()
    } else if lower.contains("upscale") {
        "upscaler".to_string()
    } else if lower.contains("ipadapter") || lower.contains("ip-adapter") {
        "ipadapter".to_string()
    } else {
        "checkpoint".to_string()
    }
}

/// 从 filename 推断 framework
fn infer_framework(filename: &str) -> String {
    let lower = filename.to_lowercase();
    if lower.ends_with(".safetensors") {
        "safetensors".to_string()
    } else if lower.ends_with(".ckpt") {
        "ckpt".to_string()
    } else if lower.ends_with(".pt") || lower.ends_with(".pth") {
        "pt".to_string()
    } else if lower.ends_with(".gguf") {
        "gguf".to_string()
    } else if lower.ends_with(".bin") {
        "bin".to_string()
    } else if lower.ends_with(".onnx") {
        "onnx".to_string()
    } else {
        "other".to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_infer_model_type() {
        assert_eq!(infer_model_type("foo_lora.safetensors"), "lora");
        assert_eq!(infer_model_type("foo.vae.pt"), "vae");
        assert_eq!(infer_model_type("controlnet_v1.safetensors"), "controlnet");
        assert_eq!(infer_model_type("textual_inversion.safetensors"), "embedding");
        assert_eq!(infer_model_type("upscale_2x.safetensors"), "upscaler");
        assert_eq!(infer_model_type("ip-adapter.safetensors"), "ipadapter");
        assert_eq!(infer_model_type("model.safetensors"), "checkpoint");
    }

    #[test]
    fn test_infer_framework() {
        assert_eq!(infer_framework("model.safetensors"), "safetensors");
        assert_eq!(infer_framework("model.ckpt"), "ckpt");
        assert_eq!(infer_framework("model.pt"), "pt");
        assert_eq!(infer_framework("model.gguf"), "gguf");
        assert_eq!(infer_framework("model.bin"), "bin");
        assert_eq!(infer_framework("model.onnx"), "onnx");
        assert_eq!(infer_framework("model"), "other");
    }
}
