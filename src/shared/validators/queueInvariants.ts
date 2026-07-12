// src/shared/validators/queueInvariants.ts
// 16-bottom-panel-queue: 运行时不变式断言（DEV 模式）
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §11

import type { Task } from '@shared/types/task';

export interface QueueStateLike {
  tasks: Map<string, Task>;
  loadStatus: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
}

/**
 * 运行时不变式断言（仅开发模式）
 * 验证 store 状态一致性，不抛错（仅 console.error 记录）
 */
export function verifyQueueInvariants(state: QueueStateLike): void {
  if (typeof import.meta !== 'undefined' && !import.meta.env?.DEV) {
    return;
  }

  // I2: progress ∈ [0, 100]
  for (const task of state.tasks.values()) {
    if (task.progress < 0 || task.progress > 100) {
      // eslint-disable-next-line no-console
      console.error(
        `[INV-I2] Invalid progress: ${task.id} = ${task.progress}`,
      );
    }
  }

  // I4: tasks.size ≤ 200
  if (state.tasks.size > 200) {
    // eslint-disable-next-line no-console
    console.error(`[INV-I4] tasks.size ${state.tasks.size} > 200`);
  }

  // I5/I6: loadStatus 与 error 一致性
  if (state.loadStatus === 'error' && !state.error) {
    // eslint-disable-next-line no-console
    console.error('[INV-I5] loadStatus=error but error is null');
  }
  if (state.loadStatus !== 'error' && state.error) {
    // eslint-disable-next-line no-console
    console.error('[INV-I6] loadStatus !== error but error is not null');
  }
}
