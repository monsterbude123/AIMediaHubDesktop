/**
 * 00-05-task-queue — Queue Manager (V10 mock, in-memory)
 *
 * 对应 spec REQ-1/REQ-2 + INV-TQ-04
 */

import { Task, TaskStatus, canTransition, isTerminal } from './models';

const DEFAULT_QUEUE_CAPACITY = 10000; // INV-TQ-04
const RETRY_INTERVALS_MS = [1000, 5000, 30000]; // 1s/5s/30s (E2E-2)

export class QueueFullError extends Error {
  readonly retry_after = 30;
  constructor() {
    super('queue_full');
    this.name = 'QueueFullError';
  }
}

export class InvalidTransitionError extends Error {
  constructor(from: TaskStatus, to: TaskStatus) {
    super(`invalid_transition: ${from} -> ${to}`);
    this.name = 'InvalidTransitionError';
  }
}

export class QueueManager {
  private tasks = new Map<string, Task>();
  private dlq: Task[] = [];
  private cap: number;

  constructor(capacity: number = DEFAULT_QUEUE_CAPACITY) { this.cap = capacity; }

  size(): number { return this.tasks.size; }
  capacity(): number { return this.cap; }

  submit(capability: string, payload: Record<string, unknown>, priority: Task['priority'] = 'normal', user_id?: string): Task {
    if (this.tasks.size >= this.cap) throw new QueueFullError();
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const task: Task = {
      id, capability, payload, priority, status: 'pending',
      retry_count: 0, ...(user_id ? { user_id } : {}),
      created_at: now, updated_at: now,
    };
    this.tasks.set(id, task);
    return task;
  }

  get(id: string): Task | undefined { return this.tasks.get(id); }

  transition(id: string, to: TaskStatus): Task {
    const t = this.tasks.get(id);
    if (!t) throw new Error('task_not_found');
    if (!canTransition(t.status, to)) throw new InvalidTransitionError(t.status, to);
    t.status = to;
    t.updated_at = new Date().toISOString();
    if (isTerminal(to) || to === 'failed') this.dlq.push(t);
    return t;
  }

  listDlq(): Task[] { return [...this.dlq]; }
}
