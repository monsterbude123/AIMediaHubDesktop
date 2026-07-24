#!/usr/bin/env python3
"""
T8 批量转换: 将 19 个 test 文件中的 AppState { ... } 字面量替换为 AppState::new(...)
基于 lib.rs 中新增的 AppState::new() 构造函数。
"""
import re
from pathlib import Path

# 标准 pattern A: 简单形式（9 个文件）
#   let state = AppState {
#       pool: pool.clone(),  // 或 pool
#       config,
#       plugin_registry: std::sync::Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
#           pool.clone(),
#       ))),
#       scan_event_tx,
#       logs_buffer: create_shared_buffer(),
#       logs_broadcaster: create_shared_broadcaster(),
#       task_service,
#       scheduler,
#       sse_broadcaster,
#   };

# 简单 pattern,带 pool.clone() 和 PluginRegistry::new(pool.clone())
PATTERN_A = re.compile(
    r"let state = AppState \{\s*"
    r"pool: (pool(?:\.clone\(\))?),\s*"
    r"config,\s*"
    r"plugin_registry: std::sync::Arc::new\(tokio::sync::RwLock::new\(PluginRegistry::new\(\s*"
    r"(pool(?:\.clone\(\))?|SqlitePool::connect\(\"sqlite::memory:\"\)\.await\.unwrap\(\))\s*"
    r"\)\)\),\s*"
    r"scan_event_tx,\s*"
    r"logs_buffer: create_shared_buffer\(\),\s*"
    r"logs_broadcaster: create_shared_broadcaster\(\),\s*"
    r"task_service,\s*"
    r"scheduler,\s*"
    r"sse_broadcaster,\s*"
    r"\};"
)

# 复杂 pattern (model_download_worker_test.rs 用的写法 + 复杂 plugin_registry block)
PATTERN_PLUGIN_BLOCK = re.compile(
    r"let state = AppState \{\s*"
    r"pool: (pool(?:\.clone\(\))?),\s*"
    r"config,\s*"
    r"plugin_registry: std::sync::Arc::new\(tokio::sync::RwLock::new\(\{\s*"
    r"let mut registry = PluginRegistry::new\(pool\);\s*"
    r"// 从 DB 刷新缓存\s*"
    r"let plugin_dir = std::path::PathBuf::from\(\"src/plugins\"\);\s*"
    r"let _ = registry\.scan\(&plugin_dir\)\.await; // ignore error if dir not exist\s*"
    r"registry\s*"
    r"\}\)\),\s*"
    r"scan_event_tx,\s*"
    r"logs_buffer: create_shared_buffer\(\),\s*"
    r"logs_broadcaster: create_shared_broadcaster\(\),\s*"
    r"task_service,\s*"
    r"scheduler,\s*"
    r"sse_broadcaster,\s*"
    r"\};"
)

# 复杂 pattern (make_state pattern 用了 sse 而非 sse_broadcaster, 4 个文件)
#   let state = AppState {
#       pool,
#       config,
#       plugin_registry: Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
#           SqlitePool::connect("sqlite::memory:").await.unwrap(),
#       ))),
#       scan_event_tx,
#       logs_buffer: create_shared_buffer(),
#       logs_broadcaster: create_shared_broadcaster(),
#       task_service,
#       sse_broadcaster: sse,
#       scheduler,
#   };
PATTERN_SSE = re.compile(
    r"let state = AppState \{\s*"
    r"pool,\s*"
    r"config,\s*"
    r"plugin_registry: Arc::new\(tokio::sync::RwLock::new\(PluginRegistry::new\(\s*"
    r"(pool(?:\.clone\(\))?|SqlitePool::connect\(\"sqlite::memory:\"\)\.await\.unwrap\(\))\s*"
    r"\)\)\),\s*"
    r"scan_event_tx,\s*"
    r"logs_buffer: create_shared_buffer\(\),\s*"
    r"logs_broadcaster: create_shared_broadcaster\(\),\s*"
    r"task_service,\s*"
    r"sse_broadcaster: sse,\s*"
    r"scheduler,\s*"
    r"\};"
)

