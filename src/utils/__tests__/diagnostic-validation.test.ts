// src/utils/__tests__/diagnostic-validation.test.ts
// 15-bottom-panel-problems: 校验工具单元测试
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/validation-rules.md §1.1.1
// T1.2.4 [CONTRACT_TEST] — 11 contract test 用例

import { describe, it, expect } from 'vitest';
import {
  isValidIssueLevel,
  isValidIssueSource,
  parseBooleanStrict,
  isValidISODate,
  clampLimit,
  VALIDATION_LIMITS,
  VALID_LEVELS,
  VALID_SOURCES,
} from '../diagnostic-validation';

describe('isValidIssueLevel', () => {
  it('合法值通过: error / warning / info', () => {
    expect(isValidIssueLevel('error')).toBe(true);
    expect(isValidIssueLevel('warning')).toBe(true);
    expect(isValidIssueLevel('info')).toBe(true);
  });

  it('非法值拒绝: 空字符串 / 错拼 / 大小写错误', () => {
    expect(isValidIssueLevel('')).toBe(false);
    expect(isValidIssueLevel('ERROR')).toBe(false);
    expect(isValidIssueLevel('errors')).toBe(false);
    expect(isValidIssueLevel('unknown')).toBe(false);
  });

  it('非字符串拒绝', () => {
    expect(isValidIssueLevel(null)).toBe(false);
    expect(isValidIssueLevel(undefined)).toBe(false);
    expect(isValidIssueLevel(123)).toBe(false);
    expect(isValidIssueLevel({})).toBe(false);
    expect(isValidIssueLevel(['error'])).toBe(false);
  });

  it('返回类型守卫: v is IssueLevel', () => {
    const v: unknown = 'error';
    if (isValidIssueLevel(v)) {
      // 编译期应通过（类型缩窄为 IssueLevel）
      const _level: 'error' | 'warning' | 'info' = v;
      expect(_level).toBe('error');
    }
  });
});

describe('isValidIssueSource', () => {
  it('合法值通过: 6 个 source', () => {
    expect(isValidIssueSource('api')).toBe(true);
    expect(isValidIssueSource('react')).toBe(true);
    expect(isValidIssueSource('scanner')).toBe(true);
    expect(isValidIssueSource('plugin')).toBe(true);
    expect(isValidIssueSource('manual')).toBe(true);
    expect(isValidIssueSource('unhandledrejection')).toBe(true);
  });

  it('非法值拒绝', () => {
    expect(isValidIssueSource('app')).toBe(false);
    expect(isValidIssueSource('frontend')).toBe(false);
    expect(isValidIssueSource('')).toBe(false);
  });

  it('非字符串拒绝', () => {
    expect(isValidIssueSource(null)).toBe(false);
    expect(isValidIssueSource(undefined)).toBe(false);
    expect(isValidIssueSource(0)).toBe(false);
  });
});

describe('parseBooleanStrict', () => {
  it('"true" → true', () => {
    expect(parseBooleanStrict('true')).toBe(true);
  });

  it('"false" → false', () => {
    expect(parseBooleanStrict('false')).toBe(false);
  });

  it('null / 其他字符串 → null', () => {
    expect(parseBooleanStrict(null)).toBeNull();
    expect(parseBooleanStrict('')).toBeNull();
    expect(parseBooleanStrict('TRUE')).toBeNull();
    expect(parseBooleanStrict('1')).toBeNull();
    expect(parseBooleanStrict('yes')).toBeNull();
  });
});

describe('isValidISODate', () => {
  it('合法 ISO 8601 UTC 毫秒精度', () => {
    expect(isValidISODate('2026-07-12T10:00:00.000Z')).toBe(true);
    expect(isValidISODate('2026-01-01T00:00:00.000Z')).toBe(true);
  });

  it('合法 ISO 8601 无小数秒', () => {
    expect(isValidISODate('2026-07-12T10:00:00Z')).toBe(true);
  });

  it('合法 ISO 8601 1-3 位小数', () => {
    expect(isValidISODate('2026-07-12T10:00:00.1Z')).toBe(true);
    expect(isValidISODate('2026-07-12T10:00:00.12Z')).toBe(true);
    expect(isValidISODate('2026-07-12T10:00:00.123Z')).toBe(true);
  });

  it('非法 ISO 拒绝', () => {
    expect(isValidISODate('2026-07-12')).toBe(false); // 无时间
    expect(isValidISODate('2026-07-12T10:00:00')).toBe(false); // 无 Z
    expect(isValidISODate('2026-07-12T10:00:00+08:00')).toBe(false); // 非 UTC
    expect(isValidISODate('not-a-date')).toBe(false);
    expect(isValidISODate('')).toBe(false);
  });

  it('非字符串拒绝', () => {
    expect(isValidISODate(null)).toBe(false);
    expect(isValidISODate(undefined)).toBe(false);
    expect(isValidISODate(1234567890)).toBe(false);
  });

  it('无效日期字符串拒绝（Date.parse 返回 NaN）', () => {
    expect(isValidISODate('2026-13-45T99:99:99Z')).toBe(false);
  });
});

describe('clampLimit', () => {
  it('合法 number 在范围内原样返回', () => {
    expect(clampLimit(100)).toBe(100);
    expect(clampLimit(1)).toBe(1);
    expect(clampLimit(1000)).toBe(1000);
  });

  it('超出范围被 clamp', () => {
    expect(clampLimit(0)).toBe(1); // 小于最小 → 1
    expect(clampLimit(-50)).toBe(1);
    expect(clampLimit(1500)).toBe(1000); // 大于最大 → 1000
  });

  it('字符串数字解析', () => {
    expect(clampLimit('100')).toBe(100);
    expect(clampLimit('99999')).toBe(1000);
  });

  it('非法值 fallback 100', () => {
    expect(clampLimit(NaN)).toBe(100);
    expect(clampLimit('abc')).toBe(100);
    expect(clampLimit(null)).toBe(100);
    expect(clampLimit(undefined)).toBe(100);
    expect(clampLimit({})).toBe(100);
  });

  it('VALIDATION_LIMITS 暴露正确边界', () => {
    expect(VALIDATION_LIMITS.LIMIT_MIN).toBe(1);
    expect(VALIDATION_LIMITS.LIMIT_MAX).toBe(1000);
  });

  it('VALID_LEVELS / VALID_SOURCES 长度正确', () => {
    expect(VALID_LEVELS.length).toBe(3);
    expect(VALID_SOURCES.length).toBe(6);
  });
});
