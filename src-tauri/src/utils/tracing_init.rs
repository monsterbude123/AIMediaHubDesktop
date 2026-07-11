use std::path::PathBuf;
use tracing_appender::non_blocking::WorkerGuard;
use tracing_subscriber::fmt::format::FmtSpan;
use tracing_subscriber::layer::SubscriberExt;
use tracing_subscriber::util::SubscriberInitExt;
use tracing_subscriber::EnvFilter;

/// 初始化 tracing 日志系统
///
/// - stdout: 使用 RUST_LOG 环境变量控制级别（默认 info）
/// - 文件: 写入 `logs/app.log.YYYY-MM-DD`，滚动按日
///
/// 返回 `WorkerGuard`，必须保持存活直到应用退出（否则文件日志丢失）。
pub fn init(log_dir: &str, default_level: &str) -> WorkerGuard {
    // 创建日志目录
    let log_path = PathBuf::from(log_dir);
    std::fs::create_dir_all(&log_path).ok();

    // 文件 appender — 按日滚动
    let file_appender = tracing_appender::rolling::daily(&log_path, "app.log");

    // 非阻塞写入器
    let (non_blocking, guard) = tracing_appender::non_blocking(file_appender);

    // 构建 env filter
    let env_filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new(default_level));

    // stdout layer — 人类可读格式
    let stdout_layer = tracing_subscriber::fmt::layer()
        .with_span_events(FmtSpan::CLOSE)
        .with_target(true)
        .pretty();

    // 文件 layer — JSON 格式（便于日志分析）
    let file_layer = tracing_subscriber::fmt::layer()
        .with_writer(non_blocking)
        .with_target(true)
        .with_span_events(FmtSpan::CLOSE)
        .json();

    tracing_subscriber::registry()
        .with(env_filter)
        .with(stdout_layer)
        .with(file_layer)
        .init();

    guard
}
