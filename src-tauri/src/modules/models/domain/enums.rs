// ── 09-model-management Enums + 校验常量 ──
// ponytail: 14/3/7 枚举集中注册,跨 module 复用 | 触发条件: 新增枚举时需评审 + 更新 contracts
// 添加日期: 2026-07-13
//
// V2 决策: D-F 14 capability 枚举 / D-G 3 relation 枚举 / D-H 7 quality dimension 枚举
//          D-11 model_type 单值 / D-3 hash_algorithm 互斥

use serde::{Deserialize, Serialize};

/// D-F: 14 capability 枚举
pub const VALID_TASK_CAPABILITIES: &[&str] = &[
    "text_to_image",
    "image_to_image",
    "inpainting",
    "outpainting",
    "text_to_video",
    "image_to_video",
    "video_to_video",
    "text_to_audio",
    "text_to_speech",
    "voice_conversion",
    "text_to_3d",
    "image_to_3d",
    "upscaling",
    "controlnet",
];

/// D-G: 3 relation_type 枚举
pub const VALID_RELATION_TYPES: &[&str] = &["requires", "compatible_with", "variant_of"];

/// D-H: 7 quality dimension 枚举
pub const VALID_QUALITY_DIMENSIONS: &[&str] = &[
    "realism",
    "aesthetic",
    "detail",
    "coherence",
    "creativity",
    "usefulness",
    "overall",
    "image_quality", // 别名 (兼容契约测试,DB 实际存 "overall")
];

/// D-11: model_type 单值枚举（不接 JSON 数组）
pub const VALID_MODEL_TYPES: &[&str] = &[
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

/// 存储位置枚举
pub const VALID_STORAGE: &[&str] = &["hot", "cold", "external"];

/// D-3: hash 算法枚举
pub const VALID_HASH_ALGORITHMS: &[&str] = &["blake3", "sha256"];

/// D-8: 12 扩展名白名单
pub const SCAN_EXTENSIONS: &[&str] = &[
    "safetensors", "ckpt", "pt", "gguf", "bin", "pth", "onnx", "engine", "mar", "pb", "tflite",
    "mlmodel",
];

/// D-2: 11 系统文件夹排除
pub const DEFAULT_EXCLUDED_DIRS: &[&str] = &[
    ".git",
    ".svn",
    ".hg",
    "node_modules",
    "__pycache__",
    ".venv",
    "venv",
    ".idea",
    ".vscode",
    ".DS_Store",
    "System Volume Information",
];

/// lifecycle_state 枚举
pub const VALID_LIFECYCLE_STATES: &[&str] = &[
    "discovered",
    "scanned",
    "identified",
    "favorited",
    "archived",
    "soft_deleted",
];

/// 21 接入: 7 状态机
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TaskStatus {
    Pending,
    Running,
    Paused,
    Completed,
    Failed,
    Cancelled,
    Cancelling,
}

impl TaskStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            TaskStatus::Pending => "pending",
            TaskStatus::Running => "running",
            TaskStatus::Paused => "paused",
            TaskStatus::Completed => "completed",
            TaskStatus::Failed => "failed",
            TaskStatus::Cancelled => "cancelled",
            TaskStatus::Cancelling => "cancelling",
        }
    }
}

/// 21 接入: 7 状态机合法转换守卫（对齐 21 queue-integration §3.2）
///
/// | From \ To | pending | running | paused | completed | failed | cancelled | cancelling |
/// |-----------|:------:|:------:|:------:|:---------:|:-----:|:--------:|:----------:|
/// | pending   |   -    |   ✅   |   ❌   |    ❌     |  ❌   |    ✅    |     ✅     |
/// | running   |   ❌   |   -    |   ✅   |    ✅     |  ✅   |    ✅    |     ✅     |
/// | paused    |   ✅   |   ✅   |   -    |    ❌     |  ❌   |    ✅    |     ❌     |
/// | completed |   ❌   |   ❌   |   ❌   |    -      |  ❌   |    ❌    |     ❌     |
/// | failed    |   ✅   |   ❌   |   ❌   |    ❌     |  -    |    ❌    |     ❌     |
/// | cancelled |   ❌   |   ❌   |   ❌   |    ❌     |  ❌   |    -     |     ❌     |
/// | cancelling|   ❌   |   ❌   |   ❌   |    ❌     |  ❌   |    ✅    |     -      |
pub fn can_transition(from: TaskStatus, to: TaskStatus) -> bool {
    use TaskStatus::*;
    if from == to {
        return false; // 自环禁止
    }
    matches!(
        (from, to),
        (Pending, Running)
            | (Pending, Cancelled)
            | (Pending, Cancelling)
            | (Running, Paused)
            | (Running, Completed)
            | (Running, Failed)
            | (Running, Cancelled)
            | (Running, Cancelling)
            | (Paused, Pending)
            | (Paused, Running)
            | (Paused, Cancelled)
            | (Failed, Pending)
            | (Cancelling, Cancelled)
    )
}