# 复杂 pattern (scheduler_concurrency_test.rs / model_download_worker_test.rs 类似但顺序不同)
#   let state = AppState {
#       pool: pool.clone(),
#       config,
#       plugin_registry: Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
#           SqlitePool::connect("sqlite::memory:").await.unwrap(),
#       ))),
#       scan_event_tx,
#       logs_buffer: create_shared_buffer(),
#       logs_broadcaster: create_shared_broadcaster(),
#       task_service: task_service.clone(),
#       scheduler: scheduler.clone(),
#       sse_broadcaster: sse_broadcaster.clone(),
#   };
PATTERN_TASKQUEUE_FULL = re.compile(
    r"let state = AppState \{\s*"
    r"pool: (pool(?:\.clone\(\))?),\s*"
    r"config,\s*"
    r"plugin_registry: Arc::new\(tokio::sync::RwLock::new\(PluginRegistry::new\(\s*"
    r"(pool(?:\.clone\(\))?|SqlitePool::connect\(\"sqlite::memory:\"\)\.await\.unwrap\(\))\s*"
    r"\)\)\),\s*"
    r"scan_event_tx,\s*"
    r"logs_buffer: create_shared_buffer\(\),\s*"
    r"logs_broadcaster: create_shared_broadcaster\(\),\s*"
    r"task_service: task_service\.clone\(\),\s*"
    r"scheduler: scheduler\.clone\(\),\s*"
    r"sse_broadcaster: sse_broadcaster\.clone\(\),\s*"
    r"\};"
)

# 复杂 pattern (task_queue_framework_test.rs - make_state style with sse + scheduler order different)
#   let state = AppState {
#       pool,
#       config,
#       plugin_registry: Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
#           SqlitePool::connect("sqlite::memory:").await.unwrap(),
#       ))),
#       scan_event_tx,
#       logs_buffer: create_shared_buffer(),
#       logs_broadcaster: create_shared_broadcaster(),
#       task_service,
#       sse_broadcaster: sse,
#       scheduler,
#   };
# (与 PATTERN_SSE 相同)

# 复杂 pattern (aigc_global_stream_test.rs - make_app style)
#   let state = AppState {
#       pool,
#       config,
#       plugin_registry: Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(
#           SqlitePool::connect("sqlite::memory:").await.unwrap(),
#       ))),
#       scan_event_tx,
#       logs_buffer: create_shared_buffer(),
#       logs_broadcaster: create_shared_broadcaster(),
#       task_service,
#       scheduler,
#       sse_broadcaster: sse,
#   };
PATTERN_AIGC = re.compile(
    r"let state = AppState \{\s*"
    r"pool,\s*"
    r"config,\s*"
    r"plugin_registry: Arc::new\(tokio::sync::RwLock::new\(PluginRegistry::new\(\s*"
    r"(pool(?:\.clone\(\))?|SqlitePool::connect\(\"sqlite::memory:\"\)\.await\.unwrap\(\))\s*"
    r"\)\)\),\s*"
    r"scan_event_tx,\s*"
    r"logs_buffer: create_shared_buffer\(\),\s*"
    r"logs_broadcaster: create_shared_broadcaster\(\),\s*"
    r"task_service,\s*"
    r"scheduler,\s*"
    r"sse_broadcaster: sse,\s*"
    r"\};"
)

# 复杂 pattern (model_download_worker_test.rs - 已经与 PATTERN_TASKQUEUE_FULL 类似)
# 同样有 task_service.clone() 等

# 转换函数
def convert_pattern_a(content: str) -> str:
    """简单模式: pool/config/plugin_registry/scan_event_tx/logs_buffer/logs_broadcaster/task_service/scheduler/sse_broadcaster"""
    def repl(match):
        pool_arg = match.group(1)
        registry_arg = match.group(2)
        return (
            f"let state = AppState::new(\n"
            f"        {pool_arg},\n"
            f"        config,\n"
            f"        std::sync::Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(\n"
            f"            {registry_arg},\n"
            f"        ))),\n"
            f"        scan_event_tx,\n"
            f"        create_shared_buffer(),\n"
            f"        create_shared_broadcaster(),\n"
            f"        task_service,\n"
            f"        scheduler,\n"
            f"        sse_broadcaster,\n"
            f"    );"
        )
    return PATTERN_A.sub(repl, content)

