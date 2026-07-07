// ── Storage Trait — 文件存储抽象层 ──
// ponytail: C1 spec I1; 01-asset-management.md §4; ADR-014 (自研 trait)
// 添加日期: 2026-07-06

use crate::utils::error::AppError;
use std::path::Path;

/// 文件条目（列表用）
#[derive(Debug, Clone)]
pub struct FileEntry {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub modified: Option<String>,
    pub is_dir: bool,
}

/// 文件元数据（详情用）
#[derive(Debug, Clone)]
pub struct FileMetadata {
    pub size: u64,
    pub modified: Option<String>,
    pub created: Option<String>,
    pub is_readable: bool,
}

/// Storage trait — 文件存储抽象
///
/// 六方法：list / get / put / delete / exists / stat
/// Phase 1 仅 LocalStorage 实现
#[allow(async_fn_in_trait)]
pub trait Storage: Send + Sync {
    /// 列出目录内容（流式，非递归）
    async fn list(&self, path: &Path) -> Result<Vec<FileEntry>, AppError>;

    /// 读取文件内容为字节
    async fn get(&self, path: &Path) -> Result<Vec<u8>, AppError>;

    /// 写入文件（创建或覆盖）
    async fn put(&self, path: &Path, data: &[u8]) -> Result<(), AppError>;

    /// 删除文件
    async fn delete(&self, path: &Path) -> Result<(), AppError>;

    /// 检查文件是否存在
    async fn exists(&self, path: &Path) -> Result<bool, AppError>;

    /// 获取文件元数据
    async fn stat(&self, path: &Path) -> Result<FileMetadata, AppError>;
}

pub mod local;
pub use local::LocalStorage;
