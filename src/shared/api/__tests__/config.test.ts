// src/shared/api/__tests__/config.test.ts
// 回归测试 — 00-04 system-settings 引入的 config API 客户端。
//
// 覆盖 5 个端点 + 错误路径 + URL 编码：
//   GET /api/v1/config/{key}
//   PUT /api/v1/config/{key}
//   DELETE /api/v1/config/{key}
//   GET /api/v1/config (list)
//   POST /api/v1/config/bulk
//
// 这是 appConfigStore 的唯一通信通道；store 测试用 vi.mock 替换了它，
// 这里反过来直接验证 client 自身的契约：URL/方法/Content-Type/Body 序列化。

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

type FetchCall = { url: string; init?: RequestInit };
const calls: FetchCall[] = [];

function mockFetch(
  status: number,
  body: unknown,
): ReturnType<typeof vi.fn> {
  const fn = vi.fn(async (_url: string, init?: RequestInit) => {
    calls.push({ url: String(_url), init });
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  // 替换 module-level fetch
  vi.stubGlobal('fetch', fn);
  return fn;
}

beforeEach(() => {
  calls.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('config API — happy paths', () => {
  it('getConfig: GET /config/{encodeURIComponent(key)} 并返回响应体', async () => {
    mockFetch(200, { key: 'ui.theme', value: 'dark', updated_at: '2026-07-30' });
    const { getConfig } = await import('../config');
    const out = await getConfig('ui.theme');
    expect(out).toEqual({ key: 'ui.theme', value: 'dark', updated_at: '2026-07-30' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toMatch(/\/api\/v1\/config\/ui\.theme$/);
    expect(calls[0].url).not.toMatch(/ui theme/); // 必须 encode
    expect(calls[0].init?.method).toBeUndefined(); // 默认 GET
  });

  it('setConfig: PUT /config/{key}，Content-Type json，body 为 {value}', async () => {
    mockFetch(200, { key: 'k', value: 'v', updated_at: 'now' });
    const { setConfig } = await import('../config');
    const out = await setConfig('k', 'v');
    expect(out.value).toBe('v');
    expect(calls[0].init?.method).toBe('PUT');
    expect(
      (calls[0].init?.headers as Record<string, string>)['Content-Type'],
    ).toBe('application/json');
    expect(calls[0].init?.body).toBe(JSON.stringify({ value: 'v' }));
  });

  it('deleteConfig: DELETE /config/{key} 幂等', async () => {
    mockFetch(200, { deleted: true });
    const { deleteConfig } = await import('../config');
    const out = await deleteConfig('any.key');
    expect(out).toEqual({ deleted: true });
    expect(calls[0].init?.method).toBe('DELETE');
    expect(calls[0].url).toMatch(/\/api\/v1\/config\/any\.key$/);
  });

  it('listConfig: GET /config（无 key 后缀）', async () => {
    mockFetch(200, [
      { key: 'a', value: '1', updated_at: 't' },
      { key: 'b', value: '2', updated_at: 't' },
    ]);
    const { listConfig } = await import('../config');
    const out = await listConfig();
    expect(out).toHaveLength(2);
    expect(calls[0].url).toMatch(/\/api\/v1\/config$/);
    expect(calls[0].init?.method).toBeUndefined();
  });

  it('bulkSetConfig: POST /config/bulk，body items 数组序列化', async () => {
    mockFetch(200, { written: 2, updated_at: 'now' });
    const { bulkSetConfig } = await import('../config');
    const out = await bulkSetConfig([
      { key: 'a', value: '1' },
      { key: 'b', value: '2' },
    ]);
    expect(out).toEqual({ written: 2, updated_at: 'now' });
    expect(calls[0].init?.method).toBe('POST');
    expect(calls[0].url).toMatch(/\/api\/v1\/config\/bulk$/);
    expect(calls[0].init?.body).toBe(
      JSON.stringify({ items: [{ key: 'a', value: '1' }, { key: 'b', value: '2' }] }),
    );
  });
});

describe('config API — error paths', () => {
  it('服务端 4xx 时抛出响应体本身（而非包装 Error）', async () => {
    mockFetch(404, { error: 'NOT_FOUND', detail: 'key missing' });
    const { getConfig } = await import('../config');
    await expect(getConfig('missing.key')).rejects.toEqual({
      error: 'NOT_FOUND',
      detail: 'key missing',
    });
  });

  it('服务端 500 时抛出响应体', async () => {
    mockFetch(500, { error: 'INTERNAL', detail: 'db down' });
    const { setConfig } = await import('../config');
    await expect(setConfig('k', 'v')).rejects.toMatchObject({
      error: 'INTERNAL',
    });
  });

  it('服务端 409 item_index 字段透传（批量原子回滚定位）', async () => {
    mockFetch(409, {
      error: 'BULK_CONFLICT',
      detail: 'index 1 stale',
      item_index: 1,
    });
    const { bulkSetConfig } = await import('../config');
    await expect(
      bulkSetConfig([
        { key: 'a', value: '1' },
        { key: 'b', value: '2' },
      ]),
    ).rejects.toMatchObject({ item_index: 1 });
  });
});

describe('config API — URL 编码', () => {
  it('key 含点/斜杠/空格时正确 encode', async () => {
    mockFetch(200, { key: 'a.b/c d', value: 'x', updated_at: 't' });
    const { getConfig } = await import('../config');
    await getConfig('a.b/c d');
    expect(calls[0].url).toMatch(/a\.b%2Fc%20d$/);
    expect(decodeURIComponent(calls[0].url.split('/').pop()!)).toBe('a.b/c d');
  });
});