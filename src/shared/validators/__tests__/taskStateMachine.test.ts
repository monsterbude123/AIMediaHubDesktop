// src/shared/validators/__tests__/taskStateMachine.test.ts
// 16-bottom-panel-queue: 任务状态机校验器单元测试
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §2
// M1-T1 [CONTRACT_TEST] — 7+ 用例

import { describe, it, expect } from 'vitest';
import { canTransition, assertTransition } from '../taskStateMachine';

describe('canTransition', () => {
  it('pending → running 允许', () => {
    expect(canTransition('pending', 'running')).toBe(true);
  });

  it('pending → cancelled 允许', () => {
    expect(canTransition('pending', 'cancelled')).toBe(true);
  });

  it('pending → paused 拒绝 (必须先 running)', () => {
    expect(canTransition('pending', 'paused')).toBe(false);
  });

  it('running → paused/completed/failed/cancelled 全部允许', () => {
    expect(canTransition('running', 'paused')).toBe(true);
    expect(canTransition('running', 'completed')).toBe(true);
    expect(canTransition('running', 'failed')).toBe(true);
    expect(canTransition('running', 'cancelled')).toBe(true);
  });

  it('completed → 任何 拒绝 (终态)', () => {
    expect(canTransition('completed', 'running')).toBe(false);
    expect(canTransition('completed', 'cancelled')).toBe(false);
  });

  it('failed → pending (retry) 允许', () => {
    expect(canTransition('failed', 'pending')).toBe(true);
  });

  it('cancelled → 任何 拒绝 (终态)', () => {
    expect(canTransition('cancelled', 'pending')).toBe(false);
    expect(canTransition('cancelled', 'running')).toBe(false);
  });

  it('同状态自转: 允许 (幂等)', () => {
    expect(canTransition('running', 'running')).toBe(true);
    expect(canTransition('completed', 'completed')).toBe(true);
  });
});

describe('assertTransition', () => {
  it('合法转换: 不抛错', () => {
    expect(() => assertTransition('pending', 'running')).not.toThrow();
    expect(() => assertTransition('running', 'completed')).not.toThrow();
  });

  it('非法转换: 抛 Error 含 from/to 信息', () => {
    expect(() => assertTransition('completed', 'running')).toThrow(
      /Illegal state transition: completed → running/,
    );
    expect(() => assertTransition('cancelled', 'pending')).toThrow(
      /Illegal state transition/,
    );
  });
});
