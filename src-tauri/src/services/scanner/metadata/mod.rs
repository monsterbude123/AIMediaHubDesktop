// ── Metadata Extraction Framework ──
// ponytail: C3 spec; tasks.md §3.1.1
// 添加日期: 2026-07-06
//
// 核心组件:
//   1. MetadataExtractor trait — 提取器接口
//   2. ExtractedMeta — 提取结果（AIGC 元数据 + 技术元数据）
//   3. MetadataExtractorRegistry — 按 AssetFileType 注册/查找提取器
//   4. 辅助函数: ffprobe/ffmpeg 可用性检测

use crate::models::asset::{AssetFileType, TechnicalMeta};
use crate::models::aigc_meta::AigcMetaRow;
use crate::utils::error::AppError;
use std::collections::HashMap;
use std::path::Path;

pub mod audio;
pub mod model3d;
pub mod png;
pub mod text;
pub mod video;

// ── MetadataExtractor trait ──

/// 元数据提取器接口
///
/// 每个提取器实现负责从特定类型文件中提取技术元数据和 AIGC 生成参数。
/// 所有提取器必须实现优雅降级：提取失败不应 panic。
pub trait MetadataExtractor: Send + Sync {
    /// 返回此提取器支持的文件类型列表
    fn supported_types(&self) -> Vec<AssetFileType>;

    /// 从文件路径提取元数据
    ///
    /// # Errors
    /// - 文件不可读 / 格式损坏 → 应返回 Err 或降级返回 ExtractedMeta::technical_only
    fn extract(&self, path: &Path) -> Result<ExtractedMeta, AppError>;
}

// ── ExtractedMeta ──

/// 提取结果：AIGC 元数据 + 技术元数据
#[derive(Debug, Clone)]
pub struct ExtractedMeta {
    /// AIGC 生成参数（非 AIGC 资产为 None）
    pub aigc: Option<AigcMetaRow>,
    /// 技术元数据（分辨率、时长、编码等）
    pub technical: TechnicalMeta,
}

impl ExtractedMeta {
    /// 创建仅有技术元数据的结果（非 AIGC 资产）
    pub fn technical_only(technical: TechnicalMeta) -> Self {
        Self {
            aigc: None,
            technical,
        }
    }

    /// 创建含 AIGC 元数据的结果
    pub fn with_aigc(technical: TechnicalMeta, aigc: AigcMetaRow) -> Self {
        Self {
            aigc: Some(aigc),
            technical,
        }
    }
}

// ── MetadataExtractorRegistry ──

/// 元数据提取器注册表
///
/// 按 AssetFileType 组织提取器。
/// `extract()` 查找匹配的提取器并执行提取。
pub struct MetadataExtractorRegistry {
    extractors: HashMap<AssetFileType, Box<dyn MetadataExtractor>>,
}

impl MetadataExtractorRegistry {
    /// 创建空的注册表
    pub fn new() -> Self {
        Self {
            extractors: HashMap::new(),
        }
    }

    /// 按文件类型查找并提取元数据
    ///
    /// 如果没有注册对应类型的提取器，返回 None（调用方自行处理）。
    /// 提取失败时返回 Err。
    pub fn extract(
        &self,
        file_type: &AssetFileType,
        path: &Path,
    ) -> Option<Result<ExtractedMeta, AppError>> {
        self.extractors
            .get(file_type)
            .map(|extractor| extractor.extract(path))
    }
}

impl Default for MetadataExtractorRegistry {
    fn default() -> Self {
        Self::new()
    }
}

// ── Registry Builder ──

/// 构建预配置的 MetadataExtractorRegistry
///
/// 注册所有五种内置提取器。
pub fn build_default_registry() -> MetadataExtractorRegistry {
    let mut registry = MetadataExtractorRegistry::new();

    registry.extractors.insert(
        AssetFileType::Image,
        Box::new(png::PngMetadataExtractor::new()),
    );

    registry.extractors.insert(
        AssetFileType::Video,
        Box::new(video::VideoMetadataExtractor::new()),
    );

    registry.extractors.insert(
        AssetFileType::Audio,
        Box::new(audio::AudioMetadataExtractor::new()),
    );

    registry.extractors.insert(
        AssetFileType::Text,
        Box::new(text::TextMetadataExtractor::new()),
    );

    registry.extractors.insert(
        AssetFileType::Model3d,
        Box::new(model3d::ModelMetadataExtractor::new()),
    );

    registry
}

// ── 辅助函数 ──

/// 检测 ffprobe 是否可用
pub fn is_ffprobe_available() -> bool {
    std::process::Command::new("ffprobe")
        .arg("-version")
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

/// 检测 ffmpeg 是否可用
pub fn is_ffmpeg_available() -> bool {
    std::process::Command::new("ffmpeg")
        .arg("-version")
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// is_ffprobe_available 不 panic
    #[test]
    fn test_is_ffprobe_available_does_not_panic() {
        let _ = is_ffprobe_available();
    }

    /// is_ffmpeg_available 不 panic
    #[test]
    fn test_is_ffmpeg_available_does_not_panic() {
        let _ = is_ffmpeg_available();
    }

    /// build_default_registry 注册所有类型
    #[test]
    fn test_default_registry_has_all_types() {
        let registry = build_default_registry();
        // 五种类型都应该有提取器
        assert!(registry.extractors.contains_key(&AssetFileType::Image));
        assert!(registry.extractors.contains_key(&AssetFileType::Video));
        assert!(registry.extractors.contains_key(&AssetFileType::Audio));
        assert!(registry.extractors.contains_key(&AssetFileType::Text));
        assert!(registry.extractors.contains_key(&AssetFileType::Model3d));
    }
}
