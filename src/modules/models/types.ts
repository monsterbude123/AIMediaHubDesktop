// ── 09-model-management TypeScript Types ──
// 对齐 contracts/domain-models.md V2 + 21 接入

export type ModelType =
  | 'checkpoint'
  | 'lora'
  | 'vae'
  | 'tts'
  | 'llm'
  | 'embedding'
  | 'upscaler'
  | 'controlnet'
  | 'ipadapter';

export type Storage = 'hot' | 'cold' | 'external';

export type LifecycleState =
  | 'discovered'
  | 'scanned'
  | 'identified'
  | 'favorited'
  | 'archived'
  | 'soft_deleted';

// D-F: 14 capability 枚举
export type Capability =
  | 'text_to_image'
  | 'image_to_image'
  | 'inpainting'
  | 'outpainting'
  | 'text_to_video'
  | 'image_to_video'
  | 'video_to_video'
  | 'text_to_audio'
  | 'text_to_speech'
  | 'voice_conversion'
  | 'text_to_3d'
  | 'image_to_3d'
  | 'upscaling'
  | 'controlnet';

// D-G: 3 relation 枚举
export type RelationType = 'requires' | 'compatible_with' | 'variant_of';

// ── Dependency Types (D-G) ──

/** 前端 UI 使用的已解析依赖 (含目标模型信息) */
export interface ResolvedDependency {
  /** dependencies 表 id */
  dep_id: number;
  depends_on_id: number;
  relation_type: RelationType;
  is_required: boolean;
  /** 目标模型 name (已解析) */
  target_name: string | null;
  /** 目标模型 model_type (已解析) */
  target_model_type: ModelType | null;
  /** 目标模型 storage (已解析) */
  target_storage: Storage | null;
  /** 目标模型 file_size (已解析) */
  target_file_size: number | null;
}

/** 反向依赖 (被哪些模型依赖) */
export interface ReverseDependency {
  id: number;
  model_id: number;
  depends_on_id: number;
  relation_type: RelationType;
  model_name?: string | null;
  model_type?: ModelType | null;
}

/** 添加依赖请求体 */
export interface AddDependencyRequest {
  depends_on_id: number;
  relation_type: RelationType;
  is_required?: boolean;
  version_spec?: string | null;
  notes?: string | null;
}

/** 添加依赖响应 */
export interface AddDependencyResponse {
  model_id: number;
  depends_on_id: number;
  relation_type: string;
  is_required: boolean;
  status: string;
}

// D-H: 7 quality dimension 枚举
export type QualityDimension =
  | 'realism'
  | 'aesthetic'
  | 'detail'
  | 'coherence'
  | 'creativity'
  | 'usefulness'
  | 'overall';

// ============================================================================
// D21 治本核心 — ModelView 接口 (camelCase, 完全匹配后端 ModelView DTO)
// ============================================================================
//
// 后端 ModelView (src-tauri/src/modules/models/domain/model_dto.rs) 已加
// #[serde(rename_all = "camelCase")],序列化为 camelCase JSON。
// 前端必须用此接口消费,严禁用旧 snake_case Model 字段。
//
// 字段映射表（治本依据）:
//   display_name      → displayName
//   model_family      → modelFamily
//   size_display      → sizeDisplay
//   storage_label     → storageLabel
//   type_label        → typeLabel
//   rating_display    → ratingDisplay
//   preview_available → previewAvailable
//   preview_url       → previewUrl
//   quality_scores    → qualityScores
//   lifecycle_label   → lifecycleLabel
//   is_favorite       → isFavorite
//   is_archived       → isArchived
//   hash_prefix       → hashPrefix
//
// 必不含黑名单 (D21):
//   file_path / cm_info_path / preview_image_path / yaml_path / aigc_meta
//   raw_json / stack_trace / _internal_* / log_* / _debug / api_key raw

/** D21 治本 — 标签视图 (后端 TagView camelCase) */
export interface TagView {
  id: number;
  name: string;
  color: string | null;
}

/** D21 治本 — 能力视图 (后端 CapabilityView camelCase) */
export interface CapabilityView {
  capability: string;
  label: string;
  confidence: number;
}

/** D21 治本 — 质量评分视图 (后端 QualityScoreView camelCase) */
export interface QualityScoreView {
  dimension: string;
  label: string;
  score: number;
}

/** D21 治本 — ModelView (后端 ModelView DTO, camelCase)
 *  必含字段 (匹配 task-plan.md §4 DTO 表):
 *    shortId / displayName / typeLabel / storageLabel / sizeDisplay
 *    ratingDisplay / rating / previewUrl / previewAvailable
 *    tags / capabilities / qualityScores / lifecycleLabel
 *    isFavorite / isArchived / modelFamily / framework
 *    source / hashPrefix / createdAt / updatedAt
 */
