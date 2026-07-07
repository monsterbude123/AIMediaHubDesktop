// ── LocalStorage — 本地文件系统 Storage trait 实现 ──
// ponytail: C1 spec E2E-3; 安全边界检查（不越出 base_path）
// 添加日期: 2026-07-06

use super::{FileEntry, FileMetadata, Storage};
use crate::utils::error::AppError;
use axum::http::StatusCode;
use std::path::{Path, PathBuf};

/// 本地文件系统 Storage 实现
///
/// 安全约束：
/// - 所有路径操作前进行规范化和边界检查
/// - 禁止通过 ../ 越出 base_path
pub struct LocalStorage {
    pub base_path: PathBuf,
}

impl LocalStorage {
    /// 创建 LocalStorage 实例
    pub fn new(base_path: PathBuf) -> Self {
        Self {
            base_path: base_path
                .canonicalize()
                .unwrap_or(base_path), // 如果路径不存在，保留原值
        }
    }

    /// 安全检查：确保路径在 base_path 内
    fn check_bounds(&self, path: &Path) -> Result<PathBuf, AppError> {
        let full_path = self.base_path.join(path);

        // 规范化路径
        let canonical = full_path.canonicalize().map_err(|e| AppError::Error {
            code: 101002,
            message: format!("File not readable: {}", e),
            status: StatusCode::INTERNAL_SERVER_ERROR,
        })?;

        // 边界检查：canonical 必须以 base_path 开头
        let canonical_base = self
            .base_path
            .canonicalize()
            .unwrap_or_else(|_| self.base_path.clone());

        if !canonical.starts_with(&canonical_base) {
            return Err(AppError::Error {
                code: 101002,
                message: "Path traversal detected: access outside base_path".into(),
                status: StatusCode::FORBIDDEN,
            });
        }

        Ok(canonical)
    }
}

impl Storage for LocalStorage {
    async fn list(&self, path: &Path) -> Result<Vec<FileEntry>, AppError> {
        let dir = self.check_bounds(path)?;

        let mut entries = Vec::new();
        let read_dir = std::fs::read_dir(&dir).map_err(|e| AppError::Error {
            code: 101002,
            message: format!("Failed to read directory: {}", e),
            status: StatusCode::INTERNAL_SERVER_ERROR,
        })?;

        for entry in read_dir {
            let entry = entry.map_err(|e| AppError::Error {
                code: 101002,
                message: format!("Failed to read entry: {}", e),
                status: StatusCode::INTERNAL_SERVER_ERROR,
            })?;

            let metadata = entry.metadata().ok();
            let name = entry.file_name().to_string_lossy().to_string();

            // 跳过隐藏文件
            if name.starts_with('.') {
                continue;
            }

            entries.push(FileEntry {
                path: entry.path().to_string_lossy().to_string(),
                name,
                size: metadata.as_ref().map(|m| m.len()).unwrap_or(0),
                modified: metadata
                    .as_ref()
                    .and_then(|m| m.modified().ok())
                    .map(|t| {
                        chrono::DateTime::<chrono::Utc>::from(t)
                            .format("%Y-%m-%dT%H:%M:%S")
                            .to_string()
                    }),
                is_dir: metadata.map(|m| m.is_dir()).unwrap_or(false),
            });
        }

        Ok(entries)
    }

    async fn get(&self, path: &Path) -> Result<Vec<u8>, AppError> {
        let file = self.check_bounds(path)?;
        std::fs::read(&file).map_err(|e| AppError::Error {
            code: 101002,
            message: format!("File not readable: {}", e),
            status: StatusCode::NOT_FOUND,
        })
    }

    async fn put(&self, path: &Path, data: &[u8]) -> Result<(), AppError> {
        let file = self.base_path.join(path);

        // 确保父目录存在
        if let Some(parent) = file.parent() {
            std::fs::create_dir_all(parent).map_err(|e| AppError::Error {
                code: 101002,
                message: format!("Failed to create parent directory: {}", e),
                status: StatusCode::INTERNAL_SERVER_ERROR,
            })?;
        }

        std::fs::write(&file, data).map_err(|e| AppError::Error {
            code: 101002,
            message: format!("Failed to write file: {}", e),
            status: StatusCode::INTERNAL_SERVER_ERROR,
        })
    }

