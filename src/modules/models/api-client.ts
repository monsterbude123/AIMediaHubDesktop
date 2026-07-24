// ── 09-model-management API Client (Phase B Step 5) ──
// 接通后端真实 API:
//   - GET /api/v1/models 真实数据 (data.items + total + page + page_size)
//   - POST /api/v1/models/scan 真实 scan_id
//   - GET /api/v1/models/scan/history 真实 scan_history
//   - GET /api/v1/models/scan/orphans 真实 orphan 文件列表
//   - 7 状态机: idle / scanning / enriching / completed / error / cancelled / paused
//
// Phase A: 直接 fetch;Phase B: 走项目统一 API client
//
// 复用 21 接入标准 — model.* 命名空间 SSE 订阅 (useModelScanSse)

import type {
  Model,
  ModelView,
  ModelType,
  Storage,
  LifecycleState,
  RecommendedModel,
  ScanResponse,
  DownloadResponse,
  ArchiveResponse,
  Capability,
  ScannerState,
  ScanProgress,
  ScanSummary,
  ScanHistoryEntry,
  ScanOrphan,
  ResolvedDependency,
  ReverseDependency,
  AddDependencyRequest,
  AddDependencyResponse,
  RelationType,
  ListDuplicatesResult,
} from './types';

const BASE_URL = '/api/v1';

async function readJson<T>(resp: Response, ctx: string): Promise<T> {
  if (!resp.ok) {
    let message = `${ctx} failed: HTTP ${resp.status}`;
    try {
      const body = (await resp.json()) as { error?: { message?: string }; message?: string };
      message = body.error?.message ?? body.message ?? message;
    } catch {
      // 忽略 parse 错误,保留默认 message
    }
    throw new Error(message);
  }
  return (await resp.json()) as T;
}

// ============================================================================
// L8 桥接: ModelView (camelCase, L7+ 治本) → Model (snake_case, @deprecated)
// 用途: 兼容 ModelDetailPanel / DependencyGraph (pre-L7 旧组件, L9 重构)
// 警告: 黑名单字段 (cm_info_path / preview_image_path / yaml_path / file_path /
//       blake3_hash 等) 在 ModelView 中不存在,转换后为 null — UI 可能显示空
// ponytail: L9 重构 ModelDetailPanel/DependencyGraph 改用 ModelView 后删除本函数
// 添加日期: 2026-07-17
// ============================================================================

const VALID_MODEL_TYPES: ReadonlyArray<ModelType> = [
  'checkpoint', 'lora', 'vae', 'tts', 'llm',
  'embedding', 'upscaler', 'controlnet', 'ipadapter',
];

const VALID_STORAGES: ReadonlyArray<Storage> = ['hot', 'cold', 'external'];

const VALID_LIFECYCLE: ReadonlyArray<LifecycleState> = [
  'discovered', 'scanned', 'identified', 'favorited', 'archived', 'soft_deleted',
];

function asModelType(label: string | undefined | null): ModelType | null {
  if (!label) return null;
  return VALID_MODEL_TYPES.includes(label as ModelType) ? (label as ModelType) : null;
}

function asStorage(label: string | undefined | null): Storage {
  if (label && VALID_STORAGES.includes(label as Storage)) {
    return label as Storage;
  }
  return 'hot';
}

function asLifecycleState(label: string | undefined | null): LifecycleState {
  if (label && VALID_LIFECYCLE.includes(label as LifecycleState)) {
    return label as LifecycleState;
  }
  return 'scanned';
}

function parseShortId(shortId: string): number {
  const n = Number.parseInt(shortId, 10);
  return Number.isFinite(n) ? n : 0;
}

function parseSizeBytes(sizeDisplay: string): number | null {
  // sizeDisplay 形如 "584.3 MB" / "5.0 GB" / "1024 B" — L9 应改用 file_size 直接
  if (!sizeDisplay) return null;
  const m = sizeDisplay.match(/^([\d.]+)\s*(B|KB|MB|GB|TB)?$/i);
  if (!m) return null;
  const value = Number.parseFloat(m[1]);
  if (!Number.isFinite(value)) return null;
  const unit = (m[2] || 'B').toUpperCase();
  const mult: Record<string, number> = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 };
  return Math.round(value * (mult[unit] ?? 1));
}

