// ── 模型下载路径生成 (T22-C) ──
//
// 路径规则: <root>/<model_type>/<base_model>/<filename>
// 严格按用户指定,不做额外归一化。
//
// sanitize 规则:
//   1. filename 非法字符 (\ / : * ? " < > |) 替换为 `_`
//   2. base_model 转小写,`.` 替换为 `_` (Flux.1.Dev → flux_1_dev)
//   3. model_type 必须在 9 个单值枚举中 (checkpoint/lora/vae/tts/llm/embedding/upscaler/controlnet/ipadapter)
//      否则报 907011
//
// ponytail: 纯函数,与下载解耦 | 触发条件: 新增 model_type / 路径层级时评审

use std::path::{Path, PathBuf};

/// 9 个 model_type 单值 (D-11),与 modules/models/domain/enums.rs::VALID_MODEL_TYPES 一致
/// 副本维护原因:避免 workers 层与 domain 层循环依赖(workers 不依赖 domain)
const VALID_MODEL_TYPES: &[&str] = &[
    "checkpoint",
    "lora",
    "vae",
    "tts",
    "llm",
    "embedding",
    "upscaler",
    "controlnet",
    "ipadapter",
];

/// 生成下载目标绝对路径
///
/// 路径规则: `<root>/<model_type>/<base_model>/<filename>`
///
/// 失败: filename 经 sanitize 后为空 / model_type 不合法
pub fn generate_target_path(
    root: &Path,
    model_type: &str,
    base_model: &str,
    filename: &str,
) -> Result<PathBuf, String> {
    // 1) model_type 校验
    if !VALID_MODEL_TYPES.contains(&model_type) {
        return Err(format!(
            "invalid model_type: '{model_type}', expected one of [{}] (907011)",
            VALID_MODEL_TYPES.join(", ")
        ));
    }

    // 2) filename sanitize: 非法字符 → _
    let safe_filename = sanitize_filename(filename);
    if safe_filename.is_empty() || safe_filename.chars().all(|c| c == '_') {
        return Err(format!("filename is empty after sanitization: '{filename}'"));
    }

    // 3) base_model sanitize: lowercase + . → _
    let safe_base_model = sanitize_base_model(base_model);
    if safe_base_model.is_empty() {
        return Err(format!("base_model is empty after sanitization: '{base_model}'"));
    }

    Ok(root
        .join(model_type)
        .join(safe_base_model)
        .join(safe_filename))
}

/// 替换非法文件名字符 (\ / : * ? " < > |) 为 `_`
pub fn sanitize_filename(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .collect()
}

/// base_model 归一化: lowercase + `.` 替换为 `_`
pub fn sanitize_base_model(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .map(|c| if c == '.' { '_' } else { c })
        .filter(|c| !c.is_control())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanitize_filename_illegal_chars() {
        assert_eq!(sanitize_filename("foo/bar:baz.safetensors"), "foo_bar_baz.safetensors");
        assert_eq!(sanitize_filename("normal.safetensors"), "normal.safetensors");
        assert_eq!(sanitize_filename("a\\b:c*d?e\"f<g>h|i"), "a_b_c_d_e_f_g_h_i");
    }

    #[test]
    fn test_sanitize_base_model_lowercase_dots() {
        assert_eq!(sanitize_base_model("SDXL"), "sdxl");
        assert_eq!(sanitize_base_model("Flux.1.Dev"), "flux_1_dev");
        assert_eq!(sanitize_base_model("sd_1.5"), "sd_1_5");
    }

    #[test]
    fn test_generate_target_path_empty_filename_rejected() {
        let root = std::path::Path::new("/data");
        let err = generate_target_path(root, "lora", "sdxl", "////").unwrap_err();
        assert!(err.contains("filename is empty"), "got: {err}");
    }
}
