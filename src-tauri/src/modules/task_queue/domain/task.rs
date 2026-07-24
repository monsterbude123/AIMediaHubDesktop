// ── AigcTask Domain (T22-A) ──
//
// 状态机: pending → processing → completed | failed | cancelled
// retry:  failed → pending (retry_count+1)

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use std::str::FromStr;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum TaskStatus {
    Pending,
    Processing,
    Completed,
    Failed,
    Cancelled,
}

impl TaskStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Processing => "processing",
            Self::Completed => "completed",
            Self::Failed => "failed",
            Self::Cancelled => "cancelled",
        }
    }

    /// 是否终态 (completed/failed/cancelled)
    pub fn is_terminal(&self) -> bool {
        matches!(self, Self::Completed | Self::Failed | Self::Cancelled)
    }
}

impl FromStr for TaskStatus {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "pending" => Ok(Self::Pending),
            "processing" => Ok(Self::Processing),
            "completed" => Ok(Self::Completed),
            "failed" => Ok(Self::Failed),
            "cancelled" => Ok(Self::Cancelled),
            other => Err(format!("invalid task status: '{other}'")),
        }
    }
}

/// 合法转换表 (对齐 docs/modules/03-task-queue.md §3):
///   pending     → processing | cancelled
///   processing  → completed | failed | cancelled
///   failed      → pending (retry)
///   completed   → (终态)
///   cancelled   → (终态)
pub fn can_transition(from: TaskStatus, to: TaskStatus) -> bool {
    use TaskStatus::*;
    if from == to {
        return false;
    }
    matches!(
        (from, to),
        (Pending, Processing)
            | (Pending, Cancelled)
            | (Processing, Completed)
            | (Processing, Failed)
            | (Processing, Cancelled)
            | (Failed, Pending)
    )
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct AigcTask {
    pub id: String,
    pub capability: String,
    pub service_id: Option<String>,
    pub model_id: Option<String>,
    pub prompt: Option<String>,
    pub params_json: Option<String>,
    pub status: String,
    pub progress: f64,
    pub result_json: Option<String>,
    pub error: Option<String>,
    pub pool_key: String,
    pub queue_position: Option<i64>,
    pub abort_signal_id: Option<String>,
    pub metrics_json: Option<String>,
    pub source: String,
    pub retry_count: i64,
    pub max_retries: i64,
    pub priority: i64,
    pub created_at: String,
    pub started_at: Option<String>,
    pub completed_at: Option<String>,
}

impl AigcTask {
    pub fn status_enum(&self) -> TaskStatus {
        self.status.parse().unwrap_or(TaskStatus::Pending)
    }

    /// ISO8601 解析 created_at,失败返回 now
    pub fn created_at_dt(&self) -> DateTime<Utc> {
        DateTime::parse_from_rfc3339(&self.created_at)
            .map(|d| d.with_timezone(&Utc))
            .unwrap_or_else(|_| Utc::now())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_status_str_roundtrip() {
        for s in [
            TaskStatus::Pending,
            TaskStatus::Processing,
            TaskStatus::Completed,
            TaskStatus::Failed,
            TaskStatus::Cancelled,
        ] {
            let parsed: TaskStatus = s.as_str().parse().unwrap();
            assert_eq!(s, parsed);
        }
    }

    #[test]
    fn test_is_terminal() {
        assert!(!TaskStatus::Pending.is_terminal());
        assert!(!TaskStatus::Processing.is_terminal());
        assert!(TaskStatus::Completed.is_terminal());
        assert!(TaskStatus::Failed.is_terminal());
        assert!(TaskStatus::Cancelled.is_terminal());
    }

    #[test]
    fn test_transition_valid() {
        assert!(can_transition(TaskStatus::Pending, TaskStatus::Processing));
        assert!(can_transition(TaskStatus::Pending, TaskStatus::Cancelled));
        assert!(can_transition(TaskStatus::Processing, TaskStatus::Completed));
        assert!(can_transition(TaskStatus::Processing, TaskStatus::Failed));
        assert!(can_transition(TaskStatus::Processing, TaskStatus::Cancelled));
        assert!(can_transition(TaskStatus::Failed, TaskStatus::Pending));
    }

    #[test]
    fn test_transition_invalid() {
        // 自环禁止
        assert!(!can_transition(TaskStatus::Pending, TaskStatus::Pending));
        // completed → * 全禁止
        assert!(!can_transition(TaskStatus::Completed, TaskStatus::Pending));
        assert!(!can_transition(TaskStatus::Completed, TaskStatus::Processing));
        // cancelled → * 全禁止
        assert!(!can_transition(TaskStatus::Cancelled, TaskStatus::Pending));
        // failed → processing 禁止
        assert!(!can_transition(TaskStatus::Failed, TaskStatus::Processing));
        // pending → completed/failed 禁止 (必须先 processing)
        assert!(!can_transition(TaskStatus::Pending, TaskStatus::Completed));
        assert!(!can_transition(TaskStatus::Pending, TaskStatus::Failed));
    }
}
