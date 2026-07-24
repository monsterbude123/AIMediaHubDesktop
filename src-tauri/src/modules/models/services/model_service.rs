// ── ModelService (mock-first → Phase B 真实查询) ──
// 闭环 B/C/E 共享 service: 列表/详情/标签/归档

use crate::modules::models::domain::Model;
use serde::Serialize;
use sqlx::SqlitePool;
use std::collections::HashSet;

// ── T3 P0: 04-tag-system 兼容启动检查 (D-B skill 兼容) ──
// 错误码常量
const ERR_MISSING_04_TABLES: u32 = 901001;
const ERR_SCHEMA_VERSION_TOO_LOW: u32 = 901002;
/// D-B: 09 模块最低兼容 schema_version（V2 协议）
const MIN_COMPATIBLE_VERSION: i64 = 2;
/// 04 共享边界：必须存在的 3 张表
const REQUIRED_04_TABLES: &[&str] = &["tags", "tag_categories", "asset_tags"];

/// T3 P0: 09 模块启动时检查 04-tag-system 兼容性 + 自身 schema_version。
/// 缺失 04 表 → 901001；schema_version < MIN_COMPATIBLE_VERSION → 901002。
pub async fn ensure_compatibility(pool: &SqlitePool) -> Result<(), String> {
    // 1. D-B: 04 兼容（V1 KEEP）
    let tables: Vec<String> = sqlx::query_scalar(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('tags','tag_categories','asset_tags')"
    )
    .fetch_all(pool)
    .await
    .map_err(|e| format!("[{ERR_MISSING_04_TABLES}] query sqlite_master failed: {e}"))?;

    let found: HashSet<String> = tables.into_iter().collect();
    let required: HashSet<String> = REQUIRED_04_TABLES
        .iter()
        .map(|s| s.to_string())
        .collect();

    if found != required {
        let missing: Vec<&str> = REQUIRED_04_TABLES
            .iter()
            .filter(|t| !found.contains(**t))
            .copied()
            .collect();
        return Err(format!(
            "[{ERR_MISSING_04_TABLES}] 请先升级 04-tag-system 至 v3.0+,缺失表: {}",
            missing.join(", ")
        ));
    }

    // 2. D-B: schema_version 当前版本 >= MIN_COMPATIBLE_VERSION
    let current_version: Option<i64> = sqlx::query_scalar::<_, Option<i64>>(
        "SELECT MAX(version) FROM schema_version",
    )
    .fetch_optional(pool)
    .await
    .map_err(|e| format!("[{ERR_SCHEMA_VERSION_TOO_LOW}] query schema_version failed: {e}"))?
    .flatten();

    match current_version {
        Some(v) if v >= MIN_COMPATIBLE_VERSION => Ok(()),
        Some(v) => Err(format!(
            "[{ERR_SCHEMA_VERSION_TOO_LOW}] schema_version {v} < {MIN_COMPATIBLE_VERSION}, 请运行迁移"
        )),
        None => Err(format!(
            "[{ERR_SCHEMA_VERSION_TOO_LOW}] schema_version 表为空"
        )),
    }
}

/// T3 P0: 幂等注册 model_tag 维度（I3 不变式 — 09 只写 category_key='model_tag'）
pub async fn ensure_model_tag_category(pool: &SqlitePool) -> Result<(), String> {
    sqlx::query(
        "INSERT OR IGNORE INTO tag_categories (key, name, scope, sort_order) \
         VALUES ('model_tag', '模型标签', 'system', 100)",
    )
    .execute(pool)
    .await
    .map_err(|e| format!("ensure_model_tag_category failed: {e}"))?;
    Ok(())
}

pub struct ModelService<'a> {
    pool: &'a SqlitePool,
}

#[derive(Debug, Serialize)]
pub struct ListResult {
    pub items: Vec<Model>,
    pub total: i64,
}

impl<'a> ModelService<'a> {
    pub fn new(pool: &'a SqlitePool) -> Self {
        ModelService { pool }
    }

