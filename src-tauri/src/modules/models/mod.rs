// ── 09-model-management Module Root ──
// ponytail: 新模块独立命名空间 src-tauri/src/modules/models | 触发条件: 09 整体迁移
// 添加日期: 2026-07-13
//
// 范围: Phase A mock-first 验证（6 闭环最小可演示）
// 决策: D-A DB 路径 / D-B skill 兼容 / D-3 强制 BLAKE3 / D-5 3 字段 / D-11 model_type 单值

pub mod api;
pub mod domain;
pub mod events;
pub mod services;
pub mod workers; // T22-C: ModelDownloadHandler + path
