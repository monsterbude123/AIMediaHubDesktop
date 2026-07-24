// src/modules/models/__tests__/getRecommend.contract-drift.test.ts
// V4-D: 智能推荐白屏修复 — 字段对齐契约漂移
// 根因: 后端 9 list 端点统一返回 {data:{items,cache_hit,total}},
//      但 getRecommend 旧期望 data.models → 运行时 undefined → results.length 抛 TypeError → 白屏
// 修复: 适配后端 data.items,显式构造 {models, cache_hit} 兼容前端调用
// 验证: 1) 返回 shape 正确 2) 空 items 不 undefined 3) 健壮性
//
// L9 P0-3 治本 (2026-07-20): 适配后端 ModelView (camelCase)
//   - resp.models[0].id (snake_case) → resp.models[0].shortId (camelCase, 8 字符)
//   - 后端 recommend 现已返回 ModelView 数组,与 list/get 端点 schema 一致

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getRecommend } from '../api-client';

describe('V4-D getRecommend 契约漂移修复', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });

  it('后端 data.items 应映射为前端 resp.models', async () => {
    const mockResponse = {
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: new Headers(),
      json: async () => ({
        data: {
          items: [{ shortId: 'abcd1234', displayName: 'Test Model', typeLabel: 'Checkpoint' }],
          cache_hit: false,
          total: 1,
        },
        status: 'ok',
      }),
    } as any;

    (global.fetch as any).mockResolvedValueOnce(mockResponse);

    // 实际签名: (capabilities, minOverallScore?, limit?) - 三个位置参数
    const resp = await getRecommend(['text_to_image'], 4.0, 10);

    expect(resp.models).toBeDefined();
    expect(resp.models).toHaveLength(1);
    // L9 P0-3: 改用 shortId (camelCase, 来自 ModelView DTO)
    expect(resp.models[0].shortId).toBe('abcd1234');
    expect(resp.cache_hit).toBe(false);
  });

  it('空 items 应返回空数组 (不 undefined)', async () => {
    const mockResponse = {
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: new Headers(),
      json: async () => ({
        data: { items: [], cache_hit: false, total: 0 },
        status: 'ok',
      }),
    } as any;

    (global.fetch as any).mockResolvedValueOnce(mockResponse);

    const resp = await getRecommend(['text_to_image'], 4.0, 10);

    expect(resp.models).toBeDefined();
    expect(resp.models).toEqual([]);
    expect(resp.models.length).toBe(0); // 关键: 不抛 TypeError
  });

  it('cache_hit=true 时应透传', async () => {
    const mockResponse = {
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: new Headers(),
      json: async () => ({
        data: {
          items: [{ shortId: '12345678' }],
          cache_hit: true,
          total: 1,
        },
        status: 'ok',
      }),
    } as any;

    (global.fetch as any).mockResolvedValueOnce(mockResponse);
    const resp = await getRecommend(['text_to_image'], 4.0, 10);

    expect(Array.isArray(resp.models)).toBe(true);
    expect(resp.cache_hit).toBe(true);
  });
});
