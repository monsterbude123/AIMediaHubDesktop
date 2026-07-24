// ── Asset Model — 映射 assets 表 ──
// ponytail: domain-models.md §2 | DDL: schema.sql §1
// 添加日期: 2026-07-06

use serde::{Deserialize, Serialize};
use sqlx::FromRow;

/// 资产文件类型枚举
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AssetFileType {
    Image,
    Video,
    Audio,
    #[serde(rename = "3d_model")]
    Model3d,
    Text,
}

impl AssetFileType {
    /// 从扩展名推断文件类型
    pub fn from_ext(ext: &str) -> Option<Self> {
        match ext.to_lowercase().as_str() {
            ".png" | ".jpg" | ".jpeg" | ".gif" | ".webp" | ".bmp" | ".tiff" | ".avif" => {
                Some(Self::Image)
            }
            ".mp4" | ".mov" | ".webm" | ".avi" | ".mkv" | ".m4v" => Some(Self::Video),
            ".mp3" | ".wav" | ".flac" | ".aac" | ".ogg" | ".m4a" | ".wma" => Some(Self::Audio),
            ".glb" | ".gltf" | ".fbx" | ".obj" | ".blend" | ".stl" | ".usd" | ".usdz" => {
                Some(Self::Model3d)
            }
            ".txt" | ".json" | ".yaml" | ".yml" | ".csv" | ".md" | ".log" | ".xml" | ".toml" => {
                Some(Self::Text)
            }
            _ => None,
        }
    }

    /// 转 DB 字符串
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Image => "image",
            Self::Video => "video",
            Self::Audio => "audio",
            Self::Model3d => "3d_model",
            Self::Text => "text",
        }
    }

    /// 从 DB 字符串解析
    pub fn from_db_str(s: &str) -> Option<Self> {
        match s {
            "image" => Some(Self::Image),
            "video" => Some(Self::Video),
            "audio" => Some(Self::Audio),
            "3d_model" => Some(Self::Model3d),
            "text" => Some(Self::Text),
            _ => None,
        }
    }
}

/// 技术元数据（从 JSON 反序列化）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TechnicalMeta {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub width: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub codec: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fps: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sample_rate: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bitrate: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub encoding: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line_count: Option<u32>,
}

/// 数据库行（直接映射 assets 表）
#[derive(Debug, Clone, FromRow, Serialize, Deserialize)]
pub struct AssetRow {
    pub id: i64,
    pub file_path: String,
    pub parent_path: Option<String>,
    pub file_name: String,
    pub file_size: Option<i64>,
    pub file_hash: Option<String>,
    pub mime_type: Option<String>,
    pub file_type: String,
    pub file_ext: Option<String>,
    pub created_time: Option<String>,
    pub modified_time: Option<String>,
    pub last_scanned: Option<String>,
    pub thumbnail_path: Option<String>,
    pub is_favorite: bool,
    pub technical_meta: Option<serde_json::Value>,
    pub mount_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// API 响应 — 资产列表项（精简字段）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetSummary {
    pub id: i64,
    pub file_name: String,
    pub file_path: String,
    pub file_type: String,
    pub file_size: Option<i64>,
    pub file_hash: Option<String>,
    pub mime_type: Option<String>,
    pub file_ext: Option<String>,
    pub thumbnail_path: Option<String>,
    pub is_favorite: bool,
    pub technical_meta: Option<serde_json::Value>,
    pub mount_id: Option<String>,
}

impl From<AssetRow> for AssetSummary {
    fn from(row: AssetRow) -> Self {
        Self {
            id: row.id,
            file_name: row.file_name,
            file_path: row.file_path,
            file_type: row.file_type,
            file_size: row.file_size,
            file_hash: row.file_hash,
            mime_type: row.mime_type,
            file_ext: row.file_ext,
            thumbnail_path: row.thumbnail_path,
            is_favorite: row.is_favorite,
            technical_meta: row.technical_meta,
            mount_id: row.mount_id,
        }
    }
}

/// API 响应 — 资产详情（含 AIGC 元数据）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetDetail {
    #[serde(flatten)]
    pub asset: AssetSummary,
    pub aigc_meta: Option<AigcMetaSummary>,
    pub parent_path: Option<String>,
    pub created_time: Option<String>,
    pub modified_time: Option<String>,
    pub last_scanned: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// AIGC 元数据摘要（API 响应用）
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct AigcMetaSummary {
    pub source_tool: Option<String>,
    pub model_name: Option<String>,
    pub model_hash: Option<String>,
    pub prompt: Option<String>,
    pub negative_prompt: Option<String>,
    pub steps: Option<i32>,
    pub sampler: Option<String>,
    pub cfg_scale: Option<f64>,
    pub seed: Option<i64>,
    pub width: Option<i32>,
    pub height: Option<i32>,
    pub workflow_json: Option<String>,
    pub raw_parameters: Option<String>,
    pub extracted_at: Option<String>,
}

// ── 查询参数模型 ──

