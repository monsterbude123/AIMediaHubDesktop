// ── Metadata Extractor Contract Tests ──
// ponytail: C3 spec; tasks.md §3.1.2
// 添加日期: 2026-07-06
//
// 集成测试: 验证五种提取器的契约行为

use aigc_media_hub_lib::models::asset::AssetFileType;
use aigc_media_hub_lib::services::scanner::metadata::{
    self, model3d::ModelMetadataExtractor,
    png::PngMetadataExtractor, text::TextMetadataExtractor, video::VideoMetadataExtractor,
    MetadataExtractor,
};
use std::path::PathBuf;

// ── Helpers ──

fn create_test_png_with_text(
    keyword: &str,
    value: &str,
    width: u32,
    height: u32,
) -> (PathBuf, tempfile::TempDir) {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("test.png");

    let png_sig: [u8; 8] = [137, 80, 78, 71, 13, 10, 26, 10];
    let mut data = Vec::new();
    data.extend_from_slice(&png_sig);

    let ihdr_data = [
        (width >> 24) as u8, (width >> 16) as u8, (width >> 8) as u8, width as u8,
        (height >> 24) as u8, (height >> 16) as u8, (height >> 8) as u8, height as u8,
        8, 2, 0, 0, 0,
    ];
    data.extend_from_slice(&write_png_chunk(b"IHDR", &ihdr_data));

    let text_content = format!("{}\0{}", keyword, value);
    data.extend_from_slice(&write_png_chunk(b"tEXt", text_content.as_bytes()));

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

// ── Contract Tests ──

/// C3-CT-1: ComfyUI PNG → prompt/seed/workflow 非空
#[test]
fn comfyui_png_yields_aigc_meta() {
    let workflow = r#"{"prompt": "a beautiful sunset over mountains", "negative_prompt": "blurry, low quality", "seed": 1234567890, "steps": 20, "sampler": "euler", "cfg_scale": 7.0, "model": "sd_xl_base", "width": 1024, "height": 1024}"#;
    let (path, _dir) = create_test_png_with_text("workflow", workflow, 1024, 1024);

    let extractor = PngMetadataExtractor::new();
    let meta = extractor.extract(&path).unwrap();

    assert!(meta.aigc.is_some());
    let aigc = meta.aigc.unwrap();
    assert_eq!(aigc.source_tool.as_deref(), Some("comfyui"));
    assert!(aigc.prompt.unwrap().contains("sunset"));
    assert_eq!(aigc.seed, Some(1234567890));
    assert_eq!(aigc.steps, Some(20));
    assert_eq!(aigc.sampler.as_deref(), Some("euler"));
    assert_eq!(aigc.cfg_scale, Some(7.0));
    assert_eq!(aigc.width, Some(1024));
    assert_eq!(aigc.height, Some(1024));
    assert!(aigc.workflow_json.is_some());
    // technical meta
    assert!(meta.technical.width.is_some());
    assert!(meta.technical.height.is_some());
}

/// C3-CT-2: SD WebUI PNG → parameters 解析
#[test]
fn sd_webui_png_yields_aigc_meta() {
    let params = "a cat sitting on a chair\nNegative prompt: ugly, bad quality\nSteps: 30, Sampler: DPM++ 2M Karras, CFG scale: 7, Seed: 987654321, Size: 512x768, Model: sd_xl";
    let (path, _dir) = create_test_png_with_text("parameters", params, 512, 768);

    let extractor = PngMetadataExtractor::new();
    let meta = extractor.extract(&path).unwrap();

    assert!(meta.aigc.is_some());
    let aigc = meta.aigc.unwrap();
    assert_eq!(aigc.source_tool.as_deref(), Some("automatic1111"));
    assert!(aigc.prompt.unwrap().contains("cat"));
    assert!(aigc.negative_prompt.unwrap().contains("ugly"));
    assert_eq!(aigc.seed, Some(987654321));
    assert_eq!(aigc.steps, Some(30));
    assert_eq!(aigc.sampler.as_deref(), Some("DPM++ 2M Karras"));
    assert_eq!(aigc.cfg_scale, Some(7.0));
    assert_eq!(aigc.width, Some(512));
    assert_eq!(aigc.height, Some(768));
}

/// C3-CT-3: 普通 PNG → aigc=None
#[test]
fn plain_png_yields_no_aigc_meta() {
    let (path, _dir) = create_test_png_with_text("Comment", "just a comment", 100, 100);

    let extractor = PngMetadataExtractor::new();
    let meta = extractor.extract(&path).unwrap();

    assert!(meta.aigc.is_none());
    // 技术元数据仍应有尺寸
    assert!(meta.technical.width.is_some());
}

/// C3-CT-4: 文本文件 → encoding + line_count
#[test]
fn text_file_yields_line_count() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("test.txt");
    std::fs::write(&path, "line1\nline2\nline3\n").unwrap();

    let extractor = TextMetadataExtractor::new();
    let meta = extractor.extract(&path).unwrap();

    assert!(meta.aigc.is_none());
    assert_eq!(meta.technical.line_count, Some(3));
    assert!(meta.technical.encoding.is_some());
}

/// C3-CT-5: 损坏 PNG → 不 panic，优雅降级
#[test]
fn corrupt_png_does_not_panic() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("corrupt.png");
    std::fs::write(&path, b"not a png file").unwrap();

    let extractor = PngMetadataExtractor::new();
    let result = extractor.extract(&path);
    // 优雅降级: 应该返回 Ok 而不是 panic
    assert!(result.is_ok());
}

/// C3-CT-6: Registry 按类型查找并提取
#[test]
fn registry_finds_extractor_by_file_type() {
    let registry = metadata::build_default_registry();

    // Image 类型应有提取器
    let (png_path, _png_dir) = create_test_png_with_text("Comment", "test", 10, 10);
    let result = registry.extract(&AssetFileType::Image, &png_path);
    assert!(result.is_some());

    // Text 类型应有提取器
    let dir = tempfile::tempdir().unwrap();
    let txt_path = dir.path().join("test.txt");
    std::fs::write(&txt_path, "hello").unwrap();
    let result = registry.extract(&AssetFileType::Text, &txt_path);
    assert!(result.is_some());
}

/// C3-CT-7: ffprobe 不可用时视频提取不 panic
#[test]
fn video_extractor_graceful_when_no_ffprobe() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("test.mp4");
    std::fs::write(&path, b"fake mp4 content").unwrap();

    let extractor = VideoMetadataExtractor::new();
    let result = extractor.extract(&path);
    // 应该不 panic，返回 Ok
    assert!(result.is_ok());
}

/// C3-CT-8: 3D 模型提取器返回格式
#[test]
fn model3d_extractor_detects_format() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("test.glb");
    let mut data = Vec::new();
    data.extend_from_slice(b"glTF");
    data.extend_from_slice(&[0u8; 50]);
    std::fs::write(&path, &data).unwrap();

    let extractor = ModelMetadataExtractor::new();
    let meta = extractor.extract(&path).unwrap();

    assert!(meta.aigc.is_none());
    assert_eq!(meta.technical.codec.as_deref(), Some("glb"));
}
