/**
 * feedback.test.ts — feedback 数据层单元测试
 *
 * 覆盖: BDD S7 (环形缓冲淘汰), Invariants I1/I3
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  recordIncident,
  peekRecentIncidents,
  buildFeedbackBundle,
  serializeBundleToText,
  shouldSkipNotification,
  markShown,
  buildDedupKey,
  _resetForTest,
} from '../feedback';
import type { FeedbackIncident } from '../feedback';

function makeIncident(overrides: Partial<FeedbackIncident> = {}): Omit<FeedbackIncident, 'timestamp'> {
  return {
    level: 'error',
    source: 'api',
    method: 'GET',
    url: '/api/v1/health',
    status: 503,
    code: 0,
    message: 'HTTP 503',
    requestId: 'uuid-test',
    ...overrides,
  };
}

describe('feedback — ring buffer', () => {
  beforeEach(() => {
    _resetForTest();
  });

  // T1.1-1: recordIncident 正常写入
  it('recordIncident 正常写入后 incident 在缓冲中', () => {
    const incident = recordIncident(makeIncident());

    expect(incident.timestamp).toBeDefined();
    expect(incident.level).toBe('error');
    expect(incident.source).toBe('api');

    const all = peekRecentIncidents();
    expect(all).toHaveLength(1);
    expect(all[0].message).toBe('HTTP 503');
  });

  // T1.1-2: 环形缓冲淘汰 (S7 / I1)
  it('写入 50 条 → length=20，最旧条目被移除', () => {
    recordIncident(makeIncident({ message: 'first', url: '/api/v1/first' }));

    // 再写入 49 条，总计 50
    for (let i = 0; i < 49; i++) {
      recordIncident(makeIncident({ message: `msg-${i}`, url: `/api/v1/${i}` }));
    }

    const all = peekRecentIncidents();
    expect(all).toHaveLength(20);

    // 最旧的 "first" 应该被淘汰
    const messages = all.map((i) => i.message);
    expect(messages).not.toContain('first');

    // 第 50 条应该在最末尾
    expect(all[19].message).toBe('msg-48');
  });

  // T1.1-3: buildFeedbackBundle 结构
  it('buildFeedbackBundle 包含 app/version/generated_at/incident_count/incidents', () => {
    recordIncident(makeIncident({ message: 'test error' }));
    recordIncident(makeIncident({ message: 'another error', level: 'warning' }));

    const bundle = buildFeedbackBundle('0.1.0');

    expect(bundle.app).toBe('AIGC Media Hub');
    expect(bundle.version).toBe('0.1.0');
    expect(bundle.generated_at).toBeDefined();
    expect(bundle.incident_count).toBe(2);
    expect(bundle.incidents).toHaveLength(2);
  });

  // T1.1-4: serializeBundleToText 格式
  it('serializeBundleToText 输出 Markdown 格式', () => {
    recordIncident(makeIncident({ message: 'test error' }));
    recordIncident(makeIncident({
      message: 'validation failed',
      level: 'warning',
      method: 'POST',
      url: '/api/v1/tags',
      status: 422,
      code: 422,
      requestId: 'uuid-422',
    }));

    const bundle = buildFeedbackBundle('0.1.0');
    const text = serializeBundleToText(bundle);

    // 验证关键字段存在
    expect(text).toContain('AIGC Media Hub v0.1.0 诊断包');
    expect(text).toContain('生成时间:');
    expect(text).toContain('事故数: 2');
    expect(text).toContain('[ERROR]');
    expect(text).toContain('[WARNING]');
    expect(text).toContain('GET /api/v1/health');
    expect(text).toContain('POST /api/v1/tags');
    expect(text).toContain('状态码: 422');
    expect(text).not.toContain('错误码: 0');
    expect(text).toContain('错误码: 422');
    expect(text).toContain('请求ID: uuid-422');
    expect(text).toContain('消息: test error');
  });

  // T1.1-5: peekRecentIncidents 只读
  it('peekRecentIncidents 返回副本，修改不影响内部数组', () => {
    recordIncident(makeIncident({ message: 'original' }));

    const copy = peekRecentIncidents() as FeedbackIncident[];
    copy[0] = { ...copy[0], message: 'modified' };

    // 内部数组不受影响
    const fresh = peekRecentIncidents();
    expect(fresh[0].message).toBe('original');
  });

  // 额外：去重逻辑测试
  it('shouldSkipNotification 在 3s 窗口内返回 true', () => {
    const key = 'GET:/api/v1/health:503';
    // 首次不应跳过
    expect(shouldSkipNotification(key)).toBe(false);

    // 标记已展示
    markShown(key);

    // 立即再次检查应跳过
    expect(shouldSkipNotification(key)).toBe(true);
  });

  // 额外：buildDedupKey 正确拼接
  it('buildDedupKey 拼接 method:url:status', () => {
    const key = buildDedupKey('GET', '/api/v1/assets', 503);
    expect(key).toBe('GET:/api/v1/assets:503');
  });

  // 额外：I3 诊断包不含敏感字段
  it('serializeBundleToText 不包含敏感字段 (token/password/key)', () => {
    // 事故记录不应直接包含敏感字段，但验证序列化输出不含敏感词
    recordIncident(makeIncident({ message: 'Authentication failed for request' }));
    const bundle = buildFeedbackBundle('0.1.0');
    const text = serializeBundleToText(bundle);

    // 这些敏感词不应出现在输出中
    expect(text).not.toMatch(/\btoken\b/i);
    expect(text).not.toMatch(/\bpassword\b/i);
    expect(text).not.toMatch(/\bsecret\b/i);
    expect(text).not.toMatch(/\bapi_key\b/i);
    expect(text).not.toMatch(/\bcredentials\b/i);
  });
});
