// ── Diagnostic Domain Models — 18-diagnostic-issues-api ──
//
// DDL: docs/contracts/schema.sql §13 (diagnostic_issues 表)
// 消费方契约: docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md
// 设计: docs/specs/changes/18-diagnostic-issues-api/design.md §4.2

use serde::{Deserialize, Serialize};
use sqlx::FromRow;

// ── 枚举 ──

/// Issue 严重程度（DDL CHECK 约束: 'error' | 'warning' | 'info'）
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DiagnosticLevel {
    Error,
    Warning,
    Info,
}

impl DiagnosticLevel {
    pub fn as_str(&self) -> &'static str {
        match self {
            DiagnosticLevel::Error => "error",
            DiagnosticLevel::Warning => "warning",
            DiagnosticLevel::Info => "info",
        }
    }

    /// 解析查询参数（仅接受 3 个字面量，其他返回 None）
    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "error" => Some(DiagnosticLevel::Error),
            "warning" => Some(DiagnosticLevel::Warning),
            "info" => Some(DiagnosticLevel::Info),
            _ => None,
        }
    }
}

/// Issue 来源（DDL CHECK 约束: 'api' | 'react' | 'scanner' | 'plugin' | 'manual' | 'unhandledrejection'）
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DiagnosticSource {
    Api,
    React,
    Scanner,
    Plugin,
    Manual,
    UnhandledRejection,
}

impl DiagnosticSource {
    pub fn as_str(&self) -> &'static str {
        match self {
            DiagnosticSource::Api => "api",
            DiagnosticSource::React => "react",
            DiagnosticSource::Scanner => "scanner",
            DiagnosticSource::Plugin => "plugin",
            DiagnosticSource::Manual => "manual",
            DiagnosticSource::UnhandledRejection => "unhandledrejection",
        }
    }

    /// 解析查询参数（仅接受 6 个字面量，其他返回 None）
    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "api" => Some(DiagnosticSource::Api),
            "react" => Some(DiagnosticSource::React),
            "scanner" => Some(DiagnosticSource::Scanner),
            "plugin" => Some(DiagnosticSource::Plugin),
            "manual" => Some(DiagnosticSource::Manual),
            "unhandledrejection" => Some(DiagnosticSource::UnhandledRejection),
            _ => None,
        }
    }
}

// ── 数据库行 (从 diagnostic_issues 表读取) ──

/// 数据库行（直接映射 diagnostic_issues 表 9 列）
///
/// 字段语义与 DDL 一致；`resolved` 保留 i64（0/1），由 API 层在 `DiagnosticIssueDetail` 中转换为 bool。
/// `context_json` 保留 String（JSON 文本），由 API 层解析为 serde_json::Value。
#[derive(Debug, Clone, FromRow)]
pub struct DiagnosticIssueRow {
    pub id: String,
    pub level: String,
    pub source: String,
    pub description: String,
    pub context_json: String,
    pub code: Option<i32>,
    pub resolved: i64,
    pub created_at: String,
    pub resolved_at: Option<String>,
}

// ── API 响应 DTO ──

/// API 响应 — 单条 issue 详情
///
/// 与 15 消费方契约 §1.1.3 + §0 字段映射对齐：
/// - `created_at` → `timestamp` (ISO 8601)
/// - `resolved` i64 (0/1) → `resolved` bool
/// - `context_json` String → `context` object (JSON 解析)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiagnosticIssueDetail {
    pub id: String,
    pub level: String,
    pub source: String,
    pub description: String,
    pub context: serde_json::Value,
    pub code: Option<i32>,
    pub resolved: bool,
    pub timestamp: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub resolved_at: Option<String>,
}

impl From<DiagnosticIssueRow> for DiagnosticIssueDetail {
    fn from(row: DiagnosticIssueRow) -> Self {
        let context = serde_json::from_str(&row.context_json)
            .unwrap_or(serde_json::Value::Object(Default::default()));
        Self {
            id: row.id,
            level: row.level,
            source: row.source,
            description: row.description,
            context,
            code: row.code,
            resolved: row.resolved != 0,
            timestamp: row.created_at,
            resolved_at: row.resolved_at,
        }
    }
}

// ── Query DTO ──

/// GET /api/diagnostic/issues 查询参数
///
/// 消费方契约 §1.1.2: level / source / resolved / from / to / limit
#[derive(Debug, Clone, Default, Deserialize)]
pub struct IssuesListQuery {
    pub level: Option<String>,
    pub source: Option<String>,
    /// URL 字符串: "true" | "false"
    pub resolved: Option<String>,
    pub from: Option<String>,
    pub to: Option<String>,
    pub limit: Option<u32>,
}

