// ── Scheduler (T22-A) ──
//
// 后台 tokio task,每 N 毫秒轮询 pending 任务,CAS claim 后路由到 capability handler
// T22-A 阶段 handler 注册表为空 → 所有 capability 返回 NotImplemented
// T22-B 阶段 register_handler() 注册 ModelDownloadHandler 等具体实现
//
// 设计:
// - register_handler(Arc<dyn CapabilityHandler>) — thread-safe
// - tick_once() — 主动触发一次轮询(供测试)
// - run() — 永久循环(后台 spawn)

use crate::modules::task_queue::domain::capability::Capability;
use crate::modules::task_queue::domain::task::{AigcTask, TaskStatus};
use crate::modules::task_queue::services::retry::RetryConfig;
use crate::modules::task_queue::services::sse_broadcaster::{SseBroadcaster, TaskEvent};
use crate::modules::task_queue::services::task_service::TaskService;
use async_trait::async_trait;
use futures::future::join_all;
use sqlx::SqlitePool;
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;

#[async_trait]
pub trait CapabilityHandler: Send + Sync {
    fn capability(&self) -> Capability;
    async fn handle(&self, task: AigcTask, ctx: TaskContext) -> Result<TaskResult, TaskError>;
}

#[derive(Debug, Clone)]
pub struct TaskContext {
    pub task_id: String,
    pub pool_key: String,
    pub priority: i64,
}

#[derive(Debug, Clone, Default)]
pub struct TaskResult {
    pub result_json: Option<String>,
    pub message: Option<String>,
}

#[derive(Debug, thiserror::Error)]
pub enum TaskError {
    #[error("not implemented for capability: {0}")]
    NotImplemented(String),
    #[error("handler error: {0}")]
    Handler(String),
    #[error("database error: {0}")]
    Db(#[from] sqlx::Error),
}

#[derive(Debug, Clone)]
pub struct SchedulerConfig {
    pub poll_interval: Duration,
    pub batch_size: i64,
    pub retry_config: RetryConfig,
}

impl Default for SchedulerConfig {
    fn default() -> Self {
        Self {
            poll_interval: Duration::from_millis(500),
            batch_size: 10,
            retry_config: RetryConfig::default(),
        }
    }
}

pub struct Scheduler {
    pool: SqlitePool,
    task_service: Arc<TaskService>,
    sse: Arc<SseBroadcaster>,
    handlers: Arc<RwLock<HashMap<Capability, Arc<dyn CapabilityHandler>>>>,
    config: SchedulerConfig,
}

impl Scheduler {
    pub fn new(
        pool: SqlitePool,
        task_service: Arc<TaskService>,
        sse: Arc<SseBroadcaster>,
        poll_interval: Duration,
        retry_config: RetryConfig,
    ) -> Self {
        Self {
            pool,
            task_service,
            sse,
            handlers: Arc::new(RwLock::new(HashMap::new())),
            config: SchedulerConfig {
                poll_interval,
                batch_size: 10,
                retry_config,
            },
        }
    }

    pub fn with_config(mut self, config: SchedulerConfig) -> Self {
        self.config = config;
        self
    }

    /// 注册 capability handler (线程安全,可重复注册覆盖)
    pub async fn register_handler(&self, handler: Arc<dyn CapabilityHandler>) {
        let cap = handler.capability();
        let mut h = self.handlers.write().await;
        h.insert(cap, handler);
    }

    /// 当前注册的 handler 数量 (供测试断言)
    pub async fn handler_count(&self) -> usize {
        self.handlers.read().await.len()
    }

    /// 永久运行的后台循环
    pub async fn run(self: Arc<Self>) {
        let mut interval = tokio::time::interval(self.config.poll_interval);
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            interval.tick().await;
            if let Err(e) = self.tick_once_inner().await {
                tracing::warn!("Scheduler tick error: {:?}", e);
            }
        }
    }

    /// 主动触发一次轮询(供测试 + 单元验证)
    pub async fn tick_once(&self) {
        if let Err(e) = self.tick_once_inner().await {
            tracing::warn!("Scheduler tick_once error: {:?}", e);
        }
    }

