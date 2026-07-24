// ── Retry Config (T22-A) ──
//
// 指数退避: base_delay_ms * backoff_multiplier^retry_count
// 默认: max_retries=3, base_delay_ms=1000, backoff_multiplier=2
//   第 1 次失败 → 1s 后重试
//   第 2 次失败 → 2s 后重试
//   第 3 次失败 → 4s 后重试
//   第 4 次失败 → 不再重试 (retry_count >= max_retries)

use std::time::Duration;

#[derive(Debug, Clone)]
pub struct RetryConfig {
    pub max_retries: u32,
    pub base_delay_ms: u64,
    pub backoff_multiplier: u32,
}

impl Default for RetryConfig {
    fn default() -> Self {
        Self {
            max_retries: 3,
            base_delay_ms: 1000,
            backoff_multiplier: 2,
        }
    }
}

impl RetryConfig {
    /// 计算指定 retry_count 对应的延迟
    /// retry_count=0 表示第一次失败 → base_delay
    pub fn delay_for_retry(&self, retry_count: u32) -> Duration {
        let multiplier = self.backoff_multiplier.saturating_pow(retry_count) as u64;
        Duration::from_millis(self.base_delay_ms.saturating_mul(multiplier))
    }

    /// 是否还能继续重试
    pub fn can_retry(&self, current_retry_count: u32) -> bool {
        current_retry_count < self.max_retries
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_values() {
        let cfg = RetryConfig::default();
        assert_eq!(cfg.max_retries, 3);
        assert_eq!(cfg.base_delay_ms, 1000);
        assert_eq!(cfg.backoff_multiplier, 2);
    }

    #[test]
    fn test_delay_for_retry() {
        let cfg = RetryConfig::default();
        assert_eq!(cfg.delay_for_retry(0).as_millis(), 1000);
        assert_eq!(cfg.delay_for_retry(1).as_millis(), 2000);
        assert_eq!(cfg.delay_for_retry(2).as_millis(), 4000);
        assert_eq!(cfg.delay_for_retry(3).as_millis(), 8000);
    }

    #[test]
    fn test_can_retry() {
        let cfg = RetryConfig::default();
        assert!(cfg.can_retry(0));
        assert!(cfg.can_retry(1));
        assert!(cfg.can_retry(2));
        assert!(!cfg.can_retry(3));
        assert!(!cfg.can_retry(4));
    }
}
