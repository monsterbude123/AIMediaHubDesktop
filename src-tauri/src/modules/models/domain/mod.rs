// ── 09-model-management Domain Models ──
// 来源: docs/specs/changes/09-model-management/contracts/domain-models.md V2
// 8 struct + enums + can_transition() 守卫
// 范围: Phase A mock-first 验证

pub mod enums;
pub mod model;
pub mod model_dto;  // L6 治本 — DTO 分离
pub mod capability;
pub mod quality_score;
pub mod recommendation;
pub mod dependency;
pub mod model_tag;
pub mod scan_history;
pub mod schema_version;

pub use enums::*;
pub use model::Model;
pub use model_dto::{
    filter_blacklisted_fields, short_id_from_i64, CapabilityView, ModelView, QualityScoreView,
    TagView,
};
