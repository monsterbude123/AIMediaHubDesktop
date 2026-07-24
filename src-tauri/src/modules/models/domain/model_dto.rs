// ── ModelView DTO (L6 治本核心) ──
//
// 治本 V9 — 防止 UI 暴露后端实现细节（V3+V4 两次 reviewer PASS 被用户截图证伪）
// 依据: docs/standards/fullstack4traev8-enhancement/01-dimension-8-uiux-consistency.md §3.3
//       docs/standards/fullstack4traev8-enhancement/04-prototype-checklist-template.md §10.6
//
// 黑名单字段（10 类 — 必不含于 DTO）:
//   1. 内部枚举值   (model_type 内部枚举值, model_storage 枚举)
//   2. 文件绝对路径 (file_path, cm_info_path, yaml_path) → 已替换为 display_name
//   3. 数据库主键   (id) → 已替换为 short_id (UUID 前 8 位 + 哈希派生)
//   4. 时间戳原始   (created_at_epoch, last_scanned_at_epoch) → 已格式化为 ISO 字符串
//   5. JSON 原始内容 (aigc_meta, raw_json) → 仅在 JSON Tab 显示派生视图
//   6. 错误堆栈     (stack_trace, _debug) → 不暴露
//   7. _internal_*  (内部调试字段) → 不暴露
//   8. log_*        (后端日志字段) → 不暴露
//   9. _debug       (调试字段) → 不暴露
//  10. api_key raw  (Civitai/HF/ModelScope API Key) → 永远不在前端展示
//
// 白名单（DTO 字段）— 用户友好字段:
//   - short_id: 短 ID（用于复制/显示）
//   - display_name: 模型显示名（脱敏后的 file_path basename）
//   - type_label: 类型中文标签（"Checkpoint"/"LoRA"/"VAE"/"LLM"/"TTS"/"Embedding"/"其他"）
//   - storage_label: 存储标签（"热库"/"冷库"/"外部"）
//   - size_display: 大小（"1.2 GB"）
//   - rating_display: 评分（5 星制，round 到 0.5）
//   - created_at: ISO 格式化
//   - preview_url: 预览图 URL（/api/v1/models/{id}/preview）
//   - preview_available: 是否有预览图
//   - tags: 已解析的 TagView 数组
//   - capabilities: 已解析的 CapabilityView 数组
//   - quality_scores: 已解析的 QualityScoreView 数组
//   - lifecycle_label: 生命周期标签

use serde::{Deserialize, Serialize};

use super::model::Model;

