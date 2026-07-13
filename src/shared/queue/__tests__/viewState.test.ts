// src/shared/queue/__tests__/viewState.test.ts
// 21-queue-platform: 视图状态派生（per-module × 4 + 整体 × 4）
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §5

import { describe, it, expect } from 'vitest';
import {
  deriveModuleViewState,
  deriveOverallViewState,
  deriveTaskPlatformViewState,
  type ModuleViewStates,
} from '../viewState';
import type { GenericTask } from '../types';
import { createEmptyTask } from '../types';

describe('deriveModuleViewState (per-module)', () => {
  it('loading 优先级最高', () => {
    const s = deriveModuleViewState([], 'loading', null);
    expect(s.kind).toBe('loading');
  });

  it('error 优先于 empty/ready', () => {
    const s = deriveModuleViewState([], 'error', 'Network error');
    expect(s.kind).toBe('error');
    expect(s.error).toBe('Network error');
  });

  it('ready + empty tasks → empty', () => {
    const s = deriveModuleViewState([], 'ready', null);
    expect(s.kind).toBe('empty');
  });

  it('ready + 有 tasks → ready', () => {
    const t = createEmptyTask('task', '1', 'name');
    const s = deriveModuleViewState([t], 'ready', null);
    expect(s.kind).toBe('ready');
    expect(s.hasTasks).toBe(true);
  });

  it('idle + 有 tasks → ready (hasTasks=true)', () => {
    const t = createEmptyTask('task', '1', 'name');
    const s = deriveModuleViewState([t], 'idle', null);
    expect(s.kind).toBe('ready');
  });

  it('idle + 无 tasks → empty', () => {
    const s = deriveModuleViewState([], 'idle', null);
    expect(s.kind).toBe('empty');
  });
});

describe('deriveOverallViewState (聚合 4 module)', () => {
  function makeStates(overrides: Partial<ModuleViewStates> = {}): ModuleViewStates {
    return {
      task: { kind: 'empty' },
      model: { kind: 'empty' },
      asset: { kind: 'empty' },
      diagnostic: { kind: 'empty' },
      ...overrides,
    };
  }

  it('全部 empty → 整体 empty', () => {
    expect(deriveOverallViewState(makeStates()).kind).toBe('empty');
  });

  it('任意 module loading → 整体 loading', () => {
    const s = deriveOverallViewState(makeStates({ model: { kind: 'loading' } }));
    expect(s.kind).toBe('loading');
  });

  it('任意 module error → 整体 error（取第一个 error）', () => {
    const s = deriveOverallViewState(
      makeStates({ model: { kind: 'error', error: 'Model API down' } }),
    );
    expect(s.kind).toBe('error');
    expect(s.error).toBe('Model API down');
  });

  it('error 优先级高于 ready', () => {
    const s = deriveOverallViewState(
      makeStates({
        task: { kind: 'ready', hasTasks: true },
        model: { kind: 'error', error: 'fail' },
      }),
    );
    expect(s.kind).toBe('error');
  });

  it('至少一个 ready + hasTasks → 整体 ready', () => {
    const s = deriveOverallViewState(
      makeStates({ task: { kind: 'ready', hasTasks: true } }),
    );
    expect(s.kind).toBe('ready');
    expect(s.hasTasks).toBe(true);
  });
});

describe('deriveTaskPlatformViewState (端到端)', () => {
  it('空 store + ready → per-module 全部 empty + overall empty', () => {
    const result = deriveTaskPlatformViewState([], 'ready', null);
    expect(result.overall.kind).toBe('empty');
    expect(result.perModule.task.kind).toBe('empty');
    expect(result.perModule.model.kind).toBe('empty');
    expect(result.perModule.asset.kind).toBe('empty');
    expect(result.perModule.diagnostic.kind).toBe('empty');
  });

  it('1 task + ready → overall ready', () => {
    const t = createEmptyTask('task', '1', 't1');
    const result = deriveTaskPlatformViewState([t], 'ready', null);
    expect(result.overall.kind).toBe('ready');
    expect(result.perModule.task.kind).toBe('ready');
    expect(result.perModule.model.kind).toBe('empty'); // 其他 module 仍为空
  });

  it('1 model task + ready → per-module model ready, 其他 empty', () => {
    const t = createEmptyTask('model', 'm1', 'm1');
    const result = deriveTaskPlatformViewState([t], 'ready', null);
    expect(result.perModule.model.kind).toBe('ready');
    expect(result.perModule.task.kind).toBe('empty');
    expect(result.perModule.asset.kind).toBe('empty');
    expect(result.perModule.diagnostic.kind).toBe('empty');
  });

  it('error 状态 → overall error', () => {
    const result = deriveTaskPlatformViewState([], 'error', 'Network error');
    expect(result.overall.kind).toBe('error');
    expect(result.overall.error).toBe('Network error');
  });

  it('跨 module 混合 → overall ready', () => {
    const tasks: GenericTask[] = [
      createEmptyTask('task', 't1', 't1'),
      createEmptyTask('model', 'm1', 'm1'),
      createEmptyTask('asset', 'a1', 'a1'),
    ];
    const result = deriveTaskPlatformViewState(tasks, 'ready', null);
    expect(result.overall.kind).toBe('ready');
    expect(result.perModule.task.kind).toBe('ready');
    expect(result.perModule.model.kind).toBe('ready');
    expect(result.perModule.asset.kind).toBe('ready');
  });
});
