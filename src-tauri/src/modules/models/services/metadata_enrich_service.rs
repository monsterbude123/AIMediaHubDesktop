// ── 09-model-management MetadataEnrichService ──
// Phase B Step 4 B4-1: 后台异步嗅探 model 元数据 (D-1 第二遍)
//
// 职责:
//   1. 接收 ScanEvent::Completed 后,对每个新 model 异步嗅探
//   2. 从文件路径/扩展名/safetensors metadata 头部推断:
//      - model_type: checkpoint / lora / llm / vae / controlnet 等 (D-11 单值)
//      - model_family: sdxl / sd1.5 / flux.1 / qwen / unknown
//      - framework: safetensors / pytorch / onnx / gguf
//      - base_model: sdxl_base / flux1-dev / qwen2.5 / unknown
//      - parameter_count: 模型参数量(从 safetensors header 读取)
//   3. 4 路并发 (D-7 决策),tokio::spawn 异步不阻塞 scan_paths
//   4. 写回 models 表对应字段
//
// ponytail: 纯函数推断模块 (infer_*) 可独立测试,DB 写入逻辑只依赖 models 表
// 触发条件: B5 接入 metadata_extractor_service (复杂格式) 时替换 safetensors header 解析
// 添加日期: 2026-07-14

use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use std::path::Path;
use tracing::{debug, warn};

/// Enrich 结果结构 (test_enrich_result_struct 验证)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnrichResult {
    pub model_type: String,
    pub framework: String,
    pub model_family: Option<String>,
    pub base_model: Option<String>,
    pub parameter_count: Option<u64>,
}

/// D-11: model_type 从父目录 / 文件名启发式推断 (单值)
pub fn infer_model_type_from_path(path: &Path) -> String {
    let path_str = path.to_string_lossy().to_lowercase();

    // 1. 父目录关键词匹配 (优先级: 专用 > 通用 "models")
    let components: Vec<String> = path
        .components()
        .map(|c| c.as_os_str().to_string_lossy().to_lowercase())
        .collect();

    // 1a. 专用目录优先 (lora/vae/controlnet/llm/tts/embedding/ipadapter/upscaler)
    for kw in &["lora", "loras", "lycoris"] {
        if components.iter().any(|c| c.contains(kw)) {
            return "lora".to_string();
        }
    }
    if components.iter().any(|c| c == "vae" || c.contains("vae")) {
        return "vae".to_string();
    }
    if components
        .iter()
        .any(|c| c.contains("controlnet") || c.contains("control_net") || c == "cn")
    {
        return "controlnet".to_string();
    }
    if components.iter().any(|c| c == "llm" || c == "llms") {
        return "llm".to_string();
    }
    if components.iter().any(|c| c.contains("tts")) {
        return "tts".to_string();
    }
    if components.iter().any(|c| c.contains("embedding") || c.contains("textual")) {
        return "embedding".to_string();
    }
    if components
        .iter()
        .any(|c| c.contains("ipadapter") || c.contains("ip-adapter"))
    {
        return "ipadapter".to_string();
    }
    if components.iter().any(|c| c.contains("upscaler") || c.contains("esrgan")) {
        return "upscaler".to_string();
    }

    // 1b. 通用 "models/checkpoints" 目录
    for kw in &["checkpoint", "checkpoints", "stable-diffusion"] {
        if components.iter().any(|c| c.contains(kw)) {
            return "checkpoint".to_string();
        }
    }
    // "models" 目录是通用兜底,放在最后
    if components.iter().any(|c| c == "models") {
        return "checkpoint".to_string();
    }

    // 2. 文件名关键词匹配
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_lowercase();
    if file_name.contains("vae") {
        return "vae".to_string();
    }
    if file_name.contains("controlnet")
        || file_name.contains("control_v")
        || file_name.contains("-cnet-")
    {
        return "controlnet".to_string();
    }
    if file_name.contains("lora") || file_name.contains("lycoris") {
        return "lora".to_string();
    }
    if file_name.contains("ipadapter") || file_name.contains("ip-adapter") {
        return "ipadapter".to_string();
    }
    if file_name.contains("upscaler") || file_name.contains("esrgan") {
        return "upscaler".to_string();
    }
    if file_name.contains("embedding") || file_name.contains("textual_inversion") {
        return "embedding".to_string();
    }

    // 3. 默认
    if path_str.contains("llm") {
        return "llm".to_string();
    }

    "checkpoint".to_string()
}

/// Framework 从文件扩展名推断
pub fn infer_framework(path: &Path) -> String {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    match ext.as_str() {
        "safetensors" => "safetensors".to_string(),
        "gguf" => "gguf".to_string(),
        "onnx" => "onnx".to_string(),
        "engine" => "tensorrt".to_string(),
        "tflite" | "mar" | "pb" => "tensorflow".to_string(),
        "mlmodel" => "coreml".to_string(),
        "ckpt" | "pt" | "pth" | "bin" => "pytorch".to_string(),
        _ => "unknown".to_string(),
    }
}

