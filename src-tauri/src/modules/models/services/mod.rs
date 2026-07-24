// ── 09-model-management Services Root ──
// mock-first 实现: 返回 mock 数据,不调真实外部资源
// ponytail: Phase A mock-first 验证 | 触发条件: Phase B 真实联调时替换 mock
// 添加日期: 2026-07-13

pub mod archive_service;
pub mod download_service;
pub mod hash_service;
pub mod metadata_enrich_service;
pub mod model_service;
pub mod recommend_service;
pub mod scanner_service;
// DRIFT-4 拆分: scanner_service.rs 1011 行 → 4 个职责边界文件
pub mod scanner_db;
pub mod scanner_hash;
pub mod scanner_walk;
