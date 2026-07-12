// src/shared/validators/__tests__/queueView.test.ts
// 16-bottom-panel-queue: 视图状态派生器单元测试
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/validation-rules.md §3
// M1-T3 — 4 态完全覆盖

import { describe, it, expect } from 'vitest';
import { deriveQueueViewState } from '../queueView';

describe('deriveQueueViewState', () => {
  it('loading: loadStatus=loading → {kind: loading}', () => {
    expect(deriveQueueViewState(0, 'loading', null)).toEqual({ kind: 'loading' });
    expect(deriveQueueViewState(5, 'loading', null)).toEqual({ kind: 'loading' });
  });

  it('error: loadStatus=error + error msg → {kind: error, error}', () => {
    expect(deriveQueueViewState(0, 'error', 'Network Error')).toEqual({
      kind: 'error',
      error: 'Network Error',
    });
    expect(deriveQueueViewState(3, 'error', '500')).toEqual({
      kind: 'error',
      error: '500',
    });
  });

  it('empty: loadStatus=ready + 0 task + null error → {kind: empty} (INV-004)', () => {
    expect(deriveQueueViewState(0, 'ready', null)).toEqual({ kind: 'empty' });
  });

  it('ready: loadStatus=ready + 有 task → {kind: ready, hasTasks: true}', () => {
    expect(deriveQueueViewState(5, 'ready', null)).toEqual({
      kind: 'ready',
      hasTasks: true,
    });
    expect(deriveQueueViewState(1, 'ready', null)).toEqual({
      kind: 'ready',
      hasTasks: true,
    });
  });

  it('idle: loadStatus=idle + 0 task → {kind: ready, hasTasks: false} (fallthrough)', () => {
    // 不在 4 态之列的 status (idle) → 落入 ready + hasTasks=false (UI 走 skeleton/empty 渲染)
    expect(deriveQueueViewState(0, 'idle', null)).toEqual({
      kind: 'ready',
      hasTasks: false,
    });
  });

  it('边界: error 但 error=null → 落入 ready + hasTasks=false', () => {
    // 防御: loadStatus=error 但 error 字段丢失 → 降级为 ready 视图, 避免空错误界面
    expect(deriveQueueViewState(0, 'error', null)).toEqual({
      kind: 'ready',
      hasTasks: false,
    });
  });
});
