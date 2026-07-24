// ── Asset Deduplication Domain Models (25-asset-deduplication) ──
//
// ponytail: 契约源 [docs/contracts/changes/25-asset-deduplication/domain-models.md]
//   7 个 struct + 1 个 enum,严格按 §1.1-§1.7 定义
//   `DedupeResponse.failed` 复用 `crate::models::asset::BatchDeleteFailure`
//
// 设计要点 (来自契约):
// - 零新表 / 零新列: 仅依赖 assets.file_hash + idx_assets_file_hash 索引
// - 序列化形态与 api-contracts.md §1-3 的 JSON schema 字段一一对应
// - 所有时间戳用 chrono::DateTime<Utc>,序列化格式 RFC 3339
// - DedupeStrategy 不持久化 (validation-rules §1.5)
//
// 添加日期: 2026-07-19

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::models::asset::BatchDeleteFailure;

// ── 1.1 DuplicateGroup — 重复组聚合根 ──

/// 重复组 — 共享同一 file_hash 的资产集合
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DuplicateGroup {
    /// SHA256 hash (去重键) — 必填, NOT NULL
    pub file_hash: String,
    /// 该 hash 下资产数量 (必须 >= 2, HAVING COUNT(*) > 1 强制)
    pub count: i64,
    /// 该组所有资产 file_size 之和 (字节)
    pub total_size: i64,
    /// 组内最早的 modified_time
    pub earliest_modified: DateTime<Utc>,
    /// 组内最晚的 modified_time
    pub latest_modified: DateTime<Utc>,
    /// 组内涉及的所有 mount_id 去重列表 (跨盘检测依据)
    pub mount_ids: Vec<String>,
    /// 组内每条资产 (按 modified_time ASC, id ASC 兜底 stable order)
    pub items: Vec<DuplicateGroupItem>,
}

// ── 1.2 DuplicateGroupItem — 组内单条资产 ──

/// 重复组内单条资产 (与 AssetSummary 形态类似但简化)
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DuplicateGroupItem {
    /// assets.id 主键
    pub id: i64,
    /// 完整文件路径
    pub file_path: String,
    /// 文件大小 (字节)
    pub file_size: i64,
    /// 文件修改时间
    pub modified_time: DateTime<Utc>,
    /// 关联标签数 (来自 asset_tags 子查询)
    pub tag_count: i64,
    /// 挂载点 ID (用于跨盘判断)
    pub mount_id: String,
    /// 缩略图文件路径 (best-effort 清理依据, 可空)
    pub thumbnail_path: Option<String>,
}

// ── 1.3 DuplicateGroupList — 重复组列表响应 ──

/// 重复组列表响应包装
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DuplicateGroupList {
    /// 重复组数组
    pub groups: Vec<DuplicateGroup>,
    /// 重复组总数 (= groups.len())
    pub total_groups: i64,
    /// 预计可删除的资产数 (= Σ(group.count - 1))
    pub total_duplicates: i64,
}

impl DuplicateGroupList {
    /// 计算 total_groups / total_duplicates — 用于 list 之后填充统计字段
    pub fn compute_totals(groups: Vec<DuplicateGroup>) -> Self {
        let total_groups = groups.len() as i64;
        let total_duplicates: i64 = groups.iter().map(|g| g.count - 1).sum();
        Self {
            groups,
            total_groups,
            total_duplicates,
        }
    }
}

// ── 1.4 DedupeStrategy — 策略枚举 ──

/// 去重策略 (不持久化,仅入参枚举)
///
/// 序列化使用 snake_case: `keep_newest` / `keep_oldest` / `keep_all`
/// 未知值反序列化失败 → serde error → API 返回 400 + 103001
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DedupeStrategy {
    /// 保留每组 modified_time 最新的,删除其余
    KeepNewest,
    /// 保留每组 modified_time 最早的,删除其余
    KeepOldest,
    /// 不操作 (仅返回 note 给前端)
    KeepAll,
}

// ── 1.5 DedupeRequest — 去重请求 ──

/// POST /api/v1/assets/dedupe 请求体
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DedupeRequest {
    /// 去重策略 (必填)
    pub strategy: DedupeStrategy,
    /// 限定 file_type 范围 (可选, CSV 字符串)
    /// 示例: "image,video"
    /// 未传 → 服务端使用默认值 "image,video" (Phase 1)
    pub file_type: Option<String>,
    /// 预览模式 (可选, 默认 false)
    /// true → 不修改 DB, 仅返回将删除/保留/跳过的明细
    pub preview: Option<bool>,
}