    /// 兼容旧 mock-first 调用
    pub async fn list(&self) -> Result<Vec<Model>, String> {
        let rows = sqlx::query_as::<_, Model>(
            "SELECT * FROM models ORDER BY created_at DESC LIMIT 10",
        )
        .fetch_all(self.pool)
        .await
        .map_err(|e| e.to_string())?;
        Ok(rows)
    }

    /// L6: 真搜索 (扩展范围: name + model_family + framework + description)
    /// 优先级: type 过滤 > storage 过滤 > keyword 模糊匹配 > 排序 created_at DESC
    /// limit: 1-100 (clamp)
    pub async fn search(
        &self,
        keyword: &str,
        model_type: Option<&str>,
        storage: Option<&str>,
        limit: i64,
    ) -> Result<ListResult, String> {
        let limit = limit.clamp(1, 100);
        let like = format!("%{keyword}%");

        let mut where_clauses: Vec<String> = Vec::new();
        if model_type.is_some() {
            where_clauses.push("model_type = ?".to_string());
        }
        if storage.is_some() {
            where_clauses.push("storage = ?".to_string());
        }
        // L6 — 全文搜索 4 字段
        where_clauses.push(
            "(name LIKE ? OR model_family LIKE ? OR framework LIKE ? OR description LIKE ?)"
                .to_string(),
        );
        // 默认排除已归档
        where_clauses.push(
            "lifecycle_state NOT IN ('archived', 'soft_deleted')".to_string(),
        );

        let where_sql = format!("WHERE {}", where_clauses.join(" AND "));
        let sql = format!(
            "SELECT * FROM models {} ORDER BY created_at DESC LIMIT ?",
            where_sql
        );
        let count_sql = format!("SELECT COUNT(*) FROM models {}", where_sql);

        let mut q = sqlx::query_as::<_, Model>(&sql);
        let mut cq = sqlx::query_scalar::<_, i64>(&count_sql);
        if let Some(mt) = model_type {
            q = q.bind(mt);
            cq = cq.bind(mt);
        }
        if let Some(s) = storage {
            q = q.bind(s);
            cq = cq.bind(s);
        }
        q = q
            .bind(like.clone())
            .bind(like.clone())
            .bind(like.clone())
            .bind(like.clone());
        cq = cq
            .bind(like.clone())
            .bind(like.clone())
            .bind(like.clone())
            .bind(like);
        q = q.bind(limit);

        let items = q.fetch_all(self.pool).await.map_err(|e| e.to_string())?;
        let total: i64 = cq.fetch_one(self.pool).await.map_err(|e| e.to_string())?;

        Ok(ListResult { items, total })
    }

    /// Phase B: 完整分页/排序/过滤/搜索
    /// L6: 加 storage / include_archived / 扩展搜索范围（name + model_family + framework + description）
    #[allow(clippy::too_many_arguments)]
    pub async fn list_paged(
        &self,
        page: i64,
        page_size: i64,
        sort_by: Option<&str>,
        model_type: Option<&str>,
        keyword: Option<&str>,
        storage: Option<&str>,
        include_archived: bool,
    ) -> Result<ListResult, String> {
        // 防御 page_size
        let page_size = page_size.clamp(1, 100);
        let page = page.max(1);
        let offset = (page - 1) * page_size;

        // 排序: 限定白名单 (已在 API 层校验,这里再 defensive 一次)
        let order_by = match sort_by {
            Some("name") => "name",
            Some("rating") => "rating",
            Some("file_size") => "file_size",
            Some("updated_at") => "updated_at",
            _ => "created_at",
        };

        // 动态 WHERE 构造: type / keyword / storage / lifecycle 都是可选
        let mut where_clauses: Vec<String> = Vec::new();
        if model_type.is_some() {
            where_clauses.push("model_type = ?".to_string());
        }
        if storage.is_some() {
            where_clauses.push("storage = ?".to_string());
        }
        if keyword.is_some() {
            // L6: 扩展搜索范围到 name + model_family + framework + description
            where_clauses.push(
                "(name LIKE ? OR model_family LIKE ? OR framework LIKE ? OR description LIKE ?)"
                    .to_string(),
            );
        }
        if !include_archived {
            // 默认隐藏已归档模型（archived + soft_deleted）
            where_clauses.push(
                "lifecycle_state NOT IN ('archived', 'soft_deleted')".to_string(),
            );
        }
        let where_sql = if where_clauses.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", where_clauses.join(" AND "))
        };