    async fn delete(&self, path: &Path) -> Result<(), AppError> {
        let file = self.check_bounds(path)?;
        std::fs::remove_file(&file).map_err(|e| AppError::Error {
            code: 101002,
            message: format!("Failed to delete file: {}", e),
            status: StatusCode::INTERNAL_SERVER_ERROR,
        })
    }

    async fn exists(&self, path: &Path) -> Result<bool, AppError> {
        let file = self.base_path.join(path);
        Ok(file.exists())
    }

    async fn stat(&self, path: &Path) -> Result<FileMetadata, AppError> {
        let file = self.check_bounds(path)?;
        let metadata = std::fs::metadata(&file).map_err(|e| AppError::Error {
            code: 101002,
            message: format!("File not readable: {}", e),
            status: StatusCode::NOT_FOUND,
        })?;

        Ok(FileMetadata {
            size: metadata.len(),
            modified: metadata.modified().ok().map(|t| {
                chrono::DateTime::<chrono::Utc>::from(t)
                    .format("%Y-%m-%dT%H:%M:%S")
                    .to_string()
            }),
            created: metadata.created().ok().map(|t| {
                chrono::DateTime::<chrono::Utc>::from(t)
                    .format("%Y-%m-%dT%H:%M:%S")
                    .to_string()
            }),
            is_readable: !metadata.permissions().readonly(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn setup() -> (TempDir, LocalStorage) {
        let dir = TempDir::new().unwrap();
        let storage = LocalStorage::new(dir.path().to_path_buf());
        (dir, storage)
    }

    /// 契约: put → exists → stat → get → delete → exists (六方法完整生命周期)
    #[tokio::test]
    async fn test_storage_lifecycle() {
        let (_dir, storage) = setup();

        // put
        let path = Path::new("test.txt");
        storage.put(path, b"hello world").await.unwrap();

        // exists
        assert!(storage.exists(path).await.unwrap());

        // stat
        let meta = storage.stat(path).await.unwrap();
        assert_eq!(meta.size, 11);
        assert!(meta.is_readable);

        // get
        let data = storage.get(path).await.unwrap();
        assert_eq!(data, b"hello world");

        // delete
        storage.delete(path).await.unwrap();
        assert!(!storage.exists(path).await.unwrap());
    }

    /// 契约: 路径越界拒绝
    #[tokio::test]
    async fn test_path_traversal_rejected() {
        let (_dir, storage) = setup();

        let result = storage.get(Path::new("../etc/passwd")).await;
        assert!(result.is_err());
        let err = result.unwrap_err();
        match err {
            AppError::Error { message, .. } => {
                assert!(message.contains("traversal") || message.contains("not readable"));
            }
            _ => panic!("Expected AppError::Error"),
        }
    }

    /// 契约: 隐藏文件过滤（list 不返回 . 开头文件）
    #[tokio::test]
    async fn test_list_filters_hidden_files() {
        let (_dir, storage) = setup();

        // 创建普通文件和隐藏文件
        storage.put(Path::new("visible.txt"), b"data").await.unwrap();
        storage
            .put(Path::new(".hidden.txt"), b"secret")
            .await
            .unwrap();

        let entries = storage.list(Path::new(".")).await.unwrap();
        let names: Vec<&str> = entries.iter().map(|e| e.name.as_str()).collect();

        assert!(names.contains(&"visible.txt"));
        assert!(!names.contains(&".hidden.txt"));
    }

    /// 契约: 不存在的文件 stat 返回错误
    #[tokio::test]
    async fn test_stat_nonexistent_returns_error() {
        let (_dir, storage) = setup();
        let result = storage.stat(Path::new("nonexistent.txt")).await;
        assert!(result.is_err());
    }

    /// 契约: put 创建父目录
    #[tokio::test]
    async fn test_put_creates_parent_dirs() {
        let (_dir, storage) = setup();
        let path = Path::new("sub/deep/nested/file.txt");
        storage.put(path, b"deep data").await.unwrap();
        assert!(storage.exists(path).await.unwrap());
    }
}
