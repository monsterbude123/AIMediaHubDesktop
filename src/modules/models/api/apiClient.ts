// â”€â”€ 09-model-management å¥‘çº¦ç‰ˆ API Client (Contract 6 demo 2026-07-28) â”€â”€
// æ¼”ç¤º: åœ¨ foundation ApiClient ä¹‹ä¸Šåšå¼€å‘,ä¸å¦èµ· fetch å¥—å¨ƒ
// åŽç»­æ¨¡å—æŒ‰æœ¬æ¨¡æ¿å†™è‡ªå·±çš„ api.ts å³å¯
//
// ç”¨æ³•:
//   import { contractListModels } from './api/apiClient';
//   const models = await contractListModels({ page: 1 });
//
// ä¼˜åŠ¿ vs ç›´æŽ¥ fetch:
//   - ç»Ÿä¸€ ApiResponse<T> ä¿¡å° + ApiRequestError å¼‚å¸¸
//   - è‡ªåŠ¨æ³¨å…¥ X-Plugin-ID + è¶…æ—¶ + onApiError è¯Šæ–­åé¦ˆ
//   - V10 check_integration_contract.py 0 violation

import { apiClient } from '@shared/api-client';
import type { ModelView } from '../types';

export interface ContractListModelsParams {
  model_type?: string | null;
  lifecycle_state?: string | null;
  page?: number;
  page_size?: number;
  search?: string;
  storage?: string;
}

export interface ContractListModelsResult {
  items: ModelView[];
  total: number;
  page: number;
  page_size: number;
}

/** GET /api/v1/models â€” å¥‘çº¦ç‰ˆ (èµ° ApiClient) */
export async function contractListModels(
  params: ContractListModelsParams = {}
): Promise<ContractListModelsResult> {
  const resp = await apiClient.get<ContractListModelsResult>('/models', {
    model_type: params.model_type ?? undefined,
    lifecycle_state: params.lifecycle_state ?? undefined,
    page: params.page,
    page_size: params.page_size,
    search: params.search,
    storage: params.storage,
  });
  if (!resp.success || !resp.data) {
    throw new Error(resp.error?.message ?? 'listModels failed');
  }
  return resp.data;
}

/** GET /api/v1/models/:id â€” å¥‘çº¦ç‰ˆ */
export async function contractGetModel(id: number): Promise<ModelView> {
  const resp = await apiClient.get<ModelView>(`/models/${id}`);
  if (!resp.success || !resp.data) {
    throw new Error(resp.error?.message ?? `getModel(${id}) failed`);
  }
  return resp.data;
}