/// 资产列表查询参数
#[derive(Debug, Deserialize)]
pub struct AssetListQuery {
    #[serde(default = "default_page")]
    pub page: u32,
    #[serde(default = "default_page_size")]
    pub page_size: u32,
    pub file_type: Option<String>,
    pub search: Option<String>,
    pub favorite_only: Option<bool>,
    pub sort_by: Option<String>,
    #[serde(default = "default_sort_order")]
    pub sort_order: String,
    pub mount_id: Option<String>,
    /// 25-asset-deduplication: 仅返回 file_hash 出现 ≥ 2 次的资产 (api-contracts §2)
    /// 接受 `true`/`false`/`1`/`0`(与 api-contracts.md §2.1 示例 `duplicates_only=1` 一致)
    #[serde(default, deserialize_with = "deserialize_bool_lenient")]
    pub duplicates_only: Option<bool>,
}

/// 宽容 bool 反序列化 — 接受 `true`/`false`/`1`/`0`(serde_urlencoded 默认只支持前者)
fn deserialize_bool_lenient<'de, D>(deserializer: D) -> Result<Option<bool>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    use serde::de::Error;
    let s: Option<String> = Option::deserialize(deserializer)?;
    Ok(match s.as_deref() {
        Some("true") | Some("1") => Some(true),
        Some("false") | Some("0") => Some(false),
        Some(other) => {
            return Err(D::Error::custom(format!(
                "duplicates_only 必须是 true/false/1/0,收到: {other}"
            )))
        }
        None => None,
    })
}

fn default_page() -> u32 {
    1
}
fn default_page_size() -> u32 {
    50
}
fn default_sort_order() -> String {
    "desc".to_string()
}

/// 分页资产响应
#[derive(Debug, Serialize)]
pub struct PaginatedAssets {
    pub data: Vec<AssetSummary>,
    pub page: u32,
    pub page_size: u32,
    pub total: i64,
}

/// 批量删除请求
#[derive(Debug, Clone, Deserialize)]
pub struct BatchDeleteRequest {
    pub ids: Vec<i64>,
}

/// 批量删除响应
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchDeleteResponse {
    pub deleted: u32,
    pub failed: Vec<BatchDeleteFailure>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchDeleteFailure {
    pub id: i64,
    pub reason: String,
}

/// 收藏切换请求
#[derive(Debug, Clone, Deserialize)]
pub struct FavoriteRequest {
    pub is_favorite: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    /// AssetFileType::from_ext — 有效扩展名
    #[test]
    fn test_from_ext_valid() {
        assert_eq!(AssetFileType::from_ext(".png"), Some(AssetFileType::Image));
        assert_eq!(AssetFileType::from_ext(".MP4"), Some(AssetFileType::Video));
        assert_eq!(AssetFileType::from_ext(".mp3"), Some(AssetFileType::Audio));
        assert_eq!(
            AssetFileType::from_ext(".glb"),
            Some(AssetFileType::Model3d)
        );
        assert_eq!(AssetFileType::from_ext(".txt"), Some(AssetFileType::Text));
    }

    /// AssetFileType::from_ext — 未知扩展名返回 None
    #[test]
    fn test_from_ext_unknown() {
        assert_eq!(AssetFileType::from_ext(".xyz"), None);
        assert_eq!(AssetFileType::from_ext(""), None);
    }

    /// AssetFileType::as_str → DB 字符串
    #[test]
    fn test_as_str() {
        assert_eq!(AssetFileType::Image.as_str(), "image");
        assert_eq!(AssetFileType::Video.as_str(), "video");
        assert_eq!(AssetFileType::Audio.as_str(), "audio");
        assert_eq!(AssetFileType::Model3d.as_str(), "3d_model");
        assert_eq!(AssetFileType::Text.as_str(), "text");
    }

    /// AssetFileType::from_db_str 双向转换
    #[test]
    fn test_from_db_str_roundtrip() {
        for ft in &[
            AssetFileType::Image,
            AssetFileType::Video,
            AssetFileType::Audio,
            AssetFileType::Model3d,
            AssetFileType::Text,
        ] {
            let s = ft.as_str();
            let back = AssetFileType::from_db_str(s);
            assert_eq!(back, Some(*ft));
        }
    }

    /// AssetFileType::from_db_str 无效输入
    #[test]
    fn test_from_db_str_invalid() {
        assert_eq!(AssetFileType::from_db_str("invalid"), None);
    }

    /// AssetSummary From<AssetRow>
    #[test]
    fn test_asset_summary_from_row() {
        let row = AssetRow {
            id: 1,
            file_path: "/tmp/test.png".into(),
            parent_path: None,
            file_name: "test.png".into(),
            file_size: Some(1024),
            file_hash: Some("abc".into()),
            mime_type: Some("image/png".into()),
            file_type: "image".into(),
            file_ext: Some(".png".into()),
            created_time: None,
            modified_time: None,
            last_scanned: None,
            thumbnail_path: None,
            is_favorite: true,
            technical_meta: None,
            mount_id: None,
            created_at: "2026-01-01".into(),
            updated_at: "2026-01-01".into(),
        };
        let summary: AssetSummary = row.into();
        assert_eq!(summary.id, 1);
        assert_eq!(summary.file_name, "test.png");
        assert!(summary.is_favorite);
    }

    /// AssetListQuery 默认值
    #[test]
    fn test_asset_list_query_defaults() {
        let query = AssetListQuery {
            page: default_page(),
            page_size: default_page_size(),
            file_type: None,
            search: None,
            favorite_only: None,
            sort_by: None,
            sort_order: default_sort_order(),
            mount_id: None,
            duplicates_only: None,
        };
        assert_eq!(query.page, 1);
        assert_eq!(query.page_size, 50);
        assert_eq!(query.sort_order, "desc");
    }
}