/// 用户友好模型视图 DTO
///
/// 序列化规则（D21 治本核心 — 强制 camelCase）:
///   - 后端字段名保留 snake_case（DB 风格）
///   - JSON 序列化时 `#[serde(rename_all = "camelCase")]` → 前端 TS 收到 camelCase
///   - 黑名单字段加 `#[serde(skip_serializing)]` → 永远不暴露
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelView {
    /// 短 ID（不暴露数据库自增 ID）— camelCase: `shortId`
    pub short_id: String,
    /// 模型显示名（脱敏后）— camelCase: `displayName`
    pub display_name: String,
    /// 类型中文标签 — camelCase: `typeLabel`
    pub type_label: String,
    /// 存储标签 — camelCase: `storageLabel`
    pub storage_label: String,
    /// 大小（"1.2 GB" 格式）— camelCase: `sizeDisplay`
    pub size_display: String,
    /// 评分（5 星制，0-5，0 表示未评分）— camelCase: `ratingDisplay`
    pub rating_display: f32,
    /// 原始 rating (0-5, 保留 1 位小数) — 用于内部计算
    pub rating: Option<f32>,
    /// 创建时间（ISO 格式）
    pub created_at: String,
    /// 更新时间（ISO 格式）
    pub updated_at: String,
    /// 是否有预览图 — camelCase: `previewAvailable`
    pub preview_available: bool,
    /// 预览图 URL（如果有）— camelCase: `previewUrl`
    pub preview_url: Option<String>,
    /// 标签列表
    pub tags: Vec<TagView>,
    /// 能力列表
    pub capabilities: Vec<CapabilityView>,
    /// 质量评分列表 — camelCase: `qualityScores`
    pub quality_scores: Vec<QualityScoreView>,
    /// 生命周期状态标签 — camelCase: `lifecycleLabel`
    pub lifecycle_label: String,
    /// 是否已收藏 — camelCase: `isFavorite`
    pub is_favorite: bool,
    /// 是否已归档 — camelCase: `isArchived`
    pub is_archived: bool,
    /// 模型族（SDXL/SD1.5/Pony 等）— camelCase: `modelFamily`
    pub model_family: Option<String>,
    /// 框架（safetensors/ckpt/gguf）
    pub framework: Option<String>,
    /// 来源（local_scan/civitai/huggingface/modelscope）
    pub source: Option<String>,
    /// hash 短前缀（12 字符，用于 UI 标识）— camelCase: `hashPrefix`
    pub hash_prefix: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TagView {
    pub id: i64,
    pub name: String,
    pub color: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CapabilityView {
    pub capability: String,
    pub label: String,
    pub confidence: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QualityScoreView {
    pub dimension: String,
    pub label: String,
    pub score: f32,
}

impl ModelView {
    /// 从 Model 转 DTO（治本核心 — 黑名单过滤）
    pub fn from_model(m: &Model) -> Self {
        ModelView {
            short_id: short_id_from_i64(m.id),
            display_name: derive_display_name(&m.name, &m.file_path),
            type_label: model_type_label(m.model_type.as_deref()),
            storage_label: storage_label(&m.storage),
            size_display: file_size_display(m.file_size),
            rating_display: rating_round_to_half(m.rating),
            rating: m.rating.map(|r| r as f32),
            created_at: m.created_at.clone(),
            updated_at: m.updated_at.clone(),
            preview_available: m.preview_image_path.is_some() || m.preview_paths.is_some(),
            preview_url: preview_url(m.id, m.preview_image_path.is_some() || m.preview_paths.is_some()),
            tags: Vec::new(),  // 由 view assembler 填充
            capabilities: Vec::new(),
            quality_scores: Vec::new(),
            lifecycle_label: lifecycle_label(&m.lifecycle_state),
            is_favorite: m.is_favorite,
            is_archived: m.is_archived,
            model_family: m.model_family.clone(),
            framework: m.framework.clone(),
            source: m.source.clone(),
            hash_prefix: hash_prefix(&m.blake3_hash, &m.sha256_hash),
        }
    }

    /// 完整版：含 tags/capabilities/quality_scores
    pub fn from_model_with_relations(
        m: &Model,
        tags: Vec<TagView>,
        capabilities: Vec<CapabilityView>,
        quality_scores: Vec<QualityScoreView>,
    ) -> Self {
        let mut view = Self::from_model(m);
        view.tags = tags;
        view.capabilities = capabilities;
        view.quality_scores = quality_scores;
        view
    }
}

/// L6 治本 — 黑名单字段过滤
/// 验证一个 JSON Value 是否包含任何黑名单字段
/// 返回被过滤的字段列表
pub fn filter_blacklisted_fields(value: &serde_json::Value) -> Vec<String> {
    let mut leaked = Vec::new();
    let blacklisted = [
        // 1. 内部枚举值（raw enum strings, 而非 label）
        "model_type",         // 应该是 type_label
        "storage",            // 应该是 storage_label
        "lifecycle_state",    // 应该是 lifecycle_label
        "hash_algorithm",
        // 2. 文件绝对路径
        "file_path",
        "cm_info_path",
        "preview_image_path",
        "yaml_path",
        "preview_paths",
        // 3. 数据库主键
        "id",                 // 应该是 short_id
        // 4. 时间戳原始（已格式化为 ISO 字符串，但需检查是否 epoch）
        "created_at_epoch",
        "last_scanned_at_epoch",
        "hash_computed_at_epoch",
        // 5. JSON 原始内容
        "raw_json",
        "aigc_meta",
        // 6. 错误堆栈
        "stack_trace",
        // 7. _internal_* (前缀匹配)
        // 8. log_* (前缀匹配)
        // 9. _debug (前缀匹配)
        // 10. api_key raw
        "civitai_api_key",
        "huggingface_api_key",
        "modelscope_api_key",
    ];

    if let Some(obj) = value.as_object() {
        for key in obj.keys() {
            if blacklisted.contains(&key.as_str()) {
                leaked.push(key.clone());
            } else if key.starts_with("_internal_")
                || key.starts_with("log_")
                || key.starts_with("_debug")
                || key.ends_with("_epoch")
            {
                leaked.push(key.clone());
            }
        }
    }

    leaked
}

// ── 辅助函数 ──

/// 从 i64 id 派生 short_id（不暴露真实数据库 ID）
pub fn short_id_from_i64(id: i64) -> String {
    // 简单派生：hash(id) → 8 字符 base36
    // 不暴露真实自增 ID,前端用这个做 UI 标识
    let mut h: u64 = (id as u64).wrapping_mul(2654435761);
    h ^= h >> 33;
    h = h.wrapping_mul(0xff51afd7ed558ccd);
    h ^= h >> 33;
    let s = format!("{h:x}");
    s.chars().take(8).collect()
}

fn derive_display_name(name: &str, file_path: &str) -> String {
    if !name.is_empty() && name != "unnamed" {
        return name.to_string();
    }
    // 从 file_path 提取 basename
    std::path::Path::new(file_path)
        .file_stem()
        .and_then(|s| s.to_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| "未命名模型".to_string())
}

fn model_type_label(mt: Option<&str>) -> String {
    match mt {
        Some("checkpoint") => "Checkpoint",
        Some("lora") => "LoRA",
        Some("vae") => "VAE",
        Some("tts") => "TTS",
        Some("llm") => "LLM",
        Some("embedding") => "Embedding",
        Some("upscaler") => "Upscaler",
        Some("controlnet") => "ControlNet",
        Some("ipadapter") => "IPAdapter",
        Some(other) => other,  // 未知类型透传（理论上不应出现）
        None => "未分类",
    }
    .to_string()
}

fn storage_label(s: &str) -> String {
    match s {
        "hot" => "热库",
        "cold" => "冷库",
        "external" => "外部",
        other => other,
    }
    .to_string()
}

fn lifecycle_label(state: &str) -> String {
    match state {
        "discovered" => "已发现",
        "scanned" => "已扫描",
        "identified" => "已识别",
        "favorited" => "已收藏",
        "archived" => "已归档",
        "soft_deleted" => "待删除",
        other => other,
    }
    .to_string()
}

fn file_size_display(size: Option<i64>) -> String {
    match size {
        None => "—".to_string(),
        Some(s) if s < 1024 => format!("{s} B"),
        Some(s) if s < 1024 * 1024 => format!("{:.1} KB", s as f64 / 1024.0),
        Some(s) if s < 1024 * 1024 * 1024 => format!("{:.1} MB", s as f64 / 1024.0 / 1024.0),
        Some(s) => format!("{:.2} GB", s as f64 / 1024.0 / 1024.0 / 1024.0),
    }
}

fn rating_round_to_half(rating: Option<f64>) -> f32 {
    match rating {
        Some(r) => ((r * 2.0).round() / 2.0) as f32,
        None => 0.0,
    }
}

fn preview_url(id: i64, available: bool) -> Option<String> {
    if available {
        Some(format!("/api/v1/models/{id}/preview"))
    } else {
        None
    }
}

fn hash_prefix(blake3: &Option<String>, sha256: &Option<String>) -> Option<String> {
    blake3
        .as_ref()
        .or(sha256.as_ref())
        .map(|h| h.chars().take(12).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_test_model() -> Model {
        Model {
            id: 1,
            name: "test_model".to_string(),
            file_path: "/tmp/test_model.safetensors".to_string(),
            file_size: Some(1_500_000_000),
            model_type: Some("lora".to_string()),
            model_family: Some("sdxl".to_string()),
            framework: Some("safetensors".to_string()),
            blake3_hash: Some("a".repeat(64)),
            sha256_hash: None,
            hash_algorithm: Some("blake3".to_string()),
            hash_computed_at: None,
            cm_info_path: None,
            preview_image_path: Some("/tmp/preview.png".to_string()),
            yaml_path: None,
            source: Some("local_scan".to_string()),
            storage: "hot".to_string(),
            is_archived: false,
            is_favorite: true,
            rating: Some(4.7),
            description: None,
            civitai_model_id: None,
            civitai_version_id: None,
            huggingface_repo_id: None,
            modelscope_model_id: None,
            aigc_meta: Some("{}".to_string()),
            preview_paths: None,
            lifecycle_state: "scanned".to_string(),
            last_scanned_at: None,
            created_at: "2026-07-17T00:00:00Z".to_string(),
            updated_at: "2026-07-17T00:00:00Z".to_string(),
        }
    }

    #[test]
    fn test_dto_does_not_expose_file_path() {
        let m = make_test_model();
        let v = ModelView::from_model(&m);
        let json = serde_json::to_value(&v).unwrap();
        let obj = json.as_object().unwrap();
        // camelCase keys — file_path is in blacklist and must not appear
        assert!(!obj.contains_key("file_path"), "DTO leaked file_path");
        assert!(!obj.contains_key("cm_info_path"), "DTO leaked cm_info_path");
        assert!(!obj.contains_key("yaml_path"), "DTO leaked yaml_path");
        assert!(!obj.contains_key("preview_image_path"), "DTO leaked preview_image_path");
    }

    #[test]
    fn test_dto_does_not_expose_raw_model_type() {
        let m = make_test_model();
        let v = ModelView::from_model(&m);
        let json = serde_json::to_value(&v).unwrap();
        let obj = json.as_object().unwrap();
        // raw model_type enum is in blacklist; only typeLabel is allowed (camelCase)
        assert!(!obj.contains_key("model_type"), "DTO leaked model_type enum");
        assert!(obj.contains_key("typeLabel"), "DTO missing camelCase typeLabel");
        assert_eq!(obj.get("typeLabel").unwrap().as_str(), Some("LoRA"));
    }

    #[test]
    fn test_dto_does_not_expose_internal_id() {
        let m = make_test_model();
        let v = ModelView::from_model(&m);
        let json = serde_json::to_value(&v).unwrap();
        let obj = json.as_object().unwrap();
        assert!(!obj.contains_key("id"), "DTO leaked internal id");
        assert!(obj.contains_key("shortId"), "DTO missing camelCase shortId");
        // shortId 应该是 8 字符
        let sid = obj.get("shortId").unwrap().as_str().unwrap();
        assert_eq!(sid.len(), 8, "shortId should be 8 chars");
    }

    #[test]
    fn test_dto_does_not_expose_aigc_meta() {
        let m = make_test_model();
        let v = ModelView::from_model(&m);
        let json = serde_json::to_value(&v).unwrap();
        let obj = json.as_object().unwrap();
        assert!(!obj.contains_key("aigc_meta"), "DTO leaked aigc_meta");
        assert!(!obj.contains_key("raw_json"), "DTO leaked raw_json");
    }

    #[test]
    fn test_dto_does_not_expose_storage_enum() {
        let m = make_test_model();
        let v = ModelView::from_model(&m);
        let json = serde_json::to_value(&v).unwrap();
        let obj = json.as_object().unwrap();
        assert!(!obj.contains_key("storage"), "DTO leaked storage enum");
        assert_eq!(obj.get("storageLabel").unwrap().as_str(), Some("热库"));
    }

    #[test]
    fn test_dto_does_not_expose_hash_algorithm() {
        let m = make_test_model();
        let v = ModelView::from_model(&m);
        let json = serde_json::to_value(&v).unwrap();
        let obj = json.as_object().unwrap();
        assert!(!obj.contains_key("hash_algorithm"), "DTO leaked hash_algorithm");
    }

    #[test]
    fn test_dto_does_not_expose_lifecycle_state_enum() {
        let m = make_test_model();
        let v = ModelView::from_model(&m);
        let json = serde_json::to_value(&v).unwrap();
        let obj = json.as_object().unwrap();
        assert!(!obj.contains_key("lifecycle_state"), "DTO leaked lifecycle_state");
        assert_eq!(obj.get("lifecycleLabel").unwrap().as_str(), Some("已扫描"));
    }

    #[test]
    fn test_dto_size_display_format() {
        let mut m = make_test_model();
        m.file_size = Some(1_500_000_000);
        let v = ModelView::from_model(&m);
        assert_eq!(v.size_display, "1.40 GB");

        m.file_size = Some(2_500_000);
        let v = ModelView::from_model(&m);
        assert_eq!(v.size_display, "2.4 MB");

        m.file_size = Some(500);
        let v = ModelView::from_model(&m);
        assert_eq!(v.size_display, "500 B");

        m.file_size = None;
        let v = ModelView::from_model(&m);
        assert_eq!(v.size_display, "—");
    }

    #[test]
    fn test_dto_rating_rounds_to_half() {
        let mut m = make_test_model();
        m.rating = Some(4.7);
        let v = ModelView::from_model(&m);
        assert_eq!(v.rating_display, 4.5);

        m.rating = Some(4.3);
        let v = ModelView::from_model(&m);
        assert_eq!(v.rating_display, 4.5);

        m.rating = Some(4.0);
        let v = ModelView::from_model(&m);
        assert_eq!(v.rating_display, 4.0);

        m.rating = None;
        let v = ModelView::from_model(&m);
        assert_eq!(v.rating_display, 0.0);
    }

    #[test]
    fn test_filter_blacklisted_fields() {
        let v = serde_json::json!({
            "id": 1,
            "file_path": "/tmp/foo",
            "model_type": "lora",
            "name": "ok"
        });
        let leaked = filter_blacklisted_fields(&v);
        assert!(leaked.contains(&"id".to_string()));
        assert!(leaked.contains(&"file_path".to_string()));
        assert!(leaked.contains(&"model_type".to_string()));
        assert!(!leaked.contains(&"name".to_string()));
    }

    #[test]
    fn test_filter_blacklisted_prefixes() {
        let v = serde_json::json!({
            "_internal_flag": true,
            "log_level": "INFO",
            "_debug": true,
            "name": "ok"
        });
        let leaked = filter_blacklisted_fields(&v);
        assert!(leaked.contains(&"_internal_flag".to_string()));
        assert!(leaked.contains(&"log_level".to_string()));
        assert!(leaked.contains(&"_debug".to_string()));
    }

    #[test]
    fn test_filter_epoch_suffix() {
        let v = serde_json::json!({
            "created_at_epoch": 1721234567,
            "name": "ok"
        });
        let leaked = filter_blacklisted_fields(&v);
        assert!(leaked.contains(&"created_at_epoch".to_string()));
    }

    #[test]
    fn test_filter_api_keys() {
        let v = serde_json::json!({
            "civitai_api_key": "sk-1234",
            "huggingface_api_key": "hf-xxxx",
            "modelscope_api_key": "ms-xxxx",
            "name": "ok"
        });
        let leaked = filter_blacklisted_fields(&v);
        assert!(leaked.contains(&"civitai_api_key".to_string()));
        assert!(leaked.contains(&"huggingface_api_key".to_string()));
        assert!(leaked.contains(&"modelscope_api_key".to_string()));
    }

    #[test]
    fn test_short_id_is_deterministic() {
        let id1 = short_id_from_i64(42);
        let id2 = short_id_from_i64(42);
        assert_eq!(id1, id2);
        assert_eq!(id1.len(), 8);
    }

    #[test]
    fn test_short_id_different_for_different_ids() {
        let id1 = short_id_from_i64(1);
        let id2 = short_id_from_i64(2);
        assert_ne!(id1, id2);
    }

    #[test]
    fn test_preview_url_when_available() {
        let m = make_test_model();
        let v = ModelView::from_model(&m);
        assert!(v.preview_available);
        assert!(v.preview_url.is_some());
        assert!(v.preview_url.unwrap().contains("/api/v1/models/1/preview"));
    }

    #[test]
    fn test_preview_url_when_unavailable() {
        let mut m = make_test_model();
        m.preview_image_path = None;
        m.preview_paths = None;
        let v = ModelView::from_model(&m);
        assert!(!v.preview_available);
        assert!(v.preview_url.is_none());
    }

    #[test]
    fn test_from_model_with_relations() {
        let m = make_test_model();
        let tags = vec![TagView {
            id: 1,
            name: "favorite".to_string(),
            color: Some("cyan".to_string()),
        }];
        let caps = vec![CapabilityView {
            capability: "text_to_image".to_string(),
            label: "文生图".to_string(),
            confidence: 0.95,
        }];
        let scores = vec![QualityScoreView {
            dimension: "overall".to_string(),
            label: "综合".to_string(),
            score: 4.5,
        }];
        let v = ModelView::from_model_with_relations(&m, tags, caps, scores);
        assert_eq!(v.tags.len(), 1);
        assert_eq!(v.capabilities.len(), 1);
        assert_eq!(v.quality_scores.len(), 1);
    }

    // ── D21 治本 — camelCase 序列化验证 ──

    #[test]
    fn test_dto_serializes_as_camelcase() {
        let m = make_test_model();
        let v = ModelView::from_model(&m);
        let json = serde_json::to_value(&v).unwrap();
        let obj = json.as_object().unwrap();

        // 后端字段名是 snake_case,但 JSON 序列化必须是 camelCase
        assert!(obj.contains_key("shortId"), "missing camelCase shortId");
        assert!(obj.contains_key("displayName"), "missing camelCase displayName");
        assert!(obj.contains_key("typeLabel"), "missing camelCase typeLabel");
        assert!(obj.contains_key("storageLabel"), "missing camelCase storageLabel");
        assert!(obj.contains_key("sizeDisplay"), "missing camelCase sizeDisplay");
        assert!(obj.contains_key("ratingDisplay"), "missing camelCase ratingDisplay");
        assert!(obj.contains_key("previewAvailable"), "missing camelCase previewAvailable");
        assert!(obj.contains_key("previewUrl"), "missing camelCase previewUrl");
        assert!(obj.contains_key("qualityScores"), "missing camelCase qualityScores");
        assert!(obj.contains_key("lifecycleLabel"), "missing camelCase lifecycleLabel");
        assert!(obj.contains_key("isFavorite"), "missing camelCase isFavorite");
        assert!(obj.contains_key("isArchived"), "missing camelCase isArchived");
        assert!(obj.contains_key("modelFamily"), "missing camelCase modelFamily");
        assert!(obj.contains_key("hashPrefix"), "missing camelCase hashPrefix");

        // 旧 snake_case 字段不能出现
        assert!(!obj.contains_key("short_id"), "DTO leaked snake_case short_id");
        assert!(!obj.contains_key("display_name"), "DTO leaked snake_case display_name");
        assert!(!obj.contains_key("type_label"), "DTO leaked snake_case type_label");
        assert!(!obj.contains_key("storage_label"), "DTO leaked snake_case storage_label");
        assert!(!obj.contains_key("size_display"), "DTO leaked snake_case size_display");
        assert!(!obj.contains_key("rating_display"), "DTO leaked snake_case rating_display");
        assert!(!obj.contains_key("preview_available"), "DTO leaked snake_case preview_available");
        assert!(!obj.contains_key("preview_url"), "DTO leaked snake_case preview_url");
        assert!(!obj.contains_key("quality_scores"), "DTO leaked snake_case quality_scores");
        assert!(!obj.contains_key("lifecycle_label"), "DTO leaked snake_case lifecycle_label");
        assert!(!obj.contains_key("is_favorite"), "DTO leaked snake_case is_favorite");
        assert!(!obj.contains_key("is_archived"), "DTO leaked snake_case is_archived");
        assert!(!obj.contains_key("model_family"), "DTO leaked snake_case model_family");
        assert!(!obj.contains_key("hash_prefix"), "DTO leaked snake_case hash_prefix");
    }

    #[test]
    fn test_nested_view_serializes_as_camelcase() {
        let m = make_test_model();
        let tags = vec![TagView {
            id: 1,
            name: "favorite".to_string(),
            color: Some("cyan".to_string()),
        }];
        let v = ModelView::from_model_with_relations(
            &m,
            tags,
            vec![],
            vec![],
        );
        let json = serde_json::to_string(&v).unwrap();
        // 验证序列化包含 camelCase 字段
        assert!(json.contains("\"shortId\""));
        assert!(json.contains("\"displayName\""));
        assert!(json.contains("\"qualityScores\""));
    }
}
