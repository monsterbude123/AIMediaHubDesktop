// ── DownloadService (T21 → T22-B) ──
//
// T21: 闭环 F mock 占位 — submit_download / submit_hash_download 返回本地 dl-uuid
// T22-B: 改为 INSERT aigc_tasks (capability='model-download', params_json=...)
//   - task_id 由 TaskService.insert_task 生成 (UUID v4)
//   - 实际 worker (ModelDownloadHandler) 在 T22-C 阶段实现
//   - 错误码: 907001 (空 url) / 907004 (非法 url) / 907005 (非法 hash) / 907006 (非法 algorithm)
//
// 路径规则 (T22-C 时实际下载会遵循): <root>/<model_type>/<base_model>/<filename>
//  root 来自 AppConfig.models.root_path

use crate::modules::task_queue::domain::capability::Capability;
use crate::modules::task_queue::services::task_service::TaskService;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadRequest {
    pub url: String,
    pub target_path: Option<String>,
}

/// T21: Hash 模式下载请求 (mock-first, 不调真实 Civitai API)
/// T22-B: 字段命名遵循 snake_case 与后端 API 契约一致
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HashDownloadRequest {
    /// 64 字符十六进制 (sha256 或 blake3)
    pub hash: String,
    /// "sha256" | "blake3"
    pub algorithm: String,
    pub target_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadResponse {
    pub task_id: String,
    pub module_kind: String, // "model"
    pub status: String,      // "pending"
    pub message: String,
}

/// T22-B: DownloadService 持有 TaskService Arc,接入 03-task-queue
pub struct DownloadService {
    task_service: Arc<TaskService>,
}

impl DownloadService {
    pub fn new(task_service: Arc<TaskService>) -> Self {
        Self { task_service }
    }

    /// T22-B: 提交 URL 模式下载任务
    /// 1) 校验 url 非空
    /// 2) INSERT aigc_tasks (capability='model-download', params_json={"mode":"url","url":"...","target_path":"..."})
    /// 3) 返回 task_id (UUID)
    pub async fn submit_download(
        &self,
        req: DownloadRequest,
    ) -> Result<DownloadResponse, String> {
        if req.url.is_empty() {
            return Err("url must not be empty (907001)".into());
        }

        let params_json = serde_json::json!({
            "mode": "url",
            "url": req.url,
            "target_path": req.target_path,
        })
        .to_string();

        let task_id = self
            .task_service
            .insert_task(Capability::ModelDownload, params_json, None, None)
            .await
            .map_err(|e| format!("insert_task failed: {e}"))?;

        Ok(DownloadResponse {
            task_id,
            module_kind: "model".to_string(),
            status: "pending".to_string(),
            message: "model download task queued (T22-B: enqueue only, worker pending T22-C)"
                .to_string(),
        })
    }

    /// T22-B: 提交 Hash 模式下载任务 (sha256 / blake3)
    /// 1) 校验 hash 非空
    /// 2) INSERT aigc_tasks (capability='model-download', params_json={"mode":"hash","hash":"...","algorithm":"...","target_path":"..."})
    /// 3) 返回 task_id (UUID)
    pub async fn submit_hash_download(
        &self,
        req: HashDownloadRequest,
    ) -> Result<DownloadResponse, String> {
        if req.hash.is_empty() {
            return Err("hash must not be empty (907005)".into());
        }
        if req.algorithm.is_empty() {
            return Err("algorithm must not be empty (907006)".into());
        }

        let params_json = serde_json::json!({
            "mode": "hash",
            "hash": req.hash,
            "algorithm": req.algorithm,
            "target_path": req.target_path,
        })
        .to_string();

        let task_id = self
            .task_service
            .insert_task(Capability::ModelDownload, params_json, None, None)
            .await
            .map_err(|e| format!("insert_task failed: {e}"))?;

        Ok(DownloadResponse {
            task_id,
            module_kind: "model".to_string(),
            status: "pending".to_string(),
            message: format!(
                "model download (hash) task queued: algorithm={}, hash={}... (T22-B: enqueue only)",
                req.algorithm,
                &req.hash.chars().take(12).collect::<String>()
            ),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::SqlitePool;

    async fn make_pool() -> SqlitePool {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
        pool
    }

    #[tokio::test]
    async fn submit_url_writes_aigc_task() {
        let pool = make_pool().await;
        let svc = Arc::new(TaskService::new(pool));
        let dl = DownloadService::new(svc.clone());
        let resp = dl
            .submit_download(DownloadRequest {
                url: "https://civitai.com/api/download/models/12345".to_string(),
                target_path: Some("/tmp/x".to_string()),
            })
            .await
            .expect("submit");

        // 1) task_id 是 UUID 格式
        assert!(
            uuid::Uuid::parse_str(&resp.task_id).is_ok(),
            "task_id should be a UUID, got: {}",
            resp.task_id
        );
        // 2) module_kind=model, status=pending
        assert_eq!(resp.module_kind, "model");
        assert_eq!(resp.status, "pending");

        // 3) aigc_tasks 里有这条, capability='model-download', params_json 含 url
        let task = svc.get_task(&resp.task_id).await.expect("get_task");
        assert_eq!(task.capability, "model-download");
        let params: serde_json::Value =
            serde_json::from_str(&task.params_json.unwrap()).expect("parse params_json");
        assert_eq!(params["mode"], "url");
        assert_eq!(params["url"], "https://civitai.com/api/download/models/12345");
    }

    #[tokio::test]
    async fn submit_hash_writes_aigc_task() {
        let pool = make_pool().await;
        let svc = Arc::new(TaskService::new(pool));
        let dl = DownloadService::new(svc.clone());
        let resp = dl
            .submit_hash_download(HashDownloadRequest {
                hash: "a".repeat(64),
                algorithm: "sha256".to_string(),
                target_path: Some("/tmp/y".to_string()),
            })
            .await
            .expect("submit");
        let task = svc.get_task(&resp.task_id).await.expect("get_task");
        assert_eq!(task.capability, "model-download");
        let params: serde_json::Value =
            serde_json::from_str(&task.params_json.unwrap()).expect("parse params_json");
        assert_eq!(params["mode"], "hash");
        assert_eq!(params["algorithm"], "sha256");
        assert_eq!(params["hash"], "a".repeat(64));
    }

    #[tokio::test]
    async fn submit_url_empty_returns_error() {
        let pool = make_pool().await;
        let svc = Arc::new(TaskService::new(pool));
        let dl = DownloadService::new(svc);
        let err = dl
            .submit_download(DownloadRequest {
                url: "".to_string(),
                target_path: None,
            })
            .await
            .expect_err("should fail");
        assert!(err.contains("907001"), "err: {err}");
    }

    #[tokio::test]
    async fn submit_hash_empty_returns_error() {
        let pool = make_pool().await;
        let svc = Arc::new(TaskService::new(pool));
        let dl = DownloadService::new(svc);
        let err = dl
            .submit_hash_download(HashDownloadRequest {
                hash: "".to_string(),
                algorithm: "sha256".to_string(),
                target_path: None,
            })
            .await
            .expect_err("should fail");
        assert!(err.contains("907005"), "err: {err}");
    }
}
