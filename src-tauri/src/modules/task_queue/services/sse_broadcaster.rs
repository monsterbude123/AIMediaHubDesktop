// ── SSE Broadcaster (T22-A) ──
//
// 每个 task_id 独立的 broadcast::Sender (capacity=64)
// 通过 Mutex<HashMap> 共享,客户端订阅时 lazy 创建 channel
// 客户端断连 → drop Receiver → 自动清理 (在 publish 路径中检查)
//
// T23-A: 增加 "global" 频道,容量 1024,所有 task 的变化都广播一份给全局订阅者
//        用于前端订阅全平台任务状态(GET /api/v1/aigc/stream, 无 :id)
//        与 per-task 频道并行,不影响 T22-A 既有 per-task 订阅者
//
// T23-C: TaskEvent 扩字段 — 前端 useAigcTaskStream 期望 capability/status/
//        error_message/created_at/started_at/completed_at/params_json/progress/
//        pool_key/priority/source 等,加进来让前端的 parseTask 能正确解析
//        所有新字段全 Option + skip_serializing_if=Option::is_none,
//        既有 per-task SSE 订阅者向后兼容 (新字段为 None 时不出现于 JSON)

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{broadcast, Mutex};

const DEFAULT_CHANNEL_CAPACITY: usize = 64;
const DEFAULT_GLOBAL_CAPACITY: usize = 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskEvent {
    // ── 既有字段 (T22-A) ──
    pub task_id: String,
    pub kind: String, // "started" | "progress" | "completed" | "failed" | "cancelled" | "created" | "retried"
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub percent: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub data_json: Option<String>, // 旧字段 (向后兼容,建议改用 params_json)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retry_count: Option<i64>,

    // ── T23-C 新增字段 ──
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub capability: Option<String>, // e.g. "model-download" | "text-chat" | ...
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<String>, // e.g. "pending" | "processing" | "completed" | "failed" | "cancelled"
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_message: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created_at: Option<String>, // ISO 8601
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub started_at: Option<String>, // ISO 8601
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>, // ISO 8601
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub params_json: Option<serde_json::Value>, // 解析后的对象,非字符串
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub progress: Option<f64>, // 0.0 - 100.0 (前端期望字段名)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pool_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub priority: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>, // "manual" | "scheduler" | ...
}

impl Default for TaskEvent {
    fn default() -> Self {
        Self {
            task_id: String::new(),
            kind: String::new(),
            percent: None,
            message: None,
            data_json: None,
            retry_count: None,
            capability: None,
            status: None,
            error_message: None,
            created_at: None,
            started_at: None,
            completed_at: None,
            params_json: None,
            progress: None,
            pool_key: None,
            priority: None,
            source: None,
        }
    }
}

#[derive(Clone)]
pub struct SseBroadcaster {
    /// task_id → broadcast::Sender<TaskEvent>
    senders: Arc<Mutex<HashMap<String, broadcast::Sender<TaskEvent>>>>,
    /// 全平台事件 channel:所有 task 状态变化都额外发一份到这里
    /// 客户端订阅 GET /api/v1/aigc/stream (无 :id) 时使用
    global_tx: broadcast::Sender<TaskEvent>,
    capacity: usize,
    #[allow(dead_code)]
    global_capacity: usize,
}

impl SseBroadcaster {
    pub fn new(capacity: usize) -> Self {
        Self::with_global_capacity(capacity, DEFAULT_GLOBAL_CAPACITY)
    }

    pub fn with_global_capacity(capacity: usize, global_capacity: usize) -> Self {
        let g_cap = if global_capacity == 0 {
            DEFAULT_GLOBAL_CAPACITY
        } else {
            global_capacity
        };
        let (global_tx, _) = broadcast::channel(g_cap);
        Self {
            senders: Arc::new(Mutex::new(HashMap::new())),
            global_tx,
            capacity: if capacity == 0 {
                DEFAULT_CHANNEL_CAPACITY
            } else {
                capacity
            },
            global_capacity: g_cap,
        }
    }

    /// 订阅指定 task_id 的事件流
    pub async fn subscribe(&self, task_id: &str) -> broadcast::Receiver<TaskEvent> {
        let mut map = self.senders.lock().await;
        let tx = map
            .entry(task_id.to_string())
            .or_insert_with(|| broadcast::channel(self.capacity).0);
        tx.subscribe()
    }

    /// 发布事件给指定 task_id 的所有订阅者
    /// 无订阅者时直接 no-op,避免累积空 channel
    pub async fn publish(&self, task_id: &str, event: TaskEvent) {
        let map = self.senders.lock().await;
        if let Some(tx) = map.get(task_id) {
            // 失败通常意味着无订阅者,可以忽略
            let _ = tx.send(event);
        }
    }

    /// 取消订阅清理 (best-effort):若该 task_id 没有任何 receiver,删除 sender
    /// 调用时机:Receiver drop 后下次 publish 触发
    pub async fn cleanup_if_idle(&self, task_id: &str) {
        let mut map = self.senders.lock().await;
        if let Some(tx) = map.get(task_id) {
            if tx.receiver_count() == 0 {
                map.remove(task_id);
            }
        }
    }

    /// 订阅全平台事件流(所有 task 状态变化)
    /// T23-A 新增:不传 task_id,接收所有 task 事件
    pub fn subscribe_global(&self) -> broadcast::Receiver<TaskEvent> {
        self.global_tx.subscribe()
    }