        let sql = format!(
            "SELECT * FROM models {} ORDER BY {} DESC LIMIT ? OFFSET ?",
            where_sql, order_by
        );
        let count_sql = format!("SELECT COUNT(*) FROM models {}", where_sql);

        let mut q = sqlx::query_as::<_, Model>(&sql);
        let mut cq = sqlx::query_scalar::<_, i64>(&count_sql);
        if let Some(mt) = model_type {
            q = q.bind(mt);
            cq = cq.bind(mt);
        }
        if let Some(s) = storage {
            q = q.bind(s);
            cq = cq.bind(s);
        }
        if let Some(kw) = keyword {
            let like = format!("%{kw}%");
            q = q.bind(like.clone())
                .bind(like.clone())
                .bind(like.clone())
                .bind(like.clone());
            cq = cq.bind(like.clone())
                .bind(like.clone())
                .bind(like.clone())
                .bind(like);
        }
        q = q.bind(page_size).bind(offset);

        let items = q.fetch_all(self.pool).await.map_err(|e| e.to_string())?;
        let total: i64 = cq.fetch_one(self.pool).await.map_err(|e| e.to_string())?;

        Ok(ListResult { items, total })
    }

    /// mock-first: 详情查询
    pub async fn get(&self, id: i64) -> Result<Model, String> {
        let row = sqlx::query_as::<_, Model>("SELECT * FROM models WHERE id = ?")
            .bind(id)
            .fetch_optional(self.pool)
            .await
            .map_err(|e| e.to_string())?
            .ok_or_else(|| format!("model not found: id={id}"))?;
        Ok(row)
    }

    /// Phase B: 完整详情(含 5 张关联表)
    /// 返回 JSON 对象: name + 5 关联数组
    pub async fn get_detail(&self, id: i64) -> Result<serde_json::Value, String> {
        let model = self.get(id).await?;

        // capabilities
        let capabilities: Vec<(String, f64, String)> = sqlx::query_as(
            "SELECT capability, confidence, source FROM capabilities WHERE model_id = ?",
        )
        .bind(id)
        .fetch_all(self.pool)
        .await
        .map_err(|e| e.to_string())?;

        // quality_scores
        let quality_scores: Vec<(String, f64, String)> = sqlx::query_as(
            "SELECT dimension, score, source FROM quality_scores WHERE model_id = ?",
        )
        .bind(id)
        .fetch_all(self.pool)
        .await
        .map_err(|e| e.to_string())?;

        // recommendations
        let recommendations: Vec<(String, i64)> = sqlx::query_as(
            "SELECT use_case, priority FROM recommendations WHERE model_id = ?",
        )
        .bind(id)
        .fetch_all(self.pool)
        .await
        .map_err(|e| e.to_string())?;

        // dependencies_required
        let dependencies_required: Vec<(i64, String)> = sqlx::query_as(
            "SELECT d.depends_on_id, d.relation_type
             FROM dependencies d WHERE d.model_id = ?",
        )
        .bind(id)
        .fetch_all(self.pool)
        .await
        .map_err(|e| e.to_string())?;

        // tags
        let tags: Vec<(i64, String, String, Option<String>)> = sqlx::query_as(
            "SELECT t.id, t.name, t.scope, t.color
             FROM model_tags mt JOIN tags t ON t.id = mt.tag_id
             WHERE mt.model_id = ?",
        )
        .bind(id)
        .fetch_all(self.pool)
        .await
        .map_err(|e| e.to_string())?;

        // 拼装 JSON
        let mut detail = serde_json::to_value(&model).map_err(|e| e.to_string())?;
        if let Some(obj) = detail.as_object_mut() {
            obj.insert(
                "capabilities".to_string(),
                serde_json::json!(
                    capabilities
                        .into_iter()
                        .map(|(c, conf, s)| serde_json::json!({"capability": c, "confidence": conf, "source": s}))
                        .collect::<Vec<_>>()
                ),
            );
            obj.insert(
                "quality_scores".to_string(),
                serde_json::json!(
                    quality_scores
                        .into_iter()
                        .map(|(d, sc, s)| serde_json::json!({"dimension": d, "score": sc, "source": s}))
                        .collect::<Vec<_>>()
                ),
            );
            obj.insert(
                "recommendations".to_string(),
                serde_json::json!(
                    recommendations
                        .into_iter()
                        .map(|(uc, p)| serde_json::json!({"use_case": uc, "priority": p}))
                        .collect::<Vec<_>>()
                ),
            );
            obj.insert(
                "dependencies_required".to_string(),
                serde_json::json!(
                    dependencies_required
                        .into_iter()
                        .map(|(d, r)| serde_json::json!({"depends_on_id": d, "relation_type": r}))
                        .collect::<Vec<_>>()
                ),
            );
            obj.insert(
                "tags".to_string(),
                serde_json::json!(
                    tags.into_iter()
                        .map(|(tid, n, s, c)| serde_json::json!({"id": tid, "name": n, "scope": s, "color": c}))
                        .collect::<Vec<_>>()
                ),
            );
        }
        Ok(detail)
    }

    /// D-11: 拒绝 model_types 数组 + 单值校验
    pub async fn patch(&self, id: i64, patch: &serde_json::Value) -> Result<(), String> {
        let obj = patch.as_object().ok_or("body must be a JSON object")?;

        if obj.contains_key("model_types") {
            return Err("model_types array not allowed (D-11)".into());
        }

        // 构建动态 UPDATE: 字段白名单 (固定列序 + 简化 bind, 跳过 null)
        let allowed: [(&str, &str); 6] = [
            ("name", "TEXT"),
            ("description", "TEXT"),
            ("model_type", "TEXT"),
            ("model_family", "TEXT"),
            ("rating", "REAL"),
            ("is_favorite", "INT"),
        ];
        let mut set_clauses: Vec<String> = Vec::new();
        for (key, _) in &allowed {
            if let Some(v) = obj.get(*key) {
                if !v.is_null() {
                    set_clauses.push(format!("{key} = ?"));
                }
            }
        }
        // rating 范围校验
        if let Some(r) = obj.get("rating").and_then(|v| v.as_f64()) {
            if !(1.0..=5.0).contains(&r) {
                return Err(format!("rating must be in [1.0, 5.0], got {r}"));
            }
        }
        if set_clauses.is_empty() {
            return Ok(()); // 无字段更新
        }
        set_clauses.push("updated_at = datetime('now')".to_string());
        let sql = format!(
            "UPDATE models SET {} WHERE id = ?",
            set_clauses.join(", ")
        );

        // 按列序 bind
        let mut q = sqlx::query(&sql);
        for (key, _) in &allowed {
            if let Some(v) = obj.get(*key) {
                if v.is_null() {
                    continue;
                }
                if let Some(s) = v.as_str() {
                    q = q.bind(s.to_string());
                } else if let Some(n) = v.as_i64() {
                    q = q.bind(n);
                } else if let Some(b) = v.as_bool() {
                    let i: i64 = if b { 1 } else { 0 };
                    q = q.bind(i);
                } else if let Some(f) = v.as_f64() {
                    q = q.bind(f);
                }
            }
        }
        q = q.bind(id);

        q.execute(self.pool).await.map_err(|e| e.to_string())?;
        Ok(())
    }

    /// D-5: 附属文件 3 字段 PATCH
    pub async fn patch_auxiliary_files(
        &self,
        id: i64,
        cm_info_path: Option<String>,
        preview_image_path: Option<String>,
        yaml_path: Option<String>,
    ) -> Result<Model, String> {
        sqlx::query(
            "UPDATE models SET cm_info_path = ?, preview_image_path = ?, yaml_path = ?, updated_at = datetime('now') WHERE id = ?",
        )
        .bind(&cm_info_path)
        .bind(&preview_image_path)
        .bind(&yaml_path)
        .bind(id)
        .execute(self.pool)
        .await
        .map_err(|e| e.to_string())?;

        self.get(id).await
    }

    /// T17 D-3: 按 hash 分组, 找出 count > 1 的重复组
    /// 返回: DuplicateGroup[]  (仅 count > 1)
    /// SQL 策略: blake3 + sha256 互斥双列 → 各自 GROUP BY → 内存合并去重
    pub async fn list_duplicates(&self) -> Result<Vec<DuplicateGroup>, String> {
        // 1. blake3 重复
        let blake3_rows: Vec<(String, i64, Option<i64>)> = sqlx::query_as(
            "SELECT blake3_hash AS hash, COUNT(*) AS cnt, SUM(file_size) AS total_size
             FROM models
             WHERE blake3_hash IS NOT NULL
             GROUP BY blake3_hash
             HAVING COUNT(*) > 1
             ORDER BY cnt DESC, blake3_hash ASC",
        )
        .fetch_all(self.pool)
        .await
        .map_err(|e| e.to_string())?;

        // 2. sha256 重复
        let sha256_rows: Vec<(String, i64, Option<i64>)> = sqlx::query_as(
            "SELECT sha256_hash AS hash, COUNT(*) AS cnt, SUM(file_size) AS total_size
             FROM models
             WHERE sha256_hash IS NOT NULL
             GROUP BY sha256_hash
             HAVING COUNT(*) > 1
             ORDER BY cnt DESC, sha256_hash ASC",
        )
        .fetch_all(self.pool)
        .await
        .map_err(|e| e.to_string())?;

        let mut groups: Vec<DuplicateGroup> = Vec::new();

        // 处理 blake3 组
        for (hash, count, total_size) in blake3_rows {
            let models = sqlx::query_as::<_, DuplicateModel>(
                "SELECT id, name, file_path, file_size, created_at, rating, is_favorite
                 FROM models WHERE blake3_hash = ? ORDER BY created_at ASC, id ASC",
            )
            .bind(&hash)
            .fetch_all(self.pool)
            .await
            .map_err(|e| e.to_string())?;

            groups.push(DuplicateGroup {
                hash: hash.clone(),
                hash_algo: "blake3".to_string(),
                hash_prefix: hash.chars().take(12).collect(),
                count,
                total_size_bytes: total_size.unwrap_or(0),
                models,
            });
        }

        // 处理 sha256 组
        for (hash, count, total_size) in sha256_rows {
            let models = sqlx::query_as::<_, DuplicateModel>(
                "SELECT id, name, file_path, file_size, created_at, rating, is_favorite
                 FROM models WHERE sha256_hash = ? ORDER BY created_at ASC, id ASC",
            )
            .bind(&hash)
            .fetch_all(self.pool)
            .await
            .map_err(|e| e.to_string())?;

            groups.push(DuplicateGroup {
                hash: hash.clone(),
                hash_algo: "sha256".to_string(),
                hash_prefix: hash.chars().take(12).collect(),
                count,
                total_size_bytes: total_size.unwrap_or(0),
                models,
            });
        }

        Ok(groups)
    }
}