impl DedupeRequest {
    /// 解析 file_type CSV → Vec<String>;空 token 过滤;全空 → 空 Vec
    /// (BR-2 契约: 逗号分隔,trim 前后空白,空 token 过滤)
    pub fn parse_file_types(&self) -> Vec<String> {
        match &self.file_type {
            Some(ft) => ft
                .split(',')
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect(),
            None => Vec::new(),
        }
    }

    /// 是否预览模式 (缺省 false)
    pub fn is_preview(&self) -> bool {
        self.preview.unwrap_or(false)
    }
}

// ── 1.6 DedupeSkipped — 跳过项 ──

/// 被跳过的重复组 (典型原因: 跨挂载点)
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DedupeSkipped {
    /// 被跳过的 file_hash
    pub file_hash: String,
    /// 跳过原因
    /// - "cross_mount_duplicates" — 同一 hash 跨多个 mount_id (INV-4)
    /// - "thumbnail_locked" — 预留 (缩略图被占用,不阻塞,仅记录)
    /// - "manual_protected" — 预留 (用户标记"永不删除")
    pub reason: String,
    /// 该 hash 下的所有 asset_id
    pub item_ids: Vec<i64>,
}

// ── 1.7 DedupeResponse — 去重响应 ──

/// POST /api/v1/assets/dedupe 响应体
///
/// 注意: 此 struct 不 derive `PartialEq` — 内部 `failed: Vec<BatchDeleteFailure>`
/// 依赖 `BatchDeleteFailure: PartialEq`,而契约 §4 明确禁止修改 `asset.rs`。
/// 测试用逐字段断言 (`assert_eq!` on individual fields)。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DedupeResponse {
    /// 实际删除的 asset_id 列表
    pub deleted_ids: Vec<i64>,
    /// 保留下来的 asset_id 列表
    pub kept_ids: Vec<i64>,
    /// 跳过的组 (跨挂载点等)
    pub skipped: Vec<DedupeSkipped>,
    /// 删除失败项 — **复用 BatchDeleteFailure 结构** (id, reason)
    pub failed: Vec<BatchDeleteFailure>,
    /// 释放字节数
    pub freed_bytes: i64,
    /// 缩略图清理失败的次数 (best-effort, 不阻塞, INV-3)
    pub thumbnail_cleanup_warnings: i64,
    /// 备注 (keep_all 时填: "strategy=keep_all is no-op"; preview 时填 "preview mode — no DB changes")
    pub note: Option<String>,
}

impl DedupeResponse {
    /// keep_all 策略的固定 no-op 响应 (BR-8 / validation-rules §6.1)
    pub fn keep_all_noop() -> Self {
        Self {
            deleted_ids: Vec::new(),
            kept_ids: Vec::new(),
            skipped: Vec::new(),
            failed: Vec::new(),
            freed_bytes: 0,
            thumbnail_cleanup_warnings: 0,
            note: Some("strategy=keep_all is no-op".to_string()),
        }
    }

    /// preview 模式: 与 keep_all 类似, 但 note 不同 (BR-9)
    pub fn preview_noop(deleted: Vec<i64>, kept: Vec<i64>, freed: i64) -> Self {
        Self {
            deleted_ids: deleted,
            kept_ids: kept,
            skipped: Vec::new(),
            failed: Vec::new(),
            freed_bytes: freed,
            thumbnail_cleanup_warnings: 0,
            note: Some("preview mode — no DB changes".to_string()),
        }
    }
}

// ── 单元测试 (T1: serde roundtrip + 计算逻辑) ──

#[cfg(test)]
mod tests {
    use super::*;

    /// 1. DedupeStrategy 序列化: 三个变体 + snake_case 格式
    #[test]
    fn test_dedupe_strategy_serde() {
        assert_eq!(
            serde_json::to_string(&DedupeStrategy::KeepNewest).unwrap(),
            "\"keep_newest\""
        );
        assert_eq!(
            serde_json::to_string(&DedupeStrategy::KeepOldest).unwrap(),
            "\"keep_oldest\""
        );
        assert_eq!(
            serde_json::to_string(&DedupeStrategy::KeepAll).unwrap(),
            "\"keep_all\""
        );

        // 反向: 字符串 → enum
        let s: DedupeStrategy = serde_json::from_str("\"keep_newest\"").unwrap();
        assert_eq!(s, DedupeStrategy::KeepNewest);

        // 未知值反序列化失败
        let r: Result<DedupeStrategy, _> = serde_json::from_str("\"invalid\"");
        assert!(r.is_err(), "未知 strategy 必须 serde 失败");
    }

