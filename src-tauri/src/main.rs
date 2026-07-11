// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // 步骤 0: 加载 .env 文件（必须在 tracing 前）
    // cargo tauri dev 会将 CWD 切换到 src-tauri/，所以需要多级回退查找
    let env_paths = [".env", "../.env", "../../.env"];
    let mut loaded = false;
    for path in &env_paths {
        match dotenvy::from_filename(path) {
            Ok(p) => {
                eprintln!("Loaded .env from {:?}", p);
                loaded = true;
                break;
            }
            Err(_) => continue,
        }
    }
    if !loaded {
        eprintln!("No .env file found (tried: {})", env_paths.join(", "));
    }

    // 步骤 1: 最早初始化 tracing 日志系统
    // _guard 必须保持存活直到应用退出
    let (_guard, logs_buffer, logs_broadcaster) =
        aigc_media_hub_lib::utils::tracing_init::init("logs", "info");

    tracing::info!("AIGC Media Hub v{} starting...", env!("CARGO_PKG_VERSION"));

    aigc_media_hub_lib::run(logs_buffer, logs_broadcaster)
}
