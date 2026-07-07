// ── PNG Metadata Extractor ──
// ponytail: C3 spec; tasks.md §3.2.1; 01-asset-management.md §5.3
// 添加日期: 2026-07-06
//
// 提取 PNG tEXt/iTXt chunk 中的 AIGC 生成参数:
//   - "parameters" key → SD WebUI / Automatic1111 格式
//   - "workflow" key → ComfyUI 格式
//   - 普通 PNG（无 AIGC chunk）→ 仅提取技术元数据

use crate::models::asset::{AssetFileType, TechnicalMeta};
use crate::models::aigc_meta::AigcMetaRow;
use crate::services::scanner::metadata::{ExtractedMeta, MetadataExtractor};
use crate::utils::error::AppError;
use axum::http::StatusCode;
use std::fs::File;
use std::io::Read;
use std::path::Path;

/// PNG 元数据提取器
pub struct PngMetadataExtractor;

impl PngMetadataExtractor {
    pub fn new() -> Self {
        Self
    }

    /// 读取 PNG chunk 数据
    fn read_png_chunks(path: &Path) -> Result<Vec<(String, String)>, AppError> {
        let mut file = File::open(path).map_err(|e| {
            AppError::Error {
                code: 101003,
                message: format!("无法打开 PNG 文件: {}", e),
                status: StatusCode::UNPROCESSABLE_ENTITY,
            }
        })?;

        // 验证 PNG 签名
        let mut sig = [0u8; 8];
        file.read_exact(&mut sig).map_err(|_| {
            AppError::Error {
                code: 101003,
                message: "不是有效的 PNG 文件".to_string(),
                status: StatusCode::UNPROCESSABLE_ENTITY,
            }
        })?;

        let png_signature: [u8; 8] = [137, 80, 78, 71, 13, 10, 26, 10];
        if sig != png_signature {
            return Err(AppError::Error {
                code: 101003,
                message: "PNG 签名无效".to_string(),
                status: StatusCode::UNPROCESSABLE_ENTITY,
            });
        }

        let mut text_chunks: Vec<(String, String)> = Vec::new();

        // 逐 chunk 读取
        loop {
            // 读取 chunk 长度 (4 bytes, big-endian)
            let mut len_buf = [0u8; 4];
            if file.read_exact(&mut len_buf).is_err() {
                break; // EOF
            }
            let chunk_len = u32::from_be_bytes(len_buf) as usize;

            // 读取 chunk 类型 (4 bytes)
            let mut type_buf = [0u8; 4];
            if file.read_exact(&mut type_buf).is_err() {
                break;
            }
            let chunk_type = String::from_utf8_lossy(&type_buf).to_string();

            // 读取 chunk 数据
            let mut data = vec![0u8; chunk_len];
            if file.read_exact(&mut data).is_err() {
                break;
            }

            // 跳过 CRC (4 bytes)
            let mut crc_buf = [0u8; 4];
            if file.read_exact(&mut crc_buf).is_err() {
                break;
            }

            // 解析 tEXt 和 iTXt chunk
            if chunk_type == "tEXt" || chunk_type == "iTXt" {
                if let Some((key, value)) = parse_text_chunk(&chunk_type, &data) {
                    text_chunks.push((key, value));
                }
            }

            // IEND → 结束
            if chunk_type == "IEND" {
                break;
            }
        }

        Ok(text_chunks)
    }

    /// 从 tEXt chunk 解析参数
    fn parse_parameters(raw: &str) -> AigcMetaRow {
        let mut meta = AigcMetaRow {
            id: 0,
            asset_id: 0,
            source_tool: Some("automatic1111".to_string()),
            model_name: None,
            model_hash: None,
            prompt: None,
            negative_prompt: None,
            steps: None,
            sampler: None,
            cfg_scale: None,
            seed: None,
            width: None,
            height: None,
            workflow_json: None,
            raw_parameters: Some(raw.to_string()),
            vision_description: None,
            extracted_at: Some(chrono::Utc::now().to_rfc3339()),
        };

        // 格式: "prompt\nNegative prompt: neg\nSteps: 20, Sampler: Euler a, CFG scale: 7, Seed: 12345, Size: 512x768, Model: sd_xl"
        let parts: Vec<&str> = raw.split('\n').collect();

        if let Some(first) = parts.first() {
            meta.prompt = Some(first.to_string());
        }

        for line in &parts {
            if let Some(neg) = line.strip_prefix("Negative prompt: ") {
                meta.negative_prompt = Some(neg.to_string());
            }
        }

        // 查找参数行（包含逗号分隔的键值对）
        for line in &parts {
            if line.contains("Steps:") || line.contains("Seed:") {
                // 解析逗号分隔的参数
                for param in line.split(", ") {
                    if let Some(steps_str) = param.strip_prefix("Steps: ") {
                        meta.steps = steps_str.trim().parse().ok();
                    } else if let Some(sampler_str) = param.strip_prefix("Sampler: ") {
                        meta.sampler = Some(sampler_str.trim().to_string());
                    } else if let Some(cfg_str) = param.strip_prefix("CFG scale: ") {
                        meta.cfg_scale = cfg_str.trim().parse().ok();
                    } else if let Some(seed_str) = param.strip_prefix("Seed: ") {
                        meta.seed = seed_str.trim().parse().ok();
                    } else if let Some(size_str) = param.strip_prefix("Size: ") {
                        let dims: Vec<&str> = size_str.split('x').collect();
                        if dims.len() == 2 {
                            meta.width = dims[0].trim().parse().ok();
                            meta.height = dims[1].trim().parse().ok();
                        }
                    } else if let Some(model_str) = param.strip_prefix("Model: ") {
                        meta.model_name = Some(model_str.trim().to_string());
                    } else if let Some(model_hash_str) = param.strip_prefix("Model hash: ") {
                        meta.model_hash = Some(model_hash_str.trim().to_string());
                    }
                }
            }
        }

        meta
    }

