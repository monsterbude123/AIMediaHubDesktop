// ── Video Metadata Extractor ──
// ponytail: C3 spec; tasks.md §3.2.2; 01-asset-management.md §5.2
// 添加日期: 2026-07-06
//
// 调用 ffprobe 提取视频元数据: duration/codec/fps/resolution
// 优雅降级: ffprobe 不可用 → 跳过，返回仅技术元数据

use crate::models::asset::{AssetFileType, TechnicalMeta};
use crate::services::scanner::metadata::{ExtractedMeta, MetadataExtractor};
use crate::utils::error::AppError;
use std::path::Path;
use std::process::Command;

/// 视频元数据提取器
pub struct VideoMetadataExtractor;

impl VideoMetadataExtractor {
    pub fn new() -> Self {
        Self
    }

    /// 运行 ffprobe 并返回 JSON 输出
    fn run_ffprobe(path: &Path) -> Result<serde_json::Value, String> {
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
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(format!("ffprobe 返回错误: {}", stderr));
        }

        let stdout = String::from_utf8_lossy(&output.stdout);
        serde_json::from_str(&stdout).map_err(|e| format!("ffprobe JSON 解析失败: {}", e))
    }

    /// 从 ffprobe JSON 提取技术元数据
    fn parse_ffprobe_output(json: &serde_json::Value) -> TechnicalMeta {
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

        // 从 streams 中找第一个视频流
        if let Some(streams) = json.get("streams").and_then(|v| v.as_array()) {
            for stream in streams {
                let codec_type = stream
                    .get("codec_type")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");

                if codec_type == "video" {
                    tech.codec = stream
                        .get("codec_name")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string());
                    tech.width = stream.get("width").and_then(|v| v.as_u64()).map(|w| w as u32);
                    tech.height = stream.get("height").and_then(|v| v.as_u64()).map(|h| h as u32);

                    // FPS: 从 r_frame_rate 解析 (如 "30000/1001")
                    if let Some(fps_str) = stream.get("r_frame_rate").and_then(|v| v.as_str()) {
                        let parts: Vec<&str> = fps_str.split('/').collect();
                        if parts.len() == 2 {
                            let num: f64 = parts[0].parse().unwrap_or(0.0);
                            let den: f64 = parts[1].parse().unwrap_or(1.0);
                            if den != 0.0 {
                                tech.fps = Some(num / den);
                            }
                        }
                    }
                    break; // 只取第一个视频流
                }
            }
        }

        tech
    }
}

impl MetadataExtractor for VideoMetadataExtractor {
    fn supported_types(&self) -> Vec<AssetFileType> {
        vec![AssetFileType::Video]
    }

    fn extract(&self, path: &Path) -> Result<ExtractedMeta, AppError> {
        // 检查 ffprobe 是否可用
        if !crate::services::scanner::metadata::is_ffprobe_available() {
            tracing::warn!("ffprobe 不可用，跳过视频元数据提取: {:?}", path);
            return Ok(ExtractedMeta::technical_only(TechnicalMeta::default()));
        }

        match Self::run_ffprobe(path) {
            Ok(json) => {
                let technical = Self::parse_ffprobe_output(&json);
                Ok(ExtractedMeta::technical_only(technical))
            }
            Err(e) => {
                tracing::warn!("视频元数据提取失败 ({}): {:?}", e, path);
                Ok(ExtractedMeta::technical_only(TechnicalMeta::default()))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// ffprobe JSON 解析
    #[test]
    fn test_parse_ffprobe_output() {
        let json = serde_json::json!({
            "format": {
                "duration": "120.500000",
                "bit_rate": "5000000"
            },
            "streams": [
                {
                    "codec_type": "video",
                    "codec_name": "h264",
                    "width": 1920,
                    "height": 1080,
                    "r_frame_rate": "30000/1001"
                },
                {
                    "codec_type": "audio",
                    "codec_name": "aac"
                }
            ]
        });

        let tech = VideoMetadataExtractor::parse_ffprobe_output(&json);

        assert_eq!(tech.duration, Some(120.5));
        assert_eq!(tech.codec.as_deref(), Some("h264"));
        assert_eq!(tech.width, Some(1920));
        assert_eq!(tech.height, Some(1080));
        assert!(tech.fps.is_some());
        // 30000/1001 ≈ 29.97
        let fps = tech.fps.unwrap();
        assert!(fps > 29.0 && fps < 30.0);
        assert_eq!(tech.bitrate, Some(5000)); // 5000000 bps → 5000 kbps
    }

    /// 无视频流 → 技术元数据为空
    #[test]
    fn test_parse_ffprobe_no_video_stream() {
        let json = serde_json::json!({
            "format": { "duration": "10.0" },
            "streams": [
                { "codec_type": "audio", "codec_name": "mp3" }
            ]
        });

        let tech = VideoMetadataExtractor::parse_ffprobe_output(&json);
        assert_eq!(tech.duration, Some(10.0));
        assert!(tech.codec.is_none());
        assert!(tech.width.is_none());
    }

    /// 空 ffprobe 输出不 panic
    #[test]
    fn test_parse_empty_ffprobe_output() {
        let json = serde_json::json!({});
        let tech = VideoMetadataExtractor::parse_ffprobe_output(&json);
        assert!(tech.duration.is_none());
        assert!(tech.codec.is_none());
    }
}
