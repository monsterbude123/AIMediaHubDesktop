// src/shared/types/asset.ts
// 前端类型定义 — 与 domain-models.md 1:1 对齐

export type AssetFileType = 'image' | 'video' | 'audio' | '3d_model' | 'text';

export type MountType = 'local' | 'sftp' | 's3' | 'webdav';

export type ScanStatus = 'progress' | 'completed' | 'stopped' | 'error';

export type SortBy = 'name' | 'date' | 'size' | 'type';

export type SortOrder = 'asc' | 'desc';

// ── Asset 实体 ──

export interface AssetSummary {
  id: number;
  file_name: string;
  file_path: string;
  file_type: AssetFileType;
  file_size?: number;
  file_hash?: string;
  mime_type?: string;
  file_ext?: string;
  thumbnail_path?: string;
  is_favorite: boolean;
  technical_meta?: TechnicalMeta;
  mount_id?: string;
}

export interface AssetDetail extends AssetSummary {
  aigc_meta?: AigcMetaSummary;
  parent_path?: string;
  created_time?: string;
  modified_time?: string;
  last_scanned?: string;
  created_at: string;
  updated_at: string;
}

// ── 技术元数据 ──

export interface TechnicalMeta {
  width?: number;
  height?: number;
  duration?: number;
  codec?: string;
  fps?: number;
  sample_rate?: number;
  bitrate?: number;
  encoding?: string;
  line_count?: number;
  // ponytail: v4.1 增量 (D3) 引入 — AIGC 资产识别字段
  // 实际数据来自 aigc_meta.source_tool（后端在 list 响应中聚合到 technical_meta）
  // | 触发条件: 若 aigc_meta 在 AssetSummary 暴露后，可移除此字段
  // | 添加日期: 2026-07-10
  source_tool?: string;
}

// ── AIGC 元数据 ──

export interface AigcMetaSummary {
  source_tool?: string;
  model_name?: string;
  model_hash?: string;
  prompt?: string;
  negative_prompt?: string;
  steps?: number;
  sampler?: string;
  cfg_scale?: number;
  seed?: number;
  width?: number;
  height?: number;
  workflow_json?: string;
  raw_parameters?: string;
  extracted_at?: string;
}

// ── StorageMount ──

export interface StorageMountDetail {
  id: string;
  name: string;
  mount_type: MountType;
  base_path: string;
  enabled: boolean;
  scan_interval: number;
  last_scanned_at?: string;
  asset_count?: number;
  /** 03-default-asset-mount: 是否为默认挂载点 */
  is_default?: boolean;
}

export interface CreateMountRequest {
  name: string;
  mount_type: MountType;
  base_path: string;
}

export interface UpdateMountRequest {
  name?: string;
  base_path?: string;
  enabled?: boolean;
  scan_interval?: number;
}

export interface VerifyResult {
  status: 'ok' | 'error';
  message: string;
  file_count?: number;
}

// ── 扫描进度 (SSE) ──

export interface ScannerProgress {
  scan_id: string;
  current_file?: string;
  scanned: number;
  total: number;
  status: ScanStatus;
}

export interface ScanCompletedSummary {
  scan_id: string;
  status: 'completed';
  scanned: number;
  new: number;
  updated: number;
  skipped: number;
}

export interface ScanErrorSummary {
  scan_id: string;
  error: string;
  error_code: number;
}

// ── 批量操作 ──

export interface BatchDeleteRequest {
  ids: number[];
}

export interface BatchDeleteResponse {
  deleted: number;
  failed: BatchDeleteFailure[];
}

export interface BatchDeleteFailure {
  id: number;
  reason: string;
}

// ── 查询参数 ──

export interface AssetListQuery {
  page?: number;
  page_size?: number;
  file_type?: string;
  search?: string;
  favorite_only?: boolean;
  sort_by?: SortBy;
  sort_order?: SortOrder;
  mount_id?: string;
}