    /// 从 ComfyUI workflow JSON 解析参数
    fn parse_workflow(workflow_json: &str) -> AigcMetaRow {
        let mut meta = AigcMetaRow {
            id: 0,
            asset_id: 0,
            source_tool: Some("comfyui".to_string()),
            model_name: None,
            model_hash: None,
            prompt: None,
            negative_prompt: None,
            steps: None,
            sampler: None,
            cfg_scale: None,
            seed: None,
            width: None,
            height: None,
            workflow_json: Some(workflow_json.to_string()),
            raw_parameters: None,
            vision_description: None,
            extracted_at: Some(chrono::Utc::now().to_rfc3339()),
        };

        // 尝试解析 JSON
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(workflow_json) {
            // ComfyUI workflow 结构: {"prompt": "...", "seed": 123, ...}
            // 或者嵌套在 nodes 中
            if let Some(prompt) = json.get("prompt").and_then(|v| v.as_str()) {
                meta.prompt = Some(prompt.to_string());
            }
            if let Some(neg) = json.get("negative_prompt").and_then(|v| v.as_str()) {
                meta.negative_prompt = Some(neg.to_string());
            }
            if let Some(seed) = json.get("seed").and_then(|v| v.as_i64()) {
                meta.seed = Some(seed);
            }
            if let Some(steps) = json.get("steps").and_then(|v| v.as_i64()) {
                meta.steps = Some(steps as i32);
            }
            if let Some(sampler) = json.get("sampler").and_then(|v| v.as_str()) {
                meta.sampler = Some(sampler.to_string());
            }
            if let Some(cfg) = json.get("cfg").and_then(|v| v.as_f64()) {
                meta.cfg_scale = Some(cfg);
            }
            if let Some(cfg) = json.get("cfg_scale").and_then(|v| v.as_f64()) {
                meta.cfg_scale = Some(cfg);
            }
            if let Some(model) = json.get("model").and_then(|v| v.as_str()) {
                meta.model_name = Some(model.to_string());
            }
            if let Some(w) = json.get("width").and_then(|v| v.as_i64()) {
                meta.width = Some(w as i32);
            }
            if let Some(h) = json.get("height").and_then(|v| v.as_i64()) {
                meta.height = Some(h as i32);
            }

            // 尝试从 nodes 中提取（某些 ComfyUI 格式）
            if let Some(nodes) = json.get("nodes").and_then(|v| v.as_array()) {
                for node in nodes {
                    if let Some(widgets_values) = node.get("widgets_values").and_then(|v| v.as_array()) {
                        // 常见格式: [prompt, negative_prompt, seed, steps, cfg, sampler, ...]
                        if meta.prompt.is_none() {
                            if let Some(v) = widgets_values.first().and_then(|v| v.as_str()) {
                                if !v.is_empty() {
                                    meta.prompt = Some(v.to_string());
                                }
                            }
                        }
                        if meta.negative_prompt.is_none() && widgets_values.len() > 1 {
                            if let Some(v) = widgets_values.get(1).and_then(|v| v.as_str()) {
                                if !v.is_empty() {
                                    meta.negative_prompt = Some(v.to_string());
                                }
                            }
                        }
                    }
                }
            }
        }

        meta
    }
}

impl MetadataExtractor for PngMetadataExtractor {
    fn supported_types(&self) -> Vec<AssetFileType> {
        vec![AssetFileType::Image]
    }

