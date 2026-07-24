// ── Capability 枚举 (T22-A → T22-B) ──
//
// 严格 1:1 对应 SQL CHECK 约束 (aigc_tasks.capability):
//   'text-chat','image-generation','text-to-speech',
//   'speech-to-text','text-embedding','vision-analysis','comfyui-workflow',
//   'model-download'
//
// T22-B 阶段新增 'model-download':
//   - 09-model-management 的 submit_download / submit_hash_download 改为
//     INSERT aigc_tasks (capability='model-download', params_json=...)
//   - 实际 worker (ModelDownloadHandler) 在 T22-C 阶段实现
//   - T22-B 阶段 scheduler 路由 ModelDownload 时仍为 NotImplemented → auto-retry

use serde::{Deserialize, Serialize};
use std::str::FromStr;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Capability {
    TextChat,
    ImageGeneration,
    TextToSpeech,
    SpeechToText,
    TextEmbedding,
    VisionAnalysis,
    ComfyuiWorkflow,
    ModelDownload,
}

impl Capability {
    pub const ALL: &'static [Capability] = &[
        Self::TextChat,
        Self::ImageGeneration,
        Self::TextToSpeech,
        Self::SpeechToText,
        Self::TextEmbedding,
        Self::VisionAnalysis,
        Self::ComfyuiWorkflow,
        Self::ModelDownload,
    ];

    /// 返回 SQL CHECK 约束的字符串值
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::TextChat => "text-chat",
            Self::ImageGeneration => "image-generation",
            Self::TextToSpeech => "text-to-speech",
            Self::SpeechToText => "speech-to-text",
            Self::TextEmbedding => "text-embedding",
            Self::VisionAnalysis => "vision-analysis",
            Self::ComfyuiWorkflow => "comfyui-workflow",
            Self::ModelDownload => "model-download",
        }
    }

    /// 校验 capability 字符串是否合法（接受任意一个 ALL 中的 kebab-case 名称）
    pub fn validate(s: &str) -> Result<Capability, String> {
        for c in Self::ALL {
            if c.as_str() == s {
                return Ok(*c);
            }
        }
        Err(format!(
            "invalid capability: '{s}', expected one of {}",
            Self::ALL.iter().map(|c| c.as_str()).collect::<Vec<_>>().join(", ")
        ))
    }
}

impl FromStr for Capability {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Self::validate(s)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_as_str_matches_sql_check() {
        // SQL (migration 019): CHECK (capability IN ('text-chat','image-generation','text-to-speech',
        //                          'speech-to-text','text-embedding','vision-analysis',
        //                          'comfyui-workflow','model-download'))
        assert_eq!(Capability::TextChat.as_str(), "text-chat");
        assert_eq!(Capability::ImageGeneration.as_str(), "image-generation");
        assert_eq!(Capability::TextToSpeech.as_str(), "text-to-speech");
        assert_eq!(Capability::SpeechToText.as_str(), "speech-to-text");
        assert_eq!(Capability::TextEmbedding.as_str(), "text-embedding");
        assert_eq!(Capability::VisionAnalysis.as_str(), "vision-analysis");
        assert_eq!(Capability::ComfyuiWorkflow.as_str(), "comfyui-workflow");
        assert_eq!(Capability::ModelDownload.as_str(), "model-download");
    }

    #[test]
    fn test_validate_all_8() {
        assert!(Capability::validate("text-chat").is_ok());
        assert!(Capability::validate("image-generation").is_ok());
        assert!(Capability::validate("text-to-speech").is_ok());
        assert!(Capability::validate("speech-to-text").is_ok());
        assert!(Capability::validate("text-embedding").is_ok());
        assert!(Capability::validate("vision-analysis").is_ok());
        assert!(Capability::validate("comfyui-workflow").is_ok());
        assert!(Capability::validate("model-download").is_ok());
    }

    #[test]
    fn test_from_str_roundtrip() {
        for c in Capability::ALL {
            let s = c.as_str();
            let parsed: Capability = s.parse().unwrap();
            assert_eq!(*c, parsed);
        }
    }

    #[test]
    fn test_all_count() {
        assert_eq!(Capability::ALL.len(), 8);
    }
}