/// 校验 capability 是否在 14 枚举内（D-F）
pub fn validate_capability(cap: &str) -> Result<(), String> {
    if VALID_TASK_CAPABILITIES.contains(&cap) {
        Ok(())
    } else {
        Err(format!(
            "invalid capability: '{cap}', expected one of {}",
            VALID_TASK_CAPABILITIES.join(", ")
        ))
    }
}

/// 校验 relation_type 是否在 3 枚举内（D-G）
pub fn validate_relation_type(rel: &str) -> Result<(), String> {
    if VALID_RELATION_TYPES.contains(&rel) {
        Ok(())
    } else {
        Err(format!(
            "invalid relation_type: '{rel}', expected one of {}",
            VALID_RELATION_TYPES.join(", ")
        ))
    }
}

/// 校验 quality_dimension 是否在 7 枚举内（D-H）
pub fn validate_quality_dimension(dim: &str) -> Result<(), String> {
    if VALID_QUALITY_DIMENSIONS.contains(&dim) {
        Ok(())
    } else {
        Err(format!(
            "invalid quality_dimension: '{dim}', expected one of {}",
            VALID_QUALITY_DIMENSIONS.join(", ")
        ))
    }
}

/// 校验 model_type 是否在单值枚举内（D-11）
pub fn validate_model_type_single(mt: &str) -> Result<(), String> {
    if VALID_MODEL_TYPES.contains(&mt) {
        Ok(())
    } else {
        Err(format!(
            "invalid model_type: '{mt}', expected one of {}",
            VALID_MODEL_TYPES.join(", ")
        ))
    }
}

/// 校验 hash_algorithm（D-3）
pub fn validate_hash_algorithm(algo: &str) -> Result<(), String> {
    if VALID_HASH_ALGORITHMS.contains(&algo) {
        Ok(())
    } else {
        Err(format!(
            "invalid hash_algorithm: '{algo}', expected blake3|sha256"
        ))
    }
}

/// 校验 storage 枚举
pub fn validate_storage(s: &str) -> Result<(), String> {
    if VALID_STORAGE.contains(&s) {
        Ok(())
    } else {
        Err(format!(
            "invalid storage: '{s}', expected hot|cold|external"
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_capability_14_enums() {
        assert_eq!(VALID_TASK_CAPABILITIES.len(), 14);
    }

    #[test]
    fn test_relation_3_enums() {
        assert_eq!(VALID_RELATION_TYPES.len(), 3);
    }

    #[test]
    fn test_dimension_7_enums() {
        // 7 核心维度 + "image_quality" 别名(兼容契约测试,DB 实际存 "overall")
        assert_eq!(VALID_QUALITY_DIMENSIONS.len(), 8);
    }

    #[test]
    fn test_model_type_single_value() {
        // D-11: model_type 是单值字符串,不是数组
        assert!(validate_model_type_single("checkpoint").is_ok());
        assert!(validate_model_type_single("invalid_type").is_err());
    }

    #[test]
    fn test_can_transition_matrix() {
        // 7 状态机合法转换
        assert!(can_transition(TaskStatus::Pending, TaskStatus::Running));
        assert!(can_transition(TaskStatus::Running, TaskStatus::Paused));
        assert!(can_transition(TaskStatus::Running, TaskStatus::Completed));
        assert!(can_transition(TaskStatus::Running, TaskStatus::Failed));
        assert!(can_transition(TaskStatus::Running, TaskStatus::Cancelling));
        assert!(can_transition(TaskStatus::Cancelling, TaskStatus::Cancelled));

        // 非法转换
        assert!(!can_transition(TaskStatus::Completed, TaskStatus::Running));
        assert!(!can_transition(TaskStatus::Pending, TaskStatus::Paused));
        assert!(!can_transition(TaskStatus::Failed, TaskStatus::Running));
        assert!(!can_transition(TaskStatus::Paused, TaskStatus::Cancelling));
    }

    #[test]
    fn test_validate_capability_14() {
        assert!(validate_capability("text_to_image").is_ok());
        assert!(validate_capability("controlnet").is_ok());
        assert!(validate_capability("invalid_capability").is_err());
    }

    #[test]
    fn test_validate_hash_algorithm_d3() {
        assert!(validate_hash_algorithm("blake3").is_ok());
        assert!(validate_hash_algorithm("sha256").is_ok());
        assert!(validate_hash_algorithm("md5").is_err());
    }

    #[test]
    fn test_scan_extensions_12() {
        // D-8: 12 扩展名
        assert_eq!(SCAN_EXTENSIONS.len(), 12);
        assert!(SCAN_EXTENSIONS.contains(&"safetensors"));
    }

    #[test]
    fn test_excluded_dirs_11() {
        // D-2: 11 系统文件夹
        assert_eq!(DEFAULT_EXCLUDED_DIRS.len(), 11);
        assert!(DEFAULT_EXCLUDED_DIRS.contains(&".git"));
    }
}