    /// 2. DuplicateGroupList::compute_totals 计算正确性
    /// 场景: 2 组,counts=[3, 2] → total_groups=2, total_duplicates=3
    ///   (count=3 组保留 1 条,删 2 条;count=2 组保留 1 条,删 1 条;共 3 条可删)
    #[test]
    fn test_duplicate_group_list_compute_totals() {
        let mk_group = |hash: &str, count: i64| DuplicateGroup {
            file_hash: hash.to_string(),
            count,
            total_size: count * 1024,
            earliest_modified: DateTime::parse_from_rfc3339("2024-01-01T00:00:00Z")
                .unwrap()
                .with_timezone(&Utc),
            latest_modified: DateTime::parse_from_rfc3339("2024-01-10T00:00:00Z")
                .unwrap()
                .with_timezone(&Utc),
            mount_ids: vec!["m1".to_string()],
            items: Vec::new(),
        };

        let groups = vec![mk_group("h1", 3), mk_group("h2", 2)];
        let list = DuplicateGroupList::compute_totals(groups);

        assert_eq!(list.total_groups, 2);
        assert_eq!(list.total_duplicates, (3 - 1) + (2 - 1)); // 2 + 1 = 3
    }

    /// 3. DedupeRequest parse_file_types 边界: 空白 / 空 / 正常 CSV
    #[test]
    fn test_dedupe_request_parse_file_types() {
        // 正常 CSV
        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepNewest,
            file_type: Some("image,video".to_string()),
            preview: None,
        };
        assert_eq!(req.parse_file_types(), vec!["image", "video"]);

        // 空白 + 空 token 过滤
        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepNewest,
            file_type: Some("  image , , video ".to_string()),
            preview: None,
        };
        assert_eq!(req.parse_file_types(), vec!["image", "video"]);

        // None → 空 Vec
        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepNewest,
            file_type: None,
            preview: None,
        };
        assert!(req.parse_file_types().is_empty());

        // 全部空白 → 空 Vec
        let req = DedupeRequest {
            strategy: DedupeStrategy::KeepNewest,
            file_type: Some(" , , ".to_string()),
            preview: None,
        };
        assert!(req.parse_file_types().is_empty());

        // is_preview 缺省
        assert!(!req.is_preview());
    }

    /// 4. DedupeResponse::keep_all_noop / preview_noop 固定响应
    #[test]
    fn test_dedupe_response_noop() {
        let r = DedupeResponse::keep_all_noop();
        assert_eq!(r.note.as_deref(), Some("strategy=keep_all is no-op"));
        assert!(r.deleted_ids.is_empty());
        assert!(r.kept_ids.is_empty());

        let r = DedupeResponse::preview_noop(vec![1, 2], vec![3], 2048);
        assert!(r.note.as_deref().unwrap().contains("preview"));
        assert_eq!(r.deleted_ids, vec![1, 2]);
        assert_eq!(r.kept_ids, vec![3]);
        assert_eq!(r.freed_bytes, 2048);
    }

    /// 5. DuplicateGroup JSON serde roundtrip (验证字段名 + 嵌套结构)
    #[test]
    fn test_duplicate_group_serde_roundtrip() {
        let g = DuplicateGroup {
            file_hash: "h_abc".to_string(),
            count: 3,
            total_size: 3145728,
            earliest_modified: DateTime::parse_from_rfc3339("2024-01-01T00:00:00Z")
                .unwrap()
                .with_timezone(&Utc),
            latest_modified: DateTime::parse_from_rfc3339("2024-01-10T00:00:00Z")
                .unwrap()
                .with_timezone(&Utc),
            mount_ids: vec!["m1".to_string()],
            items: vec![DuplicateGroupItem {
                id: 1,
                file_path: "/tmp/a1.png".to_string(),
                file_size: 1024,
                modified_time: DateTime::parse_from_rfc3339("2024-01-01T00:00:00Z")
                    .unwrap()
                    .with_timezone(&Utc),
                tag_count: 2,
                mount_id: "m1".to_string(),
                thumbnail_path: Some("/var/thumb/1.webp".to_string()),
            }],
        };

        let json = serde_json::to_string(&g).unwrap();
        // 字段名必须为 snake_case
        assert!(json.contains("\"file_hash\""));
        assert!(json.contains("\"total_size\""));
        assert!(json.contains("\"earliest_modified\""));
        assert!(json.contains("\"mount_ids\""));
        assert!(json.contains("\"tag_count\""));
        assert!(json.contains("\"thumbnail_path\""));

        // 反序列化还原
        let g2: DuplicateGroup = serde_json::from_str(&json).unwrap();
        assert_eq!(g, g2);
    }
}
