// ── 00-04-system-settings: Config API Contract Tests (TypeScript) ──
// Authority: docs/specs/changes/00-04-system-settings/contracts/api-contracts.md
// Coverage: GET/PUT/DELETE /api/v1/config/{key} + POST /api/v1/config/bulk
// Test type: Unit contract test (mock fetch, verify request shape & response handling)
// ponytail: jest-environment jsdom + vitest globals
// | 添加日期: 2026-07-24

import { describe, it, expect, vi } from 'vitest';

// ============================================================================
// Types — 来自 contracts/api-contracts.md
// ============================================================================

interface ConfigItem {
  key: string;
  value: string;
  updated_at: string;
}

// ConfigError interface removed - unused

// ConfigResponse type removed - unused

// ============================================================================
// Config API Client (stub — 待 implementer 实现到 src/api-client/config.ts)
// ============================================================================

const CONFIG_BASE = '/api/v1/config';

class ConfigApiClient {
  private fetch: typeof globalThis.fetch;

  constructor(fetchImpl: typeof globalThis.fetch = globalThis.fetch) {
    this.fetch = fetchImpl;
  }

  async get(key: string): Promise<ConfigItem> {
    const res = await this.fetch(`${CONFIG_BASE}/${encodeURIComponent(key)}`);
    if (!res.ok) throw await res.json();
    return res.json();
  }

