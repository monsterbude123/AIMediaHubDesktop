// ── Connectivity Domain Models — 19-source-health-monitor ──
//
// 权威: docs/specs/changes/19-source-health-monitor/contracts/domain-models.md §3
// API: docs/specs/changes/19-source-health-monitor/contracts/api-contracts.md §2.1
// 消费方: 前端 useSourceHealth (src/hooks/useSourceHealth.ts)
//
// DTO 形状:
// {
//   "checked_at": "2026-07-11T12:00:00.000Z",
//   "sources": {
//     "axum":      { "status": "healthy",   "ready_ms": 230 },
//     "scanner":   { "status": "unhealthy", "error": "..." },
//     ...
//   }
// }

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// 10 个日志源（与前端 LogSource 联合类型保持一致）
///
/// 顺序固定，确保 BTreeMap 序列化结果稳定。
pub const ALL_SOURCES: &[&str] = &[
    "axum", "scanner", "db", "asset", "plugin",
    "aigc", "http", "diagnostic", "sse", "workbench",
];

/// 启动联通二态（启动检测无 idle，spec §5.1 字段约束）
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReadinessStatus {
    Healthy,
    Unhealthy,
}

/// 单 source 联通结果
///
/// INV-CR-02: status = 'healthy' → ready_ms 必填
/// INV-CR-03: status = 'unhealthy' → error 必填
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SourceReadiness {
    pub status: ReadinessStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ready_ms: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

impl SourceReadiness {
    /// 构造 healthy 结果
    pub fn healthy(ready_ms: u32) -> Self {
        Self {
            status: ReadinessStatus::Healthy,
            ready_ms: Some(ready_ms),
            error: None,
        }
    }

    /// 构造 unhealthy 结果（error 自动截断到 200 字符）
    pub fn unhealthy(error: impl Into<String>) -> Self {
        let mut error = error.into();
        if error.len() > 200 {
            error.truncate(200);
        }
        Self {
            status: ReadinessStatus::Unhealthy,
            ready_ms: None,
            error: Some(error),
        }
    }

    /// 校验字段一致性
    ///
    /// - healthy → ready_ms 必填
    /// - unhealthy → error 必填（≤ 200 字符）
    pub fn validate(&self) -> Result<(), String> {
        match self.status {
            ReadinessStatus::Healthy => {
                if self.ready_ms.is_none() {
                    return Err("healthy source must have ready_ms".to_string());
                }
            }
            ReadinessStatus::Unhealthy => {
                let err = self
                    .error
                    .as_ref()
                    .ok_or_else(|| "unhealthy source must have error".to_string())?;
                if err.len() > 200 {
                    return Err(format!("error length > 200: {}", err.len()));
                }
            }
        }
        Ok(())
    }
}

/// 联通响应 DTO
///
/// INV-CR-01: sources 必须包含 10 source 全部
/// INV-CR-04: checked_at 必须是 UTC ISO 8601 (RFC 3339)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectivityReport {
    /// RFC 3339 格式时间戳（如 "2026-07-11T12:00:00.000Z"）
    pub checked_at: String,
    /// 10 source × readiness
    pub sources: BTreeMap<String, SourceReadiness>,
}

impl ConnectivityReport {
    /// 构造新报告
    pub fn new(checked_at: String, sources: BTreeMap<String, SourceReadiness>) -> Self {
        Self { checked_at, sources }
    }

    /// 校验 10 source 完整 + 字段一致性
    ///
    /// INV-CR-01~03 一站式校验
    pub fn validate(&self) -> Result<(), String> {
        for &source in ALL_SOURCES {
            let r = self
                .sources
                .get(source)
                .ok_or_else(|| format!("missing source: {source}"))?;
            r.validate().map_err(|e| format!("invalid {source}: {e}"))?;
        }
        Ok(())
    }

    /// 统计 healthy 数量
    pub fn healthy_count(&self) -> usize {
        self.sources
            .values()
            .filter(|r| r.status == ReadinessStatus::Healthy)
            .count()
    }
}

