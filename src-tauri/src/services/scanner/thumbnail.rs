// ── Thumbnail Generator ──
// ponytail: C4 spec; tasks.md §4.1.1
// 添加日期: 2026-07-06
//
// 为图片和视频资产生成 WebP 缩略图
// - 图片: image-rs resize(max 400px) → WebP (q=80)
// - 视频: ffmpeg 首帧 → pipe → image-rs → WebP
// - 缓存路径: {data_dir}/thumbnails/{hash[..2]}/{hash}.webp

use std::path::{Path, PathBuf};

/// 缩略图生成器
pub struct ThumbnailGenerator {
    /// 缩略图缓存目录
    cache_dir: PathBuf,
}

impl ThumbnailGenerator {
    /// 创建缩略图生成器
    pub fn new(cache_dir: PathBuf) -> Self {
        Self { cache_dir }
    }

    /// 计算缩略图缓存路径
    ///
    /// 格式: {cache_dir}/{hash[..2]}/{hash}.webp
    pub fn cache_path(&self, file_hash: &str) -> PathBuf {
        let prefix = &file_hash[..2.min(file_hash.len())];
        let dir = self.cache_dir.join(prefix);
        dir.join(format!("{}.webp", file_hash))
    }

    /// 检查缩略图是否已存在
    pub fn exists(&self, file_hash: &str) -> bool {
        self.cache_path(file_hash).exists()
    }

    /// 为图片生成缩略图
    ///
    /// 返回缩略图路径，如果失败返回 None
    pub fn generate_for_image(
        &self,
        source_path: &Path,
        file_hash: &str,
    ) -> Result<Option<String>, String> {
        // 如果缓存已存在，直接返回
        if self.exists(file_hash) {
            let path = self.cache_path(file_hash);
            return Ok(Some(path.display().to_string()));
        }

        // 确保缓存目录存在
        let thumb_path = self.cache_path(file_hash);
        if let Some(parent) = thumb_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("创建缓存目录失败: {}", e))?;
        }

        // 使用 image-rs 打开 → resize → WebP
        let img = image::open(source_path)
            .map_err(|e| format!("无法打开图片: {}", e))?;

        let (width, height) = (img.width(), img.height());
        let max_dim = width.max(height);

        let resized = if max_dim > 400 {
            let ratio = 400.0 / max_dim as f64;
            let new_w = (width as f64 * ratio) as u32;
            let new_h = (height as f64 * ratio) as u32;
            img.resize(new_w, new_h, image::imageops::FilterType::Lanczos3)
        } else {
            img
        };

        // 保存为 WebP (q=80)
        // image crate 0.25 的 WebP 编码
        let webp_data = resized.into_rgba8();
        let mut output_file = std::fs::File::create(&thumb_path)
            .map_err(|e| format!("创建缩略图文件失败: {}", e))?;

        // 使用 image crate 的 write_to
        let dynamic = image::DynamicImage::ImageRgba8(webp_data);
        dynamic
            .write_to(
                &mut output_file,
                image::ImageFormat::WebP,
            )
            .map_err(|e| format!("写入 WebP 失败: {}", e))?;

        Ok(Some(thumb_path.display().to_string()))
    }

    /// 为视频生成缩略图（首帧）
    ///
    /// 依赖 ffmpeg。如果 ffmpeg 不可用，返回 Ok(None)。
    pub fn generate_for_video(
        &self,
        source_path: &Path,
        file_hash: &str,
    ) -> Result<Option<String>, String> {
        // 如果缓存已存在，直接返回
        if self.exists(file_hash) {
            let path = self.cache_path(file_hash);
            return Ok(Some(path.display().to_string()));
        }

        // 检查 ffmpeg 是否可用
        if !crate::services::scanner::metadata::is_ffmpeg_available() {
            tracing::warn!("ffmpeg 不可用，跳过视频缩略图: {:?}", source_path);
            return Ok(None);
        }

        let thumb_path = self.cache_path(file_hash);
        if let Some(parent) = thumb_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("创建缓存目录失败: {}", e))?;
        }

        // ffmpeg -i input -ss 00:00:01 -vframes 1 -f image2pipe -
        let output = std::process::Command::new("ffmpeg")
            .args([
                "-i",
                &source_path.display().to_string(),
                "-ss",
                "00:00:01",
                "-vframes",
                "1",
                "-f",
                "image2pipe",
                "-vcodec",
                "png",
                "pipe:1",
            ])
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::null())
            .output()
            .map_err(|e| format!("ffmpeg 执行失败: {}", e))?;

        if !output.status.success() {
            tracing::warn!("ffmpeg 视频缩略图生成失败: {:?}", source_path);
            return Ok(None);
        }

        // 从 pipe 读取 PNG → resize → WebP
        let img = image::load_from_memory(&output.stdout)
            .map_err(|e| format!("解析视频帧失败: {}", e))?;

        let (width, height) = (img.width(), img.height());
        let max_dim = width.max(height);

        let resized = if max_dim > 400 {
            let ratio = 400.0 / max_dim as f64;
            let new_w = (width as f64 * ratio) as u32;
            let new_h = (height as f64 * ratio) as u32;
            img.resize(new_w, new_h, image::imageops::FilterType::Lanczos3)
        } else {
            img
        };

        let webp_data = resized.into_rgba8();
        let mut output_file = std::fs::File::create(&thumb_path)
            .map_err(|e| format!("创建缩略图文件失败: {}", e))?;

        let dynamic = image::DynamicImage::ImageRgba8(webp_data);
        dynamic
            .write_to(&mut output_file, image::ImageFormat::WebP)
            .map_err(|e| format!("写入 WebP 失败: {}", e))?;

        Ok(Some(thumb_path.display().to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// cache_path 格式验证
    #[test]
    fn test_cache_path_format() {
        let generator = ThumbnailGenerator::new(PathBuf::from("/tmp/thumbnails"));
        let hash = "abcdef1234567890";
        let path = generator.cache_path(hash);
        assert!(path.to_string_lossy().contains("ab"));
        assert!(path.to_string_lossy().contains("abcdef1234567890.webp"));
    }

    /// 短 hash 的 cache_path
    #[test]
    fn test_cache_path_short_hash() {
        let generator = ThumbnailGenerator::new(PathBuf::from("/tmp/thumbnails"));
        let path = generator.cache_path("ab");
        assert!(path.to_string_lossy().ends_with("ab.webp"));
    }
}
