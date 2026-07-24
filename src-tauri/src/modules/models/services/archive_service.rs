// ── ArchiveService (闭环 E mock-first) ──
// D-D 不写 link.txt / D-E 不创建 Junction
// Phase A: 标记 storage='cold' 模拟归档;Phase B 真实文件移动

use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchiveRequest {
    pub id: i64,
    pub target_storage: String, // "hot" | "cold"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchiveResponse {
    pub id: i64,
    pub storage: String,
    pub operation: String, // "archive" | "restore"
    pub message: String,
}

pub struct ArchiveService<'a> {
    pool: &'a SqlitePool,
}

impl<'a> ArchiveService<'a> {
    pub fn new(pool: &'a SqlitePool) -> Self {
        ArchiveService { pool }
    }

    /// mock-first: 更新 storage 字段 + is_archived 标记
    /// Phase B: 同盘 rename / 跨盘 copy+delete + 失败回滚
    pub async fn archive(&self, req: ArchiveRequest) -> Result<ArchiveResponse, String> {
        if req.target_storage != "cold" {
            return Err("target_storage must be 'cold' for archive (906001)".into());
        }

        sqlx::query("UPDATE models SET storage = 'cold', is_archived = 1, updated_at = datetime('now') WHERE id = ?")
            .bind(req.id)
            .execute(self.pool)
            .await
            .map_err(|e| e.to_string())?;

        Ok(ArchiveResponse {
            id: req.id,
            storage: "cold".to_string(),
            operation: "archive".to_string(),
            message: "model archived (mock)".to_string(),
        })
    }

    /// mock-first: restore
    pub async fn restore(&self, id: i64) -> Result<ArchiveResponse, String> {
        sqlx::query("UPDATE models SET storage = 'hot', is_archived = 0, updated_at = datetime('now') WHERE id = ?")
            .bind(id)
            .execute(self.pool)
            .await
            .map_err(|e| e.to_string())?;

        Ok(ArchiveResponse {
            id,
            storage: "hot".to_string(),
            operation: "restore".to_string(),
            message: "model restored (mock)".to_string(),
        })
    }
}
