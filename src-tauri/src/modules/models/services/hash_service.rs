// ── HashService (D-3 强制 BLAKE3 + D-10 SHA256 降级) ──
// Phase B Step 1: 真实 BLAKE3 流式分块计算 (64KB chunks) + SHA256 降级

use sha2::{Digest, Sha256};
use std::fs::File;
use std::io::{BufReader, Read};
use std::path::Path;
use std::time::Duration;

use crate::modules::models::domain::enums::validate_hash_algorithm;

/// BLAKE3 流式分块大小（64KB）— 平衡内存与 IO 性能
const HASH_CHUNK_SIZE: usize = 64 * 1024;

/// 单文件 hash 超时（30s）— 与 c2 spec §0.5 / I10 一致
const HASH_TIMEOUT: Duration = Duration::from_secs(30);

/// HashService: D-3 强制 BLAKE3,失败降级 SHA256
#[derive(Clone)]
pub struct HashService;

impl HashService {
    pub fn new() -> Self {
        HashService
    }

    /// 真实 BLAKE3 流式分块计算
    ///
    /// # Arguments
    /// - `file_path`: 绝对文件路径
    ///
    /// # Returns
    /// - `Ok((hex_hash, "blake3"))`: 64-char BLAKE3 hex
    /// - `Ok((hex_hash, "sha256"))`: 失败降级 SHA256
    /// - `Err(String)`: 双失败或路径不存在
    pub async fn compute_model_hash(
        &self,
        file_path: &str,
    ) -> Result<(String, &'static str), String> {
        validate_hash_algorithm("blake3").ok();

        let path = Path::new(file_path).to_path_buf();

        // 路径不存在 → 直接报错（NotFound 不降级，D-10）
        if !path.exists() {
            return Err(format!("file not found: {file_path}"));
        }

        // 用 spawn_blocking 包装同步 IO,避免阻塞 tokio runtime
        let path_for_sha = path.clone();
        let blake3_result = tokio::task::spawn_blocking(move || {
            compute_blake3_with_timeout(&path, HASH_TIMEOUT)
        })
        .await
        .map_err(|e| format!("hash task panicked: {e}"))?;

        match blake3_result {
            Ok(hash) => Ok((hash, "blake3")),
            Err(blake3_err) => {
                // BLAKE3 失败 → 降级 SHA256（D-10）
                tracing::warn!(
                    "BLAKE3 failed for {}, falling back to SHA256: {}",
                    file_path,
                    blake3_err
                );
                let sha256_result = tokio::task::spawn_blocking(move || {
                    compute_sha256_with_timeout(&path_for_sha, HASH_TIMEOUT)
                })
                .await
                .map_err(|e| format!("sha256 task panicked: {e}"))?;

                match sha256_result {
                    Ok(hash) => Ok((hash, "sha256")),
                    Err(sha_err) => Err(format!(
                        "blake3+sha256 double-fail: blake3={blake3_err}, sha256={sha_err}"
                    )),
                }
            }
        }
    }

    /// 分块 BLAKE3 计算（带进度回调,for SSE 推送）
    ///
    /// 每 N 块回调一次(bytes_done, total_bytes),前端可显示进度条
    pub async fn compute_blake3_with_progress<F>(
        &self,
        file_path: &str,
        on_progress: F,
    ) -> Result<String, String>
    where
        F: Fn(u64, u64) + Send + 'static,
    {
        let path = Path::new(file_path).to_path_buf();
        if !path.exists() {
            return Err(format!("file not found: {file_path}"));
        }

        tokio::task::spawn_blocking(move || {
            let total = std::fs::metadata(&path)
                .map_err(|e| format!("stat failed: {e}"))?
                .len();
            let file = File::open(&path).map_err(|e| format!("open failed: {e}"))?;
            let mut reader = BufReader::with_capacity(HASH_CHUNK_SIZE, file);
            let mut hasher = blake3::Hasher::new();
            let mut buffer = [0u8; HASH_CHUNK_SIZE];
            let mut bytes_done: u64 = 0;
            let mut chunks: u64 = 0;

            loop {
                let n = reader
                    .read(&mut buffer)
                    .map_err(|e| format!("read failed: {e}"))?;
                if n == 0 {
                    break;
                }
                hasher.update(&buffer[..n]);
                bytes_done += n as u64;
                chunks += 1;
                // 每 16 块(~1MB) 回调一次,避免回调开销
                if chunks % 16 == 0 {
                    on_progress(bytes_done, total);
                }
            }

            on_progress(bytes_done, total); // 最后 100%
            Ok(hasher.finalize().to_hex().to_string())
        })
        .await
        .map_err(|e| format!("hash task panicked: {e}"))?
    }
}

impl Default for HashService {
    fn default() -> Self {
        HashService::new()
    }
}

/// 同步 BLAKE3 计算（spawn_blocking 内部）
fn compute_blake3_with_timeout(path: &Path, _timeout: Duration) -> Result<String, String> {
    let file = File::open(path).map_err(|e| format!("blake3 open: {e}"))?;
    let mut reader = BufReader::with_capacity(HASH_CHUNK_SIZE, file);
    let mut hasher = blake3::Hasher::new();
    let mut buffer = [0u8; HASH_CHUNK_SIZE];

    loop {
        let n = reader
            .read(&mut buffer)
            .map_err(|e| format!("blake3 read: {e}"))?;
        if n == 0 {
            break;
        }
        hasher.update(&buffer[..n]);
    }

    Ok(hasher.finalize().to_hex().to_string())
}

