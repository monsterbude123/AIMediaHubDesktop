/**
 * 00-05-task-queue — test_api (V10 mock)
 *
 * 对应 E2E-1/E2E-3/E2E-4 (4 必需端点契约)
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { QueueManager } from '../queue';
import { createHandlers } from '../api';

describe('API handlers (4 必需端点)', () => {
  let q: QueueManager;
  let h: ReturnType<typeof createHandlers>;
  beforeEach(() => { q = new QueueManager(); h = createHandlers({ queue: q }); });

  it('POST /api/v1/tasks returns 202 + task_id', () => {
    const r = h.submit({ capability: 'asset_query', payload: { q: 'x' } });
    expect(r.status).toBe(202);
    expect(r.body).toHaveProperty('task_id');
    expect((r.body as { status: string }).status).toBe('pending');
  });

  it('GET /api/v1/tasks/{id} returns 200 + full task', () => {
    const sub = h.submit({ capability: 'asset_query', payload: {} }) as { body: { task_id: string } };
    const r = h.get(sub.body.task_id);
    expect(r.status).toBe(200);
    const body = r.body as { id: string; status: string; created_at: string };
    expect(body.id).toBe(sub.body.task_id);
    expect(body.created_at).toBeTruthy();
  });

  it('GET /api/v1/tasks/{id} returns 404 when missing', () => {
    const r = h.get('nonexistent-id');
    expect(r.status).toBe(404);
  });

  it('POST /api/v1/tasks/{id}/cancel transitions to cancelled', () => {
    const sub = h.submit({ capability: 'asset_query', payload: {} }) as { body: { task_id: string } };
    const r = h.cancel(sub.body.task_id);
    expect(r.status).toBe(200);
    expect((r.body as { status: string }).status).toBe('cancelled');
  });

  it('POST /api/v1/tasks/{id}/retry from failed works', () => {
    const sub = h.submit({ capability: 'asset_query', payload: {} }) as { body: { task_id: string } };
    q.transition(sub.body.task_id, 'queued');
    q.transition(sub.body.task_id, 'processing');
    q.transition(sub.body.task_id, 'failed');
    const r = h.retry(sub.body.task_id);
    expect(r.status).toBe(202);
    expect((r.body as { status: string; retry_count: number }).status).toBe('pending');
    expect((r.body as { status: string; retry_count: number }).retry_count).toBe(1);
  });

  it('E2E-3: 503 returned when queue full', () => {
    const tiny = new QueueManager(0);
    const hh = createHandlers({ queue: tiny });
    const r = hh.submit({ capability: 'x', payload: {} });
    expect(r.status).toBe(503);
  });
});
