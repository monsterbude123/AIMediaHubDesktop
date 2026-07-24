// ── TaskService (T22-A) ──
//
// CRUD + 状态机 + CAS claim
// 严格遵循 docs/modules/03-task-queue.md §3 状态机:
//   pending     → processing | cancelled
//   processing  → completed | failed | cancelled
//   failed      → pending (retry)

use crate::modules::task_queue::domain::capability::Capability;
use crate::modules::task_queue::domain::task::{AigcTask, TaskStatus};
use crate::modules::task_queue::services::sse_broadcaster::{SseBroadcaster, TaskEvent};
use chrono::Utc;
use sqlx::SqlitePool;
use std::sync::Arc;
use thiserror::Error;
use uuid::Uuid;

#[derive(Debug, Error)]
pub enum TaskServiceError {
    #[error("database error: {0}")]
    Db(#[from] sqlx::Error),
    #[error("invalid capability: {0}")]
    InvalidCapability(String),
    #[error("task not found: {0}")]
    NotFound(String),
    #[error("invalid state transition: {0} -> {1}")]
    InvalidTransition(String, String),
    #[error("retry exhausted (retry_count={0} >= max_retries)")]
    RetryExhausted(u32),
}

impl TaskServiceError {
    pub fn http_status(&self) -> u16 {
        match self {
            Self::Db(_) => 500,
            Self::InvalidCapability(_) => 400,
            Self::NotFound(_) => 404,
            Self::InvalidTransition(_, _) => 409,
            Self::RetryExhausted(_) => 409,
        }
    }
}

#[derive(Debug, Default, Clone)]
pub struct TaskFilter {
    pub status: Option<String>,
    pub capability: Option<String>,
    pub pool_key: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Clone)]
pub struct TaskService {
    pool: SqlitePool,
    sse: Option<Arc<SseBroadcaster>>,
}