/** ModelView (camelCase) → Model (snake_case, @deprecated) 桥接
 *  用于: DependencyGraph / ModelsPage / ModelDetailPanel 旧 state 类型
 *  注意: 黑名单字段 (file_path / cm_info_path / preview_image_path / yaml_path
 *        / blake3_hash / sha256_hash / description) 永远为 null — UI 应隐藏
 */
export function viewToModel(view: ModelView): Model {
  return {
    id: parseShortId(view.shortId),
    name: view.displayName,
    file_path: '', // 黑名单 — L9 改用专门端点
    file_size: parseSizeBytes(view.sizeDisplay),
    model_type: asModelType(view.typeLabel),
    model_family: view.modelFamily,
    framework: view.framework,
    blake3_hash: view.hashPrefix ? `${view.hashPrefix}...` : null, // 仅前缀
    sha256_hash: null,
    hash_algorithm: view.hashPrefix ? 'blake3' : null,
    hash_computed_at: null,
    cm_info_path: null,        // 黑名单
    preview_image_path: null,  // 黑名单
    yaml_path: null,           // 黑名单
    source: view.source,
    storage: asStorage(view.storageLabel),
    is_archived: view.isArchived,
    is_favorite: view.isFavorite,
    rating: view.rating,
    description: null,
    lifecycle_state: asLifecycleState(view.lifecycleLabel),
    created_at: view.createdAt,
    updated_at: view.updatedAt,
  };
}

// ============================================================================
// Models CRUD
// ============================================================================

/** GET /api/v1/models (Phase B 真实接通 — L8 治本: 返回 ModelView DTO, camelCase)
 *  后端返回 { data: { items: ModelView[], total, page, page_size, status } }
 */
export interface ListModelsParams {
  model_type?: string | null;
  lifecycle_state?: string | null;
  page?: number;
  page_size?: number;
  search?: string;
  /** L6: 存储过滤 (hot/cold/external) */
  storage?: string;
}

export interface ListModelsResult {
  items: ModelView[];
  total: number;
  page: number;
  page_size: number;
}

export async function listModels(params: ListModelsParams = {}): Promise<ListModelsResult> {
  const search = new URLSearchParams();
  if (params.model_type) search.set('model_type', params.model_type);
  if (params.lifecycle_state) search.set('lifecycle_state', params.lifecycle_state);
  if (params.page) search.set('page', String(params.page));
  if (params.page_size) search.set('page_size', String(params.page_size));
  if (params.search) search.set('search', params.search);
  if (params.storage) search.set('storage', params.storage);
  const qs = search.toString();
  const url = qs ? `${BASE_URL}/models?${qs}` : `${BASE_URL}/models`;
  const resp = await fetch(url);
  const json = await readJson<{ data: ListModelsResult }>(resp, 'listModels');
  return json.data;
}

/** GET /api/v1/models/:id — L8 治本: 后端 get_model 返回 ModelView DTO */
export async function getModel(id: number): Promise<ModelView> {
  const resp = await fetch(`${BASE_URL}/models/${id}`);
  const json = await readJson<{ data: ModelView }>(resp, `getModel(${id})`);
  return json.data;
}

/** T17 D-3: GET /api/v1/models/duplicates — 按 hash 分组的重复组列表 */
export async function listDuplicates(): Promise<ListDuplicatesResult> {
  const resp = await fetch(`${BASE_URL}/models/duplicates`);
  const json = await readJson<{ data: ListDuplicatesResult }>(resp, 'listDuplicates');
  return json.data;
}

