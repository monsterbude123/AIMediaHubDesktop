// ── Scanner Models — 扫描进度 SSE 事件模型 ──
// ponytail: domain-models.md §6; events.md §3
// 添加日期: 2026-07-06

use serde::{Deserialize, Serialize};

/// SSE 扫描进度事件
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScannerProgress {
    pub scan_id: String,
    pub mount_id: String,
    pub current_file: Option<String>,
    pub scanned: u32,
    pub total: u32,
    pub status: ScanStatus,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ScanStatus {
    Progress,
    Completed,
    Stopped,
    Error,
}

/// 扫描完成摘要
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanCompletedSummary {
    pub scan_id: String,
    pub mount_id: String,
    pub status: String, // "completed"
    pub scanned: u32,
    pub new: u32,
    pub updated: u32,
    pub skipped: u32,
    pub orphans_cleaned: u32,
    pub duration_ms: u64,
}

/// 扫描错误摘要
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanErrorSummary {
    pub scan_id: String,
    pub mount_id: String,
    pub error: String,
    pub error_code: u32,
    pub scanned: u32,
}

/// 扫描触发响应
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanTriggerResponse {
    pub scan_id: String,
    pub message: String,
}

/// 扫描事件（broadcast channel 消息体）
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "event")]
pub enum ScanEvent {
    #[serde(rename = "scan:started")]
    Started {
        scan_id: String,
        mount_id: String,
        mount_name: String,
        timestamp: String,
    },
    #[serde(rename = "scan:progress")]
    Progress(ScannerProgress),
    #[serde(rename = "scan:completed")]
    Completed(ScanCompletedSummary),
    #[serde(rename = "scan:error")]
    Error(ScanErrorSummary),
    #[serde(rename = "scan:stopped")]
    Stopped {
        scan_id: String,
        mount_id: String,
        status: String,
        scanned: u32,
        timestamp: String,
    },
}

#[cfg(test)]
mod tests {
    use super::*;

    /// ScannerProgress 序列化/反序列化
    #[test]
    fn test_scanner_progress_serde() {
        let progress = ScannerProgress {
            scan_id: "scan-001".into(),
            mount_id: "mount-001".into(),
            current_file: Some("/tmp/test.png".into()),
            scanned: 42,
            total: 100,
            status: ScanStatus::Progress,
        };
        let json = serde_json::to_string(&progress).unwrap();
        let back: ScannerProgress = serde_json::from_str(&json).unwrap();
        assert_eq!(back.scan_id, "scan-001");
        assert_eq!(back.scanned, 42);
        assert_eq!(back.status, ScanStatus::Progress);
    }

    /// ScanCompletedSummary 序列化
    #[test]
    fn test_scan_completed_summary_serde() {
        let summary = ScanCompletedSummary {
            scan_id: "scan-001".into(),
            mount_id: "mount-001".into(),
            status: "completed".into(),
            scanned: 100,
            new: 10,
            updated: 5,
            skipped: 85,
            orphans_cleaned: 2,
            duration_ms: 4500,
        };
        let json = serde_json::to_string(&summary).unwrap();
        assert!(json.contains("\"status\":\"completed\""));
        assert!(json.contains("\"new\":10"));
    }

    /// ScanEvent::Progress 序列化
    #[test]
    fn test_scan_event_progress_tag() {
        let progress = ScannerProgress {
            scan_id: "s1".into(),
            mount_id: "m1".into(),
            current_file: None,
            scanned: 1,
            total: 10,
            status: ScanStatus::Progress,
        };
        let event = ScanEvent::Progress(progress);
        let json = serde_json::to_string(&event).unwrap();
        assert!(json.contains("\"event\":\"scan:progress\""));
    }

    /// ScanEvent::Completed 序列化
    #[test]
    fn test_scan_event_completed_tag() {
        let summary = ScanCompletedSummary {
            scan_id: "s1".into(),
            mount_id: "m1".into(),
            status: "completed".into(),
            scanned: 10,
            new: 0,
            updated: 0,
            skipped: 10,
            orphans_cleaned: 0,
            duration_ms: 100,
        };
        let event = ScanEvent::Completed(summary);
        let json = serde_json::to_string(&event).unwrap();
        assert!(json.contains("\"event\":\"scan:completed\""));
    }
}
