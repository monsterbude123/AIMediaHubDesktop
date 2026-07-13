// src/shared/queue/__tests__/validators.test.ts
// 21-queue-platform: 字段校验 + 防御性 sanitize
// Authority: docs/specs/changes/21-queue-platform/contracts/validation-rules.md §1

import { describe, it, expect, vi } from 'vitest';
import {
  isValidTaskKind,
  isValidTaskPriority,
  isValidISOTimestamp,
  isValidTaskPayload,
  isValidModelDownloadPayload,
  isValidAssetProcessPayload,
  isValidDiagnosticCollectPayload,
  isValidPayload,
  sanitizeGenericTask,
  PRIORITY_ORDER,
} from '../validators';

describe('isValidTaskKind / isValidTaskPriority', () => {
  it('4 Kind 合法', () => {
    expect(isValidTaskKind('task')).toBe(true);
    expect(isValidTaskKind('model')).toBe(true);
    expect(isValidTaskKind('asset')).toBe(true);
    expect(isValidTaskKind('diagnostic')).toBe(true);
  });

  it('4 priority 合法 + 权重正确', () => {
    expect(isValidTaskPriority('low')).toBe(true);
    expect(isValidTaskPriority('normal')).toBe(true);
    expect(isValidTaskPriority('high')).toBe(true);
    expect(isValidTaskPriority('urgent')).toBe(true);
    expect(PRIORITY_ORDER.urgent).toBe(4);
    expect(PRIORITY_ORDER.low).toBe(1);
  });
});

describe('isValidISOTimestamp', () => {
  it('合法 ISO 8601 格式', () => {
    expect(isValidISOTimestamp('2026-07-13T00:00:00.000Z')).toBe(true);
    expect(isValidISOTimestamp('2026-07-13T00:00:00Z')).toBe(true);
  });

  it('非法格式拒绝', () => {
    expect(isValidISOTimestamp('2026-07-13')).toBe(false);
    expect(isValidISOTimestamp('not-a-date')).toBe(false);
    expect(isValidISOTimestamp(null)).toBe(false);
    expect(isValidISOTimestamp(123)).toBe(false);
  });
});

describe('isValidTaskPayload', () => {
  it('合法 task payload', () => {
    expect(isValidTaskPayload({ name: 'p', model: 'SD XL' })).toBe(true);
    expect(isValidTaskPayload({ name: 'p', model: 'SD XL', resultAssetId: 'a1' })).toBe(true);
  });

  it('缺字段拒绝', () => {
    expect(isValidTaskPayload({ name: 'p' })).toBe(false);
    expect(isValidTaskPayload({ model: 'm' })).toBe(false);
  });
});

describe('isValidModelDownloadPayload', () => {
  it('合法 model payload', () => {
    const p = {
      modelId: 'm1', size: 100, downloaded: 50, speed: 10, eta: 5,
      checksum: null, targetPath: '/p',
    };
    expect(isValidModelDownloadPayload(p)).toBe(true);
  });

  it('downloaded > size 拒绝', () => {
    const p = {
      modelId: 'm1', size: 100, downloaded: 200, speed: 10, eta: 5,
      checksum: null, targetPath: '/p',
    };
    expect(isValidModelDownloadPayload(p)).toBe(false);
  });

  it('缺字段拒绝', () => {
    expect(isValidModelDownloadPayload({ modelId: 'm1' })).toBe(false);
  });
});

describe('isValidAssetProcessPayload', () => {
  it('合法 asset payload', () => {
    expect(isValidAssetProcessPayload({
      filePath: '/a.png', totalBytes: 100, processedBytes: 50,
      chunkIndex: 0, totalChunks: 10,
    })).toBe(true);
  });

  it('chunkIndex > totalChunks 拒绝', () => {
    expect(isValidAssetProcessPayload({
      filePath: '/a', totalBytes: 100, processedBytes: 50,
      chunkIndex: 20, totalChunks: 10,
    })).toBe(false);
  });
});

describe('isValidDiagnosticCollectPayload', () => {
  it('合法 diagnostic payload', () => {
    expect(isValidDiagnosticCollectPayload({
      issueId: 'i1', level: 'error', source: 'api',
    })).toBe(true);
  });

  it('6 source 全合法', () => {
    for (const source of ['api', 'react', 'scanner', 'plugin', 'manual', 'unhandledrejection']) {
      expect(isValidDiagnosticCollectPayload({ issueId: 'i', level: 'info', source })).toBe(true);
    }
  });

  it('非法 level 拒绝', () => {
    expect(isValidDiagnosticCollectPayload({ issueId: 'i', level: 'critical', source: 'api' })).toBe(false);
  });
});

describe('isValidPayload dispatch', () => {
  it('按 kind 分发到正确 validator', () => {
    expect(isValidPayload('task', { name: 'p', model: 'm' })).toBe(true);
    expect(isValidPayload('model', {
      modelId: 'm', size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '',
    })).toBe(true);
    expect(isValidPayload('asset', {
      filePath: '', totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0,
    })).toBe(true);
    expect(isValidPayload('diagnostic', { issueId: 'i', level: 'info', source: 'api' })).toBe(true);
  });
});

describe('sanitizeGenericTask (防御性写入)', () => {
  it('合法 task → 返回 GenericTask', () => {
    const t = sanitizeGenericTask({
      id: '1', moduleKind: 'task', status: 'pending', progress: 0, name: 'n',
      createdAt: '2026-07-13T00:00:00.000Z', priority: 'normal', errorMessage: null,
      payload: { name: 'p', model: 'm' },
    });
    expect(t).not.toBeNull();
    expect(t?.moduleKind).toBe('task');
  });

  it('缺 id → null + console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(sanitizeGenericTask({ id: '', moduleKind: 'task', status: 'pending', progress: 0, name: 'n', createdAt: '2026-07-13T00:00:00.000Z', priority: 'normal' })).toBeNull();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('非法 moduleKind → null + console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(sanitizeGenericTask({ id: '1', moduleKind: 'video', status: 'pending', progress: 0, name: 'n', createdAt: '2026-07-13T00:00:00.000Z', priority: 'normal', payload: {} })).toBeNull();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('非法 status → null', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(sanitizeGenericTask({ id: '1', moduleKind: 'task', status: 'unknown', progress: 0, name: 'n', createdAt: '2026-07-13T00:00:00.000Z', priority: 'normal' })).toBeNull();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('非对象 → null', () => {
    expect(sanitizeGenericTask(null)).toBeNull();
    expect(sanitizeGenericTask(undefined)).toBeNull();
    expect(sanitizeGenericTask('string')).toBeNull();
  });
});