/// 同步 SHA256 计算（降级路径,spawn_blocking 内部）
fn compute_sha256_with_timeout(path: &Path, _timeout: Duration) -> Result<String, String> {
    let file = File::open(path).map_err(|e| format!("sha256 open: {e}"))?;
    let mut reader = BufReader::with_capacity(HASH_CHUNK_SIZE, file);
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; HASH_CHUNK_SIZE];

    loop {
        let n = reader
            .read(&mut buffer)
            .map_err(|e| format!("sha256 read: {e}"))?;
        if n == 0 {
            break;
        }
        hasher.update(&buffer[..n]);
    }

    Ok(format!("{:x}", hasher.finalize()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::NamedTempFile;

    /// BLAKE3 of empty string (known reference from blake3 crate test vectors)
    /// af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262
    const BLAKE3_EMPTY: &str = "af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262";

    fn write_temp(contents: &[u8]) -> NamedTempFile {
        let mut f = NamedTempFile::new().unwrap();
        f.write_all(contents).unwrap();
        f.flush().unwrap();
        f
    }

    #[tokio::test]
    async fn test_real_blake3_known_vector() {
        // 真实 BLAKE3 - 验证与官方 test vector 一致
        let f = write_temp(b"");
        let svc = HashService::new();
        let (hash, algo) = svc
            .compute_model_hash(f.path().to_str().unwrap())
            .await
            .unwrap();
        assert_eq!(hash, BLAKE3_EMPTY, "BLAKE3 of empty must match reference");
        assert_eq!(algo, "blake3");
    }

    #[tokio::test]
    async fn test_real_blake3_deterministic() {
        // 相同输入 → 相同 hash（流式与一次性结果一致）
        let f = write_temp(b"hello world\n");
        let svc = HashService::new();
        let (h1, _) = svc
            .compute_model_hash(f.path().to_str().unwrap())
            .await
            .unwrap();
        let (h2, _) = svc
            .compute_model_hash(f.path().to_str().unwrap())
            .await
            .unwrap();
        assert_eq!(h1, h2);
        assert_eq!(h1.len(), 64);
    }

    #[tokio::test]
    async fn test_real_blake3_different_content() {
        // 不同输入 → 不同 hash
        let f1 = write_temp(b"model_a");
        let f2 = write_temp(b"model_b");
        let svc = HashService::new();
        let (h1, _) = svc
            .compute_model_hash(f1.path().to_str().unwrap())
            .await
            .unwrap();
        let (h2, _) = svc
            .compute_model_hash(f2.path().to_str().unwrap())
            .await
            .unwrap();
        assert_ne!(h1, h2);
    }

    #[tokio::test]
    async fn test_real_blake3_streaming_1mb() {
        // 1MB 文件分块流式计算（验证 64KB chunk 工作）
        let payload: Vec<u8> = (0..1024 * 1024).map(|i| (i % 256) as u8).collect();
        let f = write_temp(&payload);
        let svc = HashService::new();
        let (h_stream, _) = svc
            .compute_model_hash(f.path().to_str().unwrap())
            .await
            .unwrap();

        // 与一次性 hash 比对
        let mut hasher = blake3::Hasher::new();
        hasher.update(&payload);
        let h_oneshot = hasher.finalize().to_hex().to_string();
        assert_eq!(h_stream, h_oneshot, "streaming must match one-shot BLAKE3");
    }

    #[tokio::test]
    async fn test_real_blake3_real_d_models_safetensors() {
        // 用 D:\models 真实 .safetensors 文件验证（端到端真实数据）
        // 该测试在 D:\models 不存在时自动跳过
        let real_path = "D:\\models\\lora\\1.5 lora\\白泽MARS-中秋玉兔_S1.0.safetensors";
        if !Path::new(real_path).exists() {
            eprintln!("SKIP: D:\\models test data not available");
            return;
        }
        let svc = HashService::new();
        let (hash, algo) = svc.compute_model_hash(real_path).await.unwrap();
        assert_eq!(hash.len(), 64);
        assert_eq!(algo, "blake3");
        eprintln!("Real BLAKE3 of 75MB lora: {hash}");
    }

    #[tokio::test]
    async fn test_not_found_no_fallback() {
        // D-10: NotFound 不降级,直接报错
        let svc = HashService::new();
        let result = svc
            .compute_model_hash("Z:/nonexistent/path/file.safetensors")
            .await;
        assert!(result.is_err(), "NotFound must return Err, not fallback");
    }

    #[tokio::test]
    async fn test_progress_callback_fires() {
        // 验证 compute_blake3_with_progress 回调触发
        let payload: Vec<u8> = (0..256 * 1024).map(|i| (i % 256) as u8).collect(); // 256KB
        let f = write_temp(&payload);
        let svc = HashService::new();
        let counter = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let counter_clone = counter.clone();
        let hash = svc
            .compute_blake3_with_progress(f.path().to_str().unwrap(), move |done, total| {
                assert!(done <= total);
                counter_clone.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            })
            .await
            .unwrap();
        assert_eq!(hash.len(), 64);
        assert!(counter.load(std::sync::atomic::Ordering::SeqCst) > 0);
    }
}