export interface ModelView {
  shortId: string;
  displayName: string;
  typeLabel: string;
  storageLabel: string;
  sizeDisplay: string;
  ratingDisplay: number;
  rating: number | null;
  previewAvailable: boolean;
  previewUrl: string | null;
  tags: TagView[];
  capabilities: CapabilityView[];
  qualityScores: QualityScoreView[];
  lifecycleLabel: string;
  isFavorite: boolean;
  isArchived: boolean;
  modelFamily: string | null;
  framework: string | null;
  source: string | null;
  hashPrefix: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * @deprecated 旧 snake_case Model — L7 治本后已被 ModelView (camelCase) 取代
 *
 * **保留原因 (L8 决策)**:
 *   - ModelDetailPanel.tsx (pre-L7 旧组件) + DependencyGraph.tsx 大面积使用 snake_case 字段
 *   - 完全删除会引入 30+ 额外 tsc 错误,超出 L8 返工范围
 *   - 后端 09-model-management 端点 (L7+) 已统一返回 ModelView (DTO)
 *   - L9+ 计划: 重构 ModelDetailPanel/DependencyGraph 改用 ModelView 后删除此接口
 *
 * **新代码 (L7+) 必须使用 ModelView**:
 *   - 所有 L7+ 组件 (ModelCard/ModelList/ModelDetail) 用 ModelView
 *   - 所有 L7+ API 调用 (api-client) 返回 ModelView
 *   - 所有 L7+ state (ModelsPage) 用 ModelView
 *
 * ponytail: 不主动扩展字段 | 触发条件: 配合 ModelView 迁移时整文件重写
 * 添加日期: 2026-07-17 (L8 治本 — 加 @deprecated 标记)
 */
export interface Model {
  id: number;
  name: string;
  file_path: string;
  file_size: number | null;
  model_type: ModelType | null;
  model_family: string | null;
  framework: string | null;
  blake3_hash: string | null;
  sha256_hash: string | null;
  hash_algorithm: 'blake3' | 'sha256' | null;
  hash_computed_at: string | null;
  // D-5 附属文件 3 字段
  cm_info_path: string | null;
  preview_image_path: string | null;
  yaml_path: string | null;
  source: string | null;
  storage: Storage;
  is_archived: boolean;
  is_favorite: boolean;
  rating: number | null;
  description: string | null;
  lifecycle_state: LifecycleState;
  created_at: string;
  updated_at: string;
}

// ── L9 P0-3 治本 (2026-07-20) ──
//   - 移除旧的 snake_case RecommendedModel (id/name/model_type/rating/capabilities)
//   - 改用 ModelView (camelCase + 黑名单过滤) — 与 list/get 端点一致
//   - 前端 getRecommend / RecommendPanel / getRecommend.contract-drift.test 同步更新
// ponytail: 别名 = 同一类型,不引入新类型 | 触发条件: 后端 09 返回 schema 变更
export type RecommendedModel = ModelView;

export interface ScanResponse {
  scan_id: string;
  status: string;
  message: string;
}

export interface DownloadResponse {
  task_id: string;
  module_kind: 'model';
  status: string;
  message: string;
}

export interface ArchiveResponse {
  id: number;
  storage: Storage;
  operation: 'archive' | 'restore';
  message: string;
}

// ============================================================================
// Phase B Step 5: Scanner 7 状态机 + SSE 事件 payload
// ============================================================================

/** 7 状态机 (复用 21 接入标准 queue-integration §3) */
export type ScannerState =
  | 'idle'
  | 'scanning'
  | 'enriching'
  | 'completed'
  | 'error'
  | 'cancelled'
  | 'paused';

/** ScanProgress — 当前扫描进度
 *  对齐后端 ScannerProgress (scanner.rs)
 */
export interface ScanProgress {
  scan_id: string;
  current_file?: string;
  scanned: number;
  total: number;
  /** 估算 BLAKE3 计算速度 (files/sec) */
  speed?: number;
}

/** ScanSummary — 扫描完成汇总 (D-6: 4 计数 + duration)
 *  V3-B 改进 (2026-07-14): 新增 scanned/skipped/errors 3 字段,允许 completed 视图渲染 3 统计卡片
 *  - scanned: 本次扫描处理的文件总数
 *  - skipped: 跳过(已存在/无变化)的文件数
 *  - errors: 扫描过程中出错的文件数
 *  注意: 后端 ModelCompletedPayload 当前未发这 3 字段,前端 ?? 0 兜底;后端补齐后自动展示真实数据
 */
export interface ScanSummary {
  scan_id: string;
  duration_sec: number;
  models_found: number;
  models_added: number;
  models_updated: number;
  models_removed: number;
  blake3_avg_speed: number;
  /** V3-B: 扫描文件总数 */
  scanned?: number;
  /** V3-B: 跳过的文件数 */
  skipped?: number;
  /** V3-B: 错误文件数 */
  errors?: number;
}

/** ScanHistoryEntry — scan_history 表记录 (I4: 1 次扫描 1 条) */
export interface ScanHistoryEntry {
  scan_id: string;
  started_at?: string;
  completed_at?: string;
  status?: string;
  models_found?: number;
  models_added?: number;
  models_updated?: number;
  models_removed?: number;
  duration_sec?: number;
  root_path?: string;
}

/** ScanOrphan — 孤儿文件 (DB 无对应记录) */
export interface ScanOrphan {
  file_path: string;
  file_size?: number;
  detected_at: string;
}

/** model.* SSE 事件 payload (对齐 contracts/event-contracts.md) */
export type ModelSseEventName =
  | 'model.created'
  | 'model.progress'
  | 'model.status'
  | 'model.completed'
  | 'model.failed'
  | 'model.cancelled'
  | 'model.paused'
  | 'model.batch-update'
  | 'model.enriched';

export interface ModelSseEnvelope<T = unknown> {
  event: ModelSseEventName;
  data: T;
}

/** model.progress payload (21 §3.2)
 *  V4-A 修复 (2026-07-15): 字段对齐后端 ScannerProgress (scanner.rs:9-16):
 *    - 旧 21 接入: payload 嵌套 { size, downloaded, speed, eta } (抽象任务进度)
 *    - 新 V4-A:   顶层 { scanned, total, current_file, status } (真实扫描进度)
 *  events_sse.rs 翻译 ScanEvent::Progress(ScannerProgress) → model.progress SSE 事件
 *  UI 渲染: scanned/total → "5/10", pct = round(scanned/total*100), current_file → 文件名
 */
export interface ModelProgressPayload {
  taskId: string;
  /** V4-A: 已扫描文件数 (对齐后端 ScannerProgress.scanned) */
  scanned: number;
  /** V4-A: 总文件数 (对齐后端 ScannerProgress.total) */
  total: number;
  /** V4-A: 当前正在处理的文件路径 (对齐后端 ScannerProgress.current_file) */
  current_file?: string;
  /** V4-A: 扫描状态 */
  status?: 'scanning' | 'completed' | 'failed' | 'cancelled';
}

/** model.completed payload (21 §3.4)
 *  V3-B 改进 (2026-07-14): payload 扩展 scanned/skipped/errors 可选字段
 *  允许 ScannerDialog completed 视图渲染 3 统计卡片
 */
export interface ModelCompletedPayload {
  taskId: string;
  status: 'completed';
  payload?: {
    modelId?: number;
    /** V3-B: 扫描处理的文件总数 */
    scanned?: number;
    /** V3-B: 跳过的文件数 */
    skipped?: number;
    /** V3-B: 错误文件数 */
    errors?: number;
  };
  completedAt?: string;
}

/** model.failed payload (21 §3.5) */
export interface ModelFailedPayload {
  taskId: string;
  status: 'failed';
  errorMessage: string;
  errorCode: number;
  completedAt?: string;
}

/** model.enriched payload (B4-2: scan 完成后的 enrich 事件) */
export interface ModelEnrichedPayload {
  scan_id: string;
  model_id: number;
  file_path: string;
  model_type: string;
  framework: string;
  model_family: string | null;
  base_model: string | null;
  timestamp: string;
}

// ============================================================================
// T17 D-3: 重复检测类型 (对齐后端 DuplicateGroup / DuplicateModel)
// ============================================================================

/** 重复组内单个模型行（用于去重展示） */
export interface DuplicateModel {
  id: number;
  name: string;
  file_path: string;
  file_size: number | null;
  created_at: string;
  rating: number | null;
  is_favorite: boolean;
}

/** 重复组（按 hash 分组, count > 1） */
export interface DuplicateGroup {
  hash: string;
  hash_algo: 'blake3' | 'sha256';
  hash_prefix: string;
  count: number;
  total_size_bytes: number;
  models: DuplicateModel[];
}

/** GET /api/v1/models/duplicates 响应 */
export interface ListDuplicatesResult {
  groups: DuplicateGroup[];
}