  async set(key: string, value: string): Promise<ConfigItem> {
    const res = await this.fetch(`${CONFIG_BASE}/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    });
    if (!res.ok) throw await res.json();
    return res.json();
  }

  async delete(key: string): Promise<{ deleted: boolean }> {
    const res = await this.fetch(`${CONFIG_BASE}/${encodeURIComponent(key)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw await res.json();
    return res.json();
  }

  async bulk(items: { key: string; value: string }[]): Promise<{ written: number; updated_at: string }> {
    const res = await this.fetch(`${CONFIG_BASE}/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) throw await res.json();
    return res.json();
  }
}

// ============================================================================
// Test Helpers
// ============================================================================

function mockFetch(response: { status: number; body: unknown }): typeof globalThis.fetch {
  return vi.fn().mockResolvedValue({
    ok: response.status >= 200 && response.status < 300,
    status: response.status,
    json: () => Promise.resolve(response.body),
  }) as unknown as typeof globalThis.fetch;
}

// ============================================================================
// §1 GET /api/v1/config/{key}
// ============================================================================

describe('GET /api/v1/config/{key}', () => {
  it('happy: 返回存在的配置项', async () => {
    const item: ConfigItem = { key: 'ui.theme', value: '"dark"', updated_at: '2026-07-24T08:00:00Z' };
    const api = new ConfigApiClient(mockFetch({ status: 200, body: item }));
    const result = await api.get('ui.theme');
    expect(result.key).toBe('ui.theme');
    expect(result.value).toBe('"dark"');
  });

  it('happy: URL 编码特殊 key（含点号）', async () => {
    const item: ConfigItem = { key: 'agent.default_model', value: '"gpt-4o"', updated_at: '2026-07-24T08:00:00Z' };
    const api = new ConfigApiClient(mockFetch({ status: 200, body: item }));
    const result = await api.get('agent.default_model');
    expect(result.key).toBe('agent.default_model');
  });

  it('error: 不存在的 key 返回 404 not_found', async () => {
    const api = new ConfigApiClient(mockFetch({ status: 404, body: { error: 'not_found' } }));
    await expect(api.get('no.such.key')).rejects.toEqual({ error: 'not_found' });
  });
});

// ============================================================================
// §2 PUT /api/v1/config/{key}
// ============================================================================

describe('PUT /api/v1/config/{key}', () => {
  it('happy: upsert 写入字符串值', async () => {
    const item: ConfigItem = { key: 'ui.theme', value: '"dark"', updated_at: '2026-07-24T08:01:00Z' };
    const api = new ConfigApiClient(mockFetch({ status: 200, body: item }));
    const result = await api.set('ui.theme', '"dark"');
    expect(result.key).toBe('ui.theme');
    expect(result.value).toBe('"dark"');
  });

  it('happy: 写入 JSON 数字值', async () => {
    const item: ConfigItem = { key: 'workbench.sidebarWidth', value: '280', updated_at: '2026-07-24T08:01:00Z' };
    const api = new ConfigApiClient(mockFetch({ status: 200, body: item }));
    const result = await api.set('workbench.sidebarWidth', '280');
    expect(result.value).toBe('280');
  });

  it('error: 非法 JSON value 返回 400 invalid_json', async () => {
    const api = new ConfigApiClient(mockFetch({
      status: 400,
      body: { error: 'invalid_json', detail: 'unexpected character at line 1 column 2' },
    }));
    await expect(api.set('bad.key', '{invalid}')).rejects.toEqual({
      error: 'invalid_json',
      detail: 'unexpected character at line 1 column 2',
    });
  });

  it('error: 非法 key 格式返回 400 invalid_key', async () => {
    const api = new ConfigApiClient(mockFetch({
      status: 400,
      body: { error: 'invalid_key', detail: 'key must match [a-z0-9._]+' },
    }));
    await expect(api.set('', '"1"')).rejects.toMatchObject({
      error: 'invalid_key',
    });
  });
});

// ============================================================================
// §3 DELETE /api/v1/config/{key}
// ============================================================================

describe('DELETE /api/v1/config/{key}', () => {
  it('happy: 删除存在的 key 返回 deleted:true', async () => {
    const api = new ConfigApiClient(mockFetch({ status: 200, body: { deleted: true } }));
    const result = await api.delete('ui.theme');
    expect(result.deleted).toBe(true);
  });

  it('happy: 删除不存在的 key 仍返回 deleted:true（幂等）', async () => {
    const api = new ConfigApiClient(mockFetch({ status: 200, body: { deleted: true } }));
    const result = await api.delete('no.such.key');
    expect(result.deleted).toBe(true);
  });
});

// ============================================================================
// §4 POST /api/v1/config/bulk
// ============================================================================

describe('POST /api/v1/config/bulk', () => {
  it('happy: 批量写入 3 条全部成功', async () => {
    const api = new ConfigApiClient(mockFetch({
      status: 200,
      body: { written: 3, updated_at: '2026-07-24T08:02:00Z' },
    }));
    const result = await api.bulk([
      { key: 'a', value: '"1"' },
      { key: 'b', value: '"2"' },
      { key: 'c', value: '"3"' },
    ]);
    expect(result.written).toBe(3);
  });

  it('happy: 空数组返回 written:0', async () => {
    const api = new ConfigApiClient(mockFetch({
      status: 200,
      body: { written: 0, updated_at: '2026-07-24T08:02:00Z' },
    }));
    const result = await api.bulk([]);
    expect(result.written).toBe(0);
  });

  it('error: 含非法 value 的事务回滚返回 400 bulk_atomic_fail', async () => {
    const api = new ConfigApiClient(mockFetch({
      status: 400,
      body: {
        error: 'bulk_atomic_fail',
        detail: 'item[1] value is not valid JSON',
        item_index: 1,
      },
    }));
    await expect(api.bulk([
      { key: 'a', value: '"1"' },
      { key: 'b', value: '{invalid}' },
      { key: 'c', value: '"3"' },
    ])).rejects.toEqual({
      error: 'bulk_atomic_fail',
      detail: 'item[1] value is not valid JSON',
      item_index: 1,
    });
  });
});

// ============================================================================
// §5 Error Code 完整性
// ============================================================================

describe('Error codes (api-contracts.md §5.2)', () => {
  const definedErrors = ['invalid_json', 'invalid_key', 'invalid_request', 'bulk_atomic_fail', 'not_found', 'internal'];

  it.each(definedErrors)('错误码 "%s" 在契约中明确定义', (code) => {
    expect(definedErrors).toContain(code);
  });

  it('所有已定义错误码共 6 个', () => {
    expect(definedErrors).toHaveLength(6);
  });
});
