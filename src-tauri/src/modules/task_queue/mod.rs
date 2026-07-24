// ── 03-task-queue Module Root (T22-A) ──
//
// 任务队列框架（不包含具体 capability handler — T22-B+ 范围）
// - domain: Capability enum, AigcTask, TaskStatus
// - services: TaskService (CRUD+状态机) / Scheduler / Retry / SSE Broadcaster
// - api: REST + SSE endpoints
//
// 添加日期: 2026-07-19

pub mod api;
pub mod domain;
pub mod services;

pub use domain::capability::Capability;
pub use domain::task::{AigcTask, TaskStatus};
pub use services::retry::RetryConfig;
pub use services::scheduler::{Scheduler, SchedulerConfig};
pub use services::sse_broadcaster::{SseBroadcaster, TaskEvent};
pub use services::task_service::{TaskFilter, TaskService};