    /// 发布事件到全平台 channel
    /// 无订阅者时直接 no-op(类似 per-task publish)
    pub fn publish_global(&self, event: TaskEvent) {
        // 失败 (无订阅者) 忽略;与 per-task publish 保持一致语义
        let _ = self.global_tx.send(event);
    }

    /// 当前全平台订阅者数量 (供测试/监控)
    #[allow(dead_code)]
    pub fn global_receiver_count(&self) -> usize {
        self.global_tx.receiver_count()
    }
}

impl Default for SseBroadcaster {
    fn default() -> Self {
        Self::new(DEFAULT_CHANNEL_CAPACITY)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_publish_to_subscriber() {
        let sse = SseBroadcaster::new(16);
        let mut rx = sse.subscribe("t1").await;
        sse.publish(
            "t1",
            TaskEvent {
                task_id: "t1".to_string(),
                kind: "progress".to_string(),
                percent: Some(50.0),
                ..Default::default()
            },
        )
        .await;
        let evt = tokio::time::timeout(std::time::Duration::from_millis(100), rx.recv())
            .await
            .expect("timeout")
            .expect("recv");
        assert_eq!(evt.kind, "progress");
        assert_eq!(evt.percent, Some(50.0));
    }

    #[tokio::test]
    async fn test_publish_to_no_subscriber_is_noop() {
        let sse = SseBroadcaster::new(16);
        // 不订阅,直接 publish:不应 panic
        sse.publish(
            "nonexistent",
            TaskEvent {
                task_id: "nonexistent".to_string(),
                kind: "completed".to_string(),
                ..Default::default()
            },
        )
        .await;
    }

    #[tokio::test]
    async fn test_multi_subscribers_all_receive() {
        let sse = SseBroadcaster::new(16);
        let mut rx1 = sse.subscribe("t2").await;
        let mut rx2 = sse.subscribe("t2").await;
        sse.publish(
            "t2",
            TaskEvent {
                task_id: "t2".to_string(),
                kind: "started".to_string(),
                ..Default::default()
            },
        )
        .await;
        let e1 = tokio::time::timeout(std::time::Duration::from_millis(100), rx1.recv())
            .await
            .unwrap()
            .unwrap();
        let e2 = tokio::time::timeout(std::time::Duration::from_millis(100), rx2.recv())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(e1.kind, "started");
        assert_eq!(e2.kind, "started");
    }

    #[tokio::test]
    async fn test_cleanup_if_idle() {
        let sse = SseBroadcaster::new(16);
        let rx = sse.subscribe("t3").await;
        drop(rx);
        sse.cleanup_if_idle("t3").await;
        // 验证已清理
        let map = sse.senders.lock().await;
        assert!(!map.contains_key("t3"));
    }

    // T23-A: global channel 测试
    #[tokio::test]
    async fn test_global_publish_to_subscriber() {
        let sse = SseBroadcaster::new(16);
        let mut rx = sse.subscribe_global();
        sse.publish_global(TaskEvent {
            task_id: "g1".to_string(),
            kind: "created".to_string(),
            ..Default::default()
        });
        let evt = tokio::time::timeout(std::time::Duration::from_millis(100), rx.recv())
            .await
            .expect("timeout")
            .expect("recv");
        assert_eq!(evt.kind, "created");
        assert_eq!(evt.task_id, "g1");
    }

    #[tokio::test]
    async fn test_global_multiple_subscribers_all_receive() {
        let sse = SseBroadcaster::new(16);
        let mut rx1 = sse.subscribe_global();
        let mut rx2 = sse.subscribe_global();
        sse.publish_global(TaskEvent {
            task_id: "g2".to_string(),
            kind: "completed".to_string(),
            percent: Some(100.0),
            ..Default::default()
        });
        let e1 = tokio::time::timeout(std::time::Duration::from_millis(100), rx1.recv())
            .await
            .unwrap()
            .unwrap();
        let e2 = tokio::time::timeout(std::time::Duration::from_millis(100), rx2.recv())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(e1.kind, "completed");
        assert_eq!(e2.kind, "completed");
    }

    #[tokio::test]
    async fn test_global_publish_with_no_subscriber_is_noop() {
        let sse = SseBroadcaster::new(16);
        // 不订阅,直接 publish_global:不应 panic
        sse.publish_global(TaskEvent {
            task_id: "g3".to_string(),
            kind: "failed".to_string(),
            ..Default::default()
        });
    }

    #[tokio::test]
    async fn test_global_and_per_task_are_independent() {
        let sse = SseBroadcaster::new(16);
        // per-task subscriber 只接收该 task_id 的事件
        let mut rx_task = sse.subscribe("task-x").await;
        // global subscriber 接收所有 task 事件
        let mut rx_global = sse.subscribe_global();

        // publish per-task:只应到达 per-task subscriber
        sse.publish(
            "task-x",
            TaskEvent {
                task_id: "task-x".to_string(),
                kind: "progress".to_string(),
                percent: Some(50.0),
                ..Default::default()
            },
        )
        .await;
        // publish global:只应到达 global subscriber
        sse.publish_global(TaskEvent {
            task_id: "task-x".to_string(),
            kind: "completed".to_string(),
            percent: Some(100.0),
            ..Default::default()
        });

        // per-task rx 应收到 progress
        let evt_task = tokio::time::timeout(std::time::Duration::from_millis(100), rx_task.recv())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(evt_task.kind, "progress");
        // global rx 应收到 completed
        let evt_global = tokio::time::timeout(std::time::Duration::from_millis(100), rx_global.recv())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(evt_global.kind, "completed");
    }
}