impl IssuesListQuery {
    /// 解析后的 resolved（None 表示不过滤）
    pub fn resolved_bool(&self) -> Option<bool> {
        match self.resolved.as_deref() {
            Some("true") => Some(true),
            Some("false") => Some(false),
            _ => None,
        }
    }
}

/// DELETE /api/diagnostic/issues 查询参数
///
/// 消费方契约 §1.3.1: `resolved=true` 必填（仅命中批量清除）
#[derive(Debug, Clone, Default, Deserialize)]
pub struct ClearResolvedQuery {
    pub resolved: Option<String>,
}

// ── ZIP 导出 DTO ──

/// ZIP meta.json 内容（与 15 契约 §1.4.2 对齐）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportMeta {
    pub app: String,
    pub version: String,
    pub generated_at: String,
    pub issue_count: usize,
}

// ── 单元测试 ──

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn level_as_str_matches_ddl() {
        assert_eq!(DiagnosticLevel::Error.as_str(), "error");
        assert_eq!(DiagnosticLevel::Warning.as_str(), "warning");
        assert_eq!(DiagnosticLevel::Info.as_str(), "info");
    }

    #[test]
    fn level_parse_round_trip() {
        for lvl in [DiagnosticLevel::Error, DiagnosticLevel::Warning, DiagnosticLevel::Info] {
            let s = lvl.as_str();
            let parsed = DiagnosticLevel::parse(s).unwrap();
            assert_eq!(parsed, lvl);
        }
        assert!(DiagnosticLevel::parse("foo").is_none());
    }

    #[test]
    fn source_as_str_matches_ddl() {
        assert_eq!(DiagnosticSource::Api.as_str(), "api");
        assert_eq!(DiagnosticSource::UnhandledRejection.as_str(), "unhandledrejection");
    }

    #[test]
    fn source_parse_round_trip() {
        for src in [
            DiagnosticSource::Api,
            DiagnosticSource::React,
            DiagnosticSource::Scanner,
            DiagnosticSource::Plugin,
            DiagnosticSource::Manual,
            DiagnosticSource::UnhandledRejection,
        ] {
            let s = src.as_str();
            let parsed = DiagnosticSource::parse(s).unwrap();
            assert_eq!(parsed, src);
        }
        assert!(DiagnosticSource::parse("unknown").is_none());
    }

    #[test]
    fn row_to_detail_resolved_bool_conversion() {
        let row = DiagnosticIssueRow {
            id: "abc".to_string(),
            level: "error".to_string(),
            source: "api".to_string(),
            description: "boom".to_string(),
            context_json: r#"{"request_id":"r-1","url":"/x"}"#.to_string(),
            code: Some(500),
            resolved: 1,
            created_at: "2026-07-10 12:00:00".to_string(),
            resolved_at: Some("2026-07-10 12:01:00".to_string()),
        };
        let detail: DiagnosticIssueDetail = row.into();
        assert_eq!(detail.id, "abc");
        assert_eq!(detail.level, "error");
        assert!(detail.resolved, "resolved=1 → bool true");
        assert_eq!(detail.context["request_id"], "r-1");
        assert_eq!(detail.timestamp, "2026-07-10 12:00:00");
        assert_eq!(detail.resolved_at, Some("2026-07-10 12:01:00".to_string()));
    }

    #[test]
    fn row_to_detail_unresolved_bool_conversion() {
        let row = DiagnosticIssueRow {
            id: "xyz".to_string(),
            level: "warning".to_string(),
            source: "scanner".to_string(),
            description: "slow".to_string(),
            context_json: "{}".to_string(),
            code: None,
            resolved: 0,
            created_at: "2026-07-10 12:00:00".to_string(),
            resolved_at: None,
        };
        let detail: DiagnosticIssueDetail = row.into();
        assert!(!detail.resolved, "resolved=0 → bool false");
        assert_eq!(detail.resolved_at, None);
    }

    #[test]
    fn row_to_detail_malformed_context_defaults_to_empty_object() {
        let row = DiagnosticIssueRow {
            id: "m".to_string(),
            level: "info".to_string(),
            source: "manual".to_string(),
            description: "x".to_string(),
            context_json: "not-json".to_string(),
            code: None,
            resolved: 0,
            created_at: "now".to_string(),
            resolved_at: None,
        };
        let detail: DiagnosticIssueDetail = row.into();
        assert_eq!(detail.context, serde_json::json!({}));
    }

    #[test]
    fn issues_list_query_resolved_bool_parsing() {
        let q = IssuesListQuery {
            resolved: Some("true".to_string()),
            ..Default::default()
        };
        assert_eq!(q.resolved_bool(), Some(true));

        let q = IssuesListQuery {
            resolved: Some("false".to_string()),
            ..Default::default()
        };
        assert_eq!(q.resolved_bool(), Some(false));

        let q = IssuesListQuery::default();
        assert_eq!(q.resolved_bool(), None);
    }
}
