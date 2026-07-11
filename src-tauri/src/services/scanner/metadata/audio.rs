// ── Audio Metadata Extractor ──
// ponytail: C3 spec; tasks.md §3.2.3; 01-asset-management.md §5.2
// 添加日期: 2026-07-06
//
// 调用 ffprobe 提取音频元数据: duration/codec/sample_rate/bitrate
// 优雅降级: ffprobe 不可用 → 跳过

use crate::models::asset::{AssetFileType, TechnicalMeta};
use crate::services::scanner::metadata::{ExtractedMeta, MetadataExtractor};
use crate::utils::error::AppError;
use std::path::Path;
use std::process::Command;

/// 音频元数据提取器
pub struct AudioMetadataExtractor;

impl AudioMetadataExtractor {
    pub fn new() -> Self {
        Self
    }

    /// 运行 ffprobe 并解析音频流
    fn probe_audio(path: &Path) -> Result<TechnicalMeta, String> {
        let output = Command::new("ffprobe")
            .args([
                "-v",
                "quiet",
                "-print_format",
                "json",
                "-show_format",
                "-show_streams",
            ])
            .arg(path)
            .output()
            .map_err(|e| format!("ffprobe 执行失败: {}", e))?;

        if !output.status.success() {
            return Err(format!(
                "ffprobe 返回错误: {}",
                String::from_utf8_lossy(&output.stderr)
            ));
        }

        let stdout = String::from_utf8_lossy(&output.stdout);
        let json: serde_json::Value =
            serde_json::from_str(&stdout).map_err(|e| format!("JSON 解析失败: {}", e))?;

        let mut tech = TechnicalMeta::default();

        // 从 format 提取 duration/bitrate
        if let Some(format) = json.get("format") {
            if let Some(dur_str) = format.get("duration").and_then(|v| v.as_str()) {
                tech.duration = dur_str.parse::<f64>().ok();
            }
            if let Some(br_str) = format.get("bit_rate").and_then(|v| v.as_str()) {
                if let Ok(br) = br_str.parse::<u32>() {
                    tech.bitrate = Some(br / 1000); // bps → kbps
                }
            }
        }

        // 从 streams 中找第一个音频流
        if let Some(streams) = json.get("streams").and_then(|v| v.as_array()) {
            for stream in streams {
                let codec_type = stream
                    .get("codec_type")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");

                if codec_type == "audio" {
                    tech.codec = stream
                        .get("codec_name")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string());
                    tech.sample_rate = stream
                        .get("sample_rate")
                        .and_then(|v| v.as_str())
                        .and_then(|s| s.parse::<u32>().ok());
                    break; // 只取第一个音频流
                }
            }
        }

        Ok(tech)
    }
}

impl MetadataExtractor for AudioMetadataExtractor {
    fn supported_types(&self) -> Vec<AssetFileType> {
        vec![AssetFileType::Audio]
    }

    fn extract(&self, path: &Path) -> Result<ExtractedMeta, AppError> {
        if !crate::services::scanner::metadata::is_ffprobe_available() {
            tracing::warn!("ffprobe 不可用，跳过音频元数据提取: {:?}", path);
            return Ok(ExtractedMeta::technical_only(TechnicalMeta::default()));
        }

        match Self::probe_audio(path) {
            Ok(technical) => Ok(ExtractedMeta::technical_only(technical)),
            Err(e) => {
                tracing::warn!("音频元数据提取失败 ({}): {:?}", e, path);
                Ok(ExtractedMeta::technical_only(TechnicalMeta::default()))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// AudioMetadataExtractor 创建不 panic
    #[test]
    fn test_audio_extractor_creation() {
        let _extractor = AudioMetadataExtractor::new();
    }

    /// supported_types 返回 Audio
    #[test]
    fn test_audio_supported_types() {
        let extractor = AudioMetadataExtractor::new();
        let types = extractor.supported_types();
        assert_eq!(types.len(), 1);
        assert_eq!(types[0], AssetFileType::Audio);
    }
}
