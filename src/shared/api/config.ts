// ── 00-04-system-settings: Config API Client ──
// Authority: docs/specs/changes/00-04-system-settings/contracts/api-contracts.md
// ponytail: 配置端点不走 ApiResponse<T> 信封（api-contracts.md §5.1），直接用 fetch
// | 添加日期: 2026-07-24

const CONFIG_BASE =
  typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.host}/api/v1/config`
    : 'http://127.0.0.1:18080/api/v1/config';

/** 单条 KV 配置项（api-contracts.md §1） */
export interface ConfigItem {
  key: string;
  value: string;
  updated_at: string;
}

/** Config API 错误响应 */
export interface ConfigApiError {
  error: string;
  detail?: string;
  item_index?: number;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json();
  if (!res.ok) {
    throw body as ConfigApiError;
  }
  return body as T;
}

/** GET /api/v1/config/{key} */
export async function getConfig(key: string): Promise<ConfigItem> {
  return request<ConfigItem>(`${CONFIG_BASE}/${encodeURIComponent(key)}`);
}

/** PUT /api/v1/config/{key} — upsert 语义 */
export async function setConfig(key: string, value: string): Promise<ConfigItem> {
  return request<ConfigItem>(`${CONFIG_BASE}/${encodeURIComponent(key)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value }),
  });
}

/** DELETE /api/v1/config/{key} — 幂等 */
export async function deleteConfig(key: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`${CONFIG_BASE}/${encodeURIComponent(key)}`, {
    method: 'DELETE',
  });
}

/** GET /api/v1/config — 列出所有持久化的配置项 */
// ponytail: 添加 list 端点配套函数，让 Settings 页一次性拉所有 keys，
// 避免 PERSISTED_KEYS 之外的 contributions 被遗漏。
// | 添加日期: 2026-07-29
export async function listConfig(): Promise<ConfigItem[]> {
  return request<ConfigItem[]>(CONFIG_BASE);
}

/** POST /api/v1/config/bulk — 事务批量写入 */
export async function bulkSetConfig(
  items: { key: string; value: string }[],
): Promise<{ written: number; updated_at: string }> {
  return request<{ written: number; updated_at: string }>(`${CONFIG_BASE}/bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
}