    fn extract(&self, path: &Path) -> Result<ExtractedMeta, AppError> {
        // 提取技术元数据（图片尺寸）
        let technical = extract_image_dimensions(path);

        // 尝试读取 PNG text chunks
        let text_chunks = match Self::read_png_chunks(path) {
            Ok(chunks) => chunks,
            Err(e) => {
                tracing::warn!("PNG chunk 读取失败 ({}): 仅提取技术元数据", e);
                return Ok(ExtractedMeta::technical_only(technical));
            }
        };

        // 查找 AIGC 相关 chunk
        for (key, value) in &text_chunks {
            if key == "parameters" {
                // SD WebUI 格式
                let aigc = Self::parse_parameters(value);
                return Ok(ExtractedMeta::with_aigc(technical, aigc));
            }
            if key == "workflow" || key == "prompt" {
                // ComfyUI 格式
                let aigc = Self::parse_workflow(value);
                return Ok(ExtractedMeta::with_aigc(technical, aigc));
            }
        }

        // 无 AIGC chunk → 普通图片
        Ok(ExtractedMeta::technical_only(technical))
    }
}

/// 从图片文件提取尺寸信息
fn extract_image_dimensions(path: &Path) -> TechnicalMeta {
    let mut tech = TechnicalMeta::default();

    // 使用 image crate 读取尺寸 (image 0.25 API)
    if let Ok(reader) = image::ImageReader::open(path) {
        if let Ok(reader_with_format) = reader.with_guessed_format() {
            if let Ok(dimensions) = reader_with_format.into_dimensions() {
                tech.width = Some(dimensions.0);
                tech.height = Some(dimensions.1);
            }
        }
    }

    tech
}

