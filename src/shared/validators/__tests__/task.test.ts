// src/shared/validators/__tests__/task.test.ts
// 16-bottom-panel-queue: 任务数据校验器单元测试
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §1
// M1-T1 [CONTRACT_TEST] — 7+ 用例

import { describe, it, expect } from 'vitest';
import {
  isValidTaskStatus,
  isValidTaskPriority,
  isValidProgress,
  clampProgress,
  getStatusEmoji,
  isValidISOTimestamp,
  PROGRESS_MIN,
  PROGRESS_MAX,
} from '../task';

describe('isValidTaskStatus', () => {
  it('合法状态: 7 个 TaskStatus 字面量全部通过', () => {
    expect(isValidTaskStatus('pending')).toBe(true);
    expect(isValidTaskStatus('running')).toBe(true);
    expect(isValidTaskStatus('paused')).toBe(true);
    expect(isValidTaskStatus('completed')).toBe(true);
    expect(isValidTaskStatus('failed')).toBe(true);
    expect(isValidTaskStatus('cancelled')).toBe(true);
    expect(isValidTaskStatus('cancelling')).toBe(true);
  });

  it('非法状态: 未知字符串/数字/null/undefined 全部拒绝', () => {
    expect(isValidTaskStatus('invalid')).toBe(false);
    expect(isValidTaskStatus('')).toBe(false);
    expect(isValidTaskStatus(123)).toBe(false);
    expect(isValidTaskStatus(null)).toBe(false);
    expect(isValidTaskStatus(undefined)).toBe(false);
  });
});

describe('isValidTaskPriority', () => {
  it('合法优先级: 4 个 TaskPriority 全部通过', () => {
    expect(isValidTaskPriority('low')).toBe(true);
    expect(isValidTaskPriority('normal')).toBe(true);
    expect(isValidTaskPriority('high')).toBe(true);
    expect(isValidTaskPriority('urgent')).toBe(true);
  });

  it('非法优先级: 全部拒绝', () => {
    expect(isValidTaskPriority('critical')).toBe(false);
    expect(isValidTaskPriority(0)).toBe(false);
    expect(isValidTaskPriority(null)).toBe(false);
  });
});

describe('isValidProgress + clampProgress', () => {
  it('isValidProgress: 0/50/100 合法', () => {
    expect(isValidProgress(0)).toBe(true);
    expect(isValidProgress(50)).toBe(true);
    expect(isValidProgress(100)).toBe(true);
  });

  it('isValidProgress: 越界/NaN/字符串 非法', () => {
    expect(isValidProgress(-1)).toBe(false);
    expect(isValidProgress(101)).toBe(false);
    expect(isValidProgress(NaN)).toBe(false);
    expect(isValidProgress('50')).toBe(false);
    expect(isValidProgress(null)).toBe(false);
  });

  it('clampProgress: 越界值钳制 + NaN 归零 + 合法值不变', () => {
    expect(clampProgress(-10)).toBe(PROGRESS_MIN);
    expect(clampProgress(150)).toBe(PROGRESS_MAX);
    expect(clampProgress(NaN)).toBe(PROGRESS_MIN);
    expect(clampProgress(50)).toBe(50);
    expect(clampProgress(PROGRESS_MIN)).toBe(PROGRESS_MIN);
    expect(clampProgress(PROGRESS_MAX)).toBe(PROGRESS_MAX);
  });
});

describe('getStatusEmoji', () => {
  it('5 状态 emoji 映射正确', () => {
    expect(getStatusEmoji('pending')).toBe('⏳');
    expect(getStatusEmoji('running')).toBe('🔄');
    expect(getStatusEmoji('paused')).toBe('⏸');
    expect(getStatusEmoji('completed')).toBe('✅');
    expect(getStatusEmoji('failed')).toBe('❌');
    expect(getStatusEmoji('cancelled')).toBe('🚫');
    expect(getStatusEmoji('cancelling')).toBe('⟳');
  });
});

describe('isValidISOTimestamp', () => {
  it('合法 ISO 8601 时间戳', () => {
    expect(isValidISOTimestamp('2026-07-12T10:00:00.000Z')).toBe(true);
    expect(isValidISOTimestamp('2026-07-12T10:00:00Z')).toBe(true);
  });

  it('非法 ISO 8601: 缺秒/时区/格式错乱', () => {
    expect(isValidISOTimestamp('2026-07-12')).toBe(false);
    expect(isValidISOTimestamp('not-a-date')).toBe(false);
    expect(isValidISOTimestamp(1234567890)).toBe(false);
    expect(isValidISOTimestamp(null)).toBe(false);
  });
});