def convert_pattern_sse(content: str) -> str:
    """make_state style: sse 而非 sse_broadcaster"""
    def repl(match):
        registry_arg = match.group(1)
        return (
            f"let state = AppState::new(\n"
            f"        pool,\n"
            f"        config,\n"
            f"        Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(\n"
            f"            {registry_arg},\n"
            f"        ))),\n"
            f"        scan_event_tx,\n"
            f"        create_shared_buffer(),\n"
            f"        create_shared_broadcaster(),\n"
            f"        task_service,\n"
            f"        sse_broadcaster: sse,\n"
            f"        scheduler,\n"
            f"    );"
        )
    return PATTERN_SSE.sub(repl, content)

def convert_pattern_aigc(content: str) -> str:
    """aigc_global_stream style: sse 而非 sse_broadcaster 在最后"""
    def repl(match):
        registry_arg = match.group(1)
        return (
            f"let state = AppState::new(\n"
            f"        pool,\n"
            f"        config,\n"
            f"        Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(\n"
            f"            {registry_arg},\n"
            f"        ))),\n"
            f"        scan_event_tx,\n"
            f"        create_shared_buffer(),\n"
            f"        create_shared_broadcaster(),\n"
            f"        task_service,\n"
            f"        scheduler,\n"
            f"        sse_broadcaster: sse,\n"
            f"    );"
        )
    return PATTERN_AIGC.sub(repl, content)

def convert_pattern_taskqueue_full(content: str) -> str:
    """task_service.clone() / scheduler.clone() / sse_broadcaster.clone()"""
    def repl(match):
        pool_arg = match.group(1)
        registry_arg = match.group(2)
        return (
            f"let state = AppState::new(\n"
            f"        {pool_arg},\n"
            f"        config,\n"
            f"        Arc::new(tokio::sync::RwLock::new(PluginRegistry::new(\n"
            f"            {registry_arg},\n"
            f"        ))),\n"
            f"        scan_event_tx,\n"
            f"        create_shared_buffer(),\n"
            f"        create_shared_broadcaster(),\n"
            f"        task_service: task_service.clone(),\n"
            f"        scheduler: scheduler.clone(),\n"
            f"        sse_broadcaster: sse_broadcaster.clone(),\n"
            f"    );"
        )
    return PATTERN_TASKQUEUE_FULL.sub(repl, content)

def convert_pattern_plugin_block(content: str) -> str:
    """复杂 plugin_registry block"""
    def repl(match):
        pool_arg = match.group(1)
        return (
            f"let state = AppState::new(\n"
            f"        {pool_arg},\n"
            f"        config,\n"
            f"        std::sync::Arc::new(tokio::sync::RwLock::new({{\n"
            f"            let mut registry = PluginRegistry::new(pool);\n"
            f"            // 从 DB 刷新缓存\n"
            f"            let plugin_dir = std::path::PathBuf::from(\"src/plugins\");\n"
            f"            let _ = registry.scan(&plugin_dir).await; // ignore error if dir not exist\n"
            f"            registry\n"
            f"        }})),\n"
            f"        scan_event_tx,\n"
            f"        create_shared_buffer(),\n"
            f"        create_shared_broadcaster(),\n"
            f"        task_service,\n"
            f"        scheduler,\n"
            f"        sse_broadcaster,\n"
            f"    );"
        )
    return PATTERN_PLUGIN_BLOCK.sub(repl, content)

# 处理的 test 文件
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
    "d:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/tests/plugin_api_contract_test.rs",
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
        print(f"SKIP: {fp} (not found)")
        continue
    content = path.read_text(encoding="utf-8")
    original = content
    # 试各种 pattern
    if "AppState {" in content:
        # 按特定顺序匹配(复杂优先)
        new_content = convert_pattern_plugin_block(content)
        if "AppState {" in new_content:
            new_content = convert_pattern_taskqueue_full(new_content)
        if "AppState {" in new_content:
            new_content = convert_pattern_aigc(new_content)
        if "AppState {" in new_content:
            new_content = convert_pattern_sse(new_content)
        if "AppState {" in new_content:
            new_content = convert_pattern_a(new_content)
        if "AppState {" in new_content:
            print(f"⚠️  WARN: {fp} still has AppState {{ }} literal")
            print(f"   Location hint:")
            for line in new_content.split("\n"):
                if "AppState {" in line:
                    print(f"     >>> {line}")
        else:
            path.write_text(new_content, encoding="utf-8")
            print(f"✅ CONVERTED: {fp}")
    else:
        print(f"NOOP: {fp} (no AppState {{)")

print("\nDone.")
