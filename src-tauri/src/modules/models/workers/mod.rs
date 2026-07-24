// ── 09-model-management Workers ──
//
// T22-C: ModelDownloadHandler 实际下载 worker
//   - model_download_handler: CapabilityHandler 实现,URL / Hash 双模式
//   - path: 路径生成 + sanitize
//
// ponytail: 路径生成 + sanitize 与下载解耦,便于独立单测 | 触发条件: 多 base_model 规则需扩展时
// 添加日期: 2026-07-19

pub mod model_download_handler;
pub mod path;
