// src/shared/queue/__tests__/types.test.ts
// 21-queue-platform: GenericTask 联合类型 + 类型守卫单元测试
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §2

import { describe, it, expect } from 'vitest';
import {
  TASK_KINDS,
  isValidTaskKind,
  createEmptyTask,
  parseGenericTask,
  type GenericTask,
} from '../types';
import { isValidTaskStatus, isValidProgress, isValidTaskPriority } from '@shared/validators/task';
import { isValidISOTimestamp } from '../validators';

function makeBase(overrides: Partial<{
  id: string;
  moduleKind: 'task' | 'model' | 'asset' | 'diagnostic';
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'cancelling';
  progress: number;
  name: string;
  createdAt: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  errorMessage: string | null;
}> = {}) {
  return {
    id: 'task-1',
    moduleKind: 'task' as const,
    status: 'pending' as const,
    progress: 0,
    name: 'test',
    createdAt: '2026-07-13T00:00:00.000Z',
    priority: 'normal' as const,
    errorMessage: null,
    ...overrides,
  };
}

function makeGenericTask(overrides: Parameters<typeof makeBase>[0] = {}): GenericTask {
  return {
    ...makeBase(overrides),
    payload: { name: 'p', model: 'SD XL' },
  } as GenericTask;
}

describe('TaskKind 4 Kind 联合', () => {
  it('TASK_KINDS 包含 4 Kind', () => {
    expect(TASK_KINDS).toEqual(['task', 'model', 'asset', 'diagnostic']);
  });

  it('isValidTaskKind: 4 Kind 均合法', () => {
    expect(isValidTaskKind('task')).toBe(true);
    expect(isValidTaskKind('model')).toBe(true);
    expect(isValidTaskKind('asset')).toBe(true);
    expect(isValidTaskKind('diagnostic')).toBe(true);
  });

  it('isValidTaskKind: 非法值返回 false', () => {
    expect(isValidTaskKind('video')).toBe(false);
    expect(isValidTaskKind('')).toBe(false);
    expect(isValidTaskKind(null)).toBe(false);
    expect(isValidTaskKind(undefined)).toBe(false);
    expect(isValidTaskKind(123)).toBe(false);
  });
});

describe('GenericTask 工厂 createEmptyTask', () => {
  it('task: 正确初始化 TaskPayload', () => {
    const t = createEmptyTask('task', 't1', 'task-name');
    expect(t.moduleKind).toBe('task');
    expect(t.id).toBe('t1');
    expect(t.status).toBe('pending');
    expect(t.progress).toBe(0);
    expect(t.priority).toBe('normal');
    expect(t.errorMessage).toBeNull();
    expect(t.payload).toEqual({ name: 'task-name', model: '' });
  });

  it('model: 正确初始化 ModelDownloadPayload', () => {
    const t = createEmptyTask('model', 'm1', 'model-name');
    expect(t.moduleKind).toBe('model');
    expect(t.payload).toEqual({
      modelId: 'm1', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '',
    });
  });

  it('asset: 正确初始化 AssetProcessPayload', () => {
    const t = createEmptyTask('asset', 'a1', 'asset-name');
    expect(t.payload).toEqual({
      filePath: 'a1', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0,
    });
  });

  it('diagnostic: 正确初始化 DiagnosticCollectPayload', () => {
    const t = createEmptyTask('diagnostic', 'd1', 'diag-name');
    expect(t.payload).toEqual({ issueId: 'd1', level: 'info', source: 'api' });
  });

  it('createdAt 为 ISO 8601 格式', () => {
    const t = createEmptyTask('task', 't1', 'name');
    expect(isValidISOTimestamp(t.createdAt)).toBe(true);
  });
});

describe('parseGenericTask (运行时校验)', () => {
  it('合法 task → 返回 GenericTask', () => {
    const json = {
      ...makeBase(),
      payload: { name: 'p', model: 'SD XL' },
    };
    const result = parseGenericTask(json);
    expect(result).not.toBeNull();
    expect(result?.moduleKind).toBe('task');
  });

  it('合法 model → 返回 GenericTask', () => {
    const json = {
      ...makeBase({ moduleKind: 'model' }),
      payload: { modelId: 'm', size: 100, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '/p' },
    };
    const result = parseGenericTask(json);
    expect(result?.moduleKind).toBe('model');
  });

  it('parseGenericTask 接受 makeGenericTask fixture', () => {
    // ponytail: 验证 makeGenericTask 工厂 + parseGenericTask 解析器组合可工作
    const task = makeGenericTask({ id: 'task-x' });
    const result = parseGenericTask(task);
    expect(result?.id).toBe('task-x');
    expect(result?.moduleKind).toBe('task');
  });

  it('缺 id → 返回 null', () => {
    const result = parseGenericTask({ ...makeBase({ id: '' }), payload: {} });
    expect(result).toBeNull();
  });

  it('非法 moduleKind → 返回 null', () => {
    const result = parseGenericTask({ ...makeBase({ moduleKind: 'video' as never }), payload: {} });
    expect(result).toBeNull();
  });

  it('非对象 → 返回 null', () => {
    expect(parseGenericTask(null)).toBeNull();
    expect(parseGenericTask(undefined)).toBeNull();
    expect(parseGenericTask('string')).toBeNull();
    expect(parseGenericTask(123)).toBeNull();
  });

  it('缺 payload → 返回 null', () => {
    const result = parseGenericTask(makeBase());
    expect(result).toBeNull();
  });
});

describe('isValidTaskStatus / isValidProgress / isValidTaskPriority 复用 16', () => {
  it('isValidTaskStatus: 7 状态全合法', () => {
    for (const s of ['pending', 'running', 'paused', 'completed', 'failed', 'cancelled', 'cancelling']) {
      expect(isValidTaskStatus(s)).toBe(true);
    }
  });

  it('isValidTaskStatus: 非法 status 拒绝', () => {
    expect(isValidTaskStatus('unknown')).toBe(false);
    expect(isValidTaskStatus(null)).toBe(false);
    expect(isValidTaskStatus(42)).toBe(false);
  });

  it('isValidProgress: 0-100 合法', () => {
    expect(isValidProgress(0)).toBe(true);
    expect(isValidProgress(50)).toBe(true);
    expect(isValidProgress(100)).toBe(true);
  });

  it('isValidProgress: 越界拒绝', () => {
    expect(isValidProgress(-1)).toBe(false);
    expect(isValidProgress(101)).toBe(false);
  });

  it('isValidTaskPriority: 4 优先级合法', () => {
    for (const p of ['low', 'normal', 'high', 'urgent']) {
      expect(isValidTaskPriority(p)).toBe(true);
    }
  });
});
