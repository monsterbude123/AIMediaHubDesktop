// ── Thumbnail Contract Tests ──
// ponytail: C4 spec; tasks.md §4.1.6
// 添加日期: 2026-07-06
//
// 集成测试: 验证缩略图生成的契约行为

use aigc_media_hub_lib::services::scanner::thumbnail::ThumbnailGenerator;
use image::{ImageBuffer, Rgb};
use std::path::PathBuf;

// ── Helpers ──

/// 使用 image crate 创建真实 PNG 文件
fn create_real_png(width: u32, height: u32, dir: &tempfile::TempDir) -> PathBuf {
    let path = dir.path().join(format!("test_{}x{}.png", width, height));

    // 创建渐变图片（简单的测试用图）
    let img: ImageBuffer<Rgb<u8>, Vec<u8>> = ImageBuffer::from_fn(width, height, |x, y| {
        let r = (x as f32 / width as f32 * 255.0) as u8;
        let g = (y as f32 / height as f32 * 255.0) as u8;
        let b = 128u8;
        Rgb([r, g, b])
    });

    img.save(&path).unwrap();
    path
}

// ── Contract Tests ──

/// C4-CT-1: 图片缩略图生成 → WebP 文件存在
#[test]
fn image_thumbnail_generates_webp() {
    let src_dir = tempfile::tempdir().unwrap();
    let source_path = create_real_png(800, 600, &src_dir);
    let cache_dir = src_dir.path().join("thumbnails");
    let generator = ThumbnailGenerator::new(cache_dir.clone());

    let hash = "abc123def4567890";
    let result = generator.generate_for_image(&source_path, hash).unwrap();
    assert!(result.is_some());
    let thumb_path = result.unwrap();
    assert!(thumb_path.ends_with(".webp"));
    assert!(std::path::Path::new(&thumb_path).exists());
}

/// C4-CT-2: 缩略图尺寸 ≤ 400px
#[test]
fn thumbnail_max_dimension_400px() {
    let src_dir = tempfile::tempdir().unwrap();
    let source_path = create_real_png(2048, 1536, &src_dir);
    let cache_dir = src_dir.path().join("thumbnails");
    let generator = ThumbnailGenerator::new(cache_dir);

    let thumb_path = generator
        .generate_for_image(&source_path, "hash2048x1536")
        .unwrap()
        .unwrap();

    let img = image::open(&thumb_path).unwrap();
    assert!(img.width() <= 400);
    assert!(img.height() <= 400);
}

/// C4-CT-3: 缩略图缓存路径格式
#[test]
fn thumbnail_cache_path_format() {
    let generator = ThumbnailGenerator::new(PathBuf::from("/tmp/thumbnails"));
    let hash = "abcdef1234567890";
    let path = generator.cache_path(hash);
    let path_str = path.to_string_lossy();
    assert!(path_str.contains("ab"), "路径应包含 hash 前2字符: {}", path_str);
    assert!(path_str.ends_with("abcdef1234567890.webp"), "路径应以完整 hash.webp 结尾: {}", path_str);
}

/// C4-CT-4: 已存在缩略图跳过生成（返回相同路径）
#[test]
fn existing_thumbnail_skipped() {
    let src_dir = tempfile::tempdir().unwrap();
    let source_path = create_real_png(100, 100, &src_dir);
    let cache_dir = src_dir.path().join("thumbnails");
    let generator = ThumbnailGenerator::new(cache_dir);

    let hash = "skip_hash_test123";
    let first = generator
        .generate_for_image(&source_path, hash)
        .unwrap()
        .unwrap();
    let second = generator
        .generate_for_image(&source_path, hash)
        .unwrap()
        .unwrap();
    assert_eq!(first, second);
}

/// C4-CT-5: 损坏图片优雅降级
#[test]
fn corrupt_image_graceful_degradation() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("corrupt.png");
    std::fs::write(&path, b"not an image").unwrap();

    let cache_dir = dir.path().join("thumbnails");
    let generator = ThumbnailGenerator::new(cache_dir);

    let result = generator.generate_for_image(&path, "corrupt_hash");
    // 应该返回 Err，不 panic
    assert!(result.is_err());
}
