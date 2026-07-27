/**
 * 00-05-task-queue — Domain Models (V10 mock)
 *
 * 7 状态机 + Capability enum
 * 对应 spec REQ-1
 */

export type TaskStatus =
  | 'pending'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'cancelling';

export const TERMINAL_STATUSES: ReadonlyArray<TaskStatus> = [
  'completed',
  'failed',
  'cancelled',
];

export function isTerminal(s: TaskStatus): boolean {
  return TERMINAL_STATUSES.includes(s);
}

// 合法转换表 (对齐 INV-TQ-01)
const VALID_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  pending: ['queued', 'cancelled'],
  queued: ['processing', 'cancelled'],
  processing: ['completed', 'failed', 'cancelling'],
  cancelling: ['cancelled'],
  completed: [],
  failed: ['pending'], // retry
  cancelled: [],
};

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface Task {
  id: string;            // UUIDv7
  capability: string;    // e.g. asset_query, agent.run
  payload: Record<string, unknown>;
  priority: 'low' | 'normal' | 'high';
  status: TaskStatus;
  result?: unknown;
  error?: string;
  retry_count: number;
  user_id?: string;      // required when capability = 'agent.run' (INV-TQ-02)
  created_at: string;    // ISO 8601
  updated_at: string;    // ISO 8601
}
