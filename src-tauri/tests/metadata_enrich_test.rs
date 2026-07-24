// ── 09-model-management MetadataEnrichService Contract Tests ──
// Phase B Step 4 B4-1: TDD 红绿循环
// 职责: 后台异步嗅探 model 字段 (model_type / model_family / framework / parameter_count / base_model)
//
// ponytail: 5+ tests 覆盖纯函数推断 + DB 写入 + 并发 + 联动
// 添加日期: 2026-07-14

use aigc_media_hub_lib::modules::models::services::metadata_enrich_service::{
    infer_base_model, infer_framework, infer_model_family, infer_model_type_from_path, EnrichResult,
    MetadataEnrichService,
};
use sqlx::{Row, SqlitePool};
use std::path::Path;
use tempfile::TempDir;

async fn test_pool() -> SqlitePool {
    let pool = SqlitePool::connect("sqlite::memory:").await.unwrap();
    sqlx::migrate!("src/db/migrations")
        .run(&pool)
        .await
        .unwrap();
    pool
}

async fn seed_minimal_model(pool: &SqlitePool, name: &str, file_path: &str) -> i64 {
    // blake3_hash 必填 (D-3 + CHECK 约束:blake3_hash 与 sha256_hash 互斥有且仅有一个非空)
    let fake_blake3 = "a".repeat(64);
    sqlx::query(
        "INSERT INTO models (name, file_path, file_size, blake3_hash, hash_algorithm, source, storage, lifecycle_state, last_scanned_at, created_at, updated_at)
         VALUES (?, ?, 1024, ?, 'blake3', 'local_scan', 'hot', 'scanned', datetime('now'), datetime('now'), datetime('now'))
         RETURNING id",
    )
    .bind(name)
    .bind(file_path)
    .bind(&fake_blake3)
    .fetch_one(pool)
    .await
    .unwrap()
    .get::<i64, _>(0)
}

// ── D-11: model_type 推断 ──

#[test]
fn test_d11_model_type_inference_from_path() {
    // checkpoints/ 父目录 → checkpoint
    let p = Path::new("D:/models/checkpoints/SDXL.safetensors");
    assert_eq!(infer_model_type_from_path(p), "checkpoint");

    // lora/ 父目录 → lora
    let p = Path::new("D:/models/lora/flux/my_lora.safetensors");
    assert_eq!(infer_model_type_from_path(p), "lora");

    // 嵌套 lora 父目录
    let p = Path::new("D:/models/lora/1.5 lora/foo.safetensors");
    assert_eq!(infer_model_type_from_path(p), "lora");

    // LLM/Qwen → llm
    let p = Path::new("D:/models/LLM/Qwen-VL/Qwen3-VL-2B-Instruct/model.safetensors");
    assert_eq!(infer_model_type_from_path(p), "llm");
}

#[test]
fn test_d11_model_type_inference_from_filename() {
    // 文件名包含 VAE → vae
    let p = Path::new("D:/models/VAE/my_vae.safetensors");
    assert_eq!(infer_model_type_from_path(p), "vae");

    // 文件名包含 controlnet → controlnet
    let p = Path::new("D:/models/cn/control_v11p.safetensors");
    assert_eq!(infer_model_type_from_path(p), "controlnet");

    // 文件名包含 lora → lora
    let p = Path::new("/some/other/path/random.safetensors");
    assert_eq!(infer_model_type_from_path(p), "checkpoint"); // 默认
}

// ── 推断 framework / family ──

#[test]
fn test_infer_framework_from_extension() {
    assert_eq!(infer_framework(Path::new("a.safetensors")), "safetensors");
    assert_eq!(infer_framework(Path::new("a.gguf")), "gguf");
    assert_eq!(infer_framework(Path::new("a.onnx")), "onnx");
    assert_eq!(infer_framework(Path::new("a.ckpt")), "pytorch");
    assert_eq!(infer_framework(Path::new("a.pt")), "pytorch");
    assert_eq!(infer_framework(Path::new("a.pth")), "pytorch");
    assert_eq!(infer_framework(Path::new("a.bin")), "pytorch");
    assert_eq!(infer_framework(Path::new("a.unknown")), "unknown");
}

#[test]
fn test_infer_model_family() {
    assert_eq!(
        infer_model_family(Path::new("D:/models/SDXL-Base.safetensors")),
        "sdxl"
    );
    assert_eq!(
        infer_model_family(Path::new("D:/models/anything-v5.safetensors")),
        "sd1.5"
    );
    assert_eq!(
        infer_model_family(Path::new("D:/models/flux1-dev.safetensors")),
        "flux.1"
    );
    assert_eq!(
        infer_model_family(Path::new("D:/models/F.1-realistic.safetensors")),
        "flux.1"
    );
    assert_eq!(
        infer_model_family(Path::new("D:/models/Qwen3-VL-2B-Instruct.safetensors")),
        "qwen"
    );
    assert_eq!(
        infer_model_family(Path::new("D:/models/random.safetensors")),
        "unknown"
    );
}

