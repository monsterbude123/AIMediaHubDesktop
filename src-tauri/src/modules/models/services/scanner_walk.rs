// ── Scanner Walk (DRIFT-4 拆分: 文件发现) ──
// 职责边界: walkdir 遍历 + 三级跳过第 0 级 (扩展名白名单) + 11 系统文件夹排除
// 不依赖: DB / Hash / Event
//
// ponytail: 与 hash_service / scanner_db 完全解耦 | 触发条件: 09 整体迁移
// 添加日期: 2026-07-16

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

// ── D-2: 11 系统文件夹（与 enums::DEFAULT_EXCLUDED_DIRS 对齐）──
// 重复定义一份:让 scanner_walk 不强依赖 enums 模块（D-2 决策独立可读）
pub(crate) const SCAN_EXCLUDED_DIRS: &[&str] = &[
    ".git",
    ".svn",
    ".hg",
    "node_modules",
    "__pycache__",
    ".venv",
    "venv",
    ".idea",
    ".vscode",
    ".DS_Store",
    "System Volume Information",
];

// ── D-8: 12 扩展名白名单（lower-case 不带 dot）──
pub(crate) const SCAN_EXTENSIONS: &[&str] = &[
    "safetensors",
    "ckpt",
    "pt",
    "gguf",
    "bin",
    "pth",
    "onnx",
    "engine",
    "mar",
    "pb",
    "tflite",
    "mlmodel",
];

// ── D-5: 附属文件扩展名（仅常量导出,scanner_db 内部使用）──
pub(crate) const AUX_CM_INFO: &str = "cm-info.json";
pub(crate) const AUX_PREVIEW_EXTS: &[&str] = &["png", "jpg", "jpeg", "webp"];
pub(crate) const AUX_YAML: &str = "yaml";

/// 收集候选文件:D-2 排除 + D-8 12 扩展名白名单
///
/// 行为约束(不可变):
/// - 递归 walkdir (`follow_links(false)`)
/// - 跳过 SCAN_EXCLUDED_DIRS 列表中的目录
/// - 仅保留扩展名 ∈ SCAN_EXTENSIONS (不区分大小写)
/// - 损坏 entry(Walkdir 错误) → warn + 跳过,不中断整体扫描
pub(crate) fn collect_candidate_files(root: &Path) -> Vec<PathBuf> {
    let mut files = Vec::new();
    let excluded: HashSet<&str> = SCAN_EXCLUDED_DIRS.iter().copied().collect();

    for entry in WalkDir::new(root)
        .follow_links(false)
        .into_iter()
        .filter_entry(|e| {
            // 跳过排除目录
            if e.file_type().is_dir() {
                if let Some(name) = e.file_name().to_str() {
                    return !excluded.contains(name);
                }
            }
            true
        })
    {
        let entry = match entry {
            Ok(e) => e,
            Err(e) => {
                tracing::warn!("walkdir entry error: {e}");
                continue;
            }
        };

        if entry.file_type().is_dir() {
            continue;
        }

        // 扩展名匹配(不区分大小写)
        let path = entry.path();
        let ext = match path.extension().and_then(|e| e.to_str()) {
            Some(e) => e.to_lowercase(),
            None => continue,
        };
        if !SCAN_EXTENSIONS.contains(&ext.as_str()) {
            continue;
        }

        files.push(path.to_path_buf());
    }
    files
}

// ═══════════════════════════════════════════════════════════════════
// Unit Tests — 单元测试就近放置
// ═══════════════════════════════════════════════════════════════════

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    /// D-8: 12 扩展名白名单
    #[test]
    fn test_d8_12_extensions_whitelist() {
        assert_eq!(SCAN_EXTENSIONS.len(), 12, "D-8: 12 扩展名");
        assert!(SCAN_EXTENSIONS.contains(&"safetensors"));
        assert!(SCAN_EXTENSIONS.contains(&"onnx"));
        assert!(SCAN_EXTENSIONS.contains(&"mlmodel"));
    }

    /// D-2: 11 系统文件夹排除
    #[test]
    fn test_d2_11_excluded_dirs() {
        assert_eq!(SCAN_EXCLUDED_DIRS.len(), 11, "D-2: 11 系统文件夹");
        assert!(SCAN_EXCLUDED_DIRS.contains(&".git"));
        assert!(SCAN_EXCLUDED_DIRS.contains(&"node_modules"));
        assert!(SCAN_EXCLUDED_DIRS.contains(&"System Volume Information"));
    }

    /// walkdir 真实收集 .safetensors / 排除 .git / 排除非白名单
    #[test]
    fn test_walkdir_collects_safetensors_excludes_git() {
        let tmp = TempDir::new().unwrap();
        let root = tmp.path();

        // 1 个 .safetensors
        std::fs::write(root.join("model_a.safetensors"), b"fake model data").unwrap();
        // 1 个 .gguf
        std::fs::write(root.join("model_b.gguf"), b"fake gguf").unwrap();
        // 1 个 .txt (非白名单 → 排除)
        std::fs::write(root.join("readme.txt"), b"text file").unwrap();
        // 1 个 .git/config (排除)
        std::fs::create_dir_all(root.join(".git")).unwrap();
        std::fs::write(root.join(".git").join("config"), b"git config").unwrap();
        // 1 个 node_modules/lib.safetensors (排除)
        std::fs::create_dir_all(root.join("node_modules")).unwrap();
        std::fs::write(
            root.join("node_modules").join("lib.safetensors"),
            b"fake",
        )
        .unwrap();
        // 1 个 子目录/真模型.safetensors (递归)
        std::fs::create_dir_all(root.join("subdir")).unwrap();
        std::fs::write(
            root.join("subdir").join("deep.safetensors"),
            b"fake",
        )
        .unwrap();

        let files = collect_candidate_files(root);
        let names: Vec<String> = files
            .iter()
            .map(|p| p.file_name().unwrap().to_string_lossy().to_string())
            .collect();

        assert!(
            names.iter().any(|n| n == "model_a.safetensors"),
            "应找到 model_a.safetensors,got {names:?}"
        );
        assert!(
            names.iter().any(|n| n == "model_b.gguf"),
            "应找到 model_b.gguf,got {names:?}"
        );
        assert!(
            names.iter().any(|n| n == "deep.safetensors"),
            "应递归到子目录,got {names:?}"
        );
        assert!(
            !names.iter().any(|n| n == "readme.txt"),
            "不应找到 readme.txt,got {names:?}"
        );
        assert!(
            !names.iter().any(|n| n.contains("node_modules")),
            "不应找到 node_modules,got {names:?}"
        );
        assert_eq!(files.len(), 3, "应只 3 个 .safetensors/.gguf,got {files:?}");
    }

    /// 扩展名大小写不敏感
    #[test]
    fn test_walkdir_case_insensitive_extension() {
        let tmp = TempDir::new().unwrap();
        std::fs::write(
            tmp.path().join("Model.SAFETENSORS"),
            b"data",
        )
        .unwrap();
        std::fs::write(tmp.path().join("Model.GgUf"), b"data").unwrap();
        std::fs::write(tmp.path().join("Model.ONNX"), b"data").unwrap();
        let files = collect_candidate_files(tmp.path());
        assert_eq!(files.len(), 3, "应识别大写扩展名");
    }
}
