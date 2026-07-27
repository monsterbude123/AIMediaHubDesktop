// e2e/e2e-system-settings-3-bulk-atomic.spec.ts
// 00-04-system-settings E2E #3 — bulk 写入原子性（事务）
// Authority: docs/specs/changes/00-04-system-settings/spec.md E2E Checklist #3 + INV-SET-03
//
// 流程:
//   1. POST /api/v1/config/bulk 3 条合法配置 → 验证 200 + written=3
//   2. GET 3 条 → 验证全部回读一致
//   3. POST 包含非法 JSON value 的 bulk → 验证 400 + 0 条写入（事务回滚）
//   4. GET 3 条 → 验证原 3 条仍在（未被事务失败影响）

import { test, expect, request } from '@playwright/test';

const CONFIG_BASE = 'http://127.0.0.1:18080/api/v1/config';

test.describe('00-04-system-settings #3 bulk 原子性', () => {
  test('3 条合法 bulk 写入成功 + 含非法 JSON bulk 0 写入（原 3 条不受影响）', async () => {
    const ctx = await request.newContext();

    const keys = ['e2e.bulk.a', 'e2e.bulk.b', 'e2e.bulk.c'];
    const initialValues = ['"1"', '"2"', '"3"'];

    // 1. POST 3 条合法 bulk
    const okResp = await ctx.post(`${CONFIG_BASE}/bulk`, {
      data: {
        items: keys.map((k, i) => ({ key: k, value: initialValues[i] })),
      },
    });
    expect(okResp.status()).toBe(200);
    const okBody = await okResp.json();
    expect(okBody.written).toBe(3);

    // 2. GET 3 条 → 验证全部回读一致
    for (let i = 0; i < keys.length; i++) {
      const getResp = await ctx.get(`${CONFIG_BASE}/${keys[i]}`);
      expect(getResp.status()).toBe(200);
      const getBody = await getResp.json();
      expect(getBody.key).toBe(keys[i]);
      expect(getBody.value).toBe(initialValues[i]);
    }

    // 3. POST 含非法 JSON value 的 bulk
    const failResp = await ctx.post(`${CONFIG_BASE}/bulk`, {
      data: {
        items: [
          { key: 'e2e.bulk.new1', value: '"legit"' },
          { key: 'e2e.bulk.new2', value: '{invalid json}' }, // 非法 JSON
          { key: 'e2e.bulk.new3', value: '"legit"' },
        ],
      },
    });
    expect(failResp.status()).toBe(400);

    // 4. 验证 0 条写入（新 key 都不存在）
    for (const k of ['e2e.bulk.new1', 'e2e.bulk.new2', 'e2e.bulk.new3']) {
      const getResp = await ctx.get(`${CONFIG_BASE}/${k}`);
      expect(getResp.status()).toBe(404);
    }

    // 5. 验证原 3 条仍在（事务回滚不影响已写入数据）
    for (let i = 0; i < keys.length; i++) {
      const getResp = await ctx.get(`${CONFIG_BASE}/${keys[i]}`);
      expect(getResp.status()).toBe(200);
      const getBody = await getResp.json();
      expect(getBody.value).toBe(initialValues[i]);
    }

    // 清理（幂等）
    for (const k of keys) {
      await ctx.delete(`${CONFIG_BASE}/${k}`);
    }
  });
});
