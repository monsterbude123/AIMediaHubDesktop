/**
 * 00-05-task-queue — test_models (V10 mock)
 *
 * 对应 BDD: 状态机非法转换必须拒绝 (INV-TQ-01)
 */
import { describe, it, expect } from 'vitest';
import { canTransition, isTerminal, TERMINAL_STATUSES } from '../models';

describe('TaskStatus state machine', () => {
  it('INV-TQ-01: completed -> processing must be rejected', () => {
    expect(canTransition('completed', 'processing')).toBe(false);
  });

  it('INV-TQ-01: cancelled -> running must be rejected', () => {
    expect(canTransition('cancelled', 'processing')).toBe(false);
  });

  it('happy path: pending -> queued -> processing -> completed', () => {
    expect(canTransition('pending', 'queued')).toBe(true);
    expect(canTransition('queued', 'processing')).toBe(true);
    expect(canTransition('processing', 'completed')).toBe(true);
  });

  it('retry: failed -> pending is allowed', () => {
    expect(canTransition('failed', 'pending')).toBe(true);
  });

  it('terminal status detection', () => {
    expect(TERMINAL_STATUSES).toHaveLength(3);
    expect(isTerminal('completed')).toBe(true);
    expect(isTerminal('failed')).toBe(true);
    expect(isTerminal('cancelled')).toBe(true);
    expect(isTerminal('pending')).toBe(false);
  });
});
