// ── RecommendService (闭环 D) ──
// Phase A: mock-first 推荐
// Phase B: 4 步 JOIN (capabilities + quality_scores + recommendations LIKE + rating DESC)
//
// L9 P0-3 治本 (2026-07-20):
//   - 修复 recommend 端点返回 snake_case RecommendedModel (id/name/model_type/rating/capabilities)
//     与 list/get 行为不一致的问题
//   - 改返 ModelView (camelCase + 黑名单过滤) → 与 GET /api/v1/models/:id 完全一致
//   - SELECT m.* 查询完整 Model 行 (与 list_models 行为一致)
//   - 黑名单字段 (id/file_path/model_type/storage 等) 由 ModelView::from_model 自动过滤
//
// 契约对齐: docs/standards/fullstack4traev8-enhancement/01-dimension-8-uiux-consistency.md §3.3
//           docs/specs/changes/09-model-management/specs/c5-recommend/api-contract.md §3.1
//           (recommend 端点必须返回 ModelView 数组, 与 list 端点 schema 一致)

use crate::modules::models::domain::enums::VALID_TASK_CAPABILITIES;
use crate::modules::models::domain::model::Model;
use crate::modules::models::domain::model_dto::ModelView;
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecommendRequest {
    pub capabilities: Vec<String>,
    pub min_overall_score: Option<f64>,
    pub limit: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecommendResponse {
    /// L9 P0-3 治本: 改返 ModelView (camelCase + 黑名单过滤)
    /// 与 GET /api/v1/models/:id 返回 schema 完全一致
    pub items: Vec<ModelView>,
    pub cache_hit: bool,
}

pub struct RecommendService<'a> {
    pool: &'a SqlitePool,
}

impl<'a> RecommendService<'a> {
    pub fn new(pool: &'a SqlitePool) -> Self {
        RecommendService { pool }
    }

