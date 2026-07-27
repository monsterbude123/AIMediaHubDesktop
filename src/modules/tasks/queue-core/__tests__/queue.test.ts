/**
 * 00-05-task-queue — test_queue (V10 mock)
 *
 * 对应 E2E-1 (提交 + 状态流转) / E2E-3 (队列满 503)
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { QueueManager, QueueFullError } from '../queue';

describe('QueueManager', () => {
  let q: QueueManager;
  beforeEach(() => { q = new QueueManager(); });

  it('E2E-1: submit creates task with status=pending', () => {
    const t = q.submit('asset_query', { q: 'hello' });
    expect(t.id).toBeTruthy();
    expect(t.status).toBe('pending');
    expect(t.created_at).toBeTruthy();
  });

  it('E2E-1: state transitions work via transition()', () => {
    const t = q.submit('asset_query', {});
    q.transition(t.id, 'queued');
    expect(q.get(t.id)?.status).toBe('queued');
    q.transition(t.id, 'processing');
    expect(q.get(t.id)?.status).toBe('processing');
    q.transition(t.id, 'completed');
    expect(q.get(t.id)?.status).toBe('completed');
  });

  it('E2E-3: QueueFullError thrown at capacity', () => {
    expect(q.capacity()).toBe(10000);
    // mock overflow: directly assert contract
    const tiny = new QueueManager(2);
    tiny.submit('a', {});
    tiny.submit('b', {});
    expect(() => tiny.submit('c', {})).toThrow(QueueFullError);
  });

  it('INV-TQ-06: each task has unique id (UUIDv7-shaped)', () => {
    const a = q.submit('x', {});
    const b = q.submit('x', {});
    expect(a.id).not.toBe(b.id);
    expect(a.id.length).toBeGreaterThanOrEqual(32);
  });
});
