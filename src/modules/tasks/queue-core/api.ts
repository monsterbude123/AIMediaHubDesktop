/**
 * 00-05-task-queue — API Routes Stub (V10 mock)
 *
 * 4 必需端点 + 2 可选
 * 对应 spec REQ-2 + api-contracts.md §3
 */

import { QueueManager, QueueFullError } from './queue';

export interface ApiDeps {
  queue: QueueManager;
}

export function createHandlers({ queue }: ApiDeps) {
  return {
    // POST /api/v1/tasks
    submit(body: { capability: string; payload: Record<string, unknown>; priority?: 'low'|'normal'|'high'; user_id?: string }) {
      try {
        const t = queue.submit(body.capability, body.payload, body.priority ?? 'normal', body.user_id);
        return { status: 202, body: { task_id: t.id, status: t.status, created_at: t.created_at } };
      } catch (e) {
        if (e instanceof QueueFullError) return { status: 503, body: { error: 'queue_full', retry_after: e.retry_after } };
        throw e;
      }
    },

    // GET /api/v1/tasks/{id}
    get(id: string) {
      const t = queue.get(id);
      if (!t) return { status: 404, body: { error: 'task_not_found' } };
      return { status: 200, body: t };
    },

    // POST /api/v1/tasks/{id}/cancel
    cancel(id: string) {
      try {
        const t = queue.get(id);
        if (!t) return { status: 404, body: { error: 'task_not_found' } };
        if (!['pending', 'queued', 'processing'].includes(t.status)) {
          return { status: 409, body: { error: 'invalid_state' } };
        }
        const updated = queue.transition(id, 'cancelled');
        return { status: 200, body: { id: updated.id, status: updated.status, updated_at: updated.updated_at } };
      } catch (e) {
        return { status: 409, body: { error: (e as Error).message } };
      }
    },

    // POST /api/v1/tasks/{id}/retry
    retry(id: string) {
      const t = queue.get(id);
      if (!t) return { status: 404, body: { error: 'task_not_found' } };
      if (t.status !== 'failed') return { status: 409, body: { error: 'invalid_state' } };
      const updated = queue.transition(id, 'pending');
      updated.retry_count += 1;
      return { status: 202, body: { id: updated.id, status: updated.status, retry_count: updated.retry_count } };
    },

    // GET /api/v1/tasks/dlq
    dlq() {
      return { status: 200, body: { items: queue.listDlq(), total: queue.listDlq().length } };
    },
  };
}