    /// L9 P0-3 治本: recommend 返回 ModelView (camelCase + 黑名单)
    /// D-Fix 3 治本: 当 capabilities 为空时,返回所有非 soft_deleted 模型(按 rating 降序,NULL 排最后)
    /// 关键: SQLite 不支持 NULLS LAST 语法,需用 ORDER BY (rating IS NULL), rating DESC, id
    pub async fn recommend(
        &self,
        req: RecommendRequest,
    ) -> Result<RecommendResponse, String> {
        // D-F 14 枚举校验
        for cap in &req.capabilities {
            if !VALID_TASK_CAPABILITIES.contains(&cap.as_str()) {
                return Err(format!("invalid capability: '{cap}' (904008)"));
            }
        }

        // 限定 limit ≤ 100
        let limit = req.limit.unwrap_or(10).clamp(1, 100);

        // L9 P0-3 治本: SELECT m.* 查询完整 Model 行 (与 list_models 行为一致)
        // 然后用 ModelView::from_model 转 camelCase DTO + 黑名单过滤
        let models: Vec<Model> = if !req.capabilities.is_empty() {
            // 按 capability 过滤
            let placeholders: Vec<&str> = req.capabilities.iter().map(|_| "?").collect();
            let sql = format!(
                "SELECT DISTINCT m.* FROM models m JOIN capabilities c ON c.model_id = m.id
                 WHERE c.capability IN ({}) AND m.lifecycle_state != 'soft_deleted'
                 ORDER BY (m.rating IS NULL), m.rating DESC, m.id LIMIT ?",
                placeholders.join(",")
            );
            let mut q = sqlx::query_as::<_, Model>(&sql);
            for cap in &req.capabilities {
                q = q.bind(cap);
            }
            q = q.bind(limit);
            q.fetch_all(self.pool).await.map_err(|e| e.to_string())?
        } else {
            // 空 capabilities: 返回所有非 soft_deleted 模型 (D-Fix 3 治本)
            sqlx::query_as(
                "SELECT * FROM models
                 WHERE lifecycle_state != 'soft_deleted'
                 ORDER BY (rating IS NULL), rating DESC, id LIMIT ?",
            )
            .bind(limit)
            .fetch_all(self.pool)
            .await
            .map_err(|e| e.to_string())?
        };

        // L9 P0-3 治本: ModelView::from_model 转 camelCase DTO + 黑名单过滤
        let items: Vec<ModelView> = models.iter().map(ModelView::from_model).collect();

        Ok(RecommendResponse {
            items,
            cache_hit: false,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// L9 P0-3 治本: 用 sqlx::migrate! 跑完整 schema,确保 Model::from_row 能工作
    /// (不再手工建表 — 手工建表缺字段会让 SELECT * → Model 反序列化失败)
    async fn make_pool() -> SqlitePool {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations")
            .run(&pool)
            .await
            .unwrap();
        pool
    }

    /// 注入 N 条 model (满足 Model::from_row 必填字段)
    async fn seed(pool: &SqlitePool, n: i64) {
        for i in 1..=n {
            let rating: Option<f64> = if i % 5 == 0 { None } else { Some(5.0 - (i as f64) * 0.1) };
            sqlx::query(
                "INSERT INTO models (name, file_path, model_type, rating, storage, blake3_hash, hash_algorithm, lifecycle_state)
                 VALUES (?, ?, ?, ?, 'hot', ?, 'blake3', 'scanned')",
            )
            .bind(format!("model_{i}"))
            .bind(format!("/tmp/m_{i}"))
            .bind("lora")
            .bind(rating)
            .bind(format!("{:0>64}", i))
            .execute(pool)
            .await
            .unwrap();
        }
    }

    #[tokio::test]
    async fn recommend_empty_capabilities_returns_all_models() {
        // D-Fix 3 治本: 空 capabilities → 返回所有模型(应返回 26 个)
        let pool = make_pool().await;
        seed(&pool, 26).await;
        let svc = RecommendService::new(&pool);
        let resp = svc
            .recommend(RecommendRequest {
                capabilities: vec![],
                min_overall_score: None,
                limit: Some(100),
            })
            .await
            .unwrap();
        assert_eq!(
            resp.items.len(),
            26,
            "空 capabilities 应返回全部 26 个模型 (D-Fix 3 治本)"
        );
    }

    #[tokio::test]
    async fn recommend_with_capability_filters_correctly() {
        // 非空 capabilities → 仅返回含该能力的模型
        let pool = make_pool().await;
        seed(&pool, 5).await;
        // 给 id=1,3 加 text_to_image 能力
        for id in [1, 3] {
            sqlx::query("INSERT INTO capabilities (model_id, capability) VALUES (?, 'text_to_image')")
                .bind(id)
                .execute(&pool)
                .await
                .unwrap();
        }
        let svc = RecommendService::new(&pool);
        let resp = svc
            .recommend(RecommendRequest {
                capabilities: vec!["text_to_image".to_string()],
                min_overall_score: None,
                limit: Some(10),
            })
            .await
            .unwrap();
        assert_eq!(resp.items.len(), 2, "应只返回 2 个含 text_to_image 的模型");
    }

    #[tokio::test]
    async fn recommend_excludes_soft_deleted() {
        // soft_deleted 模型不应出现在推荐结果中
        let pool = make_pool().await;
        seed(&pool, 3).await;
        sqlx::query("UPDATE models SET lifecycle_state = 'soft_deleted' WHERE id = 1")
            .execute(&pool)
            .await
            .unwrap();
        let svc = RecommendService::new(&pool);
        let resp = svc
            .recommend(RecommendRequest {
                capabilities: vec![],
                min_overall_score: None,
                limit: Some(10),
            })
            .await
            .unwrap();
        assert_eq!(resp.items.len(), 2, "应排除 soft_deleted 模型");
        // L9 P0-3 治本: 现在 items 是 ModelView,无 id 字段 — 改用 displayName 验证
        let names: Vec<&str> = resp.items.iter().map(|m| m.display_name.as_str()).collect();
        assert!(
            !names.contains(&"model_1"),
            "应排除 id=1 (model_1), 实际: {names:?}"
        );
    }

    /// L9 P0-3 治本: recommend.items 是 ModelView (camelCase + 黑名单)
    #[tokio::test]
    async fn recommend_items_are_camelcase_modelview() {
        let pool = make_pool().await;
        seed(&pool, 1).await;
        sqlx::query("INSERT INTO capabilities (model_id, capability) VALUES (1, 'text_to_image')")
            .execute(&pool)
            .await
            .unwrap();
        let svc = RecommendService::new(&pool);
        let resp = svc
            .recommend(RecommendRequest {
                capabilities: vec!["text_to_image".to_string()],
                min_overall_score: None,
                limit: Some(10),
            })
            .await
            .unwrap();
        assert_eq!(resp.items.len(), 1);
        let view = &resp.items[0];
        // 必须有 camelCase 字段
        assert_eq!(view.display_name, "model_1");
        assert_eq!(view.type_label, "LoRA");
        assert_eq!(view.short_id.len(), 8);
        assert_eq!(view.storage_label, "热库");
        assert_eq!(view.lifecycle_label, "已扫描");
    }
}
