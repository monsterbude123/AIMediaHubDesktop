// ── Model Domain Struct ──
// V2 决策: D-3 hash 互斥双列 / D-5 3 字段 / D-11 model_type 单值
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

use super::enums::{validate_model_type_single, validate_storage, VALID_STORAGE};

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Model {
    pub id: i64,
    pub name: String,
    pub file_path: String,
    pub file_size: Option<i64>,
    pub model_type: Option<String>,
    pub model_family: Option<String>,
    pub framework: Option<String>,
    pub blake3_hash: Option<String>,
    pub sha256_hash: Option<String>,
    pub hash_algorithm: Option<String>,
    pub hash_computed_at: Option<String>,
    // D-5 附属文件 3 字段
    pub cm_info_path: Option<String>,
    pub preview_image_path: Option<String>,
    pub yaml_path: Option<String>,
    pub source: Option<String>,
    pub storage: String,
    pub is_archived: bool,
    pub is_favorite: bool,
    pub rating: Option<f64>,
    pub description: Option<String>,
    pub civitai_model_id: Option<String>,
    pub civitai_version_id: Option<String>,
    pub huggingface_repo_id: Option<String>,
    pub modelscope_model_id: Option<String>,
    pub aigc_meta: Option<String>,
    pub preview_paths: Option<String>,
    pub lifecycle_state: String,
    pub last_scanned_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

impl Model {
    /// D-3: 验证 hash 互斥双列 + algorithm 字段一致
    pub fn validate_hash_mutex(&self) -> Result<(), String> {
        let has_blake3 = self.blake3_hash.is_some();
        let has_sha256 = self.sha256_hash.is_some();
        if has_blake3 == has_sha256 {
            return Err(format!(
                "hash_mutex: blake3={has_blake3}, sha256={has_sha256}, expected exactly one"
            ));
        }
        if has_blake3 && self.hash_algorithm.as_deref() != Some("blake3") {
            return Err("hash_algorithm must be 'blake3' when blake3_hash is set".into());
        }
        if has_sha256 && self.hash_algorithm.as_deref() != Some("sha256") {
            return Err("hash_algorithm must be 'sha256' when sha256_hash is set".into());
        }
        Ok(())
    }

    /// 验证 storage 枚举
    pub fn validate_storage(&self) -> Result<(), String> {
        validate_storage(&self.storage)
    }

    /// D-11: 验证 model_type 单值（拒绝数组）
    pub fn validate_model_type_single(&self) -> Result<(), String> {
        match &self.model_type {
            Some(mt) => validate_model_type_single(mt),
            None => Ok(()),
        }
    }
}

/// D-5 附属文件 patch payload（PUT/PATCH auxiliary-files 端点）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AuxiliaryFilesPatch {
    pub cm_info_path: Option<String>,
    pub preview_image_path: Option<String>,
    pub yaml_path: Option<String>,
}

/// 校验 storage 枚举（顶层函数,供 API 层调用）
pub fn is_valid_storage(s: &str) -> bool {
    VALID_STORAGE.contains(&s)
}

/// D-11: 显式拒绝 model_types 数组字段（PATCH 端点守卫）
pub fn reject_model_types_array(body: &serde_json::Value) -> Result<(), String> {
    if let Some(obj) = body.as_object() {
        if obj.contains_key("model_types") {
            return Err(
                "model_types array is not allowed; use single-value 'model_type' (D-11)".into(),
            );
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_test_model() -> Model {
        Model {
            id: 1,
            name: "test".to_string(),
            file_path: "/tmp/test.safetensors".to_string(),
            file_size: Some(1000),
            model_type: Some("checkpoint".to_string()),
            model_family: Some("sdxl".to_string()),
            framework: Some("safetensors".to_string()),
            blake3_hash: Some("a".repeat(64)),
            sha256_hash: None,
            hash_algorithm: Some("blake3".to_string()),
            hash_computed_at: None,
            cm_info_path: None,
            preview_image_path: None,
            yaml_path: None,
            source: Some("local_scan".to_string()),
            storage: "hot".to_string(),
            is_archived: false,
            is_favorite: false,
            rating: Some(4.0),
            description: None,
            civitai_model_id: None,
            civitai_version_id: None,
            huggingface_repo_id: None,
            modelscope_model_id: None,
            aigc_meta: None,
            preview_paths: None,
            lifecycle_state: "scanned".to_string(),
            last_scanned_at: None,
            created_at: "2026-07-13T00:00:00Z".to_string(),
            updated_at: "2026-07-13T00:00:00Z".to_string(),
        }
    }

    #[test]
    fn test_hash_mutex_blake3_only_ok() {
        let m = make_test_model();
        assert!(m.validate_hash_mutex().is_ok());
    }

    #[test]
    fn test_hash_mutex_both_null_fail() {
        let mut m = make_test_model();
        m.blake3_hash = None;
        m.sha256_hash = None;
        m.hash_algorithm = None;
        assert!(m.validate_hash_mutex().is_err());
    }

    #[test]
    fn test_hash_mutex_both_set_fail() {
        let mut m = make_test_model();
        m.sha256_hash = Some("b".repeat(64));
        assert!(m.validate_hash_mutex().is_err());
    }

    #[test]
    fn test_storage_default_hot() {
        let m = make_test_model();
        assert!(m.validate_storage().is_ok());
    }

    #[test]
    fn test_model_type_d11_single_value() {
        let m = make_test_model();
        assert!(m.validate_model_type_single().is_ok());
    }

    #[test]
    fn test_d11_reject_model_types_array() {
        let body = serde_json::json!({"model_types": ["a", "b"]});
        assert!(reject_model_types_array(&body).is_err());

        let body2 = serde_json::json!({"model_type": "checkpoint"});
        assert!(reject_model_types_array(&body2).is_ok());
    }
}
