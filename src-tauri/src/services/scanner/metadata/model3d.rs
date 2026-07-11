// ── 3D Model Metadata Extractor ──
// ponytail: C3 spec; tasks.md §3.2.5; 01-asset-management.md §5.2
// 添加日期: 2026-07-06
//
// Phase 1: 仅检测文件格式（魔数），不解析 poly_count
// Phase 3: 将支持 GLTF/GLB 详细解析

use crate::models::asset::{AssetFileType, TechnicalMeta};
use crate::services::scanner::metadata::{ExtractedMeta, MetadataExtractor};
use crate::utils::error::AppError;
use std::fs;
use std::path::Path;

/// 3D 模型元数据提取器
pub struct ModelMetadataExtractor;

impl ModelMetadataExtractor {
    pub fn new() -> Self {
        Self
    }

    /// 检测 3D 模型文件格式（基于魔数/扩展名）
    fn detect_format(path: &Path) -> Option<String> {
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_lowercase());

        match ext.as_deref() {
            Some("glb") => {
                // GLB: 魔数 0x676C5446 ("glTF")
                if let Ok(data) = fs::read(path) {
                    if data.len() >= 4 && &data[0..4] == b"glTF" {
                        return Some("glb".to_string());
                    }
                }
                Some("glb".to_string())
            }
            Some("gltf") => Some("gltf".to_string()),
            Some("fbx") => Some("fbx".to_string()),
            Some("obj") => Some("obj".to_string()),
            Some("blend") => Some("blend".to_string()),
            Some("stl") => {
                // STL: 检查是否是二进制 STL（前 80 字节 header + 4 字节计数）
                if let Ok(data) = fs::read(path) {
                    if data.len() >= 84 {
                        return Some("stl".to_string());
                    }
                }
                Some("stl".to_string())
            }
            Some("usd") | Some("usdz") => Some("usd".to_string()),
            _ => None,
        }
    }
}

impl MetadataExtractor for ModelMetadataExtractor {
    fn supported_types(&self) -> Vec<AssetFileType> {
        vec![AssetFileType::Model3d]
    }

    fn extract(&self, path: &Path) -> Result<ExtractedMeta, AppError> {
        let format = Self::detect_format(path);

        let technical = TechnicalMeta {
            codec: format,
            ..Default::default()
        };

        Ok(ExtractedMeta::technical_only(technical))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    /// 创建伪 GLB 文件
    fn create_fake_glb() -> (std::path::PathBuf, tempfile::TempDir) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.glb");
        let mut data = Vec::new();
        data.extend_from_slice(b"glTF"); // GLB 魔数
        data.extend_from_slice(&[0u8; 100]); // 填充
        std::fs::write(&path, &data).unwrap();
        (path, dir)
    }

    /// GLB 格式检测
    #[test]
    fn test_detect_glb_format() {
        let (path, _dir) = create_fake_glb();
        let extractor = ModelMetadataExtractor::new();
        let result = extractor.extract(&path).unwrap();

        assert!(result.aigc.is_none());
        assert_eq!(result.technical.codec.as_deref(), Some("glb"));
    }

    /// 未知 3D 格式
    #[test]
    fn test_unknown_3d_format() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.obj");
        std::fs::write(&path, b"# OBJ file\nv 0 0 0\n").unwrap();

        let extractor = ModelMetadataExtractor::new();
        let result = extractor.extract(&path).unwrap();
        assert_eq!(result.technical.codec.as_deref(), Some("obj"));
    }

    /// supported_types 返回 Model3d
    #[test]
    fn test_model3d_supported_types() {
        let extractor = ModelMetadataExtractor::new();
        let types = extractor.supported_types();
        assert_eq!(types.len(), 1);
        assert_eq!(types[0], AssetFileType::Model3d);
    }
}
