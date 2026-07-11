use std::path::PathBuf;
use tracing_appender::non_blocking::WorkerGuard;
use tracing_subscriber::fmt::format::FmtSpan;
use tracing_subscriber::layer::{Layer, SubscriberExt};
use tracing_subscriber::util::SubscriberInitExt;
use tracing_subscriber::EnvFilter;

use crate::services::logs::{create_shared_broadcaster, create_shared_buffer, LogsLayer};
use crate::services::logs::{SharedLogBroadcaster, SharedLogsBuffer};

/// 初始化 tracing 日志系统
///
/// - stdout: 使用 RUST_LOG 环境变量控制级别（默认 info）
/// - 文件: 写入 `logs/app.log.YYYY-MM-DD`，滚动按日
/// - 12-bottom-panel-logs: 追加 LogsLayer（拦截 → ring buffer → SSE 推送）
///
/// 返回 `(WorkerGuard, SharedLogsBuffer, SharedLogBroadcaster)`，三者必须保持存活直到应用退出。
pub fn init(
    log_dir: &str,
    default_level: &str,
) -> (WorkerGuard, SharedLogsBuffer, SharedLogBroadcaster) {
    // 创建日志目录
    let log_path = PathBuf::from(log_dir);
    std::fs::create_dir_all(&log_path).ok();

    // 文件 appender — 按日滚动
    let file_appender = tracing_appender::rolling::daily(&log_path, "app.log");

    // 非阻塞写入器
    let (non_blocking, guard) = tracing_appender::non_blocking(file_appender);

    // 构建 env filter
    let env_filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new(default_level));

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

    // 12-bottom-panel-logs: 创建 logs buffer + broadcaster + LogsLayer
    let buffer = create_shared_buffer();
    let broadcaster = create_shared_broadcaster();
    let logs_layer = LogsLayer::new(buffer.clone(), broadcaster.clone());

    // 把 LogsLayer 转成 type-erased Box<dyn Layer + Send + Sync>（动态分发）
    // 避免与 .with() 的 chain 类型推导冲突
    let logs_layer_box = logs_layer.boxed();

    tracing_subscriber::registry()
        .with(env_filter)
        .with(logs_layer_box)
        .with(stdout_layer)
        .with(file_layer)
        .init();

    (guard, buffer, broadcaster)
}