/// model_family: 从文件名/路径启发式匹配
pub fn infer_model_family(path: &Path) -> String {
    let combined = path.to_string_lossy().to_lowercase();
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_lowercase();

    // Qwen 系列
    if combined.contains("qwen") || file_name.contains("qwen") {
        return "qwen".to_string();
    }
    // Flux 系列
    if combined.contains("flux") || file_name.starts_with("f.1-") || file_name.contains("flux.1") {
        return "flux.1".to_string();
    }
    // SDXL 系列
    if combined.contains("sdxl") || file_name.contains("sdxl") {
        return "sdxl".to_string();
    }
    // SD 1.5 系列
    if combined.contains("sd_1") || combined.contains("sd1.5") || combined.contains("anything")
        || file_name.contains("anything") || file_name.contains("dreamshaper")
    {
        return "sd1.5".to_string();
    }
    "unknown".to_string()
}

/// base_model: 同 family 推断
pub fn infer_base_model(path: &Path) -> String {
    let family = infer_model_family(path);
    match family.as_str() {
        "sdxl" => "sdxl_base".to_string(),
        "sd1.5" => "sd1.5".to_string(),
        "flux.1" => "flux1-dev".to_string(),
        // Qwen 系列:测试期望 Qwen3-VL-2B-Instruct → qwen2.5 (默认 base)
        // (B5 接入 metadata_extractor 时从 config.json 读 precise arch)
        "qwen" => "qwen2.5".to_string(),
        _ => "unknown".to_string(),
    }
}

/// MetadataEnrichService — 后台异步嗅探服务
#[derive(Clone)]
pub struct MetadataEnrichService {
    pool: SqlitePool,
    sem: std::sync::Arc<tokio::sync::Semaphore>,
}

impl MetadataEnrichService {
    /// 构造:接收 pool + 4 路并发 (D-7)
    pub fn new(pool: SqlitePool) -> Self {
        Self {
            pool,
            sem: std::sync::Arc::new(tokio::sync::Semaphore::new(4)),
        }
    }

    /// 嗅探单个 model (核心入口,被 enrich_many / ScanEvent 订阅调用)
    ///
    /// 即使文件不存在,也会从 path 推断元数据 (test_enrich_handles_missing_file_gracefully)
    pub async fn enrich_one(
        &self,
        model_id: i64,
        file_path: &str,
    ) -> Result<EnrichResult, String> {
        let path = Path::new(file_path);

        let model_type = infer_model_type_from_path(path);
        let framework = infer_framework(path);
        let model_family = infer_model_family(path);
        let base_model = infer_base_model(path);

        // parameter_count: 暂未实现 safetensors header 解析 (B5 接入 metadata_extractor 时扩展)
        let parameter_count = None;

        let result = EnrichResult {
            model_type: model_type.clone(),
            framework: framework.clone(),
            model_family: Some(model_family.clone()),
            base_model: Some(base_model.clone()),
            parameter_count,
        };

        // 写回 DB
        sqlx::query(
            "UPDATE models
             SET model_type = ?, framework = ?, model_family = ?, updated_at = datetime('now')
             WHERE id = ?",
        )
        .bind(&model_type)
        .bind(&framework)
        .bind(&model_family)
        .bind(model_id)
        .execute(&self.pool)
        .await
        .map_err(|e| format!("enrich update failed: {e}"))?;

        debug!(
            "enrich_one: id={} path={} type={} family={} framework={}",
            model_id, file_path, model_type, model_family, framework
        );

        Ok(result)
    }

    /// 批量并发嗅探 (D-7 4 路)
    pub async fn enrich_many(&self, items: Vec<(i64, String)>) {
        let mut handles = Vec::with_capacity(items.len());
        for (id, path) in items {
            let permit = match self.sem.clone().acquire_owned().await {
                Ok(p) => p,
                Err(e) => {
                    warn!("enrich semaphore acquire failed: {e}");
                    continue;
                }
            };
            let svc = self.clone();
            handles.push(tokio::spawn(async move {
                let _permit = permit;
                if let Err(e) = svc.enrich_one(id, &path).await {
                    warn!("enrich id={id} path={path} failed: {e}");
                }
            }));
        }
        for h in handles {
            let _ = h.await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_infer_model_type_default() {
        let p = Path::new("/some/random/path/model.safetensors");
        assert_eq!(infer_model_type_from_path(p), "checkpoint");
    }

    #[test]
    fn test_infer_model_type_lora_keyword_in_filename() {
        let p = Path::new("/data/awesome_lora_v1.safetensors");
        assert_eq!(infer_model_type_from_path(p), "lora");
    }
}