/// T17 D-3: 重复组（按 hash 分组, count > 1）
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct DuplicateGroup {
    pub hash: String,
    pub hash_algo: String,
    pub hash_prefix: String,
    pub count: i64,
    pub total_size_bytes: i64,
    pub models: Vec<DuplicateModel>,
}

/// 重复组内单个模型行（用于去重展示）
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct DuplicateModel {
    pub id: i64,
    pub name: String,
    pub file_path: String,
    pub file_size: Option<i64>,
    pub created_at: String,
    pub rating: Option<f64>,
    pub is_favorite: i64,
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::Row;

    #[tokio::test]
    async fn test_list_paged_empty() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations")
            .run(&pool)
            .await
            .unwrap();
        let svc = ModelService::new(&pool);
        let r = svc.list_paged(1, 10, None, None, None, None, false).await.unwrap();
        assert_eq!(r.total, 0);
        assert!(r.items.is_empty());
    }

    #[tokio::test]
    async fn test_list_paged_with_filter_and_keyword() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations")
            .run(&pool)
            .await
            .unwrap();
        // 注入 3 条数据
        for (i, mt) in ["checkpoint", "lora", "checkpoint"].iter().enumerate() {
            sqlx::query(
                "INSERT INTO models (name, file_path, model_type, storage, blake3_hash, hash_algorithm, lifecycle_state)
                 VALUES (?, ?, ?, 'hot', ?, 'blake3', 'scanned')",
            )
            .bind(format!("model_{i}"))
            .bind(format!("/tmp/m_{i}.safetensors"))
            .bind(*mt)
            .bind(format!("{:0>64}", i))
            .execute(&pool)
            .await
            .unwrap();
        }

        let svc = ModelService::new(&pool);

        // type=checkpoint → 2 条
        let r1 = svc
            .list_paged(1, 10, None, Some("checkpoint"), None, None, false)
            .await
            .unwrap();
        assert_eq!(r1.total, 2);
        assert_eq!(r1.items.len(), 2);

        // type=checkpoint, keyword=model_0 → 1 条
        let r2 = svc
            .list_paged(1, 10, None, Some("checkpoint"), Some("model_0"), None, false)
            .await
            .unwrap();
        assert_eq!(r2.total, 1);
        assert_eq!(r2.items[0].name, "model_0");

        // sort_by=name + 倒序页
        let r3 = svc
            .list_paged(1, 10, Some("name"), None, None, None, false)
            .await
            .unwrap();
        assert_eq!(r3.total, 3);
        assert_eq!(r3.items[0].name, "model_2");
    }

    #[tokio::test]
    async fn test_patch_d11_rejects_model_types_array() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations")
            .run(&pool)
            .await
            .unwrap();
        let id: i64 = sqlx::query(
            "INSERT INTO models (name, file_path, storage, blake3_hash, hash_algorithm, lifecycle_state)
             VALUES ('a', '/tmp/a.safetensors', 'hot', ?, 'blake3', 'scanned') RETURNING id",
        )
        .bind("a".repeat(64))
        .fetch_one(&pool)
        .await
        .unwrap()
        .get(0);

        let svc = ModelService::new(&pool);
        let body = serde_json::json!({"model_types": ["x", "y"]});
        let r = svc.patch(id, &body).await;
        assert!(r.is_err());
    }

    // ═══════════════════════════════════════════════════════════════════
    // T3 P0: ensure_compatibility() + ensure_model_tag_category()
    // 04-tag-system 兼容启动检查 (D-B skill 兼容)
    // ═══════════════════════════════════════════════════════════════════

    /// T3-RED-01: schema_version < 2 → 901002 错误
    #[tokio::test]
    async fn t3_ensure_compatibility_schema_version_too_low_returns_901002() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        // 仅运行 016 之前的 migration（016 引入了 schema_version v2）
        // 这里手动构建最小集：tags/tag_categories/asset_tags + models + schema_version=v1
        sqlx::query(
            "CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT, scope TEXT, category_key TEXT)",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query(
            "CREATE TABLE tag_categories (key TEXT PRIMARY KEY, name TEXT, scope TEXT, sort_order INTEGER)",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query(
            "CREATE TABLE asset_tags (id INTEGER PRIMARY KEY, asset_id INTEGER, tag_id INTEGER)",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query(
            "CREATE TABLE schema_version (version INTEGER PRIMARY KEY, description TEXT, applied_at TEXT)",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query("INSERT INTO schema_version (version, description) VALUES (1, 'v1 old')")
            .execute(&pool)
            .await
            .unwrap();

        let r = ensure_compatibility(&pool).await;
        assert!(r.is_err(), "schema_version=1 should fail");
        let msg = r.unwrap_err();
        assert!(
            msg.contains("[901002]"),
            "expected 901002 in error, got: {msg}"
        );
        assert!(
            msg.contains("schema_version"),
            "error should mention schema_version, got: {msg}"
        );
    }

    /// T3-RED-02: schema_version 表为空 → 901002 错误
    #[tokio::test]
    async fn t3_ensure_compatibility_empty_schema_version_returns_901002() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::query("CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT, scope TEXT, category_key TEXT)")
            .execute(&pool).await.unwrap();
        sqlx::query("CREATE TABLE tag_categories (key TEXT PRIMARY KEY, name TEXT, scope TEXT, sort_order INTEGER)")
            .execute(&pool).await.unwrap();
        sqlx::query("CREATE TABLE asset_tags (id INTEGER PRIMARY KEY, asset_id INTEGER, tag_id INTEGER)")
            .execute(&pool).await.unwrap();
        sqlx::query("CREATE TABLE schema_version (version INTEGER PRIMARY KEY, description TEXT, applied_at TEXT)")
            .execute(&pool).await.unwrap();

        let r = ensure_compatibility(&pool).await;
        assert!(r.is_err(), "empty schema_version should fail");
        let msg = r.unwrap_err();
        assert!(msg.contains("[901002]"), "expected 901002, got: {msg}");
        assert!(msg.contains("空"), "error should mention empty, got: {msg}");
    }

    /// T3-RED-03: 04 缺 1 张表（tags）→ 901001 错误
    #[tokio::test]
    async fn t3_ensure_compatibility_missing_04_tables_returns_901001() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        // 仅建 tag_categories + asset_tags（缺 tags）
        sqlx::query("CREATE TABLE tag_categories (key TEXT PRIMARY KEY, name TEXT, scope TEXT, sort_order INTEGER)")
            .execute(&pool).await.unwrap();
        sqlx::query("CREATE TABLE asset_tags (id INTEGER PRIMARY KEY, asset_id INTEGER, tag_id INTEGER)")
            .execute(&pool).await.unwrap();

        let r = ensure_compatibility(&pool).await;
        assert!(r.is_err(), "missing tags should fail");
        let msg = r.unwrap_err();
        assert!(msg.contains("[901001]"), "expected 901001, got: {msg}");
        assert!(msg.contains("tags"), "error should mention missing table, got: {msg}");
    }

    /// T3-RED-04: 04 缺 2 张表 → 901001 + 列出全部缺失表
    #[tokio::test]
    async fn t3_ensure_compatibility_missing_multiple_04_tables_returns_901001() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        // 仅建 asset_tags（缺 tags + tag_categories）
        sqlx::query("CREATE TABLE asset_tags (id INTEGER PRIMARY KEY, asset_id INTEGER, tag_id INTEGER)")
            .execute(&pool).await.unwrap();

        let r = ensure_compatibility(&pool).await;
        assert!(r.is_err());
        let msg = r.unwrap_err();
        assert!(msg.contains("[901001]"), "expected 901001, got: {msg}");
        assert!(msg.contains("tags"), "should list 'tags', got: {msg}");
        assert!(msg.contains("tag_categories"), "should list 'tag_categories', got: {msg}");
    }

    /// T3-GREEN-01: 04 正常 + schema_version=2 → OK
    #[tokio::test]
    async fn t3_ensure_compatibility_ok_with_full_migration() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        // 跑全量 migration（包含 04 tag 表 + 016 schema_version=2）
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();

        let r = ensure_compatibility(&pool).await;
        assert!(r.is_ok(), "full migration should pass: {r:?}");
    }

    /// T3-GREEN-02: ensure_model_tag_category 幂等 — 多次调用不报错
    #[tokio::test]
    async fn t3_ensure_model_tag_category_idempotent() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();

        // 第一次
        ensure_model_tag_category(&pool).await.unwrap();
        let cnt1: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM tag_categories WHERE key='model_tag'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(cnt1, 1, "first call should insert 1 row");

        // 第二次（幂等）
        ensure_model_tag_category(&pool).await.unwrap();
        let cnt2: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM tag_categories WHERE key='model_tag'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(cnt2, 1, "idempotent: should still be 1 row");
    }

    /// T3-GREEN-03: ensure_model_tag_category 字段正确（name='模型标签', scope='system', sort_order=100）
    #[tokio::test]
    async fn t3_ensure_model_tag_category_field_values() {
        let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
        sqlx::migrate!("src/db/migrations").run(&pool).await.unwrap();

        ensure_model_tag_category(&pool).await.unwrap();

        let row: (String, String, i64) = sqlx::query_as(
            "SELECT name, scope, sort_order FROM tag_categories WHERE key='model_tag'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(row.0, "模型标签", "name should be '模型标签'");
        assert_eq!(row.1, "system", "scope should be 'system'");
        assert_eq!(row.2, 100, "sort_order should be 100");
    }
}