/** PATCH /api/v1/models/:id (D-11 拒数组) — L8 治本: 返回 ModelView DTO */
export async function patchModel(
  id: number,
  patch: Partial<ModelView>
): Promise<ModelView> {
  const resp = await fetch(`${BASE_URL}/models/${id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const json = await readJson<{ data: ModelView }>(resp, 'patchModel');
  return json.data;
}

/** PATCH /api/v1/models/:id/auxiliary-files (D-5) — L8 治本: 返回 ModelView DTO */
export async function patchAuxiliaryFiles(
  id: number,
  files: { cm_info_path?: string; preview_image_path?: string; yaml_path?: string }
): Promise<ModelView> {
  const resp = await fetch(`${BASE_URL}/models/${id}/auxiliary-files`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(files),
  });
  const json = await readJson<{ data: ModelView }>(resp, 'patchAuxiliaryFiles');
  return json.data;
}

// ============================================================================
// Scanner (闭环 A — 真实接通)
// ============================================================================

/** POST /api/v1/models/scan (闭环 A) */
export async function startScan(paths: string[]): Promise<ScanResponse> {
  const resp = await fetch(`${BASE_URL}/models/scan`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ paths }),
  });
  // 202 Accepted / 400 路径为空
  const json = await readJson<{ data: ScanResponse }>(resp, 'startScan');
  return json.data;
}

/** GET /api/v1/models/scan/history (Phase B 真实接通) */
export async function getScanHistory(limit = 20): Promise<ScanHistoryEntry[]> {
  const search = new URLSearchParams();
  search.set('limit', String(limit));
  const resp = await fetch(`${BASE_URL}/models/scan/history?${search}`);
  const json = await readJson<{ data: ScanHistoryEntry[] }>(resp, 'getScanHistory');
  return json.data ?? [];
}

/** GET /api/v1/models/scan/orphans (Phase B 真实接通) */
export async function getScanOrphans(): Promise<ScanOrphan[]> {
  const resp = await fetch(`${BASE_URL}/models/scan/orphans`);
  const json = await readJson<{ data: ScanOrphan[] }>(resp, 'getScanOrphans');
  return json.data ?? [];
}

/** 取消扫描 (Phase B 简易版 — 后端无独立端点时仅前端关闭 dialog)
 *  真实取消通过 model.cancelled 事件广播。
 */
export async function cancelScan(_scanId: string): Promise<{ ok: true }> {
  // 后端当前无单独 cancel endpoint,扫描由 scan_paths 同步控制;
  // 此处保留接口以便后续扩展;前端 UI 调 cancelScan(scanId) → 关闭 SSE 订阅
  return { ok: true };
}

/** GET /api/v1/events/model SSE URL 构造 (复用 useModelScanSse 订阅) */
export function getModelScanSseUrl(): string {
  return `${BASE_URL}/events/model?moduleKind=model`;
}

// ============================================================================
// Tag / Recommend / Archive / Download (闭环 C/D/E/F — 沿用 mock-first)
// ============================================================================

/** POST /api/v1/models/:id/tags (闭环 C) */
export async function addModelTag(
  modelId: number,
  tagId: number
): Promise<{ model_id: number; tag_id: number; status: string }> {
  const resp = await fetch(`${BASE_URL}/models/${modelId}/tags`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tag_id: tagId }),
  });
  const json = await readJson<{ data: { model_id: number; tag_id: number; status: string } }>(
    resp,
    'addModelTag'
  );
  return json.data;
}

/** DELETE /api/v1/models/:id/tags/:tagId (闭环 C) */
export async function removeModelTag(
  modelId: number,
  tagId: number
): Promise<{ model_id: number; tag_id: number; status: string }> {
  const resp = await fetch(`${BASE_URL}/models/${modelId}/tags/${tagId}`, {
    method: 'DELETE',
  });
  const json = await readJson<{ data: { model_id: number; tag_id: number; status: string } }>(
    resp,
    'removeModelTag'
  );
  return json.data;
}

/** GET /api/v1/models/recommend (闭环 D) */
export async function getRecommend(
  capabilities: Capability[],
  minOverallScore?: number,
  limit?: number
): Promise<{ models: RecommendedModel[]; cache_hit: boolean }> {
  const params = new URLSearchParams();
  params.set('capabilities', capabilities.join(','));
  if (minOverallScore !== undefined)
    params.set('min_overall_score', String(minOverallScore));
  if (limit !== undefined) params.set('limit', String(limit));
  const resp = await fetch(`${BASE_URL}/models/recommend?${params}`);
  const json = await readJson<{
    data: { items: RecommendedModel[]; cache_hit: boolean; total: number };
  }>(resp, 'getRecommend');
  return { models: json.data.items, cache_hit: json.data.cache_hit };
}

/** POST /api/v1/models/:id/archive (闭环 E) */
export async function archiveModel(id: number): Promise<ArchiveResponse> {
  const resp = await fetch(`${BASE_URL}/models/${id}/archive`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ target_storage: 'cold' }),
  });
  const json = await readJson<{ data: ArchiveResponse }>(resp, 'archiveModel');
  return json.data;
}

/** POST /api/v1/models/:id/restore (闭环 E) */
export async function restoreModel(id: number): Promise<ArchiveResponse> {
  const resp = await fetch(`${BASE_URL}/models/${id}/restore`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
  });
  const json = await readJson<{ data: ArchiveResponse }>(resp, 'restoreModel');
  return json.data;
}

/** POST /api/v1/models/download (闭环 F mock)
 *  T21 (2026-07-19): 双模式 payload (URL / Hash)
 *  - URL 模式: { mode: 'url', url, target_path? }
 *  - Hash 模式: { mode: 'hash', hash, algorithm: 'sha256'|'blake3', target_path? }
 *  后端错误码: 907004 (invalid url) / 907005 (invalid hash) / 907006 (invalid algorithm)
 *  注意: Hash 模式为 mock-first,不调真实 Civitai API,仅记录 hash+algorithm
 */
export type DownloadPayload =
  | { mode: 'url'; url: string; targetPath?: string }
  | { mode: 'hash'; hash: string; algorithm: 'sha256' | 'blake3'; targetPath?: string };

export async function submitDownload(payload: DownloadPayload): Promise<DownloadResponse> {
  // snake_case 化: targetPath → target_path (后端约定)
  const targetPath = payload.targetPath;
  let body: Record<string, unknown>;
  if (payload.mode === 'url') {
    body = { mode: 'url', url: payload.url };
  } else {
    body = { mode: 'hash', hash: payload.hash, algorithm: payload.algorithm };
  }
  if (targetPath !== undefined) {
    body.target_path = targetPath;
  }

  const resp = await fetch(`${BASE_URL}/models/download`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await readJson<{ data: DownloadResponse }>(resp, 'submitDownload');
  return json.data;
}

// ============================================================================
// 7 状态机辅助函数 (Phase B 复用 21 接入标准)
// ============================================================================

/** ScannerState 转换 (7 状态机) */
export const ScannerStateTransitions: Record<ScannerState, ScannerState[]> = {
  idle: ['scanning'],
  scanning: ['enriching', 'completed', 'error', 'cancelled'],
  enriching: ['completed', 'error', 'cancelled'],
  completed: ['idle'],
  error: ['idle', 'scanning'],
  cancelled: ['idle'],
  paused: ['scanning', 'cancelled'],
};

/** ScanProgress 估算 (用于 UI 渲染) */
export function calcScanPct(progress: ScanProgress | null): number {
  if (!progress || progress.total <= 0) return 0;
  return Math.min(100, Math.round((progress.scanned / progress.total) * 100));
}

/** ScanSummary 构造 (D-6: added/updated/skipped/failed 字段) */
export function buildScanSummary(
  history: ScanHistoryEntry[]
): ScanSummary | null {
  if (history.length === 0) return null;
  const last = history[0];
  return {
    scan_id: last.scan_id,
    duration_sec: last.duration_sec ?? 0,
    models_found: last.models_found ?? 0,
    models_added: last.models_added ?? 0,
    models_updated: last.models_updated ?? 0,
    models_removed: last.models_removed ?? 0,
    blake3_avg_speed: 0, // 由后端扩展提供
  };
}

// ============================================================================
// Dependencies (D-G)
// ============================================================================

/** 获取模型的依赖列表（已解析目标模型名称/类型等） — L8 治本: ModelView (camelCase)
 *  注意: ModelView 不含 dependencies_required 原始数组;此函数仍尝试通过 cast 读取
 *  (向后兼容). 后续应改用专门的 dependencies API 端点.
 */
export async function listResolvedDependencies(
  modelId: number
): Promise<ResolvedDependency[]> {
  // 1. 获取模型详情（含 dependencies_required 数组 — 通过 cast 访问）
  const model = await getModel(modelId);
  const raw = (model as unknown as Record<string, unknown>).dependencies_required as
    | Array<{ depends_on_id: number; relation_type: string }>
    | undefined;
  if (!raw || raw.length === 0) return [];

  // 2. 逐个解析目标模型信息 (ModelView camelCase 字段)
  const resolved: ResolvedDependency[] = [];
  for (const d of raw) {
    try {
      const target = await getModel(d.depends_on_id);
      resolved.push({
        dep_id: d.depends_on_id, // 以 depends_on_id 作为 UI 标识
        depends_on_id: d.depends_on_id,
        relation_type: d.relation_type as RelationType,
        is_required: d.relation_type === 'requires',
        target_name: target.displayName,
        target_model_type: target.typeLabel as ResolvedDependency['target_model_type'],
        target_storage: target.storageLabel as ResolvedDependency['target_storage'],
        target_file_size: null, // ModelView 不暴露 file_size (黑名单),改由 sizeDisplay 派生
      });
    } catch {
      // 目标模型可能已被删除，仍展示但标记为缺失
      resolved.push({
        dep_id: d.depends_on_id,
        depends_on_id: d.depends_on_id,
        relation_type: d.relation_type as RelationType,
        is_required: d.relation_type === 'requires',
        target_name: null,
        target_model_type: null,
        target_storage: null,
        target_file_size: null,
      });
    }
  }
  return resolved;
}

/** POST /api/v1/models/:id/dependencies — 添加依赖 (D-G 3 枚举 + 自循环保护) */
export async function addModelDependency(
  modelId: number,
  params: AddDependencyRequest
): Promise<AddDependencyResponse> {
  const resp = await fetch(`${BASE_URL}/models/${modelId}/dependencies`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
  });
  const json = await readJson<{ data: AddDependencyResponse }>(
    resp,
    'addModelDependency'
  );
  return json.data;
}

/** DELETE /api/v1/models/:id/dependencies/:depId — 删除依赖
 *  注意: 后端当前未实现 DELETE 端点;此函数预留接口 (返回 mock 200) */
export async function removeModelDependency(
  modelId: number,
  dependsOnId: number
): Promise<{ status: string }> {
  const resp = await fetch(
    `${BASE_URL}/models/${modelId}/dependencies/${dependsOnId}`,
    { method: 'DELETE' }
  );
  const json = await readJson<{ data: { status: string }; status: string }>(
    resp,
    'removeModelDependency'
  );
  return json.data ?? { status: json.status };
}

/** GET /api/v1/models/:id/reverse-dependencies — 反向依赖列表 */
export async function listReverseDeps(
  modelId: number
): Promise<{ items: ReverseDependency[]; total: number }> {
  const resp = await fetch(`${BASE_URL}/models/${modelId}/reverse-dependencies`);
  const json = await readJson<{
    data: { items: ReverseDependency[]; total: number };
  }>(resp, 'listReverseDependencies');
  return json.data;
}

// ============================================================================
// L6: API Key 管理 (C1) + 联网同步 (C2)
// ============================================================================

export interface ApiKeyInfo {
  provider: string;
  configured: boolean;
  masked_key: string | null;
  source: 'user' | 'env' | 'none';
}

/** GET /api/v1/models/api-keys — 列出 3 provider 状态 */
export async function listApiKeys(): Promise<ApiKeyInfo[]> {
  const resp = await fetch(`${BASE_URL}/models/api-keys`);
  const json = await readJson<{ data: { items: ApiKeyInfo[] } }>(resp, 'listApiKeys');
  return json.data.items ?? [];
}

/** POST /api/v1/models/api-keys — upsert 一个 provider 的 key */
export async function upsertApiKey(provider: string, apiKey: string): Promise<ApiKeyInfo> {
  const resp = await fetch(`${BASE_URL}/models/api-keys`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider, api_key: apiKey }),
  });
  const json = await readJson<{ data: ApiKeyInfo }>(resp, 'upsertApiKey');
  return json.data;
}

/** DELETE /api/v1/models/api-keys/{provider} */
export async function deleteApiKey(provider: string): Promise<{ provider: string; deleted: boolean }> {
  const resp = await fetch(`${BASE_URL}/models/api-keys/${provider}`, {
    method: 'DELETE',
  });
  const json = await readJson<{ data: { provider: string; deleted: boolean } }>(
    resp,
    'deleteApiKey'
  );
  return json.data;
}

/** POST /api/v1/models/{id}/sync — 触发联网同步元数据 */
export async function syncModelMetadata(
  modelId: number,
  provider: 'civitai' | 'huggingface' | 'modelscope' = 'civitai'
): Promise<{ task_id: string; status: string; provider: string; model_id: number }> {
  const resp = await fetch(`${BASE_URL}/models/${modelId}/sync`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider }),
  });
  const json = await readJson<{
    data: { task_id: string; status: string; provider: string; model_id: number };
  }>(resp, 'syncModelMetadata');
  return json.data;
}