    async fn tick_once_inner(&self) -> Result<(), sqlx::Error> {
        // ponytail: 一次性 claim N 个 task, join_all 并发派发
        //   原 bug: for-loop 串行 await handler, Semaphore 形同虚设
        //   修复: 每个 task 一个 future, join_all 并发, Semaphore 真正生效
        let tasks = match self.task_service.list_schedulable(self.config.batch_size).await {
            Ok(t) => t,
            Err(e) => {
                tracing::warn!("list_schedulable failed: {e:?}");
                return Err(sqlx::Error::Protocol("schedulable listing failed".to_string()));
            }
        };
        if tasks.is_empty() {
            return Ok(());
        }

        // 共享 Arc 引用, 闭包内可并发访问
        let task_service = self.task_service.clone();
        let sse = self.sse.clone();
        let handlers = self.handlers.clone();
        let pool = self.pool.clone();
        let retry_config = self.config.retry_config.clone();

        // 为每个 task spawn 一个 future, 跑完整生命周期
        let futures = tasks.into_iter().map(|task| {
            let task_service = task_service.clone();
            let sse = sse.clone();
            let handlers = handlers.clone();
            let pool = pool.clone();
            let retry_config = retry_config.clone();
            async move {
                let id = task.id.clone();

                // CAS claim
                let claimed = match task_service.claim_task(&id).await {
                    Ok(b) => b,
                    Err(e) => {
                        tracing::warn!("claim_task failed for {id}: {e:?}");
                        return;
                    }
                };
                if !claimed {
                    return;
                }

                // 发布 started
                sse.publish(
                    &id,
                    TaskEvent {
                        task_id: id.clone(),
                        kind: "started".to_string(),
                        percent: Some(0.0),
                        ..Default::default()
                    },
                )
                .await;

                // 路由到 handler
                let cap = match Capability::validate(&task.capability) {
                    Ok(c) => c,
                    Err(e) => {
                        tracing::warn!("unknown capability '{}': {e}", task.capability);
                        fail_task(
                            &pool,
                            &task_service,
                            &sse,
                            &id,
                            format!("unknown capability: {}", task.capability),
                            &retry_config,
                        )
                        .await;
                        return;
                    }
                };

                let handler = {
                    let h = handlers.read().await;
                    h.get(&cap).cloned()
                };

                let task_data = match task_service.get_task(&id).await {
                    Ok(t) => t,
                    Err(e) => {
                        tracing::warn!("get_task after claim failed: {e:?}");
                        return;
                    }
                };

                let ctx = TaskContext {
                    task_id: id.clone(),
                    pool_key: task_data.pool_key.clone(),
                    priority: task_data.priority,
                };

                match handler {
                    Some(h) => {
                        let res = h.handle(task_data, ctx).await;
                        match res {
                            Ok(r) => {
                                let _ = task_service
                                    .update_status(
                                        &id,
                                        TaskStatus::Completed,
                                        None,
                                        r.result_json,
                                    )
                                    .await;
                            }
                            Err(TaskError::NotImplemented(_)) => {
                                fail_task(
                                    &pool,
                                    &task_service,
                                    &sse,
                                    &id,
                                    "handler not implemented".into(),
                                    &retry_config,
                                )
                                .await;
                            }
                            Err(e) => {
                                fail_task(
                                    &pool,
                                    &task_service,
                                    &sse,
                                    &id,
                                    // TaskError 的 Display 已自带 prefix
                                    // (Handler → "handler error: ...", Db → "database error: ...")
                                    // 不再额外 prepend "handler error: ",否则会双重 prefix
                                    format!("{e}"),
                                    &retry_config,
                                )
                                .await;
                            }
                        }
                    }
                    None => {
                        // T22-A 阶段:无 handler 注册 → 标 failed (NotImplemented)
                        fail_task(
                            &pool,
                            &task_service,
                            &sse,
                            &id,
                            "no handler registered for capability".into(),
                            &retry_config,
                        )
                        .await;
                    }
                }
            }
        });

        // join_all 并发执行所有 task future
        join_all(futures).await;

        Ok(())
    }
}