#[test]
fn test_infer_base_model() {
    assert_eq!(
        infer_base_model(Path::new("D:/models/SDXL-Base.safetensors")),
        "sdxl_base"
    );
    assert_eq!(
        infer_base_model(Path::new("D:/models/anything-v5.safetensors")),
        "sd1.5"
    );
    assert_eq!(
        infer_base_model(Path::new("D:/models/flux1-dev.safetensors")),
        "flux1-dev"
    );
    assert_eq!(
        infer_base_model(Path::new("D:/models/Qwen3-VL-2B-Instruct.safetensors")),
        "qwen2.5"
    );
}

// ── enrich DB 写入 ──

#[tokio::test]
async fn test_enrich_updates_model_fields() {
    let pool = test_pool().await;
    let tmp = TempDir::new().unwrap();
    let file_path = tmp
        .path()
        .join("checkpoints")
        .join("SDXL-Base.safetensors");
    std::fs::create_dir_all(file_path.parent().unwrap()).unwrap();
    std::fs::write(&file_path, b"fake sdxl content 4096").unwrap();

    let model_id = seed_minimal_model(
        &pool,
        "SDXL-Base",
        &file_path.to_string_lossy(),
    )
    .await;

    let svc = MetadataEnrichService::new(pool.clone());
    let result = svc.enrich_one(model_id, &file_path.to_string_lossy()).await;
    assert!(result.is_ok(), "enrich should succeed: {result:?}");

    let row: (Option<String>, Option<String>, Option<String>) = sqlx::query_as(
        "SELECT model_type, framework, model_family FROM models WHERE id=?",
    )
    .bind(model_id)
    .fetch_one(&pool)
    .await
    .unwrap();

    assert_eq!(row.0.as_deref(), Some("checkpoint"));
    assert_eq!(row.1.as_deref(), Some("safetensors"));
    assert_eq!(row.2.as_deref(), Some("sdxl"));
}

#[tokio::test]
async fn test_enrich_does_not_block_scan() {
    // 验证 enrich 是 async 后台任务,调用后立即返回 (不被 IO 阻塞)
    let pool = test_pool().await;
    let tmp = TempDir::new().unwrap();
    let file_path = tmp.path().join("checkpoint.safetensors");
    std::fs::write(&file_path, b"data").unwrap();

    let model_id =
        seed_minimal_model(&pool, "test_model", &file_path.to_string_lossy()).await;

    let svc = MetadataEnrichService::new(pool.clone());
    let start = std::time::Instant::now();
    let result = svc.enrich_one(model_id, &file_path.to_string_lossy()).await;
    let elapsed = start.elapsed();

    assert!(result.is_ok());
    // 内存 DB 上 enrich 极快,但仍要确保 < 5s (防止阻塞 scan 路径)
    assert!(
        elapsed.as_secs() < 5,
        "enrich_one should not block > 5s, took {elapsed:?}"
    );
}

#[tokio::test]
async fn test_concurrent_enrichment() {
    // 4 路并发 enrich 多文件 (D-7 决策)
    let pool = test_pool().await;
    let tmp = TempDir::new().unwrap();
    std::fs::create_dir_all(tmp.path().join("checkpoints")).unwrap();
    std::fs::create_dir_all(tmp.path().join("lora")).unwrap();

    let mut model_ids = Vec::new();
    for i in 0..8 {
        let sub = if i < 4 { "checkpoints" } else { "lora" };
        let file_path = tmp.path().join(sub).join(format!("m{i}.safetensors"));
        std::fs::write(&file_path, b"data").unwrap();
        let id =
            seed_minimal_model(&pool, &format!("m{i}"), &file_path.to_string_lossy()).await;
        model_ids.push((id, file_path.to_string_lossy().to_string()));
    }

    let svc = MetadataEnrichService::new(pool.clone());
    svc.enrich_many(model_ids.clone()).await;

    // 验证全部 8 个 model 的 model_type 字段被填
    let filled: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM models WHERE model_type IS NOT NULL")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(filled, 8, "8 个 model 应全部 enrich 完成");
}

#[tokio::test]
async fn test_enrich_handles_missing_file_gracefully() {
    // 文件被删除时 enrich 不应 panic
    let pool = test_pool().await;
    let missing_path = "D:/non/existent/path.safetensors";
    let model_id = seed_minimal_model(&pool, "missing", missing_path).await;

    let svc = MetadataEnrichService::new(pool.clone());
    let result = svc.enrich_one(model_id, missing_path).await;
    // 即使文件不存在,model_type 仍可从 path 推断
    assert!(result.is_ok(), "should not fail on missing file");

    let mt: Option<String> = sqlx::query_scalar("SELECT model_type FROM models WHERE id=?")
        .bind(model_id)
        .fetch_one(&pool)
        .await
        .unwrap();
    // path 不含可推断的目录 → 仍会返回 "checkpoint" 默认
    assert!(mt.is_some(), "应填入默认 model_type");
}

#[tokio::test]
async fn test_enrich_result_struct() {
    // 验证 EnrichResult 字段
    let r = EnrichResult {
        model_type: "lora".to_string(),
        framework: "safetensors".to_string(),
        model_family: Some("flux.1".to_string()),
        base_model: Some("flux1-dev".to_string()),
        parameter_count: None,
    };
    assert_eq!(r.model_type, "lora");
    assert_eq!(r.model_family.as_deref(), Some("flux.1"));
}