/// 解析 tEXt/iTXt chunk 数据为 (key, value)
fn parse_text_chunk(chunk_type: &str, data: &[u8]) -> Option<(String, String)> {
    match chunk_type {
        "tEXt" => {
            // tEXt: keyword\0text
            let null_pos = data.iter().position(|&b| b == 0)?;
            let keyword = String::from_utf8_lossy(&data[..null_pos]).to_string();
            let text = String::from_utf8_lossy(&data[null_pos + 1..]).to_string();
            Some((keyword, text))
        }
        "iTXt" => {
            // iTXt: keyword\0compression_flag\0compression_method\0language_tag\0translated_keyword\0text
            let null1 = data.iter().position(|&b| b == 0)?;
            let keyword = String::from_utf8_lossy(&data[..null1]).to_string();
            // 简化处理：跳过中间字段，取最后的文本
            let last_null = data.iter().rposition(|&b| b == 0)?;
            if last_null + 1 < data.len() {
                let text = String::from_utf8_lossy(&data[last_null + 1..]).to_string();
                Some((keyword, text))
            } else {
                None
            }
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    /// 创建最小 PNG
    fn create_test_png_with_text(
        keyword: &str,
        value: &str,
        width: u32,
        height: u32,
    ) -> (std::path::PathBuf, tempfile::TempDir) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.png");

        let png_sig: [u8; 8] = [137, 80, 78, 71, 13, 10, 26, 10];
        let mut data = Vec::new();
        data.extend_from_slice(&png_sig);

        // IHDR
        let ihdr_data = [
            (width >> 24) as u8,
            (width >> 16) as u8,
            (width >> 8) as u8,
            width as u8,
            (height >> 24) as u8,
            (height >> 16) as u8,
            (height >> 8) as u8,
            height as u8,
            8, 2, 0, 0, 0,
        ];
        data.extend_from_slice(&write_png_chunk(b"IHDR", &ihdr_data));

        // tEXt chunk
        let text_content = format!("{}\0{}", keyword, value);
        data.extend_from_slice(&write_png_chunk(b"tEXt", text_content.as_bytes()));

        // IDAT
        let idat: [u8; 12] = [0x78, 0x5E, 0x63, 0x60, 0x60, 0x60, 0x00, 0x00, 0x00, 0x04, 0x00, 0x01];
        data.extend_from_slice(&write_png_chunk(b"IDAT", &idat));
        data.extend_from_slice(&write_png_chunk(b"IEND", &[]));

        std::fs::write(&path, &data).unwrap();
        (path, dir)
    }

    fn write_png_chunk(chunk_type: &[u8; 4], data: &[u8]) -> Vec<u8> {
        let len = data.len() as u32;
        let mut chunk = Vec::new();
        chunk.extend_from_slice(&len.to_be_bytes());
        chunk.extend_from_slice(chunk_type);
        chunk.extend_from_slice(data);
        let mut crc_input = Vec::new();
        crc_input.extend_from_slice(chunk_type);
        crc_input.extend_from_slice(data);
        let crc = crc32(&crc_input);
        chunk.extend_from_slice(&crc.to_be_bytes());
        chunk
    }

    fn crc32(data: &[u8]) -> u32 {
        let mut crc: u32 = 0xFFFFFFFF;
        for &byte in data {
            crc ^= byte as u32;
            for _ in 0..8 {
                if crc & 1 != 0 {
                    crc = (crc >> 1) ^ 0xEDB88320;
                } else {
                    crc >>= 1;
                }
            }
        }
        !crc
    }

    // ── Unit Tests ──

    /// SD WebUI parameters 解析
    #[test]
    fn test_parse_sd_parameters() {
        let raw = "a beautiful sunset\nNegative prompt: blurry, low quality\nSteps: 20, Sampler: Euler a, CFG scale: 7, Seed: 1234567890, Size: 1024x768, Model: sd_xl_base";
        let meta = PngMetadataExtractor::parse_parameters(raw);

        assert_eq!(meta.source_tool.as_deref(), Some("automatic1111"));
        assert_eq!(meta.prompt.as_deref(), Some("a beautiful sunset"));
        assert_eq!(meta.negative_prompt.as_deref(), Some("blurry, low quality"));
        assert_eq!(meta.steps, Some(20));
        assert_eq!(meta.sampler.as_deref(), Some("Euler a"));
        assert_eq!(meta.cfg_scale, Some(7.0));
        assert_eq!(meta.seed, Some(1234567890));
        assert_eq!(meta.width, Some(1024));
        assert_eq!(meta.height, Some(768));
        assert_eq!(meta.model_name.as_deref(), Some("sd_xl_base"));
    }

    /// ComfyUI workflow JSON 解析
    #[test]
    fn test_parse_comfyui_workflow() {
        let workflow = r#"{"prompt": "a cat on a chair", "negative_prompt": "ugly", "seed": 987654, "steps": 30, "sampler": "dpmpp_2m", "cfg": 7.5, "model": "sd_xl", "width": 512, "height": 512}"#;
        let meta = PngMetadataExtractor::parse_workflow(workflow);

        assert_eq!(meta.source_tool.as_deref(), Some("comfyui"));
        assert_eq!(meta.prompt.as_deref(), Some("a cat on a chair"));
        assert_eq!(meta.negative_prompt.as_deref(), Some("ugly"));
        assert_eq!(meta.seed, Some(987654));
        assert_eq!(meta.steps, Some(30));
        assert_eq!(meta.sampler.as_deref(), Some("dpmpp_2m"));
        assert_eq!(meta.cfg_scale, Some(7.5));
        assert_eq!(meta.width, Some(512));
        assert_eq!(meta.height, Some(512));
        assert!(meta.workflow_json.is_some());
    }

    /// 普通 PNG 无 AIGC chunk
    #[test]
    fn test_plain_png_no_aigc() {
        let (path, _dir) = create_test_png_with_text("Comment", "test comment", 100, 100);
        let extractor = PngMetadataExtractor::new();
        let result = extractor.extract(&path).unwrap();

        assert!(result.aigc.is_none());
        assert!(result.technical.width.is_some());
    }

    /// SD WebUI PNG 提取
    #[test]
    fn test_sd_webui_png_extraction() {
        let params = "a cat\nNegative prompt: ugly\nSteps: 25, Sampler: DPM++ 2M, CFG scale: 8, Seed: 1111, Size: 512x512, Model: sd_v1";
        let (path, _dir) = create_test_png_with_text("parameters", params, 512, 512);
        let extractor = PngMetadataExtractor::new();
        let result = extractor.extract(&path).unwrap();

        assert!(result.aigc.is_some());
        let aigc = result.aigc.unwrap();
        assert_eq!(aigc.source_tool.as_deref(), Some("automatic1111"));
        assert!(aigc.prompt.unwrap().contains("cat"));
        assert_eq!(aigc.seed, Some(1111));
        assert_eq!(aigc.steps, Some(25));
    }

    /// ComfyUI PNG 提取
    #[test]
    fn test_comfyui_png_extraction() {
        let workflow = r#"{"prompt": "mountains at dawn", "seed": 2222, "steps": 40, "sampler": "euler_ancestral", "cfg_scale": 10.0, "width": 768, "height": 1024}"#;
        let (path, _dir) = create_test_png_with_text("workflow", workflow, 768, 1024);
        let extractor = PngMetadataExtractor::new();
        let result = extractor.extract(&path).unwrap();

        assert!(result.aigc.is_some());
        let aigc = result.aigc.unwrap();
        assert_eq!(aigc.source_tool.as_deref(), Some("comfyui"));
        assert_eq!(aigc.seed, Some(2222));
        assert_eq!(aigc.steps, Some(40));
        assert_eq!(aigc.width, Some(768));
        assert_eq!(aigc.height, Some(1024));
    }

    /// 损坏 PNG 不 panic
    #[test]
    fn test_corrupt_png_no_panic() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("corrupt.png");
        std::fs::write(&path, b"not a png").unwrap();

        let extractor = PngMetadataExtractor::new();
        let result = extractor.extract(&path);
        // 优雅降级：返回 technical_only
        assert!(result.is_ok());
    }
}