// ── 单元测试 ──
//
// 覆盖:
//  ① healthy 构造 + 序列化字段名
//  ② unhealthy 构造 + error 截断
//  ③ validate: healthy 缺 ready_ms → Err
//  ④ validate: unhealthy 缺 error → Err
//  ⑤ validate: 10 source 完整 → Ok
//  ⑥ validate: 10 source 缺失 → Err
//  ⑦ validate: error 长度 > 200 → Err
//  ⑧ 10 source 字面量与 spec 一致（顺序、拼写）

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn healthy_construction_serializes_to_lowercase_status() {
        let r = SourceReadiness::healthy(230);
        let json = serde_json::to_string(&r).unwrap();
        assert!(json.contains("\"status\":\"healthy\""), "实际: {json}");
        assert!(json.contains("\"ready_ms\":230"), "实际: {json}");
        assert!(!json.contains("\"error\""), "healthy 不应序列化 error: {json}");
    }

    #[test]
    fn unhealthy_construction_truncates_error_to_200_chars() {
        let long_err = "x".repeat(300);
        let r = SourceReadiness::unhealthy(long_err);
        assert_eq!(r.error.as_ref().unwrap().len(), 200);
        let json = serde_json::to_string(&r).unwrap();
        assert!(json.contains("\"status\":\"unhealthy\""));
        assert!(!json.contains("\"ready_ms\""), "unhealthy 不应序列化 ready_ms: {json}");
    }

    #[test]
    fn validate_healthy_missing_ready_ms_returns_error() {
        let r = SourceReadiness {
            status: ReadinessStatus::Healthy,
            ready_ms: None,
            error: None,
        };
        assert!(r.validate().is_err());
    }

    #[test]
    fn validate_unhealthy_missing_error_returns_error() {
        let r = SourceReadiness {
            status: ReadinessStatus::Unhealthy,
            ready_ms: None,
            error: None,
        };
        assert!(r.validate().is_err());
    }

    #[test]
    fn validate_full_report_returns_ok() {
        let mut sources = BTreeMap::new();
        for &s in ALL_SOURCES {
            sources.insert(s.to_string(), SourceReadiness::healthy(100));
        }
        let report = ConnectivityReport::new("2026-07-11T12:00:00.000Z".to_string(), sources);
        assert!(report.validate().is_ok());
    }

    #[test]
    fn validate_missing_source_returns_error() {
        let mut sources = BTreeMap::new();
        // 只插入 9 个（缺 "workbench"）
        for &s in &ALL_SOURCES[..9] {
            sources.insert(s.to_string(), SourceReadiness::healthy(100));
        }
        let report = ConnectivityReport::new("2026-07-11T12:00:00.000Z".to_string(), sources);
        assert!(report.validate().is_err());
        assert!(report.validate().unwrap_err().contains("missing source: workbench"));
    }

    #[test]
    fn validate_error_length_over_200_returns_error() {
        // 直接构造，绕过 unhealthy() 的截断逻辑，让 validate() 看到 >200 char
        let r = SourceReadiness {
            status: ReadinessStatus::Unhealthy,
            ready_ms: None,
            error: Some("x".repeat(201)),
        };
        assert!(r.validate().is_err());
    }

    #[test]
    fn all_sources_literal_matches_spec() {
        // 与 spec §5.1 / domain-models.md §3.5 字面一致
        assert_eq!(ALL_SOURCES.len(), 10);
        assert!(ALL_SOURCES.contains(&"axum"));
        assert!(ALL_SOURCES.contains(&"scanner"));
        assert!(ALL_SOURCES.contains(&"db"));
        assert!(ALL_SOURCES.contains(&"asset"));
        assert!(ALL_SOURCES.contains(&"plugin"));
        assert!(ALL_SOURCES.contains(&"aigc"));
        assert!(ALL_SOURCES.contains(&"http"));
        assert!(ALL_SOURCES.contains(&"diagnostic"));
        assert!(ALL_SOURCES.contains(&"sse"));
        assert!(ALL_SOURCES.contains(&"workbench"));
    }

    #[test]
    fn healthy_count_counts_only_healthy() {
        let mut sources = BTreeMap::new();
        for &s in &ALL_SOURCES[..8] {
            sources.insert(s.to_string(), SourceReadiness::healthy(100));
        }
        sources.insert("sse".to_string(), SourceReadiness::unhealthy("test"));
        sources.insert("workbench".to_string(), SourceReadiness::unhealthy("test"));
        let report = ConnectivityReport::new("2026-07-11T12:00:00.000Z".to_string(), sources);
        assert_eq!(report.healthy_count(), 8);
    }
}
