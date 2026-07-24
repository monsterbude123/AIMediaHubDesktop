// e2e/helpers/seedDedupData.d.ts
// 25-asset-deduplication T17 — TypeScript 类型声明 for seedDedupData.js
//
// 镜像 JS helper 导出,提供类型安全(避免在 .ts spec 中使用 any)
import type { APIRequestContext } from '@playwright/test';

export interface DedupAssetSeed {
  file_name: string;
  file_hash: string;
  file_type: 'image' | 'video' | 'audio' | '3d_model' | 'text';
  mount_id: string;
  modified_time: string; // RFC3339
  file_size: number; // bytes
  file_ext?: string;
}

export interface DedupMountSeed {
  name: string;
  base_path: string;
  mount_type?: 'local' | 'sftp' | 's3' | 'webdav';
}

export declare function seedMountPoint(
  request: APIRequestContext,
  seed: DedupMountSeed,
): Promise<string>;

export declare function seedDedupAssets(assets: DedupAssetSeed[]): Promise<number[]>;

export declare function seedDedupScenario(
  request: APIRequestContext,
  mount: DedupMountSeed,
  assets: Omit<DedupAssetSeed, 'mount_id'>[],
): Promise<{ mountId: string; assetIds: number[] }>;

export declare function clearAllAssets(): Promise<void>;

export declare function countAssetsWithHash(hash: string): Promise<number>;

export declare function countAllAssets(): Promise<number>;