impl TaskService {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool, sse: None }
    }

    pub fn with_sse_broadcaster(mut self, sse: Arc<SseBroadcaster>) -> Self {
        self.sse = Some(sse);
        self
    }

    pub fn pool(&self) -> &SqlitePool {
        &self.pool
    }

    /// 插入新任务
    /// 返回 task_id (UUID)
    /// T23-A: 同时 publish 到 global channel (kind="created")
    /// T23-C: publish 改用 build_event 携带 capability/status/created_at/params_json
    pub async fn insert_task(
        &self,
        capability: Capability,
        params_json: String,
        pool_key: Option<String>,
        priority: Option<i64>,
    ) -> Result<String, TaskServiceError> {
        let id = Uuid::new_v4().to_string();
        let pk = pool_key.unwrap_or_else(|| "default".to_string());
        let prio = priority.unwrap_or(0);

        sqlx::query(
            "INSERT INTO aigc_tasks \
             (id, capability, params_json, status, priority, pool_key, source, max_retries) \
             VALUES (?, ?, ?, 'pending', ?, ?, 'manual', 3)",
        )
        .bind(&id)
        .bind(capability.as_str())
        .bind(&params_json)
        .bind(prio)
        .bind(&pk)
        .execute(&self.pool)
        .await?;

        // T23-C: 用 build_event 构造全字段事件 (capability/status/created_at/params_json)
        if let Some(sse) = &self.sse {
            sse.publish_global(self.build_event(&id, "created").await);
        }

        Ok(id)
    }

    /// 构造一个全字段 TaskEvent (供全平台 SSE 消费者)
    /// T23-C: 内部用 get_task 取最新 DB 状态,带上 capability/status/error_message/
    ///        created_at/started_at/completed_at/params_json(对象)/progress/pool_key/
    ///        priority/source 等前端 useAigcTaskStream 期望的字段
    /// 注: 不做 publish,仅构造事件;调用方自己 publish_global
    pub async fn build_event(&self, id: &str, kind: &str) -> TaskEvent {
        // 用 get_task 拿最新 DB 状态 (失败时降级返回最小事件)
        match self.get_task(id).await {
            Ok(t) => {
                // 解析 params_json 字符串 → Value 对象 (前端期望对象,非字符串)
                let params_value: Option<serde_json::Value> = t
                    .params_json
                    .as_ref()
                    .and_then(|s| serde_json::from_str(s).ok());
                // 进度: 优先用 t.progress (0.0~100.0)
                let progress = Some(t.progress);
                TaskEvent {
                    task_id: t.id,
                    kind: kind.to_string(),
                    percent: Some(t.progress), // 保留旧字段名 (向后兼容)
                    message: t.error.clone(),
                    data_json: None, // 不再用此字段 (建议改用 params_json)
                    retry_count: Some(t.retry_count),
                    capability: Some(t.capability),
                    status: Some(t.status),
                    error_message: t.error,
                    created_at: Some(t.created_at),
                    started_at: t.started_at,
                    completed_at: t.completed_at,
                    params_json: params_value,
                    progress,
                    pool_key: Some(t.pool_key),
                    priority: Some(t.priority),
                    source: Some(t.source),
                }
            }
            Err(_) => {
                // 任务已被删除/查询失败 — 返回最小可识别事件
                TaskEvent {
                    task_id: id.to_string(),
                    kind: kind.to_string(),
                    ..Default::default()
                }
            }
        }
    }

    /// 按 ID 查询任务
    pub async fn get_task(&self, id: &str) -> Result<AigcTask, TaskServiceError> {
        let task: Option<AigcTask> = sqlx::query_as::<_, AigcTask>(
            "SELECT id, capability, service_id, model_id, prompt, params_json, status, \
                    progress, result_json, error, pool_key, queue_position, abort_signal_id, \
                    metrics_json, source, retry_count, max_retries, priority, \
                    created_at, started_at, completed_at \
             FROM aigc_tasks WHERE id = ?",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;

        task.ok_or_else(|| TaskServiceError::NotFound(id.to_string()))
    }

    /// 按过滤条件查询
    pub async fn list_tasks(
        &self,
        filter: TaskFilter,
    ) -> Result<Vec<AigcTask>, TaskServiceError> {
        let mut sql = String::from(
            "SELECT id, capability, service_id, model_id, prompt, params_json, status, \
                    progress, result_json, error, pool_key, queue_position, abort_signal_id, \
                    metrics_json, source, retry_count, max_retries, priority, \
                    created_at, started_at, completed_at \
             FROM aigc_tasks WHERE 1=1",
        );
        if filter.status.is_some() {
            sql.push_str(" AND status = ?");
        }
        if filter.capability.is_some() {
            sql.push_str(" AND capability = ?");
        }
        if filter.pool_key.is_some() {
            sql.push_str(" AND pool_key = ?");
        }
        sql.push_str(" ORDER BY priority DESC, created_at ASC");
        let limit = filter.limit.unwrap_or(100).clamp(1, 500);
        let offset = filter.offset.unwrap_or(0).max(0);
        sql.push_str(&format!(" LIMIT {} OFFSET {}", limit, offset));

        let mut q = sqlx::query_as::<_, AigcTask>(&sql);
        if let Some(s) = &filter.status {
            q = q.bind(s);
        }
        if let Some(c) = &filter.capability {
            q = q.bind(c);
        }
        if let Some(p) = &filter.pool_key {
            q = q.bind(p);
        }
        let rows = q.fetch_all(&self.pool).await?;
        Ok(rows)
    }

    /// CAS claim: pending → processing
    /// 返回是否成功(影响行数 == 1)
    /// T23-A: claim 成功时 publish 到 global channel (kind="started")
    /// T23-C: publish 改用 build_event 携带全字段
    pub async fn claim_task(&self, id: &str) -> Result<bool, TaskServiceError> {
        let result = sqlx::query(
            "UPDATE aigc_tasks SET status = 'processing', started_at = datetime('now') \
             WHERE id = ? AND status = 'pending'",
        )
        .bind(id)
        .execute(&self.pool)
        .await?;
        let ok = result.rows_affected() == 1;
        if ok {
            if let Some(sse) = &self.sse {
                sse.publish_global(self.build_event(id, "started").await);
            }
        }
        Ok(ok)
    }

    /// 通用 status 更新 + 终态自动填 completed_at
    /// 内部使用,不做状态机校验(供 handler 用)
    /// T23-C: per-task publish 保留旧字段 (向后兼容),global publish 改用 build_event
    pub async fn update_status(
        &self,
        id: &str,
        new_status: TaskStatus,
        error: Option<String>,
        result_json: Option<String>,
    ) -> Result<(), TaskServiceError> {
        let now = Utc::now().to_rfc3339();
        let completed = new_status.is_terminal();
        if completed {
            sqlx::query(
                "UPDATE aigc_tasks SET status = ?, error = COALESCE(?, error), \
                 result_json = COALESCE(?, result_json), completed_at = ? \
                 WHERE id = ?",
            )
            .bind(new_status.as_str())
            .bind(&error)
            .bind(&result_json)
            .bind(&now)
            .bind(id)
            .execute(&self.pool)
            .await?;
        } else {
            sqlx::query(
                "UPDATE aigc_tasks SET status = ?, error = COALESCE(?, error), \
                 result_json = COALESCE(?, result_json) WHERE id = ?",
            )
            .bind(new_status.as_str())
            .bind(&error)
            .bind(&result_json)
            .bind(id)
            .execute(&self.pool)
            .await?;
        }

        // 广播 SSE — per-task (T22-A 旧字段,保留向后兼容)
        let kind = match new_status {
            TaskStatus::Processing => "started",
            TaskStatus::Completed => "completed",
            TaskStatus::Failed => "failed",
            TaskStatus::Cancelled => "cancelled",
            TaskStatus::Pending => "pending",
        };
        let per_task_event = TaskEvent {
            task_id: id.to_string(),
            kind: kind.to_string(),
            percent: if new_status == TaskStatus::Completed {
                Some(100.0)
            } else {
                None
            },
            message: error.clone(),
            data_json: result_json.clone(),
            ..Default::default()
        };
        if let Some(sse) = &self.sse {
            sse.publish(id, per_task_event).await;
            // T23-C: 全平台事件改用 build_event (带全字段)
            sse.publish_global(self.build_event(id, kind).await);
        }

        Ok(())
    }

    /// 取消任务:pending/processing → cancelled
    /// 返回是否成功(终态任务返回 false)
    /// T23-A: cancel 成功时 publish 到 global channel
    /// T23-C: 全平台 publish 改用 build_event 携带全字段
    pub async fn cancel_task(&self, id: &str) -> Result<bool, TaskServiceError> {
        let result = sqlx::query(
            "UPDATE aigc_tasks SET status = 'cancelled', completed_at = datetime('now') \
             WHERE id = ? AND status IN ('pending', 'processing')",
        )
        .bind(id)
        .execute(&self.pool)
        .await?;
        let ok = result.rows_affected() == 1;
        if ok {
            if let Some(sse) = &self.sse {
                sse.publish_global(self.build_event(id, "cancelled").await);
            }
        }
        Ok(ok)
    }

    /// 重试失败任务:failed → pending (retry_count+1)
    /// 满足 retry_count < max_retries 才允许
    /// 返回 true=已重试 false=不允许重试
    /// T23-A: retry 成功时 publish 到 global channel (kind="retried", retry_count+1)
    /// T23-C: publish 改用 build_event 携带全字段
    pub async fn retry_failed_task(&self, id: &str) -> Result<bool, TaskServiceError> {
        // 读取当前状态 + retry_count
        let row: Option<(String, i64, i64)> = sqlx::query_as(
            "SELECT status, retry_count, max_retries FROM aigc_tasks WHERE id = ?",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        let (status, retry_count, max_retries) = match row {
            Some(r) => r,
            None => return Err(TaskServiceError::NotFound(id.to_string())),
        };
        if status != "failed" {
            return Ok(false);
        }
        if retry_count >= max_retries {
            // 上限已到,不再重试,但不视为错误(调用方按"未重试"处理)
            return Ok(false);
        }
        let result = sqlx::query(
            "UPDATE aigc_tasks SET status = 'pending', retry_count = retry_count + 1, \
             started_at = NULL, completed_at = NULL, error = NULL \
             WHERE id = ? AND status = 'failed'",
        )
        .bind(id)
        .execute(&self.pool)
        .await?;
        let ok = result.rows_affected() == 1;
        if ok {
            if let Some(sse) = &self.sse {
                sse.publish_global(self.build_event(id, "retried").await);
            }
        }
        Ok(ok)
    }

    /// 启动恢复:把所有 status='processing' 重置为 'pending'
    /// 返回被恢复的任务数
    pub async fn recover_processing(pool: &SqlitePool) -> Result<u64, TaskServiceError> {
        let result = sqlx::query(
            "UPDATE aigc_tasks SET status = 'pending', started_at = NULL \
             WHERE status = 'processing'",
        )
        .execute(pool)
        .await?;
        Ok(result.rows_affected())
    }

    /// 调度器用:列出可调度的 pending 任务
    /// 包含 next_retry_at 过滤(为未来重试调度预留,当前列已存在但未启用)
    pub async fn list_schedulable(
        &self,
        limit: i64,
    ) -> Result<Vec<AigcTask>, TaskServiceError> {
        let rows: Vec<AigcTask> = sqlx::query_as::<_, AigcTask>(
            "SELECT id, capability, service_id, model_id, prompt, params_json, status, \
                    progress, result_json, error, pool_key, queue_position, abort_signal_id, \
                    metrics_json, source, retry_count, max_retries, priority, \
                    created_at, started_at, completed_at \
             FROM aigc_tasks \
             WHERE status = 'pending' \
               AND (next_retry_at IS NULL OR next_retry_at <= datetime('now')) \
             ORDER BY priority DESC, created_at ASC \
             LIMIT ?",
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    /// 更新 task 字段(部分更新,无值的不动)
    pub async fn patch_task(
        &self,
        id: &str,
        priority: Option<i64>,
        error_message: Option<String>,
        result_json: Option<String>,
        status: Option<TaskStatus>,
    ) -> Result<(), TaskServiceError> {
        if status.is_none() && priority.is_none() && error_message.is_none() && result_json.is_none()
        {
            return Ok(()); // no-op
        }
        // 简化:把 status 单独的更新走 update_status,这里只处理 priority/error/result_json
        if let Some(s) = status {
            self.update_status(id, s, error_message.clone(), result_json.clone())
                .await?;
            if let Some(p) = priority {
                sqlx::query("UPDATE aigc_tasks SET priority = ? WHERE id = ?")
                    .bind(p)
                    .bind(id)
                    .execute(&self.pool)
                    .await?;
            }
        } else {
            let mut parts: Vec<&str> = Vec::new();
            if priority.is_some() {
                parts.push("priority = ?");
            }
            if error_message.is_some() {
                parts.push("error = ?");
            }
            if result_json.is_some() {
                parts.push("result_json = ?");
            }
            let sql = format!(
                "UPDATE aigc_tasks SET {} WHERE id = ?",
                parts.join(", ")
            );
            let mut q = sqlx::query(&sql);
            if let Some(p) = priority {
                q = q.bind(p);
            }
            if let Some(e) = &error_message {
                q = q.bind(e);
            }
            if let Some(r) = &result_json {
                q = q.bind(r);
            }
            q = q.bind(id);
            q.execute(&self.pool).await?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::task_queue::services::sse_broadcaster::SseBroadcaster;
    use std::sync::Arc;

    async fn make_pool() -> SqlitePool {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
        pool
    }

    #[tokio::test]
    async fn test_insert_and_get() {
        let pool = make_pool().await;
        let svc = TaskService::new(pool);
        let id = svc
            .insert_task(Capability::TextChat, r#"{"x":1}"#.into(), None, Some(3))
            .await
            .unwrap();
        let t = svc.get_task(&id).await.unwrap();
        assert_eq!(t.capability, "text-chat");
        assert_eq!(t.priority, 3);
        assert_eq!(t.status, "pending");
        assert_eq!(t.pool_key, "default");
        assert_eq!(t.source, "manual");
    }

    #[tokio::test]
    async fn test_claim_cas() {
        let pool = make_pool().await;
        let svc = TaskService::new(pool);
        let id = svc
            .insert_task(Capability::TextChat, "{}".into(), None, None)
            .await
            .unwrap();
        assert!(svc.claim_task(&id).await.unwrap());
        // 第二次 claim 应失败
        assert!(!svc.claim_task(&id).await.unwrap());
        let t = svc.get_task(&id).await.unwrap();
        assert_eq!(t.status, "processing");
        assert!(t.started_at.is_some());
    }

    #[tokio::test]
    async fn test_cancel_pending() {
        let pool = make_pool().await;
        let svc = TaskService::new(pool);
        let id = svc
            .insert_task(Capability::TextChat, "{}".into(), None, None)
            .await
            .unwrap();
        assert!(svc.cancel_task(&id).await.unwrap());
        let t = svc.get_task(&id).await.unwrap();
        assert_eq!(t.status, "cancelled");
    }

    #[tokio::test]
    async fn test_retry_increments() {
        let pool = make_pool().await;
        let svc = TaskService::new(pool);
        let id = svc
            .insert_task(Capability::TextChat, "{}".into(), None, None)
            .await
            .unwrap();
        svc.claim_task(&id).await.unwrap();
        svc.update_status(&id, TaskStatus::Failed, Some("e".into()), None)
            .await
            .unwrap();
        assert!(svc.retry_failed_task(&id).await.unwrap());
        let t = svc.get_task(&id).await.unwrap();
        assert_eq!(t.status, "pending");
        assert_eq!(t.retry_count, 1);
    }

    #[tokio::test]
    async fn test_recover_processing() {
        let pool = make_pool().await;
        let svc = TaskService::new(pool.clone());
        let id = svc
            .insert_task(Capability::TextChat, "{}".into(), None, None)
            .await
            .unwrap();
        svc.claim_task(&id).await.unwrap();
        let recovered = TaskService::recover_processing(&pool).await.unwrap();
        assert_eq!(recovered, 1);
        let t = svc.get_task(&id).await.unwrap();
        assert_eq!(t.status, "pending");
        assert!(t.started_at.is_none());
    }

    #[tokio::test]
    async fn test_update_status_sse_publish() {
        let pool = make_pool().await;
        let sse = Arc::new(SseBroadcaster::new(16));
        let svc = TaskService::new(pool).with_sse_broadcaster(sse.clone());
        let id = svc
            .insert_task(Capability::TextChat, "{}".into(), None, None)
            .await
            .unwrap();
        svc.claim_task(&id).await.unwrap();
        let mut rx = sse.subscribe(&id).await;
        svc.update_status(&id, TaskStatus::Completed, None, Some("{}".into()))
            .await
            .unwrap();
        let evt = tokio::time::timeout(std::time::Duration::from_millis(200), rx.recv())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(evt.kind, "completed");
    }
}
