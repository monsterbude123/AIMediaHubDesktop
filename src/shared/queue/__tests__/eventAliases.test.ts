// src/shared/queue/__tests__/eventAliases.test.ts
// 21-queue-platform: EVENT_ALIAS 桥接单元测试
// Authority: docs/specs/changes/21-queue-platform/contracts/events.md §1.5

import { describe, it, expect } from 'vitest';
import {
  CAMEL_CASE_EVENTS,
  SNAKE_CASE_EVENTS,
  EVENT_ALIAS,
  resolveEventAlias,
  getModuleKindFromEvent,
  eventBelongsToModule,
  snakeToCamel,
} from '../eventAliases';

describe('EVENT_ALIAS 32 事件映射', () => {
  it('CAMEL_CASE_EVENTS 包含 32 事件', () => {
    expect(CAMEL_CASE_EVENTS.length).toBe(32);
  });

  it('SNAKE_CASE_EVENTS 包含 32 事件', () => {
    expect(SNAKE_CASE_EVENTS.length).toBe(32);
  });

  it('EVENT_ALIAS 包含 32 条映射', () => {
    expect(Object.keys(EVENT_ALIAS).length).toBe(32);
  });

  it('task.* 8 事件映射正确', () => {
    expect(EVENT_ALIAS.task_created).toBe('task.created');
    expect(EVENT_ALIAS.task_progress).toBe('task.progress');
    expect(EVENT_ALIAS.task_status).toBe('task.status');
    expect(EVENT_ALIAS.task_completed).toBe('task.completed');
    expect(EVENT_ALIAS.task_failed).toBe('task.failed');
    expect(EVENT_ALIAS.task_cancelled).toBe('task.cancelled');
    expect(EVENT_ALIAS.task_paused).toBe('task.paused');
    expect(EVENT_ALIAS.task_batch).toBe('task.batch-update');
  });

  it('model.* 8 事件映射正确', () => {
    expect(EVENT_ALIAS.model_download_started).toBe('model.download-started');
    expect(EVENT_ALIAS.model_download_progress).toBe('model.download-progress');
    expect(EVENT_ALIAS.model_download_completed).toBe('model.download-completed');
    expect(EVENT_ALIAS.model_download_failed).toBe('model.download-failed');
    expect(EVENT_ALIAS.model_download_paused).toBe('model.download-paused');
    expect(EVENT_ALIAS.model_download_resumed).toBe('model.download-resumed');
    expect(EVENT_ALIAS.model_download_batch).toBe('model.download-batch');
    expect(EVENT_ALIAS.model_verify_checksum).toBe('model.verify-checksum');
  });

  it('asset.* 8 事件映射正确', () => {
    expect(EVENT_ALIAS.asset_scan_started).toBe('asset.scan-started');
    expect(EVENT_ALIAS.asset_scan_completed).toBe('asset.scan-completed');
    expect(EVENT_ALIAS.asset_thumbnail_progress).toBe('asset.thumbnail-progress');
    expect(EVENT_ALIAS.asset_hash_completed).toBe('asset.hash-completed');
    expect(EVENT_ALIAS.asset_batch).toBe('asset.batch');
    expect(EVENT_ALIAS.asset_verify).toBe('asset.verify');
  });

  it('diagnostic.* 8 事件映射正确', () => {
    expect(EVENT_ALIAS.diagnostic_collect_started).toBe('diagnostic.collect-started');
    expect(EVENT_ALIAS.diagnostic_collect_progress).toBe('diagnostic.collect-progress');
    expect(EVENT_ALIAS.diagnostic_collect_completed).toBe('diagnostic.collect-completed');
    expect(EVENT_ALIAS.diagnostic_collect_failed).toBe('diagnostic.collect-failed');
    expect(EVENT_ALIAS.diagnostic_export_started).toBe('diagnostic.export-started');
    expect(EVENT_ALIAS.diagnostic_export_progress).toBe('diagnostic.export-progress');
    expect(EVENT_ALIAS.diagnostic_export_completed).toBe('diagnostic.export-completed');
    expect(EVENT_ALIAS.diagnostic_batch).toBe('diagnostic.batch');
  });
});

describe('resolveEventAlias', () => {
  it('snake_case → camelCase 桥接', () => {
    expect(resolveEventAlias('task_created')).toBe('task.created');
    expect(resolveEventAlias('model_download_progress')).toBe('model.download-progress');
    expect(resolveEventAlias('asset_scan_started')).toBe('asset.scan-started');
    expect(resolveEventAlias('diagnostic_collect_completed')).toBe('diagnostic.collect-completed');
  });

  it('camelCase 透传', () => {
    expect(resolveEventAlias('task.created')).toBe('task.created');
    expect(resolveEventAlias('model.download-completed')).toBe('model.download-completed');
  });

  it('未知事件 → null（不抛错）', () => {
    expect(resolveEventAlias('unknown_event')).toBeNull();
    expect(resolveEventAlias('foo.bar')).toBeNull();
    expect(resolveEventAlias('')).toBeNull();
  });
});

describe('getModuleKindFromEvent', () => {
  it('task.* 事件 → task', () => {
    expect(getModuleKindFromEvent('task.created')).toBe('task');
    expect(getModuleKindFromEvent('task_created')).toBe('task');
  });

  it('model.* 事件 → model', () => {
    expect(getModuleKindFromEvent('model.download-started')).toBe('model');
    expect(getModuleKindFromEvent('model_download_progress')).toBe('model');
  });

  it('asset.* 事件 → asset', () => {
    expect(getModuleKindFromEvent('asset.scan-started')).toBe('asset');
  });

  it('diagnostic.* 事件 → diagnostic', () => {
    expect(getModuleKindFromEvent('diagnostic.collect-completed')).toBe('diagnostic');
  });

  it('未知事件 → null', () => {
    expect(getModuleKindFromEvent('unknown.event')).toBeNull();
  });
});

describe('eventBelongsToModule', () => {
  it('task.created 属于 task', () => {
    expect(eventBelongsToModule('task.created', 'task')).toBe(true);
    expect(eventBelongsToModule('task.created', 'model')).toBe(false);
  });

  it('snake_case 也能正确判断', () => {
    expect(eventBelongsToModule('model_download_progress', 'model')).toBe(true);
    expect(eventBelongsToModule('model_download_progress', 'task')).toBe(false);
  });
});

describe('snakeToCamel 工具', () => {
  it('task_created → taskCreated', () => {
    expect(snakeToCamel('task_created')).toBe('taskCreated');
  });

  it('multi-word: model_download_progress → modelDownloadProgress', () => {
    expect(snakeToCamel('model_download_progress')).toBe('modelDownloadProgress');
  });

  it('no underscore → 原样返回', () => {
    expect(snakeToCamel('task')).toBe('task');
  });
});
