#!/usr/bin/env python3
"""T8 简化版: 直接字符串替换"""
from pathlib import Path

# 简单模式: pool: pool.clone() 形式
SIMPLE_POOL_CLONE = """    let state = AppState {
        pool: pool.clone(),
        config,
        plugin_registry: std::sync::Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            pool.clone(),
        ))),
        scan_event_tx,
        logs_buffer: create_shared_buffer(),
        logs_broadcaster: create_shared_broadcaster(),
        task_service,
        scheduler,
        sse_broadcaster,
    };"""

SIMPLE_POOL_CLONE_NEW = """    let state = AppState::new(
        pool.clone(),
        config,
        std::sync::Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            pool.clone(),
        ))),
        scan_event_tx,
        create_shared_buffer(),
        create_shared_broadcaster(),
        task_service,
        scheduler,
        sse_broadcaster,
    );"""

# 简单模式: pool: pool 形式
SIMPLE_POOL = """    let state = AppState {
        pool,
        config,
        plugin_registry: Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            SqlitePool::connect("sqlite::memory:").await.unwrap(),
        ))),
        scan_event_tx,
        logs_buffer: create_shared_buffer(),
        logs_broadcaster: create_shared_broadcaster(),
        task_service,
        scheduler,
        sse_broadcaster: sse,
    };"""

SIMPLE_POOL_NEW = """    let state = AppState::new(
        pool,
        config,
        Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            SqlitePool::connect("sqlite::memory:").await.unwrap(),
        ))),
        scan_event_tx,
        create_shared_buffer(),
        create_shared_broadcaster(),
        task_service,
        scheduler,
        sse_broadcaster: sse,
    );"""

# make_state 形式: 返回 AppState
MAKE_STATE = """    AppState {
        pool,
        config,
        plugin_registry: Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            SqlitePool::connect("sqlite::memory:").await.unwrap(),
        ))),
        scan_event_tx,
        logs_buffer: create_shared_buffer(),
        logs_broadcaster: create_shared_broadcaster(),
        task_service,
        sse_broadcaster: sse,
        scheduler,
    }"""

MAKE_STATE_NEW = """    AppState::new(
        pool,
        config,
        Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            SqlitePool::connect("sqlite::memory:").await.unwrap(),
        ))),
        scan_event_tx,
        create_shared_buffer(),
        create_shared_broadcaster(),
        task_service,
        sse_broadcaster: sse,
        scheduler,
    )"""

# task_service: task_service.clone() 形式
TASK_CLONE = """    let state = AppState {
        pool: pool.clone(),
        config,
        plugin_registry: Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            SqlitePool::connect("sqlite::memory:").await.unwrap(),
        ))),
        scan_event_tx,
        logs_buffer: create_shared_buffer(),
        logs_broadcaster: create_shared_broadcaster(),
        task_service: task_service.clone(),
        scheduler: scheduler.clone(),
        sse_broadcaster: sse_broadcaster.clone(),
    };"""

TASK_CLONE_NEW = """    let state = AppState::new(
        pool.clone(),
        config,
        Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
            SqlitePool::connect("sqlite::memory:").await.unwrap(),
        ))),
        scan_event_tx,
        create_shared_buffer(),
        create_shared_broadcaster(),
        task_service: task_service.clone(),
        scheduler: scheduler.clone(),
        sse_broadcaster: sse_broadcaster.clone(),
    );"""

REPLACEMENTS = [
    (SIMPLE_POOL_CLONE, SIMPLE_POOL_CLONE_NEW),
    (SIMPLE_POOL, SIMPLE_POOL_NEW),
    (MAKE_STATE, MAKE_STATE_NEW),
    (TASK_CLONE, TASK_CLONE_NEW),
]

test_files = [
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/asset_api_contract_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/connectivity_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/aigc_global_stream_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/diagnostic_api_contract_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/health_contract_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/integration_download_hash_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/integration_scan_api_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/model_contract_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/model_l1_rework_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/model_phase_a_contract_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/sse_integration_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/storage_mount_api_contract_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/model_download_enqueue_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/model_download_worker_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/scheduler_concurrency_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/task_queue_framework_test.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/contract_logs.rs",
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/asset_dedup_contract_test.rs",
]

for fp in test_files:
    path = Path(fp)
    if not path.exists():
        print(f"SKIP: {fp}")
        continue
    content = path.read_text(encoding="utf-8")
    original = content
    matched_any = False
    for old, new in REPLACEMENTS:
        if old in content:
            content = content.replace(old, new)
            matched_any = True
    if "AppState {" in content:
        # 仍含有 AppState { 字面量
        if matched_any:
            # 已替换了一部分,但还有
            for old, new in REPLACEMENTS:
                if old in content:
                    content = content.replace(old, new)
        if "AppState {" in content:
            print(f"⚠️  PARTIAL: {fp} still has AppState {{ }}")
            for i, line in enumerate(content.split("\n"), 1):
                if "AppState {" in line:
                    print(f"   L{i}: {line}")
        else:
            path.write_text(content, encoding="utf-8")
            print(f"✅ CONVERTED: {fp}")
    elif matched_any:
        path.write_text(content, encoding="utf-8")
        print(f"✅ CONVERTED: {fp}")
    else:
        print(f"NOOP: {fp}")

print("\nDone.")