/// 失败处理 (free function, 可在并发闭包中调用)
async fn fail_task(
    pool: &SqlitePool,
    task_service: &Arc<TaskService>,
    sse: &Arc<SseBroadcaster>,
    id: &str,
    err: String,
    retry_config: &RetryConfig,
) {
    // 计算 next_retry_at = now + base_delay * 2^retry_count (成功后 retry_count 已 +1)
    let row: Option<(i64, i64)> = sqlx::query_as(
        "SELECT retry_count, max_retries FROM aigc_tasks WHERE id = ?",
    )
    .bind(id)
    .fetch_optional(pool)
    .await
    .ok()
    .flatten();
    let (retry_count, max_retries) = row.unwrap_or((0, 3));

    let _ = task_service
        .update_status(id, TaskStatus::Failed, Some(err.clone()), None)
        .await;

    // 决定是 retry 还是 terminal
    if retry_count < max_retries {
        let delay = retry_config.delay_for_retry(retry_count as u32);
        let next_at =
            chrono::Utc::now() + chrono::Duration::from_std(delay).unwrap_or_default();
        // ponytail: 改用 SQLite datetime 兼容格式 ('YYYY-MM-DD HH:MM:SS')
        //   原 .to_rfc3339() 输出 '2026-07-19T10:00:00+00:00',与 list_schedulable 中
        //   datetime('now') 的 '2026-07-19 10:00:00' 字符串字典序不可比 ('T' > ' '),
        //   导致重试任务永远不被调度。统一为 SQLite datetime 字符串以保证比较语义正确。
        let next_at_str = next_at.format("%Y-%m-%d %H:%M:%S%.3f").to_string();
        let _ = sqlx::query(
            "UPDATE aigc_tasks SET status = 'pending', retry_count = retry_count + 1, \
             next_retry_at = ?, error = ?, completed_at = NULL \
             WHERE id = ?",
        )
        .bind(&next_at_str)
        .bind(&err)
        .bind(id)
        .execute(pool)
        .await;
        sse.publish(
            id,
            TaskEvent {
                task_id: id.to_string(),
                kind: "retry_scheduled".to_string(),
                message: Some(format!("retry in {}ms", delay.as_millis())),
                ..Default::default()
            },
        )
        .await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::task_queue::services::task_service::TaskService;

    async fn make_pool() -> SqlitePool {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();
        pool
    }

    struct TestHandler;

    #[async_trait]
    impl CapabilityHandler for TestHandler {
        fn capability(&self) -> Capability {
            Capability::TextChat
        }
        async fn handle(&self, _task: AigcTask, _ctx: TaskContext) -> Result<TaskResult, TaskError> {
            Ok(TaskResult {
                result_json: Some(r#"{"ok":true}"#.to_string()),
                message: None,
            })
        }
    }

    struct NotImplHandler;

    #[async_trait]
    impl CapabilityHandler for NotImplHandler {
        fn capability(&self) -> Capability {
            Capability::TextChat
        }
        async fn handle(&self, _task: AigcTask, _ctx: TaskContext) -> Result<TaskResult, TaskError> {
            Err(TaskError::NotImplemented("test".into()))
        }
    }

    #[tokio::test]
    async fn test_handler_registration() {
        let pool = make_pool().await;
        let svc = Arc::new(TaskService::new(pool.clone()));
        let sse = Arc::new(SseBroadcaster::new(16));
        let sch = Scheduler::new(
            pool,
            svc,
            sse,
            Duration::from_millis(50),
            RetryConfig::default(),
        );
        assert_eq!(sch.handler_count().await, 0);
        sch.register_handler(Arc::new(TestHandler)).await;
        assert_eq!(sch.handler_count().await, 1);
    }

    #[tokio::test]
    async fn test_tick_no_handler_marks_failed() {
        let pool = make_pool().await;
        let svc = Arc::new(TaskService::new(pool.clone()));
        let sse = Arc::new(SseBroadcaster::new(16));
        let sch = Scheduler::new(
            pool.clone(),
            svc.clone(),
            sse,
            Duration::from_millis(50),
            RetryConfig::default(),
        );
        let id = svc
            .insert_task(Capability::TextChat, "{}".into(), None, None)
            .await
            .unwrap();
        sch.tick_once().await;
        let t = svc.get_task(&id).await.unwrap();
        // 无 handler → failed, scheduler 又自动重试 1 次 (status='pending', retry_count=1)
        // 状态要么是 'pending' (重试) 要么是 'failed' (exhausted)。max_retries=3, retry_count=0
        // → 第一次失败, retry_count<3 → 自动 retry, 状态为 'pending'
        assert!(
            t.status == "pending" || t.status == "failed",
            "status: {}",
            t.status
        );
        if t.status == "pending" {
            assert_eq!(t.retry_count, 1);
        }
    }

    #[tokio::test]
    async fn test_tick_with_handler_completes() {
        let pool = make_pool().await;
        let svc = Arc::new(TaskService::new(pool.clone()));
        let sse = Arc::new(SseBroadcaster::new(16));
        let sch = Scheduler::new(
            pool.clone(),
            svc.clone(),
            sse,
            Duration::from_millis(50),
            RetryConfig::default(),
        );
        sch.register_handler(Arc::new(TestHandler)).await;
        let id = svc
            .insert_task(Capability::TextChat, "{}".into(), None, None)
            .await
            .unwrap();
        sch.tick_once().await;
        let t = svc.get_task(&id).await.unwrap();
        assert_eq!(t.status, "completed");
        assert_eq!(t.result_json.as_deref(), Some(r#"{"ok":true}"#));
    }

    #[tokio::test]
    async fn test_tick_with_notimplemented_retries() {
        let pool = make_pool().await;
        let svc = Arc::new(TaskService::new(pool.clone()));
        let sse = Arc::new(SseBroadcaster::new(16));
        let sch = Scheduler::new(
            pool.clone(),
            svc.clone(),
            sse,
            Duration::from_millis(50),
            RetryConfig::default(),
        );
        sch.register_handler(Arc::new(NotImplHandler)).await;
        let id = svc
            .insert_task(Capability::TextChat, "{}".into(), None, None)
            .await
            .unwrap();
        sch.tick_once().await;
        let t = svc.get_task(&id).await.unwrap();
        // NotImplemented → 失败 → 自动 retry (retry_count 0 < 3)
        assert_eq!(t.status, "pending");
        assert_eq!(t.retry_count, 1);
    }
}
