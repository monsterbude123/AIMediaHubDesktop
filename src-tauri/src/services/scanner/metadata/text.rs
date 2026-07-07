// ── Text Metadata Extractor ──
// ponytail: C3 spec; tasks.md §3.2.4; 01-asset-management.md §5.2
// 添加日期: 2026-07-06
//
// 提取文本文件元数据: encoding + line_count
// 无外部依赖

use crate::models::asset::{AssetFileType, TechnicalMeta};
use crate::services::scanner::metadata::{ExtractedMeta, MetadataExtractor};
use crate::utils::error::AppError;
use axum::http::StatusCode;
use std::fs;
use std::path::Path;

/// 文本元数据提取器
pub struct TextMetadataExtractor;

impl TextMetadataExtractor {
    pub fn new() -> Self {
        Self
    }

    /// 检测文本编码
    ///
    /// 简单检测：检查 BOM 或尝试 UTF-8 验证
    fn detect_encoding(data: &[u8]) -> &'static str {
        // UTF-8 BOM
        if data.len() >= 3 && data[0] == 0xEF && data[1] == 0xBB && data[2] == 0xBF {
            return "UTF-8-BOM";
        }
        // UTF-16 LE BOM
        if data.len() >= 2 && data[0] == 0xFF && data[1] == 0xFE {
            return "UTF-16-LE";
        }
        // UTF-16 BE BOM
        if data.len() >= 2 && data[0] == 0xFE && data[1] == 0xFF {
            return "UTF-16-BE";
        }
        // 验证 UTF-8
        if std::str::from_utf8(data).is_ok() {
            return "UTF-8";
        }
        "unknown"
    }
}

impl MetadataExtractor for TextMetadataExtractor {
    fn supported_types(&self) -> Vec<AssetFileType> {
        vec![AssetFileType::Text]
    }

    fn extract(&self, path: &Path) -> Result<ExtractedMeta, AppError> {
        let content = fs::read(path).map_err(|e| {
            AppError::Error {
                code: 101003,
                message: format!("无法读取文本文件: {}", e),
                status: StatusCode::UNPROCESSABLE_ENTITY,
            }
        })?;

        let encoding = Self::detect_encoding(&content);

        // 计算行数
        let line_count = if let Ok(text) = std::str::from_utf8(&content) {
            text.lines().count() as u32
        } else {
            // 非 UTF-8：按 \n 字节计数
            content.iter().filter(|&&b| b == b'\n').count() as u32
        };

        let technical = TechnicalMeta {
            encoding: Some(encoding.to_string()),
            line_count: Some(line_count),
            ..Default::default()
        };

        Ok(ExtractedMeta::technical_only(technical))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    /// 创建测试文本文件
    fn create_test_file(content: &[u8]) -> (std::path::PathBuf, tempfile::TempDir) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.txt");
        let mut f = std::fs::File::create(&path).unwrap();
        f.write_all(content).unwrap();
        (path, dir)
    }

    /// UTF-8 编码检测
    #[test]
    fn test_detect_utf8() {
        assert_eq!(
            TextMetadataExtractor::detect_encoding(b"hello world"),
            "UTF-8"
        );
    }

    /// UTF-8 BOM 检测
    #[test]
    fn test_detect_utf8_bom() {
        let data = [0xEF, 0xBB, 0xBF, b'h', b'e', b'l', b'l', b'o'];
        assert_eq!(TextMetadataExtractor::detect_encoding(&data), "UTF-8-BOM");
    }

    /// 行数统计
    #[test]
    fn test_line_count() {
        let (path, _dir) = create_test_file(b"line1\nline2\nline3\n");
        let extractor = TextMetadataExtractor::new();
        let result = extractor.extract(&path).unwrap();

        assert_eq!(result.technical.line_count, Some(3));
        assert_eq!(result.technical.encoding.as_deref(), Some("UTF-8"));
        assert!(result.aigc.is_none());
    }

    /// 空文件
    #[test]
    fn test_empty_file() {
        let (path, _dir) = create_test_file(b"");
        let extractor = TextMetadataExtractor::new();
        let result = extractor.extract(&path).unwrap();

        assert_eq!(result.technical.line_count, Some(0));
    }

    /// 单行文件
    #[test]
    fn test_single_line() {
        let (path, _dir) = create_test_file(b"only one line");
        let extractor = TextMetadataExtractor::new();
        let result = extractor.extract(&path).unwrap();

        assert_eq!(result.technical.line_count, Some(1));
    }
}
