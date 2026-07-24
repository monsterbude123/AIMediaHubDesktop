// ── Scanner Hash (DRIFT-4 拆分: Hash 计算 + 4 路并发控制) ──
// 职责边界: 4 路并发 BLAKE3 (D-7) + SHA256 降级 (D-10) + 三级跳过 Level-2
// 不依赖: walk / DB write
// 复用: 上游 hash_service::HashService (D-3 强制 BLAKE3,失败降级 SHA256)
//
// ponytail: Semaphore + HashService 解耦, scanner_service 只调 facade | 触发条件: 09 整体迁移
// 添加日期: 2026-07-16

use std::path::Path;
use std::sync::Arc;
use tokio::sync::Semaphore;

use super::hash_service::HashService;

// ── D-7: 4 路并发许可 ──
pub(crate) const DEFAULT_MAX_CONCURRENT_HASH: usize = 4;

/// HashCoordinator: 封装 Semaphore + HashService,提供"单次取许可+计算"门面
///
/// 设计动机: scanner_service 的 scan_paths 主循环只关心
///   "给我一个文件,我给你 (hash, algo)"
/// 不需要直接接触 Semaphore/HashService 细节,降低 scanner_service.rs 体积。
#[derive(Clone)]
pub(crate) struct HashCoordinator {
    sem: Arc<Semaphore>,
    svc: HashService,
}

impl HashCoordinator {
    pub(crate) fn new() -> Self {
        Self {
            sem: Arc::new(Semaphore::new(DEFAULT_MAX_CONCURRENT_HASH)),
            svc: HashService::new(),
        }
    }

    /// 4 路并发 BLAKE3 计算 (D-7) + SHA256 降级 (D-10)
    ///
    /// 流程: acquire permit → HashService.compute_model_hash
    /// 错误: acquire 失败或 hash 双失败 → 透传
    pub(crate) async fn compute_with_semaphore(
        &self,
        file_path: &Path,
    ) -> Result<(String, &'static str), String> {
        let _permit = self
            .sem
            .acquire()
            .await
            .map_err(|e| format!("semaphore acquire failed: {e}"))?;
        self.svc
            .compute_model_hash(&file_path.to_string_lossy())
            .await
    }
}

impl Default for HashCoordinator {
    fn default() -> Self {
        Self::new()
    }
}

// ═══════════════════════════════════════════════════════════════════
// Unit Tests — 单元测试就近放置
// ═══════════════════════════════════════════════════════════════════

#[cfg(test)]
mod tests {
    use super::*;

    /// D-7: 4 路并发上限
    #[test]
    fn test_d7_4_concurrent() {
        assert_eq!(DEFAULT_MAX_CONCURRENT_HASH, 4);
    }

    /// HashCoordinator 默认构造
    #[tokio::test]
    async fn test_hash_coordinator_compute_empty_file() {
        let tmp = tempfile::NamedTempFile::new().unwrap();
        let coord = HashCoordinator::new();
        let (hash, algo) = coord
            .compute_with_semaphore(tmp.path())
            .await
            .expect("BLAKE3 of empty file should succeed");
        // BLAKE3 of empty: af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262
        assert_eq!(hash.len(), 64, "BLAKE3 64-char hex");
        assert_eq!(algo, "blake3");
    }
}
